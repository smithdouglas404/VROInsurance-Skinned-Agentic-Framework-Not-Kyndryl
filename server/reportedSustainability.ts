import type { ReportedSustainability, ReportedSustainabilityMetric } from "@shared/sustainabilityReport";
import { isPacificLifeReportTarget } from "./pacificLifeReportReconciliation";
import { PACIFIC_LIFE_SUPPLEMENTAL_FACTS } from "./pacificLifeSupplementalSources";

export { isPacificLifeReportTarget };

function isMetric(value: unknown): value is ReportedSustainabilityMetric {
  if (!value || typeof value !== "object") return false;
  const fact = value as Record<string, unknown>;
  if (!["Community", "Environment", "Responsible Investment"].includes(String(fact.category))) return false;
  if (!["id", "name", "displayValue", "period", "scope", "sourceUrl", "sourceQuote"].every(key => typeof fact[key] === "string" && fact[key])) return false;
  try {
    const url = new URL(fact.sourceUrl as string);
    return url.protocol === "https:" && url.hostname === "www.pacificlife.com" && fact.scope === "Pacific Life";
  } catch { return false; }
}

/** Prefer the reviewed saved source cache; never use generic modeled climate metrics. */
export function buildReportedSustainability(configId: string, companyName: string, sourceCache?: unknown): ReportedSustainability | null {
  if (!isPacificLifeReportTarget(configId, companyName)) return null;
  const cache = sourceCache as { companyName?: string; facts?: unknown[] } | undefined;
  const facts = cache?.companyName === companyName && Array.isArray(cache.facts)
    ? cache.facts
    : PACIFIC_LIFE_SUPPLEMENTAL_FACTS;
  const metrics = [...new Map(facts.filter(isMetric).map(fact => [fact.id, {
    id: fact.id, name: fact.name, displayValue: fact.displayValue, period: fact.period,
    scope: fact.scope, category: fact.category, sourceUrl: fact.sourceUrl, sourceQuote: fact.sourceQuote,
    qualifiers: Array.isArray(fact.qualifiers) ? fact.qualifiers.filter(q => typeof q === "string") : [],
  }])).values()];
  return {
    companyName,
    reportingBasis: "FY2025 disclosures and reviewed corporate social responsibility sources",
    scopeNotice: "Company-wide Pacific Life disclosures. These figures are not allocated to individual segments.",
    freshnessNotice: "Saved official-source data, not a live feed. Each metric retains its reported period; cumulative totals and future commitments are not annual results.",
    metrics,
    unavailable: [
      "Scope 1 and 2 emissions and reduction targets",
      "Financed-emissions targets and portfolio temperature",
      "Net-zero target year and SBTi validation",
      "Renewable-energy, electric-fleet and building-efficiency percentages",
      "ESG premiums and SDG investment targets",
    ],
  };
}

export function reportedClimateResponse(report: ReportedSustainability) {
  return {
    currency: "USD",
    currencySymbol: "$",
    reportedSustainability: report,
    // Preserve the legacy response structure without filling disclosure gaps
    // with unrelated targets, estimated emissions or invented percentages.
    headline: {},
    operational: {},
    targets: {},
    workforce: {},
    context: {},
    detail: {
      biodiversity: [], underwriting: [], investments: [],
      ownOpsEmissions: [], climateRisk: [], disclosure: [],
    },
    insights: [],
  };
}