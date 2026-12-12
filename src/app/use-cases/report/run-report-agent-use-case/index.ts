import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ReportRun, ReportRunStatus } from '../../../../domain/report/report-run.entity';
import { IReportRunRepository } from '../../../../domain/report/report-run.repository';
import { ISystemParameterRepository } from '../../../../domain/system-parameter/system-parameter.repository';
import { DOMAIN_TOKENS } from '../../../../domain/tokens';
import { CompanyContextService } from '../../../services/company-context/company-context.service';
import { JwtPayload } from '../../../services/interfaces/auth.interface';
import {
  buildReportAgentContext,
  ReportAgentContext,
  STAFF_ROLES,
} from '../agent/report-agent-context';
import { ReportAgentEvent, ReportAgentService } from '../agent/report-agent.service';
import { hasAnyRole } from '../../../../domain/user/role-hierarchy';
import { ReportRunDto, toReportRunDto } from '../report-run.dto';

export const DEFAULT_DAILY_LIMIT_PER_USER = 20;
export const DEFAULT_DAILY_LIMIT_PER_COMPANY = 100;

/** Meia-noite de hoje em Portugal continental, como instante UTC. */
export const startOfDayInLisbon = (now: Date): Date => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Lisbon',
    timeZoneName: 'shortOffset',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  // "GMT", "GMT+1"
  const offsetHours = Number(get('timeZoneName').replace('GMT', '') || 0);
  const midnightUtc = Date.UTC(Number(get('year')), Number(get('month')) - 1, Number(get('day')));
  return new Date(midnightUtc - offsetHours * 60 * 60 * 1000);
};

export interface ExecuteReportAgentParams {
  ctx: ReportAgentContext;
  prompt: string;
  onEvent?: (event: ReportAgentEvent) => void;
  signal?: AbortSignal;
}

/**
 * Gera um relatório a pedido.
 *
 * Em dois passos, porque a resposta é em streaming: `prepare` valida tudo o que
 * pode falhar com um erro HTTP normal (agente desligado, limite diário) antes
 * de o controller abrir o stream; `execute` corre o agente e grava o resultado.
 */
@Injectable()
export class RunReportAgentUseCase {
  private readonly logger = new Logger(RunReportAgentUseCase.name);

  constructor(
    private readonly reportAgentService: ReportAgentService,
    private readonly companyContextService: CompanyContextService,
    @Inject(DOMAIN_TOKENS.REPORT_RUN_REPOSITORY)
    private readonly reportRunRepository: IReportRunRepository,
    @Inject(DOMAIN_TOKENS.SYSTEM_PARAMETER_REPOSITORY)
    private readonly systemParameterRepository: ISystemParameterRepository,
  ) {}

  async prepare(user: JwtPayload, now = new Date()): Promise<ReportAgentContext> {
    if (!this.reportAgentService.isAvailable()) {
      throw new ServiceUnavailableException('errors.report.unavailable');
    }

    const companyContext = hasAnyRole(user.roles, STAFF_ROLES)
      ? null
      : await this.companyContextService.resolve(user.sub);
    const ctx = buildReportAgentContext(user, companyContext);

    const params = await this.systemParameterRepository.getSingleton();
    const since = startOfDayInLisbon(now);
    const perUser = params?.reportAgentDailyLimitPerUser ?? DEFAULT_DAILY_LIMIT_PER_USER;
    if ((await this.reportRunRepository.countByUserSince(ctx.userId, since)) >= perUser) {
      throw new HttpException(
        { key: 'errors.report.dailyLimit', args: { limit: perUser } },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (ctx.company) {
      const perCompany =
        params?.reportAgentDailyLimitPerCompany ?? DEFAULT_DAILY_LIMIT_PER_COMPANY;
      if ((await this.reportRunRepository.countByCompanySince(ctx.company.id, since)) >= perCompany) {
        throw new HttpException(
          { key: 'errors.report.companyDailyLimit', args: { limit: perCompany } },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
    return ctx;
  }

  async execute({ ctx, prompt, onEvent, signal }: ExecuteReportAgentParams): Promise<ReportRunDto> {
    const startedAt = Date.now();
    // Grava-se logo, antes de chamar o modelo: conta para o limite diário
    // mesmo que a execução falhe a meio.
    const run = await this.reportRunRepository.create({
      userId: ctx.userId,
      companyId: ctx.company?.id ?? null,
      prompt,
      status: ReportRunStatus.RUNNING,
      toolCalls: [],
      datasets: {},
      model: this.reportAgentService.model,
    });

    let update: Partial<ReportRun>;
    try {
      const outcome = await this.reportAgentService.run(ctx, prompt, { onEvent, signal });
      update = {
        status: ReportRunStatus[outcome.status],
        toolCalls: outcome.toolCalls,
        datasets: outcome.datasets,
        title: outcome.report?.title ?? null,
        spec: outcome.spec ?? null,
        report: outcome.report ?? null,
        inputTokens: outcome.usage.inputTokens,
        outputTokens: outcome.usage.outputTokens,
        cacheReadTokens: outcome.usage.cacheReadTokens,
        error: outcome.error ?? outcome.message ?? null,
      };
    } catch (error) {
      this.logger.error(
        `Execução ${run.id} falhou: ${(error as Error).message}`,
        (error as Error).stack,
      );
      update = { status: ReportRunStatus.FAILED, error: 'Erro ao contactar o modelo' };
    }

    update.durationMs = Date.now() - startedAt;
    const [saved] = await this.reportRunRepository.update({ id: run.id }, update);
    this.logger.log(
      `Relatório ${run.id}: ${saved.status}, ${saved.toolCalls.length} ferramentas, ${saved.inputTokens}/${saved.outputTokens} tokens, ${saved.durationMs} ms`,
    );
    return toReportRunDto(saved);
  }
}
