import { PaginatedResult, PaginationParams } from '../interfaces/pagination.interface';
import { IRepository } from '../interfaces/repository.interface';
import { ReportRun } from './report-run.entity';

export interface IReportRunRepository extends IRepository<ReportRun> {
  /** Histórico de um utilizador, do mais recente para o mais antigo. */
  findByUserWithPagination(
    userId: string,
    pagination: PaginationParams,
  ): Promise<PaginatedResult<ReportRun>>;
  /** Execuções de um utilizador desde `since` (para o limite diário). */
  countByUserSince(userId: string, since: Date): Promise<number>;
  /** Execuções no âmbito de uma empresa desde `since` (limite por empresa, fase 2). */
  countByCompanySince(companyId: string, since: Date): Promise<number>;
}
