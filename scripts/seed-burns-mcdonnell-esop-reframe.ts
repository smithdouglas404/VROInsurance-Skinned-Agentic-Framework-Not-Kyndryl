/**
 * Burns & McDonnell — ESOP / engineering-firm reframe.
 * Replaces the public-company-flavored KPIs and executive insights with metrics
 * native to a 100% employee-owned ESOP engineering firm:
 *  - Backlog, Book-to-Bill, Net Service Revenue, Self-Perform Billings
 *  - Project Gross Margin, Utilization Rate, DSO
 *  - ESOP per-share value (already added)
 *  - Insights reframed around backlog, ESOP appreciation, self-perform craft
 */
import { db } from "../server/db";
import { kpis, executiveInsights, companyOverview } from "../shared/schema";
import { eq, and, sql } from "drizzle-orm";

const C = "07b2d006-615e-48d8-a1e0-1a00951b2159";

// ── KPIs to UPDATE in place (more accurate framing) ──
const KPI_UPDATES = [
  {
    id: "bm-kpi-1",
    name: "Net Service Revenue + Self-Perform Billings",
    description: "Total billings — engineering services revenue plus self-perform construction billings (the ESOP-firm equivalent of public-company total revenue)",
    unit: "$M",
  },
  {
    id: "bm-kpi-9",
    name: "Software & Recurring Revenue (1898 & Co. Platforms)",
    description: "Annual Recurring Revenue from internal technology platforms (Substation Digital Twin, GIS ROW, AI Project Delivery) — emerging recurring revenue stream complementing services",
  },
  {
    id: "bm-kpi-13",
    name: "MSA Pull-Through Multiplier (Owner Accounts)",
    description: "Average follow-on billings multiplier from Master Services Agreement engagements vs one-off projects",
  },
];

// ── New ESOP-engineering KPIs (+8) ──
const NEW_KPIS = [
  { id: "bm-kpi-18", name: "Total Backlog", description: "Signed backlog of contracted future engineering and self-perform work — the leading indicator of revenue 12-36 months out", category: "financial", current: "11200", target: "13500", baseline: "9400", unit: "$M", trend: "up", weight: "5", source: "Project controls + commercial", freq: "monthly" },
  { id: "bm-kpi-19", name: "Book-to-Bill Ratio", description: "New bookings divided by billings in the trailing 12 months (>1.0 = backlog growing)", category: "financial", current: "1.18", target: "1.25", baseline: "1.05", unit: "ratio", trend: "up", weight: "5", source: "Commercial dashboard", freq: "monthly" },
  { id: "bm-kpi-20", name: "Project Gross Margin", description: "Gross margin across active engineering and self-perform projects", category: "financial", current: "22.4", target: "26.0", baseline: "19.8", unit: "%", trend: "up", weight: "5", source: "Project controls", freq: "monthly" },
  { id: "bm-kpi-21", name: "Engineering Utilization Rate", description: "Billable hours as a share of total available engineering staff hours", category: "people", current: "78", target: "84", baseline: "72", unit: "%", trend: "up", weight: "4", source: "Time entry system", freq: "monthly" },
  { id: "bm-kpi-22", name: "Days Sales Outstanding (DSO)", description: "Average days from invoicing to cash receipt — a working capital leading indicator", category: "financial", current: "62", target: "52", baseline: "70", unit: "days", trend: "down", weight: "3", source: "AR ledger", freq: "monthly" },
  { id: "bm-kpi-23", name: "Self-Perform Craft Hours Worked", description: "Annual self-perform craft labor hours — a measure of construction execution capacity utilization", category: "delivery", current: "8.4", target: "11.2", baseline: "6.8", unit: "M hrs", trend: "up", weight: "4", source: "Craft time entry", freq: "monthly" },
  { id: "bm-kpi-24", name: "Mega-Project Backlog Concentration", description: "% of total backlog from projects >$ 500M total installed cost — a portfolio concentration measure (lower is better — diversifies risk)", category: "financial", current: "62", target: "60", baseline: "48", unit: "%", trend: "down", weight: "3", source: "Backlog analytics", freq: "quarterly" },
  { id: "bm-kpi-25", name: "ESOP Account Value (Average per Employee-Owner)", description: "Average ESOP retirement account value per active employee-owner — direct measure of ESOP wealth-building outcome", category: "people", current: "168", target: "240", baseline: "118", unit: "$K", trend: "up", weight: "4", source: "Annual ESOP statement", freq: "annual" },
];

// ── KPI to delete (the generic public-company \"Total Revenue\" framing was misleading; we replace it via UPDATE bm-kpi-1 above) ──
// Nothing to delete — bm-kpi-1 is being repurposed in place.

// ── Executive insights — reframed around ESOP / billings / backlog ──
const NEW_INSIGHTS = [
  {
    headline: "$ 11.2B backlog and 1.18x book-to-bill set up record 2027 — execution discipline is the entire story",
    health: "yellow",
    summary: "Burns & McDonnell enters 2026 with a $ 11.2B contracted backlog (12-36 month visibility) and a trailing book-to-bill of 1.18 — both up materially year-over-year. With $ 14B+ of mega-projects in execution simultaneously, the constraint is no longer demand or sales — it is execution capacity (self-perform craft, BHS commissioning crews, federal permitting throughput). Successful 2027-2028 delivery determines whether ESOP per-share value continues its multi-year run.",
    risks: '["Self-perform craft demand peaks Q3 2027","Mega-project backlog concentration at 62% (above 60% target)","Battery cell sourcing on federal programs","USACE Section 408 timelines (Houston Ship Channel)","Class VI sequestration partner risk (Gulf Coast hydrogen)"]',
    opportunities: '["Hyperscale 6-campus MSA execution ($ 412M of incremental backlog)","HVDC follow-on pipeline ($ 14B identified)","Substation Digital Twin SaaS ARR ramp","Aviation reference asset compounding (KCI → ATL → Phoenix)"]',
    recommendations: '["Pre-stage second BHS commissioning crew now","Stand up domestic battery cell qualified vendor list","Add USACE 408 specialist role to federal permitting practice","Dedicate executive sponsor to Hyperscale Phase 1","Diversify backlog mix — accelerate small-medium project win rate to dilute mega concentration"]',
    kpis: '[{"name":"Backlog","value":"$ 11.2B","trend":"up"},{"name":"Book-to-Bill","value":"1.18","trend":"up"},{"name":"Project Gross Margin","value":"22.4%","trend":"up"},{"name":"Utilization","value":"78%","trend":"up"},{"name":"TRIR","value":"0.62","trend":"down"}]'
  },
  {
    headline: "ESOP per-share appreciation tracking +25% over 3 years — execution + utilization are the two drivers",
    health: "green",
    summary: "Internal ESOP per-share value reached $ 1,850 (+25% over 3 years) and the average employee-owner account value crossed $ 168K. The math is simple: ESOP value follows backlog conversion to billings × project gross margin × utilization. All three trended favorably in 2025; protecting that combination through the 2027 mega-project surge is the central financial objective.",
    risks: '["Utilization dilution if backlog conversion slips","Project gross margin pressure from craft labor inflation","Working capital strain (DSO at 62 days vs 52-day target)"]',
    opportunities: '["1898 & Co. consulting margin expansion","Software ARR contribution to gross margin mix","Master Services Agreement pull-through (3.4x multiplier)","Productivity uplift from AI Project Delivery Platform"]',
    recommendations: '["Quarterly ESOP-value-driver review with executive committee","Working capital task force to bring DSO to <55 days","Tie senior leader incentives to project gross margin and utilization"]',
    kpis: '[{"name":"ESOP Per-Share Value","value":"$ 1,850","trend":"up"},{"name":"ESOP Account (Avg)","value":"$ 168K","trend":"up"},{"name":"Project Gross Margin","value":"22.4%","trend":"up"},{"name":"Utilization","value":"78%","trend":"up"},{"name":"DSO","value":"62 days","trend":"down"}]'
  },
  {
    headline: "Two RED business cases (Cherry Point, Pipeline AI) preserve $ 192M of capital and reinforce ESOP fiduciary discipline",
    health: "yellow",
    summary: "As a 100% employee-owned firm, every dollar of capital deployed reduces ESOP per-share value if returns under-perform. Investment Committee correctly rejected Cherry Point Microgrid (DPA Title III battery sourcing risk) and AI Pipeline Integrity Predictive Maintenance (PHMSA framework gap, insurer E&O unavailability). The combined $ 192M re-direction protects employee-owner capital and frees ML talent for higher-confidence platforms.",
    risks: '["Reputational risk if Cherry Point pursuit reopens prematurely","Williams Cos. relationship management on AI integrity advisory pivot"]',
    opportunities: '["Re-pursue Cherry Point in FY28 once domestic cell capacity online","Reposition Pipeline AI as billable feature in existing integrity advisory ($ 1.4M near-term)","Re-deploy 8 ML engineers to Substation Digital Twin (4-month MVP pull-forward)"]',
    recommendations: '["Set 2027 PHMSA standards meeting as re-pursuit gate for Pipeline AI","Hold quarterly check-ins with NAVFAC Cherry Point energy manager to maintain relationship","Publish ESOP-fiduciary lens in all future business case templates"]',
    kpis: '[{"name":"Capital Preserved","value":"$ 192M","trend":"up"},{"name":"ML Engineers Re-deployed","value":"8","trend":"up"},{"name":"BC Approval Discipline","value":"4 of 8","trend":"stable"}]'
  },
  {
    headline: "Climate resilience is the cross-practice growth thesis — already 48% proposal attach rate",
    health: "green",
    summary: "Houston Ship Channel Drainage, ABCWA Resilience, and Phoenix Water Reuse demonstrate growing client demand for integrated resilience scope across water, transmission, and federal practices. Resilience attach rate on new proposals has grown from 32% to 48% in 12 months. Standing up a Climate Resilience Center of Excellence in 2026 positions the firm for the next decade of infrastructure spend.",
    risks: '["USACE Section 408 timelines remain the largest schedule constraint","Wildfire watershed risk to Santa Fe interconnect","Drought variability on Southwest reuse pursuits"]',
    opportunities: '["Position firm as the trusted climate resilience integrator","Bundle resilience modeling into all water and transmission proposals","Cross-practice resilience COE to coordinate climate, seismic, wildfire scenario modeling"]',
    recommendations: '["Stand up Climate Resilience Center of Excellence in 2026 (epic in flight)","Hire 2 senior climate scientists to anchor the practice","Update all proposal templates with resilience attach by Q3 2026"]',
    kpis: '[{"name":"Resilience Scope Attach Rate","value":"48%","trend":"up"},{"name":"Climate-Tagged Backlog","value":"$ 412M","trend":"up"}]'
  },
];

async function seed() {
  console.log("[B&M ESOP Reframe] Starting…");

  // Update existing KPIs in place
  for (const u of KPI_UPDATES) {
    await db.update(kpis).set({
      ...(u.name && { name: u.name }),
      ...(u.description && { description: u.description }),
      ...(u.unit && { unit: u.unit }),
    }).where(and(eq(kpis.configId, C), eq(kpis.id, u.id)));
  }
  console.log(`[B&M ESOP Reframe] KPI updates: ${KPI_UPDATES.length}`);

  // Insert new ESOP-firm KPIs (idempotent)
  await db.delete(kpis).where(and(eq(kpis.configId, C), sql`${kpis.id} IN ('bm-kpi-18','bm-kpi-19','bm-kpi-20','bm-kpi-21','bm-kpi-22','bm-kpi-23','bm-kpi-24','bm-kpi-25')`));
  for (const k of NEW_KPIS) {
    await db.insert(kpis).values({
      id: k.id,
      name: k.name,
      description: k.description,
      category: k.category,
      currentValue: k.current,
      targetValue: k.target,
      baselineValue: k.baseline,
      unit: k.unit,
      trend: k.trend,
      weight: k.weight,
      dataSource: k.source,
      measurementFrequency: k.freq,
      configId: C,
    });
  }
  console.log(`[B&M ESOP Reframe] New ESOP-firm KPIs: ${NEW_KPIS.length}`);

  // Replace executive insights
  await db.delete(executiveInsights).where(eq(executiveInsights.configId, C));
  for (const i of NEW_INSIGHTS) {
    await db.insert(executiveInsights).values({
      headline: i.headline,
      portfolioHealth: i.health,
      healthSummary: i.summary,
      keyRisks: i.risks,
      opportunities: i.opportunities,
      recommendations: i.recommendations,
      kpiHighlights: i.kpis,
      configId: C,
    });
  }
  console.log(`[B&M ESOP Reframe] Executive insights: ${NEW_INSIGHTS.length}`);

  // Update company_overview to ESOP-firm framing
  await db.update(companyOverview).set({
    yearsOfHistory: 127,
    employees: 11200,
    fortune200: false,
    source: "Privately held — 100% employee-owned ESOP since 1986 (no public filings; figures from internal annual report and ENR Top 400)",
    sustainalyticsRating: null as any,
    sustainalyticsPercentile: null as any,
    msciRating: null as any,
    adjustedOperatingProfitValue: 612 as any,
    adjustedOperatingProfitUnit: "$M",
    adjustedOperatingProfitYear: 2025,
    assetsUnderManagementValue: 11.2 as any,
    assetsUnderManagementUnit: "$B Backlog",
    proprietaryAssetsValue: 8.4 as any,
    proprietaryAssetsUnit: "M Craft Hours/yr",
    cro: "VP, Enterprise Risk & Compliance",
    climateDirector: "VP, Sustainability & Climate Resilience",
  }).where(eq(companyOverview.configId, C));
  console.log("[B&M ESOP Reframe] company_overview updated to ESOP-firm framing");

  console.log("[B&M ESOP Reframe] DONE");
  process.exit(0);
}
seed().catch(err => { console.error(err); process.exit(1); });
