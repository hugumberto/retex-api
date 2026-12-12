import { ReportAgentService } from './agent/report-agent.service';
import { ReportToolRegistry } from './agent/report-tools';
import { GetReportRunUseCase } from './get-report-run-use-case';
import { ListReportRunsUseCase } from './list-report-runs-use-case';
import { RunReportAgentUseCase } from './run-report-agent-use-case';

export const REPORT_USE_CASES = [
  ReportToolRegistry,
  ReportAgentService,
  RunReportAgentUseCase,
  GetReportRunUseCase,
  ListReportRunsUseCase,
];

export { GetReportRunUseCase } from './get-report-run-use-case';
export { ListReportRunsUseCase } from './list-report-runs-use-case';
export { RunReportAgentUseCase } from './run-report-agent-use-case';
