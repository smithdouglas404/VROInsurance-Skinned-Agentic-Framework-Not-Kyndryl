import type { AllianzFinancialScenario } from "./allianzFinancialScenario";

export function resolveBusinessCaseProject<T extends { id: string; name: string }>(projects: T[], reference: string | undefined): T | undefined {
  if (!reference) return undefined;
  const byId = projects.find(project => project.id === reference);
  if (byId) return byId;
  // Older wizard cases store explicit project names instead of IDs. Resolve
  // only a unique exact name inside the caller's tenant-scoped project list.
  const matches = projects.filter(project => project.name.trim() === reference.trim());
  return matches.length === 1 ? matches[0] : undefined;
}

export function parseBusinessCaseMoney(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (value == null) return 0;
  const raw = String(value).replace(/[−–]/g, "-");
  const match = raw.match(/([+-]?\s*\d[\d,]*(?:\.\d+)?)\s*([MKB])?/i);
  if (!match) return 0;
  const amount = Number(match[1].replace(/[,\s]/g, ""));
  const multiplier = { b: 1e9, m: 1e6, k: 1e3 }[match[2]?.toLowerCase() as "b"] ?? 1;
  return Math.round(amount * multiplier * (/\([^)]*\d[^)]*\)/.test(raw) ? -1 : 1));
}

export function scenarioIrr(scenario: AllianzFinancialScenario): number | null {
  const npv = (rate: number) => -scenario.investmentEuros +
    scenario.years.reduce((sum, year) => sum + year.netEuros / (1 + rate) ** year.year, 0);
  let low = -0.99;
  let high = 1;
  while (npv(high) > 0 && high < 1024) high *= 2;
  if (npv(low) <= 0 || npv(high) > 0) return null;
  for (let i = 0; i < 100; i++) {
    const middle = (low + high) / 2;
    if (npv(middle) > 0) low = middle;
    else high = middle;
  }
  return (low + high) / 2 * 100;
}

type ProjectSignals = {
  name: string;
  description?: string | null;
  status?: string | null;
  predictability?: string | null;
  flowEfficiency?: string | null;
  startDate?: Date | string | null;
  endDate?: Date | string | null;
  nextMilestone?: string | null;
  scopeTotal?: number | null;
  scopeDelivered?: number | null;
};

/** Cashflows come from the same project outlook shown on Project Detail. */
export function buildAllianzBusinessCaseDetails(
  project: ProjectSignals,
  scenario: AllianzFinancialScenario,
  divisionName: string,
  riskLevel: "high" | "medium" | "low",
) {
  const clamp = (n: number) => Math.round(Math.max(0, Math.min(100, n)));
  const signal = (value: string | null | undefined, fallback: number) => {
    const parsed = Number.parseFloat(value ?? "");
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  const delivery = clamp(signal(project.predictability, 70));
  const capacity = clamp(signal(project.flowEfficiency, 45) + 25);
  const alignment = clamp(/claims|customer|policy|servic|onboard/i.test(project.name) ? 92 : /control|DORA|resilience/i.test(project.name) ? 90 : 85);
  const financialScore = clamp(55 + scenario.roiPercent / 2);
  const paybackScore = scenario.paybackMonths == null ? 20 : clamp(110 - scenario.paybackMonths * 1.5);
  const criteria = [
    { criterion: "Positive five-year investment return", weight: 30, score: financialScore,
      evidence: `Five-year ROI ${scenario.roiPercent.toFixed(1)}%; benefits €${Math.round(scenario.totalBenefitsEuros).toLocaleString("en-US")} against costs €${Math.round(scenario.totalCostsEuros).toLocaleString("en-US")}.` },
    { criterion: "Payback within the delivery horizon", weight: 20, score: paybackScore,
      evidence: scenario.paybackMonths == null ? "Cashflows do not recover the investment within five years." : `Cashflow breakeven at ${scenario.paybackMonths.toFixed(1)} months.` },
    { criterion: "Predictable delivery and acceptance", weight: 20, score: delivery,
      evidence: `Project status ${project.status || "planning"}; delivery predictability ${delivery}%.` },
    { criterion: "Delivery capacity and workflow readiness", weight: 15, score: capacity,
      evidence: `Flow efficiency ${signal(project.flowEfficiency, 45)}%; ${project.scopeDelivered ?? 0} of ${project.scopeTotal ?? 0} scope units delivered.` },
    { criterion: "Division strategy alignment", weight: 15, score: alignment,
      evidence: `Supports ${divisionName} through ${project.name.toLowerCase()}.` },
  ].map(criterion => ({
    ...criterion, status: criterion.score >= 72 ? "met" : criterion.score >= 45 ? "partial" : "not-met",
  }));
  const score = Math.round(criteria.reduce((sum, criterion) => sum + criterion.score * criterion.weight / 100, 0));
  const money = (amount: number) => String(Math.round(amount));
  const irr = scenarioIrr(scenario);
  const start = new Date(project.startDate || "2026-01-01");
  const end = new Date(project.endDate || "2026-12-31");
  const startMs = Number.isFinite(start.getTime()) ? start.getTime() : Date.UTC(2026, 0, 1);
  const endMs = Math.max(startMs + 86400000 * 90, Number.isFinite(end.getTime()) ? end.getTime() : Date.UTC(2026, 11, 31));
  const date = (fraction: number) => new Date(startMs + (endMs - startMs) * fraction).toISOString().slice(0, 10);
  const phases = ["Discovery & baseline", "Workflow & control design", "Pilot acceptance", "Rollout & benefits review"];
  const pipelineSchedule = phases.map((phase, index) => ({
    phase, plannedStart: date(index / 4), plannedEnd: date((index + 1) / 4),
    confidence: clamp(delivery + (index === 0 ? 8 : -index * 3)),
    dependencies: index === 0 ? ["Process owner and finance baseline"] : [`${phases[index - 1]} acceptance`],
    resourceConflicts: riskLevel === "high" && index === 2 ? ["Specialist validation capacity must be reserved"] : [],
    riskFactors: riskLevel === "high" ? ["Delivery dependencies and acceptance exceptions"] : ["Adoption and control acceptance"],
  }));
  // Allocate upfront investment and three displayed years of operating costs;
  // the last row absorbs rounding so both capex and opex totals reconcile.
  const categories = ["Platform & integration", "Data & controls", "Adoption & operating readiness"];
  let remainingCapex = Math.round(scenario.investmentEuros);
  let remainingAnnual = Math.round(scenario.annualOperatingEuros);
  const investmentBreakdown = categories.map((category, index) => {
    const capex = index === 2 ? remainingCapex : Math.round(scenario.investmentEuros * [0.5, 0.3][index]);
    const annual = index === 2 ? remainingAnnual : Math.round(scenario.annualOperatingEuros * [0.45, 0.35][index]);
    remainingCapex -= capex;
    remainingAnnual -= annual;
    return { category, capex, opex: annual * 3, year1: capex + annual, year2: annual, year3: annual };
  });
  return {
    investment: money(scenario.investmentEuros),
    expectedRoi: `${scenario.roiPercent.toFixed(1)}%`,
    npv: money(scenario.npvEuros),
    irr: irr == null ? "No positive cashflow return" : `${irr.toFixed(1)}%`,
    paybackPeriod: scenario.paybackMonths == null ? "Beyond 5-year horizon" : `${scenario.paybackMonths.toFixed(1)} months`,
    aiScore: String(score), score, strategicAlignment: alignment, riskLevel,
    sponsor: /claims/i.test(project.name) ? "Claims operations sponsor" : /policy|customer|servic|onboard/i.test(project.name) ? "Customer operations sponsor" : "Transformation delivery sponsor",
    governanceStage: /completed|complete/i.test(project.status || "") ? "Benefits Realisation"
      : project.status === "planning" ? "Business Case Development" : "Execution",
    goNoGoScore: `${criteria.filter(criterion => criterion.status === "met").length}/${criteria.length}`,
    goNoGoCriteria: criteria,
    benefitCategories: scenario.drivers.map(driver => ({
      label: driver.label,
      value: Math.round(driver.annualEuros * scenario.ramp.reduce((sum, ramp) => sum + ramp, 0)),
      type: "financial",
    })),
    investmentBreakdown,
    stakeholderFeedback: ["Finance", "Operations", "Risk & compliance"].map(role => ({
      name: `${role} reviewer`, role, division: divisionName, vote: "pending",
      comment: `Review ${role.toLowerCase()} acceptance evidence at the next delivery checkpoint.`, date: "Review scheduled",
    })),
    pipelineSchedule,
    aiRecommendations: [
      { type: scenario.roiPercent > 0 ? "opportunity" : "risk",
        text: scenario.roiPercent > 0 ? `Prioritize ${scenario.drivers[0]?.label.toLowerCase() || "operating savings"} and track benefits against the finance baseline.` : "Reduce implementation and operating cost before increasing rollout commitments.",
        impact: `Five-year ROI ${scenario.roiPercent.toFixed(1)}%; downside ${scenario.downsideRoiPercent.toFixed(1)}%, upside ${scenario.upsideRoiPercent.toFixed(1)}%.` },
      { type: "improvement", text: `Sequence the ${project.name.toLowerCase()} rollout through pilot acceptance before scaling.`,
        impact: `Year-one adoption ${(scenario.ramp[0] * 100).toFixed(0)}%; annual run-rate benefit €${Math.round(scenario.annualGrossEuros).toLocaleString("en-US")}.` },
      { type: riskLevel === "high" ? "risk" : "improvement",
        text: riskLevel === "high" ? "Reserve specialist capacity and close dependency exceptions before the next release." : "Track workflow throughput, control acceptance and service health at each delivery checkpoint.",
        impact: `Delivery predictability ${delivery}%; ${riskLevel} delivery risk.` },
    ],
    nextMilestone: project.nextMilestone?.replace(/^Synthetic\s*/i, "") || "Pilot acceptance and finance baseline review",
    competitiveContext: `Improve operating responsiveness and customer service in ${divisionName}; assess efficiency against the division's existing service baseline.`,
    regulatoryImpact: "Maintain accountable human decisions, GDPR data controls and DORA operational-resilience evidence; require compliance review before release.",
    healthFlags: riskLevel === "high" ? ["Delivery recovery required"] : scenario.roiPercent < 0 ? ["Economics need review"] : ["Delivery and benefit tracking active"],
  };
}
