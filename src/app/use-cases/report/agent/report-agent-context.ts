import { DashboardScope } from '../../../../domain/collection-request/collection-request.repository';
import { hasAnyRole } from '../../../../domain/user/role-hierarchy';
import { Role } from '../../../../domain/user/user-roles.entity';
import { CompanyContext } from '../../../services/company-context/company-context.service';
import { CompanyPermission } from '../../../../domain/company/company-profile.entity';

/** Perfis da equipa Retex: veem tudo e podem filtrar por empresa e concelho. */
export const STAFF_ROLES: readonly Role[] = [Role.OPS, Role.ADMIN];

/**
 * Quem está a pedir o relatório e o que pode ver.
 *
 * É construído no servidor, a partir do JWT e do contexto de empresa, antes de
 * o modelo entrar em cena. As ferramentas aplicam `fixedScope` sempre que
 * existe — o modelo nunca decide o âmbito.
 */
export interface ReportAgentContext {
  userId: string;
  roles: string[];
  isStaff: boolean;
  /** Âmbito fixo para clientes; ausente = global (equipa Retex). */
  fixedScope?: { companyId: string } | { userId: string };
  company?: { id: string; name: string };
  /** Membro com `REQUEST_VIEW_ALL`: pode ver a distribuição por membro (fase 2). */
  canViewMemberBreakdown: boolean;
}

export const buildReportAgentContext = (
  user: { sub: string; roles: string[] },
  companyContext: CompanyContext | null,
): ReportAgentContext => {
  const isStaff = hasAnyRole(user.roles, STAFF_ROLES);
  if (isStaff) {
    return {
      userId: user.sub,
      roles: user.roles,
      isStaff: true,
      canViewMemberBreakdown: true,
    };
  }
  if (companyContext) {
    return {
      userId: user.sub,
      roles: user.roles,
      isStaff: false,
      fixedScope: { companyId: companyContext.companyId },
      company: {
        id: companyContext.companyId,
        name: companyContext.company.name,
      },
      canViewMemberBreakdown: companyContext.permissions.includes(
        CompanyPermission.REQUEST_VIEW_ALL,
      ),
    };
  }
  return {
    userId: user.sub,
    roles: user.roles,
    isStaff: false,
    fixedScope: { userId: user.sub },
    canViewMemberBreakdown: false,
  };
};

/** Filtros que o modelo pode pedir. `companyId` e `city` só valem para staff. */
export interface RequestedFilters {
  from?: string;
  to?: string;
  companyId?: string;
  city?: string;
}

export interface AppliedScope {
  scope: DashboardScope;
  /** Campos que o modelo pediu e foram ignorados por estarem fora do âmbito. */
  ignored: string[];
}

/**
 * Âmbito efetivo de uma chamada de ferramenta. Para clientes, o âmbito fixo
 * prevalece sempre; o que o modelo tenha pedido para além disso é ignorado e
 * devolvido em `ignored`, para ficar registado.
 */
export const applyScope = (
  ctx: ReportAgentContext,
  requested: RequestedFilters,
): AppliedScope => {
  const period = { from: requested.from, to: requested.to };
  if (ctx.fixedScope) {
    const ignored = (['companyId', 'city'] as const).filter(
      (key) => requested[key],
    );
    return { scope: { ...ctx.fixedScope, ...period }, ignored };
  }
  return {
    scope: {
      ...period,
      companyId: requested.companyId || undefined,
      city: requested.city?.trim() || undefined,
    },
    ignored: [],
  };
};
