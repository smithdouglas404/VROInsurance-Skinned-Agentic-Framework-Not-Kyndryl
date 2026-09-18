/**
 * Illustrative investment cases, NOT Pacific Life forecasts or reported results.
 * Explicit operating assumptions drive each return; percentages are never assigned.
 * Existing Pacific project budgets are expressed in USD millions, including legacy "USD" rows.
 */
export const PACIFIC_RETURN_CONFIG_ID = "915234c6-c6d5-475c-99b1-59d117a28e42";
export type PacificReturnDriver = {
  label: string;
  annualBenefitMillions: number;
  assumption: string;
  volume: number;
  unitValueDollars: number;
  volumeUnit?: string;
  unitValueLabel?: string;
};
export type PacificReturnCase = {
  annualOperatingCostMillions: number;
  benefitDrivers: PacificReturnDriver[];
  ramp: number[];
  strategicRationale: string;
  validationNeeded: string;
};
const driver = (
  label: string,
  volume: number,
  unitValueDollars: number,
  assumption: string,
  volumeUnit?: string,
  unitValueLabel?: string,
): PacificReturnDriver => ({
  label,
  volume,
  unitValueDollars,
  annualBenefitMillions: volume * unitValueDollars / 1e6,
  assumption,
  volumeUnit,
  unitValueLabel,
});

export const pacificReturnCases: Record<string, PacificReturnCase> = {
  "PROJ-INV-001": {
    annualOperatingCostMillions: 0.9, ramp: [.25, .65, .9, 1, 1],
    benefitDrivers: [
      driver("External diligence spend avoided", 25_000, 120, "25,000 outsourced diligence hours avoided annually × $120/hour; not assumed investment alpha.", "outsourced diligence hours", "per hour"),
      driver("Research subscriptions consolidated", 1, 800_000, "$0.8m of duplicate annual vendor contracts retired.", "annual contract bundle", "per bundle"),
    ],
    strategicRationale: "Increase alternative-investment sourcing capacity without assuming higher asset returns.",
    validationNeeded: "Validate outsourced workload, cancellable contracts, and adoption by investment teams.",
  },
  "DIV-RE-segproj-2": {
    annualOperatingCostMillions: 2.8, ramp: [.25, .6, .85, 1, 1],
    benefitDrivers: [
      driver("Client servicing cost removed", 150_000, 50, "150,000 annual service requests migrated × $50 avoidable external/variable cost.", "service requests migrated", "per request"),
      driver("Retained contract contribution", 100, 120_000, "100 contract renewals retained × $120,000 annual contribution after claims and capital charges; attribution must be proven.", "contract renewals retained", "per renewal"),
    ],
    strategicRationale: "Improve reinsurer-client service and retention, rather than count retained premiums as profit.",
    validationNeeded: "Validate renewal attribution, contract margins, digital adoption, and actual service-cost removals.",
  },
  "DIV-INST-segproj-2": {
    annualOperatingCostMillions: 3.1, ramp: [.3, .7, .9, 1, 1],
    benefitDrivers: [
      driver("External reporting and reconciliation costs", 120, 120_000, "120 contractor-equivalent roles × $120,000 annual cost removed across reporting processes.", "contractor-equivalent roles", "per role"),
      driver("Reporting systems retired", 1, 4_000_000, "$4m annual legacy reporting licenses/support retired.", "annual contract bundle", "per bundle"),
    ],
    strategicRationale: "Meet reporting obligations and strengthen controls; negative financial ROI does not remove mandatory obligations. Avoided fines are not monetized.",
    validationNeeded: "Confirm program scope, mandatory minimum, retirement commitments, and whether a lower-cost option meets the same obligations.",
  },
  "PROJ-RE-002": {
    annualOperatingCostMillions: 1.8, ramp: [.1, .4, .7, .9, 1],
    benefitDrivers: [
      driver("Incremental protection contribution", 180_000, 42, "180,000 incremental in-force policies at maturity × $42 annual contribution after claims, distribution, and capital charges.", "in-force policies", "per policy"),
    ],
    strategicRationale: "Build India protection distribution and profitable policy volume, with a slower market-entry ramp.",
    validationNeeded: "Validate local approvals, distribution conversion, persistency, claims experience, and allocated capital.",
  },
  "re-ai-governance": {
    annualOperatingCostMillions: 5.5, ramp: [.15, .45, .75, 1, 1],
    benefitDrivers: [
      driver("External validation and privacy review spend", 160, 180_000, "160 external specialist-equivalent roles × $180,000 annual spend consolidated through reusable controls.", "specialist-equivalent roles", "per role"),
      driver("Governance tooling consolidation", 1, 7_000_000, "$7m annual duplicate model-governance, evidence, and privacy tooling retired.", "annual contract bundle", "per bundle"),
    ],
    strategicRationale: "Enable accountable underwriting AI and privacy compliance. Reduced legal/model risk is a separate non-monetized benefit.",
    validationNeeded: "The large existing budget requires enterprise-wide scope validation; verify addressable external spend and assess a phased, lower-cost alternative.",
  },
  "re-japan-alm": {
    annualOperatingCostMillions: 6.2, ramp: [.15, .5, .8, 1, 1],
    benefitDrivers: [
      driver("External ALM and transaction operations spend", 180, 170_000, "180 contractor-equivalent roles × $170,000 annual cost removed across ALM assurance and transaction operations.", "contractor-equivalent roles", "per role"),
      driver("Data and platform costs retired", 1, 12_000_000, "$12m annual overlapping ALM data/platform support retired; no asset yield or capital release assumed.", "annual contract bundle", "per bundle"),
    ],
    strategicRationale: "Support funded reinsurance execution and asset-liability assurance without claiming investment outperformance.",
    validationNeeded: "Confirm portfolio scale, Japanese regulatory requirements, outsourced cost baseline, and existing budget scope.",
  },
  "re-operational-resilience": {
    annualOperatingCostMillions: 3.4, ramp: [.35, .7, .95, 1, 1],
    benefitDrivers: [
      driver("Duplicate resilience infrastructure retired", 1, 12_500_000, "$12.5m annual hosting, backup, and recovery contracts eliminated after migration.", "annual contract bundle", "per bundle"),
      driver("External control testing effort removed", 35_000, 110, "35,000 annual outsourced test/evidence hours avoided × $110/hour.", "outsourced test/evidence hours", "per hour"),
    ],
    strategicRationale: "Improve recovery and cyber controls. Avoided cyber losses and outage revenue are not treated as guaranteed cash benefits.",
    validationNeeded: "Validate decommission dates, contractual savings, recovery objectives, and residual risk.",
  },
  "PROJ-CM-001": {
    annualOperatingCostMillions: 2.1, ramp: [.2, .55, .85, 1, 1],
    benefitDrivers: [
      driver("Incremental RILA contribution", 16_000, 850, "16,000 incremental in-force contracts × $850 annual contribution after distribution, hedging, and capital charges.", "in-force contracts", "per contract"),
    ],
    strategicRationale: "Expand profitable RILA distribution, not simply sales volume.",
    validationNeeded: "Validate incremental versus cannibalized sales, hedging economics, persistency, and capital-adjusted margins.",
  },
  "PROJ-CM-002": {
    annualOperatingCostMillions: 1.7, ramp: [.4, .75, .95, 1, 1],
    benefitDrivers: [
      driver("Outsourced contacts deflected", 900_000, 5.5, "900,000 annual resolved contacts deflected × $5.50 marginal outsourced cost; only successfully resolved contacts count.", "resolved contacts deflected", "per contact"),
      driver("Search/support software retired", 1, 1_200_000, "$1.2m annual legacy search and support-tool spend retired.", "annual contract bundle", "per bundle"),
    ],
    strategicRationale: "Improve service access and unit costs while maintaining answer quality and escalation.",
    validationNeeded: "Validate deflection without repeat contacts, unit costs, model operating costs, and measurable contract reductions.",
  },
  "PROJ-INST-001": {
    annualOperatingCostMillions: 2.4, ramp: [.1, .45, .8, 1, 1],
    benefitDrivers: [
      driver("Incremental PRT contribution", 3, 4_800_000, "Three incremental jumbo transactions at mature run rate × $4.8m annualized contribution after pricing, longevity risk, and capital charges.", "jumbo transactions", "per transaction"),
    ],
    strategicRationale: "Enable additional economically attractive pension risk transfers; project cost excludes insurance transaction capital.",
    validationNeeded: "Validate deal pipeline and annual contribution recognition; include transaction capital separately in enterprise capital allocation.",
  },
  "PROJ-WB-001": {
    annualOperatingCostMillions: 1.4, ramp: [.3, .65, .9, 1, 1],
    benefitDrivers: [
      driver("Benefits administration cost removed", 220_000, 16, "220,000 covered members × $16 annual avoidable administration cost.", "covered members", "per member"),
      driver("Retained employer contribution", 85, 28_000, "85 incremental retained employer groups × $28,000 annual contribution after claims and servicing.", "employer groups retained", "per group"),
    ],
    strategicRationale: "Improve employer/member experience and retention; excludes quote and underwriting savings claimed by separate projects.",
    validationNeeded: "Validate covered lives, employer retention attribution, and non-overlap with quote/enrollment and underwriting initiatives.",
  },
  "PROJ-RE-001": {
    annualOperatingCostMillions: 2, ramp: [.25, .6, .85, 1, 1],
    benefitDrivers: [
      driver("Paid manual underwriting work removed", 450_000 * (12 / 60), 65, "450,000 eligible applications annually × 12 minutes avoided × $65/hour; savings require reduced paid external/overtime work.", "underwriting hours avoided", "per hour"),
      driver("Incremental platform contribution", 18_000, 350, "18,000 additional completed applications × $350 net platform contribution, excluding savings above.", "completed applications", "per application"),
    ],
    strategicRationale: "Improve underwriting throughput and platform economics with human oversight; no claims-selection uplift assumed.",
    validationNeeded: "Validate eligible AI Engine volume (not total platform volume), handling time, monetization, accuracy, and paid-cost removal.",
  },
  "re-capital-controls": {
    annualOperatingCostMillions: 6, ramp: [.2, .55, .85, 1, 1],
    benefitDrivers: [
      driver("External deal control/reconciliation cost", 210, 160_000, "210 external specialist-equivalent roles × $160,000 annual cost removed across global transaction processes.", "specialist-equivalent roles", "per role"),
      driver("Control platform and advisory consolidation", 1, 14_000_000, "$14m annual duplicate platform and advisory contracts retired; no released regulatory capital treated as income.", "annual contract bundle", "per bundle"),
    ],
    strategicRationale: "Standardize multi-region Capital Solutions controls and execution. Capital released is not revenue.",
    validationNeeded: "Validate global spend baseline, feasible contract exits, control coverage, and scope proportionality to the existing budget.",
  },
  "re-netherlands-longevity": {
    annualOperatingCostMillions: 3.5, ramp: [.2, .65, .9, 1, 1],
    benefitDrivers: [
      driver("Longevity data administration cost removed", 1_200_000, 13, "1.2m administered records × $13 annual avoidable reconciliation/administration cost.", "administered records", "per record"),
      driver("Data processing contracts retired", 1, 6_500_000, "$6.5m annual overlapping data processing and reporting vendor spend retired.", "annual contract bundle", "per bundle"),
    ],
    strategicRationale: "Strengthen longevity exposure data and post-close controls; no speculative mortality gains included.",
    validationNeeded: "Validate covered records, cost per record, vendor exits, and whether the budget is proportionate to the transaction portfolio.",
  },
  "DIV-INV-segproj-1": {
    annualOperatingCostMillions: 5, ramp: [.25, .6, .9, 1, 1],
    benefitDrivers: [
      driver("Risk and monitoring platforms retired", 1, 18_000_000, "$18m annual duplicate monitoring systems, data, and support costs retired.", "annual contract bundle", "per bundle"),
      driver("External monitoring/reconciliation work", 110, 150_000, "110 external specialist-equivalent roles × $150,000 annual spend removed.", "specialist-equivalent roles", "per role"),
    ],
    strategicRationale: "Improve exposure visibility and control evidence. Avoided investment losses are not booked as project cash returns.",
    validationNeeded: "Validate investment operations spend baseline, decommission commitments, and enterprise scope of the existing budget.",
  },
  "DIV-INV-segproj-2": {
    annualOperatingCostMillions: 2.2, ramp: [.2, .6, .85, 1, 1],
    benefitDrivers: [
      driver("Duplicate asset data feeds retired", 1, 7_400_000, "$7.4m annual redundant asset data licensing and integration spend retired.", "annual contract bundle", "per bundle"),
      driver("External data remediation work removed", 42_000, 100, "42,000 annual outsourced remediation hours × $100/hour avoided.", "outsourced remediation hours", "per hour"),
    ],
    strategicRationale: "Improve asset data lineage and valuation readiness, without duplicating monitoring-platform benefits.",
    validationNeeded: "Validate licensor exit rights, data lineage coverage, actual remediation spend, and benefit ownership.",
  },
  "PROJ-CORP-001": {
    annualOperatingCostMillions: 2.6, ramp: [.15, .45, .8, 1, 1],
    benefitDrivers: [
      driver("Contractor-to-employee cost differential", 240, 38_000, "240 roles converted from contractors to employees × $38,000 annual net cost differential after salary/benefits.", "roles converted", "per role"),
      driver("Recruiting agency spend avoided", 120, 15_000, "120 hires annually × $15,000 external agency fees avoided.", "hires", "per hire"),
    ],
    strategicRationale: "Build workforce capacity and talent access; excludes speculative productivity uplift and counts incremental occupancy as operating cost.",
    validationNeeded: "Validate hiring ramp, compensation differentials, occupancy commitments, attrition, and contractor reductions.",
  },
  "PROJ-CORP-002": {
    annualOperatingCostMillions: 2.3, ramp: [.35, .7, .95, 1, 1],
    benefitDrivers: [
      driver("Back-office processing cost removed", 1_400_000, 7.5, "1.4m annual back-office transactions × $7.50 avoidable paid processing cost; excludes quote/enrollment and underwriting.", "back-office transactions", "per transaction"),
      driver("Rework cost removed", 45_000, 30, "45,000 fewer annual exceptions × $30 incremental rework cost.", "exceptions avoided", "per exception"),
    ],
    strategicRationale: "Lower back-office unit costs and errors; separate its benefits from customer service and underwriting automation.",
    validationNeeded: "Validate eligible transaction volumes, straight-through completion, exception rate, and cashable staffing/vendor changes.",
  },
  "PROJ-INST-002": {
    annualOperatingCostMillions: 1.6, ramp: [.15, .45, .8, 1, 1],
    benefitDrivers: [
      driver("Incremental GLWB contribution", 24_000, 310, "24,000 incremental in-force participants × $310 annual contribution after guarantees, hedging, distribution, and capital charges.", "in-force participants", "per participant"),
    ],
    strategicRationale: "Expand institutional retirement-income access on a capital-adjusted basis.",
    validationNeeded: "Validate plan adoption, take-up, guarantee/hedging cost, and cannibalization of existing products.",
  },
  "PROJ-WB-002": {
    annualOperatingCostMillions: 1.9, ramp: [.3, .65, .9, 1, 1],
    benefitDrivers: [
      driver("Quote/enrollment processing cost removed", 400_000, 11, "400,000 annual quote/enrollment transactions × $11 avoidable processing cost.", "quote/enrollment transactions", "per transaction"),
      driver("Incremental new-group contribution", 150, 26_000, "150 additional employer groups × $26,000 annual contribution; excludes retained groups and underwriting savings.", "additional employer groups", "per group"),
    ],
    strategicRationale: "Improve broker quote-to-bind and enrollment conversion, with separate ownership of new-group benefits.",
    validationNeeded: "Validate funnel conversion, incremental group economics, processing costs, and adoption by brokers.",
  },
  "PROJ-WB-003": {
    annualOperatingCostMillions: 2.4, ramp: [.2, .55, .85, 1, 1],
    benefitDrivers: [
      driver("Paid underwriting review work removed", 260_000 * (18 / 60), 70, "260,000 eligible workforce-benefits cases × 18 minutes avoided × $70/hour, contingent on paid-cost reduction.", "underwriting hours avoided", "per hour"),
      driver("External evidence review spend removed", 75_000, 38, "75,000 document/evidence reviews automated × $38 external fee avoided; separate from paid handling hours.", "evidence reviews", "per review"),
    ],
    strategicRationale: "Reduce workforce-benefits underwriting effort while protecting decision quality; distinct from UnderwriteMe's reinsurance scope.",
    validationNeeded: "Validate case eligibility, non-overlapping review costs, accuracy, human review requirements, and ongoing AI costs.",
  },
};

export interface PacificLifeReturnModel extends PacificReturnCase {
  horizonYears: number;
  initialInvestmentMillions: number;
  annualCashFlowsMillions: number[];
  totalBenefitsMillions: number;
  totalCostsMillions: number;
  roiPercent: number;
  irrPercent: number | null;
  paybackMonths: number | null;
  npvMillions: number;
  discountRatePercent: number;
  downsideRoiPercent: number;
  upsideRoiPercent: number;
}
const round = (n: number) => Math.round(n * 100) / 100;

export function calculatePacificReturnModel(definition: PacificReturnCase, investment: number): PacificLifeReturnModel {
  const horizonYears = definition.ramp.length;
  const annualBenefit = definition.benefitDrivers.reduce((sum, d) => sum + d.annualBenefitMillions, 0);
  const gross = definition.ramp.map(r => annualBenefit * r);
  const cashflows = gross.map(b => b - definition.annualOperatingCostMillions);
  const benefits = gross.reduce((a, b) => a + b, 0);
  const costs = investment + definition.annualOperatingCostMillions * horizonYears;
  const npvAt = (rate: number) => -investment + cashflows.reduce((sum, cf, i) => sum + cf / (1 + rate) ** (i + 1), 0);
  // Cash flows have at most one sign change: initial ramp may lose money, then grow.
  let low = -.999999, high = 1;
  let irrPercent: number | null = null;
  // Keep expanding until even exceptionally high, but finite, scenario returns
  // are bracketed. A fixed 1,000%/1e9 ceiling incorrectly reported no IRR.
  while (npvAt(high) > 0 && high < Number.MAX_VALUE / 4) high *= 2;
  if (npvAt(low) > 0 && npvAt(high) <= 0) {
    for (let i = 0; i < 120; i++) {
      const mid = (low + high) / 2;
      if (npvAt(mid) > 0) low = mid; else high = mid;
    }
    irrPercent = round((low + high) / 2 * 100);
  }
  let cumulative = -investment;
  let paybackMonths: number | null = null;
  cashflows.forEach((cf, i) => {
    if (paybackMonths === null && cumulative < 0 && cumulative + cf >= 0)
      paybackMonths = round((i + -cumulative / cf) * 12);
    cumulative += cf;
  });
  return {
    ...definition, horizonYears, initialInvestmentMillions: investment,
    annualCashFlowsMillions: cashflows.map(round),
    totalBenefitsMillions: round(benefits), totalCostsMillions: round(costs),
    roiPercent: round((benefits - costs) / costs * 100),
    irrPercent, paybackMonths, npvMillions: round(npvAt(.1)), discountRatePercent: 10,
    downsideRoiPercent: round((benefits * .75 - costs * 1.15) / (costs * 1.15) * 100),
    upsideRoiPercent: round((benefits * 1.2 - costs) / costs * 100),
  };
}

export function getPacificLifeReturnModel(project: { id: string; budgetTotal?: unknown }): PacificLifeReturnModel | null {
  const prefix = `${PACIFIC_RETURN_CONFIG_ID}-`;
  if (!project.id.startsWith(prefix)) return null;
  const definition = pacificReturnCases[project.id.slice(prefix.length)];
  const investment = Number(project.budgetTotal);
  if (!definition || !Number.isFinite(investment) || investment <= 0) return null;
  return calculatePacificReturnModel(definition, investment);
}