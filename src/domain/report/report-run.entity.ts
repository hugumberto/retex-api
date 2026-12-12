import { Entity } from '../interfaces/entity.interface';
import { ReportSpec, ResolvedReport } from './report-spec';

export enum ReportRunStatus {
  RUNNING = 'RUNNING',
  DONE = 'DONE',
  FAILED = 'FAILED',
  /** O modelo recusou o pedido (fora do domínio ou recusa de segurança). */
  REJECTED = 'REJECTED',
}

/** Uma chamada de ferramenta, guardada para auditoria e para repetir o relatório. */
export interface ReportToolCall {
  name: string;
  /** Input já validado e normalizado (o âmbito aplicado, não o que o modelo pediu). */
  input: Record<string, unknown>;
  dataset: string;
}

/**
 * Uma execução do agente de relatórios: o pedido, o que o agente fez e o
 * relatório que daí saiu.
 */
export interface ReportRun extends Entity {
  userId: string;
  /** Âmbito de empresa no momento da execução; nulo para staff (global). */
  companyId?: string | null;
  prompt: string;
  status: ReportRunStatus;
  toolCalls: ReportToolCall[];
  /** Resultados das ferramentas, por id de dataset (`d1`, `d2`, …). */
  datasets: Record<string, unknown>;
  /** Título do relatório, à parte para o histórico não ter de ler o JSON. */
  title?: string | null;
  /** O que o modelo devolveu em `render_report`. */
  spec?: ReportSpec | null;
  /** O relatório com os valores resolvidos no servidor. */
  report?: ResolvedReport | null;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  durationMs: number;
  error?: string | null;
}
