import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ILocalStorageService } from '../../../../app/services/local-storage/local-storage.service';
import { SERVICE_TOKENS } from '../../../../app/services/tokens';
import { PaginatedResult, PaginationParams } from '../../../../domain/interfaces/pagination.interface';
import { ReportRun } from '../../../../domain/report/report-run.entity';
import { IReportRunRepository } from '../../../../domain/report/report-run.repository';
import { BaseRepository } from '../abstraction/base.repository';
import { reportRunSchema } from './report-run.schema';

@Injectable()
export class ReportRunRepository
  extends BaseRepository<ReportRun>
  implements IReportRunRepository
{
  constructor(
    @InjectRepository(reportRunSchema)
    reportRunRepository: Repository<ReportRun>,
    @Inject(SERVICE_TOKENS.LOCAL_STORAGE_SERVICE)
    localStorageService: ILocalStorageService,
  ) {
    super(reportRunRepository, localStorageService);
  }

  async findByUserWithPagination(
    userId: string,
    pagination: PaginationParams,
  ): Promise<PaginatedResult<ReportRun>> {
    const repository = await this.getRepository();
    // O histórico só precisa do cabeçalho: os datasets e o relatório podem ser
    // grandes e vêm no detalhe.
    const [data, total] = await repository
      .createQueryBuilder('report_run')
      .select([
        'report_run.id',
        'report_run.prompt',
        'report_run.status',
        'report_run.createdAt',
        'report_run.durationMs',
        'report_run.error',
        'report_run.title',
      ])
      .where('report_run.userId = :userId', { userId })
      .orderBy('report_run.createdAt', 'DESC')
      .skip((pagination.page - 1) * pagination.limit)
      .take(pagination.limit)
      .getManyAndCount();

    return {
      data,
      meta: {
        total,
        page: pagination.page,
        limit: pagination.limit,
        totalPages: Math.ceil(total / pagination.limit),
      },
    };
  }

  async countByUserSince(userId: string, since: Date): Promise<number> {
    const repository = await this.getRepository();
    return repository
      .createQueryBuilder('report_run')
      .where('report_run.userId = :userId', { userId })
      .andWhere('report_run.createdAt >= :since', { since })
      .getCount();
  }

  async countByCompanySince(companyId: string, since: Date): Promise<number> {
    const repository = await this.getRepository();
    return repository
      .createQueryBuilder('report_run')
      .where('report_run.companyId = :companyId', { companyId })
      .andWhere('report_run.createdAt >= :since', { since })
      .getCount();
  }
}
