import {
  aggregateVroObjectives,
  calculateVroAccountingImpact,
  type VroAccountingPolicy,
  type VroObjectiveProject,
} from "./vroObjectives";

export const DEFAULT_OE_VALUE_HURDLES = {
  growthFirstYearCashReturnPercent: 20,
  marginContributionPercentOfOpex: 5,
  afterTaxCapitalReturnPercent: 15,
} as const;

export function buildVroOeStrategyBridge(
  projects: VroObjectiveProject[],
  policy: VroAccountingPolicy,
) {
  const groups = new Map<string, VroObjectiveProject[]>();
  for (const project of [...new Map(projects.map(item => [item.projectId, item])).values()]) {
    const id = project.divisionId ?? "group";
    groups.set(id, [...(groups.get(id) ?? []), project]);
  }
  return [...groups.entries()].map(([divisionId, items]) => {
    const totals = aggregateVroObjectives(items);
    const accounting = calculateVroAccountingImpact(items, policy);
    const operatingExpenseDenominator = totals.opexEuros;
    const investmentDenominator = totals.investmentEuros;
    return {
      divisionId,
      operatingEntity: items.find(project => project.divisionName)?.divisionName ?? "Group",
      projectCount: items.length,
      investmentDenominator,
      operatingExpenseDenominator,
      growth: {
        currentEuros: totals.firstYearCashEuros,
        denominatorEuros: investmentDenominator,
        targetPercent: DEFAULT_OE_VALUE_HURDLES.growthFirstYearCashReturnPercent,
        targetEuros: investmentDenominator * DEFAULT_OE_VALUE_HURDLES.growthFirstYearCashReturnPercent / 100,
        currentPercent: investmentDenominator ? totals.firstYearCashEuros / investmentDenominator * 100 : null,
      },
      margin: {
        currentEuros: accounting.pretaxContributionEuros,
        denominatorEuros: operatingExpenseDenominator,
        targetPercent: DEFAULT_OE_VALUE_HURDLES.marginContributionPercentOfOpex,
        targetEuros: operatingExpenseDenominator * DEFAULT_OE_VALUE_HURDLES.marginContributionPercentOfOpex / 100,
        currentPercent: operatingExpenseDenominator
          ? accounting.pretaxContributionEuros / operatingExpenseDenominator * 100 : null,
      },
      capital: {
        currentEuros: accounting.afterTaxContributionEuros,
        denominatorEuros: investmentDenominator,
        targetPercent: DEFAULT_OE_VALUE_HURDLES.afterTaxCapitalReturnPercent,
        targetEuros: investmentDenominator * DEFAULT_OE_VALUE_HURDLES.afterTaxCapitalReturnPercent / 100,
        currentPercent: investmentDenominator
          ? accounting.afterTaxContributionEuros / investmentDenominator * 100 : null,
      },
    };
  }).sort((a, b) => a.operatingEntity.localeCompare(b.operatingEntity));
}
