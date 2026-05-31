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
import { db } from "./db";
import { whiteLabelConfigs } from "@shared/schema";
import { eq } from "drizzle-orm";
import {
  anthropic,
  GroupStrategySchema,
  emptyGroundedFacts,
  getGroundedFacts,
  saveGroundedFacts,
  applyGroundedFactsToDashboard,
  type GroundedFacts,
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
      const policies = object.policies ?? [];
      const capabilities = object.capabilities ?? [];
      const challenges = object.challenges ?? [];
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
// Service entry point
// ---------------------------------------------------------------------------

/**
 * The single white-label enrichment service: research-fallback any missing
 * strategy facts, then apply ALL grounded facts to the dashboard tables the
 * wizard skips (policies, capabilities, challenges, climate metrics, enterprise
 * risks, external influences, podcasts, executive overrides).
 *
 * Called at the end of `applyWhiteLabel`, and by the manual document-grounding
 * endpoint, so both paths go through one place.
 */
export async function enrichWhiteLabelData(
  configId: string,
): Promise<{ inserted: Record<string, number> }> {
  await ensureStrategyFacts(configId);
  return applyGroundedFactsToDashboard(configId);
}
