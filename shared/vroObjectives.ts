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
  technologyEnabled?: boolean;
  cases: { id: string; name: string }[];
  investmentEuros: number;
  annualTechRunEuros: number;
  annualAmortizationEuros: number;
  annualVolume: number;
  workloadUnits?: { unit: string; annualVolume: number }[];
  serviceVolume?: number;
  capacityVolume?: number;
  capacityFteOverride?: number;
  directCashSavingsEuros?: number;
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
  slaHours?: number;
  slaTargetHours?: number;
  qualityPercent?: number;
  qualityTargetPercent?: number;
}

export interface VroAccountingPolicy {
  capitalizableImplementationPercent: number;
  capitalizationYears: number;
  effectiveTaxRatePercent: number;
}

export const DEFAULT_VRO_ACCOUNTING_POLICY: VroAccountingPolicy = {
  capitalizableImplementationPercent: 70,
  capitalizationYears: 5,
  effectiveTaxRatePercent: 30,
};

export function calculateVroAccountingImpact(
  projects: VroObjectiveProject[],
  policy: VroAccountingPolicy,
) {
  if (
    !Number.isFinite(policy.capitalizableImplementationPercent) ||
    policy.capitalizableImplementationPercent < 0 ||
    policy.capitalizableImplementationPercent > 100 ||
    !Number.isInteger(policy.capitalizationYears) ||
    policy.capitalizationYears < 1 ||
    policy.capitalizationYears > 20 ||
    !Number.isFinite(policy.effectiveTaxRatePercent) ||
    policy.effectiveTaxRatePercent < 0 ||
    policy.effectiveTaxRatePercent > 60
  ) throw new Error("Invalid VRO accounting assumption");

  const unique = [...new Map(projects.map(project => [project.projectId, project])).values()];
  const totals = aggregateVroObjectives(unique);
  const annualAmortizationEuros = unique.reduce((sum, project) =>
    sum + project.investmentEuros * policy.capitalizableImplementationPercent / 100 / policy.capitalizationYears, 0);
  const pretaxContributionEuros = totals.netContributionEuros + totals.amortizationEuros - annualAmortizationEuros;
  const taxEffectEuros = Math.max(0, pretaxContributionEuros) * policy.effectiveTaxRatePercent / 100;
  return {
    annualAmortizationEuros,
    pretaxContributionEuros,
    taxEffectEuros,
    afterTaxContributionEuros: pretaxContributionEuros - taxEffectEuros,
  };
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
  if (!p.hoursPerFte || !p.annualVolume ||
      [p.automationRate, p.baselineAutomationRate, p.cashConversionRate].some(v => v > 1) ||
      (p.slaHours !== undefined && (!p.slaTargetHours || p.slaHours < 0)) ||
      (p.qualityPercent !== undefined && (p.qualityTargetPercent === undefined ||
        p.qualityPercent < 0 || p.qualityPercent > 100 ||
        p.qualityTargetPercent < 0 || p.qualityTargetPercent > 100)))
    throw new Error("Invalid VRO rate or denominator");
  const capacityVolume = p.capacityVolume ?? p.annualVolume;
  if (!Number.isFinite(capacityVolume) || capacityVolume < 0) throw new Error("Invalid VRO capacity volume");
  const baselineFte = capacityVolume * (1 - p.baselineAutomationRate) * p.minutesPerManualUnit / 60 / p.hoursPerFte;
  const fteRequired = capacityVolume * (1 - p.automationRate) * p.minutesPerManualUnit / 60 / p.hoursPerFte;
  const capacityFte = p.capacityFteOverride ?? baselineFte - fteRequired;
  const capacityValueEuros = capacityFte * p.costPerFte;
  const cashSavingsEuros = capacityValueEuros * p.cashConversionRate;
  const vendorSavingsEuros = p.vendorBaselineEuros - p.vendorSpendEuros;
  const contractDeviationEuros = p.vendorSpendEuros - p.contractedVendorEuros;
  const directCashSavingsEuros = p.directCashSavingsEuros ?? 0;
  // Unconverted capacity is not cash. Run costs and depreciation are separate expenses.
  const cashOperatingCostEuros = p.annualTechRunEuros * (p.cashConversionBasis === "net-capacity" ? p.cashConversionRate : 1);
  const netContributionEuros = cashSavingsEuros + vendorSavingsEuros + directCashSavingsEuros - contractDeviationEuros -
    p.annualTechRunEuros - p.annualAmortizationEuros;
  const opexEuros = fteRequired * p.costPerFte + p.vendorSpendEuros + p.annualTechRunEuros + p.annualAmortizationEuros;
  const baselineOpex = baselineFte * p.costPerFte + p.vendorBaselineEuros;
  // Cash ROI preserves the approved conversion basis and launch timing.
  // Profit contribution still includes full expenses, not cash-adjusted costs.
  const cashNet = cashSavingsEuros + vendorSavingsEuros + directCashSavingsEuros -
    contractDeviationEuros - cashOperatingCostEuros;
  const firstYearCashEuros = cashNet * Math.max(0, 12 - (p.monthsToLaunch ?? 0)) / 12;
  return {
    capacityFte, capacityValueEuros, cashSavingsEuros, vendorSavingsEuros, contractDeviationEuros,
    directCashSavingsEuros,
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
    sum.directCashSavingsEuros += c.directCashSavingsEuros;
    sum.contractDeviationEuros += c.contractDeviationEuros;
    sum.techRunEuros += p.annualTechRunEuros;
    sum.amortizationEuros += p.annualAmortizationEuros;
    sum.netContributionEuros += c.netContributionEuros;
    sum.firstYearCashEuros += c.firstYearCashEuros;
    sum.investmentEuros += p.investmentEuros;
    sum.opexEuros += c.opexEuros;
    sum.baselineOpexEuros += c.baselineUnitCostEuros * p.annualVolume;
    sum.volume += p.annualVolume;
    const serviceVolume = p.serviceVolume ?? p.annualVolume;
    if (p.slaHours !== undefined && p.slaTargetHours !== undefined && serviceVolume > 0) {
      sum.slaAssessedVolume += serviceVolume;
      if (p.slaHours <= p.slaTargetHours) sum.slaMetVolume += serviceVolume;
    }
    if (p.qualityPercent !== undefined && p.qualityTargetPercent !== undefined && serviceVolume > 0) {
      sum.qualityActualVolume += p.qualityPercent * serviceVolume;
      sum.qualityTargetVolume += p.qualityTargetPercent * serviceVolume;
    }
    p.cases.forEach(bc => sum.caseIds.add(bc.id));
    return sum;
  }, {
    capacityFte: 0, capacityValueEuros: 0, cashSavingsEuros: 0, vendorSavingsEuros: 0,
    directCashSavingsEuros: 0,
    contractDeviationEuros: 0, techRunEuros: 0, amortizationEuros: 0, netContributionEuros: 0,
    investmentEuros: 0, firstYearCashEuros: 0, opexEuros: 0, baselineOpexEuros: 0, volume: 0,
    slaMetVolume: 0, slaAssessedVolume: 0, qualityActualVolume: 0, qualityTargetVolume: 0,
    caseIds: new Set<string>(),
  });
  return {
    ...totals, caseIds: undefined, projectCount: unique.length, caseCount: totals.caseIds.size,
    roiPercent: totals.investmentEuros
      ? (totals.firstYearCashEuros - totals.investmentEuros) / totals.investmentEuros * 100 : null,
    slaAchievementPercent: totals.slaAssessedVolume ? totals.slaMetVolume / totals.slaAssessedVolume * 100 : null,
    qualityAchievementPercent: totals.qualityTargetVolume
      ? totals.qualityActualVolume / totals.qualityTargetVolume * 100 : null,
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

type OperatingProfile = {
  baselineAutomationRate: number;
  cashConversionRate: number;
  contractDeviationRate?: number;
  slaHours?: number;
  slaTargetHours?: number;
  qualityPercent?: number;
  qualityTargetPercent?: number;
};

const contactProfile: OperatingProfile = {
  baselineAutomationRate: .18, cashConversionRate: .65,
  slaHours: 22, slaTargetHours: 24, qualityPercent: 96, qualityTargetPercent: 97,
};
const claimProfile: OperatingProfile = {
  baselineAutomationRate: .08, cashConversionRate: .55,
  slaHours: 34, slaTargetHours: 24, qualityPercent: 94, qualityTargetPercent: 97,
};
const documentProfile: OperatingProfile = {
  baselineAutomationRate: .12, cashConversionRate: .62,
  slaHours: 24, slaTargetHours: 24, qualityPercent: 97, qualityTargetPercent: 97,
};
const applicationProfile: OperatingProfile = {
  baselineAutomationRate: .10, cashConversionRate: .60,
  slaHours: 28, slaTargetHours: 24, qualityPercent: 96, qualityTargetPercent: 97,
};
const reviewProfile: OperatingProfile = {
  // A stable type-level starting assumption; never derived from a project ID or benefit headline.
  baselineAutomationRate: .08, cashConversionRate: .55, contractDeviationRate: .025,
};
const recordProfile: OperatingProfile = {
  baselineAutomationRate: .18, cashConversionRate: .65,
};
const contributionProfile: OperatingProfile = {
  baselineAutomationRate: 0, cashConversionRate: 1,
};

const operatingProfiles: Record<string, OperatingProfile> = {
  claims: claimProfile,
  "resolved contacts": contactProfile,
  "renewal referrals": applicationProfile,
  "endorsement reviews": applicationProfile,
  "partner exceptions": contactProfile,
  "document packs": documentProfile,
  "surge claims": claimProfile,
  "repair invoices": applicationProfile,
  "eligible outreach contacts": contactProfile,
  "commercial opportunities": reviewProfile,
  "review hours": reviewProfile,
  "application reviews": applicationProfile,
  applications: applicationProfile,
  "premium exceptions": applicationProfile,
  "collection exceptions": applicationProfile,
  "service requests": contactProfile,
  "records remediated": recordProfile,
  mandates: reviewProfile,
  "issuer records": recordProfile,
  "test hours": reviewProfile,
  "life claims": claimProfile,
  "complex claims": claimProfile,
  "eligible operation hours": reviewProfile,
  "control-test hours": reviewProfile,
  "exposure reviews": reviewProfile,
  "partner contribution pools": contributionProfile,
  "contract-equivalent workloads": reviewProfile,
  "control-review hours": reviewProfile,
  "reconciliation hours": reviewProfile,
  "resolved service contacts": contactProfile,
  "eligible exceptions": applicationProfile,
  "eligible workflow cases": documentProfile,
};

function technologyFlags(project: ProjectReference) {
  const text = `${project.name} ${project.description || ""}`;
  const aiEnabled = /\bAI\b|machine learning|document extraction|generative|model registry/i.test(text);
  const technologyEnabled = aiEnabled || /digital|automation|analytics|cloud|data platform/i.test(text);
  return { aiEnabled, technologyEnabled };
}

/**
 * Populate the requested operating model from the SAME saved return assumptions
 * used by project financial views. No source records or approval history are changed.
 * Operating volumes and benefit values come from saved scenario drivers; never
 * reverse-engineer workload volume from a desired benefit or add random KPI noise.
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
      const flags = technologyFlags(project);
      const quality = approved.intake.measures.find(m => m.unit === "%" &&
        m.current >= 0 && m.current <= 100 && m.target >= 0 && m.target <= 100);
      const input: VroObjectiveProject = {
        projectId: project.id, name: project.name, divisionId: project.divisionId, valueStreamId: project.valueStreamId,
        ...flags,
        cases: [...new Map(linked.map(bc => [bc.id, { id: bc.id, name: bc.name }])).values()],
        investmentEuros: f.implementationCost, annualTechRunEuros: f.operatingCost + economics.annualAiRunCosts,
        annualAmortizationEuros: f.implementationCost / 5,
        annualVolume: f.volume, capacityVolume: f.volume,
        workloadUnits: [{ unit: "work items", annualVolume: f.volume }],
        baselineAutomationRate: 0,
        automationRate: f.unitCost > 0 ? economics.grossAnnualBenefit / (f.volume * f.unitCost) : 0,
        minutesPerManualUnit: f.unitCost / costPerFte * hoursPerFte * 60,
        hoursPerFte, costPerFte, cashConversionRate: f.cashConversionPct / 100,
        cashConversionBasis: "net-capacity", monthsToLaunch: f.monthsToLaunch ?? 0,
        vendorBaselineEuros: 0, vendorSpendEuros: 0, contractedVendorEuros: 0,
        ...(quality ? { serviceVolume: f.volume, qualityPercent: quality.current, qualityTargetPercent: quality.target } : {}),
      };
      calculateVroObjectiveProject(input);
      return [input];
    }
    const scenario = models.get(project.id);
    if (!scenario || scenario.currency !== "EUR" || !Number.isFinite(scenario.annualGrossEuros) || scenario.annualGrossEuros <= 0)
      return [];
    if (!scenario.drivers.length) return [];
    const costPerFte = 85_000, hoursPerFte = 1760;
    const rows = scenario.drivers.map(driver => {
      const unit = driver.unit.trim().toLowerCase();
      const profile = operatingProfiles[unit];
      if (!profile) throw new Error(`No VRO operating profile configured for driver unit: ${driver.unit}`);
      const direct = /partner contribution|overtime/i.test(driver.label);
      const vendor = !direct && /external|supplier|vendor|contract|spend/i.test(driver.label);
      const kind = direct ? "direct" : vendor ? "vendor" : "capacity";
      const automationDelta = kind === "capacity" ? driver.realization : 0;
      const volume = driver.volume;
      return {
        driver, profile, kind, volume,
        baseline: kind === "capacity" ? profile.baselineAutomationRate : 0,
        current: kind === "capacity" ? profile.baselineAutomationRate + automationDelta : 0,
        minutes: kind === "capacity" ? driver.euroPerUnit / costPerFte * hoursPerFte * 60 : 0,
      };
    });
    const capacityRows = rows.filter(row => row.kind === "capacity");
    const vendorRows = rows.filter(row => row.kind === "vendor");
    const directRows = rows.filter(row => row.kind === "direct");
    const capacityVolume = capacityRows.reduce((sum, row) => sum + row.volume, 0);
    const annualVolume = rows.reduce((sum, row) => sum + row.volume, 0);
    if (annualVolume <= 0) return [];
    const capacityGrossEuros = capacityRows.reduce((sum, row) => sum + row.driver.annualEuros, 0);
    const vendorSavingsEuros = vendorRows.reduce((sum, row) => sum + row.driver.annualEuros, 0);
    const directCashSavingsEuros = directRows.reduce((sum, row) => sum + row.driver.annualEuros, 0);
    const baselineAutomationRate = capacityVolume
      ? capacityRows.reduce((sum, row) => sum + row.volume * row.baseline, 0) / capacityVolume : 0;
    const minutesPerManualUnit = capacityVolume
      ? capacityRows.reduce((sum, row) => sum + row.volume * row.minutes, 0) / capacityVolume : 0;
    const capacityFteOverride = capacityGrossEuros / costPerFte;
    const weightedCashRate = capacityGrossEuros
      ? capacityRows.reduce((sum, row) => sum + row.driver.annualEuros * row.profile.cashConversionRate, 0) / capacityGrossEuros : 1;
    const automationDelta = capacityVolume && minutesPerManualUnit
      ? capacityFteOverride * 60 * hoursPerFte / (capacityVolume * minutesPerManualUnit) : 0;
    const automationRate = baselineAutomationRate + automationDelta;
    if (automationRate > 1) throw new Error(`VRO operating assumptions exceed 100% automation for ${project.name}`);
    const vendorBaselineEuros = vendorRows.reduce((sum, row) => sum + row.volume * row.driver.euroPerUnit, 0);
    const vendorSpendEuros = Math.max(0, vendorBaselineEuros - vendorSavingsEuros);
    const contractedVendorEuros = vendorRows.reduce((sum, row) => {
      const rate = row.profile.contractDeviationRate ?? 0;
      const currentSpend = Math.max(0, row.volume * row.driver.euroPerUnit - row.driver.annualEuros);
      return sum + (rate > 0 ? currentSpend / (1 + rate) : currentSpend);
    }, 0);
    const serviceRows = rows.filter(row =>
      row.profile.slaHours !== undefined && row.profile.slaTargetHours !== undefined &&
      row.profile.qualityPercent !== undefined && row.profile.qualityTargetPercent !== undefined);
    const serviceVolume = serviceRows.reduce((sum, row) => sum + row.volume, 0);
    const serviceMetric = (key: "slaHours" | "slaTargetHours" | "qualityPercent" | "qualityTargetPercent") =>
      serviceVolume ? serviceRows.reduce((sum, row) => sum + row.volume * (row.profile[key] ?? 0), 0) / serviceVolume : undefined;
    const flags = technologyFlags(project);
    const input: VroObjectiveProject = {
      projectId: project.id, name: project.name, divisionId: project.divisionId,
      valueStreamId: project.valueStreamId, ...flags,
      cases: [...new Map(linked.map(bc => [bc.id, { id: bc.id, name: bc.name }])).values()],
      investmentEuros: scenario.investmentEuros,
      annualTechRunEuros: scenario.annualOperatingEuros,
      annualAmortizationEuros: scenario.investmentEuros / 5,
      annualVolume, capacityVolume, capacityFteOverride, baselineAutomationRate, automationRate, minutesPerManualUnit,
      workloadUnits: [...new Set(rows.map(row => row.driver.unit.trim()))].map(unit => ({
        unit,
        annualVolume: rows.filter(row => row.driver.unit.trim() === unit).reduce((sum, row) => sum + row.volume, 0),
      })),
      hoursPerFte, costPerFte, cashConversionRate: weightedCashRate,
      vendorBaselineEuros, vendorSpendEuros,
      contractedVendorEuros,
      directCashSavingsEuros,
      ...(serviceVolume ? {
        serviceVolume,
        slaHours: serviceMetric("slaHours"), slaTargetHours: serviceMetric("slaTargetHours"),
        qualityPercent: serviceMetric("qualityPercent"), qualityTargetPercent: serviceMetric("qualityTargetPercent"),
      } : {}),
    };
    calculateVroObjectiveProject(input);
    return [input];
  });
}
