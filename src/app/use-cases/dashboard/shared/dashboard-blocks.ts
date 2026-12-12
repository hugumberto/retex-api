import { ENVIRONMENTAL_FACTORS } from '../../../../domain/dashboard/environmental-factors';
import {
  CollectionRequestStatusCount,
  CollectionRequestTotals,
  CollectionRequestTrendPoint,
  CityWeight,
  DashboardScope,
  ICollectionRequestRepository,
} from '../../../../domain/collection-request/collection-request.repository';
import { IItemRepository } from '../../../../domain/item/item.repository';
import {
  CollectionRequestsStats,
  EnvironmentStats,
  TriageStats,
} from '../get-dashboard-stats-use-case/dashboard-stats.dto';

/**
 * Blocos de cálculo do dashboard, partilhados pelos use cases de dashboard e
 * pelas ferramentas do agente de relatórios. Existem para que os dois caminhos
 * deem exatamente os mesmos números: o mesmo arredondamento, os mesmos fatores
 * ambientais e a mesma regra para o total de peças.
 */

export const DASHBOARD_TREND_MONTHS = 12;

export const round = (value: number, decimals = 2): number => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

export const toCollectionRequestsStats = (input: {
  totals: CollectionRequestTotals;
  byStatus: CollectionRequestStatusCount[];
  trend: CollectionRequestTrendPoint[];
  byCity?: CityWeight[];
}): CollectionRequestsStats => ({
  total: input.totals.totalCollectionRequests,
  totalWeightKg: round(input.totals.totalWeight),
  totalEstimatedBags: input.totals.totalEstimatedBags,
  totalCollectedBags: input.totals.totalCollectedBags,
  byStatus: input.byStatus,
  trend: input.trend,
  ...(input.byCity
    ? { byCity: input.byCity.map((row) => ({ ...row, weightKg: round(row.weightKg) })) }
    : {}),
});

export const toEnvironmentStats = (totalWeightKg: number): EnvironmentStats => {
  const { CO2_KG_PER_KG, WATER_LITERS_PER_KG } = ENVIRONMENTAL_FACTORS;
  return {
    landfillDivertedKg: round(totalWeightKg),
    co2AvoidedKg: round(totalWeightKg * CO2_KG_PER_KG),
    waterSavedLiters: Math.round(totalWeightKg * WATER_LITERS_PER_KG),
    factors: {
      co2KgPerKg: CO2_KG_PER_KG,
      waterLitersPerKg: WATER_LITERS_PER_KG,
    },
  };
};

export const loadCollectionRequestsStats = async (
  repository: ICollectionRequestRepository,
  scope: DashboardScope,
  options: { includeByCity?: boolean } = {},
): Promise<CollectionRequestsStats> => {
  const [totals, byStatus, trend, byCity] = await Promise.all([
    repository.getTotals(scope),
    repository.countByStatus(scope),
    repository.getWeightTrend(DASHBOARD_TREND_MONTHS, scope),
    options.includeByCity ? repository.weightByCity(scope) : Promise.resolve(undefined),
  ]);
  return toCollectionRequestsStats({ totals, byStatus, trend, byCity });
};

export const loadTriageStats = async (
  repository: IItemRepository,
  scope: DashboardScope,
): Promise<TriageStats> => {
  const [byCondition, byDestination, byCategory, bySeason, byType, byBrand] =
    await Promise.all([
      repository.aggregateBy('condition', scope),
      repository.aggregateBy('destination', scope),
      repository.aggregateBy('category', scope),
      repository.aggregateBy('season', scope),
      repository.aggregateBy('type', scope),
      repository.aggregateByBrand(scope),
    ]);
  // Todo o item tem destino: a soma por destino conta todos os itens.
  const totalItems = byDestination.reduce((acc, row) => acc + row.count, 0);
  return { totalItems, byCondition, byDestination, byCategory, bySeason, byType, byBrand };
};

export const loadEnvironmentStats = async (
  repository: ICollectionRequestRepository,
  scope: DashboardScope,
): Promise<EnvironmentStats> => {
  const totals = await repository.getTotals(scope);
  return toEnvironmentStats(totals.totalWeight);
};
