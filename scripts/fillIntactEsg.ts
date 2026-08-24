/**
 * Fill out the ESG/Sustainability areas for the Intact tenant from the
 * uploaded 2025 Social Impact & ESG Report. Every figure below is taken from
 * that document (GHG tables p.80, strategic highlights, workforce
 * representation tables, climate-solutions pages) — no invented numbers.
 *
 * The Sustainability page (/api/climate-data) looks metrics up by exact
 * `category:metricName` keys (headline/operational/targets/workforce) and
 * shows generic fallbacks when a key is missing. The grounded extraction
 * stored real facts under free-form names, so the page ignored them. This
 * script rewrites grounded_facts.climateMetrics with the keyed set (durable —
 * applyGroundedFactsToDashboard delete/reinserts source='grounded' rows on
 * every apply) and refreshes the climate_metrics table to match immediately.
 *
 * Usage: tsx scripts/fillIntactEsg.ts <configId>
 */
import { db } from "../server/db";
import { whiteLabelConfigs, climateMetrics } from "../shared/schema";
import { eq, and, sql } from "drizzle-orm";

const configId = process.argv[2];
if (!configId) throw new Error("Usage: tsx scripts/fillIntactEsg.ts <configId>");

type M = {
  category: string; name: string; value?: number | null; unit?: string | null;
  description?: string | null; targetValue?: number | null; targetYear?: number | null; baseYear?: number | null;
};

const SRC_GHG = "Social Impact & ESG Report 2025 — GHG emissions tables (p.80)";
const SRC_HIGHLIGHTS = "Social Impact & ESG Report 2025 — strategic highlights";

const metrics: M[] = [
  // ------- headline (page hero cards) -------
  { category: "headline", name: "operationalFootprintReduction", value: 28, unit: "%", baseYear: 2019, targetValue: 50, targetYear: 2030,
    description: "Reduction in operations emissions since 2019 (Scope 1, Scope 2 market-based, and Scope 3 business travel, waste, water and paper)" },
  { category: "headline", name: "sdgInvestments", value: 1200, unit: "$m",
    description: "Investment portfolio aligned with the Climate Bonds Initiative Taxonomy ($1.2 billion)" },

  // ------- operational (own footprint) -------
  { category: "operational", name: "totalFootprint2024", value: 26569, unit: "tCO2e",
    description: "Total GHG operations emissions 2025, market-based (Scope 1: 7,649; Scope 2: 7,998; Scope 3 travel/waste/water/paper: 10,922)" },
  { category: "operational", name: "scope1And2Reduction", value: 28, unit: "%", baseYear: 2019,
    description: "Operations emissions reduction vs 2019 baseline (39,409 → 26,569 tCO2e market-based)" },
  { category: "operational", name: "renewableEnergy", value: 90, unit: "%",
    description: "Office-based electricity in the UK & Ireland purchased as renewable through REGOs (expanding to North American offices)" },
  { category: "operational", name: "buildingEfficiency", value: 34, unit: "%",
    description: "Office floorspace reduction since 2019 through consolidation and improved utilization" },
  { category: "operational", name: "fleetElectrification", value: 41, unit: "%",
    description: "Corporate fleet emissions reduction since 2019 (4,384 → 2,570 tCO2e)" },

  // ------- targets -------
  { category: "targets", name: "carbonIntensityReduction", value: 28, targetValue: 50, targetYear: 2030, baseYear: 2019, unit: "%",
    description: "Interim target: halve operations emissions by 2030 (vs 2019); long-term: Net Zero by 2050" },

  // ------- workforce -------
  { category: "workforce", name: "totalEmployees", value: 32000, unit: "employees",
    description: "32,000 employees globally (On Side Restoration reported separately)" },
  { category: "workforce", name: "womenPercentage", value: 53, unit: "%",
    description: "Women in management+ roles globally (57% non-management, 39% of VP+, 41% of Executive Officers, 42% of Board)" },

  // ------- detail: Own Operations — Emissions -------
  { category: "Own Operations — Emissions", name: "Scope 1 emissions", value: 7649, unit: "tCO2e", baseYear: 2019, description: "2025; base year 2019: 10,933 tCO2e" },
  { category: "Own Operations — Emissions", name: "Scope 2 emissions (market-based)", value: 7998, unit: "tCO2e", baseYear: 2019, description: "2025; base year 2019: 14,265 tCO2e" },
  { category: "Own Operations — Emissions", name: "Scope 3 emissions (travel, waste, water, paper)", value: 10922, unit: "tCO2e", baseYear: 2019, description: "2025; base year 2019: 14,211 tCO2e" },
  { category: "Own Operations — Emissions", name: "GHG intensity (market-based)", value: 0.89, unit: "tCO2e/employee", description: "2025 gross tonnes CO2e per employee (1.02 in 2024)" },

  // ------- detail: Own Operations — Net Zero -------
  { category: "Own Operations — Net Zero", name: "Halve operations emissions", value: 28, targetValue: 50, targetYear: 2030, baseYear: 2019, unit: "%", description: "Interim target vs 2019 baseline; 28% achieved as at end of 2024" },
  { category: "Own Operations — Net Zero", name: "Net Zero operations", targetYear: 2050, unit: "target", description: "Achieve Net Zero GHG emissions by 2050" },

  // ------- detail: Underwriting — climate solutions -------
  { category: "Underwriting — Climate Solutions", name: "Renewable power generation insured (US)", value: 2.5, unit: "M homes equivalent",
    description: "Amount of renewable power generation insured in the US — enough to power over 2.5M homes (biofuel, biogas, biomass, geothermal, hydro, hydrogen, wind and more)" },

  // ------- detail: Investments — transition -------
  { category: "Investments — Transition", name: "Climate Bonds Taxonomy-aligned portfolio", value: 1200, unit: "$m", description: "Investment portfolio aligned with the Climate Bonds Initiative Taxonomy" },
  { category: "Investments — Transition", name: "Climate resilience engagements with investees", value: 512, unit: "engagements", description: "Total climate resilience engagements with investees in 2025" },
  { category: "Investments — Transition", name: "Investees with a net-zero ambition", value: 80, unit: "%", description: "Share of engaged high-emitting investees with a net-zero ambition by or before 2050" },

  // ------- detail: Climate Risk (re-keyed from extraction so the page's filter picks them up) -------
  { category: "Climate Risk", name: "B.C. earthquake PML (1-in-500-year)", value: -2.5, unit: "% of BVPS",
    description: "Modelled 1-in-500-year probable maximum loss for a Western Canada earthquake, net of reinsurance and taxes, as at January 1, 2026" },
  { category: "Climate Risk", name: "Weather-related catastrophe PML (1-in-100-year aggregate)", value: -4.5, unit: "% of BVPS",
    description: "Modelled aggregate 1-in-100-year PML for weather-related catastrophes, net of reinsurance and taxes, above expected annual CAT losses" },

  // ------- social impact (community & people) -------
  { category: "Social Impact", name: "Employee engagement score", value: 79, unit: "%", description: "Overall 2025 engagement, +4 pts vs 2024 (Canada 82%, US 83%, UK&I 68%); Best Employer 10th year in Canada, 7th in US, 1st in UK & Ireland" },
  { category: "Social Impact", name: "Community investment (2025)", value: 19, unit: "$m", description: "Invested globally across climate adaptation and resilience, economic resilience and community wellbeing" },
  { category: "Social Impact", name: "Climate adaptation commitments since 2010", value: 41, unit: "$m", description: "Committed globally to more than 150 climate adaptation projects" },
  { category: "Social Impact", name: "Employee volunteer hours", value: 23700, unit: "hours", description: "49% Community Impact program participation, 170 team activities, $2.8M in matched employee donations" },
  { category: "Social Impact", name: "Municipal climate resiliency grants", value: 3.1, unit: "$m", description: "Committed 2025–2027 helping 38 communities address extreme weather such as flooding and wildfire" },
];

async function main() {
  const rows = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (!rows.length) throw new Error("Config not found");
  const facts = JSON.parse(rows[0].groundedFacts || "{}");

  // Durable: replace the facts array so every future apply replays this set.
  facts.climateMetrics = metrics.map((m) => ({
    category: m.category,
    name: m.name,
    value: m.value ?? null,
    unit: m.unit ?? null,
    description: m.description ?? null,
    targetValue: m.targetValue ?? null,
    targetYear: m.targetYear ?? null,
    baseYear: m.baseYear ?? null,
  }));

  await db.update(whiteLabelConfigs).set({
    groundedFacts: JSON.stringify(facts),
    updatedAt: new Date(),
  }).where(eq(whiteLabelConfigs.id, configId));

  // Immediate: refresh the table exactly as applyGroundedFactsToDashboard does.
  await db.delete(climateMetrics).where(and(eq(climateMetrics.configId, configId), sql`${climateMetrics.source} = 'grounded'`));
  for (const m of metrics) {
    await db.insert(climateMetrics).values({
      configId,
      category: m.category,
      metricName: m.name,
      value: m.value ?? null,
      unit: m.unit ?? null,
      description: m.description ?? null,
      targetValue: m.targetValue ?? null,
      targetYear: m.targetYear ?? null,
      baseYear: m.baseYear ?? null,
      progress: null,
      source: "grounded",
    });
  }
  console.log(`ESG_FILLED metrics=${metrics.length} (sources: ${SRC_GHG}; ${SRC_HIGHLIGHTS})`);
  process.exit(0);
}

main().catch((e) => { console.error("FAILED:", e); process.exit(1); });
