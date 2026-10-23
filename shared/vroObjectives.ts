import type { AllianzFinancialScenario } from "./allianzFinancialScenario";
import { calculateCaseFinancials, type BusinessCaseLifecycle } from "./businessCaseLifecycle";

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
  cashConversionBasis?: "gross-capacity" | "net-capacity";
  monthsToLaunch?: number;
  vendorBaselineEuros: number;
  vendorSpendEuros: number;
  contractedVendorEuros: number;
  slaHours: number;
  slaTargetHours: number;
  qualityPercent: number;
  qualityTargetPercent: number;
}

export function valueForecastIndex(baselineEuros: number, scenarioEuros: number) {
  if (!Number.isFinite(baselineEuros) || !Number.isFinite(scenarioEuros) || baselineEuros <= 0) return null;
  return Math.min(150, Math.max(0, Math.round((scenarioEuros / baselineEuros) * 100)));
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
  const cashOperatingCostEuros = p.annualTechRunEuros * (p.cashConversionBasis === "net-capacity" ? p.cashConversionRate : 1);
  const netContributionEuros = cashSavingsEuros + vendorSavingsEuros - p.annualTechRunEuros - p.annualAmortizationEuros;
  const opexEuros = fteRequired * p.costPerFte + p.vendorSpendEuros + p.annualTechRunEuros + p.annualAmortizationEuros;
  const baselineOpex = baselineFte * p.costPerFte + p.vendorBaselineEuros;
  // Cash ROI preserves the approved conversion basis and launch timing.
  // Profit contribution still includes full expenses, not cash-adjusted costs.
  const cashNet = cashSavingsEuros + vendorSavingsEuros - cashOperatingCostEuros;
  const firstYearCashEuros = cashNet * Math.max(0, 12 - (p.monthsToLaunch ?? 0)) / 12;
  return {
    capacityFte, capacityValueEuros, cashSavingsEuros, vendorSavingsEuros, contractDeviationEuros,
    netContributionEuros, fteRequired, opexEuros, cashOperatingCostEuros, firstYearCashEuros,
    unitCostEuros: opexEuros / p.annualVolume,
    baselineUnitCostEuros: baselineOpex / p.annualVolume,
    roiPercent: p.investmentEuros ? (firstYearCashEuros - p.investmentEuros) / p.investmentEuros * 100 : null,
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
    sum.firstYearCashEuros += c.firstYearCashEuros;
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
    investmentEuros: 0, firstYearCashEuros: 0, opexEuros: 0, baselineOpexEuros: 0, volume: 0, slaMet: 0, qualityMet: 0,
    caseIds: new Set<string>(),
  });
  return {
    ...totals, caseIds: undefined, projectCount: unique.length, caseCount: totals.caseIds.size,
    roiPercent: totals.investmentEuros
      ? (totals.firstYearCashEuros - totals.investmentEuros) / totals.investmentEuros * 100 : null,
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
  approvedCases: BusinessCaseLifecycle[] = [],
): VroObjectiveProject[] {
  const scoped = [...new Map(projects.filter(p => p.configId === configId).map(p => [p.id, p])).values()];
  const models = new Map(scenarios.map(s => [s.projectId, s]));
  const nameCounts = new Map<string, number>();
  scoped.forEach(p => nameCounts.set(p.name, (nameCounts.get(p.name) || 0) + 1));
  return scoped.flatMap(project => {
    const linked = cases.filter(bc => bc.configId === configId && bc.linkedProjects?.some(
      ref => ref === project.id || (nameCounts.get(project.name) === 1 && ref === project.name),
    ));
    const approved = approvedCases.find(record => record.configId === configId && record.projectId === project.id &&
      record.stage === "converted" && !record.intake.existingProjectId &&
      record.decisions.some(d => d.gate === "investment" && d.decision === "approve"));
    const f = approved?.intake.financials;
    if (approved && f && f.volume > 0) {
      const economics = calculateCaseFinancials(f);
      const costPerFte = 85_000, hoursPerFte = 1760;
      const quality = approved.intake.measures.find(m => m.unit === "%" &&
        m.current >= 0 && m.current <= 100 && m.target >= 0 && m.target <= 100);
      const input: VroObjectiveProject = {
        projectId: project.id, name: project.name, divisionId: project.divisionId, valueStreamId: project.valueStreamId,
        aiEnabled: /\bAI\b|digital|autom|analytics|machine learning|document extraction|cloud/i.test(`${project.name} ${project.description || ""}`),
        cases: [...new Map(linked.map(bc => [bc.id, { id: bc.id, name: bc.name }])).values()],
        investmentEuros: f.implementationCost, annualTechRunEuros: f.operatingCost + economics.annualAiRunCosts,
        annualAmortizationEuros: f.implementationCost / 5,
        annualVolume: f.volume, baselineAutomationRate: 0,
        automationRate: f.unitCost > 0 ? economics.grossAnnualBenefit / (f.volume * f.unitCost) : 0,
        minutesPerManualUnit: f.unitCost / costPerFte * hoursPerFte * 60,
        hoursPerFte, costPerFte, cashConversionRate: f.cashConversionPct / 100,
        cashConversionBasis: "net-capacity", monthsToLaunch: f.monthsToLaunch ?? 0,
        vendorBaselineEuros: 0, vendorSpendEuros: 0, contractedVendorEuros: 0,
        slaHours: 24, slaTargetHours: 24, qualityPercent: quality?.current ?? 97, qualityTargetPercent: quality?.target ?? 97,
      };
      calculateVroObjectiveProject(input);
      return [input];
    }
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
