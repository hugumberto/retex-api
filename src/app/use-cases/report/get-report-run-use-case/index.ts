import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { IReportRunRepository } from '../../../../domain/report/report-run.repository';
import { DOMAIN_TOKENS } from '../../../../domain/tokens';
import { hasAnyRole } from '../../../../domain/user/role-hierarchy';
import { Role } from '../../../../domain/user/user-roles.entity';
import { JwtPayload } from '../../../services/interfaces/auth.interface';
import { IUseCase } from '../../interfaces/use-case.interface';
import { ReportRunDto, toReportRunDto } from '../report-run.dto';

export interface GetReportRunParams {
  id: string;
  user: JwtPayload;
}

/** Um relatório do histórico: o dono vê o seu; o ADMIN vê qualquer um. */
@Injectable()
export class GetReportRunUseCase implements IUseCase<GetReportRunParams, ReportRunDto> {
  constructor(
    @Inject(DOMAIN_TOKENS.REPORT_RUN_REPOSITORY)
    private readonly reportRunRepository: IReportRunRepository,
  ) {}

  async call({ id, user }: GetReportRunParams): Promise<ReportRunDto> {
    const run = await this.reportRunRepository.findOne({ id });
    // Mesmo erro para "não existe" e "não é seu": não confirma ids alheios.
    if (!run || (run.userId !== user.sub && !hasAnyRole(user.roles, [Role.ADMIN]))) {
      throw new NotFoundException('errors.report.notFound');
    }
    return toReportRunDto(run);
  }
}
