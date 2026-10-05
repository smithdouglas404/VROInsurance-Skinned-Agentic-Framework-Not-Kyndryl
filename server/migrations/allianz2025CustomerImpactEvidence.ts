import { and, eq } from "drizzle-orm";
import { db, pool } from "../db";
import { kpis, whiteLabelConfigs } from "../../shared/schema";

const CONFIG_ID = "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de";
const ANNUAL_REPORT_URL =
  "https://www.allianz.com/content/dam/onemarketing/azcom/Allianz_com/investor-relations/en/results-reports/annual-report/ar-2025/en-allianz-group-annual-report-2025.pdf";

const customerImpactKpis = [
  {
    id: `${CONFIG_ID}-FY2025-customer-dnps-loyalty-leader`,
    configId: CONFIG_ID,
    name: "Digital Net Promoter Score — Loyalty Leader share",
    description: "Group-level share of business segments classified as Loyalty Leaders on dNPS; distinct from the share outperforming local markets.",
    category: "Customer Loyalty",
    currentValue: "70",
    targetValue: "50",
    baselineValue: null,
    unit: "%",
    trend: "improving",
    weight: "1",
    dataSource: "Allianz Group Annual Report 2025, Customer Loyalty row in the Sustainability-related targets linked to Board of Management remuneration table; 2025 achievement 70% vs 50% target.",
    dataSourceUrl: ANNUAL_REPORT_URL,
    dataSourceDate: "2025-12-31",
    measurementFrequency: "annual",
    lastMeasuredDate: "2025-12-31",
    improvementDirection: "higher",
    reportingPeriod: "FY2025",
  },
  {
    id: `${CONFIG_ID}-FY2025-customer-nps-market-outperformance`,
    configId: CONFIG_ID,
    name: "Business segments outperforming local markets on NPS",
    description: "Share of Allianz business segments outperforming their local markets on Net Promoter Score.",
    category: "Customer Loyalty",
    currentValue: "79",
    targetValue: null,
    baselineValue: null,
    unit: "%",
    trend: "improving",
    weight: "1",
    dataSource: "Allianz Group Annual Report 2025, Executive Summary of 2025 Results; a record 79% of business segments outperformed their local markets on NPS in 2025. No target stated.",
    dataSourceUrl: ANNUAL_REPORT_URL,
    dataSourceDate: "2025-12-31",
    measurementFrequency: "annual",
    lastMeasuredDate: "2025-12-31",
    improvementDirection: "higher",
    reportingPeriod: "FY2025",
  },
] as const;

function assertSameRecord(
  existing: typeof kpis.$inferSelect | undefined,
  expected: typeof customerImpactKpis[number],
) {
  if (!existing) throw new Error(`Customer KPI ${expected.id} was not saved.`);
  for (const field of [
    "name", "description", "category", "currentValue", "targetValue", "unit",
    "dataSource", "dataSourceUrl", "reportingPeriod",
  ] as const) {
    if (existing[field] !== expected[field]) {
      throw new Error(`Customer KPI ${expected.id} has conflicting ${field}; refusing to overwrite it.`);
    }
  }
}

export async function applyAllianz2025CustomerImpactEvidence() {
  return db.transaction(async tx => {
    const [config] = await tx.select({
      id: whiteLabelConfigs.id,
      companyName: whiteLabelConfigs.companyName,
    }).from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, CONFIG_ID)).limit(1);
    if (!config || !config.companyName.toLowerCase().includes("allianz")) {
      throw new Error("The configured Allianz tenant was not found; no data was changed.");
    }

    let inserted = 0;
    for (const metric of customerImpactKpis) {
      const [existing] = await tx.select().from(kpis)
        .where(and(eq(kpis.id, metric.id), eq(kpis.configId, CONFIG_ID))).limit(1);
      if (existing) {
        assertSameRecord(existing, metric);
        continue;
      }
      await tx.insert(kpis).values(metric);
      inserted++;
    }
    return { configId: CONFIG_ID, sourceBackedCustomerKpis: customerImpactKpis.length, inserted };
  });
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("/allianz2025CustomerImpactEvidence.ts")) {
  applyAllianz2025CustomerImpactEvidence()
    .then(result => console.log("Allianz FY2025 customer-impact evidence:", result))
    .catch(error => {
      console.error("Allianz FY2025 customer-impact evidence update failed:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await pool.end();
    });
}