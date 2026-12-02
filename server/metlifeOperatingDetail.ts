import type { PoolClient } from "pg";
import { pool } from "./db";
import { criterionScore } from "@shared/tenantRepairPolicy";
import { METLIFE_COMPANY_NAME, METLIFE_CONFIG_ID, METLIFE_SEGMENT_KPIS, cite } from "../shared/metlifeProfile";

/**
 * MetLife operating detail: scored business cases, business-relevant KPIs and a
 * focused AIOps catalog. Reported figures cite their document; every cost,
 * benefit, target and service signal is modeled planning data and says so.
 * Explicit, tenant-locked, idempotent (version marker in grounded_facts).
 */
export const METLIFE_OPERATING_DETAIL_VERSION = "metlife-operating-detail-1";
const DISCOUNT_RATE = 0.09;
const RAMP = [0.3, 0.8, 1, 1, 1];
const MODELED = "Modeled planning estimate — not company-reported";

type Vote = "approve" | "reject" | "defer" | "pending";
type CaseInput = {
  slug: string; category: string; sponsor: string; annualBenefit: number; regulatoryReadiness: number;
  benefits: Array<[string, "revenue" | "cost-savings" | "risk-reduction" | "capability", number]>;
  regulatoryImpact: string; competitiveContext: string; nextMilestone: string;
  recommendations: Array<[string, string, string]>; related?: string[];
};

const MCCALLION = "John D. McCallion — EVP & Chief Financial Officer";
const DEBEL = "Marlene Debel — EVP & Chief Risk Officer";
const PAPPAS = "Bill Pappas — EVP, Global Technology and Operations";
const TADROS = "Ramy Tadros — Regional President, U.S. Business";

/** Nine cases, one per flagship MetLife initiative. Benefit splits are shares of the 3-year benefit. */
export const METLIFE_CASES: CaseInput[] = [
  { slug: "retirement-income-solutions-expansion", category: "Strategic", sponsor: TADROS, annualBenefit: 42, regulatoryReadiness: 82,
    benefits: [["PRT and longevity premium growth (3-year)", "revenue", 0.62], ["Onboarding and annuitant admin efficiency", "cost-savings", 0.2], ["Data-transfer and payment-error risk reduction", "risk-reduction", 0.1], ["Repeatable bid-to-annuity capability", "capability", 0.08]],
    regulatoryImpact: "Plan-sponsor transfers follow ERISA fiduciary guidance (IB 95-1) and state insurance-department filings; annuitant data handling is in scope for privacy controls.",
    competitiveContext: "Large U.S. transfers such as Kodak (about $1.8bn, October 2025) are contested by a small group of insurers; speed from award to first payment is a differentiator.",
    nextMilestone: "Census-ingestion automation live for the next jumbo transfer",
    recommendations: [["improvement", "Automate plan-sponsor census validation before bid award so onboarding starts on day one.", "Shorter award-to-first-payment cycle"],
      ["risk", "The onboarding platform had a census-ingestion backlog during a large transfer; size capacity for two concurrent jumbo deals.", "Avoids first-payment delays"],
      ["opportunity", "Reuse the onboarding pipeline for U.K. longevity cedant data.", "Shared capability across RIS"]],
    related: ["customer-experience-portal-unification"] },
  { slug: "metlife-investment-management-capability-build", category: "Strategic", sponsor: MCCALLION, annualBenefit: 30, regulatoryReadiness: 78,
    benefits: [["Third-party fee revenue from combined distribution", "revenue", 0.58], ["Platform consolidation savings", "cost-savings", 0.27], ["Reconciliation and operational risk reduction", "risk-reduction", 0.08], ["Broader product shelf", "capability", 0.07]],
    regulatoryImpact: "SEC-registered adviser obligations and client consent for portfolio transfers; cross-border data rules for PineBridge's non-U.S. entities.",
    competitiveContext: "Insurer-owned asset managers are consolidating for scale; institutional client AUM rose to $307,962M at 30 Sep 2026 from $212,390M a year earlier.",
    nextMilestone: "Portfolio migration wave 3 go/no-go",
    recommendations: [["risk", "Open position-reconciliation breaks between PineBridge and MIM books are holding migration wave 3; clear them before the next cutover.", "Protects client reporting accuracy"],
      ["improvement", "Retire duplicate order-management licences as each wave completes.", "Earlier consolidation savings"],
      ["opportunity", "Cross-sell PineBridge Asia credit strategies to MIM's U.S. institutional clients.", "Third-party AUM growth"]] },
  { slug: "ai-powered-claims-intelligence-platform", category: "Operational", sponsor: TADROS, annualBenefit: 13, regulatoryReadiness: 70,
    benefits: [["Claims handling cost reduction", "cost-savings", 0.55], ["Underwriting margin protection", "revenue", 0.25], ["Fraud and leakage reduction", "risk-reduction", 0.12], ["Human-in-the-loop AI triage capability", "capability", 0.08]],
    regulatoryImpact: "State unfair-claims-settlement rules and NAIC model bulletin on insurer use of AI; adverse decisions stay with human adjudicators.",
    competitiveContext: "Group Benefits reported underwriting margins as the favorable 3Q26 earnings driver; faster, consistent claim decisions protect that margin.",
    nextMilestone: "Triage model recalibration sign-off",
    recommendations: [["risk", "Triage model confidence has drifted and the manual review queue has grown; recalibrate before widening straight-through scope.", "Keeps straight-through decisions accurate"],
      ["improvement", "Route disability claims through the same triage service once the paid-leave rules feed is stable.", "One intake path"],
      ["opportunity", "Register the triage model in the enterprise AI inventory being built for the EU AI Act.", "Reusable AI governance"]] },
  { slug: "disability-and-leave-management-solutions-expansion", category: "Strategic", sponsor: TADROS, annualBenefit: 13, regulatoryReadiness: 58,
    benefits: [["New employer absence and disability revenue", "revenue", 0.6], ["Case-management efficiency", "cost-savings", 0.25], ["State-program compliance risk reduction", "risk-reduction", 0.15]],
    regulatoryImpact: "Each new state paid family and medical leave program has its own contribution, eligibility and filing rules.",
    competitiveContext: "Large employers prefer one administrator across states; new state programs keep expanding the addressable market.",
    nextMilestone: "Second-wave state programs certified on the rules engine",
    recommendations: [["risk", "The state rules feed is failing validation for a new program; certification slips until it is fixed.", "Avoids missed employer go-lives"],
      ["improvement", "Add automated rules regression tests for each state change.", "Fewer production defects"],
      ["opportunity", "Bundle leave administration with voluntary benefits at renewal.", "Higher wallet share per employer"]] },
  { slug: "asia-market-growth-initiative", category: "Strategic", sponsor: "Asia regional leadership (sponsor name to confirm)", annualBenefit: 52, regulatoryReadiness: 74,
    benefits: [["New business value from agency and bancassurance sales", "revenue", 0.7], ["Distribution cost efficiency", "cost-savings", 0.18], ["Sales-practice conduct risk reduction", "risk-reduction", 0.12]],
    regulatoryImpact: "Japan FSA and Korea FSS sales-conduct rules apply to agency and bank-partner advice.",
    competitiveContext: "Asia adjusted earnings excl. notable items rose to $550M in 3Q26 from $470M, but sales fell on a constant-currency basis.",
    nextMilestone: "Korea bancassurance partner integration release",
    recommendations: [["risk", "Earnings growth is masking a constant-currency sales decline; track agency productivity monthly.", "Protects future earnings"],
      ["improvement", "Prioritize Japan agency tools ahead of new product launches.", "Faster sales recovery"],
      ["opportunity", "Offer the care-support concierge as a sales differentiator for Japan agents.", "Product differentiation"]] },
  { slug: "emea-regulatory-compliance-transformation", category: "Regulatory", sponsor: DEBEL, annualBenefit: 12, regulatoryReadiness: 46,
    benefits: [["Avoided EU AI Act penalties and remediation", "risk-reduction", 0.65], ["Reusable model governance", "capability", 0.2], ["Faster AI model approvals", "cost-savings", 0.15]],
    regulatoryImpact: `EU AI Act general application from August 2026 (${cite("ar", 19)}); high-risk use cases in life and health insurance need documentation, human oversight and monitoring.`,
    competitiveContext: "Non-discretionary obligation; readiness also shortens approval of new AI use cases across EMEA.",
    nextMilestone: "Model documentation release unblocked by the deployment gate",
    recommendations: [["risk", "The model-registry release is blocked by a failed regression check and a missing approver sign-off; resolve both before the next filing window.", "Avoids non-compliance exposure"],
      ["improvement", "Classify the remaining in-scope AI systems by risk tier first.", "Focuses effort on high-risk systems"],
      ["opportunity", "Extend the inventory to Group Benefits claims triage and the Japan concierge.", "One enterprise AI register"]] },
  { slug: "enterprise-data-and-analytics-cloud-migration", category: "Efficiency", sponsor: PAPPAS, annualBenefit: 17, regulatoryReadiness: 80,
    benefits: [["Operations and technology expense reduction", "cost-savings", 0.75], ["Servicing error reduction", "risk-reduction", 0.1], ["Automation platform capability", "capability", 0.15]],
    regulatoryImpact: "No new regulatory approvals; SOX controls apply to expense reporting.",
    competitiveContext: `MetLife reported a 3Q26 direct expense ratio of 11.9% against targets of 12.1% for 2026 and 11.3% for 2029 (${cite("call", 8)}).`,
    nextMilestone: "Automation of the top 20 servicing transactions",
    recommendations: [["improvement", "Re-sequence the delayed automation backlog to the highest-volume servicing transactions.", "Faster expense benefit"],
      ["risk", "Benefit tracking depends on a clean cost baseline; finish the baseline before claiming savings.", "Credible benefit reporting"],
      ["opportunity", "Share automation components with claims intake and leave administration.", "Lower unit cost across Group Benefits"]] },
  { slug: "latam-market-penetration-program", category: "Strategic", sponsor: "Latin America regional leadership (sponsor name to confirm)", annualBenefit: 17, regulatoryReadiness: 72,
    benefits: [["Retained premium from persistency gains", "revenue", 0.7], ["Servicing cost efficiency", "cost-savings", 0.2], ["Conduct risk reduction", "risk-reduction", 0.1]],
    regulatoryImpact: "Mexico CNSF and Chile CMF servicing and data-protection rules.",
    competitiveContext: "3Q26 adjusted earnings excl. notable items were $229M versus $223M, down at constant exchange rates; persistency protects the in-force base.",
    nextMilestone: "Retention analytics pilot results in Mexico",
    recommendations: [["risk", "Currency and equity sensitivity can outweigh the program's benefits; size benefits at constant rates.", "Realistic benefit case"],
      ["improvement", "Start with the Mexico retention pilot before regional rollout.", "Lower investment at risk"],
      ["opportunity", "Combine with Chile pension reform readiness for shared servicing work.", "Shared delivery cost"]] },
  { slug: "sustainability-and-esg-reporting-program", category: "Strategic", sponsor: "MetLife Japan leadership (sponsor name to confirm)", annualBenefit: 3.5, regulatoryReadiness: 64,
    benefits: [["Policy retention from care-support add-on", "revenue", 0.55], ["Adviser time saved on care queries", "cost-savings", 0.25], ["Product differentiation", "capability", 0.2]],
    regulatoryImpact: "Japan APPI consent for policyholder data; AI answers escalate to human advisers for care decisions.",
    competitiveContext: "MetLife Japan launched the 24/7 AI care-support concierge on 13 November 2026; scale-up value depends on adoption, which is early.",
    nextMilestone: "Adoption review after the first full quarter",
    recommendations: [["risk", "Adoption is early; defer scale-up funding until one quarter of usage data is available.", "Avoids over-investment"],
      ["improvement", "Promote sign-up through agents at policy issue.", "Higher adoption"],
      ["opportunity", "Use concierge usage data to shape new care products.", "Product pipeline"]] },
];

/** Deterministic modeled cash flows. Values in $M. */
export function caseFinancials(investment: number, annualBenefit: number) {
  const flows = RAMP.map(r => r * annualBenefit);
  const npv = flows.reduce((sum, f, i) => sum + f / (1 + DISCOUNT_RATE) ** (i + 1), -investment);
  const npvAt = (rate: number) => flows.reduce((sum, f, i) => sum + f / (1 + rate) ** (i + 1), -investment);
  let lo = -0.99, hi = 3;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (npvAt(mid) > 0) lo = mid; else hi = mid; }
  const irr = (lo + hi) / 2;
  let cumulative = 0, payback: number | null = null;
  for (const [i, f] of flows.entries()) {
    if (cumulative + f >= investment) { payback = Math.round((i + (investment - cumulative) / f) * 12); break; }
    cumulative += f;
  }
  const total = flows.reduce((a, b) => a + b, 0);
  return { npv, irr, payback, roi: (total - investment) / investment, threeYear: flows.slice(0, 3).reduce((a, b) => a + b, 0) };
}

const clamp = (n: number, lo = 20, hi = 95) => Math.max(lo, Math.min(hi, Math.round(n)));
const pct = (v: unknown) => { const n = Number.parseFloat(String(v ?? "")); return Number.isFinite(n) ? n : null; };
const statusOf = (score: number) => score >= 72 ? "met" : score >= 45 ? "partial" : "not-met";
const money = (m: number) => `$${m.toFixed(1)}M`;

type ProjectRow = { id: string; name: string; status: string; budget_total: string; budget_spent: string; start_date: Date; end_date: Date;
  predictability: string | null; scope_delivered: number | null; scope_total: number | null; description: string };

export function buildCase(C: string, input: CaseInput, p: ProjectRow, related: string[], basis: "reported" | "modeled", divisionName: string) {
  const investment = Number(p.budget_total);
  const f = caseFinancials(investment, input.annualBenefit);
  const irrPct = f.irr * 100;
  const burn = Number(p.budget_spent) / investment;
  const delivered = p.scope_total ? (p.scope_delivered ?? 0) / p.scope_total : 0;
  const unhealthy = ["at-risk", "delayed", "critical", "blocked"].includes(p.status);
  const predictability = pct(p.predictability) ?? 60;
  const scores = {
    strategic: basis === "reported" ? 86 : 74,
    financial: clamp(45 + (irrPct - 12) * 1.5),
    delivery: clamp(predictability - (unhealthy ? 12 : 0) + (p.status === "completed" ? 10 : 0)),
    regulatory: clamp(input.regulatoryReadiness),
    resources: clamp(85 - Math.max(0, burn - delivered) * 150),
  };
  const criteria = [
    { criterion: "Strategic alignment with New Frontier priorities", weight: 25, score: scores.strategic,
      evidence: basis === "reported" ? "Initiative is named or evidenced in MetLife's public reporting." : "Modeled proposal aligned to a New Frontier pillar; not company-reported." },
    { criterion: "Financial viability — NPV positive, IRR above 12% hurdle", weight: 25, score: scores.financial,
      evidence: `Modeled 5-year NPV ${money(f.npv)} at 9%, IRR ${irrPct.toFixed(1)}%, payback ${f.payback ?? "beyond 60"} months.` },
    { criterion: "Delivery readiness — predictability and project health", weight: 20, score: scores.delivery,
      evidence: `Linked project is ${p.status} with ${predictability}% predictability (modeled delivery data).` },
    { criterion: "Regulatory and control readiness", weight: 15, score: scores.regulatory, evidence: input.regulatoryImpact },
    { criterion: "Funding and capacity — spend in line with delivered scope", weight: 15, score: scores.resources,
      evidence: `${Math.round(burn * 100)}% of budget spent against ${Math.round(delivered * 100)}% of scope delivered.` },
  ].map(c => ({ ...c, status: statusOf(c.score) }));
  const aiScore = Math.round(criteria.reduce((s, c) => s + c.score * c.weight, 0) / 100);
  const met = criteria.filter(c => c.status === "met").length;
  const financialMet = criteria[1].status === "met";
  const status = p.status === "completed" ? "approved"
    : input.category !== "Regulatory" && !financialMet && aiScore < 62 ? "deferred"
    : met >= 4 && aiScore >= 75 ? "approved" : "review";
  const stage = status === "approved" ? "Approved — In Mobilization" : status === "deferred" ? "Deferred — Investment Committee" : "Investment Committee — Under Review";
  const vote = (s: string): Vote => s === "met" ? "approve" : s === "partial" ? "defer" : "reject";
  const day = (d: number) => `2026-11-${String(d).padStart(2, "0")}`;
  const stakeholders = [
    { name: "John D. McCallion", role: "EVP & Chief Financial Officer", division: "Enterprise", vote: vote(criteria[1].status), date: day(18),
      comment: financialMet ? `Modeled IRR of ${irrPct.toFixed(1)}% clears the hurdle; track benefits quarterly.` : `Modeled IRR of ${irrPct.toFixed(1)}% is below the 12% hurdle; resubmit with firmer benefits.` },
    { name: "Marlene Debel", role: "EVP & Chief Risk Officer", division: "Enterprise", vote: vote(criteria[3].status), date: day(17),
      comment: criteria[3].status === "met" ? "Control design is adequate for the risk profile." : "Close the open control and regulatory items before full funding." },
    { name: "Bill Pappas", role: "EVP, Global Technology and Operations", division: "Enterprise", vote: vote(criteria[2].status), date: day(16),
      comment: criteria[2].status === "met" ? "Delivery plan and platform dependencies are under control." : `Delivery predictability of ${predictability}% needs a recovery plan before scaling.` },
    { name: input.sponsor.split(" — ")[0], role: input.sponsor.split(" — ")[1] ?? "Executive sponsor", division: divisionName, vote: "approve" as Vote, date: day(19),
      comment: "Priority for the segment; the team is ready to execute the next phase." },
  ];
  const start = new Date(p.start_date).getTime(), end = new Date(p.end_date).getTime();
  const at = (r: number) => new Date(start + (end - start) * r).toISOString().slice(0, 10);
  const phaseNames = ["Discovery & business case validation", "Design & vendor alignment", "Build, integration & testing", "Rollout & benefits tracking"];
  const cuts = [0, 0.15, 0.4, 0.75, 1];
  const pipelineSchedule = phaseNames.map((phase, i) => ({
    phase, plannedStart: at(cuts[i]), plannedEnd: at(cuts[i + 1]),
    confidence: clamp(scores.delivery + 15 - i * 8, 30, 95),
    dependencies: i === 0 ? ["Sponsor confirmation"] : [`${phaseNames[i - 1]} sign-off`],
    resourceConflicts: unhealthy && i === 2 ? ["Engineering capacity shared with other in-flight programs"] : [],
    riskFactors: i === 3 ? ["Adoption pace", "Benefit tracking discipline"] : i === 2 ? ["Integration with existing platforms"] : [],
  }));
  const m = 1e6, capex = investment * 0.62, impl = investment * 0.23, change = investment * 0.05, contingency = investment * 0.1;
  const row = (category: string, total: number, capexShare: number) => ({
    category, capex: Math.round(total * capexShare * m), opex: Math.round(total * (1 - capexShare) * m),
    year1: Math.round(total * 0.5 * m), year2: Math.round(total * 0.35 * m), year3: Math.round(total * 0.15 * m),
  });
  return {
    id: `${C}-bc-${input.slug}`, name: p.name,
    description: `${p.description.split("\nBasis:")[0]}\n\nFinancials, scores and votes are modeled planning estimates for demonstration, derived from the linked project's budget and delivery data; they are not MetLife-reported.`,
    category: input.category, status, riskLevel: null as string | null,
    investment: money(investment), expectedRoi: `${Math.round(f.roi * 100)}%`, npv: money(f.npv), irr: `${irrPct.toFixed(1)}%`,
    paybackPeriod: f.payback == null ? "Beyond 5 years" : `${f.payback} months`, aiScore: String(aiScore), score: aiScore,
    goNoGoScore: criterionScore(criteria)!, strategicAlignment: scores.strategic, governanceStage: stage,
    sponsor: input.sponsor, healthFlags: [MODELED],
    benefitCategories: input.benefits.map(([label, type, share]) => ({ label, type, value: Math.round(f.threeYear * share * m) })),
    investmentBreakdown: [row(`${p.name} — platform and technology`, capex, 0.8), row("Implementation and integration", impl, 0.6),
      row("Training and change management", change, 0.2), row("Contingency (10%)", contingency, 1)],
    goNoGoCriteria: criteria, stakeholderFeedback: stakeholders, pipelineSchedule,
    aiRecommendations: input.recommendations.map(([type, text, impact]) => ({ type, text, impact })),
    linkedProjects: [p.name, ...related], regulatoryImpact: input.regulatoryImpact, competitiveContext: input.competitiveContext,
    nextMilestone: input.nextMilestone, source: `modeled-case: ${basis === "reported" ? "reported initiative" : "modeled proposal"}`,
    financials: { capitalex: (capex).toFixed(1), opex: (impl + change).toFixed(1), contingency: contingency.toFixed(1),
      npv: f.npv.toFixed(1), irr: `${Math.round(irrPct)}%`, payback: f.payback == null ? "60+" : String(f.payback) },
  };
}

type KpiSpec = { slug: string; name: string; category: string; unit: string; baseline: string; current: string; target: string;
  direction: "higher" | "lower"; frequency: string; note: string };

/** One modeled operating KPI per project, chosen so each reflects that project's purpose. */
export const METLIFE_PROJECT_KPIS: KpiSpec[] = [
  { slug: "ai-powered-claims-intelligence-platform", name: "Straight-through claim decision rate", category: "Operational", unit: "%", baseline: "22", current: "38", target: "45", direction: "higher", frequency: "weekly", note: "Share of eligible life and supplemental-health claims decided without manual handling." },
  { slug: "disability-and-leave-management-solutions-expansion", name: "State paid-leave programs live on platform", category: "Delivery", unit: "programs", baseline: "0", current: "3", target: "8", direction: "higher", frequency: "monthly", note: "State paid family and medical leave programs administered on the new rules engine." },
  { slug: "group-benefits-digital-platform-modernization", name: "Voluntary product enrollment rate at renewal", category: "Customer", unit: "%", baseline: "31", current: "36.4", target: "36", direction: "higher", frequency: "quarterly", note: "Eligible employees electing at least one voluntary product at renewal." },
  { slug: "enterprise-data-and-analytics-cloud-migration", name: "Servicing transactions automated end to end", category: "Operational", unit: "%", baseline: "18", current: "27", target: "40", direction: "higher", frequency: "monthly", note: "High-volume servicing transactions completed without manual touch." },
  { slug: "retirement-income-solutions-expansion", name: "Days from bid award to first annuity payment", category: "Operational", unit: "days", baseline: "120", current: "84", target: "90", direction: "lower", frequency: "per transaction", note: "Elapsed days for pension risk transfer onboarding." },
  { slug: "group-variable-universal-life-gvul-digital-distribution", name: "Chariot Re quarterly settlements delivered on time", category: "Governance / Compliance", unit: "%", baseline: "100", current: "100", target: "100", direction: "higher", frequency: "quarterly", note: "Funds-withheld settlement and reporting packs delivered by the agreed date." },
  { slug: "customer-experience-portal-unification", name: "Longevity cedant onboarding cycle time", category: "Operational", unit: "weeks", baseline: "14", current: "8", target: "8", direction: "lower", frequency: "per transaction", note: "Weeks from signed longevity swap to first settlement." },
  { slug: "metlife-investment-management-capability-build", name: "PineBridge portfolios migrated to MIM platform", category: "Delivery", unit: "%", baseline: "0", current: "50", target: "60", direction: "higher", frequency: "monthly", note: "Share of PineBridge portfolios running on the consolidated investment platform." },
  { slug: "metlife-insurance-platform-modernization", name: "Talcott accounts reconciled each month", category: "Governance / Compliance", unit: "%", baseline: "0", current: "97.5", target: "100", direction: "higher", frequency: "monthly", note: "Transferred variable annuity accounts fully reconciled at month end." },
  { slug: "pet-insurance-product-launch", name: "NexCore venture capital deployed vs plan", category: "Financial / FinOps", unit: "%", baseline: "0", current: "38", target: "70", direction: "higher", frequency: "quarterly", note: "Committed senior-housing venture capital deployed against the plan to date." },
  { slug: "asia-market-growth-initiative", name: "Japan agency productivity", category: "Operational", unit: "policies per agent per month", baseline: "2.1", current: "2.0", target: "2.4", direction: "higher", frequency: "monthly", note: "New policies per active agent per month." },
  { slug: "sustainability-and-esg-reporting-program", name: "Eligible policyholders enrolled in care-support concierge", category: "OCM / Adoption", unit: "%", baseline: "0", current: "4.2", target: "10", direction: "higher", frequency: "monthly", note: "Adoption of the AI concierge launched in November 2026." },
  { slug: "asia-japan-usd-policy-reinsurance", name: "Japan USD policy records reconciled for transfer", category: "Governance / Compliance", unit: "%", baseline: "0", current: "88", target: "99.5", direction: "higher", frequency: "weekly", note: "Policy records matched between MetLife Japan and Chariot Re reporting." },
  { slug: "latam-market-penetration-program", name: "13-month persistency", category: "Customer", unit: "%", baseline: "82.0", current: "84.1", target: "85", direction: "higher", frequency: "quarterly", note: "Policies still in force 13 months after issue, Mexico and Chile." },
  { slug: "latam-chile-pension-reform-readiness", name: "Bidding-readiness workstreams complete", category: "Delivery", unit: "%", baseline: "0", current: "35", target: "50", direction: "higher", frequency: "monthly", note: "Readiness workstreams complete ahead of 2027 account bidding." },
  { slug: "latam-earnings-resilience-review", name: "Countries with documented sensitivity actions", category: "Risk", unit: "countries", baseline: "0", current: "0", target: "4", direction: "higher", frequency: "quarterly", note: "Major Latin America countries with approved currency and equity actions." },
  { slug: "emea-regulatory-compliance-transformation", name: "In-scope AI systems classified and documented", category: "Governance / Compliance", unit: "%", baseline: "0", current: "52", target: "100", direction: "higher", frequency: "monthly", note: "EMEA AI systems with EU AI Act risk classification and technical documentation." },
  { slug: "emea-embedded-credit-insurance", name: "Partner enrollment API availability", category: "Operational", unit: "%", baseline: "99.0", current: "99.2", target: "99.5", direction: "higher", frequency: "weekly", note: "Availability of the point-of-sale enrollment API used by Souhoola." },
  { slug: "emea-volume-growth-program", name: "EMEA total adjusted revenue growth", category: "Financial / FinOps", unit: "%", baseline: "0", current: "14.1", target: "10", direction: "higher", frequency: "quarterly", note: "3Q26 vs 3Q25 growth computed from reported total adjusted revenues ($905M vs $793M)." },
];

type ServiceSpec = { id: string; slug: string; name: string; project: string; tier: string; domain: string; owner: string; region: string;
  status: "healthy" | "degraded" | "down"; latencyMs: number; errorRate: number; availability: number; description: string };

export const METLIFE_SERVICES: ServiceSpec[] = [
  { id: "83c4a537-cc31-49ad-8a06-97db8033b78b", slug: "gb-claims-triage", name: "Group Benefits Claims Intake & AI Triage", project: "ai-powered-claims-intelligence-platform", tier: "tier-0", domain: "claims", owner: "Group Benefits Claims Operations", region: "us-east-1", status: "degraded", latencyMs: 450, errorRate: 0.0008, availability: 0.9995, description: "Digital claim intake and AI triage for life, disability and supplemental-health claims; adverse decisions go to human adjudicators." },
  { id: "ea8a6e37-2070-4416-8bac-8b05bfb0a13d", slug: "disability-leave-case-mgmt", name: "Disability & Paid Leave Case Management", project: "disability-and-leave-management-solutions-expansion", tier: "tier-1", domain: "absence", owner: "Absence & Disability Operations", region: "us-east-1", status: "degraded", latencyMs: 300, errorRate: 0.0007, availability: 0.9996, description: "Employer and employee leave and disability cases, including the state paid-leave rules engine." },
  { id: "e8b50e1d-60ba-4ad1-a373-63fbae8d6771", slug: "prt-onboarding-platform", name: "PRT Bid Pricing & Annuitant Onboarding", project: "retirement-income-solutions-expansion", tier: "tier-0", domain: "retirement", owner: "Retirement & Income Solutions Technology", region: "us-east-1", status: "healthy", latencyMs: 500, errorRate: 0.0003, availability: 0.9999, description: "Pension risk transfer pricing, plan-sponsor census ingestion and annuitant set-up." },
  { id: "2f6be74a-b271-4950-a619-a2ca427d4585", slug: "mim-investment-platform", name: "MIM Investment Platform (PineBridge consolidation)", project: "metlife-investment-management-capability-build", tier: "tier-0", domain: "investments", owner: "MIM Investment Operations", region: "us-east-1", status: "degraded", latencyMs: 800, errorRate: 0.0005, availability: 0.9998, description: "Order management, positions and client reporting for MIM, absorbing PineBridge portfolios in migration waves." },
  { id: "5948df6e-168b-4056-a2d8-ef9d65491dc1", slug: "japan-agency-policy-issue", name: "Japan Agency Sales & Policy Issue", project: "asia-market-growth-initiative", tier: "tier-1", domain: "asia", owner: "MetLife Japan Technology", region: "ap-northeast-1", status: "healthy", latencyMs: 650, errorRate: 0.0012, availability: 0.9992, description: "Agent sales tools, application and policy issue for MetLife Japan." },
  { id: "7a9692ef-99ee-46b1-b0e2-09d3096aa190", slug: "japan-care-concierge", name: "Japan Care-Support AI Concierge", project: "sustainability-and-esg-reporting-program", tier: "tier-2", domain: "asia", owner: "MetLife Japan Digital", region: "ap-northeast-1", status: "healthy", latencyMs: 1200, errorRate: 0.002, availability: 0.999, description: "24/7 AI chat for family caregivers with escalation to human advisers; policy add-on service." },
  { id: "794f1c5a-a2f6-43ad-b056-b4ec83e6bf24", slug: "emea-ai-model-registry", name: "EMEA AI System Inventory & Model Registry", project: "emea-regulatory-compliance-transformation", tier: "tier-1", domain: "governance", owner: "EMEA Risk & Compliance Technology", region: "eu-west-1", status: "degraded", latencyMs: 900, errorRate: 0.0004, availability: 0.9996, description: "Inventory, risk classification and technical documentation for AI systems in scope of the EU AI Act." },
  { id: "5edc23df-adc4-4ea1-8718-0041a852c78f", slug: "servicing-automation-platform", name: "Servicing Automation & Expense Data Platform", project: "enterprise-data-and-analytics-cloud-migration", tier: "tier-1", domain: "operations", owner: "Global Technology & Operations", region: "us-east-1", status: "healthy", latencyMs: 600, errorRate: 0.0006, availability: 0.9995, description: "Workflow automation for high-volume servicing and the cost data used to track the direct expense ratio." },
];

/** upstream (foundational) → downstream (consumer). */
export const METLIFE_SERVICE_DEPS: Array<[string, string, "critical" | "high" | "medium"]> = [
  ["servicing-automation-platform", "gb-claims-triage", "high"],
  ["servicing-automation-platform", "disability-leave-case-mgmt", "high"],
  ["gb-claims-triage", "disability-leave-case-mgmt", "critical"],
  ["emea-ai-model-registry", "gb-claims-triage", "medium"],
  ["emea-ai-model-registry", "japan-care-concierge", "medium"],
  ["japan-agency-policy-issue", "japan-care-concierge", "high"],
  ["mim-investment-platform", "prt-onboarding-platform", "critical"],
  ["servicing-automation-platform", "prt-onboarding-platform", "medium"],
];

const METLIFE_INCIDENTS = [
  { slug: "gb-claims-triage", severity: "sev2", status: "mitigating", hoursAgo: 30,
    title: "Triage model confidence drift — manual review queue up",
    symptom: "Share of claims routed to manual review rose for two weeks; median decision time increased.",
    rootCause: "Scenario assumption: claim mix shifted toward supplemental-health claims the model saw less often in training." },
  { slug: "disability-leave-case-mgmt", severity: "sev3", status: "open", hoursAgo: 52,
    title: "State paid-leave rules feed failing validation",
    symptom: "Rules for a newly certified state program fail schema validation; affected employer go-lives are on hold.",
    rootCause: "Scenario assumption: contribution-rate table format changed in the state's published file." },
  { slug: "mim-investment-platform", severity: "sev2", status: "open", hoursAgo: 20,
    title: "Position reconciliation breaks after PineBridge migration wave 2",
    symptom: "Open position breaks between PineBridge and MIM books of record for migrated portfolios.",
    rootCause: "Scenario assumption: security master identifiers mapped inconsistently for a subset of Asia credit holdings." },
  { slug: "prt-onboarding-platform", severity: "sev3", status: "resolved", hoursAgo: 340,
    title: "Census-file ingestion backlog during large transfer onboarding",
    symptom: "Plan-sponsor census files queued for hours during a jumbo transfer onboarding window.",
    rootCause: "Scenario assumption: batch ingestion sized for one concurrent transfer." },
];

const METLIFE_GATES = [
  { slug: "emea-ai-model-registry", changeRef: "MODELED-CHANGE-AIACT-DOCS-R3", decision: "block", riskScore: 77,
    signals: [{ name: "Backtest / regression", detail: "Classification output diverges from the approved baseline.", status: "fail", weight: 4 },
      { name: "Sign-off", detail: "Required compliance approver sign-off missing.", status: "fail", weight: 3 }],
    rationale: "Modeled deployment-gate scenario — model documentation release held until regression and sign-off pass." },
  { slug: "mim-investment-platform", changeRef: "MODELED-CHANGE-PINEBRIDGE-WAVE3", decision: "hold", riskScore: 62,
    signals: [{ name: "Open incidents", detail: "Reconciliation breaks from wave 2 are still open.", status: "fail", weight: 3 },
      { name: "Test coverage", detail: "Migration scripts above threshold.", status: "pass", weight: 1 }],
    rationale: "Modeled deployment-gate scenario — wave 3 cutover waits for wave 2 reconciliation breaks to close." },
  { slug: "servicing-automation-platform", changeRef: "MODELED-CHANGE-SERVICING-BOTS-12", decision: "proceed", riskScore: 18,
    signals: [{ name: "Test coverage", detail: "Above the 85% threshold.", status: "pass", weight: 1 },
      { name: "Sign-off", detail: "Operations owner approved.", status: "pass", weight: 3 }],
    rationale: "Modeled deployment-gate scenario — automation release cleared." },
];

const KEEP_CASES = new Set(METLIFE_CASES.map(c => `${METLIFE_CONFIG_ID}-bc-${c.slug}`));

export async function enrichMetlifeOperatingDetail(configId: string, options: { force?: boolean } = {}) {
  if (configId !== METLIFE_CONFIG_ID) throw new Error("MetLife tenant scope is required.");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: [config] } = await client.query("SELECT company_name, grounded_facts FROM white_label_configs WHERE id=$1 FOR UPDATE", [configId]);
    if (!config || config.company_name !== METLIFE_COMPANY_NAME) throw new Error("MetLife identity mismatch.");
    const facts = JSON.parse(config.grounded_facts || "{}");
    if (!options.force && facts.metlifeOperatingDetail?.version === METLIFE_OPERATING_DETAIL_VERSION) {
      await client.query("COMMIT"); return { applied: false };
    }
    const result = { ...await applyCases(client, configId), ...await applyKpis(client, configId), ...await applyAiops(client, configId, facts) };
    facts.metlifeOperatingDetail = { version: METLIFE_OPERATING_DETAIL_VERSION, appliedAt: new Date().toISOString(),
      note: "Business-case financials, KPI targets and AIOps signals are modeled planning data linked to MetLife projects." };
    facts.aiopsCatalogScope = "focused";
    await client.query("UPDATE white_label_configs SET grounded_facts=$2 WHERE id=$1", [configId, JSON.stringify(facts)]);
    await client.query("COMMIT");
    return { applied: true, ...result };
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

async function applyCases(client: PoolClient, C: string) {
  const { rows: projects } = await client.query<ProjectRow & { division_id: string }>(`SELECT * FROM projects WHERE config_id=$1`, [C]);
  const { rows: divisions } = await client.query(`SELECT id, name FROM divisions WHERE config_id=$1`, [C]);
  const { METLIFE_PROJECTS } = await import("../shared/metlifeProfile");
  const removed = await client.query(`DELETE FROM business_cases WHERE config_id=$1 AND NOT (id = ANY($2::text[]))`, [C, [...KEEP_CASES]]);
  let written = 0;
  for (const input of METLIFE_CASES) {
    const p = projects.find(r => r.id === `${C}-${input.slug}`);
    const profile = METLIFE_PROJECTS.find(x => x.slug === input.slug);
    if (!p || !profile) throw new Error(`Missing MetLife project ${input.slug}`);
    const division = divisions.find(d => d.id === p.division_id);
    const related = (input.related ?? []).map(slug => projects.find(r => r.id === `${C}-${slug}`)?.name).filter((n): n is string => !!n);
    const bc = buildCase(C, input, p, related, profile.basis, division?.name ?? "Enterprise");
    const { riskFromProjectHealth } = await import("./whiteLabelEnrichment");
    bc.riskLevel = bc.status === "rejected" ? "high" : riskFromProjectHealth({
      status: p.status, predictability: p.predictability, flowEfficiency: (p as any).flow_efficiency,
      budgetTotal: p.budget_total, budgetSpent: p.budget_spent, scopeDelivered: p.scope_delivered, scopeTotal: p.scope_total,
    } as any);
    const values = [bc.id, C, bc.name, bc.description, bc.category, p.division_id, division?.name ?? null, bc.status, bc.riskLevel,
      bc.investment, bc.expectedRoi, bc.npv, bc.irr, bc.paybackPeriod, bc.aiScore, bc.goNoGoScore, bc.healthFlags,
      bc.competitiveContext, bc.regulatoryImpact, bc.nextMilestone, bc.source, bc.sponsor, bc.score, bc.strategicAlignment, bc.governanceStage,
      JSON.stringify(bc.benefitCategories), JSON.stringify(bc.investmentBreakdown), JSON.stringify(bc.goNoGoCriteria),
      JSON.stringify(bc.stakeholderFeedback), JSON.stringify(bc.pipelineSchedule), JSON.stringify(bc.aiRecommendations), bc.linkedProjects];
    await client.query(`INSERT INTO business_cases (id, config_id, name, description, category, division_id, division_name, status, risk_level,
        investment, expected_roi, npv, irr, payback_period, ai_score, go_no_go_score, health_flags, competitive_context, regulatory_impact,
        next_milestone, source, sponsor, score, strategic_alignment, governance_stage, benefit_categories, investment_breakdown,
        go_no_go_criteria, stakeholder_feedback, pipeline_schedule, ai_recommendations, linked_projects, aiops_llm_estimate)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,NULL)
      ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, description=EXCLUDED.description, category=EXCLUDED.category,
        division_id=EXCLUDED.division_id, division_name=EXCLUDED.division_name, status=EXCLUDED.status, risk_level=EXCLUDED.risk_level,
        investment=EXCLUDED.investment, expected_roi=EXCLUDED.expected_roi, npv=EXCLUDED.npv, irr=EXCLUDED.irr,
        payback_period=EXCLUDED.payback_period, ai_score=EXCLUDED.ai_score, go_no_go_score=EXCLUDED.go_no_go_score,
        health_flags=EXCLUDED.health_flags, competitive_context=EXCLUDED.competitive_context, regulatory_impact=EXCLUDED.regulatory_impact,
        next_milestone=EXCLUDED.next_milestone, source=EXCLUDED.source, sponsor=EXCLUDED.sponsor, score=EXCLUDED.score,
        strategic_alignment=EXCLUDED.strategic_alignment, governance_stage=EXCLUDED.governance_stage,
        benefit_categories=EXCLUDED.benefit_categories, investment_breakdown=EXCLUDED.investment_breakdown,
        go_no_go_criteria=EXCLUDED.go_no_go_criteria, stakeholder_feedback=EXCLUDED.stakeholder_feedback,
        pipeline_schedule=EXCLUDED.pipeline_schedule, ai_recommendations=EXCLUDED.ai_recommendations,
        linked_projects=EXCLUDED.linked_projects, aiops_llm_estimate=NULL
      WHERE business_cases.config_id=EXCLUDED.config_id`, values);
    const fin = bc.financials;
    const upd = await client.query(`UPDATE project_financials SET capitalex=$3, opex=$4, contingency=$5, npv=$6, irr=$7, payback_months=$8
      WHERE project_id=$1 AND config_id=$2`, [p.id, C, fin.capitalex, fin.opex, fin.contingency, fin.npv, fin.irr, fin.payback]);
    if (upd.rowCount === 0) {
      await client.query(`INSERT INTO project_financials (id, project_id, config_id, capitalex, opex, contingency, npv, irr, payback_months, created_at)
        VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, NOW())`, [p.id, C, fin.capitalex, fin.opex, fin.contingency, fin.npv, fin.irr, fin.payback]);
    }
    written++;
  }
  return { businessCasesWritten: written, businessCasesRemoved: removed.rowCount ?? 0 };
}

async function applyKpis(client: PoolClient, C: string) {
  const { rows: projects } = await client.query(`SELECT id, division_id, business_unit_id FROM projects WHERE config_id=$1`, [C]);
  const removed = await client.query(`DELETE FROM kpis WHERE config_id=$1 AND entry_origin='source_fed' AND id LIKE '%-kpi-modeled-completion'`, [C]);
  const rows: Array<Record<string, string | null>> = [];
  const hurdle = (baseline: number) => (baseline * 1.1).toFixed(1);
  const segmentNames: Record<string, string> = {
    "seg-group-benefits": "Group Benefits", "seg-retirement-income": "Retirement and Income Solutions", "seg-asia": "Asia",
    "seg-latin-america": "Latin America", "seg-emea": "EMEA", "seg-metlife-investment-mgmt": "MetLife Investment Management",
  };
  for (const [seg, list] of Object.entries(METLIFE_SEGMENT_KPIS)) {
    const k = list.find(x => x.key === "adj-earnings");
    if (!k) continue;
    rows.push({ id: `${C}-kpi-${seg}-adj-earnings`, projectId: null, businessUnitId: `${C}-${seg}`,
      name: `${segmentNames[seg]} adjusted earnings excl. notable items`, category: "Financial / FinOps", unit: "$M",
      baselineValue: String(k.prior), currentValue: String(k.current), targetValue: hurdle(k.prior), direction: "higher", frequency: "quarterly",
      description: `Reported ${k.period} vs ${k.priorPeriod}. Target is a modeled planning hurdle of +10% on the prior-year quarter, not MetLife guidance.`,
      dataSource: `${cite(k.doc, k.page)} (current and baseline reported; target modeled)`, period: `${k.period} vs ${k.priorPeriod}` });
  }
  const aum = METLIFE_SEGMENT_KPIS["seg-metlife-investment-mgmt"].find(x => x.key === "total-aum")!;
  rows.push(
    { id: `${C}-kpi-direct-expense-ratio`, projectId: null, businessUnitId: null, name: "Direct expense ratio", category: "Financial / FinOps", unit: "%",
      baselineValue: "12.1", currentValue: "11.9", targetValue: "12.1", direction: "lower", frequency: "quarterly",
      description: "Excludes notable items related to direct expenses and PRT. 2026 target 12.1%; 2029 target 11.3%.",
      dataSource: `${cite("call", 8)} (reported actual and target)`, period: "3Q26" },
    { id: `${C}-kpi-adj-earnings-total`, projectId: null, businessUnitId: null, name: "Adjusted earnings excl. total notable items", category: "Financial / FinOps", unit: "$M",
      baselineValue: "1566", currentValue: "1826", targetValue: hurdle(1566), direction: "higher", frequency: "quarterly",
      description: "Reported 3Q26 vs 3Q25. Target is a modeled +10% planning hurdle, not MetLife guidance.",
      dataSource: "MetLife 3Q26 results press release, 4 November 2026 (current and baseline reported; target modeled)", period: "3Q26 vs 3Q25" },
    { id: `${C}-kpi-mim-total-aum`, projectId: null, businessUnitId: `${C}-seg-metlife-investment-mgmt`, name: "MIM total assets under management", category: "Financial / FinOps", unit: "$M",
      baselineValue: String(aum.prior), currentValue: String(aum.current), targetValue: hurdle(aum.prior), direction: "higher", frequency: "quarterly",
      description: "Reported period-end AUM. Target is a modeled +10% planning hurdle, not MetLife guidance.",
      dataSource: `${cite(aum.doc, aum.page)} (current and baseline reported; target modeled)`, period: `${aum.period} vs ${aum.priorPeriod}` },
  );
  for (const k of METLIFE_PROJECT_KPIS) {
    const p = projects.find(r => r.id === `${C}-${k.slug}`);
    if (!p) throw new Error(`Missing MetLife project ${k.slug}`);
    const reportedDerived = k.slug === "emea-volume-growth-program";
    rows.push({ id: `${C}-kpi-${k.slug}`, projectId: p.id, businessUnitId: p.division_id ?? p.business_unit_id, name: k.name, category: k.category, unit: k.unit,
      baselineValue: k.baseline, currentValue: k.current, targetValue: k.target, direction: k.direction, frequency: k.frequency,
      description: `${k.note} ${reportedDerived ? "Current value derived from reported figures; target is modeled." : "Modeled planning measure for demonstration; not a reported actual or sponsor-approved target."}`,
      dataSource: reportedDerived ? `${cite("qfs", 19)} (growth derived; target modeled)` : "Modeled synthetic project measure — not reported actuals.",
      period: "Modeled snapshot, November 2026" });
  }
  for (const r of rows) {
    await client.query(`INSERT INTO kpis (id, config_id, project_id, business_unit_id, name, description, category, current_value, target_value,
        baseline_value, unit, trend, weight, data_source, measurement_frequency, last_measured_date, improvement_direction, reporting_period, entry_origin)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'1',$13,$14,'2026-11-30',$15,$16,'source_fed')
      ON CONFLICT (id) DO UPDATE SET project_id=EXCLUDED.project_id, business_unit_id=EXCLUDED.business_unit_id, name=EXCLUDED.name,
        description=EXCLUDED.description, category=EXCLUDED.category, current_value=EXCLUDED.current_value, target_value=EXCLUDED.target_value,
        baseline_value=EXCLUDED.baseline_value, unit=EXCLUDED.unit, trend=EXCLUDED.trend, data_source=EXCLUDED.data_source,
        measurement_frequency=EXCLUDED.measurement_frequency, improvement_direction=EXCLUDED.improvement_direction,
        reporting_period=EXCLUDED.reporting_period, updated_at=NOW()
      WHERE kpis.config_id=EXCLUDED.config_id AND kpis.entry_origin='source_fed'`,
      [r.id, C, r.projectId, r.businessUnitId, r.name, r.description, r.category, r.currentValue, r.targetValue, r.baselineValue, r.unit,
        Number(r.currentValue) === Number(r.baselineValue) ? "stable" : (Number(r.currentValue) > Number(r.baselineValue)) === (r.direction === "higher") ? "up" : "down",
        r.dataSource, r.frequency, r.direction, r.period]);
  }
  return { kpisWritten: rows.length, genericKpisRemoved: removed.rowCount ?? 0 };
}

async function applyAiops(client: PoolClient, C: string, facts: any) {
  const pid = (slug: string) => `${C}-${slug}`;
  const keepIds = METLIFE_SERVICES.map(s => s.id);
  const { rows: stale } = await client.query(`SELECT id FROM services WHERE config_id=$1 AND NOT (id = ANY($2::text[]))`, [C, keepIds]);
  const staleIds = stale.map(r => r.id as string);
  // Rebuild signals and topology from the focused catalog; old rows referenced removed services or generic text.
  await client.query(`DELETE FROM service_dependencies WHERE config_id=$1`, [C]);
  await client.query(`DELETE FROM incidents WHERE config_id=$1`, [C]);
  await client.query(`DELETE FROM deploy_gates WHERE config_id=$1`, [C]);
  await client.query(`DELETE FROM services WHERE config_id=$1 AND NOT (id = ANY($2::text[]))`, [C, keepIds]);
  for (const s of METLIFE_SERVICES) {
    const slo = { latencyMs: s.latencyMs, errorRate: s.errorRate, availability: s.availability, source: "simulated", observed: false };
    const description = `${s.description} Modeled service for demonstration; SLOs and signals are not observed production telemetry.`;
    await client.query(`INSERT INTO services (id, config_id, name, slug, tier, domain, owner, region, project_id, status, slo, description, created_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NOW())
      ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, slug=EXCLUDED.slug, tier=EXCLUDED.tier, domain=EXCLUDED.domain, owner=EXCLUDED.owner,
        region=EXCLUDED.region, project_id=EXCLUDED.project_id, status=EXCLUDED.status, slo=EXCLUDED.slo, description=EXCLUDED.description
      WHERE services.config_id=EXCLUDED.config_id`,
      [s.id, C, s.name, s.slug, s.tier, s.domain, s.owner, s.region, pid(s.project), s.status, JSON.stringify(slo), description]);
  }
  const bySlug = new Map(METLIFE_SERVICES.map(s => [s.slug, s]));
  for (const [up, down, criticality] of METLIFE_SERVICE_DEPS) {
    await client.query(`INSERT INTO service_dependencies (id, config_id, upstream_id, downstream_id, call_type, criticality, created_at)
      VALUES (gen_random_uuid(), $1, $2, $3, 'sync', $4, NOW())`, [C, bySlug.get(up)!.id, bySlug.get(down)!.id, criticality]);
  }
  const now = Date.now();
  for (const i of METLIFE_INCIDENTS) {
    const s = bySlug.get(i.slug)!;
    const started = new Date(now - i.hoursAgo * 3600_000);
    const timeline = [{ ts: started.toISOString(), actor: "AIOps (simulated)", action: "detected", detail: i.symptom }];
    let resolvedAt: Date | null = null;
    if (i.status === "resolved") {
      resolvedAt = new Date(started.getTime() + 6 * 3600_000);
      timeline.push({ ts: resolvedAt.toISOString(), actor: "AIOps (simulated)", action: "resolved", detail: "Ingestion workers scaled; backlog cleared. Modeled scenario." });
    }
    await client.query(`INSERT INTO incidents (id, config_id, service_id, service_name, title, severity, status, symptom, root_cause, timeline,
        assigned_agents, started_at, resolved_at, created_at) VALUES (gen_random_uuid(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NOW())`,
      [C, s.id, s.name, `MODELED SCENARIO — ${s.name} — ${i.title}`, i.severity, i.status,
        `Synthetic planning signal; not observed production telemetry. ${i.symptom}`, i.rootCause, JSON.stringify(timeline),
        ["sre-on-call", "service-owner"], started, resolvedAt]);
  }
  for (const g of METLIFE_GATES) {
    const s = bySlug.get(g.slug)!;
    await client.query(`INSERT INTO deploy_gates (id, config_id, project_id, service_id, change_ref, decision, risk_score, signals, rationale, evaluated_by, created_at)
      VALUES (gen_random_uuid(), $1,$2,$3,$4,$5,$6,$7,$8,'observability',NOW())`,
      [C, pid(s.project), s.id, g.changeRef, g.decision, g.riskScore, JSON.stringify(g.signals), g.rationale]);
  }
  // SOP text still named retired project names.
  await client.query(`UPDATE sops SET steps = replace(replace(steps::text,
      'MetLife Insurance Platform Modernization and Group Benefits Digital Platform', 'Group Benefits Claims Intake & AI Triage and PRT Annuitant Onboarding'),
      'Enterprise Data and Analytics Cloud Migration and Customer Experience Portal Unification', 'Servicing Automation Platform and Group Benefits claims')::jsonb
    WHERE config_id=$1`, [C]);
  await client.query(`UPDATE alerts SET title='Strategic Plan "New Frontier" Active' WHERE config_id=$1 AND title LIKE 'Strategic Plan "<UNKNOWN>"%'`, [C]);
  // Keep the cached generator catalog aligned so a later reconcile cannot re-add retired services.
  facts.observability = {
    ...(facts.observability ?? {}),
    services: METLIFE_SERVICES.map(s => ({ name: s.name, slug: s.slug, tier: s.tier, owner: s.owner, domain: s.domain, region: s.region,
      description: s.description, slo: { latencyMs: s.latencyMs, errorRate: s.errorRate, availability: s.availability } })),
    dependencies: METLIFE_SERVICE_DEPS.map(([upstreamSlug, downstreamSlug, criticality]) => ({ upstreamSlug, downstreamSlug, criticality })),
  };
  facts.healthSignalsSeededAt = facts.healthSignalsSeededAt ?? new Date().toISOString();
  return { servicesKept: METLIFE_SERVICES.length, servicesRemoved: staleIds.length };
}
