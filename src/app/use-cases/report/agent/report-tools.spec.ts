import { mock } from 'jest-mock-extended';
import { ICollectionRequestRepository } from '../../../../domain/collection-request/collection-request.repository';
import { CompanyPermission } from '../../../../domain/company/company-profile.entity';
import { ICompanyRepository } from '../../../../domain/company/company.repository';
import { FaqStatus } from '../../../../domain/faq/faq-category.entity';
import { IFaqCategoryRepository } from '../../../../domain/faq/faq-category.repository';
import { IItemRepository } from '../../../../domain/item/item.repository';
import { Role } from '../../../../domain/user/user-roles.entity';
import { CompanyContext } from '../../../services/company-context/company-context.service';
import { GetDashboardActivityUseCase } from '../../dashboard/get-dashboard-activity-use-case';
import { applyScope, buildReportAgentContext } from './report-agent-context';
import { ReportToolInputError, ReportToolRegistry } from './report-tools';

const COMPANY_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_COMPANY_ID = '22222222-2222-4222-8222-222222222222';

const companyContext = (
  permissions: CompanyPermission[] = [],
): CompanyContext =>
  ({
    companyId: COMPANY_ID,
    company: { id: COMPANY_ID, name: 'Têxteis do Norte' },
    profile: {},
    permissions,
  }) as unknown as CompanyContext;

const staff = buildReportAgentContext(
  { sub: 'admin-1', roles: [Role.ADMIN] },
  null,
);
const master = buildReportAgentContext(
  { sub: 'master-1', roles: [Role.MASTER] },
  null,
);
const member = buildReportAgentContext(
  { sub: 'user-1', roles: [Role.USER] },
  companyContext(),
);
const manager = buildReportAgentContext(
  { sub: 'user-2', roles: [Role.USER] },
  companyContext([CompanyPermission.REQUEST_VIEW_ALL]),
);
const individual = buildReportAgentContext(
  { sub: 'user-3', roles: [Role.USER] },
  null,
);

describe('ReportAgentContext', () => {
  it('trata OPS, ADMIN e MASTER como equipa, sem âmbito fixo', () => {
    expect(staff.isStaff).toBe(true);
    expect(staff.fixedScope).toBeUndefined();
    expect(master.isStaff).toBe(true);
    expect(
      buildReportAgentContext({ sub: 'ops', roles: [Role.OPS] }, null).isStaff,
    ).toBe(true);
  });

  it('fixa o âmbito na empresa para membros e no próprio para particulares', () => {
    expect(member).toMatchObject({
      isStaff: false,
      fixedScope: { companyId: COMPANY_ID },
    });
    expect(member.canViewMemberBreakdown).toBe(false);
    expect(manager.canViewMemberBreakdown).toBe(true);
    expect(individual.fixedScope).toEqual({ userId: 'user-3' });
  });

  it('ignora companyId e city pedidos por um cliente', () => {
    const applied = applyScope(member, {
      from: '2026-01-01',
      companyId: OTHER_COMPANY_ID,
      city: 'Lisboa',
    });
    expect(applied.scope).toEqual({
      companyId: COMPANY_ID,
      from: '2026-01-01',
      to: undefined,
    });
    expect(applied.ignored).toEqual(['companyId', 'city']);
  });

  it('aceita os filtros de empresa e concelho para staff', () => {
    const applied = applyScope(staff, {
      companyId: OTHER_COMPANY_ID,
      city: ' Porto ',
    });
    expect(applied.scope).toMatchObject({
      companyId: OTHER_COMPANY_ID,
      city: 'Porto',
    });
    expect(applied.ignored).toEqual([]);
  });
});

describe('ReportToolRegistry', () => {
  const collectionRequestRepo = mock<ICollectionRequestRepository>();
  const itemRepo = mock<IItemRepository>();
  const companyRepo = mock<ICompanyRepository>();
  const activityUseCase = mock<GetDashboardActivityUseCase>();
  const faqRepo = mock<IFaqCategoryRepository>();
  const registry = new ReportToolRegistry(
    collectionRequestRepo,
    itemRepo,
    companyRepo,
    activityUseCase,
    faqRepo,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    collectionRequestRepo.getTotals.mockResolvedValue({
      totalCollectionRequests: 4,
      totalWeight: 123.456,
      totalEstimatedBags: 10,
      totalCollectedBags: 8,
    });
    collectionRequestRepo.countByStatus.mockResolvedValue([]);
    collectionRequestRepo.getWeightTrend.mockResolvedValue([]);
    collectionRequestRepo.weightByCity.mockResolvedValue([]);
  });

  const names = (ctx: Parameters<ReportToolRegistry['forContext']>[0]) =>
    registry.forContext(ctx).map((tool) => tool.name);

  it('dá à equipa todas as ferramentas e aos clientes só as do seu âmbito', () => {
    expect(names(staff)).toEqual([
      'get_collection_stats',
      'get_triage_stats',
      'get_triage_by_parish',
      'get_environmental_impact',
      'get_company_breakdown',
      'get_activity',
      'get_out_of_zone',
      'find_company',
      'get_help',
    ]);
    expect(names(member)).toEqual([
      'get_collection_stats',
      'get_triage_stats',
      'get_triage_by_parish',
      'get_environmental_impact',
      'get_help',
    ]);
    expect(names(manager)).toContain('get_company_breakdown');
    expect(names(individual)).not.toContain('get_company_breakdown');
  });

  it('não mostra os filtros de empresa e concelho no schema de um cliente', () => {
    const tool = registry.find(member, 'get_collection_stats');
    expect(Object.keys(tool.inputSchema(member).properties)).toEqual([
      'from',
      'to',
    ]);
    expect(Object.keys(tool.inputSchema(staff).properties)).toEqual([
      'from',
      'to',
      'companyId',
      'city',
    ]);
  });

  it('trata null como filtro omitido', async () => {
    const tool = registry.find(staff, 'get_collection_stats');
    const result = await tool.execute(staff, {
      from: '2026-10-01',
      to: '2026-10-31',
      companyId: null,
      city: 'Maia',
    });
    expect(result.appliedInput).toEqual({
      from: '2026-10-01',
      to: '2026-10-31',
      city: 'Maia',
    });
  });

  it('usa sempre o âmbito do cliente, mesmo que o modelo peça outra empresa', async () => {
    const tool = registry.find(member, 'get_collection_stats');
    const result = await tool.execute(member, {
      companyId: OTHER_COMPANY_ID,
      to: '2026-06-30',
    });

    for (const call of collectionRequestRepo.getTotals.mock.calls) {
      expect(call[0]).toMatchObject({
        companyId: COMPANY_ID,
        to: '2026-06-30',
      });
      expect(call[0].companyId).not.toBe(OTHER_COMPANY_ID);
    }
    expect(result.appliedInput).toEqual({
      companyId: COMPANY_ID,
      to: '2026-06-30',
    });
    expect(result.data).toMatchObject({ total: 4, totalWeightKg: 123.46 });
  });

  it('calcula o impacto ambiental com os mesmos blocos do dashboard', async () => {
    const tool = registry.find(staff, 'get_environmental_impact');
    const result = await tool.execute(staff, {
      from: '2026-01-01',
      to: '2026-03-31',
    });
    expect(result.data).toMatchObject({ landfillDivertedKg: 123.46 });
    expect(collectionRequestRepo.getTotals).toHaveBeenCalledWith({
      from: '2026-01-01',
      to: '2026-03-31',
    });
  });

  it('conta as peças por freguesia, da maior para a menor, no âmbito do cliente', async () => {
    itemRepo.aggregateByParish.mockResolvedValue([
      { parish: 'Avioso (São Pedro)', city: 'Maia', count: 40, quantity: 228 },
      { parish: '', city: '', count: 3, quantity: 12 },
    ]);
    const tool = registry.find(member, 'get_triage_by_parish');
    const result = await tool.execute(member, {
      from: '2026-01-01',
      companyId: OTHER_COMPANY_ID,
    });

    expect(itemRepo.aggregateByParish).toHaveBeenCalledWith(
      expect.objectContaining({ companyId: COMPANY_ID, from: '2026-01-01' }),
    );
    expect(result.data).toEqual({
      totalPieces: 240,
      byParish: [
        { parish: 'Avioso (São Pedro)', city: 'Maia', pieces: 228, count: 40 },
        { parish: 'Sem freguesia', city: '—', pieces: 12, count: 3 },
      ],
    });
  });

  it('dá a ajuda com as FAQ visíveis e só mostra o guia interno à equipa', async () => {
    faqRepo.findActiveWithItems.mockResolvedValue([
      {
        title: 'Perguntas Frequentes',
        status: FaqStatus.ACTIVE,
        items: [
          {
            title: 'Quem pode pedir?',
            description: 'Particulares e empresas.',
            visible: true,
            deletedAt: null,
          },
          {
            title: 'Escondida',
            description: 'x',
            visible: false,
            deletedAt: null,
          },
        ],
      },
    ] as never);

    const forClient = await registry
      .find(member, 'get_help')
      .execute(member, {});
    const forStaff = await registry.find(staff, 'get_help').execute(staff, {});

    const clientData = forClient.data as { guide: string; faq: unknown[] };
    const staffData = forStaff.data as { guide: string; faq: unknown[] };
    expect(clientData.faq).toEqual([
      {
        category: 'Perguntas Frequentes',
        question: 'Quem pode pedir?',
        answer: 'Particulares e empresas.',
      },
    ]);
    expect(staffData.guide.length).toBeGreaterThan(clientData.guide.length);
    expect(staffData.guide.startsWith(clientData.guide)).toBe(true);
  });

  it('rejeita datas mal formadas ou um intervalo invertido', async () => {
    const tool = registry.find(staff, 'get_triage_stats');
    await expect(
      tool.execute(staff, { from: '01/01/2026' }),
    ).rejects.toBeInstanceOf(ReportToolInputError);
    await expect(
      tool.execute(staff, { from: '2026-05-01', to: '2026-04-01' }),
    ).rejects.toBeInstanceOf(ReportToolInputError);
  });

  it('não envia ao modelo nomes de membros nem moradas', async () => {
    collectionRequestRepo.aggregateByMember.mockResolvedValue([
      { userId: 'u1', name: 'Ana Silva', count: 3, weightKg: 12.345 },
    ]);
    collectionRequestRepo.aggregateByAddress.mockResolvedValue([
      {
        addressId: 'a1',
        label: 'Rua das Flores, 10',
        count: 3,
        weightKg: 12.345,
      },
    ]);
    const tool = registry.find(staff, 'get_company_breakdown');
    const result = await tool.execute(staff, { companyId: COMPANY_ID });

    expect(result.data).toEqual({
      byMember: [{ label: 'Ana Silva', count: 3, weightKg: 12.35 }],
      byAddress: [{ label: 'Rua das Flores, 10', count: 3, weightKg: 12.35 }],
    });
    expect(JSON.stringify(result.modelView)).not.toContain('Ana Silva');
    expect(JSON.stringify(result.modelView)).not.toContain('Rua das Flores');
    expect(result.modelView).toEqual({
      byMember: [{ label: 'Membro 1', count: 3, weightKg: 12.35 }],
      byAddress: [{ label: 'Morada 1', count: 3, weightKg: 12.35 }],
    });
  });

  it('um gestor de empresa só vê a distribuição da própria empresa', async () => {
    collectionRequestRepo.aggregateByMember.mockResolvedValue([]);
    collectionRequestRepo.aggregateByAddress.mockResolvedValue([]);
    const tool = registry.find(manager, 'get_company_breakdown');
    await tool.execute(manager, { companyId: OTHER_COMPANY_ID });
    expect(collectionRequestRepo.aggregateByMember).toHaveBeenCalledWith(
      COMPANY_ID,
    );
  });
});
