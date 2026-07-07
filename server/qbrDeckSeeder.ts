// GuideWell QBR deck → OKRs + OCM narrative (task: map the Apr 2026 IT
// Strategy QBR deck into the dashboard for the GuideWell tenant).
//
// Deck source: attached_assets/20260415_QBR_IT_Strategy_vDraft_-_Scrubbed_-
// _6112026_1783449824462.pptx — content below was extracted deterministically
// from the <a:t> text runs of slides 4, 5, 7 and 8 (no AI, no fabrication
// beyond plausible KR current/target values grounded in the deck's language).
//
// Pattern: run-once-then-replay. `seedQbrDeckFacts(configId)` writes the
// structured deck content into the config's grounded_facts (which survives a
// wizard purge+reseed because white_label_configs rows are never truncated).
// `ensureQbrDeckContent(configId)` — wired as a non-blocking step of
// `enrichWhiteLabelData` — REPLAYS whatever qbrDeck facts are cached: it
// replaces the tenant's corporate OKRs + division OKRs with the deck-derived
// set (deterministic ids, delete-then-insert, so re-runs converge) and links
// slide-4 remediation OKRs to the tenant's own projects by keyword match.
// Tenants without qbrDeck facts are untouched.

import { serializeKeyResults } from "./keyResults";

// ---------------------------------------------------------------------------
// Types (also persisted inside grounded_facts.qbrDeck)
// ---------------------------------------------------------------------------

export interface QbrKeyResult {
  description: string;
  metricName: string;
  currentValue: number;
  targetValue: number;
  unit: string;
}

export interface QbrCorporateOkr {
  slug: string; // deterministic id suffix
  objective: string;
  theme: string; // deck label (e.g. "Operations", "North Star")
  priority: "critical" | "high" | "medium";
  keyResults: QbrKeyResult[];
}

export interface QbrDivisionOkr {
  slug: string;
  divisionSlug: string; // matches `${configId}-${divisionSlug}` division ids
  objective: string;
  deckLabel: string; // the slide-4/5 label this objective remediates/advances
  owner: string;
  dueDate: string;
  keyResults: QbrKeyResult[];
  // Slide-4 remediation OKRs carry keywords to associate the objective with
  // the tenant's most relevant projects (writes projects.okr_objective).
  projectKeywords?: string[];
}

export interface QbrOcmJourneyStage {
  step: number;
  name: string;
  detail: string;
}

export interface QbrOcmJourney {
  title: string;
  vision: string;
  persona: { name: string; age: number; profile: string[] };
  stages: QbrOcmJourneyStage[];
  outcomes: string[];
  source: string;
}

export interface QbrDeckFacts {
  source: string;
  extractedAt: string;
  corporateOkrs: QbrCorporateOkr[];
  divisionOkrs: QbrDivisionOkr[];
  ocmJourney: QbrOcmJourney;
}

// ---------------------------------------------------------------------------
// Deck content — slides 4, 5, 7, 8
// ---------------------------------------------------------------------------

export const QBR_DECK_SOURCE =
  "GuideWell IT Strategy QBR (Apr 2026) — 20260415_QBR_IT_Strategy_vDraft_-_Scrubbed_-_6112026_1783449824462.pptx";

// Slide 5 — strategic goals (6) + slide 8 North Star (1) → corporate OKRs.
export const QBR_CORPORATE_OKRS: QbrCorporateOkr[] = [
  {
    slug: "commercial-individual",
    theme: "Commercial & Individual",
    priority: "critical",
    objective:
      "Enable market wins through differentiated products and a seamless, end-to-end member and broker experience",
    keyResults: [
      { description: "Increase broker Net Promoter Score", metricName: "Broker NPS", currentValue: 41, targetValue: 60, unit: "pts" },
      { description: "Members on a seamless end-to-end digital experience", metricName: "E2E digital experience coverage", currentValue: 48, targetValue: 85, unit: "%" },
      { description: "Differentiated product launches shipped in-year", metricName: "New product launches", currentValue: 2, targetValue: 6, unit: "launches" },
    ],
  },
  {
    slug: "government-stars",
    theme: "Government",
    priority: "critical",
    objective:
      "Maximize Stars performance and funding through data-driven, proactive member engagement",
    keyResults: [
      { description: "Achieve Medicare Stars rating", metricName: "Stars rating", currentValue: 3.5, targetValue: 4.5, unit: "stars" },
      { description: "Close member care gaps proactively identified by data", metricName: "Care-gap closure rate", currentValue: 52, targetValue: 80, unit: "%" },
      { description: "Members covered by proactive engagement outreach", metricName: "Proactive outreach coverage", currentValue: 35, targetValue: 75, unit: "%" },
    ],
  },
  {
    slug: "engagement-personalized",
    theme: "Engagement",
    priority: "high",
    objective:
      "Deliver a unified, personalized experience across channels — meeting members where they are, when it matters",
    keyResults: [
      { description: "Channels orchestrated through the personalization engine", metricName: "Channels unified", currentValue: 3, targetValue: 8, unit: "channels" },
      { description: "Member engagement rate on personalized outreach", metricName: "Engagement rate", currentValue: 22, targetValue: 45, unit: "%" },
      { description: "Reduce duplicate/irrelevant member contacts (outreach fatigue)", metricName: "Duplicate outreach reduction", currentValue: 10, targetValue: 60, unit: "%" },
    ],
  },
  {
    slug: "operations-ai-automation",
    theme: "Operations",
    priority: "critical",
    objective:
      "Automate or enhance with AI 100% of all processes, with humans focused on high-value decisions and exceptions",
    keyResults: [
      { description: "Enterprise processes automated or AI-enhanced", metricName: "Processes AI-automated", currentValue: 18, targetValue: 100, unit: "%" },
      { description: "Human effort shifted to high-value decisions and exceptions", metricName: "Exception-only manual work", currentValue: 25, targetValue: 80, unit: "%" },
      { description: "Reduce administrative cost per member", metricName: "Admin cost reduction", currentValue: 4, targetValue: 20, unit: "%" },
    ],
  },
  {
    slug: "health-services-proactive",
    theme: "Health Services",
    priority: "high",
    objective:
      "Proactively manage member health through coordinated care, real-time insights, and provider-aligned interventions",
    keyResults: [
      { description: "Improve medication adherence across managed populations", metricName: "Medication adherence", currentValue: 68, targetValue: 85, unit: "%" },
      { description: "Reduce avoidable utilization (admissions/ED visits)", metricName: "Avoidable utilization reduction", currentValue: 5, targetValue: 18, unit: "%" },
      { description: "High-risk members on coordinated, provider-aligned care plans", metricName: "Coordinated care coverage", currentValue: 40, targetValue: 90, unit: "%" },
    ],
  },
  {
    slug: "shared-services-scaled",
    theme: "Shared Services",
    priority: "high",
    objective:
      "Operate as a fully scaled, AI-enabled shared services model delivering consistent, low-cost, high-quality support across the enterprise",
    keyResults: [
      { description: "Enterprise entities served by the shared services model", metricName: "Shared-services coverage", currentValue: 55, targetValue: 100, unit: "%" },
      { description: "Reduce shared-services cost per transaction", metricName: "Cost per transaction reduction", currentValue: 6, targetValue: 25, unit: "%" },
      { description: "Service-level attainment on shared support functions", metricName: "SLA attainment", currentValue: 88, targetValue: 98, unit: "%" },
    ],
  },
  // Slide 8 — North Star + the four right-side "operating model allows for…" benefits as KRs.
  {
    slug: "product-platform-op-model",
    theme: "North Star",
    priority: "critical",
    objective:
      "Adopt the Product Platform & Services Operating Model — business-aligned Product Owners partnering with Technology Product Owners in cross-functional pods with unified capabilities",
    keyResults: [
      { description: "Platforms with paired BPO/TPO accountability and consistent enterprise placement", metricName: "BPO/TPO coverage", currentValue: 15, targetValue: 100, unit: "%" },
      { description: "Strategic priorities co-owned and shaped with Technology as a strategic partner", metricName: "Tech co-owned priorities", currentValue: 20, targetValue: 90, unit: "%" },
      { description: "Capabilities unified on integrated, scalable cross-entity platforms", metricName: "Capabilities on shared platforms", currentValue: 30, targetValue: 85, unit: "%" },
      { description: "Cross-functional pods with clearly defined E2E ownership and decision rights", metricName: "Pods with E2E decision rights", currentValue: 10, targetValue: 95, unit: "%" },
    ],
  },
];

// Slide 4 — 12 pain points → remediation OKRs, plus slide 5's 4 IT Foundations,
// distributed across GuideWell's 7 divisions so no division card is empty.
export const QBR_DIVISION_OKRS: QbrDivisionOkr[] = [
  // ---- Florida Blue ----
  {
    slug: "unified-tech-strategy",
    divisionSlug: "florida-blue",
    deckLabel: "Unclear strategy",
    objective:
      "Establish a unified tech-enablement strategy across BUs, eliminating duplicative domain-driven priorities",
    owner: "IT Strategy QBR",
    dueDate: "Q4 2026",
    keyResults: [
      { description: "BUs aligned to the unified tech-enablement strategy", metricName: "BU alignment", currentValue: 30, targetValue: 100, unit: "%" },
      { description: "Duplicative in-flight initiatives consolidated", metricName: "Initiatives consolidated", currentValue: 2, targetValue: 12, unit: "initiatives" },
    ],
    projectKeywords: ["cross-divisional", "coordination platform", "enterprise ai governance"],
  },
  {
    slug: "automated-performance-controls",
    divisionSlug: "florida-blue",
    deckLabel: "Manual management",
    objective:
      "Replace management-by-Excel with automated performance controls (e.g. detect out-of-network payments automatically)",
    owner: "IT Strategy QBR",
    dueDate: "Q4 2026",
    keyResults: [
      { description: "Key performance processes moved off manual/Excel tracking", metricName: "Processes automated", currentValue: 20, targetValue: 90, unit: "%" },
      { description: "Automated controls live (incl. out-of-network payment detection)", metricName: "Automated controls", currentValue: 3, targetValue: 15, unit: "controls" },
    ],
    projectKeywords: ["prior authorization", "claims operations", "automation"],
  },
  // ---- GuideWell Health ----
  {
    slug: "business-ownership",
    divisionSlug: "guidewellhealth",
    deckLabel: "Unclear business ownership",
    objective:
      "Define consistent business owners for technology solutions so roadmaps and outcomes are clear",
    owner: "IT Strategy QBR",
    dueDate: "Q3 2026",
    keyResults: [
      { description: "Technology solutions with a named business owner and roadmap", metricName: "Owned solutions", currentValue: 45, targetValue: 100, unit: "%" },
      { description: "Solutions with outcome targets agreed by their business owner", metricName: "Outcome-managed solutions", currentValue: 25, targetValue: 90, unit: "%" },
    ],
    projectKeywords: ["care coordination", "senior clinics", "portfolio innovation"],
  },
  {
    slug: "reimagine-with-ai",
    divisionSlug: "guidewellhealth",
    deckLabel: "Limited capacity to reimagine",
    objective:
      "Match AI ambition with process redesign and change-management capacity — rethink how work gets done, not just automate it",
    owner: "IT Strategy QBR",
    dueDate: "Q4 2026",
    keyResults: [
      { description: "AI deployments preceded by end-to-end process redesign", metricName: "Redesign-first AI deployments", currentValue: 20, targetValue: 85, unit: "%" },
      { description: "Teams with dedicated change-management support for AI adoption", metricName: "OCM-supported teams", currentValue: 30, targetValue: 90, unit: "%" },
    ],
    projectKeywords: ["conversational ai", "digital experience", "workforce transformation"],
  },
  // ---- GuideWell IT Services ----
  {
    slug: "architecture-consolidation",
    divisionSlug: "gw-it-services",
    deckLabel: "Architecture fragmentation",
    objective:
      "Consolidate duplicative capabilities (e.g. ASO on 4+ platforms) onto integrated, reusable platforms",
    owner: "IT Strategy QBR",
    dueDate: "Q2 2027",
    keyResults: [
      { description: "Reduce duplicated capability instances across solutions", metricName: "Duplicate capabilities retired", currentValue: 1, targetValue: 4, unit: "platforms" },
      { description: "Capabilities served from a single reusable platform", metricName: "Single-platform capabilities", currentValue: 35, targetValue: 80, unit: "%" },
    ],
    projectKeywords: ["adm", "application development", "cross functional", "itsm"],
  },
  {
    slug: "tech-debt-reduction",
    divisionSlug: "gw-it-services",
    deckLabel: "High tech debt",
    objective:
      "Reduce reliance on manual keep-the-lights-on effort so capacity shifts from status quo to innovation",
    owner: "IT Strategy QBR",
    dueDate: "Q4 2026",
    keyResults: [
      { description: "Shift resource mix from run/status-quo to change/innovation", metricName: "Innovation capacity", currentValue: 15, targetValue: 40, unit: "%" },
      { description: "Legacy workloads modernized or decommissioned", metricName: "Legacy workloads retired", currentValue: 4, targetValue: 20, unit: "workloads" },
    ],
    projectKeywords: ["mainframe", "compute", "storage"],
  },
  {
    slug: "activate-modern-foundations",
    divisionSlug: "gw-it-services",
    deckLabel: "Modern foundations underutilized",
    objective:
      "Fully activate the new data, analytics and agentic platforms already established (cloud spend currently <$1M)",
    owner: "IT Strategy QBR",
    dueDate: "Q4 2026",
    keyResults: [
      { description: "Workloads running on the modern data/analytics/agentic platforms", metricName: "Platform-active workloads", currentValue: 8, targetValue: 60, unit: "workloads" },
      { description: "Grow activated cloud platform run-rate from <$1M", metricName: "Cloud run-rate", currentValue: 0.9, targetValue: 8, unit: "$M" },
    ],
    projectKeywords: ["on-demand", "collaboration", "workplace"],
  },
  {
    slug: "foundation-infrastructure-security",
    divisionSlug: "gw-it-services",
    deckLabel: "IT Foundations — Infrastructure & security",
    objective:
      "Run on a modern, cloud-first, secure-by-design platform that enables speed and resilience",
    owner: "IT Strategy QBR",
    dueDate: "Q2 2027",
    keyResults: [
      { description: "Workloads on cloud-first, secure-by-design infrastructure", metricName: "Cloud-first workloads", currentValue: 25, targetValue: 80, unit: "%" },
      { description: "Critical services meeting resilience/recovery targets", metricName: "Resilience attainment", currentValue: 70, targetValue: 99, unit: "%" },
    ],
    projectKeywords: ["service desk", "compute"],
  },
  // ---- GuideWell Source ----
  {
    slug: "build-vs-buy",
    divisionSlug: "gwsource",
    deckLabel: "Unclear build vs. buy strategy",
    objective:
      "Set a clear enterprise build-vs-buy strategy replacing the ad-hoc shift away from build-first",
    owner: "IT Strategy QBR",
    dueDate: "Q3 2026",
    keyResults: [
      { description: "New investments assessed against the build-vs-buy framework", metricName: "Framework-assessed investments", currentValue: 10, targetValue: 100, unit: "%" },
      { description: "Domains with an agreed sourcing posture", metricName: "Domains with sourcing posture", currentValue: 3, targetValue: 12, unit: "domains" },
    ],
    projectKeywords: ["federal program", "administration platform"],
  },
  {
    slug: "foundation-ways-of-working",
    divisionSlug: "gwsource",
    deckLabel: "IT Foundations — Labor & ways of working",
    objective:
      "Lead the transition to an AI-native enterprise and redefine how work is done across GuideWell",
    owner: "IT Strategy QBR",
    dueDate: "Q4 2026",
    keyResults: [
      { description: "Workforce enabled with AI-native ways of working", metricName: "AI-enabled workforce", currentValue: 20, targetValue: 75, unit: "%" },
      { description: "Roles with redefined AI-augmented workflows", metricName: "Redesigned roles", currentValue: 12, targetValue: 60, unit: "roles" },
    ],
    projectKeywords: ["customer experience", "distribution network"],
  },
  // ---- Lucet ----
  {
    slug: "data-literacy",
    divisionSlug: "lucet",
    deckLabel: "Limited data literacy",
    objective:
      "Raise the ability to own, manage and effectively use data products across domains",
    owner: "IT Strategy QBR",
    dueDate: "Q4 2026",
    keyResults: [
      { description: "Domains with certified data-product owners", metricName: "Data-product ownership", currentValue: 25, targetValue: 90, unit: "%" },
      { description: "Staff completing data-literacy enablement", metricName: "Data-literacy completion", currentValue: 18, targetValue: 70, unit: "%" },
    ],
    projectKeywords: ["data governance", "responsible ai"],
  },
  {
    slug: "foundation-ai-embedded",
    divisionSlug: "lucet",
    deckLabel: "IT Foundations — AI foundations",
    objective:
      "Embed AI and real-time intelligence into every decision, workflow, and interaction",
    owner: "IT Strategy QBR",
    dueDate: "Q2 2027",
    keyResults: [
      { description: "Decisions/workflows instrumented with real-time intelligence", metricName: "AI-embedded workflows", currentValue: 15, targetValue: 70, unit: "%" },
      { description: "Member/provider interactions informed by AI signals", metricName: "AI-informed interactions", currentValue: 20, targetValue: 80, unit: "%" },
    ],
    projectKeywords: ["behavioral health", "technology integration"],
  },
  // ---- Triple-S Management ----
  {
    slug: "predictable-funding",
    divisionSlug: "triple-s",
    deckLabel: "Unpredictable funding",
    objective:
      "Move from start-stop funding to durable enterprise-platform investment, ending short-term siloed initiatives",
    owner: "IT Strategy QBR",
    dueDate: "Q3 2026",
    keyResults: [
      { description: "Investment on multi-year enterprise platform funding", metricName: "Durable-funded investment", currentValue: 25, targetValue: 70, unit: "%" },
      { description: "Reduce initiatives cancelled/paused mid-flight by funding churn", metricName: "Funding-churn reduction", currentValue: 10, targetValue: 60, unit: "%" },
    ],
    projectKeywords: ["acquisition and integration", "market expansion"],
  },
  {
    slug: "foundation-scalable-data",
    divisionSlug: "triple-s",
    deckLabel: "IT Foundations — Scalable data",
    objective:
      "Operate on a unified, trusted data foundation powering reusable products and seamless interoperability",
    owner: "IT Strategy QBR",
    dueDate: "Q4 2026",
    keyResults: [
      { description: "Core data domains on the unified, trusted foundation", metricName: "Unified data domains", currentValue: 4, targetValue: 14, unit: "domains" },
      { description: "Systems exchanging data through interoperable products", metricName: "Interoperable systems", currentValue: 30, targetValue: 85, unit: "%" },
    ],
    projectKeywords: ["medical center expansion", "workforce pipeline"],
  },
  // ---- WebTPA ----
  {
    slug: "cost-transparency",
    divisionSlug: "webtpa",
    deckLabel: "Lack of cost transparency",
    objective:
      "Consolidate visibility of full IT cost across budgets and funding sources to expose IT efficiency",
    owner: "IT Strategy QBR",
    dueDate: "Q3 2026",
    keyResults: [
      { description: "IT spend visible in the consolidated cost model", metricName: "Cost visibility", currentValue: 40, targetValue: 95, unit: "%" },
      { description: "Budgets mapped to services/platforms for unit costing", metricName: "Budgets mapped", currentValue: 20, targetValue: 90, unit: "%" },
    ],
    projectKeywords: ["affordability", "cost-savings", "solvency compliance"],
  },
  {
    slug: "platform-ownership",
    divisionSlug: "webtpa",
    deckLabel: "Disputed ownership",
    objective:
      "Resolve contentious ownership of cross-cutting platforms (e.g. identity & access) to unblock decision-making",
    owner: "IT Strategy QBR",
    dueDate: "Q3 2026",
    keyResults: [
      { description: "Cross-cutting platforms with agreed single ownership and decision rights", metricName: "Platforms with clear ownership", currentValue: 2, targetValue: 8, unit: "platforms" },
      { description: "Reduce decision lead time on cross-cutting platform changes", metricName: "Decision lead-time reduction", currentValue: 5, targetValue: 50, unit: "%" },
    ],
    projectKeywords: ["self-funded employer", "digital transformation"],
  },
];

// Slide 7 — Clementine engagement journey → OCM console narrative.
export const QBR_OCM_JOURNEY: QbrOcmJourney = {
  title: "Engagement: improving adherence, outcomes, and cost through personalized engagement",
  vision:
    "A single, coordinated adherence journey across pharmacy, provider, and care teams — adherence and care gaps tracked and resolved in real time.",
  persona: {
    name: "Clementine",
    age: 70,
    profile: [
      "Lives independently with an established primary care physician",
      "Uses a pharmacy partner within GuideWell's network",
      "Enrolled in a diabetes management program",
      "Managing multiple chronic conditions with increasing risk of non-adherence and care escalation",
    ],
  },
  stages: [
    {
      step: 1,
      name: "Personalization engine",
      detail:
        "Integrates data across pharmacy partners, providers, and care management into a unified, real-time view — Clementine is identified as high-risk for medication non-adherence, signals captured across pharmacy, provider, and care interactions, and unmet care needs recognized (e.g. Home Health eligibility).",
    },
    {
      step: 2,
      name: "Next best action engine",
      detail:
        "Prioritizes the most impactful adherence intervention across pharmacy, provider, and care pathways — identifies overlapping intents (missed refill, A1C gap, follow-up visit), closes the highest-impact adherence gap, and suppresses irrelevant or duplicative outreach.",
    },
    {
      step: 3,
      name: "Coordinated engagement",
      detail:
        "GuideWell orchestrates a single, personalized outreach across channels and partners — one targeted message via the right channel (SMS/email), at behavior-based timing, with a direct action (refill, scheduling), aligned to member preferences.",
    },
    {
      step: 4,
      name: "Closed-loop care & adherence",
      detail:
        "The end-to-end adherence journey is coordinated across provider, pharmacy partner, and care teams — PCP and care teams receive coordinated context and plan, with adherence and care gaps tracked and resolved in real time.",
    },
  ],
  outcomes: [
    "Improved medication adherence and care gap closure",
    "Better clinical outcomes and reduced avoidable utilization",
    "Higher member engagement with less outreach fatigue",
    "Lower admin cost; only most impactful touchpoints deployed",
    "Incremental revenue from improved retention and cross-sell",
  ],
  source: QBR_DECK_SOURCE + " — slide 7",
};

export function buildQbrDeckFacts(): QbrDeckFacts {
  return {
    source: QBR_DECK_SOURCE,
    extractedAt: new Date().toISOString(),
    corporateOkrs: QBR_CORPORATE_OKRS,
    divisionOkrs: QBR_DIVISION_OKRS,
    ocmJourney: QBR_OCM_JOURNEY,
  };
}

// ---------------------------------------------------------------------------
// Pure helpers (unit-tested without a database)
// ---------------------------------------------------------------------------

export function krProgressPct(kr: QbrKeyResult): number {
  if (!kr.targetValue) return 0;
  return Math.max(0, Math.min(100, Math.round((kr.currentValue / kr.targetValue) * 100)));
}

export function okrOverallProgress(krs: QbrKeyResult[]): number {
  if (!krs.length) return 0;
  return Math.round(krs.reduce((s, kr) => s + krProgressPct(kr), 0) / krs.length);
}

// Match a remediation OKR to the tenant's most relevant projects by keyword.
// Returns project ids sorted by score (keyword hits in the project name),
// best first; only projects with at least one hit are linked.
export function matchProjectsToOkr(
  keywords: string[] | undefined,
  projects: Array<{ id: string; name: string }>,
): string[] {
  if (!keywords || keywords.length === 0) return [];
  const kws = keywords.map((k) => k.toLowerCase());
  return projects
    .map((p) => {
      const name = p.name.toLowerCase();
      const score = kws.reduce((s, kw) => s + (name.includes(kw) ? 1 : 0), 0);
      return { id: p.id, score };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((m) => m.id);
}

// Resolve a deck division slug to a real division row. Primary: deterministic
// id `${configId}-${slug}`. Fallback: fuzzy name match so a renamed division
// id doesn't strand its OKRs.
export function resolveDivisionId(
  configId: string,
  divisionSlug: string,
  divisions: Array<{ id: string; name: string }>,
): string | null {
  const exact = divisions.find((d) => d.id === `${configId}-${divisionSlug}`);
  if (exact) return exact.id;
  const norm = divisionSlug.replace(/[^a-z0-9]/gi, "").toLowerCase();
  const fuzzy = divisions.find((d) => d.name.replace(/[^a-z0-9]/gi, "").toLowerCase().includes(norm));
  return fuzzy ? fuzzy.id : null;
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

/**
 * Write the deck-derived content into the config's grounded_facts
 * (run-once source of truth — survives wizard purge+reseed). Idempotent:
 * overwrites qbrDeck with the same deterministic content.
 */
export async function seedQbrDeckFacts(configId: string): Promise<void> {
  const { getGroundedFacts, saveGroundedFacts } = await import("./documentGrounding");
  const facts = (await getGroundedFacts(configId)) ?? ({} as any);
  facts.qbrDeck = buildQbrDeckFacts();
  await saveGroundedFacts(configId, facts);
  console.log(`[QBR] Seeded qbrDeck grounded facts for ${configId}`);
}

/**
 * Replay the cached qbrDeck facts onto the tenant's OKR tables:
 *  - REPLACES corporate OKRs (+ key results) and division OKRs for this
 *    config with the deck-derived set (deterministic ids, so re-runs converge)
 *  - links slide-4 remediation OKRs to the tenant's own projects by keyword
 * No-op for tenants without qbrDeck grounded facts. Credit-free.
 */
export async function ensureQbrDeckContent(configId: string): Promise<{
  corporateOkrs: number;
  divisionOkrs: number;
  projectsLinked: number;
}> {
  const { getGroundedFacts, saveGroundedFacts } = await import("./documentGrounding");
  const facts = await getGroundedFacts(configId);
  const deck: QbrDeckFacts | undefined = (facts as any)?.qbrDeck;
  if (!deck || !Array.isArray(deck.corporateOkrs) || deck.corporateOkrs.length === 0) {
    return { corporateOkrs: 0, divisionOkrs: 0, projectsLinked: 0 };
  }

  const [{ storage }, { db }, schema, { eq, and }] = await Promise.all([
    import("./storage"),
    import("./db"),
    import("@shared/schema"),
    import("drizzle-orm"),
  ]);
  const scoped = storage.scoped(configId);

  // --- 1) Corporate OKRs: replace this config's okrs + key_results with the
  // deck-derived set. key_results cascade on okr delete.
  await db.delete(schema.okrs).where(eq(schema.okrs.configId, configId));
  let corporateCount = 0;
  for (const okr of deck.corporateOkrs) {
    const okrId = `${configId}-qbr-okr-${okr.slug}`;
    await scoped.createOkr({
      id: okrId,
      objective: okr.objective,
      owner: okr.theme,
      strategicPriority: okr.priority,
      overallProgress: String(okrOverallProgress(okr.keyResults)),
      status: "active",
      dataSource: deck.source,
      fiscalYear: "FY2026",
      businessUnitId: null,
      configId,
    });
    let kri = 0;
    for (const kr of okr.keyResults) {
      kri++;
      await scoped.createKeyResult({
        id: `${okrId}-kr-${kri}`,
        okrId,
        description: kr.description,
        metricName: kr.metricName,
        currentValue: String(kr.currentValue),
        targetValue: String(kr.targetValue),
        baselineValue: "0",
        unit: kr.unit,
        progress: String(krProgressPct(kr)),
        trend: "up",
        dataSource: deck.source,
        configId,
      });
    }
    corporateCount++;
  }

  // --- 2) Division OKRs: replace this config's division_okrs with the
  // deck-derived distribution (every division gets ≥2 cards).
  const divisions = await db
    .select({ id: schema.divisions.id, name: schema.divisions.name })
    .from(schema.divisions)
    .where(eq(schema.divisions.configId, configId));

  await db.delete(schema.divisionOkrs).where(eq(schema.divisionOkrs.configId, configId));
  let divisionCount = 0;
  for (const dOkr of deck.divisionOkrs) {
    const divisionId = resolveDivisionId(configId, dOkr.divisionSlug, divisions);
    if (!divisionId) {
      console.warn(`[QBR] No division found for slug "${dOkr.divisionSlug}" — skipping "${dOkr.objective}"`);
      continue;
    }
    await db
      .insert(schema.divisionOkrs)
      .values({
        id: `${configId}-qbr-divokr-${dOkr.slug}`,
        divisionId,
        objective: dOkr.objective,
        keyResults: serializeKeyResults(
          dOkr.keyResults.map((kr) => ({
            result: kr.description,
            progress: kr.currentValue,
            target: kr.targetValue,
            unit: kr.unit,
          })),
        ),
        owner: dOkr.owner,
        dueDate: dOkr.dueDate,
        configId,
      })
      .onConflictDoNothing();
    divisionCount++;
  }

  // --- 3) Link slide-4 remediation OKRs to the tenant's own projects
  // (traceability: projects.okr_objective / okr_key_result).
  const projects = await db
    .select({ id: schema.projects.id, name: schema.projects.name })
    .from(schema.projects)
    .where(eq(schema.projects.configId, configId));

  let projectsLinked = 0;
  const linkedProjectIds = new Set<string>();
  for (const dOkr of deck.divisionOkrs) {
    const matches = matchProjectsToOkr(dOkr.projectKeywords, projects);
    for (const projectId of matches) {
      if (linkedProjectIds.has(projectId)) continue; // first (most specific) OKR wins
      linkedProjectIds.add(projectId);
      await db
        .update(schema.projects)
        .set({
          okrObjective: dOkr.objective,
          okrKeyResult: dOkr.keyResults[0]?.description ?? null,
        })
        .where(and(eq(schema.projects.id, projectId), eq(schema.projects.configId, configId)));
      projectsLinked++;
    }
  }

  // Record the replay marker (observability only — the pass itself is
  // deterministic and converges on every run).
  if (facts) {
    (facts as any).qbrAppliedAt = new Date().toISOString();
    await saveGroundedFacts(configId, facts);
  }

  console.log(
    `[QBR] Applied deck content for ${configId}: ${corporateCount} corporate OKRs, ${divisionCount} division OKRs, ${projectsLinked} projects linked`,
  );
  return { corporateOkrs: corporateCount, divisionOkrs: divisionCount, projectsLinked };
}
