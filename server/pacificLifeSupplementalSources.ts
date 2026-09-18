import { readFile, stat } from "node:fs/promises";
import { and, eq } from "drizzle-orm";
import {
  climateMetrics,
  companyOverview,
  kpis,
  uploadedDocumentFiles,
  whiteLabelConfigs,
} from "@shared/schema";
import { db } from "./db";
import {
  PACIFIC_LIFE_REPORT_COMPANY,
  PACIFIC_LIFE_REPORT_CONFIG_ID,
  isPacificLifeReportTarget,
} from "./pacificLifeReportReconciliation";

export const PACIFIC_LIFE_GLANCE_FILENAME =
  "2025_Pacific_Life_at_a_Glance_1789706133593.pdf";
export const PACIFIC_LIFE_GLANCE_SOURCE_URL =
  "https://www.pacificlife.com/content/dam/paclife/crp/public/financials/2025_Pacific_Life_at_a_Glance.pdf";
export const PACIFIC_LIFE_CSR_SOURCE_URL =
  "https://www.pacificlife.com/home/corporate-social-responsibility.html";
const PACIFIC_LIFE_CSR_CHILD_BASE =
  "https://www.pacificlife.com/home/corporate-social-responsibility";

const GLANCE_FILE_PATH = `attached_assets/${PACIFIC_LIFE_GLANCE_FILENAME}`;
const NOT_DISCLOSED = "Not disclosed";

export type PacificLifeSupplementalFact = {
  id: string;
  name: string;
  displayValue: string;
  numericValue?: number;
  unit: string;
  period: string;
  scope: "Pacific Life";
  sourceUrl: string;
  sourceQuote: string;
  qualifiers: readonly string[];
  category: "Company" | "Community" | "Environment" | "Responsible Investment";
  existingReportKey?: string;
  aliases?: readonly string[];
};

/**
 * Manually tracked, official-source registry. CSR counter values are transcribed
 * from data-animating-numbers-end-value in the saved raw parent page and checked
 * against the associated child-page copy; the visible pre-animation zero is not
 * source data.
 */
export const PACIFIC_LIFE_SUPPLEMENTAL_FACTS: readonly PacificLifeSupplementalFact[] = [
  {
    id: "years-in-business", name: "Years in Business", displayValue: "158", numericValue: 158,
    unit: "years", period: "As of December 31, 2025", scope: "Pacific Life",
    sourceUrl: PACIFIC_LIFE_GLANCE_SOURCE_URL, sourceQuote: "158 Years in business",
    qualifiers: ["The PDF also uses the less precise narrative phrase “nearly 160 years”."], category: "Company",
  },
  {
    id: "fortune-rank", name: "Fortune 500 Revenue Rank", displayValue: "#240", numericValue: 240,
    unit: "rank", period: "Ranking as of June 2026", scope: "Pacific Life",
    sourceUrl: PACIFIC_LIFE_GLANCE_SOURCE_URL, sourceQuote: "240 FORTUNE 500® company by total revenue rank",
    qualifiers: ["FORTUNE ranking is of the top 500 U.S. firms by total revenue."], category: "Company",
  },
  ...([
    ["am-best-rating", "AM Best Financial Strength Rating", "A+", "AM Best: A+ (Stable outlook)"],
    ["fitch-rating", "Fitch Financial Strength Rating", "AA-", "Fitch: AA- (Stable outlook)"],
    ["moodys-rating", "Moody’s Financial Strength Rating", "Aa3", "Moody’s: Aa3 (Stable outlook)"],
    ["sp-rating", "S&P Financial Strength Rating", "AA-", "S&P: AA- (Stable outlook)"],
  ] as const).map(([id, name, displayValue, sourceQuote]) => ({
    id, name, displayValue, unit: "rating", period: "As of March 17, 2026",
    scope: "Pacific Life" as const, sourceUrl: PACIFIC_LIFE_GLANCE_SOURCE_URL, sourceQuote,
    qualifiers: ["Stable outlook.", "A rating is the issuing agency’s opinion, not a statement of fact or a recommendation."],
    category: "Company" as const,
  })),
  {
    id: "giving", existingReportKey: "giving", name: "Global Charitable Giving", displayValue: "$9.7M",
    numericValue: 9_700_000, unit: "USD", period: "2025", scope: "Pacific Life",
    sourceUrl: PACIFIC_LIFE_CSR_SOURCE_URL,
    sourceQuote: "In global charitable giving from Pacific Life and the Pacific Life Foundation in 2025",
    qualifiers: ["Parent-page animated counter end value is 9.7; the visible initial 0 is not the value."], category: "Community",
  },
  {
    id: "employee-engagement-grants", name: "Employee Engagement Grants", displayValue: "$2.6M",
    numericValue: 2_600_000, unit: "USD", period: "2025", scope: "Pacific Life",
    sourceUrl: `${PACIFIC_LIFE_CSR_CHILD_BASE}/people.html`,
    sourceQuote: "In grants to support our employees’ engagement in their local communities",
    qualifiers: ["Parent-page animated counter end value is 2.6; the people child page confirms the grant context."], category: "Community",
  },
  {
    id: "volunteer-hours", existingReportKey: "volunteer-hours", name: "Volunteer Hours", displayValue: "21,000",
    numericValue: 21_000, unit: "hours", period: "2025", scope: "Pacific Life",
    sourceUrl: `${PACIFIC_LIFE_CSR_CHILD_BASE}/communities.html`,
    sourceQuote: "Hours spent by Pacific Life Volunteers with 250 charities around the globe",
    qualifiers: ["Parent-page animated counter end value is 21 with K suffix."], category: "Community",
  },
  {
    id: "charities", existingReportKey: "charities", name: "Charities Supported by Volunteering", displayValue: "250",
    numericValue: 250, unit: "charities", period: "2025", scope: "Pacific Life",
    sourceUrl: `${PACIFIC_LIFE_CSR_CHILD_BASE}/communities.html`,
    sourceQuote: "Hours spent by Pacific Life Volunteers with 250 charities around the globe",
    qualifiers: ["Charity count is the scope attached to the 21,000 volunteer-hour statement."], category: "Community",
  },
  {
    id: "ocean", existingReportKey: "ocean", name: "Ocean Health Investment",
    displayValue: "$19.4M globally, including $800K in 2025", numericValue: 19_400_000,
    unit: "USD cumulative", period: "Cumulative to date; includes $800,000 in 2025", scope: "Pacific Life",
    sourceUrl: `${PACIFIC_LIFE_CSR_CHILD_BASE}/environment.html`,
    sourceQuote: "Invested globally in ocean health and the conservation of marine mammals, including $800K in funding in 2025",
    qualifiers: ["$19.4M is cumulative; $800K is the 2025 component, not a target."], category: "Environment",
  },
  {
    id: "seniors", existingReportKey: "seniors", name: "Vulnerable Seniors Commitment",
    displayValue: "more than $5M through 2030", numericValue: 5_000_000, unit: "USD commitment",
    period: "Commitment through 2030", scope: "Pacific Life",
    sourceUrl: `${PACIFIC_LIFE_CSR_CHILD_BASE}/communities.html`,
    sourceQuote: "Committed to support vulnerable seniors through 2030",
    qualifiers: ["The child page says at least $5M; the animated parent display uses $5M+."], category: "Community",
  },
  {
    id: "college", existingReportKey: "college", name: "College and Career Readiness Investment",
    displayValue: "$3.6M over four years, including $1M+ in 2025", numericValue: 3_600_000,
    unit: "USD", period: "Four-year total; includes more than $1M in 2025", scope: "Pacific Life",
    sourceUrl: `${PACIFIC_LIFE_CSR_CHILD_BASE}/communities.html`,
    sourceQuote: "Invested in college and career readiness initiatives over the past four years, including $1M+ in 2025",
    qualifiers: ["The four-year total and 2025 component must not be conflated."], category: "Community",
  },
  {
    id: "responsible-assets", existingReportKey: "responsible-assets",
    name: "Responsible-Investment-Related Assets", displayValue: "$18.1B", numericValue: 18_100_000_000,
    unit: "USD assets", period: "Current amount stated on the CSR page", scope: "Pacific Life",
    sourceUrl: PACIFIC_LIFE_CSR_SOURCE_URL,
    sourceQuote: "Invested by Pacific Life in assets related to socially responsible efforts in underserved and low-income communities, as well as environmental efforts",
    qualifiers: ["This is an asset measure, not a charitable contribution or emissions target."], category: "Responsible Investment",
  },
  {
    id: "impact-housing", name: "IMPACT Housing Investments", displayValue: "$485M",
    numericValue: 485_000_000, unit: "USD investments", period: "Current amount stated on the CSR page",
    scope: "Pacific Life", sourceUrl: PACIFIC_LIFE_CSR_SOURCE_URL,
    sourceQuote: "In IMPACT investments focused on providing financing to expand low-income housing opportunities in the United States",
    qualifiers: ["Scope is low-income housing opportunities in the United States."], category: "Responsible Investment",
  },
  {
    id: "cleanups", existingReportKey: "cleanups", name: "Global Cleanup Activities", displayValue: "22 in 8 cities",
    numericValue: 22, unit: "activities", period: "2025", scope: "Pacific Life",
    sourceUrl: `${PACIFIC_LIFE_CSR_CHILD_BASE}/environment.html`,
    sourceQuote: "Global environmental cleanups and events across 8 cities around the world",
    qualifiers: ["Parent-page animated counter end value is 22; geographic scope is 8 cities."], category: "Environment",
  },
] as const;

export const PACIFIC_LIFE_PRECISE_ANNUAL_CONFIRMATIONS = [
  { name: "Company Assets", value: "$275.1B" },
  { name: "Operating Revenues", value: "$18.8B" },
  { name: "Equity", value: "$16.4B" },
] as const;

export function extractAnimatedCounterEndValues(html: string): number[] {
  return [...html.matchAll(/data-animating-numbers-end-value=["']([0-9.]+)["']/g)]
    .map((match) => Number(match[1]));
}

export function isPacificLifeSupplementalTarget(configId: string, companyName: string): boolean {
  return isPacificLifeReportTarget(configId, companyName);
}

function parseObject(value: string | null | undefined): Record<string, any> {
  try {
    const parsed = value ? JSON.parse(value) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function sourceCitation(fact: PacificLifeSupplementalFact): string {
  return `${fact.sourceUrl} — “${fact.sourceQuote}” (${fact.period}; scope: ${fact.scope}). ${fact.qualifiers.join(" ")}`;
}

function sourceDate(fact: PacificLifeSupplementalFact): string | null {
  if (fact.period === "As of March 17, 2026") return "2026-03-17";
  if (fact.period === "Ranking as of June 2026") return "2026-06";
  if (fact.period === "As of December 31, 2025" || fact.period === "2025") return "2025-12-31";
  return null;
}

function zeroCounts() {
  return {
    configUpdated: 0, companyOverviewUpdated: 0, uploadedDocumentFilesInserted: 0,
    uploadedDocumentFilesUpdated: 0, flatKpisInserted: 0, flatKpisUpdated: 0,
    climateMetricsInserted: 0, climateMetricsUpdated: 0,
  };
}

async function extractGlancePdf(): Promise<{ text: string; fileSize: number; pageCount: number }> {
  const bytes = await readFile(GLANCE_FILE_PATH);
  const [{ PDFParse }, file] = await Promise.all([import("pdf-parse"), stat(GLANCE_FILE_PATH)]);
  const parser = new PDFParse({ data: bytes });
  try {
    const result = await parser.getText();
    const text = result.text.trim();
    if (!text) throw new Error(`No readable text in ${PACIFIC_LIFE_GLANCE_FILENAME}`);
    return { text, fileSize: file.size, pageCount: result.pages?.length ?? 0 };
  } finally {
    await parser.destroy();
  }
}

export async function reconcilePacificLifeSupplementalSources(
  configId: string,
): Promise<Record<string, number>> {
  const empty = zeroCounts();
  if (configId !== PACIFIC_LIFE_REPORT_CONFIG_ID) return empty;

  return db.transaction(async (tx) => {
    const counts = zeroCounts();
    const [config] = await tx.select().from(whiteLabelConfigs).where(and(
      eq(whiteLabelConfigs.id, configId),
      eq(whiteLabelConfigs.companyName, PACIFIC_LIFE_REPORT_COMPANY),
    )).for("update").limit(1);
    if (!config || !isPacificLifeSupplementalTarget(config.id, config.companyName)) return counts;

    const existingFiles = await tx.select().from(uploadedDocumentFiles).where(and(
      eq(uploadedDocumentFiles.configId, configId),
      eq(uploadedDocumentFiles.filename, PACIFIC_LIFE_GLANCE_FILENAME),
    ));
    if (existingFiles.length === 0) {
      const document = await extractGlancePdf();
      await tx.insert(uploadedDocumentFiles).values({
        id: `${configId}-supplemental-at-a-glance-2025`, configId,
        filename: PACIFIC_LIFE_GLANCE_FILENAME, ...document,
      });
      counts.uploadedDocumentFilesInserted = 1;
    }

    const cache = {
      sourceId: "pacific-life-official-supplemental-2025-2026",
      companyName: PACIFIC_LIFE_REPORT_COMPANY,
      facts: PACIFIC_LIFE_SUPPLEMENTAL_FACTS,
      preciseAnnualReportValuesRetained: PACIFIC_LIFE_PRECISE_ANNUAL_CONFIRMATIONS,
      disclosure: "At a Glance rounds $275.1B/$18.8B/$16.4B to $275B/$19B/$16B; the more precise 2025 Annual Report values remain canonical.",
    };
    const research = parseObject(config.aiResearchData);
    const grounded = parseObject(config.groundedFacts);
    await tx.update(whiteLabelConfigs).set({
      aiResearchData: JSON.stringify({ ...research, supplementalSourceCache: cache }),
      groundedFacts: JSON.stringify({ ...grounded, supplementalSourceCache: cache }),
      updatedAt: new Date(),
    }).where(and(eq(whiteLabelConfigs.id, configId), eq(whiteLabelConfigs.companyName, PACIFIC_LIFE_REPORT_COMPANY)));
    counts.configUpdated = 1;

    const overviewRows = await tx.select().from(companyOverview).where(and(
      eq(companyOverview.configId, configId),
      eq(companyOverview.companyName, PACIFIC_LIFE_REPORT_COMPANY),
    ));
    if (overviewRows[0]) {
      const citation = `${PACIFIC_LIFE_GLANCE_SOURCE_URL}: 158 years in business as of December 31, 2025; Fortune rank 240 as of June 2026; financial-strength ratings as of March 17, 2026.`;
      const source = overviewRows[0].source?.includes(PACIFIC_LIFE_GLANCE_SOURCE_URL)
        ? overviewRows[0].source
        : [overviewRows[0].source, citation].filter(Boolean).join(" | ");
      await tx.update(companyOverview).set({ yearsOfHistory: 158, source, updatedAt: new Date() })
        .where(and(eq(companyOverview.id, overviewRows[0].id), eq(companyOverview.configId, configId)));
      counts.companyOverviewUpdated = 1;
    }

    const kpiFacts = PACIFIC_LIFE_SUPPLEMENTAL_FACTS;
    const existingKpis = await tx.select().from(kpis).where(eq(kpis.configId, configId));
    for (const fact of kpiFacts) {
      const expectedId = fact.existingReportKey
        ? `${configId}-report-2025-${fact.existingReportKey}`
        : `${configId}-supplemental-${fact.id}`;
      const names = new Set([fact.name, ...(fact.aliases ?? [])].map((name) => name.toLowerCase()));
      const existing = existingKpis.find((row) => row.id === expectedId)
        ?? existingKpis.find((row) => names.has(row.name.toLowerCase()));
      const citation = sourceCitation(fact);
      const values = {
        name: fact.name, category: fact.category,
        description: `${fact.sourceQuote}. ${fact.qualifiers.join(" ")}`,
        currentValue: fact.displayValue, targetValue: NOT_DISCLOSED, unit: fact.unit,
        dataSource: existing?.dataSource?.includes(fact.sourceUrl)
          ? existing.dataSource
          : [existing?.dataSource, citation].filter(Boolean).join(" | "),
        dataSourceUrl: fact.sourceUrl,
        dataSourceDate: sourceDate(fact),
        lastMeasuredDate: sourceDate(fact),
      };
      if (existing) {
        await tx.update(kpis).set({ ...values, updatedAt: new Date() }).where(and(
          eq(kpis.id, existing.id), eq(kpis.configId, configId),
        ));
        counts.flatKpisUpdated++;
      } else {
        await tx.insert(kpis).values({ id: expectedId, configId, baselineValue: NOT_DISCLOSED, ...values });
        counts.flatKpisInserted++;
      }
    }

    const climateFacts = kpiFacts.filter((fact) =>
      ["ocean", "responsible-assets", "impact-housing", "cleanups"].includes(fact.id));
    const existingClimate = await tx.select().from(climateMetrics).where(eq(climateMetrics.configId, configId));
    for (const fact of climateFacts) {
      const expectedId = fact.existingReportKey
        ? `${configId}-report-2025-climate-${fact.existingReportKey === "responsible-assets" ? "responsible-assets" : fact.existingReportKey}`
        : `${configId}-supplemental-climate-${fact.id}`;
      const existing = existingClimate.find((row) => row.id === expectedId)
        ?? existingClimate.find((row) => row.metricName.toLowerCase() === fact.name.toLowerCase());
      const values = {
        metricName: fact.name, category: fact.category, value: fact.numericValue ?? null,
        unit: fact.unit, description: `${fact.displayValue}. ${fact.qualifiers.join(" ")}`,
        targetValue: null, targetYear: null, baseYear: null, progress: null,
        source: sourceCitation(fact),
      };
      if (existing) {
        await tx.update(climateMetrics).set(values).where(and(
          eq(climateMetrics.id, existing.id), eq(climateMetrics.configId, configId),
        ));
        counts.climateMetricsUpdated++;
      } else {
        await tx.insert(climateMetrics).values({ id: expectedId, configId, ...values });
        counts.climateMetricsInserted++;
      }
    }

    return counts;
  });
}