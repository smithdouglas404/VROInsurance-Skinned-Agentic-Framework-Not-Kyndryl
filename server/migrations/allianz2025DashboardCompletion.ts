import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { db, pool } from "../db";
import {
  divisionKpis,
  divisionRisks,
  divisions,
  kpis,
  projects,
  whiteLabelConfigs,
} from "../../shared/schema";
import { ALLIANZ_FY2025_PROFIT_SOURCE_MARKER } from "../../shared/dataProvenance";

export const ALLIANZ_FY2025_CONFIG_ID = "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de";

const ANNUAL_REPORT_URL =
  "https://www.allianz.com/content/dam/onemarketing/azcom/Allianz_com/investor-relations/en/results-reports/annual-report/ar-2025/en-allianz-group-annual-report-2025.pdf";
const FINANCIAL_SUPPLEMENT_URL =
  "https://www.allianz.com/content/dam/onemarketing/azcom/Allianz_com/investor-relations/en/results/2025-fy/fy-2025-financial-supplement-allianz.pdf";
const ANNUAL_REPORT_SOURCE =
  `Allianz Group Annual Report 2025, reportable-segment financial results; ${ANNUAL_REPORT_URL}`;
const FINANCIAL_SUPPLEMENT_SOURCE =
  `Allianz FY2025 Financial Supplement, 12M FY2024/FY2025 tables; ${FINANCIAL_SUPPLEMENT_URL}`;
const NO_TARGET = "—";

type FinancialFact = {
  name: string;
  value2024: string;
  value2025: string;
  unit: string;
  section: string;
  scopeNote?: string;
};

type DivisionFacts = {
  suffix: string;
  facts: FinancialFact[];
  profit2024?: number;
  profit2025?: number;
  profitSource?: string;
};

const divisionFacts: DivisionFacts[] = [
  {
    suffix: "DIV-PC-GSC",
    profit2024: 2234,
    profit2025: 3771,
    profitSource: "Property-Casualty by region 12M",
    facts: [
      { name: "Total business volume", value2024: "20182", value2025: "21099", unit: "EUR mn", section: "Property-Casualty by region 12M" },
      { name: "Operating insurance revenue", value2024: "19192", value2025: "20390", unit: "EUR mn", section: "Property-Casualty by region 12M" },
      { name: "Operating profit (loss)", value2024: "2234", value2025: "3771", unit: "EUR mn", section: "Property-Casualty by region 12M" },
      { name: "Combined ratio", value2024: "91.9", value2025: "89.2", unit: "%", section: "Property-Casualty by region 12M" },
      { name: "Loss ratio", value2024: "67.2", value2025: "64.0", unit: "%", section: "Property-Casualty by region 12M" },
      { name: "Expense ratio", value2024: "24.7", value2025: "24.5", unit: "%", section: "Property-Casualty by region 12M" },
    ],
  },
  {
    suffix: "DIV-PC-WSE",
    profit2024: 2122,
    profit2025: 2350,
    profitSource: "Property-Casualty by region 12M",
    facts: [
      { name: "Total business volume", value2024: "25926", value2025: "27354", unit: "EUR mn", section: "Property-Casualty by region 12M" },
      { name: "Operating insurance revenue", value2024: "21991", value2025: "23645", unit: "EUR mn", section: "Property-Casualty by region 12M" },
      { name: "Operating profit (loss)", value2024: "2122", value2025: "2350", unit: "EUR mn", section: "Property-Casualty by region 12M" },
      { name: "Combined ratio", value2024: "95.0", value2025: "94.7", unit: "%", section: "Property-Casualty by region 12M" },
      { name: "Loss ratio", value2024: "69.7", value2025: "69.9", unit: "%", section: "Property-Casualty by region 12M" },
      { name: "Expense ratio", value2024: "25.2", value2025: "24.8", unit: "%", section: "Property-Casualty by region 12M" },
    ],
  },
  {
    suffix: "DIV-PC-APAC",
    facts: [
      { name: "Australia-only total business volume (APAC subset; not a regional total)", value2024: "5040", value2025: "5179", unit: "EUR mn", section: "Property-Casualty by region 12M — Australia row", scopeNote: "Australia only; not an Asia-Pacific aggregate." },
      { name: "Australia-only operating insurance revenue (APAC subset; not a regional total)", value2024: "4679", value2025: "4850", unit: "EUR mn", section: "Property-Casualty by region 12M — Australia row", scopeNote: "Australia only; not an Asia-Pacific aggregate." },
      { name: "Australia-only operating profit (APAC subset; not a regional total)", value2024: "514", value2025: "350", unit: "EUR mn", section: "Property-Casualty by region 12M — Australia row", scopeNote: "Australia only; not an Asia-Pacific aggregate." },
      { name: "Australia-only combined ratio (APAC subset; not a regional total)", value2024: "91.2", value2025: "95.4", unit: "%", section: "Property-Casualty by region 12M — Australia row", scopeNote: "Australia only; not an Asia-Pacific aggregate." },
      { name: "Australia-only loss ratio (APAC subset; not a regional total)", value2024: "68.7", value2025: "73.6", unit: "%", section: "Property-Casualty by region 12M — Australia row", scopeNote: "Australia only; not an Asia-Pacific aggregate." },
      { name: "Australia-only expense ratio (APAC subset; not a regional total)", value2024: "22.5", value2025: "21.8", unit: "%", section: "Property-Casualty by region 12M — Australia row", scopeNote: "Australia only; not an Asia-Pacific aggregate." },
      { name: "Asia Pacific regional total business volume", value2024: "—", value2025: "—", unit: "EUR mn", section: "Property-Casualty by region 12M", scopeNote: "The supplement has no separately attributed Asia Pacific aggregate row; its Australia values are a subset, not a regional total." },
      { name: "Asia Pacific regional operating profit (loss)", value2024: "—", value2025: "—", unit: "EUR mn", section: "Property-Casualty by region 12M", scopeNote: "The supplement has no separately attributed Asia Pacific aggregate row; its Australia values are a subset, not a regional total." },
      { name: "Asia Pacific regional combined ratio", value2024: "—", value2025: "—", unit: "%", section: "Property-Casualty by region 12M", scopeNote: "The supplement has no separately attributed Asia Pacific aggregate row; its Australia values are a subset, not a regional total." },
    ],
  },
  {
    suffix: "DIV-PC-GL",
    facts: [
      { name: "Total business volume", value2024: "—", value2025: "—", unit: "EUR mn", section: "Property-Casualty by region 12M", scopeNote: "This table has no separately attributed row for Global Insurance Lines, Anglo Markets, Iberia, Latin America and Africa; dash is not zero." },
      { name: "Operating profit (loss)", value2024: "—", value2025: "—", unit: "EUR mn", section: "Property-Casualty by region 12M", scopeNote: "This table has no separately attributed row for this division; dash is not zero." },
      { name: "Combined ratio", value2024: "—", value2025: "—", unit: "%", section: "Property-Casualty by region 12M", scopeNote: "This table has no separately attributed row for this division." },
    ],
  },
  {
    suffix: "DIV-LH-GSC",
    profit2024: 2065,
    profit2025: 2229,
    profitSource: "Life/Health by region 12M",
    facts: [
      { name: "Total business volume", value2024: "32559", value2025: "36236", unit: "EUR mn", section: "Life/Health by region 12M" },
      { name: "Operating insurance revenue", value2024: "11271", value2025: "12486", unit: "EUR mn", section: "Life/Health by region 12M" },
      { name: "Operating profit (loss)", value2024: "2065", value2025: "2229", unit: "EUR mn", section: "Life/Health by region 12M" },
      { name: "Contractual service margin", value2024: "27059", value2025: "29649", unit: "EUR mn", section: "Life/Health by region 12M" },
    ],
  },
  {
    suffix: "DIV-LH-WSE",
    profit2024: 1544,
    profit2025: 1474,
    profitSource: "Life/Health by region 12M",
    facts: [
      { name: "Total business volume", value2024: "25315", value2025: "25187", unit: "EUR mn", section: "Life/Health by region 12M" },
      { name: "Operating insurance revenue", value2024: "6029", value2025: "5731", unit: "EUR mn", section: "Life/Health by region 12M" },
      { name: "Operating profit (loss)", value2024: "1544", value2025: "1474", unit: "EUR mn", section: "Life/Health by region 12M" },
      { name: "Contractual service margin", value2024: "8977", value2025: "8942", unit: "EUR mn", section: "Life/Health by region 12M" },
    ],
  },
  {
    suffix: "DIV-LH-APAC",
    profit2024: 620,
    profit2025: 603,
    profitSource: "Life/Health by region 12M",
    facts: [
      { name: "Total business volume", value2024: "6795", value2025: "7304", unit: "EUR mn", section: "Life/Health by region 12M" },
      { name: "Operating insurance revenue", value2024: "2311", value2025: "2524", unit: "EUR mn", section: "Life/Health by region 12M" },
      { name: "Operating profit (loss)", value2024: "620", value2025: "603", unit: "EUR mn", section: "Life/Health by region 12M" },
      { name: "Contractual service margin", value2024: "5306", value2025: "5296", unit: "EUR mn", section: "Life/Health by region 12M" },
    ],
  },
  {
    suffix: "DIV-LH-USA",
    profit2024: 1076,
    profit2025: 1038,
    profitSource: "Life/Health by region 12M",
    facts: [
      { name: "Total business volume", value2024: "22383", value2025: "21829", unit: "EUR mn", section: "Life/Health by region 12M" },
      { name: "Operating insurance revenue", value2024: "2666", value2025: "2812", unit: "EUR mn", section: "Life/Health by region 12M" },
      { name: "Operating profit (loss)", value2024: "1076", value2025: "1038", unit: "EUR mn", section: "Life/Health by region 12M" },
      { name: "Contractual service margin", value2024: "13169", value2025: "10923", unit: "EUR mn", section: "Life/Health by region 12M" },
    ],
  },
  {
    suffix: "DIV-LH-GL",
    facts: [
      { name: "Present value of new business premiums", value2024: "3516", value2025: "2788", unit: "EUR mn", section: "Life/Health new business 12M" },
      { name: "New business margin", value2024: "9.4", value2025: "7.2", unit: "%", section: "Life/Health new business 12M" },
      { name: "Value of new business", value2024: "329", value2025: "199", unit: "EUR mn", section: "Life/Health new business 12M" },
      { name: "Total business volume", value2024: "—", value2025: "—", unit: "EUR mn", section: "Life/Health by region 12M", scopeNote: "This table has no separately attributed row for this division; group-wide new-business figures are not a regional total." },
      { name: "Operating insurance revenue", value2024: "—", value2025: "—", unit: "EUR mn", section: "Life/Health by region 12M", scopeNote: "This table has no separately attributed row for this division; group-wide new-business figures are not a regional total." },
      { name: "Operating profit (loss)", value2024: "—", value2025: "—", unit: "EUR mn", section: "Life/Health by region 12M", scopeNote: "This table has no separately attributed row for this division; group-wide new-business figures are not a regional total." },
      { name: "Contractual service margin", value2024: "—", value2025: "—", unit: "EUR mn", section: "Life/Health by region 12M", scopeNote: "This table has no separately attributed row for this division; group-wide new-business figures are not a regional total." },
    ],
  },
];

const reportedProfits: Record<string, { prior: number; current: number }> = {
  "DIV-PC": { prior: 7898, current: 8992 },
  "DIV-LH": { prior: 5505, current: 5601 },
  "DIV-AM": { prior: 3239, current: 3345 },
  "DIV-CO": { prior: -615, current: -565 },
};

const duplicateOrMisattributedKpiIds = [
  `${ALLIANZ_FY2025_CONFIG_ID}-grounded-kpi-1`,
  `${ALLIANZ_FY2025_CONFIG_ID}-grounded-kpi-2`,
  `${ALLIANZ_FY2025_CONFIG_ID}-grounded-kpi-3`,
  `${ALLIANZ_FY2025_CONFIG_ID}-grounded-kpi-4`,
  `${ALLIANZ_FY2025_CONFIG_ID}-grounded-kpi-5`,
  `${ALLIANZ_FY2025_CONFIG_ID}-grounded-kpi-6`,
  `${ALLIANZ_FY2025_CONFIG_ID}-grounded-kpi-7`,
  `${ALLIANZ_FY2025_CONFIG_ID}-grounded-kpi-8`,
  `${ALLIANZ_FY2025_CONFIG_ID}-grounded-kpi-9`,
  `${ALLIANZ_FY2025_CONFIG_ID}-grounded-kpi-10`,
  `${ALLIANZ_FY2025_CONFIG_ID}-grounded-kpi-11`,
  `${ALLIANZ_FY2025_CONFIG_ID}-grounded-kpi-12`,
  `${ALLIANZ_FY2025_CONFIG_ID}-grounded-kpi-13`,
  "6f5f54e7-1371-4dc8-8fea-16209fe55999",
  "9f1093ed-9c48-4bfa-a228-cdae77a99008",
  "91bd3e71-2ba9-47d7-bdd0-a6dc0527c3fb",
];

function sourceForFact(fact: FinancialFact): string {
  const source = fact.section.startsWith("Property-Casualty")
    || fact.section.startsWith("Life/Health")
    ? FINANCIAL_SUPPLEMENT_SOURCE
    : ANNUAL_REPORT_SOURCE;
  const scopeNote = fact.scopeNote?.replace(/No segment-level target is stated in this source\.?/gi, "").trim();
  return `${source}; “${fact.section}”; FY2024/FY2025${scopeNote ? `; ${scopeNote}` : ""}`;
}

function makeDivisionKpiRows(configId: string, divisionIds: Map<string, string>) {
  const rows = divisionFacts.flatMap(({ suffix, facts }) => {
    const divisionId = divisionIds.get(suffix);
    if (!divisionId) throw new Error(`Missing Allianz division ${suffix}`);
    return facts.map((fact, index) => ({
      id: `${configId}-FY25-${suffix}-${index + 1}`,
      configId,
      divisionId,
      name: fact.name,
      value2023: fact.value2024,
      value2024: fact.value2025,
      target2025: NO_TARGET,
      unit: fact.unit,
      trend: "reported",
      status: fact.value2025 === "—" ? "not-disclosed" : "reported",
      source: sourceForFact(fact),
    }));
  });

  const corporateOtherId = divisionIds.get("DIV-CO");
  if (!corporateOtherId) throw new Error("Missing Allianz division DIV-CO");
  for (const name of ["Total business volume", "Total revenues"]) {
    rows.push({
      id: `${configId}-FY25-DIV-CO-disclosure-${name === "Total revenues" ? "revenue" : "business-volume"}`,
      configId,
      divisionId: corporateOtherId,
      name,
      value2023: NO_TARGET,
      value2024: NO_TARGET,
      target2025: NO_TARGET,
      unit: "EUR mn",
      trend: "reported",
      status: "not-disclosed",
      source: `${ANNUAL_REPORT_SOURCE}; printed p. 212 reports a dash for Corporate and Other, not a numeric zero; no segment-level target is stated.`,
    });
  }

  return rows;
}

function makeProjectKpiRows(configId: string, projectRows: Array<{
  id: string;
  name: string;
  divisionId: string | null;
  businessUnitId: string | null;
}>) {
  return projectRows.map(project => {
    const divisionId = project.divisionId ?? project.businessUnitId;
    if (!divisionId) throw new Error(`Project ${project.id} has no division/business-unit link`);
    return {
      id: `${project.id}-kpi-milestone-completion`,
      configId,
      projectId: project.id,
      businessUnitId: divisionId,
      name: "Milestone completion",
      description: `Proposed project KPI for ${project.name}. Record a baseline and sponsor-approved target before using this metric to assess delivery.`,
      category: "Delivery",
      currentValue: null,
      targetValue: null,
      baselineValue: null,
      unit: "%",
      trend: "unmeasured",
      weight: "1",
      dataSource: "Planning scaffold only — no project-specific actual, baseline, or sponsor-approved target is recorded in the current dashboard evidence.",
      dataSourceUrl: null,
      dataSourceDate: null,
      measurementFrequency: "quarterly",
      lastMeasuredDate: null,
      improvementDirection: "higher" as const,
      reportingPeriod: "Unmeasured; project owner confirmation required before setting a baseline or target.",
    };
  });
}

function parseResearchData(raw: string | null): Record<string, any> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    throw new Error("Allianz aiResearchData is not valid JSON; refusing to replace it.");
  }
}

function mergeDisclosureProfile(raw: string | null): string {
  const research = parseResearchData(raw);
  const priorGovernance = research.governanceData && typeof research.governanceData === "object"
    ? research.governanceData
    : {};
  const priorOcm = research.ocmData && typeof research.ocmData === "object"
    ? research.ocmData
    : {};
  const priorTraining = Array.isArray(priorOcm.trainingPrograms) ? priorOcm.trainingPrograms : [];
  const hasLearningHours = priorTraining.some((entry: any) =>
    /learning hours per employee/i.test(String(entry?.name ?? "")));

  research.industry = research.industry || "Insurance";
  research.ticker = research.ticker || "ALV";
  research.governanceData = {
    ...priorGovernance,
    committees: Array.isArray(priorGovernance.committees) ? priorGovernance.committees : [],
    complianceFrameworks: priorGovernance.complianceFrameworks?.length
      ? priorGovernance.complianceFrameworks
      : ["European Sustainability Reporting Standards (ESRS), FY2025 sustainability-statement reporting basis"],
    riskFramework: priorGovernance.riskFramework
      || "Group-wide risk and opportunity reporting is included in the FY2025 Annual Report; regional risk assessments are not allocated to each reportable division in the reviewed source set.",
    externalAuditor: priorGovernance.externalAuditor || "PwC, FY2025 sustainability-assurance provider",
    source: priorGovernance.source || "Allianz Group Annual Report 2025",
    sourceUrl: priorGovernance.sourceUrl || ANNUAL_REPORT_URL,
    sources: Array.isArray(priorGovernance.sources) && priorGovernance.sources.length
      ? priorGovernance.sources
      : ["Allianz Group Annual Report 2025, sustainability statement and Risk and Opportunity Report"],
    disclosureNote: priorGovernance.disclosureNote
      || "Board composition, director independence, committee effectiveness, and regional control assessments were not independently scored from the reviewed report. Do not infer them from the existence of group-level disclosure.",
  };
  research.ocmData = {
    ...priorOcm,
    trainingPrograms: hasLearningHours
      ? priorTraining
      : [...priorTraining, {
          name: "Average learning hours per employee",
          scale: "64.8 hours per employee in FY2025; 60.1 hours in FY2024",
          status: "Reported workforce learning metric; not a change-readiness or adoption rate",
        }],
    changeReadiness: priorOcm.changeReadiness || "Not disclosed at reportable-division level in reviewed FY2025 sources",
    employeeEngagement: priorOcm.employeeEngagement || "Not disclosed in reviewed FY2025 sources",
    stakeholderGroups: Array.isArray(priorOcm.stakeholderGroups) ? priorOcm.stakeholderGroups : [],
    communicationPlan: Array.isArray(priorOcm.communicationPlan) ? priorOcm.communicationPlan : [],
    source: priorOcm.source || "Allianz Group Annual Report 2025, Sustainability Statement",
    sourceUrl: priorOcm.sourceUrl || ANNUAL_REPORT_URL,
    disclosureNote: priorOcm.disclosureNote
      || "The report provides average learning hours per employee. It does not provide reportable-division change-readiness, employee-engagement, training-completion, or adoption-rate results.",
  };
  return JSON.stringify(research);
}

export async function completeAllianz2025DashboardData() {
  return db.transaction(async tx => {
    const [config] = await tx.select().from(whiteLabelConfigs)
      .where(eq(whiteLabelConfigs.id, ALLIANZ_FY2025_CONFIG_ID)).limit(1);
    if (!config || !config.companyName.toLowerCase().includes("allianz") || !config.appliedAt) {
      throw new Error("The verified applied Allianz configuration was not found; no data was changed.");
    }
    const [latestApplied] = await tx.select({ id: whiteLabelConfigs.id })
      .from(whiteLabelConfigs)
      .where(isNotNull(whiteLabelConfigs.appliedAt))
      .orderBy(desc(whiteLabelConfigs.appliedAt))
      .limit(1);
    if (latestApplied?.id !== ALLIANZ_FY2025_CONFIG_ID) {
      throw new Error("Allianz is no longer the most recently applied tenant; refusing to mutate it.");
    }

    const divisionRows = await tx.select().from(divisions)
      .where(eq(divisions.configId, ALLIANZ_FY2025_CONFIG_ID));
    const divisionIds = new Map<string, string>();
    for (const row of divisionRows) {
      const suffix = row.id.slice(ALLIANZ_FY2025_CONFIG_ID.length + 1);
      divisionIds.set(suffix, row.id);
    }
    if (divisionRows.length !== 13) {
      throw new Error(`Expected 13 Allianz divisions, found ${divisionRows.length}.`);
    }

    const configuredProfits: Array<{ suffix: string; prior: number; current: number; section: string }> = [
      ...Object.entries(reportedProfits).map(([suffix, values]) => ({
        suffix,
        prior: values.prior,
        current: values.current,
        section: "Allianz Group Annual Report 2025, reportable-segment financial results",
      })),
      ...divisionFacts
        .filter((row): row is DivisionFacts & { profit2024: number; profit2025: number; profitSource: string } =>
          row.profit2024 !== undefined && row.profit2025 !== undefined && !!row.profitSource)
        .map(row => ({
          suffix: row.suffix,
          prior: row.profit2024,
          current: row.profit2025,
          section: row.profitSource,
        })),
    ];
    for (const profit of configuredProfits) {
      const divisionId = divisionIds.get(profit.suffix);
      if (!divisionId) throw new Error(`Missing Allianz division ${profit.suffix}`);
      const row = divisionRows.find(candidate => candidate.id === divisionId)!;
      if ((row.profit2024 !== null || row.profit2025 !== null)
        && !row.description?.includes(ALLIANZ_FY2025_PROFIT_SOURCE_MARKER)) {
        throw new Error(`Division ${row.name} already has unmarked profit values; refusing to overwrite them.`);
      }
      const sourceNote = `${ALLIANZ_FY2025_PROFIT_SOURCE_MARKER} ${profit.section}; FY2024 and FY2025 values are EUR millions.`;
      const description = row.description?.includes(ALLIANZ_FY2025_PROFIT_SOURCE_MARKER)
        ? row.description
        : `${row.description ?? ""}\n\n${sourceNote}`.trim();
      await tx.update(divisions).set({
        profit2024: profit.prior,
        profit2025: profit.current,
        description,
      }).where(and(
        eq(divisions.id, divisionId),
        eq(divisions.configId, ALLIANZ_FY2025_CONFIG_ID),
      ));
    }

    const corporateOtherId = divisionIds.get("DIV-CO");
    if (!corporateOtherId) throw new Error("Missing Allianz division DIV-CO");
    const corporateOther = divisionRows.find(row => row.id === corporateOtherId)!;
    if (!corporateOther.ceo?.trim()) {
      await tx.update(divisions).set({
        ceo: "No separate segment leader was identified in the reviewed FY2025 Allianz sources.",
      }).where(and(
        eq(divisions.id, corporateOtherId),
        eq(divisions.configId, ALLIANZ_FY2025_CONFIG_ID),
      ));
    }

    const divisionKpiRows = makeDivisionKpiRows(ALLIANZ_FY2025_CONFIG_ID, divisionIds);
    const insertedDivisionKpis = await tx.insert(divisionKpis)
      .values(divisionKpiRows)
      .onConflictDoNothing()
      .returning({ id: divisionKpis.id });

    const projectRows = await tx.select({
      id: projects.id,
      name: projects.name,
      divisionId: projects.divisionId,
      businessUnitId: projects.businessUnitId,
    }).from(projects).where(eq(projects.configId, ALLIANZ_FY2025_CONFIG_ID));
    if (projectRows.length !== 34) {
      throw new Error(`Expected 34 Allianz projects, found ${projectRows.length}.`);
    }
    const projectKpiRows = makeProjectKpiRows(ALLIANZ_FY2025_CONFIG_ID, projectRows);
    const insertedProjectKpis = await tx.insert(kpis)
      .values(projectKpiRows)
      .onConflictDoNothing()
      .returning({ id: kpis.id });

    const leafRiskSuffixes = [
      "DIV-PC-GSC", "DIV-PC-WSE", "DIV-PC-APAC", "DIV-PC-GL",
      "DIV-LH-GSC", "DIV-LH-WSE", "DIV-LH-APAC", "DIV-LH-USA", "DIV-LH-GL",
      "DIV-CO",
    ];
    const leafRiskIds = leafRiskSuffixes.map(suffix => {
      const id = divisionIds.get(suffix);
      if (!id) throw new Error(`Missing Allianz risk-scope division ${suffix}`);
      return id;
    });
    const existingRiskRows = await tx.select({
      id: divisionRisks.id,
      divisionId: divisionRisks.divisionId,
    }).from(divisionRisks)
      .where(and(
        eq(divisionRisks.configId, ALLIANZ_FY2025_CONFIG_ID),
        inArray(divisionRisks.divisionId, leafRiskIds),
      ));
    const divisionsWithRisks = new Set(existingRiskRows.map(row => row.divisionId));
    const pendingReviewRisks = leafRiskIds
      .filter(divisionId => !divisionsWithRisks.has(divisionId))
      .map(divisionId => ({
        id: `${ALLIANZ_FY2025_CONFIG_ID}-FY25-risk-review-${divisionId.slice(ALLIANZ_FY2025_CONFIG_ID.length + 1)}`,
        configId: ALLIANZ_FY2025_CONFIG_ID,
        divisionId,
        type: "Division risk assessment disclosure",
        level: "not-assessed",
        description: `A division-specific risk assessment was not found in the reviewed FY2025 Allianz reporting. Group-wide risks have not been re-labelled as findings for this division.`,
        mitigation: "Request and record a risk review with the accountable division owner; absence of a published assessment is not evidence of low or no risk.",
      }));
    const insertedRisks = pendingReviewRisks.length
      ? await tx.insert(divisionRisks).values(pendingReviewRisks).onConflictDoNothing().returning({ id: divisionRisks.id })
      : [];

    const duplicateDelete = await tx.delete(divisionKpis)
      .where(and(
        eq(divisionKpis.configId, ALLIANZ_FY2025_CONFIG_ID),
        inArray(divisionKpis.id, duplicateOrMisattributedKpiIds),
      ))
      .returning({ id: divisionKpis.id });

    const remainingKpis = await tx.select().from(divisionKpis)
      .where(eq(divisionKpis.configId, ALLIANZ_FY2025_CONFIG_ID));
    let targetDisclosuresUpdated = 0;
    for (const row of remainingKpis) {
      if (
        ["Total business volume", "Total revenues"].includes(row.name)
        && row.target2025?.trim().toLowerCase() === "not disclosed"
        && row.source?.toLowerCase().includes("allianz group annual report 2025")
      ) {
        await tx.update(divisionKpis).set({
          target2025: NO_TARGET,
          source: `${row.source}; no segment-level FY2025 target was disclosed.`,
        }).where(and(
          eq(divisionKpis.id, row.id),
          eq(divisionKpis.configId, ALLIANZ_FY2025_CONFIG_ID),
        ));
        targetDisclosuresUpdated++;
      }
    }

    const researchData = mergeDisclosureProfile(config.aiResearchData);
    await tx.update(whiteLabelConfigs).set({
      industry: config.industry?.trim() || "Insurance",
      ticker: config.ticker?.trim() || "ALV",
      aiResearchData: researchData,
      updatedAt: new Date(),
    }).where(eq(whiteLabelConfigs.id, ALLIANZ_FY2025_CONFIG_ID));

    return {
      divisions: divisionRows.length,
      reportedProfitRows: configuredProfits.length,
      insertedDivisionKpis: insertedDivisionKpis.length,
      insertedProjectKpis: insertedProjectKpis.length,
      insertedRiskReviewRows: insertedRisks.length,
      removedDuplicateOrMisattributedDivisionKpis: duplicateDelete.length,
      updatedNoTargetDisclosures: targetDisclosuresUpdated,
      formalProjectKpiCount: projectKpiRows.length,
    };
  });
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("/allianz2025DashboardCompletion.ts")) {
  completeAllianz2025DashboardData()
    .then(result => {
      console.log("Allianz FY2025 dashboard completion:", result);
    })
    .catch(error => {
      console.error("Allianz FY2025 dashboard completion failed:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await pool.end();
    });
}