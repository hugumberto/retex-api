import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { CollectionRequestStatus } from '../../../../domain/collection-request/collection-request.entity';
import { ICollectionRequestRepository } from '../../../../domain/collection-request/collection-request.repository';
import { ICompanyRepository } from '../../../../domain/company/company.repository';
import { DATE_ONLY_PATTERN } from '../../../../domain/dashboard/date-range';
import { IItemRepository } from '../../../../domain/item/item.repository';
import { FaqStatus } from '../../../../domain/faq/faq-category.entity';
import { IFaqCategoryRepository } from '../../../../domain/faq/faq-category.repository';
import { DOMAIN_TOKENS } from '../../../../domain/tokens';
import { GetDashboardActivityUseCase } from '../../dashboard/get-dashboard-activity-use-case';
import { OUT_OF_ZONE_TOP_CITIES } from '../../dashboard/get-dashboard-stats-use-case';
import {
  loadCollectionRequestsStats,
  loadEnvironmentStats,
  loadTriageStats,
  round,
} from '../../dashboard/shared/dashboard-blocks';
import { PORTAL_GUIDE_COMMON, PORTAL_GUIDE_STAFF } from './portal-guide';
import {
  applyScope,
  ReportAgentContext,
  RequestedFilters,
} from './report-agent-context';

/** JSON Schema de input (sem limites numéricos nem de texto: a validação é feita com zod). */
export type ToolInputSchema = {
  type: 'object';
  properties: Record<string, unknown>;
  required: string[];
  additionalProperties: false;
};

export interface ReportToolResult {
  /** Resultado real: é o que fica no dataset e o que o resolver usa. */
  data: unknown;
  /** O que o modelo vê, quando difere de `data` (ex.: nomes pseudonimizados). */
  modelView?: unknown;
  /** Input efetivamente aplicado, para o registo e para repetir o relatório. */
  appliedInput: Record<string, unknown>;
}

export interface ReportTool {
  name: string;
  description: string;
  isAvailable(ctx: ReportAgentContext): boolean;
  inputSchema(ctx: ReportAgentContext): ToolInputSchema;
  /** Texto curto, em PT-PT, para o progresso no portal. */
  label(input: Record<string, unknown>): string;
  execute(
    ctx: ReportAgentContext,
    rawInput: unknown,
  ): Promise<ReportToolResult>;
}

/** Erro de input que deve voltar ao modelo como `tool_result` com `is_error`. */
export class ReportToolInputError extends Error {}

// ---------------------------------------------------------------------------
// Validação de input

const dateOnly = z
  .string()
  .regex(DATE_ONLY_PATTERN, 'Use o formato YYYY-MM-DD');

const periodSchema = z
  .object({
    from: dateOnly.optional(),
    to: dateOnly.optional(),
    companyId: z.string().uuid().optional(),
    city: z.string().max(120).optional(),
  })
  .strip()
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: '`from` tem de ser anterior ou igual a `to`',
  });

// Um modelo às vezes escreve `null` num filtro que não quer; é o mesmo que
// omiti-lo.
const withoutNulls = (raw: unknown): unknown =>
  raw && typeof raw === 'object' && !Array.isArray(raw)
    ? Object.fromEntries(
        Object.entries(raw as Record<string, unknown>).filter(
          ([, value]) => value !== null,
        ),
      )
    : raw;

const parseWith = <T>(schema: z.ZodType<T>, raw: unknown): T => {
  const parsed = schema.safeParse(withoutNulls(raw) ?? {});
  if (!parsed.success) {
    throw new ReportToolInputError(
      parsed.error.issues
        .map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`)
        .join('; '),
    );
  }
  return parsed.data;
};

const PERIOD_PROPERTIES = {
  from: {
    type: 'string',
    format: 'date',
    description:
      'Início do período (YYYY-MM-DD, inclusive). Omitir = desde sempre.',
  },
  to: {
    type: 'string',
    format: 'date',
    description: 'Fim do período (YYYY-MM-DD, inclusive). Omitir = até hoje.',
  },
};

const STAFF_FILTER_PROPERTIES = {
  companyId: {
    type: 'string',
    format: 'uuid',
    description: 'Restringe a uma empresa. Obter o id com find_company.',
  },
  city: {
    type: 'string',
    description: 'Restringe ao concelho da morada da recolha.',
  },
};

const objectSchema = (
  properties: Record<string, unknown>,
  required: string[] = [],
): ToolInputSchema => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});

const periodInputSchema = (ctx: ReportAgentContext): ToolInputSchema =>
  objectSchema(
    ctx.isStaff
      ? { ...PERIOD_PROPERTIES, ...STAFF_FILTER_PROPERTIES }
      : { ...PERIOD_PROPERTIES },
  );

const formatPeriod = (input: Record<string, unknown>): string => {
  const fmt = (value: unknown) =>
    typeof value === 'string'
      ? value.split('-').reverse().join('/')
      : undefined;
  const from = fmt(input.from);
  const to = fmt(input.to);
  if (from && to) return `${from}–${to}`;
  if (from) return `desde ${from}`;
  if (to) return `até ${to}`;
  return 'desde sempre';
};

// ---------------------------------------------------------------------------

@Injectable()
export class ReportToolRegistry {
  private readonly logger = new Logger(ReportToolRegistry.name);
  private readonly tools: ReportTool[];

  constructor(
    @Inject(DOMAIN_TOKENS.COLLECTION_REQUEST_REPOSITORY)
    private readonly collectionRequestRepository: ICollectionRequestRepository,
    @Inject(DOMAIN_TOKENS.ITEM_REPOSITORY)
    private readonly itemRepository: IItemRepository,
    @Inject(DOMAIN_TOKENS.COMPANY_REPOSITORY)
    private readonly companyRepository: ICompanyRepository,
    private readonly getDashboardActivityUseCase: GetDashboardActivityUseCase,
    @Inject(DOMAIN_TOKENS.FAQ_CATEGORY_REPOSITORY)
    private readonly faqCategoryRepository: IFaqCategoryRepository,
  ) {
    this.tools = [
      this.collectionStatsTool(),
      this.triageStatsTool(),
      this.triageByParishTool(),
      this.environmentalImpactTool(),
      this.companyBreakdownTool(),
      this.activityTool(),
      this.outOfZoneTool(),
      this.findCompanyTool(),
      this.helpTool(),
    ];
  }

  /** Ferramentas visíveis para este utilizador, por ordem estável (cache do prompt). */
  forContext(ctx: ReportAgentContext): ReportTool[] {
    return this.tools.filter((tool) => tool.isAvailable(ctx));
  }

  find(ctx: ReportAgentContext, name: string): ReportTool | undefined {
    return this.forContext(ctx).find((tool) => tool.name === name);
  }

  /** Aplica o âmbito e regista quando o modelo tentou sair dele. */
  private scoped(
    ctx: ReportAgentContext,
    toolName: string,
    requested: RequestedFilters,
  ) {
    const applied = applyScope(ctx, requested);
    if (applied.ignored.length) {
      this.logger.warn(
        `Filtros fora do âmbito ignorados em ${toolName}: ${applied.ignored.join(', ')} (user ${ctx.userId})`,
      );
    }
    const { scope } = applied;
    return {
      scope,
      appliedInput: Object.fromEntries(
        Object.entries(scope).filter(([, value]) => value !== undefined),
      ),
    };
  }

  private collectionStatsTool(): ReportTool {
    return {
      name: 'get_collection_stats',
      description:
        'Solicitações de recolha no período: total, peso recolhido (kg), sacos estimados vs. recolhidos, contagem por estado, tendência mensal dos últimos 12 meses (peso e nº) e peso por concelho. As solicitações contam pela data de criação.',
      isAvailable: () => true,
      inputSchema: periodInputSchema,
      label: (input) => `Recolhas ${formatPeriod(input)}`,
      execute: async (ctx, raw) => {
        const input = parseWith(periodSchema, raw);
        const { scope, appliedInput } = this.scoped(
          ctx,
          'get_collection_stats',
          input,
        );
        const data = await loadCollectionRequestsStats(
          this.collectionRequestRepository,
          scope,
          {
            includeByCity: true,
          },
        );
        return { data, appliedInput };
      },
    };
  }

  private triageStatsTool(): ReportTool {
    return {
      name: 'get_triage_stats',
      description:
        'Peças triadas no período: total de linhas e quantidades por condição, destino (reutilização, upcycling, reciclagem…), categoria, estação, tipo e marca. As peças contam pela data da triagem. `count` = linhas registadas; `quantity` = peças.',
      isAvailable: () => true,
      inputSchema: periodInputSchema,
      label: (input) => `Triagem ${formatPeriod(input)}`,
      execute: async (ctx, raw) => {
        const input = parseWith(periodSchema, raw);
        const { scope, appliedInput } = this.scoped(
          ctx,
          'get_triage_stats',
          input,
        );
        const data = await loadTriageStats(this.itemRepository, scope);
        return { data, appliedInput };
      },
    };
  }

  private triageByParishTool(): ReportTool {
    return {
      name: 'get_triage_by_parish',
      description:
        'Peças triadas no período agrupadas pela freguesia (e concelho) da morada da recolha, da maior para a menor. `quantity` = peças; `count` = linhas registadas. `parish` vazio = recolha sem freguesia na morada. As peças contam pela data da triagem.',
      isAvailable: () => true,
      inputSchema: periodInputSchema,
      label: (input) => `Peças por freguesia ${formatPeriod(input)}`,
      execute: async (ctx, raw) => {
        const input = parseWith(periodSchema, raw);
        const { scope, appliedInput } = this.scoped(
          ctx,
          'get_triage_by_parish',
          input,
        );
        const rows = await this.itemRepository.aggregateByParish(scope);
        const data = {
          totalPieces: rows.reduce((acc, row) => acc + row.quantity, 0),
          byParish: rows.map((row) => ({
            parish: row.parish || 'Sem freguesia',
            city: row.city || '—',
            pieces: row.quantity,
            count: row.count,
          })),
        };
        return { data, appliedInput };
      },
    };
  }

  private environmentalImpactTool(): ReportTool {
    return {
      name: 'get_environmental_impact',
      description:
        'Impacto ambiental estimado no período: kg desviados de aterro, kg de CO2e evitados e litros de água poupados, com os fatores de conversão usados. São estimativas — diga-o no relatório.',
      isAvailable: () => true,
      inputSchema: periodInputSchema,
      label: (input) => `Impacto ambiental ${formatPeriod(input)}`,
      execute: async (ctx, raw) => {
        const input = parseWith(periodSchema, raw);
        const { scope, appliedInput } = this.scoped(
          ctx,
          'get_environmental_impact',
          input,
        );
        const data = await loadEnvironmentStats(
          this.collectionRequestRepository,
          scope,
        );
        return { data, appliedInput };
      },
    };
  }

  private companyBreakdownTool(): ReportTool {
    const staffSchema = z.object({ companyId: z.string().uuid() }).strip();
    return {
      name: 'get_company_breakdown',
      description:
        'Distribuição das recolhas de uma empresa por membro (quem pediu) e por morada de recolha: nº de solicitações e peso (kg). Conta desde sempre — não aceita período. Os nomes chegam-lhe como "Membro N" / "Morada N"; o relatório mostra os nomes reais.',
      isAvailable: (ctx) =>
        ctx.isStaff || (Boolean(ctx.company) && ctx.canViewMemberBreakdown),
      inputSchema: (ctx) =>
        ctx.isStaff
          ? objectSchema(
              { companyId: STAFF_FILTER_PROPERTIES.companyId },
              ['companyId'],
            )
          : objectSchema({}),
      label: () => 'Distribuição por membro e morada',
      execute: async (ctx, raw) => {
        const companyId = ctx.isStaff
          ? parseWith(staffSchema, raw).companyId
          : ctx.company?.id;
        if (!companyId) {
          throw new ReportToolInputError(
            'Sem empresa no âmbito deste utilizador.',
          );
        }
        const [byMember, byAddress] = await Promise.all([
          this.collectionRequestRepository.aggregateByMember(companyId),
          this.collectionRequestRepository.aggregateByAddress(companyId),
        ]);
        const data = {
          byMember: byMember.map((row) => ({
            label: row.name,
            count: row.count,
            weightKg: round(row.weightKg),
          })),
          byAddress: byAddress.map((row) => ({
            label: row.label,
            count: row.count,
            weightKg: round(row.weightKg),
          })),
        };
        // Nomes de pessoas e moradas não saem para o modelo: vê rótulos
        // genéricos na mesma ordem, e o resolver usa os reais.
        const modelView = {
          byMember: data.byMember.map((row, index) => ({
            ...row,
            label: `Membro ${index + 1}`,
          })),
          byAddress: data.byAddress.map((row, index) => ({
            ...row,
            label: `Morada ${index + 1}`,
          })),
        };
        return { data, modelView, appliedInput: { companyId } };
      },
    };
  }

  private activityTool(): ReportTool {
    const schema = z
      .object({ from: dateOnly.optional(), to: dateOnly.optional() })
      .strip();
    return {
      name: 'get_activity',
      description:
        'Atividade operacional no período (toda a operação): solicitações criadas, recolhas efetuadas (sacos vinculados), triagens feitas e peças lançadas na triagem.',
      isAvailable: (ctx) => ctx.isStaff,
      inputSchema: () => objectSchema({ ...PERIOD_PROPERTIES }),
      label: (input) => `Atividade ${formatPeriod(input)}`,
      execute: async (_ctx, raw) => {
        const input = parseWith(schema, raw);
        const data = await this.getDashboardActivityUseCase.call(input);
        return { data, appliedInput: { ...input } };
      },
    };
  }

  private outOfZoneTool(): ReportTool {
    return {
      name: 'get_out_of_zone',
      description:
        'Procura fora da zona de cobertura (toda a operação, desde sempre): nº de solicitações fora de zona e os concelhos com mais pedidos. Útil para decidir expansão.',
      isAvailable: (ctx) => ctx.isStaff,
      inputSchema: () => ({
        type: 'object',
        properties: {},
        required: [],
        additionalProperties: false,
      }),
      label: () => 'Procura fora de zona',
      execute: async () => {
        const [byStatus, topCities] = await Promise.all([
          this.collectionRequestRepository.countByStatus(),
          this.collectionRequestRepository.countOutOfZoneByCity(
            OUT_OF_ZONE_TOP_CITIES,
          ),
        ]);
        const totalCollectionRequests =
          byStatus.find(
            (row) => row.status === CollectionRequestStatus.OUT_OF_ZONE,
          )?.count ?? 0;
        return {
          data: { totalCollectionRequests, topCities },
          appliedInput: {},
        };
      },
    };
  }

  private findCompanyTool(): ReportTool {
    const schema = z
      .object({ query: z.string().trim().min(2).max(100) })
      .strip();
    return {
      name: 'find_company',
      description:
        'Procura empresas pelo nome (até 10 resultados) e devolve o id a usar em companyId. Use-a sempre que o pedido nomeia uma empresa.',
      isAvailable: (ctx) => ctx.isStaff,
      inputSchema: () => ({
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Nome ou parte do nome da empresa.',
          },
        },
        required: ['query'],
        additionalProperties: false,
      }),
      label: (input) => `Procurar empresa "${String(input.query ?? '')}"`,
      execute: async (_ctx, raw) => {
        const { query } = parseWith(schema, raw);
        const result = await this.companyRepository.findByFiltersWithPagination(
          { search: query },
          { page: 1, limit: 10 },
        );
        const data = result.data.map((company) => ({
          id: company.id,
          name: company.name,
        }));
        return { data, appliedInput: { query } };
      },
    };
  }
  private helpTool(): ReportTool {
    return {
      name: 'get_help',
      description:
        'Guia do portal e da operação Retex (menus, estados dos pedidos, perfis e permissões, processos) e as perguntas frequentes publicadas. Use-a para responder a dúvidas sobre como o sistema funciona. Responda só com o que estiver aqui.',
      isAvailable: () => true,
      inputSchema: () => ({
        type: 'object',
        properties: {},
        required: [],
        additionalProperties: false,
      }),
      label: () => 'Consultar a ajuda do portal',
      execute: async (ctx) => {
        const categories =
          await this.faqCategoryRepository.findActiveWithItems();
        const faq = categories
          .filter((category) => category.status === FaqStatus.ACTIVE)
          .flatMap((category) =>
            (category.items ?? [])
              .filter((item) => item.visible && !item.deletedAt)
              .map((item) => ({
                category: category.title,
                question: item.title,
                answer: item.description,
              })),
          );
        const guide = ctx.isStaff
          ? `${PORTAL_GUIDE_COMMON}\n\n${PORTAL_GUIDE_STAFF}`
          : PORTAL_GUIDE_COMMON;
        return { data: { guide, faq }, appliedInput: {} };
      },
    };
  }
}
