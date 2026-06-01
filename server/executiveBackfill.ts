import { db } from "./db";
import { whiteLabelConfigs, companyOverview } from "@shared/schema";
import { eq } from "drizzle-orm";
import { isPlaceholderName } from "./documentGrounding";

/**
 * A single entry from `ai_research_data.leadershipInsights` — the sourced
 * leadership block produced during research (role + leader name + source).
 */
export interface LeadershipInsight {
  role?: string;
  leader?: string;
  source?: string;
  quote?: string;
}

export interface DerivedExec {
  name: string;
  title: string;
  source?: string;
}

export interface DerivedExecutives {
  ceo?: DerivedExec;
  cfo?: DerivedExec;
  cro?: DerivedExec;
  chairman?: DerivedExec;
  executives: DerivedExec[];
}

/**
 * Derive CEO / CFO / CRO / Chairman from the already-sourced leadershipInsights
 * block. Pure: no DB, no AI. Placeholder leader names are skipped so they never
 * propagate. The first real match for each role wins.
 */
export function deriveExecutivesFromLeadership(
  insights: LeadershipInsight[] | undefined | null,
): DerivedExecutives {
  const out: DerivedExecutives = { executives: [] };
  if (!Array.isArray(insights)) return out;

  for (const ins of insights) {
    const name = (ins?.leader || "").trim();
    if (isPlaceholderName(name)) continue;
    const role = (ins?.role || "").toLowerCase();
    const exec: DerivedExec = { name, title: ins?.role || "", source: ins?.source };
    out.executives.push(exec);

    if (/chief\s+executive|\bceo\b/.test(role) && !out.ceo) out.ceo = exec;
    else if (/chief\s+financial|\bcfo\b/.test(role) && !out.cfo) out.cfo = exec;
    else if (/chief\s+risk|\bcro\b/.test(role) && !out.cro) out.cro = exec;
    else if (/chair/.test(role) && !out.chairman) out.chairman = exec;
  }
  return out;
}

/**
 * Backfill a tenant's executive names from its own sourced leadershipInsights
 * when the stored ceo/cfo/cro are blank or placeholders ("Not specified in
 * document", "Unknown", "N/A"). Deterministic, no AI, no fabrication — it only
 * promotes names that research already captured and sourced.
 *
 * Idempotent: re-running only fills slots that are still placeholders.
 */
export async function ensureTenantExecutives(
  configId: string,
): Promise<{ ceoSet?: string; cfoSet?: string; croSet?: string }> {
  const rows = await db
    .select()
    .from(whiteLabelConfigs)
    .where(eq(whiteLabelConfigs.id, configId));
  if (!rows.length) return {};
  const cfg = rows[0];

  let research: any = {};
  try {
    research = cfg.aiResearchData ? JSON.parse(cfg.aiResearchData) : {};
  } catch {
    research = {};
  }

  const derived = deriveExecutivesFromLeadership(research.leadershipInsights);
  const result: { ceoSet?: string; cfoSet?: string; croSet?: string } = {};

  const cfgUpdates: Record<string, any> = {};
  const researchPatched = { ...research };

  if (isPlaceholderName(cfg.ceo) && derived.ceo) {
    cfgUpdates.ceo = derived.ceo.name;
    researchPatched.ceo = derived.ceo.name;
    result.ceoSet = derived.ceo.name;
  }
  if (isPlaceholderName(cfg.cfo) && derived.cfo) {
    cfgUpdates.cfo = derived.cfo.name;
    researchPatched.cfo = derived.cfo.name;
    result.cfoSet = derived.cfo.name;
  }
  if (isPlaceholderName(cfg.cro) && derived.cro) {
    cfgUpdates.cro = derived.cro.name;
    researchPatched.cro = derived.cro.name;
    result.croSet = derived.cro.name;
  }

  if (Object.keys(cfgUpdates).length) {
    // Rebuild grounded_facts.executives only when every stored exec is a placeholder.
    try {
      const gf = cfg.groundedFacts ? JSON.parse(cfg.groundedFacts) : null;
      if (gf && Array.isArray(gf.executives)) {
        const existingReal = gf.executives.filter((e: any) => !isPlaceholderName(e?.name));
        if (existingReal.length === 0 && derived.executives.length) {
          gf.executives = derived.executives.map((e) => ({
            name: e.name,
            title: e.title,
            sourceQuote: e.source || "Sourced leadership research",
          }));
          cfgUpdates.groundedFacts = JSON.stringify(gf);
        }
      }
    } catch {
      /* leave grounded_facts untouched if unparsable */
    }

    cfgUpdates.aiResearchData = JSON.stringify(researchPatched);
    await db
      .update(whiteLabelConfigs)
      .set(cfgUpdates)
      .where(eq(whiteLabelConfigs.id, configId));
  }

  // Mirror onto company_overview, again only filling placeholders.
  const ovRows = await db
    .select()
    .from(companyOverview)
    .where(eq(companyOverview.configId, configId));
  if (ovRows.length) {
    const ov = ovRows[0];
    const ovUpdates: Record<string, any> = {};
    if (isPlaceholderName(ov.ceo) && derived.ceo) ovUpdates.ceo = derived.ceo.name;
    if (isPlaceholderName(ov.cfo) && derived.cfo) ovUpdates.cfo = derived.cfo.name;
    if (isPlaceholderName(ov.cro) && derived.cro) ovUpdates.cro = derived.cro.name;
    if (Object.keys(ovUpdates).length) {
      await db
        .update(companyOverview)
        .set(ovUpdates)
        .where(eq(companyOverview.configId, configId));
    }
  }

  return result;
}

/**
 * Backfill executives for every tenant. Dev/maintenance helper.
 */
export async function backfillAllExecutives(): Promise<Record<string, any>> {
  const cfgs = await db
    .select({ id: whiteLabelConfigs.id, name: whiteLabelConfigs.companyName })
    .from(whiteLabelConfigs);
  const out: Record<string, any> = {};
  for (const c of cfgs) {
    out[c.name] = await ensureTenantExecutives(c.id);
  }
  return out;
}
