import { ReportRun, ReportRunStatus } from '../../../domain/report/report-run.entity';
import { ResolvedReport } from '../../../domain/report/report-spec';

/** O que o portal recebe de uma execução: sem datasets nem spec em bruto. */
export interface ReportRunDto {
  id: string;
  prompt: string;
  status: ReportRunStatus;
  title: string | null;
  report: ResolvedReport | null;
  /** Mensagem para o utilizador quando o relatório não foi gerado. */
  message: string | null;
  createdAt: Date;
  durationMs: number;
}

export interface ReportRunSummaryDto {
  id: string;
  prompt: string;
  status: ReportRunStatus;
  title: string | null;
  createdAt: Date;
}

const userMessage = (run: ReportRun): string | null => {
  switch (run.status) {
    case ReportRunStatus.REJECTED:
      // O texto do modelo a explicar o que pode fazer.
      return run.error ?? null;
    case ReportRunStatus.FAILED:
      return 'Não foi possível gerar o relatório. Tente de novo dentro de momentos.';
    default:
      return null;
  }
};

export const toReportRunDto = (run: ReportRun): ReportRunDto => ({
  id: run.id,
  prompt: run.prompt,
  status: run.status,
  title: run.title ?? null,
  report: run.report ?? null,
  message: userMessage(run),
  createdAt: run.createdAt,
  durationMs: run.durationMs,
});

export const toReportRunSummaryDto = (run: ReportRun): ReportRunSummaryDto => ({
  id: run.id,
  prompt: run.prompt,
  status: run.status,
  title: run.title ?? null,
  createdAt: run.createdAt,
});
