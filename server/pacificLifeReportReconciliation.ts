import { and, eq, inArray, sql } from "drizzle-orm";
import {
  climateMetrics,
  companyOverview,
  divisionKpis,
  divisions,
  keyResults,
  kpis,
  vroMetrics,
  whiteLabelConfigs,
} from "@shared/schema";
import { db } from "./db";

export const PACIFIC_LIFE_REPORT_CONFIG_ID = "915234c6-c6d5-475c-99b1-59d117a28e42";
export const PACIFIC_LIFE_REPORT_COMPANY = "Pacific Life";

const REPORT_URL =
  "https://www.pacificlife.com/content/dam/paclife/crp/public/financials/2025_Annual_Report.pdf";
const GLANCE_URL =
  "https://www.pacificlife.com/content/dam/paclife/crp/public/financials/2025_Pacific_Life_at_a_Glance.pdf";
const NOT_DISCLOSED = "Not disclosed";
const MODELED_SOURCE = "Modeled planning estimate (not company-reported)";

type CanonicalMetric = {
  key: string;
  name: string;
  rawValue: string;
  unit: string;
  year: 2025 | 1868;
  prior?: { rawValue: string; year: 2024 };
  source: string;
  category: string;
  division?: "Consumer Markets" | "Institutional" | "Reinsurance" | "Workforce Benefits" | "Investments";
  aliases?: string[];
};

const metric = (
  key: string,
  name: string,
  rawValue: string,
  unit: string,
  sourcePage: string,
  category: string,
  extra: Partial<CanonicalMetric> = {},
): CanonicalMetric => ({
  key, name, rawValue, unit, year: 2025, source: `${REPORT_URL} ${sourcePage}`, category, ...extra,
});

/**
 * Audited registry tracked with the reconciliation code. Values are transcribed
 * from the saved 2025 report audit; no runtime .local file or research call is used.
 */
export const PACIFIC_LIFE_2025_CANONICAL_METRICS: readonly CanonicalMetric[] = [
  { key: "employees", name: "Global Employees", rawValue: "4,750", unit: "employees", year: 2025, source: GLANCE_URL, category: "Company" },
  { key: "founded", name: "Founded", rawValue: "1868", unit: "year", year: 1868, source: "Official Pacific Life company profile; the 2025 Annual Report says nearly 160 years", category: "Company" },
  metric("company-assets", "Company Assets", "$275.1B", "USD", "p. 2", "Financial", { prior: { rawValue: "$237.4B", year: 2024 } }),
  metric("adjusted-operating-income", "Adjusted Operating Income", "$1.5B", "USD adjusted operating income", "p. 2", "Financial", { prior: { rawValue: "$1.3B", year: 2024 } }),
  metric("operating-revenues", "Operating Revenues", "$18.8B", "USD", "p. 2", "Financial", { prior: { rawValue: "$15.7B", year: 2024 } }),
  metric("equity", "Equity", "$16.4B", "USD", "p. 2", "Financial", { prior: { rawValue: "$15.5B", year: 2024 } }),
  metric("liabilities", "Policyholder and Other Liabilities", "$260.5B", "USD", "p. 2", "Financial", { prior: { rawValue: "$225.4B", year: 2024 }, aliases: ["Policyholder & Other Liabilities"] }),
  metric("benefits", "Promised Benefits Delivered", "$25B", "USD", "p. 3", "Customer"),
  metric("company-life-in-force", "Company Life Insurance In Force", "$1.6T", "USD", "financial highlights", "Company"),
  metric("life-sales", "Total Life Insurance Sales", "$776M", "USD", "p. 10", "Sales", { division: "Consumer Markets", aliases: ["Life Insurance Sales"] }),
  metric("recurring-life-sales", "Recurring Premium Life Insurance Sales", "$1.2B", "USD", "p. 10", "Sales", { division: "Consumer Markets" }),
  metric("annuity-sales", "Annuity Sales", "$16B", "USD", "p. 10", "Sales", { division: "Consumer Markets", aliases: ["Total Annuity Sales"] }),
  metric("rila-sales", "RILA Sales", "more than $2B", "USD", "p. 10", "Sales", { division: "Consumer Markets" }),
  metric("life-sales-rank", "Total Life Insurance Sales Rank", "#1", "rank", "p. 10", "Market", { division: "Consumer Markets", aliases: ["Life Insurance Sales Rank"] }),
  metric("annuity-rank", "Annuity Sales Rank", "Top 10", "rank", "p. 10", "Market", { division: "Consumer Markets" }),
  metric("prt-sales", "Pension Risk Transfer Sales", "$3.2B", "USD", "p. 11", "Sales", { division: "Institutional" }),
  metric("stable-wrap", "Stable Value Wrap New Business", "$4.5B", "USD", "p. 11", "Sales", { division: "Institutional" }),
  metric("institutional-aum-auw", "Institutional AUM Plus Assets Under Wrap", "$82B", "USD combined AUM and assets under wrap", "p. 11", "Assets", { division: "Institutional", aliases: ["Total AUM and AUW", "Total Assets Under Management and Assets Under Wrap"] }),
  metric("jumbo-prt", "Jumbo Pension Risk Transfer Transaction", "$1.2B", "USD", "p. 11", "Transaction", { division: "Institutional" }),
  metric("plans", "Defined Contribution Plans Served", "1,200", "plans", "p. 11", "Volume", { division: "Institutional", aliases: ["Plans Served"] }),
  metric("individuals", "Individuals Receiving Retirement Security", "nearly 500,000", "individuals", "p. 11", "Volume", { division: "Institutional", aliases: ["Individuals Covered"] }),
  metric("treaties", "Reinsurance Treaties", "1,970", "treaties", "p. 12", "Volume", { division: "Reinsurance" }),
  metric("countries", "Reinsurance Countries", "18", "countries", "p. 12", "Volume", { division: "Reinsurance", aliases: ["Countries Served"] }),
  metric("re-life-in-force", "Reinsurance Life Insurance In Force", "$967B", "USD", "p. 12", "Volume", { division: "Reinsurance", aliases: ["Life Insurance In Force", "Life Insurance In Force - Reinsurance"] }),
  metric("lives", "Lives Reinsured", "14.6M", "lives", "p. 12", "Volume", { division: "Reinsurance" }),
  metric("largest-reinsurance", "Largest Reinsurance Transaction", "$1.4B", "USD", "p. 12", "Transaction", { division: "Reinsurance" }),
  metric("underwriteme", "UnderwriteMe Applications Processed", "4.2M", "applications", "p. 12", "Volume", { division: "Reinsurance" }),
  metric("wb-growth", "Workforce Benefits Sales Growth", "10x", "year-over-year multiple", "p. 13", "Growth", { division: "Workforce Benefits", aliases: ["Annualized Growth YoY"] }),
  metric("enrollment", "Enrollment Records Processed", "6.5M", "records", "p. 13", "Volume", { division: "Workforce Benefits" }),
  metric("repeat-broker", "Repeat Broker Sales", "85%", "percent", "p. 13", "Sales", { division: "Workforce Benefits" }),
  metric("states", "States With Products Available", "49", "states", "p. 13", "Market", { division: "Workforce Benefits", aliases: ["States with Available Products"] }),
  metric("invested-assets", "General-Account Invested Assets", "$186B", "USD", "p. 14", "Assets", { division: "Investments", aliases: ["Total Invested Assets"] }),
  metric("new-investments", "New Investments", "$40B", "USD", "p. 14", "Investment", { division: "Investments" }),
  metric("investment-grade", "Fixed-Income Holdings Investment Grade", "96%", "percent", "p. 14", "Investment", { division: "Investments", aliases: ["Investment Grade Holdings"] }),
  metric("asset-cagr", "Compounded Annual Asset Growth", "12% over the past five years", "percent CAGR", "p. 14", "Growth", { division: "Investments", aliases: ["5-Year Compounded Annual Asset Growth"] }),
  metric("housing", "Investments Supporting U.S. Housing Markets", "$22B", "USD", "p. 14", "Investment", { division: "Investments", aliases: ["U.S. Housing Market Investments"] }),
  metric("giving", "Global Charitable Giving", "$9.7M", "USD", "pp. 7-8", "Community", { aliases: ["Charitable Giving"] }),
  metric("ocean", "Ocean Health Investment", "$19.4M globally, including $800K in 2025", "USD", "pp. 7-8", "Environmental Investment"),
  metric("college", "College and Career Readiness Investment", "$3.6M over four years, including $1M in 2025", "USD", "pp. 7-8", "Community"),
  metric("food", "Food Security Investment", "$4.1M over four years, including $870K in 2025", "USD", "pp. 7-8", "Community"),
  metric("seniors", "Vulnerable Seniors Commitment", "more than $5M through 2030, including more than $1M in 2025", "USD", "pp. 7-8", "Community"),
  metric("responsible-assets", "Responsible-Investment-Related Assets", "$18.1B", "USD assets", "pp. 7-8", "Responsible Investment"),
  metric("volunteer-hours", "Volunteer Hours", "21,000", "hours", "pp. 7-8", "Community"),
  metric("volunteers", "Volunteers", "3,420", "volunteers", "2025 Impact Highlights", "Community"),
  metric("charities", "Charities Supported by Volunteering", "250", "charities", "pp. 7-8", "Community"),
  metric("cleanups", "Global Cleanup Activities", "22 in 8 cities", "activities and cities", "2025 Impact Highlights", "Environment"),
  metric("trash", "Trash Cleared", "1,340+ pounds by nearly 500 volunteers", "pounds", "2025 Impact Highlights", "Environment"),
] as const;

const DIVISION_ONLY_AUDITED_ROWS: CanonicalMetric[] = [
  metric("term-rank", "Term Life Market Share Rank", "#5", "rank", "p. 10", "Market", { division: "Consumer Markets" }),
  metric("in-force-members", "In-Force Members", "1,000,000", "members", "p. 3", "Volume", { division: "Consumer Markets" }),
  metric("prt-rank", "Pension Risk Transfer Rank", "#5", "rank", "p. 11", "Market", { division: "Institutional" }),
];

const aliasesFor = (m: CanonicalMetric) => [m.name, ...(m.aliases ?? [])];
const parseObject = (value: string | null | undefined): Record<string, any> => {
  try {
    const parsed = value ? JSON.parse(value) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};
const parseJson = (value: string | null | undefined): unknown => {
  try { return value ? JSON.parse(value) : undefined; } catch { return undefined; }
};

export function isPacificLifeReportTarget(configId: string, companyName: string): boolean {
  return configId === PACIFIC_LIFE_REPORT_CONFIG_ID && companyName === PACIFIC_LIFE_REPORT_COMPANY;
}

function patchKpiArray(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  const definitions = [...PACIFIC_LIFE_2025_CANONICAL_METRICS, ...DIVISION_ONLY_AUDITED_ROWS];
  const byAlias = new Map(definitions.flatMap((m) => aliasesFor(m).map((alias) => [alias.toLowerCase(), m])));
  const seen = new Set<string>();
  const patched: any[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") { patched.push(raw); continue; }
    const definition = byAlias.get(String(raw.name ?? "").toLowerCase());
    if (!definition) { patched.push(raw); continue; }
    if (seen.has(definition.key)) continue;
    seen.add(definition.key);
    const next = { ...raw };
    delete next.value2023;
    next.name = definition.name;
    next.value2025 = definition.rawValue;
    next.value2024 = definition.prior?.rawValue ?? NOT_DISCLOSED;
    next.currentYear = 2025;
    next.priorYear = definition.prior ? 2024 : null;
    next.target2025 = NOT_DISCLOSED;
    next.unit = definition.unit;
    next.source = definition.source;
    patched.push(next);
  }
  return patched;
}

export function patchPacificLifeReportCaches(
  aiResearchData: string | null | undefined,
  groundedFacts: string | null | undefined,
  divisionsData: string | null | undefined,
) {
  const research = parseObject(aiResearchData);
  const grounded = parseObject(groundedFacts);
  const divisionsValue = parseJson(divisionsData);
  const patchDivisions = (value: unknown) => Array.isArray(value)
    ? value.map((division: any) => ({ ...division, kpis: patchKpiArray(division?.kpis) }))
    : value;
  const financialKpis = PACIFIC_LIFE_2025_CANONICAL_METRICS
    .filter((m) => ["Financial", "Assets"].includes(m.category) && !m.division)
    .map((m) => ({
      name: m.name, value2025: m.rawValue, value2024: m.prior?.rawValue ?? NOT_DISCLOSED,
      currentYear: 2025, priorYear: m.prior ? 2024 : null, unit: m.unit, source: m.source,
    }));
  const climate = [
    {
      category: "Environmental Investment", name: "Ocean Health Investment",
      value: 19400000, unit: "USD", year: 2025, contribution2025: 800000,
      targetValue: null, targetYear: null, source: `${REPORT_URL} pp. 7-8`,
    },
    {
      category: "Social Investment", name: "Responsible-Investment-Related Assets",
      value: 18100000000, unit: "USD assets", year: 2025,
      targetValue: null, targetYear: null, source: `${REPORT_URL} pp. 7-8`,
    },
  ];
  return {
    aiResearchData: JSON.stringify({
      ...research,
      employees: 4750,
      fiscalYear: "FY2025",
      divisions: patchDivisions(research.divisions),
      reportedFinancials: Object.fromEntries(financialKpis.map((m) => [m.name, m])),
      reportYearSemantics: "value2025/current=2025; value2024/prior=2024 only when reported; generated forecasts removed",
    }),
    groundedFacts: JSON.stringify({
      ...grounded,
      companyFacts: { ...(grounded.companyFacts ?? {}), employees: 4750, fiscalYear: "FY2025" },
      financialKpis,
      climateMetrics: climate,
      reportYearSemantics: "value2025/current=2025; value2024/prior=2024 only when reported; generated forecasts removed",
    }),
    divisionsData: divisionsValue === undefined ? divisionsData : JSON.stringify(patchDivisions(divisionsValue)),
  };
}

const zeroCounts = () => ({
  config: 0, companyOverview: 0, divisionKpisUpdated: 0, divisionKpisInserted: 0,
  divisionKpisDeleted: 0, flatKpisUpserted: 0, climateUpdated: 0,
  climateInserted: 0, climateDeleted: 0, keyResultsRelabeled: 0, vroMetricsUpdated: 0,
});

/**
 * Idempotently reconciles only the exact Pacific Life tenant. The legacy
 * division_kpis schema calls its display-current column value_2024; the module
 * therefore keeps the verified 2025 display value there for compatibility and
 * puts explicit current/prior years in source and in the modern flat KPI/cache
 * records. A later schema/UI migration should rename that legacy column.
 */
export async function reconcilePacificLifeReport(configId: string): Promise<Record<string, number>> {
  const empty = zeroCounts();
  if (configId !== PACIFIC_LIFE_REPORT_CONFIG_ID) return empty;

  return db.transaction(async (tx) => {
    const counts = zeroCounts();
    const [config] = await tx.select().from(whiteLabelConfigs).where(and(
      eq(whiteLabelConfigs.id, configId),
      eq(whiteLabelConfigs.companyName, PACIFIC_LIFE_REPORT_COMPANY),
    )).for("update").limit(1);
    if (!config || !isPacificLifeReportTarget(config.id, config.companyName)) return counts;

    const caches = patchPacificLifeReportCaches(
      config.aiResearchData, config.groundedFacts, config.divisionsData,
    );
    await tx.update(whiteLabelConfigs).set({
      employees: 4750, fiscalYear: "FY2025", revenue: "$18.8B",
      aiResearchData: caches.aiResearchData,
      groundedFacts: caches.groundedFacts,
      divisionsData: caches.divisionsData ?? config.divisionsData,
      updatedAt: new Date(),
    }).where(and(eq(whiteLabelConfigs.id, configId), eq(whiteLabelConfigs.companyName, PACIFIC_LIFE_REPORT_COMPANY)));
    counts.config = 1;

    const overview = await tx.update(companyOverview).set({
      employees: 4750,
      yearsOfHistory: null,
      adjustedOperatingProfitValue: 1500,
      adjustedOperatingProfitUnit: "USD millions; adjusted operating income",
      adjustedOperatingProfitYear: 2025,
      assetsUnderManagementValue: 82,
      assetsUnderManagementUnit: "USD billions; combined AUM + assets under wrap",
      source: `Pacific Life 2025 Annual Report pp. 2, 11 (${REPORT_URL}); employees: ${GLANCE_URL}. Company assets are $275.1B; the $82B field is combined Institutional AUM plus assets under wrap.`,
      updatedAt: new Date(),
    }).where(and(eq(companyOverview.configId, configId), eq(companyOverview.companyName, PACIFIC_LIFE_REPORT_COMPANY))).returning({ id: companyOverview.id });
    counts.companyOverview = overview.length;

    const divisionRows = await tx.select({ id: divisions.id, name: divisions.name })
      .from(divisions).where(eq(divisions.configId, configId));
    const divisionIds = new Map(divisionRows.map((row) => [row.name, row.id]));
    const existingDivisionKpis = await tx.select().from(divisionKpis).where(eq(divisionKpis.configId, configId));
    const divisionDefinitions = [...PACIFIC_LIFE_2025_CANONICAL_METRICS.filter((m) => m.division), ...DIVISION_ONLY_AUDITED_ROWS];

    for (const definition of divisionDefinitions) {
      const divisionId = divisionIds.get(definition.division!);
      if (!divisionId) continue;
      const names = new Set(aliasesFor(definition).map((name) => name.toLowerCase()));
      const candidates = existingDivisionKpis.filter((row) => names.has(row.name.toLowerCase()));
      const sameDivision = candidates.filter((row) => row.divisionId === divisionId);
      const canonical = [...sameDivision, ...candidates].sort((a, b) => {
        const ag = a.id.includes("grounded-kpi") ? 1 : 0;
        const bg = b.id.includes("grounded-kpi") ? 1 : 0;
        return ag - bg || String(a.createdAt).localeCompare(String(b.createdAt)) || a.id.localeCompare(b.id);
      })[0];
      const source = `${definition.source}; reported current year 2025; 2024 prior ${definition.prior ? "reported" : "not disclosed"}; target not disclosed. Legacy value_2024 column displays current 2025.`;
      if (canonical) {
        await tx.update(divisionKpis).set({
          divisionId, name: definition.name,
          value2023: definition.prior?.rawValue ?? NOT_DISCLOSED,
          value2024: definition.rawValue, target2025: NOT_DISCLOSED,
          unit: definition.unit, source,
        }).where(and(eq(divisionKpis.id, canonical.id), eq(divisionKpis.configId, configId)));
        counts.divisionKpisUpdated++;
        const duplicateIds = candidates.filter((row) => row.id !== canonical.id).map((row) => row.id);
        if (duplicateIds.length) {
          const deleted = await tx.delete(divisionKpis).where(and(
            eq(divisionKpis.configId, configId), inArray(divisionKpis.id, duplicateIds),
          )).returning({ id: divisionKpis.id });
          counts.divisionKpisDeleted += deleted.length;
        }
      } else {
        await tx.insert(divisionKpis).values({
          id: `${configId}-report-2025-${definition.key}`, configId, divisionId,
          name: definition.name, value2023: definition.prior?.rawValue ?? NOT_DISCLOSED,
          value2024: definition.rawValue, target2025: NOT_DISCLOSED,
          unit: definition.unit, source,
        });
        counts.divisionKpisInserted++;
      }
    }

    // Remove the seven company-level/CSR rows that generic grounding attached to
    // Workforce Benefits. Their canonical forms are retained in flat kpis below.
    const companyDefinitions = PACIFIC_LIFE_2025_CANONICAL_METRICS.filter((m) => !m.division);
    const companyAliases = new Set(companyDefinitions.flatMap(aliasesFor).map((name) => name.toLowerCase()));
    const misplacedIds = existingDivisionKpis
      .filter((row) => companyAliases.has(row.name.toLowerCase()))
      .map((row) => row.id);
    if (misplacedIds.length) {
      const deleted = await tx.delete(divisionKpis).where(and(
        eq(divisionKpis.configId, configId), inArray(divisionKpis.id, misplacedIds),
      )).returning({ id: divisionKpis.id });
      counts.divisionKpisDeleted += deleted.length;
    }

    // Once flat KPIs exist, /api/kpis no longer falls back to division_kpis.
    // Seed the complete audited registry so adding company facts does not hide
    // the verified division facts globally.
    for (const definition of PACIFIC_LIFE_2025_CANONICAL_METRICS) {
      const id = `${configId}-report-2025-${definition.key}`;
      await tx.insert(kpis).values({
        id, configId, businessUnitId: definition.division ? divisionIds.get(definition.division) ?? null : null,
        name: definition.name, category: definition.category,
        description: `Reported ${definition.year} value. ${definition.prior ? "Reported prior is 2024." : "No prior reported."}`,
        currentValue: definition.rawValue,
        baselineValue: definition.prior?.rawValue ?? NOT_DISCLOSED,
        targetValue: NOT_DISCLOSED, unit: definition.unit, trend: "stable",
        dataSource: definition.source, dataSourceUrl: definition.source.includes(REPORT_URL) ? REPORT_URL : null,
        dataSourceDate: definition.year === 2025 ? "2025-12-31" : null,
        lastMeasuredDate: definition.year === 2025 ? "2025-12-31" : null,
      }).onConflictDoUpdate({
        target: kpis.id,
        set: {
          businessUnitId: definition.division ? divisionIds.get(definition.division) ?? null : null,
          name: definition.name, category: definition.category,
          description: `Reported ${definition.year} value. ${definition.prior ? "Reported prior is 2024." : "No prior reported."}`,
          currentValue: definition.rawValue, baselineValue: definition.prior?.rawValue ?? NOT_DISCLOSED,
          targetValue: NOT_DISCLOSED, unit: definition.unit, dataSource: definition.source,
          dataSourceUrl: definition.source.includes(REPORT_URL) ? REPORT_URL : null,
          dataSourceDate: definition.year === 2025 ? "2025-12-31" : null,
          lastMeasuredDate: definition.year === 2025 ? "2025-12-31" : null, updatedAt: new Date(),
        },
      });
      counts.flatKpisUpserted++;
    }

    const climateDefinitions = [
      {
        name: "Ocean Health Investment", category: "Environmental Investment", value: 19400000,
        unit: "USD cumulative",
        description: "$19.4M invested globally in ocean health, including a $800K contribution in 2025. The contribution is not a target.",
      },
      {
        name: "Responsible-Investment-Related Assets", category: "Social Investment", value: 18100000000,
        unit: "USD assets",
        description: "$18.1B in assets related to socially responsible and environmental efforts. This is an asset measure, not a climate target.",
      },
    ];
    const existingClimate = await tx.select().from(climateMetrics).where(eq(climateMetrics.configId, configId));
    for (const definition of climateDefinitions) {
      const aliases = definition.name === "Responsible-Investment-Related Assets"
        ? new Set([definition.name, "Socially Responsible Investment"])
        : new Set([definition.name]);
      const candidates = existingClimate.filter((row) => aliases.has(row.metricName))
        .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || a.id.localeCompare(b.id));
      const canonical = candidates[0];
      const values = {
        metricName: definition.name, category: definition.category, value: definition.value,
        unit: definition.unit, description: definition.description,
        targetValue: null, targetYear: null, baseYear: null, progress: null,
        source: `${REPORT_URL} pp. 7-8; targets not disclosed`,
      };
      if (canonical) {
        await tx.update(climateMetrics).set(values).where(and(eq(climateMetrics.id, canonical.id), eq(climateMetrics.configId, configId)));
        counts.climateUpdated++;
        const duplicateIds = candidates.slice(1).map((row) => row.id);
        if (duplicateIds.length) {
          const deleted = await tx.delete(climateMetrics).where(and(
            eq(climateMetrics.configId, configId), inArray(climateMetrics.id, duplicateIds),
          )).returning({ id: climateMetrics.id });
          counts.climateDeleted += deleted.length;
        }
      } else {
        await tx.insert(climateMetrics).values({ ...values, id: `${configId}-report-2025-climate-${definition.name === "Ocean Health Investment" ? "ocean" : "responsible-assets"}`, configId });
        counts.climateInserted++;
      }
    }

    const legacyIds = [1, 2, 3, 4].map((n) => `${configId}-okr-${n}-kr-1`);
    const legacy = await tx.update(keyResults).set({
      description: sql`CASE WHEN ${keyResults.description} LIKE 'Modeled planning representation (not a company-reported 0/100 measure): %' THEN ${keyResults.description} ELSE 'Modeled planning representation (not a company-reported 0/100 measure): ' || ${keyResults.description} END`,
      dataSource: MODELED_SOURCE, dataSourceUrl: null, lastMeasuredDate: null,
    }).where(and(eq(keyResults.configId, configId), inArray(keyResults.id, legacyIds))).returning({ id: keyResults.id });
    counts.keyResultsRelabeled += legacy.length;

    const unsupportedMetrics = [
      "Risk-owner coverage", "Initiatives with adoption reporting", "Initiatives with outcome measures",
      "Governance checkpoint completion", "Programs with completion measures",
      "Programs with outcome measures", "Initiatives with change plans",
    ];
    const unsupported = await tx.update(keyResults).set({
      dataSource: MODELED_SOURCE, dataSourceUrl: null, lastMeasuredDate: null,
    }).where(and(eq(keyResults.configId, configId), inArray(keyResults.metricName, unsupportedMetrics))).returning({ id: keyResults.id });
    counts.keyResultsRelabeled += unsupported.length;

    for (const reported of [
      { metricName: "Operating revenue", current: "18.8", prior: "15.7", unit: "USD billions" },
      { metricName: "Adjusted operating income", current: "1.5", prior: "1.3", unit: "USD billions" },
    ]) {
      const rows = await tx.update(keyResults).set({
        currentValue: reported.current, baselineValue: reported.prior, unit: reported.unit,
        description: `Reported 2025 current ${reported.current}; reported 2024 prior ${reported.prior}. Target is modeled planning, not report guidance.`,
        dataSource: `Pacific Life 2025 Annual Report p. 2: current year 2025 and prior year 2024; target is ${MODELED_SOURCE}`,
        dataSourceUrl: REPORT_URL, lastMeasuredDate: "2025-12-31",
      }).where(and(eq(keyResults.configId, configId), eq(keyResults.metricName, reported.metricName))).returning({ id: keyResults.id });
      counts.keyResultsRelabeled += rows.length;
    }

    for (const correction of [
      { suffix: "total-portfolio-value", value: "33", unit: "$M" },
      { suffix: "cost-avoidance", value: "1.518", unit: "$M" },
    ]) {
      const rows = await tx.update(vroMetrics).set({
        value: correction.value, unit: correction.unit, updatedAt: new Date(),
      }).where(and(
        eq(vroMetrics.configId, configId),
        eq(vroMetrics.metricKey, `dash-${configId}-${correction.suffix}`),
        eq(vroMetrics.source, "Modeled planning estimate from stored project signals (not company-reported)"),
      )).returning({ id: vroMetrics.id });
      counts.vroMetricsUpdated += rows.length;
    }

    return counts;
  });
}