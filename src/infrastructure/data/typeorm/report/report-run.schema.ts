import { EntitySchema } from 'typeorm';
import { ReportRun, ReportRunStatus } from '../../../../domain/report/report-run.entity';
import { BaseTimestampColumns } from '../abstraction/timestamp';

export const reportRunSchema = new EntitySchema<ReportRun>({
  name: 'report_run',
  columns: {
    id: { primary: true, type: 'uuid', generated: 'uuid' },
    userId: { type: 'uuid', nullable: false, name: 'user_id' },
    companyId: { type: 'uuid', nullable: true, name: 'company_id' },
    prompt: { type: 'text', nullable: false },
    status: { type: 'enum', enum: ReportRunStatus, enumName: 'report_run_status_enum', nullable: false },
    toolCalls: { type: 'jsonb', nullable: false, default: () => "'[]'", name: 'tool_calls' },
    datasets: { type: 'jsonb', nullable: false, default: () => "'{}'" },
    title: { type: 'varchar', length: 200, nullable: true },
    spec: { type: 'jsonb', nullable: true },
    report: { type: 'jsonb', nullable: true },
    model: { type: 'varchar', length: 100, nullable: false },
    inputTokens: { type: 'integer', nullable: false, default: 0, name: 'input_tokens' },
    outputTokens: { type: 'integer', nullable: false, default: 0, name: 'output_tokens' },
    cacheReadTokens: { type: 'integer', nullable: false, default: 0, name: 'cache_read_tokens' },
    durationMs: { type: 'integer', nullable: false, default: 0, name: 'duration_ms' },
    error: { type: 'text', nullable: true },
    ...BaseTimestampColumns,
  },
  indices: [
    { name: 'IDX_report_run_user_created', columns: ['userId', 'createdAt'] },
    { name: 'IDX_report_run_company_created', columns: ['companyId', 'createdAt'] },
  ],
});
