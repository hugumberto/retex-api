import { Body, Controller, Get, Logger, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { JwtPayload } from '../../app/services/interfaces/auth.interface';
import {
  GetReportRunUseCase,
  ListReportRunsUseCase,
  RunReportAgentUseCase,
} from '../../app/use-cases/report';
import { ReportRunStatus } from '../../domain/report/report-run.entity';
import { Role } from '../../domain/user/user-roles.entity';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { ListReportRunsDto, RunReportAgentDto } from './report.dto';

const HEARTBEAT_MS = 15_000;

/**
 * Agente de relatórios. Na fase 1 só a equipa Retex tem acesso (o MASTER entra
 * por herdar o ADMIN); os clientes chegam na fase 2.
 */
@Controller('reports')
@Roles(Role.OPS, Role.ADMIN)
export class ReportController {
  private readonly logger = new Logger(ReportController.name);

  constructor(
    private readonly runReportAgentUseCase: RunReportAgentUseCase,
    private readonly listReportRunsUseCase: ListReportRunsUseCase,
    private readonly getReportRunUseCase: GetReportRunUseCase,
  ) {}

  /**
   * Gera um relatório. A resposta é um stream SSE:
   * `status`/`tool` (progresso) → `report` ou `failed` → `done`.
   * Erros de pré-condição (agente desligado, limite diário) chegam antes do
   * stream, como resposta JSON normal.
   */
  @Post('agent')
  async runAgent(
    @Body() body: RunReportAgentDto,
    @CurrentUser() user: JwtPayload,
    @Res() res: Response,
  ): Promise<void> {
    const ctx = await this.runReportAgentUseCase.prepare(user);

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    // Sem buffering em proxies (nginx), senão o progresso chega todo no fim.
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const send = (event: string, data: unknown) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };
    // Se o cliente fechar a página, deixa de valer a pena chamar o modelo.
    const abort = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) abort.abort();
    });
    const heartbeat = setInterval(() => {
      if (!res.writableEnded) res.write(': ping\n\n');
    }, HEARTBEAT_MS);

    try {
      const run = await this.runReportAgentUseCase.execute({
        ctx,
        prompt: body.prompt.trim(),
        onEvent: (event) => send(event.type, event),
        signal: abort.signal,
      });
      send(run.status === ReportRunStatus.DONE ? 'report' : 'failed', run);
      send('done', { reportId: run.id });
    } catch (error) {
      this.logger.error(`Agente de relatórios: ${(error as Error).message}`, (error as Error).stack);
      send('failed', { message: 'Não foi possível gerar o relatório. Tente de novo dentro de momentos.' });
    } finally {
      clearInterval(heartbeat);
      res.end();
    }
  }

  @Get()
  list(@CurrentUser() user: JwtPayload, @Query() query: ListReportRunsDto) {
    return this.listReportRunsUseCase.call({ userId: user.sub, ...query });
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtPayload) {
    return this.getReportRunUseCase.call({ id, user });
  }
}
