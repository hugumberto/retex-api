import { HttpException, ServiceUnavailableException } from '@nestjs/common';
import { mock } from 'jest-mock-extended';
import { ReportRun, ReportRunStatus } from '../../../../domain/report/report-run.entity';
import { IReportRunRepository } from '../../../../domain/report/report-run.repository';
import { ISystemParameterRepository } from '../../../../domain/system-parameter/system-parameter.repository';
import { SystemParameter } from '../../../../domain/system-parameter/system-parameter.entity';
import { Role } from '../../../../domain/user/user-roles.entity';
import { CompanyContextService } from '../../../services/company-context/company-context.service';
import { ReportAgentService } from '../agent/report-agent.service';
import { RunReportAgentUseCase, startOfDayInLisbon } from '.';

describe('RunReportAgentUseCase', () => {
  const agent = mock<ReportAgentService>();
  const companyContextService = mock<CompanyContextService>();
  const reportRunRepo = mock<IReportRunRepository>();
  const systemParameterRepo = mock<ISystemParameterRepository>();
  const admin = { sub: 'admin-1', email: 'a@retex.pt', roles: [Role.ADMIN] };
  let useCase: RunReportAgentUseCase;

  beforeEach(() => {
    jest.resetAllMocks();
    agent.isAvailable.mockReturnValue(true);
    Object.defineProperty(agent, 'model', { value: 'claude-opus-5-5', configurable: true });
    systemParameterRepo.getSingleton.mockResolvedValue({
      reportAgentDailyLimitPerUser: 2,
      reportAgentDailyLimitPerCompany: 100,
    } as SystemParameter);
    reportRunRepo.countByUserSince.mockResolvedValue(0);
    useCase = new RunReportAgentUseCase(agent, companyContextService, reportRunRepo, systemParameterRepo);
  });

  it('responde 503 quando o agente não está configurado', async () => {
    agent.isAvailable.mockReturnValue(false);
    await expect(useCase.prepare(admin)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('não consulta o contexto de empresa para a equipa', async () => {
    const ctx = await useCase.prepare(admin);
    expect(ctx.isStaff).toBe(true);
    expect(companyContextService.resolve).not.toHaveBeenCalled();
  });

  it('aplica o limite diário configurado nos parâmetros do sistema', async () => {
    reportRunRepo.countByUserSince.mockResolvedValue(2);
    const error = await useCase.prepare(admin).catch((e) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect(error.getStatus()).toBe(429);
    expect(error.getResponse()).toEqual({ key: 'errors.report.dailyLimit', args: { limit: 2 } });
  });

  it('grava a execução antes de chamar o modelo e atualiza com o resultado', async () => {
    const ctx = await useCase.prepare(admin);
    reportRunRepo.create.mockResolvedValue({ id: 'run-1' } as ReportRun);
    reportRunRepo.update.mockImplementation(async (_query, dto) => [
      { id: 'run-1', prompt: 'p', createdAt: new Date(), toolCalls: [], ...dto } as ReportRun,
    ]);
    agent.run.mockResolvedValue({
      status: 'DONE',
      report: { title: 'Título', period: { from: null, to: null, label: 'Sempre' }, summary: 's', blocks: [], notes: [] },
      toolCalls: [],
      datasets: {},
      usage: { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0 },
    });

    const dto = await useCase.execute({ ctx, prompt: 'p' });

    expect(reportRunRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ status: ReportRunStatus.RUNNING, userId: 'admin-1', companyId: null }),
    );
    expect(dto).toMatchObject({ id: 'run-1', status: ReportRunStatus.DONE, title: 'Título', message: null });
  });

  it('regista a falha quando o modelo dá erro, sem a expor ao utilizador', async () => {
    const ctx = await useCase.prepare(admin);
    reportRunRepo.create.mockResolvedValue({ id: 'run-2' } as ReportRun);
    reportRunRepo.update.mockImplementation(async (_query, dto) => [
      { id: 'run-2', prompt: 'p', createdAt: new Date(), toolCalls: [], ...dto } as ReportRun,
    ]);
    agent.run.mockRejectedValue(new Error('529 overloaded'));

    const dto = await useCase.execute({ ctx, prompt: 'p' });

    expect(reportRunRepo.update).toHaveBeenCalledWith(
      { id: 'run-2' },
      expect.objectContaining({ status: ReportRunStatus.FAILED }),
    );
    expect(dto.message).not.toContain('529');
  });
});

describe('startOfDayInLisbon', () => {
  it('usa a meia-noite de Lisboa no verão (UTC+1) e no inverno (UTC+0)', () => {
    expect(startOfDayInLisbon(new Date('2026-07-15T10:00:00Z')).toISOString()).toBe(
      '2026-07-14T23:00:00.000Z',
    );
    expect(startOfDayInLisbon(new Date('2026-11-25T10:00:00Z')).toISOString()).toBe(
      '2026-11-25T00:00:00.000Z',
    );
    // 23h30 UTC de 14 de julho já é dia 15 em Lisboa.
    expect(startOfDayInLisbon(new Date('2026-07-14T23:30:00Z')).toISOString()).toBe(
      '2026-07-14T23:00:00.000Z',
    );
  });
});
