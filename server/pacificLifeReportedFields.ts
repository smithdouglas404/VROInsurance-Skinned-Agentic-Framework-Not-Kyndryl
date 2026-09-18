import { and, eq } from "drizzle-orm";
import {
  companyOverview,
  climateMetrics,
  divisionKpis,
  divisionOkrs,
  divisions,
  whiteLabelConfigs,
} from "@shared/schema";
import { db } from "./db";

const PACIFIC_LIFE_CONFIG_ID = "915234c6-c6d5-475c-99b1-59d117a28e42";
const PACIFIC_LIFE_NAME = "Pacific Life";
const ANNUAL_REPORT_URL =
  "https://www.pacificlife.com/content/dam/paclife/crp/public/financials/2025_Annual_Report.pdf";
const AT_A_GLANCE_URL =
  "https://www.pacificlife.com/content/dam/paclife/crp/public/financials/2025_Pacific_Life_at_a_Glance.pdf";
const WORKFORCE_LEADERS_URL =
  "https://www.pacificlife.com/press-releases/gary-godin-and-sean-mccartney-appointed-to-jointly-lead-pacific-life-workforce-benefits-business.html";

const SOURCE_DISCLOSURE =
  `Not disclosed in Pacific Life 2025 Annual Report (${ANNUAL_REPORT_URL})`;

const DIVISION_HEADS: Record<string, string> = {
  "Consumer Markets": "Dawn Behnke",
  Institutional: "Brian Woolfolk",
  Reinsurance: "David Howell",
  "Workforce Benefits": "Gary Godin and Sean McCartney",
  Investments: "Tod Nasser",
};

const LEADERSHIP_INSIGHTS = [
  {
    leader: "Darryl Button",
    role: "President and Chief Executive Officer",
    quote:
      "For nearly 160 years, Pacific Life has existed for one enduring reason: to provide Confidence for Generations.",
    source: `${ANNUAL_REPORT_URL} pp. 2-3 (statement presented jointly with Board Chair Mariann Byerwalter)`,
  },
  {
    leader: "Vibhu Sharma",
    role: "Executive Vice President and Chief Financial Officer",
    quote:
      "Sourced paraphrase: Pacific Life reported 2025 operating revenues of $18.8B and adjusted operating income of $1.5B.",
    source: `${ANNUAL_REPORT_URL} pp. 2, 16`,
  },
  {
    leader: "Alessandro Papa",
    role: "Executive Vice President and Chief Risk Officer",
    quote:
      "Sourced paraphrase: Pacific Life identified strengthening cybersecurity to protect customer trust and reinforce business resilience as an enterprise priority.",
    source: `${ANNUAL_REPORT_URL} pp. 8, 16`,
  },
  {
    leader: "Dawn Behnke",
    role: "Executive Vice President, Consumer Markets",
    quote:
      "Sourced paraphrase: Consumer Markets ranked first in total life insurance sales and reported $16B in annuity sales in 2025.",
    source: `${ANNUAL_REPORT_URL} pp. 10, 16`,
  },
  {
    leader: "Brian Woolfolk",
    role: "Executive Vice President, Institutional",
    quote:
      "Sourced paraphrase: Institutional reported a record pension risk transfer year, including $3.2B in sales and entry into the jumbo market.",
    source: `${ANNUAL_REPORT_URL} pp. 11, 16`,
  },
  {
    leader: "David Howell",
    role: "Chief Executive Officer, Pacific Life Re",
    quote:
      "Sourced paraphrase: Reinsurance completed Pacific Life's largest-ever $1.4B reinsurance transaction and expanded in Japan, the Netherlands, and India.",
    source: `${ANNUAL_REPORT_URL} pp. 3, 12, 16`,
  },
  {
    leader: "Tod Nasser",
    role: "Executive Vice President and Chief Investment Officer",
    quote:
      "Sourced paraphrase: Investments deployed a record $40B of new investments and reported $186B of total invested assets.",
    source: `${ANNUAL_REPORT_URL} pp. 14, 16`,
  },
  {
    leader: "Gary Godin and Sean McCartney",
    role: "Senior Vice Presidents, joint leaders of Workforce Benefits",
    quote:
      "Sourced paraphrase: Workforce Benefits delivered tenfold year-over-year sales growth and operated a unified, fully digital nine-product suite.",
    source: `${ANNUAL_REPORT_URL} p. 13; leadership transition: ${WORKFORCE_LEADERS_URL}`,
  },
];

const REPORTED_FINANCIAL_KPIS = [
  {
    name: "Operating Revenues",
    value2024: "$18.8B",
    value2023: "$15.7B",
    sourceQuote:
      "Operating Revenues: 2025 $18.8B; 2024 $15.7B; reported change 19%.",
  },
  {
    name: "Adjusted Operating Income",
    value2024: "$1.5B",
    value2023: "$1.3B",
    sourceQuote:
      "Adjusted Operating Income: 2025 $1.5B; 2024 $1.3B; reported change 10%. This is an adjusted measure, not unqualified GAAP operating profit.",
  },
  {
    name: "Company Assets",
    value2024: "$275.1B",
    value2023: "$237.4B",
    sourceQuote:
      "Company Assets: 2025 $275.1B; 2024 $237.4B. Company assets are not AUM.",
  },
  {
    name: "Total Assets Under Management and Assets Under Wrap",
    value2024: "$82B",
    value2023: "Not disclosed",
    sourceQuote:
      "Institutional reported $82B combined assets under management and assets under wrap; the two components were not separately disclosed.",
  },
  {
    name: "Total Invested Assets",
    value2024: "$186B",
    value2023: "Not disclosed",
    sourceQuote:
      "Investments reported $186B of general-account total invested assets; this is distinct from company assets and Institutional AUM/assets under wrap.",
  },
];

function parseObject(value: string | null | undefined): Record<string, any> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function patchDivisionHeads(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  return value.map((division) => {
    if (!division || typeof division !== "object") return division;
    const head = DIVISION_HEADS[String((division as any).name || "")];
    if (!head) return division;
    const patched = { ...(division as any), head };
    if (Array.isArray(patched.okrs)) {
      patched.okrs = patched.okrs.map((okr: any) => ({
        ...okr,
        owner: okr?.owner?.trim() ? okr.owner : head,
      }));
    }
    return patched;
  });
}

function appendDisclosure(source: string | null): string {
  if (source?.includes(SOURCE_DISCLOSURE)) return source;
  return source ? `${source} | ${SOURCE_DISCLOSURE}` : SOURCE_DISCLOSURE;
}

/**
 * Deterministically restores verified 2025 Pacific Life reported fields after
 * generic onboarding enrichment. It performs no AI calls and refuses every
 * tenant except the exact Pacific Life config id + company-name pair.
 *
 * Return values are update counts. Keys prefixed with `unavailable:` are the
 * exact numeric fields that must remain null and receive honest UI disclosure.
 */
export async function ensurePacificLifeReportedFields(
  configId: string,
): Promise<Record<string, number>> {
  const result: Record<string, number> = {
    config: 0,
    companyOverview: 0,
    divisions: 0,
    divisionOkrs: 0,
    divisionKpis: 0,
    climateMetrics: 0,
  };

  if (configId !== PACIFIC_LIFE_CONFIG_ID) return result;

  return db.transaction(async (tx) => {
    const [config] = await tx
      .select()
      .from(whiteLabelConfigs)
      .where(
        and(
          eq(whiteLabelConfigs.id, PACIFIC_LIFE_CONFIG_ID),
          eq(whiteLabelConfigs.companyName, PACIFIC_LIFE_NAME),
        ),
      )
      .for("update")
      .limit(1);

    if (!config) return result;

    const research = parseObject(config.aiResearchData);
    const grounded = parseObject(config.groundedFacts);
    const storedDivisions = config.divisionsData
      ? (() => {
          try {
            return JSON.parse(config.divisionsData);
          } catch {
            return undefined;
          }
        })()
      : undefined;

    const numericUnavailableFields: string[] = [];
    const researchDivisions = patchDivisionHeads(research.divisions);
    const researchPatched: Record<string, any> = {
      ...research,
      companyName: PACIFIC_LIFE_NAME,
      employees: 4750,
      ceo: "Darryl Button",
      cfo: "Vibhu Sharma",
      cro: "Alessandro Papa",
      revenue: "$18.8B",
      fiscalYear: "FY2025",
      headquarters: "700 Newport Center Drive, Newport Beach, CA 92660, United States",
      logoUrl: "/logos/pacific-life-official.svg",
      divisions: researchDivisions,
      leadershipInsights:
        Array.isArray(research.leadershipInsights) && research.leadershipInsights.length
          ? research.leadershipInsights
          : LEADERSHIP_INSIGHTS,
      reportedFinancials: {
        operatingRevenues: {
          year2025UsdMillions: 18800,
          year2024UsdMillions: 15700,
          source: `${ANNUAL_REPORT_URL} p. 2`,
        },
        adjustedOperatingIncome: {
          year2025UsdMillions: 1500,
          year2024UsdMillions: 1300,
          labelCaution: "Adjusted Operating Income; do not relabel as GAAP operating profit",
          source: `${ANNUAL_REPORT_URL} p. 2`,
        },
        companyAssets: {
          year2025UsdBillions: 275.1,
          year2024UsdBillions: 237.4,
          labelCaution: "Company assets; not assets under management",
          source: `${ANNUAL_REPORT_URL} p. 2`,
        },
        institutionalAumAndAssetsUnderWrap: {
          year2025UsdBillions: 82,
          labelCaution: "Combined AUM and assets under wrap; components not separately disclosed",
          source: `${ANNUAL_REPORT_URL} p. 11`,
        },
        generalAccountInvestedAssets: {
          year2025UsdBillions: 186,
          labelCaution: "General-account invested assets; not company assets or AUM",
          source: `${ANNUAL_REPORT_URL} p. 14`,
        },
      },
      reportedFieldSources: {
        annualReport2025: ANNUAL_REPORT_URL,
        employeeCount2025: AT_A_GLANCE_URL,
        workforceBenefitsLeadership2025: WORKFORCE_LEADERS_URL,
      },
    };

    const existingFinancialKpis = Array.isArray(grounded.financialKpis)
      ? grounded.financialKpis
      : [];
    const financialKpis = [...existingFinancialKpis];
    for (const reported of REPORTED_FINANCIAL_KPIS) {
      const index = financialKpis.findIndex((kpi: any) => kpi?.name === reported.name);
      const replacement = {
        ...(index >= 0 ? financialKpis[index] : {}),
        ...reported,
        unit: "USD",
        source: `${ANNUAL_REPORT_URL} pp. 2, 11, 14`,
      };
      if (index >= 0) financialKpis[index] = replacement;
      else financialKpis.push(replacement);
    }

    const groundedPatched: Record<string, any> = {
      ...grounded,
      companyFacts: {
        ...(grounded.companyFacts || {}),
        companyName: PACIFIC_LIFE_NAME,
        employees: 4750,
        publicTicker: null,
        ownershipDisclosure:
          "Pacific Mutual Holding Company is a mutual holding company; no public stock ticker is applicable.",
        revenue: "$18.8B",
        operatingRevenue2024: "$15.7B",
        adjustedOperatingIncome2025: "$1.5B",
        adjustedOperatingIncome2024: "$1.3B",
        companyAssets2025: "$275.1B",
        companyAssets2024: "$237.4B",
        institutionalAumAndAssetsUnderWrap2025: "$82B",
        generalAccountInvestedAssets2025: "$186B",
        financialLabelDisclosure:
          "Adjusted operating income, company assets, combined AUM/assets under wrap, and general-account invested assets are distinct measures.",
        employeeSource: AT_A_GLANCE_URL,
        financialSource: `${ANNUAL_REPORT_URL} pp. 2, 11, 14`,
      },
      financialKpis,
      divisionHeads: DIVISION_HEADS,
      leadershipInsights:
        Array.isArray(grounded.leadershipInsights) && grounded.leadershipInsights.length
          ? grounded.leadershipInsights
          : LEADERSHIP_INSIGHTS,
      reportedFieldSources: researchPatched.reportedFieldSources,
    };

    const configUpdates: Record<string, any> = {
      employees: 4750,
      ceo: "Darryl Button",
      cfo: "Vibhu Sharma",
      cro: "Alessandro Papa",
      revenue: "$18.8B",
      ticker: null,
      logoUrl: "/logos/pacific-life-official.svg",
      headquarters: "700 Newport Center Drive, Newport Beach, CA 92660, United States",
      fiscalYear: "FY2025",
      aiResearchData: JSON.stringify(researchPatched),
      groundedFacts: JSON.stringify(groundedPatched),
      updatedAt: new Date(),
    };
    if (storedDivisions !== undefined) {
      configUpdates.divisionsData = JSON.stringify(patchDivisionHeads(storedDivisions));
    }
    await tx
      .update(whiteLabelConfigs)
      .set(configUpdates)
      .where(
        and(
          eq(whiteLabelConfigs.id, PACIFIC_LIFE_CONFIG_ID),
          eq(whiteLabelConfigs.companyName, PACIFIC_LIFE_NAME),
        ),
      );
    result.config = 1;

    const overviewSource =
      `Pacific Life 2025 Annual Report pp. 2, 11 (${ANNUAL_REPORT_URL}); ` +
      `2025 At a Glance employee count (${AT_A_GLANCE_URL}). ` +
      "Adjusted operating income is not unqualified GAAP operating profit. " +
      "$82B is combined AUM and assets under wrap, not $275.1B company assets.";
    const overviewUpdated = await tx
      .update(companyOverview)
      .set({
        companyName: PACIFIC_LIFE_NAME,
        employees: 4750,
        adjustedOperatingProfitValue: 1500,
        adjustedOperatingProfitUnit: "$m adjusted operating income",
        adjustedOperatingProfitYear: 2025,
        assetsUnderManagementValue: 82,
        assetsUnderManagementUnit: "$bn AUM + assets under wrap",
        proprietaryAssetsValue: null,
        proprietaryAssetsUnit: "Not applicable",
        ceo: "Darryl Button",
        cfo: "Vibhu Sharma",
        cro: "Alessandro Papa",
        source: overviewSource,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(companyOverview.configId, PACIFIC_LIFE_CONFIG_ID),
          eq(companyOverview.companyName, PACIFIC_LIFE_NAME),
        ),
      )
      .returning({ id: companyOverview.id });
    result.companyOverview = overviewUpdated.length;
    numericUnavailableFields.push(
      `companyOverview.${PACIFIC_LIFE_CONFIG_ID}.proprietaryAssetsValue`,
    );

    const divisionRows = await tx
      .select()
      .from(divisions)
      .where(eq(divisions.configId, PACIFIC_LIFE_CONFIG_ID));
    for (const division of divisionRows) {
      const head = DIVISION_HEADS[division.name];
      if (!head) continue;
      await tx
        .update(divisions)
        .set({
          ceo: head,
          profit2023: null,
          profit2024: null,
          changePercent: null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(divisions.id, division.id),
            eq(divisions.configId, PACIFIC_LIFE_CONFIG_ID),
          ),
        );
      result.divisions += 1;
      for (const field of ["profit2023", "profit2024", "changePercent"]) {
        numericUnavailableFields.push(`divisions.${division.id}.${field}`);
      }

      const blankOwnerOkrs = await tx
        .select({ id: divisionOkrs.id, owner: divisionOkrs.owner })
        .from(divisionOkrs)
        .where(
          and(
            eq(divisionOkrs.divisionId, division.id),
            eq(divisionOkrs.configId, PACIFIC_LIFE_CONFIG_ID),
          ),
        );
      for (const okr of blankOwnerOkrs) {
        if (okr.owner?.trim()) continue;
        await tx
          .update(divisionOkrs)
          .set({ owner: head })
          .where(
            and(
              eq(divisionOkrs.id, okr.id),
              eq(divisionOkrs.configId, PACIFIC_LIFE_CONFIG_ID),
            ),
          );
        result.divisionOkrs += 1;
      }
    }

    const kpis = await tx
      .select()
      .from(divisionKpis)
      .where(eq(divisionKpis.configId, PACIFIC_LIFE_CONFIG_ID));
    for (const kpi of kpis) {
      const updates: Record<string, any> = {};
      if (!kpi.value2023?.trim()) {
        updates.value2023 = "Not disclosed";
        numericUnavailableFields.push(`divisionKpis.${kpi.id}.value2023`);
      } else if (kpi.value2023.trim() === "Not disclosed") {
        numericUnavailableFields.push(`divisionKpis.${kpi.id}.value2023`);
      }
      if (!kpi.target2025?.trim()) {
        updates.target2025 = "Not disclosed";
        numericUnavailableFields.push(`divisionKpis.${kpi.id}.target2025`);
      } else if (kpi.target2025.trim() === "Not disclosed") {
        numericUnavailableFields.push(`divisionKpis.${kpi.id}.target2025`);
      }
      if (Object.keys(updates).length === 0) continue;
      updates.source = appendDisclosure(kpi.source);
      await tx
        .update(divisionKpis)
        .set(updates)
        .where(
          and(
            eq(divisionKpis.id, kpi.id),
            eq(divisionKpis.configId, PACIFIC_LIFE_CONFIG_ID),
          ),
        );
      result.divisionKpis += 1;
    }

    const climateRows = await tx
      .select()
      .from(climateMetrics)
      .where(eq(climateMetrics.configId, PACIFIC_LIFE_CONFIG_ID));
    for (const metric of climateRows) {
      const source = appendDisclosure(metric.source);
      const description = metric.description?.includes("Target fields:")
        ? metric.description
        : `${metric.description || ""}${metric.description ? " " : ""}Target fields: Not disclosed; no emissions or operational climate target should be inferred from a 2025 contribution amount.`;
      await tx
        .update(climateMetrics)
        .set({
          targetValue: null,
          targetYear: null,
          baseYear: null,
          progress: null,
          description,
          source,
        })
        .where(
          and(
            eq(climateMetrics.id, metric.id),
            eq(climateMetrics.configId, PACIFIC_LIFE_CONFIG_ID),
          ),
        );
      result.climateMetrics += 1;
      for (const field of ["targetValue", "targetYear", "baseYear", "progress"]) {
        numericUnavailableFields.push(`climateMetrics.${metric.id}.${field}`);
      }
    }

    numericUnavailableFields.sort();
    researchPatched.numericUnavailableFields = numericUnavailableFields;
    groundedPatched.numericUnavailableFields = numericUnavailableFields;
    const numericUnavailableFieldDisclosures = Object.fromEntries(
      numericUnavailableFields.map((field) => [
        field,
        field.endsWith(".proprietaryAssetsValue")
          ? "Not applicable: Pacific Life does not report an energy-style proprietary-assets GW measure."
          : `Not disclosed as a numeric value in the Pacific Life 2025 Annual Report (${ANNUAL_REPORT_URL}).`,
      ]),
    );
    researchPatched.numericUnavailableFieldDisclosures =
      numericUnavailableFieldDisclosures;
    groundedPatched.numericUnavailableFieldDisclosures =
      numericUnavailableFieldDisclosures;
    await tx
      .update(whiteLabelConfigs)
      .set({
        aiResearchData: JSON.stringify(researchPatched),
        groundedFacts: JSON.stringify(groundedPatched),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(whiteLabelConfigs.id, PACIFIC_LIFE_CONFIG_ID),
          eq(whiteLabelConfigs.companyName, PACIFIC_LIFE_NAME),
        ),
      );

    result.numericUnavailableFields = numericUnavailableFields.length;
    for (const field of numericUnavailableFields) {
      result[`unavailable:${field}`] = 1;
    }
    return result;
  });
}