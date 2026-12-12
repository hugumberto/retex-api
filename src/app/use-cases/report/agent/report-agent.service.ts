import type Anthropic from '@anthropic-ai/sdk';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ReportToolCall } from '../../../../domain/report/report-run.entity';
import {
  ReportSpec,
  ResolvedReport,
} from '../../../../domain/report/report-spec';
import { IReportModelClient } from '../../../services/interfaces/report-model.interface';
import { SERVICE_TOKENS } from '../../../services/tokens';
import {
  ANSWER_INPUT_SCHEMA,
  ANSWER_TOOL_NAME,
  answerTitle,
  parseAnswer,
} from './answer';
import { ReportAgentContext } from './report-agent-context';
import {
  findUnresolvedRefs,
  parseReportSpec,
  RENDER_REPORT_INPUT_SCHEMA,
  RENDER_REPORT_TOOL_NAME,
  resolveReport,
} from './report-spec.resolver';
import { ReportToolInputError, ReportToolRegistry } from './report-tools';
import {
  buildContextPrompt,
  REPORT_AGENT_SYSTEM_PROMPT,
} from './system-prompt';

/** Chamadas a ferramentas de dados por execução. */
export const MAX_DATA_TOOL_CALLS = 8;
/** Voltas ao modelo por execução (cobre correções do render_report). */
export const MAX_MODEL_TURNS = 10;
/** Tempo total de uma execução. */
export const RUN_TIMEOUT_MS = 90_000;

export type ReportAgentEvent =
  | { type: 'status'; message: string }
  | { type: 'tool'; name: string; label: string };

export interface ReportAgentUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
}

export interface ReportAgentOutcome {
  status: 'DONE' | 'REJECTED' | 'FAILED';
  spec?: ReportSpec;
  report?: ResolvedReport;
  /** Resposta do modelo quando recusa ou explica que o pedido está fora do âmbito. */
  message?: string;
  error?: string;
  toolCalls: ReportToolCall[];
  datasets: Record<string, unknown>;
  usage: ReportAgentUsage;
}

export interface RunReportAgentOptions {
  onEvent?: (event: ReportAgentEvent) => void;
  /** Cancelamento externo (ex.: o cliente fechou a ligação). */
  signal?: AbortSignal;
  now?: Date;
}

const textOf = (content: Anthropic.Beta.BetaContentBlock[]): string =>
  content
    .filter(
      (block): block is Anthropic.Beta.BetaTextBlock => block.type === 'text',
    )
    .map((block) => block.text)
    .join('\n')
    .trim();

/**
 * O ciclo do agente: pede ao modelo, executa as ferramentas que ele chamar e
 * repete até ele entregar o relatório em `render_report`.
 *
 * O ciclo é escrito à mão (e não com o tool runner do SDK) porque cada volta
 * precisa de coisas que são da Retex: aplicar o âmbito do utilizador, numerar
 * os datasets, guardar o que é real à parte do que o modelo vê, e travar por
 * número de chamadas e por tempo.
 */
@Injectable()
export class ReportAgentService {
  private readonly logger = new Logger(ReportAgentService.name);

  constructor(
    @Inject(SERVICE_TOKENS.REPORT_MODEL_CLIENT)
    private readonly modelClient: IReportModelClient,
    private readonly toolRegistry: ReportToolRegistry,
  ) {}

  get model(): string {
    return this.modelClient.model;
  }

  isAvailable(): boolean {
    return this.modelClient.isConfigured();
  }

  async run(
    ctx: ReportAgentContext,
    prompt: string,
    options: RunReportAgentOptions = {},
  ): Promise<ReportAgentOutcome> {
    const emit = options.onEvent ?? (() => undefined);
    const tools = this.toolRegistry.forContext(ctx);
    const apiTools: Anthropic.Beta.BetaTool[] = [
      ...tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        input_schema: tool.inputSchema(ctx),
        // Sem strict, de propósito. No modo estrito a API escreve as
        // propriedades pela ordem do schema; com os filtros opcionais, um
        // modelo que começasse por `city` já não podia voltar atrás para pôr
        // `from`/`to` (pedia «Maia em outubro» sem datas, repetidamente). Tornar
        // tudo obrigatório e anulável esbarra no limite de 16 parâmetros com
        // união. O input é validado com zod e os erros voltam ao modelo.
      })),
      {
        name: RENDER_REPORT_TOOL_NAME,
        description:
          'Entrega o relatório final. Chame-a uma vez, no fim, depois de obter os dados. Os valores dos KPIs, gráficos e tabelas são referências aos datasets.',
        input_schema: RENDER_REPORT_INPUT_SCHEMA,
        // Sem strict: o schema dos blocos (anyOf aninhados) excede o limite da
        // gramática compilada da API. O input é validado em parseReportSpec e
        // os erros voltam ao modelo para corrigir.
      },
      {
        name: ANSWER_TOOL_NAME,
        description:
          'Entrega uma resposta curta em texto, em vez de um relatório: dúvidas sobre o portal e a operação, ou perguntas diretas sobre os dados. Chame-a uma vez, no fim.',
        input_schema: ANSWER_INPUT_SCHEMA,
        strict: true,
      },
    ];
    const system: Anthropic.Beta.BetaTextBlockParam[] = [
      { type: 'text', text: REPORT_AGENT_SYSTEM_PROMPT },
      {
        type: 'text',
        text: buildContextPrompt(ctx, options.now ?? new Date()),
      },
    ];
    const messages: Anthropic.Beta.BetaMessageParam[] = [
      { role: 'user', content: prompt },
    ];

    const toolCalls: ReportToolCall[] = [];
    const datasets: Record<string, unknown> = {};
    const usage: ReportAgentUsage = {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
    };
    const outcome = (
      partial: Omit<ReportAgentOutcome, 'toolCalls' | 'datasets' | 'usage'>,
    ) => ({
      ...partial,
      toolCalls,
      datasets,
      usage,
    });

    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(), RUN_TIMEOUT_MS);
    const signal = options.signal
      ? AbortSignal.any([options.signal, timeout.signal])
      : timeout.signal;

    try {
      emit({ type: 'status', message: 'A analisar o pedido' });

      for (let turn = 0; turn < MAX_MODEL_TURNS; turn++) {
        if (signal.aborted) {
          return outcome({
            status: 'FAILED',
            error: timeout.signal.aborted
              ? 'Tempo limite excedido'
              : 'Pedido cancelado',
          });
        }

        const response = await this.modelClient.createMessage({
          system,
          tools: apiTools,
          messages,
          signal,
        });
        usage.inputTokens +=
          response.usage.input_tokens +
          (response.usage.cache_creation_input_tokens ?? 0);
        usage.outputTokens += response.usage.output_tokens;
        usage.cacheReadTokens += response.usage.cache_read_input_tokens ?? 0;

        if (response.stop_reason === 'refusal') {
          return outcome({
            status: 'REJECTED',
            message:
              'Não foi possível gerar este relatório. Reformule o pedido.',
          });
        }
        if (response.stop_reason === 'max_tokens') {
          return outcome({
            status: 'FAILED',
            error: 'Resposta do modelo truncada (max_tokens)',
          });
        }

        // O conteúdo volta inteiro, blocos de raciocínio incluídos: o modelo
        // precisa deles na volta seguinte.
        messages.push({ role: 'assistant', content: response.content });

        if (response.stop_reason === 'pause_turn') {
          continue;
        }

        const toolUses = response.content.filter(
          (block): block is Anthropic.Beta.BetaToolUseBlock =>
            block.type === 'tool_use',
        );
        if (!toolUses.length) {
          const finalText = textOf(response.content);
          // Depois de consultar a ajuda ou os dados, um texto final é a
          // resposta (o modelo nem sempre fecha com answer_question).
          if (finalText && toolCalls.length) {
            const parsed = parseAnswer({
              title: answerTitle(prompt),
              answer: finalText,
            });
            if (!('error' in parsed)) {
              return outcome({
                status: 'DONE',
                spec: parsed.spec,
                report: parsed.report,
              });
            }
          }
          // Sem ferramentas: o modelo explicou porque não faz este pedido.
          return outcome({
            status: 'REJECTED',
            message: finalText || 'Não foi possível gerar este relatório.',
          });
        }

        const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
        const isFinal = (name: string) =>
          name === RENDER_REPORT_TOOL_NAME || name === ANSWER_TOOL_NAME;
        const renderCalls = toolUses.filter(
          (block) => block.name === RENDER_REPORT_TOOL_NAME,
        );
        const answerCalls = toolUses.filter(
          (block) => block.name === ANSWER_TOOL_NAME,
        );
        // As ferramentas de dados primeiro, para um render_report na mesma
        // volta já poder referir os datasets que elas criam.
        for (const block of toolUses.filter((b) => !isFinal(b.name))) {
          results.push(
            await this.executeDataTool(ctx, block, toolCalls, datasets, emit),
          );
        }

        for (const block of answerCalls) {
          const parsed = parseAnswer(block.input);
          if ('error' in parsed) {
            results.push(
              this.errorResult(block.id, `Resposta inválida: ${parsed.error}`),
            );
            continue;
          }
          return outcome({
            status: 'DONE',
            spec: parsed.spec,
            report: parsed.report,
          });
        }

        for (const block of renderCalls) {
          const parsed = parseReportSpec(block.input);
          if ('error' in parsed) {
            results.push(
              this.errorResult(block.id, `Relatório inválido: ${parsed.error}`),
            );
            continue;
          }
          const problems = findUnresolvedRefs(parsed.spec, datasets);
          if (problems.length) {
            results.push(
              this.errorResult(
                block.id,
                `Referências que não existem nos datasets: ${problems.join('; ')}. Datasets disponíveis: ${Object.keys(datasets).join(', ') || 'nenhum'}.`,
              ),
            );
            continue;
          }
          emit({ type: 'status', message: 'A montar o relatório' });
          return outcome({
            status: 'DONE',
            spec: parsed.spec,
            report: resolveReport(parsed.spec, datasets),
          });
        }

        messages.push({ role: 'user', content: results });
      }

      return outcome({
        status: 'FAILED',
        error: 'O agente não concluiu o relatório',
      });
    } catch (error) {
      if (signal.aborted) {
        return outcome({
          status: 'FAILED',
          error: timeout.signal.aborted
            ? 'Tempo limite excedido'
            : 'Pedido cancelado',
        });
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  private async executeDataTool(
    ctx: ReportAgentContext,
    block: Anthropic.Beta.BetaToolUseBlock,
    toolCalls: ReportToolCall[],
    datasets: Record<string, unknown>,
    emit: (event: ReportAgentEvent) => void,
  ): Promise<Anthropic.Beta.BetaToolResultBlockParam> {
    const tool = this.toolRegistry.find(ctx, block.name);
    if (!tool) {
      return this.errorResult(
        block.id,
        `Ferramenta desconhecida: ${block.name}`,
      );
    }
    if (toolCalls.length >= MAX_DATA_TOOL_CALLS) {
      return this.errorResult(
        block.id,
        `Limite de ${MAX_DATA_TOOL_CALLS} chamadas de dados atingido. Chame ${RENDER_REPORT_TOOL_NAME} com os dados que já tem.`,
      );
    }

    const input = (block.input ?? {}) as Record<string, unknown>;
    emit({ type: 'tool', name: tool.name, label: tool.label(input) });
    try {
      const result = await tool.execute(ctx, input);
      const dataset = `d${toolCalls.length + 1}`;
      datasets[dataset] = result.data;
      toolCalls.push({ name: tool.name, input: result.appliedInput, dataset });
      return {
        type: 'tool_result',
        tool_use_id: block.id,
        content: JSON.stringify({
          dataset,
          data: result.modelView ?? result.data,
        }),
      };
    } catch (error) {
      if (error instanceof ReportToolInputError) {
        return this.errorResult(block.id, error.message);
      }
      this.logger.error(
        `Falha na ferramenta ${tool.name}: ${(error as Error).message}`,
        (error as Error).stack,
      );
      return this.errorResult(block.id, 'Erro interno ao obter estes dados.');
    }
  }

  private errorResult(
    toolUseId: string,
    message: string,
  ): Anthropic.Beta.BetaToolResultBlockParam {
    return {
      type: 'tool_result',
      tool_use_id: toolUseId,
      content: message,
      is_error: true,
    };
  }
}
