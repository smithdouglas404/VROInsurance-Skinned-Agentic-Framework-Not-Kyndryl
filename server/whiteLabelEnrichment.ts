/**
 * White-Label Data Enrichment Service
 * ===================================
 * The single service the white-label process calls to make a freshly skinned
 * company come out fully populated and CURRENT. It consolidates two concerns:
 *
 *   1. Date currency — project/milestone dates are recomputed at apply-time so a
 *      new tenant always shows a realistic, in-flight portfolio relative to today
 *      (never a stale year frozen at research time). Exposed as pure helpers used
 *      inline while the wizard inserts projects/milestones.
 *
 *   2. Strategy-fact fallback — when document grounding produced no policies /
 *      capabilities / challenges (e.g. the tenant had no uploaded 10-K), research
 *      them via the documents → Perplexity → Anthropic chain so those tables are
 *      never left empty, without ever fabricating. The attempt is cached so a
 *      re-apply never re-spends research credits.
 *
 * `enrichWhiteLabelData(configId)` is the one entry point: it ensures strategy
 * facts (research fallback) and then applies all grounded facts to the dashboard.
 */
import { generateObject } from "ai";
import { z } from "zod";
import { db } from "./db";
import { whiteLabelConfigs, projects as projectsTable, projectFinancials, valueStreams, milestones, businessCases } from "@shared/schema";
import { and, eq } from "drizzle-orm";
import {
  anthropic,
  GroupStrategySchema,
  emptyGroundedFacts,
  getGroundedFacts,
  saveGroundedFacts,
  applyGroundedFactsToDashboard,
  type GroundedFacts,
  type ProjectRealismOverlay,
} from "./documentGrounding";

export type { GroundedFacts } from "./documentGrounding";

// ---------------------------------------------------------------------------
// 1) Date currency
// ---------------------------------------------------------------------------

// Project start/end dates anchored to the CURRENT date (never a fixed past year)
// and made consistent with the project's status, so a freshly skinned company shows
// a realistic in-flight portfolio: completed projects end in the recent past, active
// ones span "now", delayed/at-risk ones end soon. Spec: datacollection template §11.7-11.8.
export function projectDatesForStatus(status: string): { startDate: Date; endDate: Date } {
  const now = new Date();
  // hour 12 (local noon) keeps `toISOString().split("T")[0]` on the intended
  // calendar day regardless of the server timezone offset.
  const at = (months: number) => new Date(now.getFullYear(), now.getMonth() + months, 1 + Math.floor(Math.random() * 27), 12);
  const rnd = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1));
  switch ((status || "").toLowerCase().trim()) {
    case "completed":
      return { startDate: at(-rnd(24, 32)), endDate: at(-rnd(1, 6)) };
    case "delayed":
      return { startDate: at(-rnd(18, 26)), endDate: at(rnd(1, 5)) };
    case "at-risk":
      return { startDate: at(-rnd(12, 18)), endDate: at(rnd(2, 9)) };
    default: // active / planning / others — span the present
      return { startDate: at(-rnd(4, 15)), endDate: at(rnd(6, 20)) };
  }
}

// Re-projects a milestone's target date from its ORIGINAL project window onto the
// project's recomputed (current) window, preserving the relative position within
// the project so milestones never fall outside the freshly-anchored timeline.
// Falls back to `fallbackFrac` when the original window or target is unusable.
export function remapDateToWindow(
  target: Date | string | null | undefined,
  oldStart: Date,
  oldEnd: Date,
  newStart: Date,
  newEnd: Date,
  fallbackFrac: number,
): Date {
  const newSpan = Math.max(1, newEnd.getTime() - newStart.getTime());
  let frac = fallbackFrac;
  if (target != null) {
    const t = new Date(target).getTime();
    const oldSpan = oldEnd.getTime() - oldStart.getTime();
    if (!Number.isNaN(t) && oldSpan > 0) {
      frac = (t - oldStart.getTime()) / oldSpan;
    }
  }
  frac = Math.min(1, Math.max(0, Number.isFinite(frac) ? frac : 0.5));
  return new Date(newStart.getTime() + newSpan * frac);
}

// Pure predicate: does an OPEN project's window need re-anchoring? An open project
// must never finish in the past. Completed projects are intentionally left alone
// (they SHOULD end in the past). Also catches null/inverted/zero-length windows.
export function needsDateReanchor(
  status: string | null | undefined,
  startDate: Date | string | null | undefined,
  endDate: Date | string | null | undefined,
  now: Date = new Date(),
): boolean {
  if ((status || "").toLowerCase().trim() === "completed") return false;
  const end = endDate ? new Date(endDate) : null;
  if (!end || Number.isNaN(end.getTime())) return true;
  if (end.getTime() < now.getTime()) return true; // open but already finished
  const start = startDate ? new Date(startDate) : null;
  if (start && !Number.isNaN(start.getTime()) && end.getTime() <= start.getTime()) return true;
  return false;
}

// Re-anchor OPEN projects (and their milestones) whose finish date has fallen into
// the past — or that were seeded by a curated path that never went through
// `projectDatesForStatus` — so an in-flight portfolio never shows a stale 2024/2025
// finish date relative to today. Completed projects keep their past dates (correct).
// Credit-free, idempotent (a re-anchored project ends in the future → skipped next
// run), per-`config_id`. Milestones are re-projected onto the fresh window so early
// (completed) phases stay in the past and late phases move forward — never outside.
export async function ensureProjectDateCurrency(
  configId: string,
): Promise<{ projectsReanchored: number; milestonesReanchored: number }> {
  const now = new Date();
  const rows = await db.select().from(projectsTable).where(eq(projectsTable.configId, configId));
  let projectsReanchored = 0;
  let milestonesReanchored = 0;
  for (const p of rows) {
    const status = (p.status || "active").toLowerCase().trim();
    if (status === "completed") continue; // completed projects keep their past dates

    const prevStart = p.startDate ? new Date(p.startDate) : null;
    const prevEnd = p.endDate ? new Date(p.endDate) : null;
    const reanchor = needsDateReanchor(p.status, p.startDate, p.endDate, now);

    let newStart: Date;
    let newEnd: Date;
    if (reanchor) {
      ({ startDate: newStart, endDate: newEnd } = projectDatesForStatus(status));
      await db.update(projectsTable).set({ startDate: newStart, endDate: newEnd })
        .where(and(eq(projectsTable.id, p.id), eq(projectsTable.configId, configId)));
      projectsReanchored++;
    } else {
      // Window is already current — only milestones may be stale.
      if (!prevStart || !prevEnd) continue;
      newStart = prevStart;
      newEnd = prevEnd;
    }

    const ms = await db.select().from(milestones)
      .where(and(eq(milestones.projectId, p.id), eq(milestones.configId, configId)));
    if (!ms.length) continue;

    // When the project window changed, re-project from the OLD window. When it
    // didn't, only act if some milestone now falls outside the window — and map
    // proportionally from the milestone span so relative spacing is preserved.
    const targets = ms
      .map((m) => (m.targetDate ? new Date(m.targetDate).getTime() : NaN))
      .filter((t) => !Number.isNaN(t));
    const outOfWindow = targets.some((t) => t < newStart.getTime() || t > newEnd.getTime());
    if (!reanchor && !outOfWindow) continue;

    const oldStart = reanchor
      ? (prevStart && !Number.isNaN(prevStart.getTime()) ? prevStart : newStart)
      : new Date(targets.length ? Math.min(...targets) : newStart.getTime());
    const oldEnd = reanchor
      ? (prevEnd && !Number.isNaN(prevEnd.getTime()) ? prevEnd : newEnd)
      : new Date(targets.length ? Math.max(...targets) : newEnd.getTime());

    for (let i = 0; i < ms.length; i++) {
      const fallbackFrac = ms.length > 1 ? (i + 1) / (ms.length + 1) : 0.5;
      const remapped = remapDateToWindow(ms[i].targetDate, oldStart, oldEnd, newStart, newEnd, fallbackFrac);
      await db.update(milestones).set({ targetDate: remapped })
        .where(and(eq(milestones.id, ms[i].id), eq(milestones.configId, configId)));
      milestonesReanchored++;
    }
  }
  return { projectsReanchored, milestonesReanchored };
}

// ---------------------------------------------------------------------------
// 2) Strategy-fact research fallback (documents → Perplexity → Anthropic)
// ---------------------------------------------------------------------------

/**
 * Fallback research for the strategy tables (policies / capabilities / challenges)
 * when document grounding produced none. Honors the source chain the user asked
 * for: documents → Perplexity → Anthropic. Perplexity supplies fresh, sourced
 * web context; Anthropic structures it (and, when Perplexity is unavailable,
 * supplies the facts from its own knowledge of the named company).
 *
 * Never fabricates — the prompt instructs the model to return empty arrays for
 * any category it cannot tie to THIS specific company with confidence.
 */
export async function researchStrategyFacts(
  companyName: string,
  industry?: string,
): Promise<{
  policies: GroundedFacts["policies"];
  capabilities: GroundedFacts["capabilities"];
  challenges: GroundedFacts["challenges"];
  source: string;
}> {
  const empty = { policies: [], capabilities: [], challenges: [], source: "none" };

  // Hard off-switch for automated tests / CI: the integration tests run a full
  // applyWhiteLabel for synthetic tenants, which would otherwise fire live
  // Perplexity + Anthropic calls (30s+ timeouts, real credit spend) for junk
  // company names. The caller still records the attempt marker, so behavior is
  // identical to a real empty research result.
  if (process.env.SKIP_STRATEGY_RESEARCH === "1") {
    return empty;
  }

  const ctxLabel = industry ? `${companyName} (${industry})` : companyName;

  // 1) Try Perplexity for fresh, sourced web context.
  let webContext = "";
  let source = "anthropic-knowledge";
  try {
    const { askPerplexityDirect } = await import("./perplexityClient");
    const ppx = await askPerplexityDirect(
      `For ${ctxLabel}, provide three things with specific, sourced facts:
1) REGULATORY FRAMEWORKS & POLICIES the company is subject to (e.g. IFRS 17, Solvency II, GDPR, SOX, NAIC model laws). For each: the framework name, the regulator/provider, and what it governs.
2) STRATEGIC CAPABILITIES, PLATFORMS or PROGRAMS the company has built or is building (digital platforms, data/AI capabilities, transformation programs). For each: name, a short description, and the owner/team if known.
3) KEY BUSINESS CHALLENGES the company faces. For each: the problem, the solution/approach the company is taking, and any target metric.`
    );
    if (ppx?.content) {
      webContext = ppx.content;
      source = "perplexity";
      console.log(`[StrategyResearch] Perplexity returned ${webContext.length} chars for ${companyName}`);
    } else {
      console.log(`[StrategyResearch] Perplexity unavailable for ${companyName} — falling back to Anthropic knowledge`);
    }
  } catch (e: any) {
    console.warn(`[StrategyResearch] Perplexity call failed for ${companyName}: ${e.message} — falling back to Anthropic knowledge`);
  }

  // 2) Structure with Anthropic (Haiku → Sonnet). With no web context the model
  //    uses its own knowledge of the named company.
  const system = `You are a corporate strategy analyst. Produce ONLY real, well-established facts about the named company. ${
    webContext
      ? "Use the supplied research as your primary source."
      : "Use your own knowledge of this specific company."
  } Never invent regulatory frameworks, capabilities, or challenges you are not confident apply to THIS company. If you genuinely cannot identify real items for a category, return an empty array for it.`;
  const prompt = `Company: ${ctxLabel}
${webContext ? `\nRESEARCH CONTEXT:\n${webContext}\n` : ""}
Extract the company's regulatory policies, strategic capabilities, and key business challenges as structured data.`;

  for (const model of ["claude-haiku-4-5", "claude-sonnet-4-5"]) {
    try {
      const { object } = await generateObject({
        model: anthropic(model),
        schema: GroupStrategySchema,
        system,
        prompt,
        maxOutputTokens: 4000,
      });
      const policies = (object.policies ?? []).flatMap(row => {
        const name = row.name.trim();
        if (!name) return [];
        return [{
          name,
          ...(row.provider.trim() ? { provider: row.provider.trim() } : {}),
          ...(row.description.trim() ? { description: row.description.trim() } : {}),
          ...(row.sourceText.trim() ? { sourceText: row.sourceText.trim() } : {}),
        }];
      });
      const capabilities = (object.capabilities ?? []).flatMap(row => {
        const name = row.name.trim();
        if (!name) return [];
        return [{
          name,
          ...(row.description.trim() ? { description: row.description.trim() } : {}),
          ...(row.owner.trim() ? { owner: row.owner.trim() } : {}),
          ...(row.type.trim() ? { type: row.type.trim() } : {}),
          ...(row.status.trim() ? { status: row.status.trim() } : {}),
        }];
      });
      const challenges = (object.challenges ?? []).flatMap(row => {
        const title = row.title.trim();
        const problem = row.problem.trim();
        if (!title || !problem) return [];
        return [{
          title,
          problem,
          solution: row.solution.trim(),
          ...(row.mechanism.trim() ? { mechanism: row.mechanism.trim() } : {}),
          ...(row.metrics.trim() ? { metrics: row.metrics.trim() } : {}),
          ...(row.themes.trim() ? { themes: row.themes.trim() } : {}),
        }];
      });
      console.log(
        `[StrategyResearch] ${companyName}: ${policies.length} policies, ${capabilities.length} capabilities, ${challenges.length} challenges (source=${source}, model=${model})`,
      );
      return { policies, capabilities, challenges, source };
    } catch (e: any) {
      console.warn(`[StrategyResearch] ${model} extraction failed for ${companyName}: ${e.message}`);
    }
  }
  return empty;
}

/**
 * Decide whether to run the Perplexity→Anthropic strategy-fact fallback.
 * Pure so it can be unit-tested without network/DB. We research only when there
 * are no strategy facts AND no prior attempt marker — the marker (set even on an
 * empty result) is what prevents re-spending research credits on every re-apply.
 */
export function shouldResearchStrategy(facts: GroundedFacts | null): boolean {
  if (facts?.strategyResearchedAt) return false;
  if (!facts) return true;
  const has =
    (facts.policies?.length ?? 0) > 0 ||
    (facts.capabilities?.length ?? 0) > 0 ||
    (facts.challenges?.length ?? 0) > 0;
  return !has;
}

/**
 * Run the strategy-fact fallback (if needed) and persist the result back into
 * grounded_facts. The attempt is always recorded with a `strategyResearchedAt`
 * marker — even when the research came back empty — so a later re-apply never
 * re-spends research credits. A future document upload rebuilds grounded_facts
 * and clears the marker, re-enabling the fallback as an intentional retry.
 */
async function ensureStrategyFacts(configId: string): Promise<void> {
  const facts = await getGroundedFacts(configId);
  if (!shouldResearchStrategy(facts)) return;

  const cfgRows = await db
    .select({ companyName: whiteLabelConfigs.companyName, industry: whiteLabelConfigs.industry })
    .from(whiteLabelConfigs)
    .where(eq(whiteLabelConfigs.id, configId));
  const companyName = cfgRows[0]?.companyName;
  if (!companyName) return;

  const researched = await researchStrategyFacts(companyName, cfgRows[0]?.industry ?? undefined);
  const base = facts ?? emptyGroundedFacts();
  const found =
    researched.policies.length || researched.capabilities.length || researched.challenges.length;
  const merged: GroundedFacts = {
    ...base,
    policies: researched.policies.length ? researched.policies : base.policies,
    capabilities: researched.capabilities.length ? researched.capabilities : base.capabilities,
    challenges: researched.challenges.length ? researched.challenges : base.challenges,
    source: found && base.source ? `${base.source}+${researched.source}` : found ? researched.source : base.source,
    strategyResearchedAt: new Date().toISOString(),
  };
  // Always persist — even an empty result records the attempt so re-applies
  // don't re-query the research APIs.
  await saveGroundedFacts(configId, merged);
  console.log(
    found
      ? `[Enrichment] Filled strategy facts via ${researched.source} research for "${companyName}" (no document grounding)`
      : `[Enrichment] Strategy research returned nothing for "${companyName}" — marked attempted to avoid re-spending credits`,
  );
}

// ---------------------------------------------------------------------------
// 3) Project realism (run-once, then replay) — make the numbers look real
// ---------------------------------------------------------------------------
//
// The wizard seeds every project's budgets / ROI / scope / velocity / OKR
// progress from a deterministic name-hash, so across a portfolio the numbers
// can look synthetic. This pass asks Anthropic to project realistic,
// internally-consistent figures for ALL of a tenant's projects, then writes
// them back. It is CREDIT-SAFE: the overlay is cached in grounded_facts keyed
// by project name and replayed on every re-apply (which purges + reseeds the
// projects), so Anthropic is called once per tenant, not on every apply.

const normalizeName = (s: string): string =>
  (s || "").toLowerCase().replace(/\s+/g, " ").trim();

const parseNum = (v: unknown, fallback: number): number => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const n = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : fallback;
};

const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * Decide whether to run the live Anthropic realism pass. Pure so it can be
 * unit-tested without network/DB. We run only when no prior attempt marker
 * exists — the marker (set once the pass completes) is what flips later
 * re-applies into the cheap replay path.
 */
export function shouldEnrichProjects(facts: GroundedFacts | null): boolean {
  return !facts?.projectsEnrichedAt;
}

/** A project's current numeric metrics, normalized to plain numbers. */
export interface ProjectMetricSnapshot {
  budgetTotalM: number;
  budgetSpentM: number;
  scopeTotal: number;
  scopeDelivered: number;
  expectedRoiPct: number;
  realizedRoiPct: number;
  okrProgressPct: number;
  velocity: number;
  predictabilityPct: number;
  flowEfficiencyPct: number;
  strategicAlignment: number;
}

/**
 * Merge an AI realism overlay onto a project's existing metrics into a single
 * INTERNALLY-CONSISTENT set of absolute values. Pure + unit-tested. Rules:
 *  - keep the existing value whenever the overlay omits a field (non-destructive),
 *  - budget spent never exceeds budget total; scope delivered never exceeds scope total,
 *  - realized ROI never exceeds expected ROI for a project that isn't completed,
 *  - all percentages clamp to 0..100.
 */
export function reconcileProjectMetrics(
  existing: ProjectMetricSnapshot,
  overlay: ProjectRealismOverlay,
  status: string,
): ProjectMetricSnapshot {
  const clampPct = (v: number) => Math.min(100, Math.max(0, v));
  const s = (status || "").toLowerCase().trim();

  const budgetTotalM = Math.max(0.1, parseNum(overlay.budgetTotalM, existing.budgetTotalM));
  const spentPct =
    overlay.budgetSpentPct != null
      ? clampPct(overlay.budgetSpentPct)
      : clampPct((existing.budgetSpentM / Math.max(0.1, existing.budgetTotalM)) * 100);
  const budgetSpentM = Math.min(budgetTotalM, (budgetTotalM * spentPct) / 100);

  const scopeTotal = Math.max(1, Math.round(parseNum(overlay.scopeTotal, existing.scopeTotal)));
  const deliveredPct =
    overlay.scopeDeliveredPct != null
      ? clampPct(overlay.scopeDeliveredPct)
      : clampPct((existing.scopeDelivered / Math.max(1, existing.scopeTotal)) * 100);
  const scopeDelivered = Math.min(scopeTotal, Math.round((scopeTotal * deliveredPct) / 100));

  const expectedRoiPct = parseNum(overlay.expectedRoiPct, existing.expectedRoiPct);
  let realizedRoiPct = parseNum(overlay.realizedRoiPct, existing.realizedRoiPct);
  realizedRoiPct = Math.max(0, realizedRoiPct);
  // realized shouldn't run away from expected; only a completed project may
  // slightly exceed its forecast.
  realizedRoiPct = Math.min(realizedRoiPct, s === "completed" ? expectedRoiPct * 1.2 : expectedRoiPct);

  return {
    budgetTotalM: round1(budgetTotalM),
    budgetSpentM: round1(budgetSpentM),
    scopeTotal,
    scopeDelivered,
    expectedRoiPct: round1(expectedRoiPct),
    realizedRoiPct: round1(realizedRoiPct),
    okrProgressPct: Math.round(clampPct(parseNum(overlay.okrProgressPct, existing.okrProgressPct))),
    velocity: Math.max(1, Math.round(parseNum(overlay.velocity, existing.velocity))),
    predictabilityPct: Math.round(clampPct(parseNum(overlay.predictabilityPct, existing.predictabilityPct))),
    flowEfficiencyPct: Math.round(clampPct(parseNum(overlay.flowEfficiencyPct, existing.flowEfficiencyPct))),
    strategicAlignment: Math.round(clampPct(parseNum(overlay.strategicAlignment, existing.strategicAlignment))),
  };
}

// NOTE: every field is REQUIRED (no `.optional()`). The AI-integration gateway
// rejects schemas with many optional fields ("Schema is too complex" — optionals
// become anyOf unions in the generated JSON schema and blow the gateway's
// complexity budget). Required fields keep the schema flat so the gateway accepts
// it. The model still echoes good incoming values (per the system prompt) and the
// downstream `reconcileProjectMetrics` merge clamps/validates every value, so a
// fully-populated overlay stays non-destructive.
const RealismItemSchema = z.object({
  name: z.string(),
  budgetTotalM: z.number(),
  budgetSpentPct: z.number(),
  expectedRoiPct: z.number(),
  realizedRoiPct: z.number(),
  npvM: z.number(),
  irrPct: z.number(),
  paybackMonths: z.number(),
  scopeTotal: z.number(),
  scopeDeliveredPct: z.number(),
  velocity: z.number(),
  predictabilityPct: z.number(),
  flowEfficiencyPct: z.number(),
  strategicAlignment: z.number(),
  priority: z.enum(["critical", "high", "medium", "low"]),
  okrObjective: z.string(),
  okrKeyResult: z.string(),
  okrProgressPct: z.number(),
});
const RealismBatchSchema = z.object({ projects: z.array(RealismItemSchema) });

/** Compact view of a project sent to Anthropic for realism scoring. */
interface ProjectContext {
  name: string;
  status: string;
  priority?: string | null;
  division?: string | null;
  durationMonths: number;
  current: ProjectMetricSnapshot;
}

/**
 * Pure: the realism pass may persist its marker + cached overlay ONLY when no
 * batch errored. All-or-nothing so a transient Anthropic failure/timeout leaves
 * the tenant unmarked and the next apply retries, instead of caching empty/partial
 * data and permanently skipping the pass. Unit-tested.
 */
export function shouldPersistRealism(anyBatchFailed: boolean): boolean {
  return !anyBatchFailed;
}

/**
 * Ask Anthropic to project realistic, internally-consistent numbers for a batch
 * of projects. Returns `{ items, ok }`: `ok` is false only when BOTH models
 * errored (transient failure → caller must not mark the tenant enriched). An
 * empty `items` with `ok: true` is a legitimate "model adjusted nothing" result.
 * Honors the "keep good values" rule — the model echoes plausible current values
 * and only adjusts missing/implausible ones. Never invents project names.
 */
async function researchProjectRealism(
  companyName: string,
  industry: string | undefined,
  batch: ProjectContext[],
): Promise<{ items: z.infer<typeof RealismItemSchema>[]; ok: boolean }> {
  const ctxLabel = industry ? `${companyName} (${industry})` : companyName;
  const system = `You are a transformation portfolio finance analyst. For each project you are given its current numbers; produce REALISTIC, internally-consistent figures so the portfolio reads like a real company's. Rules:
- Keep a current value when it is already plausible; only change values that are missing, zero, or unrealistic for a project of this scope and status.
- Budgets (budgetTotalM, npvM) are in millions of the company's reporting currency. Express ROI/IRR/percentages as plain numbers (e.g. 18.5 means 18.5%).
- Keep numbers consistent: spent tracks status/progress, realized ROI does not exceed expected for in-flight work, OKR progress tracks delivery, completed projects are near fully delivered and spent.
- flowEfficiencyPct is SAFe flow efficiency (active work time ÷ total lead time) as a plain percentage; realistic enterprise programs land roughly 25–65% and should vary by project health (red/at-risk lower, healthy higher).
- priority must reflect a REALISTIC portfolio mix — NOT everything "critical". In a real transformation portfolio only a minority of initiatives are truly business-critical or must-do regulatory (roughly 15–25% "critical"); most are "high" or "medium" priority, and some lower-stakes efforts are "low". Choose each project's priority from its strategic weight, scope and status (regulatory/solvency, core-platform and flagship growth bets skew higher; efficiency/optimization and localized efforts skew lower). Do NOT mark the whole portfolio critical.
- Echo each project's name EXACTLY as given. Never invent projects.`;
  const prompt = `Company: ${ctxLabel}
Projects (current numbers):
${batch
  .map(
    (p, i) =>
      `${i + 1}. "${p.name}" — status=${p.status}, priority=${p.priority ?? "n/a"}, division=${p.division ?? "n/a"}, ~${p.durationMonths}mo; budgetTotalM=${p.current.budgetTotalM}, budgetSpentM=${p.current.budgetSpentM}, scopeTotal=${p.current.scopeTotal}, scopeDelivered=${p.current.scopeDelivered}, expectedRoiPct=${p.current.expectedRoiPct}, realizedRoiPct=${p.current.realizedRoiPct}, okrProgressPct=${p.current.okrProgressPct}, velocity=${p.current.velocity}, flowEfficiencyPct=${p.current.flowEfficiencyPct}`,
  )
  .join("\n")}

Return realistic numbers for every project, a realistic priority (critical/high/medium/low — see the mix rule, do not mark them all critical), plus a crisp okrObjective and okrKeyResult (a measurable target) for each.`;

  for (const model of ["claude-haiku-4-5", "claude-sonnet-4-5"]) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 120_000);
    try {
      const { object } = await generateObject({
        model: anthropic(model),
        schema: RealismBatchSchema,
        system,
        prompt,
        maxOutputTokens: 6000,
        abortSignal: controller.signal,
      });
      return { items: object.projects ?? [], ok: true };
    } catch (e: any) {
      console.warn(`[Realism] ${model} batch failed for ${companyName}: ${e.message}`);
    } finally {
      clearTimeout(timer);
    }
  }
  return { items: [], ok: false };
}

/**
 * Write a cached realism overlay onto the tenant's CURRENT project rows (matched
 * by normalized name) + their financials. Used by both the first live pass and
 * every cheap re-apply replay. Returns the number of projects updated.
 */
async function applyRealismOverlay(
  configId: string,
  rows: Array<typeof projectsTable.$inferSelect>,
  overlayMap: Record<string, ProjectRealismOverlay>,
): Promise<number> {
  let count = 0;
  for (const p of rows) {
    const ov = overlayMap[normalizeName(p.name)];
    if (!ov) continue;
    const existing: ProjectMetricSnapshot = {
      budgetTotalM: parseNum(p.budgetTotal, 10),
      budgetSpentM: parseNum(p.budgetSpent, 0),
      scopeTotal: p.scopeTotal ?? 20,
      scopeDelivered: p.scopeDelivered ?? 0,
      expectedRoiPct: parseNum(p.expectedRoi, 15),
      realizedRoiPct: parseNum(p.roiValue, 0),
      okrProgressPct: p.okrProgress ?? 0,
      velocity: parseNum(p.velocity, 10),
      predictabilityPct: parseNum(p.predictability, 80),
      flowEfficiencyPct: parseNum(p.flowEfficiency, 40),
      strategicAlignment: p.strategicAlignment ?? 70,
    };
    const m = reconcileProjectMetrics(existing, ov, p.status ?? "active");
    // The realism pass may enrich delivery telemetry, but returns, valuations,
    // and owner/source financial inputs are never inferred from a project
    // budget. Preserve whatever is already stored without writing its overlay.
    const hasFinancialOkrTarget = /\b(?:roi|npv|irr|payback|revenue|savings|benefit)\b/i.test(
      ov.okrKeyResult ?? "",
    );
    await db
      .update(projectsTable)
      .set({
        budgetTotal: String(m.budgetTotalM),
        budgetSpent: String(m.budgetSpentM),
        scopeTotal: m.scopeTotal,
        scopeDelivered: m.scopeDelivered,
        okrProgress: m.okrProgressPct,
        velocity: String(m.velocity),
        predictability: `${m.predictabilityPct}%`,
        flowEfficiency: `${m.flowEfficiencyPct}%`,
        strategicAlignment: m.strategicAlignment,
        ...(normalizePriority(ov.priority) ? { priority: normalizePriority(ov.priority)! } : {}),
        ...(ov.okrObjective ? { okrObjective: ov.okrObjective } : {}),
        ...(ov.okrKeyResult && !hasFinancialOkrTarget ? { okrKeyResult: ov.okrKeyResult } : {}),
      })
      .where(eq(projectsTable.id, p.id));

    count++;
  }
  return count;
}

/**
 * Run-once-then-replay project realism. On the first apply for a tenant it calls
 * Anthropic for every project, caches the overlay in grounded_facts and marks
 * the attempt; on later re-applies it sees the marker and just replays the cached
 * overlay onto the freshly seeded rows — no Anthropic credits spent. A document
 * upload rebuilds grounded_facts and clears the marker (intentional retry).
 */
export async function ensureProjectRealism(configId: string): Promise<{ enriched: number }> {
  const facts = await getGroundedFacts(configId);
  const rows = await db.select().from(projectsTable).where(eq(projectsTable.configId, configId));
  if (!rows.length) return { enriched: 0 };

  // Already enriched → replay the cached overlay (credit-free).
  if (!shouldEnrichProjects(facts)) {
    if (facts?.projectRealism) {
      const n = await applyRealismOverlay(configId, rows, facts.projectRealism);
      console.log(`[Realism] replayed cached overlay onto ${n}/${rows.length} projects (no AI spend)`);
      return { enriched: n };
    }
    return { enriched: 0 };
  }

  // Off-switch for automated tests / CI — record the attempt so we don't loop,
  // but never fire a live Anthropic call for synthetic tenants.
  if (process.env.SKIP_PROJECT_REALISM === "1" || process.env.SKIP_STRATEGY_RESEARCH === "1") {
    await saveGroundedFacts(configId, {
      ...(facts ?? emptyGroundedFacts()),
      projectsEnrichedAt: new Date().toISOString(),
    });
    return { enriched: 0 };
  }

  const cfgRows = await db
    .select({ companyName: whiteLabelConfigs.companyName, industry: whiteLabelConfigs.industry })
    .from(whiteLabelConfigs)
    .where(eq(whiteLabelConfigs.id, configId));
  const companyName = cfgRows[0]?.companyName ?? "the company";

  const overlay: Record<string, ProjectRealismOverlay> = {};
  const batchSize = 4;
  let anyBatchFailed = false;
  try {
    for (let i = 0; i < rows.length; i += batchSize) {
      const slice = rows.slice(i, i + batchSize);
      const batch: ProjectContext[] = slice.map((p) => {
        const start = p.startDate ? new Date(p.startDate).getTime() : Date.now();
        const end = p.endDate ? new Date(p.endDate).getTime() : Date.now();
        const durationMonths = Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24 * 30)));
        return {
          name: p.name,
          status: p.status ?? "active",
          priority: p.priority,
          division: p.businessUnitId,
          durationMonths,
          current: {
            budgetTotalM: parseNum(p.budgetTotal, 10),
            budgetSpentM: parseNum(p.budgetSpent, 0),
            scopeTotal: p.scopeTotal ?? 20,
            scopeDelivered: p.scopeDelivered ?? 0,
            expectedRoiPct: parseNum(p.expectedRoi, 15),
            realizedRoiPct: parseNum(p.roiValue, 0),
            okrProgressPct: p.okrProgress ?? 0,
            velocity: parseNum(p.velocity, 10),
            predictabilityPct: parseNum(p.predictability, 80),
            flowEfficiencyPct: parseNum(p.flowEfficiency, 40),
            strategicAlignment: p.strategicAlignment ?? 70,
          },
        };
      });
      const { items, ok } = await researchProjectRealism(companyName, cfgRows[0]?.industry ?? undefined, batch);
      if (!ok) {
        // Transient Anthropic failure (both models errored): abandon the whole
        // pass so we don't cache a partial overlay or burn the retry.
        anyBatchFailed = true;
        break;
      }
      for (const proj of slice) {
        const match = items.find((it) => normalizeName(it.name) === normalizeName(proj.name));
        if (match) {
          const { name: _n, ...rest } = match;
          overlay[normalizeName(proj.name)] = rest;
        }
      }
    }
  } catch (e: any) {
    // Hard failure (not just an empty result): leave the marker unset so the next
    // apply retries instead of caching a broken/empty overlay.
    console.warn(`[Realism] pass failed for "${companyName}" — leaving unmarked to retry: ${e.message}`);
    return { enriched: 0 };
  }

  if (!shouldPersistRealism(anyBatchFailed)) {
    // One or more batches errored — do NOT set projectsEnrichedAt, so the next
    // apply retries the live pass instead of permanently replaying nothing.
    console.warn(`[Realism] one or more batches failed for "${companyName}" — leaving unmarked to retry`);
    return { enriched: 0 };
  }

  await saveGroundedFacts(configId, {
    ...(facts ?? emptyGroundedFacts()),
    projectRealism: overlay,
    projectsEnrichedAt: new Date().toISOString(),
  });
  const n = await applyRealismOverlay(configId, rows, overlay);
  console.log(`[Realism] enriched ${n}/${rows.length} projects for "${companyName}" (overlay cached for re-apply)`);
  return { enriched: n };
}

// ---------------------------------------------------------------------------
// 5) Value-stream rollups — persist project-derived lead time / throughput
// ---------------------------------------------------------------------------
//
// The Value Streams panel derives its Key Drivers live from each stream's own
// projects, but the stream-level lead-time / throughput columns are also shown
// (card header). This rolls those up from the stream's (Anthropic-enriched)
// projects so they are real per-stream values rather than research-time guesses.
// Credit-free + deterministic; runs after realism/density so the projects are
// fully populated. value_streams is purged on re-apply, so we recompute each time.
export async function ensureValueStreamMetrics(configId: string): Promise<{ updated: number }> {
  const { computeStreamDrivers } = await import("./valueStreamDrivers");
  const [streams, rows] = await Promise.all([
    db.select().from(valueStreams).where(eq(valueStreams.configId, configId)),
    db.select().from(projectsTable).where(eq(projectsTable.configId, configId)),
  ]);
  let updated = 0;
  for (const vs of streams) {
    const sp = rows.filter((p) => p.valueStreamId === vs.id);
    if (sp.length === 0) continue; // no signal → never fabricate a stream metric
    const { rollup } = computeStreamDrivers(vs.type, sp);
    const set: Record<string, unknown> = {};
    const leadTimeDays = rollup.cycleTimeDays;
    if (leadTimeDays != null && vs.leadTime !== String(leadTimeDays)) set.leadTime = String(leadTimeDays);
    else if (leadTimeDays == null && Number.parseFloat(vs.leadTime ?? "") > 365) {
      // Previous rollups stored whole project schedule durations as
      // operational lead time. Clear only those extreme generated values when
      // no non-proposed project scope supports a cycle-time calculation.
      set.leadTime = null;
    }
    if (rollup.throughputPerPI != null && vs.throughput !== String(rollup.throughputPerPI)) {
      set.throughput = String(rollup.throughputPerPI);
    }
    if (Object.keys(set).length === 0) continue;
    set.updatedAt = new Date();
    await db.update(valueStreams).set(set).where(and(eq(valueStreams.id, vs.id), eq(valueStreams.configId, configId)));
    updated++;
  }
  return { updated };
}

// ---------------------------------------------------------------------------
// Business-case risk recompute (credit-free, deterministic)
// ---------------------------------------------------------------------------

/** Coerce any AI/seed priority string to a canonical bucket, or null if unknown. */
export function normalizePriority(
  v: string | null | undefined,
): "critical" | "high" | "medium" | "low" | null {
  const s = (v ?? "").trim().toLowerCase();
  if (s === "critical" || s === "high" || s === "medium" || s === "low") return s;
  return null;
}

/** Delivery-health signals that genuinely drive investment risk. */
export interface ProjectRiskSignals {
  status?: string | null;
  predictability?: string | number | null;
  flowEfficiency?: string | number | null;
  scopeTotal?: number | null;
  scopeDelivered?: number | null;
  budgetTotal?: string | number | null;
  budgetSpent?: string | number | null;
}

/**
 * Derive a business case's risk band from its anchor project's DELIVERY HEALTH —
 * NOT its strategic priority. The wizard's original `riskFromProject` conflated
 * priority with risk (every `critical` project → "high"), so a portfolio seeded
 * all-critical made every case "high". Risk is the likelihood a delivery is in
 * trouble: a red/at-risk/delayed status, weak predictability or flow efficiency,
 * or budget burning ahead of scope delivered. A healthy critical program is NOT
 * high risk. Pure + unit-tested; no fabrication (missing signals score neutral).
 */
export function riskFromProjectHealth(
  p: ProjectRiskSignals,
): "high" | "medium" | "low" {
  const s = (p.status ?? "").trim().toLowerCase();
  if (s === "red" || s === "critical") return "high";

  let score = 0;
  if (s === "at-risk" || s === "amber" || s === "delayed") score += 2;

  const pred = parseNum(p.predictability, 75);
  const flow = parseNum(p.flowEfficiency, 45);
  if (pred < 50) score += 2;
  else if (pred < 70) score += 1;
  if (flow < 30) score += 2;
  else if (flow < 40) score += 1;

  // Spending well ahead of delivery is an execution-risk signal (skip completed).
  if (s !== "completed") {
    const bt = parseNum(p.budgetTotal, 0);
    const bs = parseNum(p.budgetSpent, 0);
    const burn = bt > 0 ? bs / bt : 0;
    const st = p.scopeTotal ?? 0;
    const deliv = st > 0 ? (p.scopeDelivered ?? 0) / st : 0;
    if (burn - deliv > 0.2) score += 1;
  }

  if (score >= 3) return "high";
  if (score >= 1) return "medium";
  return "low";
}

/**
 * Recompute each business case's `risk_level` from its anchor (first) linked
 * project's delivery health (see `riskFromProjectHealth`) — so risk reflects
 * real execution signals instead of every case inheriting "high" from a
 * priority-seeded portfolio. A rejected case stays "high" (it was rejected for
 * cause). When the anchor can't be resolved we leave the stored value untouched
 * rather than fabricate one. Credit-free, idempotent, per-`config_id`.
 */
export async function ensureBusinessCaseRisk(
  configId: string,
): Promise<{ updated: number }> {
  const [cases, projRows] = await Promise.all([
    db.select().from(businessCases).where(eq(businessCases.configId, configId)),
    db.select().from(projectsTable).where(eq(projectsTable.configId, configId)),
  ]);
  if (!cases.length) return { updated: 0 };
  const { withProjectHealth } = await import("./projectHealth");
  const assessed = await withProjectHealth(projRows, configId);
  const byName = new Map<string, (typeof assessed)[number] | undefined>();
  for (const project of assessed) {
    const name = normalizeName(project.name);
    byName.set(name, byName.has(name) ? undefined : project);
  }

  let updated = 0;
  for (const bc of cases) {
    const anchorName = (bc.linkedProjects ?? [])[0];
    const anchor = anchorName ? assessed.find(p => p.id === anchorName) ?? byName.get(normalizeName(anchorName)) : undefined;
    if (!anchor) continue; // unknown anchor → never fabricate a risk band
    const next =
      (bc.status ?? "").trim().toLowerCase() === "rejected"
        ? "high"
        : riskFromProjectHealth({
            status: anchor.status,
            predictability: anchor.predictability,
            flowEfficiency: anchor.flowEfficiency,
            scopeTotal: anchor.scopeTotal,
            scopeDelivered: anchor.scopeDelivered,
            budgetTotal: anchor.budgetTotal,
            budgetSpent: anchor.budgetSpent,
          });
    if (next === bc.riskLevel) continue;
    await db
      .update(businessCases)
      .set({ riskLevel: next })
      .where(and(eq(businessCases.id, bc.id), eq(businessCases.configId, configId)));
    updated++;
  }
  return { updated };
}

// ---------------------------------------------------------------------------
// Service entry point
// ---------------------------------------------------------------------------

/**
 * The single white-label enrichment service:
 *   1. research-fallback any missing strategy facts,
 *   2. apply ALL grounded facts to the dashboard tables the wizard skips,
 *   3. project realistic, internally-consistent numbers for every project
 *      (run-once-then-replay, so re-applies cost no Anthropic credits).
 *
 * Called at the end of `applyWhiteLabel`, and by the manual document-grounding
 * endpoint, so both paths go through one place.
 */
export async function enrichWhiteLabelData(
  configId: string,
  opts?: { skipAi?: boolean; mode?: "overlay"; initialSeed?: boolean },
): Promise<{ inserted: Record<string, number> }> {
  if (opts?.mode === "overlay") {
    const { reconcileTenantOverlay } = await import("./tenantOverlay");
    return reconcileTenantOverlay(configId);
  }
  if (!opts?.initialSeed) {
    const [config] = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
    if (!config) throw new Error("Unknown tenant configuration.");
    const existing = await db.select({ id: projectsTable.id }).from(projectsTable)
      .where(eq(projectsTable.configId, configId)).limit(1);
    if (config.appliedAt || existing.length) {
      // Document refresh applies this tenant's evidence, not cached synthetic
      // financial/realism assumptions. Then use the same preservation repairs.
      const { applyGroundedFactsToDashboard } = await import("./documentGrounding");
      const grounded = await applyGroundedFactsToDashboard(configId);
      const { reconcileTenantOverlay } = await import("./tenantOverlay");
      const repaired = await reconcileTenantOverlay(configId);
      return { inserted: { ...grounded.inserted, ...repaired.inserted } };
    }
  }
  // skipAi: credit-free apply path (e.g. the no-AI import endpoint where Claude
  // Code already produced the data). Skips every paid AI pass — strategy facts,
  // realism, observability generation, value-stream naming, and the density
  // executive-insight — while keeping all deterministic enrichment (date
  // currency, segment floor, density backfill, value-stream rollups, health
  // signals, business-case risk, executive backfill).
  const skipAi = opts?.skipAi === true;
  if (!skipAi) {
    await ensureStrategyFacts(configId);
  }
  const grounded = await applyGroundedFactsToDashboard(configId);
  let reWorkstreamCompletion: Record<string, number> = {};
  if (configId === "915234c6-c6d5-475c-99b1-59d117a28e42") {
    const { ensurePacificLifeReWorkstreams } = await import("./pacificLifeReWorkstreams");
    // Add source-backed Re context before density so every proposed workstream
    // receives the same complete delivery hierarchy as the existing projects.
    reWorkstreamCompletion = await ensurePacificLifeReWorkstreams(configId);
  }

  // 1b) Date currency — re-anchor any OPEN project whose finish date has fallen
  //     into the past (or was seeded by a curated path that bypassed
  //     projectDatesForStatus) so the portfolio never shows a stale finish year
  //     relative to today. Credit-free, idempotent, non-blocking.
  let datesReanchored = 0;
  try {
    const dc = await ensureProjectDateCurrency(configId);
    datesReanchored = dc.projectsReanchored;
  } catch (e: any) {
    console.error(`[DateCurrency] re-anchor skipped (non-blocking): ${e.message}`);
  }

  let projectsEnriched = 0;
  if (!skipAi) {
    try {
      const realism = await ensureProjectRealism(configId);
      projectsEnriched = realism.enriched;
    } catch (e: any) {
      // Non-blocking: realism failures must never break the apply.
      console.error(`[Realism] enrichment skipped (non-blocking): ${e.message}`);
    }
  }

  // 4) Density enforcement — deterministically backfill any per-project shortfall
  //    against the §12 flagship bar so a new tenant comes out fully populated
  //    instead of a thin skeleton. Credit-free, idempotent, non-blocking.
  const density: Record<string, number> = {};
  try {
    const { ensureTenantDensity } = await import("./whiteLabelDensity");
    const d = await ensureTenantDensity(configId, { skipAi });
    density.resourcesFilled = d.resources;
    density.milestonesFilled = d.milestones;
    density.dependenciesFilled = d.dependencies;
    density.featuresFilled = d.features;
    density.storiesFilled = d.stories;
    density.interventionsFilled = d.interventions;
  } catch (e: any) {
    // Non-blocking: density failures must never break the apply.
    console.error(`[Density] enforcement skipped (non-blocking): ${e.message}`);
  }

  // 5) Value-stream rollups — real per-stream lead time / throughput from the
  //    (now fully populated + realistic) projects. Credit-free, non-blocking.
  let valueStreamsUpdated = 0;
  try {
    const vs = await ensureValueStreamMetrics(configId);
    valueStreamsUpdated = vs.updated;
  } catch (e: any) {
    console.error(`[ValueStreams] rollup skipped (non-blocking): ${e.message}`);
  }

  // 6) Observability catalog — generate a project-linked service catalog so the
  //    Operational Health / AIOps page is never empty. Run-once-then-replay,
  //    credit-aware, non-blocking. Tenants with curated/existing services skip.
  let servicesGenerated = 0;
  if (!skipAi) {
    try {
      const { ensureTenantObservability } = await import("./observabilityGenerator");
      const obs = await ensureTenantObservability(configId);
      servicesGenerated = obs.inserted;
    } catch (e: any) {
      console.error(`[Observability] generation skipped (non-blocking): ${e.message}`);
    }
  }

  // 7b) Observability HEALTH SIGNALS — the catalog above is created all-healthy
  //     with no incidents/gates, so the blast-radius simulator is all-green and
  //     Predictive Risk (real compute) shows zeros. Deterministically seed
  //     degraded/down statuses + incidents + deploy gates from the tenant's own
  //     services. Credit-free, idempotent, non-blocking.
  let healthSignals = 0;
  try {
    const { ensureObservabilityHealthSignals } = await import("./observabilityHealthSignals");
    const hs = await ensureObservabilityHealthSignals(configId);
    healthSignals = hs.degraded + hs.down + hs.incidents + hs.gates;
  } catch (e: any) {
    console.error(`[HealthSignals] seeding skipped (non-blocking): ${e.message}`);
  }

  // 7) Value-stream NAMING — the wizard seeds value_streams 1:1 from divisions,
  //    so they carry org/segment names (e.g. "North America Commercial P&C")
  //    which are NOT value streams. Rewrite them to genuine flows of value.
  //    Run-once-then-replay, credit-aware, idempotent, non-blocking.
  let valueStreamsRenamed = 0;
  if (!skipAi) {
    try {
      const { ensureTenantValueStreams } = await import("./valueStreamNamer");
      const vsn = await ensureTenantValueStreams(configId);
      valueStreamsRenamed = vsn.renamed;
    } catch (e: any) {
      console.error(`[ValueStreamNamer] naming skipped (non-blocking): ${e.message}`);
    }
  }

  // 7b) Thematic project→value-stream mapping — deterministic, credit-free
  //     keyword matching persisted to grounded_facts so the value-streams
  //     dashboard can serve a stable "By theme" grouping. Runs AFTER the
  //     namer so themes match the genuine flow-of-value names. Non-blocking.
  let valueStreamThemesMapped = 0;
  try {
    const { ensureValueStreamThemeMapping } = await import("./valueStreamThemes");
    const vst = await ensureValueStreamThemeMapping(configId);
    valueStreamThemesMapped = vst.mapped;
  } catch (e: any) {
    console.error(`[ValueStreamThemes] mapping skipped (non-blocking): ${e.message}`);
  }

  // 8) Business-case risk — recompute each case's risk band from its anchor
  //    project's DELIVERY HEALTH (status/predictability/flow/burn-vs-delivery),
  //    NOT priority, so cases no longer all inherit "high" from an all-critical
  //    portfolio. Credit-free, idempotent. Runs AFTER realism so the health
  //    signals it reads are the realistic, projected ones.
  let businessCaseRiskUpdated = 0;
  try {
    const bcr = await ensureBusinessCaseRisk(configId);
    businessCaseRiskUpdated = bcr.updated;
  } catch (e: any) {
    console.error(`[BusinessCaseRisk] recompute skipped (non-blocking): ${e.message}`);
  }

  // 9) QBR deck replay — tenants whose grounded_facts carry structured deck
  //    OKR/OCM content (e.g. GuideWell's IT Strategy QBR) get their corporate
  //    + division OKRs REPLACED with the deck-derived set and remediation
  //    OKRs re-linked to projects. Credit-free, idempotent, non-blocking;
  //    no-op for tenants without qbrDeck facts.
  let qbrOkrsApplied = 0;
  try {
    const { ensureQbrDeckContent } = await import("./qbrDeckSeeder");
    const qbr = await ensureQbrDeckContent(configId);
    qbrOkrsApplied = qbr.corporateOkrs + qbr.divisionOkrs;
  } catch (e: any) {
    console.error(`[QBR] deck replay skipped (non-blocking): ${e.message}`);
  }

  // 10) Depth-fill replay — curated depth data (business cases, VRO business
  //     metrics, alerts, value-stream detail) cached in grounded_facts.depthFill
  //     is re-inserted if the purge removed it. No-op for tenants without
  //     depthFill facts. Credit-free, idempotent, non-blocking.
  let depthFillRestored = 0;
  try {
    const { ensureDepthFillReplay } = await import("./depthFillReplay");
    const df = await ensureDepthFillReplay(configId);
    depthFillRestored = df.restored;
  } catch (e: any) {
    console.error(`[DepthFill] replay skipped (non-blocking): ${e.message}`);
  }

  // 12) Final metric completeness — depth replay can add or restore projects
  //     after the earlier realism/density passes. Guarantee every current
  //     project has varied, non-zero, internally consistent modeled delivery
  //     and financial metrics, including exactly one complete financial row.
  let projectMetricsCompleted = 0;
  let projectFinancialsCompleted = 0;
  let generatedProjectsRenamed = 0;
  const { ensureProjectDataCompleteness } = await import("./whiteLabelDensity");
  const completed = await ensureProjectDataCompleteness(configId, { preserveExisting: opts?.initialSeed !== true });
  projectMetricsCompleted = completed.projectsUpdated;
  projectFinancialsCompleted = completed.financialsUpserted;
  generatedProjectsRenamed = completed.generatedProjectsRenamed;

  // Promote real, sourced leader names from leadershipInsights into ceo/cfo/cro
  // when the 10-K grounding left placeholders ("Not specified in document").
  // Deterministic, no AI.
  let executivesBackfilled = 0;
  try {
    const { ensureTenantExecutives } = await import("./executiveBackfill");
    const ex = await ensureTenantExecutives(configId);
    executivesBackfilled = [ex.ceoSet, ex.cfoSet, ex.croSet].filter(Boolean).length;
  } catch (e: any) {
    console.error(`[Executives] backfill skipped (non-blocking): ${e.message}`);
  }

  // Curated, source-verified completion for the document-onboarded customer.
  // Keep it in the existing enrichment entry point so reapply cannot erase it,
  // and never opt another customer into these corrections implicitly.
  let fieldCompletion: Record<string, number> = {};
  const { ensureTenantDeliveryCompleteness } = await import("./tenantDeliveryCompleteness");
  fieldCompletion = await ensureTenantDeliveryCompleteness(configId);
  if (configId === "915234c6-c6d5-475c-99b1-59d117a28e42") {
    const { ensurePacificLifeReportedFields } = await import("./pacificLifeReportedFields");
    const { ensureTenantStrategyCompleteness } = await import("./tenantStrategyCompleteness");
    const { reconcilePacificLifeReport } = await import("./pacificLifeReportReconciliation");
    const { reconcilePacificLifeGraph } = await import("./pacificLifeGraphReconciliation");
    const { reconcilePacificLifeSupplementalSources } = await import("./pacificLifeSupplementalSources");
    const { reconcilePacificLifeProjectReturns } = await import("./pacificLifeProjectReturns");
    fieldCompletion = {
      ...fieldCompletion,
      ...reWorkstreamCompletion,
      ...await ensurePacificLifeReportedFields(configId),
      ...await ensureTenantStrategyCompleteness(configId),
      // Source-verified observations win over generic enrichment and modeled
      // planning defaults, on the initial apply and on every later replay.
      ...await reconcilePacificLifeReport(configId),
      ...await reconcilePacificLifeSupplementalSources(configId),
      // Graph repair is deliberately last: generic hierarchy, strategy, report,
      // supplemental-source, and Re workstream passes must not restore stale links.
      ...await reconcilePacificLifeGraph(configId),
      // Project-specific modeled returns follow generic financial completion.
      ...await reconcilePacificLifeProjectReturns(configId),
    };
  }

  // Reconcile against the FINAL project set, including curated additions.
  // These share the wizard's telemetry contract.
  const { workPackageVariation, telemetryCompletion } =
    await reconcileProjectVariationAndTelemetry(configId);
  let allianzDemoCompletion: Record<string, number> = {};
  if (configId === "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de") {
    const { reconcileAllianzDemoData } = await import("./allianzDemoReconciliation");
    const { reconcileAllianzDemoResults } = await import("./allianzDemoResults");
    const { reconcileAllianzBusinessCases } = await import("./allianzBusinessCaseCompletion");
    const { reconcileAllianzAiopsCoverage } = await import("./allianzAiopsCoverage");
    const { fillAllianzMissingOperatingData } = await import("./allianzMissingOperatingData");
    allianzDemoCompletion = {
      ...workPackageVariation,
      ...await reconcileAllianzDemoData(configId),
      ...await reconcileAllianzDemoResults(configId),
      ...await reconcileAllianzAiopsCoverage(configId),
      ...await reconcileAllianzBusinessCases(configId),
      ...await fillAllianzMissingOperatingData(configId),
    };
  }
  // Final shared rules also run after late source-specific additions. A company
  // adapter must never exempt its rows from the tenant-wide integrity contract.
  const { ensureTenantMaintenance } = await import("./tenantMaintenance");
  const maintenance = await ensureTenantMaintenance(configId);
  return {
    inserted: { ...grounded.inserted, datesReanchored, projectsEnriched, ...density, valueStreamsUpdated, servicesGenerated, healthSignals, valueStreamsRenamed, valueStreamThemesMapped, businessCaseRiskUpdated, qbrOkrsApplied, depthFillRestored, projectMetricsCompleted, projectFinancialsCompleted, generatedProjectsRenamed, executivesBackfilled, ...fieldCompletion, ...telemetryCompletion, ...allianzDemoCompletion, ...maintenance },
  };
}

/**
 * Reconcile Allianz work-package variation (when applicable) and shared
 * project-telemetry completeness against the final project set.
 */
export async function reconcileProjectVariationAndTelemetry(
  configId: string,
  opts?: { now?: Date; database?: typeof db },
) {
  const database = opts?.database ?? db;
  let workPackageVariation: Record<string, number> = {};
  if (configId === "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de") {
    const { reconcileAllianzWorkPackageVariation } = await import("./allianzWorkPackageVariation");
    workPackageVariation = await reconcileAllianzWorkPackageVariation(configId, opts?.now, database);
  }
  const { ensureProjectTelemetryCompleteness } = await import("./projectTelemetryCompleteness");
  const telemetryCompletion = await ensureProjectTelemetryCompleteness(configId, database);
  return { workPackageVariation, telemetryCompletion };
}

/**
 * Run the enrichment refresh sequence that maintains Allianz work-package
 * variation, per-project telemetry completeness, and AIOps service coverage.
 */
export async function reconcileAllianzWorkPackageRefresh(
  configId: string,
  opts?: { now?: Date; database?: typeof db },
) {
  const database = opts?.database ?? db;
  const { workPackageVariation, telemetryCompletion } =
    await reconcileProjectVariationAndTelemetry(configId, opts);
  let aiopsCoverage: Record<string, number> = {};
  if (configId === "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de") {
    const { reconcileAllianzAiopsCoverage } = await import("./allianzAiopsCoverage");
    aiopsCoverage = await reconcileAllianzAiopsCoverage(configId, database);
  }
  return { workPackageVariation, telemetryCompletion, aiopsCoverage };
}
