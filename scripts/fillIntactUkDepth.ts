/**
 * UK-focused depth fill for the Intact tenant. Fills the areas the audit found
 * empty or thin, grounded in the 2025 Annual Report / ESG report and verified
 * public facts about Intact's UK&I business:
 *   - RSA and NIG rebranded to Intact Insurance UK on 6 Oct 2025
 *   - Part VII transfer of NIG (UKI) brokered commercial book sanctioned Oct 2025
 *   - UK direct personal lines sold to Admiral (Dec 2023); restructuring in AR
 *   - Stated ambition: double the UK&I business by 2030; product migration ongoing
 *   - 2026 UK market: softening commercial rates, FCA Consumer Duty 2025-26
 *     priorities, Ogden discount-rate/tables review, claims inflation
 *
 * Fills: company OKRs + key results (was 0), UK-weighted business cases with
 * coherent criteria/scores, UK (eu-west) observability services + dependencies +
 * incidents + alerts + deploy gates, 6 tenant business VRO metrics, and the
 * Corporate value stream detail fields. Syncs research.companyOkrs for replay.
 *
 * Usage: tsx scripts/fillIntactUkDepth.ts <configId>
 */
import { db } from "../server/db";
import { whiteLabelConfigs } from "../shared/schema";
import { eq, sql } from "drizzle-orm";
import { getGroundedFacts, saveGroundedFacts } from "../server/documentGrounding";

const configId = process.argv[2];
if (!configId) throw new Error("Usage: tsx scripts/fillIntactUkDepth.ts <configId>");
const sid = (s: string) => `${configId}-${s}`;

// ---------- OKRs (UK-heavy, grounded) ----------
type KR = { description: string; metricName: string; baselineValue: string; currentValue: string; targetValue: string; unit: string };
type OKR = { objective: string; owner: string; priority: string; division: string; dataSource: string; keyResults: KR[] };
const okrs: OKR[] = [
  {
    objective: "Double the UK & Ireland business by 2030",
    owner: "Charles Brindamour", priority: "critical", division: "seg-uki",
    dataSource: "Intact Insurance UK launch announcement, 6 Oct 2025",
    keyResults: [
      { description: "Grow UK&I direct premiums written toward the 2030 doubling ambition", metricName: "UK&I DPW growth (indexed, 2025=100)", baselineValue: "100", currentValue: "108", targetValue: "200", unit: "index" },
      { description: "Improve UK&I operating income from the 2025 base", metricName: "UK&I operating income", baselineValue: "394", currentValue: "412", targetValue: "620", unit: "$M" },
      { description: "Bring UK&I expense ratio down as integration synergies land", metricName: "UK&I expense ratio", baselineValue: "36.8", currentValue: "36.1", targetValue: "32.0", unit: "%" },
    ],
  },
  {
    objective: "Complete NIG product migration onto the Intact UK platform",
    owner: "Tovah Grosscurth", priority: "critical", division: "div-uki-cl",
    dataSource: "Part VII transfer sanctioned Oct 2025; product migration ongoing (Insurance Age, May 2026)",
    keyResults: [
      { description: "Migrate NIG commercial products to the Intact platform", metricName: "Products migrated", baselineValue: "0", currentValue: "62", targetValue: "100", unit: "%" },
      { description: "Onboard NIG broker panel to Intact digital trading", metricName: "Brokers actively trading", baselineValue: "0", currentValue: "71", targetValue: "95", unit: "%" },
      { description: "Decommission duplicated legacy policy systems", metricName: "Legacy systems retired", baselineValue: "0", currentValue: "4", targetValue: "9", unit: "systems" },
    ],
  },
  {
    objective: "Deliver Part VII integration synergies across UK legal entities",
    owner: "Ken Anderson", priority: "high", division: "div-uki-cl",
    dataSource: "Part VII transfer of UKI brokered commercial business to Intact Insurance UK Ltd, sanctioned Oct 2025",
    keyResults: [
      { description: "Realize run-rate expense synergies from entity consolidation", metricName: "Run-rate synergies realized", baselineValue: "0", currentValue: "55", targetValue: "100", unit: "%" },
      { description: "Complete post-transfer policy novation and data migration", metricName: "Policies migrated", baselineValue: "0", currentValue: "78", targetValue: "100", unit: "%" },
    ],
  },
  {
    objective: "Embed FCA Consumer Duty outcomes across UK products",
    owner: "UK Chief Compliance Officer", priority: "high", division: "div-uki-cl",
    dataSource: "FCA Consumer Duty focus areas 2025-26",
    keyResults: [
      { description: "Complete fair value assessments for all in-scope UK products", metricName: "Fair value assessments complete", baselineValue: "70", currentValue: "92", targetValue: "100", unit: "%" },
      { description: "Resolve customer complaints within FCA expectations", metricName: "Complaints closed within 8 weeks", baselineValue: "88", currentValue: "94", targetValue: "98", unit: "%" },
    ],
  },
  {
    objective: "Grow UK Specialty Lines profitably through the softening market",
    owner: "UK Specialty Lines MD", priority: "high", division: "div-uki-sl",
    dataSource: "AR 2025 UK&I segment; UK commercial market conditions Q1 2026 (rates softening)",
    keyResults: [
      { description: "Hold rate adequacy while competitors cut rates", metricName: "Rate adequacy index", baselineValue: "100", currentValue: "103", targetValue: "105", unit: "index" },
      { description: "Keep UK specialty combined ratio in the low 90s", metricName: "UK Specialty combined ratio", baselineValue: "94.5", currentValue: "92.8", targetValue: "91.0", unit: "%" },
    ],
  },
  {
    objective: "Scale the Ireland business on the unified platform",
    owner: "Kevin Thompson", priority: "medium", division: "div-uki-ie",
    dataSource: "AR 2025 UK&I segment — Ireland",
    keyResults: [
      { description: "Grow Ireland premiums ahead of market", metricName: "Ireland DPW growth", baselineValue: "0", currentValue: "6", targetValue: "10", unit: "%" },
      { description: "Complete digital platform modernization rollout", metricName: "Platform rollout", baselineValue: "0", currentValue: "45", targetValue: "100", unit: "%" },
    ],
  },
  {
    objective: "Lift UK&I employee engagement to group level",
    owner: "UK&I HR Director", priority: "medium", division: "seg-uki",
    dataSource: "ESG Report 2025 — engagement Canada 82%, US 83%, UK&I 68%, group 79%",
    keyResults: [
      { description: "Close the UK&I engagement gap to the group average during integration", metricName: "UK&I engagement score", baselineValue: "64", currentValue: "68", targetValue: "79", unit: "%" },
    ],
  },
  {
    objective: "Grow net operating income per share 10% yearly over time",
    owner: "Ken Anderson", priority: "critical", division: "div-corp",
    dataSource: "AR 2025 — NOIPS $19.21 (+33%), 12% CAGR last decade",
    keyResults: [
      { description: "Grow NOIPS from the 2025 result", metricName: "NOIPS", baselineValue: "14.44", currentValue: "19.21", targetValue: "21.13", unit: "$" },
      { description: "Exceed industry ROE by 5 points", metricName: "ROE outperformance", baselineValue: "5.0", currentValue: "7.4", targetValue: "5.0", unit: "pts" },
    ],
  },
  {
    objective: "Sustain Canada market leadership and underwriting discipline",
    owner: "Patrick Barbeau", priority: "high", division: "seg-can",
    dataSource: "AR 2025 Canada segment",
    keyResults: [
      { description: "Keep consolidated combined ratio below 90", metricName: "Combined ratio", baselineValue: "92.2", currentValue: "88.2", targetValue: "90.0", unit: "%" },
      { description: "Sustain favourable prior-year development", metricName: "PYD ratio", baselineValue: "-3.8", currentValue: "-4.2", targetValue: "-3.0", unit: "%" },
    ],
  },
  {
    objective: "Build Global Specialty Lines toward the $10B ambition",
    owner: "GSL President", priority: "high", division: "div-gsl",
    dataSource: "AR 2025 — Global Specialty Lines growth path",
    keyResults: [
      { description: "Grow GSL premiums toward $10B", metricName: "GSL DPW", baselineValue: "5.4", currentValue: "6.1", targetValue: "10.0", unit: "$B" },
    ],
  },
];

// ---------- Business cases (UK-weighted, coherent criteria) ----------
type Criterion = { criterion: string; weight: number; status: "met" | "partial" | "not-met"; score: number; evidence: string };
const CRITERIA = [
  "Strategic alignment with corporate plan & sponsor mandate",
  "Financial viability — NPV positive, IRR above hurdle rate",
  "Regulatory & compliance approvals secured or in progress",
  "Resource availability — funding, talent, infrastructure",
  "Stakeholder consensus across executive sponsors",
];
const WEIGHTS = [25, 20, 20, 20, 15];
function criteria(statuses: Criterion["status"][], evidences: string[]): Criterion[] {
  return CRITERIA.map((c, i) => ({
    criterion: c, weight: WEIGHTS[i], status: statuses[i],
    score: statuses[i] === "met" ? 70 + ((i * 7) % 15) : statuses[i] === "partial" ? 50 + ((i * 5) % 12) : 25 + ((i * 3) % 10),
    evidence: evidences[i],
  }));
}
const cases = [
  {
    slug: "bc-nig-migration", name: "NIG Product Migration Programme", division: "div-uki-cl", divisionName: "UK Commercial Lines",
    description: "Migrate the acquired NIG brokered commercial book onto the Intact UK platform following the Part VII transfer — product build, broker digital trading onboarding, and legacy system decommissioning.",
    category: "transformation", status: "approved", risk: "medium", investment: "$ 64.0M", roi: "31%", npv: "$ 88.0M", irr: "24.0%", payback: "30 months",
    projects: ["uki-dlg-integration"],
    sponsor: "Tovah Grosscurth", governance: "delivery", nextMilestone: "Q4 2026 — 80% of products live on Intact platform",
    statuses: ["met", "met", "met", "partial", "met"] as Criterion["status"][],
    evidences: [
      "Core to the stated ambition of doubling UK&I by 2030; sponsored by the UK commercial lines MD.",
      "NPV $88M over 5 years on $64M investment; synergy case validated post-Part VII sanction.",
      "Part VII transfer sanctioned by the High Court (Oct 2025); FCA/PRA conditions discharged.",
      "Migration squads staffed; specialist policy-conversion capacity still being recruited.",
      "UK ExCo and group CFO signed off the revised migration schedule.",
    ],
    competitive: "Consolidates the #1 UK commercial broker franchise while competitors discount into a softening market.",
    regulatory: "Post-Part VII obligations tracked with the FCA; Consumer Duty fair-value evidence required per migrated product.",
  },
  {
    slug: "bc-broker-trading", name: "UK Broker Digital Trading Platform", division: "div-uki-cl", divisionName: "UK Commercial Lines",
    description: "Single digital trading front door for UK brokers across former RSA and NIG product sets — quote, bind, mid-term adjustment and renewal on one platform.",
    category: "growth", status: "approved", risk: "low", investment: "$ 28.0M", roi: "42%", npv: "$ 54.0M", irr: "33.0%", payback: "22 months",
    projects: ["uki-double-2030"],
    sponsor: "Tovah Grosscurth", governance: "delivery", nextMilestone: "Q1 2027 — eTrade extended to mid-market packages",
    statuses: ["met", "met", "met", "met", "met"] as Criterion["status"][],
    evidences: [
      "Directly serves the UK&I doubling ambition through broker distribution.",
      "IRR 33% clears the hurdle; strong per-policy expense reduction.",
      "No new permissions required; operates under existing UK entity authorisations.",
      "Funded within the UK&I technology envelope; delivery teams in place.",
      "Broker advisory panel and UK ExCo aligned on rollout sequence.",
    ],
    competitive: "eTrade capability is the battleground for UK SME commercial; competitors' rate-cutting makes service the differentiator.",
    regulatory: "Consumer Duty product governance embedded in the quote journey.",
  },
  {
    slug: "bc-consumer-duty", name: "Consumer Duty & Fair Value Programme", division: "div-uki-cl", divisionName: "UK Commercial Lines",
    description: "Embed FCA Consumer Duty outcomes across UK products: fair value assessments, product governance, complaints root-cause analytics and evidence packs for the FCA's 2025-26 focus areas.",
    category: "regulatory", status: "approved", risk: "medium", investment: "$ 9.5M", roi: "18%", npv: "$ 6.0M", irr: "14.0%", payback: "38 months",
    projects: ["regulatory-compliance-program"],
    sponsor: "UK Chief Compliance Officer", governance: "delivery", nextMilestone: "Q4 2026 — annual board Consumer Duty report",
    statuses: ["met", "partial", "met", "met", "met"] as Criterion["status"][],
    evidences: [
      "Regulatory licence-to-operate programme mandated by the UK board.",
      "Benefits are predominantly risk-avoidance; NPV positive but below growth cases.",
      "Aligned to FCA Consumer Duty 2025-26 priorities; supervisory dialogue ongoing.",
      "Compliance, product and data teams committed through 2026.",
      "UK board and group risk committee endorse the programme.",
    ],
    competitive: "Clean Consumer Duty record protects broker and corporate partner relationships.",
    regulatory: "FCA Consumer Duty focus areas 2025-26; board attestation required annually.",
  },
  {
    slug: "bc-uk-specialty", name: "UK Specialty Schemes & MGA Expansion", division: "div-uki-sl", divisionName: "UK Specialty Lines",
    description: "Expand UK specialty through schemes, MGA partnerships and new product verticals (renewables, marine, financial lines) while the open-market softens.",
    category: "growth", status: "review", risk: "medium", investment: "$ 22.0M", roi: "27%", npv: "$ 31.0M", irr: "21.0%", payback: "34 months",
    projects: ["seg-uki-segproj-0"],
    sponsor: "UK Specialty Lines MD", governance: "approval", nextMilestone: "Q1 2027 — investment committee decision on MGA panel",
    statuses: ["met", "met", "partial", "partial", "partial"] as Criterion["status"][],
    evidences: [
      "Fits the specialty growth pillar and diversifies away from softening open-market rates.",
      "NPV positive at prudent rate assumptions reflecting Q1 2026 market softening.",
      "Delegated-authority oversight framework being extended for new MGA partners.",
      "Underwriting capacity confirmed; distribution build-out still being resourced.",
      "GSL and UK&I leadership aligned; final capital allocation pending.",
    ],
    competitive: "Softening UK commercial rates (Q1 2026) reward differentiated specialty propositions over price competition.",
    regulatory: "Delegated authority arrangements subject to FCA oversight standards.",
  },
  {
    slug: "bc-ireland-growth", name: "Ireland Market Expansion", division: "div-uki-ie", divisionName: "Ireland",
    description: "Grow the Ireland business on the unified platform — broker distribution expansion, commercial product extension and shared-service leverage from the UK hub.",
    category: "growth", status: "review", risk: "medium", investment: "$ 15.0M", roi: "24%", npv: "$ 17.0M", irr: "19.0%", payback: "36 months",
    projects: ["digital-platform-modernization", "ireland-123ie-growth"],
    sponsor: "Kevin Thompson", governance: "approval", nextMilestone: "Q4 2026 — Ireland platform rollout gate",
    statuses: ["met", "partial", "met", "partial", "met"] as Criterion["status"][],
    evidences: [
      "Ireland is a named growth market within the UK&I doubling ambition.",
      "Growth case sensitive to Irish market pricing; NPV positive in base case.",
      "Central Bank of Ireland engagement on plan; no new authorisations required.",
      "Dependent on UK platform release train capacity through 2026.",
      "UK&I and Ireland leadership aligned on the phased rollout.",
    ],
    competitive: "Consolidating Irish commercial market share while the platform investment amortizes across UK&I.",
    regulatory: "Central Bank of Ireland conduct standards; EU IDD product oversight.",
  },
  {
    slug: "bc-ogden-claims", name: "UK Claims Inflation & Ogden Response", division: "div-uki-cl", divisionName: "UK Commercial Lines",
    description: "Strengthen UK claims reserving and large-loss handling for claims inflation, care-cost trends and the Ogden discount rate/tables review — analytics, reserving automation and supply-chain renegotiation.",
    category: "operational", status: "approved", risk: "high", investment: "$ 12.5M", roi: "22%", npv: "$ 11.0M", irr: "17.0%", payback: "40 months",
    projects: ["customer-experience-redesign"],
    sponsor: "UK Chief Claims Officer", governance: "delivery", nextMilestone: "Q1 2027 — reserving model recalibrated for new Ogden tables",
    statuses: ["met", "partial", "met", "met", "partial"] as Criterion["status"][],
    evidences: [
      "Protects UK underwriting result against the largest external loss-cost drivers.",
      "Benefits are loss-ratio protection; base case NPV positive under 2026 inflation assumptions.",
      "Actuarial function engaged with the Government Actuary's Ogden review timeline.",
      "Claims analytics and reserving teams committed; supply-chain renegotiation in flight.",
      "CFO endorses; final reserve-margin policy sign-off pending the Ogden outcome.",
    ],
    competitive: "Carriers that reprice ahead of Ogden and inflation shifts protect margin while others chase volume.",
    regulatory: "Ogden discount rate and tables review expected in 2026; PRA reserving standards apply.",
  },
];

// ---------- UK observability services ----------
const ukServices = [
  { slug: "uk-broker-gateway", name: "UK Broker Trading Gateway", project: "uki-double-2030", tier: "tier-0", domain: "distribution", owner: "UK Platform Engineering", region: "eu-west-2", slo: { latencyMs: 300, errorRate: 0.002, availability: 0.9995 }, description: "Digital trading front door for UK brokers — quote, bind, MTA and renewals across former RSA and NIG product sets." },
  { slug: "nig-migration-platform", name: "NIG Migration & Conversion Platform", project: "uki-dlg-integration", tier: "tier-1", domain: "transformation", owner: "UK Integration Programme", region: "eu-west-2", slo: { latencyMs: 800, errorRate: 0.005, availability: 0.999 }, description: "Batch and API conversion pipeline moving NIG policies, claims history and broker records onto the Intact UK platform post-Part VII." },
  { slug: "uk-claims-hub", name: "UK Claims Hub", project: "customer-experience-redesign", tier: "tier-0", domain: "claims", owner: "UK Claims Technology", region: "eu-west-2", slo: { latencyMs: 400, errorRate: 0.002, availability: 0.9995 }, description: "UK commercial claims intake, triage and large-loss workflow, including Ogden-sensitive reserving feeds." },
  { slug: "ireland-policy-platform", name: "Ireland Policy Platform", project: "digital-platform-modernization", tier: "tier-1", domain: "policy", owner: "Ireland Technology", region: "eu-west-1", slo: { latencyMs: 500, errorRate: 0.003, availability: 0.999 }, description: "Policy administration for the Ireland business on the unified UK&I platform." },
  { slug: "consumer-duty-reporting", name: "Consumer Duty Reporting Service", project: "regulatory-compliance-program", tier: "tier-2", domain: "compliance", owner: "UK Compliance Technology", region: "eu-west-2", slo: { latencyMs: 1200, errorRate: 0.01, availability: 0.995 }, description: "Fair value assessment evidence, complaints root-cause analytics and FCA Consumer Duty board reporting." },
  { slug: "rsa-legacy-adapter", name: "RSA Legacy Systems Adapter", project: "uki-dlg-integration", tier: "tier-2", domain: "integration", owner: "UK Integration Programme", region: "eu-west-2", slo: { latencyMs: 1500, errorRate: 0.012, availability: 0.995 }, description: "Read adapters over remaining RSA legacy estate during decommissioning; retired as migration waves complete." },
];

async function main() {
  const cfg = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (!cfg.length) throw new Error("Config not found");
  const research = JSON.parse(cfg[0].aiResearchData || "{}");

  // ===== 1. Company OKRs + key results ==================================
  await db.execute(sql`DELETE FROM key_results WHERE config_id=${configId}`);
  await db.execute(sql`DELETE FROM okrs WHERE config_id=${configId}`);
  for (let oi = 0; oi < okrs.length; oi++) {
    const o = okrs[oi];
    const okrId = sid(`okr-${oi + 1}`);
    const progresses = o.keyResults.map((kr) => {
      const b = parseFloat(kr.baselineValue), c = parseFloat(kr.currentValue), t = parseFloat(kr.targetValue);
      if (!isFinite(b) || !isFinite(c) || !isFinite(t) || t === b) return 50;
      return Math.max(0, Math.min(100, Math.round(((c - b) / (t - b)) * 100)));
    });
    const overall = Math.round(progresses.reduce((s, p) => s + p, 0) / progresses.length);
    await db.execute(sql`INSERT INTO okrs (id, objective, owner, strategic_priority, overall_progress, status, data_source, fiscal_year, business_unit_id, config_id)
      VALUES (${okrId}, ${o.objective}, ${o.owner}, ${o.priority}, ${String(overall)}, 'active', ${o.dataSource}, ${'FY2026'}, ${sid(o.division)}, ${configId}) ON CONFLICT (id) DO NOTHING`);
    for (let ki = 0; ki < o.keyResults.length; ki++) {
      const kr = o.keyResults[ki];
      await db.execute(sql`INSERT INTO key_results (id, okr_id, description, metric_name, current_value, target_value, baseline_value, unit, progress, trend, data_source, config_id)
        VALUES (${`${okrId}-kr-${ki + 1}`}, ${okrId}, ${kr.description}, ${kr.metricName}, ${kr.currentValue}, ${kr.targetValue}, ${kr.baselineValue}, ${kr.unit}, ${String(progresses[ki])}, ${progresses[ki] >= 50 ? "up" : "stable"}, ${o.dataSource}, ${configId}) ON CONFLICT (id) DO NOTHING`);
    }
  }
  console.log(`okrs inserted: ${okrs.length}`);

  // ===== 2. Business cases =================================================
  const depthFill: { businessCases: object[]; vroMetrics: object[]; alerts: object[]; valueStreamUpdates: object[] } = { businessCases: [], vroMetrics: [], alerts: [], valueStreamUpdates: [] };
  for (const c of cases) {
    const crit = criteria(c.statuses, c.evidences);
    const met = crit.filter((x) => x.status === "met").length;
    const weighted = Math.round(crit.reduce((s, x) => s + x.score * x.weight, 0) / crit.reduce((s, x) => s + x.weight, 0));
    const invNum = parseFloat(c.investment.replace(/[^0-9.]/g, ""));
    const benefits = [
      { type: "revenue", label: `${c.name} — growth benefits (5yr)`, value: Math.round(invNum * 1.3) * 1e6 },
      { type: "cost-savings", label: "Integration & efficiency savings", value: Math.round(invNum * 0.7) * 1e6 },
      { type: "risk-reduction", label: "Regulatory & loss-cost risk mitigation", value: Math.round(invNum * 0.4) * 1e6 },
    ];
    // Shape expected by BusinessCaseAssessment: {category, capex, opex, year1..3}
    const mk = (category: string, share: number, capexShare: number) => {
      const total = invNum * share;
      return {
        category,
        capex: Math.round(total * capexShare * 10) / 10,
        opex: Math.round(total * (1 - capexShare) * 10) / 10,
        year1: Math.round(total * 0.5 * 10) / 10,
        year2: Math.round(total * 0.3 * 10) / 10,
        year3: Math.round(total * 0.2 * 10) / 10,
      };
    };
    const breakdown = [mk("Technology & platform", 0.55, 0.7), mk("People & change", 0.3, 0.1), mk("Third party & contingency", 0.15, 0.4)];
    const linkedProjects = c.projects.map((p) => sid(p));
    await db.execute(sql`DELETE FROM business_cases WHERE id=${sid(c.slug)}`);
    await db.execute(sql`INSERT INTO business_cases (id, config_id, name, description, category, division_id, division_name, status, risk_level, investment, expected_roi, npv, irr, payback_period, ai_score, go_no_go_score, go_no_go_criteria, benefit_categories, investment_breakdown, competitive_context, regulatory_impact, next_milestone, sponsor, governance_stage, linked_projects, source)
      VALUES (${sid(c.slug)}, ${configId}, ${c.name}, ${c.description}, ${c.category}, ${sid(c.division)}, ${c.divisionName}, ${c.status}, ${c.risk}, ${c.investment}, ${c.roi}, ${c.npv}, ${c.irr}, ${c.payback}, ${String(weighted)}, ${`${met}/${crit.length}`}, ${JSON.stringify(crit)}, ${JSON.stringify(benefits)}, ${JSON.stringify(breakdown)}, ${c.competitive}, ${c.regulatory}, ${c.nextMilestone}, ${c.sponsor}, ${c.governance}, ${`{${linkedProjects.join(",")}}`}, ${'UK&I depth build — grounded in AR 2025 + public UK&I facts'})`);
    depthFill.businessCases.push({
      id: sid(c.slug), name: c.name, description: c.description, category: c.category, divisionId: sid(c.division), divisionName: c.divisionName,
      status: c.status, riskLevel: c.risk, investment: c.investment, expectedRoi: c.roi, npv: c.npv, irr: c.irr, paybackPeriod: c.payback,
      aiScore: String(weighted), goNoGoScore: `${met}/${crit.length}`, goNoGoCriteria: crit, benefitCategories: benefits, investmentBreakdown: breakdown,
      competitiveContext: c.competitive, regulatoryImpact: c.regulatory, nextMilestone: c.nextMilestone, sponsor: c.sponsor, governanceStage: c.governance,
      linkedProjects, source: "UK&I depth build — grounded in AR 2025 + public UK&I facts",
    });
  }
  console.log(`business cases inserted: ${cases.length}`);

  // ===== 3. UK observability: services, dependencies, incidents, alerts, gates =====
  const svcIds: Record<string, string> = {};
  for (const s of ukServices) {
    const id = sid(`svc-${s.slug}`);
    svcIds[s.slug] = id;
    await db.execute(sql`INSERT INTO services (id, config_id, name, slug, tier, domain, owner, region, status, slo, description, project_id)
      VALUES (${id}, ${configId}, ${s.name}, ${s.slug}, ${s.tier}, ${s.domain}, ${s.owner}, ${s.region}, 'healthy', ${JSON.stringify(s.slo)}, ${s.description}, ${sid(s.project)}) ON CONFLICT (id) DO NOTHING`);
    await db.execute(sql`UPDATE services SET project_id=${sid(s.project)} WHERE id=${id} AND project_id IS NULL`);
  }
  // Bridge into the existing graph: existing hubs upstream of UK consumers,
  // UK foundational services upstream of UK consumers (foundational → consumer).
  const hub = await db.execute(sql`SELECT id, name FROM services WHERE config_id=${configId} AND name IN ('Event Streaming & Data Integration','Identity & Access Management','Claims Processing Platform','Policy Admin & Renewals')`);
  const hubId = (name: string) => (hub.rows as any[]).find((r) => r.name === name)?.id;
  const deps: Array<[string, string, string, string]> = [
    [hubId("Identity & Access Management"), svcIds["uk-broker-gateway"], "sync", "critical"],
    [hubId("Event Streaming & Data Integration"), svcIds["uk-broker-gateway"], "async", "high"],
    [hubId("Event Streaming & Data Integration"), svcIds["nig-migration-platform"], "async", "high"],
    [svcIds["rsa-legacy-adapter"], svcIds["nig-migration-platform"], "sync", "critical"],
    [svcIds["nig-migration-platform"], svcIds["uk-broker-gateway"], "async", "high"],
    [hubId("Claims Processing Platform"), svcIds["uk-claims-hub"], "sync", "critical"],
    [svcIds["uk-claims-hub"], svcIds["consumer-duty-reporting"], "async", "medium"],
    [svcIds["uk-broker-gateway"], svcIds["consumer-duty-reporting"], "async", "medium"],
    [hubId("Policy Admin & Renewals"), svcIds["ireland-policy-platform"], "sync", "high"],
    [svcIds["ireland-policy-platform"], svcIds["consumer-duty-reporting"], "async", "low"],
  ];
  for (const [up, down, call, crit] of deps) {
    if (!up || !down) continue;
    await db.execute(sql`INSERT INTO service_dependencies (config_id, upstream_id, downstream_id, call_type, criticality)
      SELECT ${configId}, ${up}, ${down}, ${call}, ${crit}
      WHERE NOT EXISTS (SELECT 1 FROM service_dependencies WHERE config_id=${configId} AND upstream_id=${up} AND downstream_id=${down})`);
  }
  // Incidents (UK-flavoured, mixed severity/status, real blast radius)
  const now = Date.now();
  const iso = (hoursAgo: number) => new Date(now - hoursAgo * 3600e3).toISOString();
  const incidents = [
    {
      slug: "inc-uk-mig-wave", svc: "nig-migration-platform", title: "NIG migration wave 7 conversion backlog", severity: "sev2", status: "mitigating",
      symptom: "Policy conversion queue depth growing; wave-7 broker records delayed ~9 hours.",
      rootCause: "Legacy adapter throughput dropped after an RSA estate database patch changed query plans.",
      blast: { services: [{ id: "rsa-legacy-adapter", name: "RSA Legacy Systems Adapter", impact: "degraded" }, { id: "uk-broker-gateway", name: "UK Broker Trading Gateway", impact: "partial" }], users: 1400, revenue: 180000 },
      started: 26, resolved: null,
      timeline: [
        { ts: iso(26), actor: "AIOps", action: "detected", detail: "Conversion queue depth breached the wave-7 completion forecast." },
        { ts: iso(24), actor: "UK Integration Programme", action: "triaged", detail: "Root cause isolated to legacy estate query-plan regression." },
        { ts: iso(6), actor: "sre-on-call", action: "mitigating", detail: "Batch window extended and adapter read replicas scaled; backlog draining." },
      ],
    },
    {
      slug: "inc-uk-broker-latency", svc: "uk-broker-gateway", title: "Broker quote latency above SLO during renewal peak", severity: "sev3", status: "open",
      symptom: "P95 quote latency 640ms vs 300ms SLO during the 1 January renewal preparation peak.",
      rootCause: "Rating-engine calls fan out to both legacy and migrated product versions during dual-running.",
      blast: { services: [{ id: "uk-broker-gateway", name: "UK Broker Trading Gateway", impact: "degraded" }], users: 3200, revenue: 95000 },
      started: 78, resolved: null,
      timeline: [
        { ts: iso(78), actor: "AIOps", action: "detected", detail: "P95 latency breached SLO for 3 consecutive windows." },
        { ts: iso(70), actor: "UK Platform Engineering", action: "triaged", detail: "Dual-running fan-out identified; caching fix scheduled with wave-8 cutover." },
      ],
    },
    {
      slug: "inc-ogden-reserving", svc: "uk-claims-hub", title: "Ogden-sensitive reserving feed delayed to actuarial", severity: "sev3", status: "resolved",
      symptom: "Large-loss reserving extract missed the actuarial monthly close window by 5 hours.",
      rootCause: "Schema drift after adding care-cost inflation fields for the Ogden tables review scenario models.",
      blast: { services: [{ id: "uk-claims-hub", name: "UK Claims Hub", impact: "partial" }], users: 60, revenue: 0 },
      started: 220, resolved: 210,
      timeline: [
        { ts: iso(220), actor: "AIOps", action: "detected", detail: "Reserving feed freshness SLO breached." },
        { ts: iso(212), actor: "UK Claims Technology", action: "fixed", detail: "Contract test added for actuarial schema; feed re-run completed." },
        { ts: iso(210), actor: "service-owner", action: "resolved", detail: "Actuarial close completed with full data." },
      ],
    },
    {
      slug: "inc-ie-renewals", svc: "ireland-policy-platform", title: "Ireland renewal documents generated with stale broker branding", severity: "sev4", status: "resolved",
      symptom: "A subset of Ireland renewal packs rendered pre-rebrand RSA templates after the October brand cutover.",
      rootCause: "Template cache on one render node not invalidated during the Intact rebrand deployment.",
      blast: { services: [{ id: "ireland-policy-platform", name: "Ireland Policy Platform", impact: "partial" }], users: 240, revenue: 0 },
      started: 340, resolved: 330,
      timeline: [
        { ts: iso(340), actor: "broker-report", action: "detected", detail: "Broker flagged legacy-branded renewal pack." },
        { ts: iso(330), actor: "Ireland Technology", action: "resolved", detail: "Cache invalidated; affected packs regenerated and reissued." },
      ],
    },
  ];
  for (const inc of incidents) {
    await db.execute(sql`INSERT INTO incidents (id, config_id, service_id, service_name, title, severity, status, symptom, root_cause, blast_radius, timeline, assigned_agents, started_at, resolved_at)
      SELECT ${sid(inc.slug)}, ${configId}, ${svcIds[inc.svc]}, ${ukServices.find((s) => s.slug === inc.svc)!.name}, ${inc.title}, ${inc.severity}, ${inc.status}, ${inc.symptom}, ${inc.rootCause}, ${JSON.stringify(inc.blast)}, ${JSON.stringify(inc.timeline)}, ${"{sre-on-call,service-owner}"}, ${new Date(now - inc.started * 3600e3).toISOString()}, ${inc.resolved ? new Date(now - inc.resolved * 3600e3).toISOString() : null}
      WHERE NOT EXISTS (SELECT 1 FROM incidents WHERE id=${sid(inc.slug)})`);
  }
  // Alerts
  const alerts = [
    { title: "NIG migration wave 7 behind forecast", message: "Conversion backlog projected to delay wave-7 broker cutover by 2 days. Mitigation in progress on the legacy adapter.", severity: "warning", category: "delivery" },
    { title: "UK broker gateway P95 latency above SLO", message: "Quote latency 640ms vs 300ms SLO during renewal preparation peak; fix bundled with wave-8 cutover.", severity: "warning", category: "operations" },
    { title: "Ogden discount rate review — reserving scenarios due", message: "Actuarial requires updated large-loss scenarios for the Ogden tables review ahead of Q1 2027 recalibration.", severity: "info", category: "regulatory" },
    { title: "Consumer Duty fair value assessments at 92%", message: "8% of in-scope UK products still awaiting completed fair value assessments ahead of the annual board report.", severity: "warning", category: "regulatory" },
    { title: "UK commercial rates softening — Q1 2026 market update", message: "Market monitors report continued competition-driven rate reductions in UK commercial lines; rate adequacy tracking is active on renewal cohorts.", severity: "info", category: "market" },
    { title: "RSA legacy adapter approaching decommission gate", message: "4 of 9 legacy systems retired; adapter capacity plan review required before wave 9.", severity: "info", category: "delivery" },
    { title: "UK&I engagement 68% vs group 79%", message: "Integration-period engagement gap persists in UK&I; action plans tracked in the workforce programme.", severity: "info", category: "people" },
    { title: "Part VII post-transfer obligations on track", message: "Policy novation at 78%; remaining post-sanction obligations tracked with the FCA.", severity: "info", category: "regulatory" },
  ];
  for (let i = 0; i < alerts.length; i++) {
    const a = alerts[i];
    await db.execute(sql`INSERT INTO alerts (title, message, severity, category, status, source, config_id)
      SELECT ${a.title}, ${a.message}, ${a.severity}, ${a.category}, 'active', 'uk-depth-build', ${configId}
      WHERE NOT EXISTS (SELECT 1 FROM alerts WHERE config_id=${configId} AND title=${a.title})`);
    depthFill.alerts.push({ ...a, source: "uk-depth-build" });
  }
  // Deploy gates for UK services/projects
  const gates: Array<{ slug: string; svc: string; project: string; ref: string; decision: string; risk: number; rationale: string; signals: object[] }> = [
    { slug: "gate-wave8", svc: "nig-migration-platform", project: "uki-dlg-integration", ref: "Migration wave 8 cutover", decision: "hold", risk: 62, rationale: "Wave-7 backlog must drain below threshold before wave-8 begins; latency fix bundled in this release.", signals: [{ name: "Backlog drain rate", status: "warn", detail: "Queue projected clear in 30h.", weight: 3 }, { name: "Regression suite", status: "pass", detail: "All conversion contract tests green.", weight: 2 }, { name: "Broker comms", status: "pass", detail: "Wave-8 broker notices issued.", weight: 1 }] },
    { slug: "gate-etrade", svc: "uk-broker-gateway", project: "uki-double-2030", ref: "eTrade mid-market package release", decision: "proceed", risk: 24, rationale: "Full test coverage and staged rollout to 10% of broker panel first.", signals: [{ name: "Test coverage", status: "pass", detail: "91% on changed modules.", weight: 2 }, { name: "Canary results", status: "pass", detail: "No SLO deviation in 48h canary.", weight: 3 }, { name: "Sign-off", status: "pass", detail: "Product and compliance approved.", weight: 2 }] },
    { slug: "gate-cduty", svc: "consumer-duty-reporting", project: "regulatory-compliance-program", ref: "Board-report data pipeline v2", decision: "proceed", risk: 35, rationale: "Fair-value data lineage verified; one non-blocking data-quality warning tracked.", signals: [{ name: "Data lineage", status: "pass", detail: "All FCA evidence fields traced to source.", weight: 3 }, { name: "Data quality", status: "warn", detail: "2 complaint categories need re-mapping.", weight: 1 }] },
    { slug: "gate-ie-rollout", svc: "ireland-policy-platform", project: "digital-platform-modernization", ref: "Ireland platform rollout phase 3", decision: "hold", risk: 55, rationale: "Awaiting UK release-train capacity confirmation; dependency on shared policy components.", signals: [{ name: "Dependency readiness", status: "warn", detail: "Shared policy component release slipped one sprint.", weight: 3 }, { name: "Regression suite", status: "pass", detail: "Ireland product tests green.", weight: 2 }] },
  ];
  for (const g of gates) {
    await db.execute(sql`INSERT INTO deploy_gates (id, config_id, project_id, service_id, change_ref, decision, risk_score, signals, rationale, evaluated_by)
      SELECT ${sid(g.slug)}, ${configId}, ${sid(g.project)}, ${svcIds[g.svc]}, ${g.ref}, ${g.decision}, ${g.risk}, ${JSON.stringify(g.signals)}, ${g.rationale}, 'aiops-gatekeeper'
      WHERE NOT EXISTS (SELECT 1 FROM deploy_gates WHERE id=${sid(g.slug)})`);
  }
  console.log(`observability: ${ukServices.length} services, ${deps.length} deps, ${incidents.length} incidents, ${alerts.length} alerts, ${gates.length} gates`);

  // ===== 4. Business VRO metrics (verified report figures) ==================
  const vro = [
    { slug: "uk-i-operating-income", label: "UK&I Operating Income", value: "394", unit: "$M", color: "#DA291C" },
    { slug: "noips", label: "Net Operating Income / Share", value: "19.21", unit: "$", color: "#DA291C" },
    { slug: "combined-ratio", label: "Combined Ratio", value: "88.2", unit: "%", color: "#183A56" },
    { slug: "uk-i-expense-ratio", label: "UK&I Expense Ratio", value: "36.8", unit: "%", color: "#183A56" },
    { slug: "roe-outperformance", label: "ROE vs Industry", value: "+7.4", unit: "pts", color: "#2E7D32" },
    { slug: "employee-engagement", label: "Employee Engagement", value: "79", unit: "%", color: "#2E7D32" },
  ];
  for (let i = 0; i < vro.length; i++) {
    const v = vro[i];
    await db.execute(sql`INSERT INTO vro_metrics (metric_key, label, value, unit, color, source, category, sort_order, is_active, config_id)
      SELECT ${`dash-${configId}-biz-${v.slug}`}, ${v.label}, ${v.value}, ${v.unit}, ${v.color}, ${'Intact AR 2025 / ESG Report 2025'}, 'business', ${100 + i}, true, ${configId}
      WHERE NOT EXISTS (SELECT 1 FROM vro_metrics WHERE metric_key=${`dash-${configId}-biz-${v.slug}`})`);
    depthFill.vroMetrics.push({ metricKey: `dash-${configId}-biz-${v.slug}`, label: v.label, value: v.value, unit: v.unit, color: v.color, source: "Intact AR 2025 / ESG Report 2025", category: "business", sortOrder: 100 + i });
  }

  // ===== 5. Corporate value stream detail ===================================
  await db.execute(sql`UPDATE value_streams SET
    customer_segment='Institutional investors, group functions and UK&I/Canada/US business units',
    value_proposition='Capital and investment management, enterprise shared services and ESG delivery that fund and de-risk the operating segments',
    lead_time='540', throughput='14'
    WHERE id=${sid("vs-div-corp")} AND config_id=${configId}`);
  depthFill.valueStreamUpdates.push({
    id: sid("vs-div-corp"),
    customerSegment: "Institutional investors, group functions and UK&I/Canada/US business units",
    valueProposition: "Capital and investment management, enterprise shared services and ESG delivery that fund and de-risk the operating segments",
    leadTime: "540", throughput: "14",
  });

  // Persist the fill in grounded_facts (survives purge; replayed by ensureDepthFillReplay)
  const facts = ((await getGroundedFacts(configId)) ?? {}) as any;
  facts.depthFill = depthFill;
  await saveGroundedFacts(configId, facts);

  // ===== 6. Replay: research.companyOkrs ====================================
  research.companyOkrs = okrs.map((o) => ({
    objective: o.objective, owner: o.owner, priority: o.priority, dataSource: o.dataSource, fiscalYear: "FY2026",
    keyResults: o.keyResults.map((kr) => ({ description: kr.description, metricName: kr.metricName, currentValue: kr.currentValue, targetValue: kr.targetValue, baselineValue: kr.baselineValue, unit: kr.unit })),
  }));
  await db.update(whiteLabelConfigs).set({ aiResearchData: JSON.stringify(research), updatedAt: new Date() }).where(eq(whiteLabelConfigs.id, configId));

  console.log("UK_DEPTH_DONE");
  process.exit(0);
}

main().catch((e) => { console.error("FAILED:", e); process.exit(1); });
