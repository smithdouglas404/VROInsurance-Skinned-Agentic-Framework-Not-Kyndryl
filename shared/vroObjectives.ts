import type { AllianzFinancialScenario } from "./allianzFinancialScenario";

/** Annual, EUR-denominated operating inputs. Rates are fractions, not percentages. */
export interface VroObjectiveProject {
  projectId: string;
  name: string;
  divisionId: string | null;
  divisionName?: string;
  valueStreamId: string | null;
  aiEnabled?: boolean;
  cases: { id: string; name: string }[];
  investmentEuros: number;
  annualTechRunEuros: number;
  annualAmortizationEuros: number;
  annualVolume: number;
  baselineAutomationRate: number;
  automationRate: number;
  minutesPerManualUnit: number;
  hoursPerFte: number;
  costPerFte: number;
  cashConversionRate: number;
  vendorBaselineEuros: number;
  vendorSpendEuros: number;
  contractedVendorEuros: number;
  slaHours: number;
  slaTargetHours: number;
  qualityPercent: number;
  qualityTargetPercent: number;
}

export function calculateVroObjectiveProject(p: VroObjectiveProject) {
  for (const [key, value] of Object.entries(p)) {
    if (typeof value === "number" && (!Number.isFinite(value) || value < 0))
      throw new Error(`Invalid VRO operating input: ${key}`);
  }
  if (!p.hoursPerFte || !p.annualVolume || !p.slaTargetHours ||
      [p.automationRate, p.baselineAutomationRate, p.cashConversionRate].some(v => v > 1) ||
      p.qualityPercent > 100 || p.qualityTargetPercent > 100)
    throw new Error("Invalid VRO rate or denominator");
  const baselineFte = p.annualVolume * (1 - p.baselineAutomationRate) * p.minutesPerManualUnit / 60 / p.hoursPerFte;
  const fteRequired = p.annualVolume * (1 - p.automationRate) * p.minutesPerManualUnit / 60 / p.hoursPerFte;
  const capacityFte = baselineFte - fteRequired;
  const capacityValueEuros = capacityFte * p.costPerFte;
  const cashSavingsEuros = capacityValueEuros * p.cashConversionRate;
  const vendorSavingsEuros = p.vendorBaselineEuros - p.vendorSpendEuros;
  const contractDeviationEuros = p.vendorSpendEuros - p.contractedVendorEuros;
  // Unconverted capacity is not cash. Run costs and depreciation are separate expenses.
  const netContributionEuros = cashSavingsEuros + vendorSavingsEuros - p.annualTechRunEuros - p.annualAmortizationEuros;
  const opexEuros = fteRequired * p.costPerFte + p.vendorSpendEuros + p.annualTechRunEuros + p.annualAmortizationEuros;
  const baselineOpex = baselineFte * p.costPerFte + p.vendorBaselineEuros;
  // Cash ROI excludes non-cash depreciation and charges the investment once.
  const cashNet = cashSavingsEuros + vendorSavingsEuros - p.annualTechRunEuros;
  return {
    capacityFte, capacityValueEuros, cashSavingsEuros, vendorSavingsEuros, contractDeviationEuros,
    netContributionEuros, fteRequired, opexEuros,
    unitCostEuros: opexEuros / p.annualVolume,
    baselineUnitCostEuros: baselineOpex / p.annualVolume,
    roiPercent: p.investmentEuros ? (cashNet - p.investmentEuros) / p.investmentEuros * 100 : null,
  };
}

export function aggregateVroObjectives(projects: VroObjectiveProject[]) {
  const unique = [...new Map(projects.map(p => [p.projectId, p])).values()];
  const totals = unique.reduce((sum, p) => {
    const c = calculateVroObjectiveProject(p);
    sum.capacityFte += c.capacityFte;
    sum.capacityValueEuros += c.capacityValueEuros;
    sum.cashSavingsEuros += c.cashSavingsEuros;
    sum.vendorSavingsEuros += c.vendorSavingsEuros;
    sum.contractDeviationEuros += c.contractDeviationEuros;
    sum.techRunEuros += p.annualTechRunEuros;
    sum.amortizationEuros += p.annualAmortizationEuros;
    sum.netContributionEuros += c.netContributionEuros;
    sum.investmentEuros += p.investmentEuros;
    sum.opexEuros += c.opexEuros;
    sum.baselineOpexEuros += c.baselineUnitCostEuros * p.annualVolume;
    sum.volume += p.annualVolume;
    sum.slaMet += Number(p.slaHours <= p.slaTargetHours);
    sum.qualityMet += Number(p.qualityPercent >= p.qualityTargetPercent);
    p.cases.forEach(bc => sum.caseIds.add(bc.id));
    return sum;
  }, {
    capacityFte: 0, capacityValueEuros: 0, cashSavingsEuros: 0, vendorSavingsEuros: 0,
    contractDeviationEuros: 0, techRunEuros: 0, amortizationEuros: 0, netContributionEuros: 0,
    investmentEuros: 0, opexEuros: 0, baselineOpexEuros: 0, volume: 0, slaMet: 0, qualityMet: 0,
    caseIds: new Set<string>(),
  });
  return {
    ...totals, caseIds: undefined, projectCount: unique.length, caseCount: totals.caseIds.size,
    roiPercent: totals.investmentEuros
      ? (totals.cashSavingsEuros + totals.vendorSavingsEuros - totals.techRunEuros - totals.investmentEuros) / totals.investmentEuros * 100 : null,
    slaAchievementPercent: unique.length ? totals.slaMet / unique.length * 100 : null,
    qualityAchievementPercent: unique.length ? totals.qualityMet / unique.length * 100 : null,
    unitCostEuros: totals.volume ? totals.opexEuros / totals.volume : null,
    baselineUnitCostEuros: totals.volume ? totals.baselineOpexEuros / totals.volume : null,
  };
}

interface ProjectReference {
  id: string; name: string; configId: string | null;
  divisionId: string | null; valueStreamId: string | null;
  description?: string | null;
}
interface CaseReference {
  id: string; name: string; configId: string;
  linkedProjects: string[] | null;
}

/**
 * Populate the requested operating model from the SAME saved return assumptions
 * used by project financial views. No source records or approval history are changed.
 * Generated driver defaults are explicit inputs, never reported company KPIs.
 */
export function buildVroObjectiveProjects(
  configId: string,
  projects: ProjectReference[],
  cases: CaseReference[],
  scenarios: AllianzFinancialScenario[],
): VroObjectiveProject[] {
  const scoped = [...new Map(projects.filter(p => p.configId === configId).map(p => [p.id, p])).values()];
  const models = new Map(scenarios.map(s => [s.projectId, s]));
  const nameCounts = new Map<string, number>();
  scoped.forEach(p => nameCounts.set(p.name, (nameCounts.get(p.name) || 0) + 1));
  return scoped.flatMap(project => {
    const scenario = models.get(project.id);
    if (!scenario || scenario.currency !== "EUR" || !Number.isFinite(scenario.annualGrossEuros) || scenario.annualGrossEuros <= 0)
      return [];
    const aiEnabled = /\bAI\b|digital|autom|analytics|machine learning|document extraction|cloud/i.test(`${project.name} ${project.description || ""}`);
    const workforceShare = aiEnabled ? .75 : .55;
    const costPerFte = 85_000, hoursPerFte = 1760, minutesPerManualUnit = 18;
    const baselineAutomationRate = .2, automationRate = .6;
    const annualVolume = scenario.annualGrossEuros * workforceShare /
      ((automationRate - baselineAutomationRate) * minutesPerManualUnit / 60 / hoursPerFte * costPerFte);
    const vendorBaselineEuros = scenario.annualGrossEuros * (1 - workforceShare) / .12;
    const vendorSpendEuros = vendorBaselineEuros * .88;
    const signal = [...project.id].reduce((n, char) => n + char.charCodeAt(0), 0);
    const linked = cases.filter(bc => bc.configId === configId && bc.linkedProjects?.some(
      ref => ref === project.id || (nameCounts.get(project.name) === 1 && ref === project.name),
    ));
    const input: VroObjectiveProject = {
      projectId: project.id, name: project.name, divisionId: project.divisionId,
      valueStreamId: project.valueStreamId, aiEnabled,
      cases: [...new Map(linked.map(bc => [bc.id, { id: bc.id, name: bc.name }])).values()],
      investmentEuros: scenario.investmentEuros,
      annualTechRunEuros: scenario.annualOperatingEuros,
      annualAmortizationEuros: scenario.investmentEuros / 5,
      annualVolume, baselineAutomationRate, automationRate, minutesPerManualUnit,
      hoursPerFte, costPerFte, cashConversionRate: .65,
      vendorBaselineEuros, vendorSpendEuros,
      contractedVendorEuros: vendorBaselineEuros * .87,
      slaHours: 18 + signal % 14, slaTargetHours: 24,
      qualityPercent: 95 + signal % 5, qualityTargetPercent: 97,
    };
    calculateVroObjectiveProject(input);
    return [input];
  });
}
