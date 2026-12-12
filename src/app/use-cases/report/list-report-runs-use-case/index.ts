import { Inject, Injectable } from '@nestjs/common';
import { PaginatedResult } from '../../../../domain/interfaces/pagination.interface';
import { IReportRunRepository } from '../../../../domain/report/report-run.repository';
import { DOMAIN_TOKENS } from '../../../../domain/tokens';
import { IUseCase } from '../../interfaces/use-case.interface';
import { ReportRunSummaryDto, toReportRunSummaryDto } from '../report-run.dto';

export interface ListReportRunsParams {
  userId: string;
  page?: number;
  limit?: number;
}

/** Histórico de relatórios do próprio utilizador. */
@Injectable()
export class ListReportRunsUseCase
  implements IUseCase<ListReportRunsParams, PaginatedResult<ReportRunSummaryDto>>
{
  constructor(
    @Inject(DOMAIN_TOKENS.REPORT_RUN_REPOSITORY)
    private readonly reportRunRepository: IReportRunRepository,
  ) {}

  async call({ userId, page = 1, limit = 20 }: ListReportRunsParams) {
    const result = await this.reportRunRepository.findByUserWithPagination(userId, {
      page: Math.max(1, page),
      limit: Math.min(Math.max(1, limit), 50),
    });
    return { data: result.data.map(toReportRunSummaryDto), meta: result.meta };
  }
}
