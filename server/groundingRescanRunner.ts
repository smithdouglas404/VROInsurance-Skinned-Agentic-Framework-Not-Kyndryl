/**
 * Background runner: re-scan a tenant's full SEC annual report for grounded
 * facts from INSIDE the long-lived dev server, so the multi-minute Anthropic
 * extraction chain isn't killed by short shell budgets or detached-process
 * reaping. Mirrors the observability-backfill admin pattern. Dev-only.
 *
 * The scan is the only paid step; its output is cached in grounded_facts BEFORE
 * being applied, so a later re-apply replays with zero AI spend.
 */
import { searchEdgarCompany, fetchFilingDocument } from "./edgarClient";
import {
  extractGroundedFacts,
  getGroundedFacts,
  saveGroundedFacts,
  overrideConfigWithGroundedFacts,
  applyGroundedFactsToDashboard,
} from "./documentGrounding";
import { ensureTenantExecutives } from "./executiveBackfill";
import { db } from "./db";
import { whiteLabelConfigs } from "@shared/schema";
import { eq } from "drizzle-orm";

interface JobState {
  status: "idle" | "running" | "done" | "error";
  configId?: string;
  company?: string;
  startedAt?: string;
  finishedAt?: string;
  stage?: string;
  scanned?: Record<string, number>;
  overridden?: string[];
  inserted?: Record<string, number>;
  executives?: Record<string, string>;
  replayed?: boolean;
  accession?: string;
  error?: string;
}

let state: JobState = { status: "idle" };

export function getGroundingRescanState(): JobState {
  return state;
}

/**
 * Loose tenant-name match (pure, unit-tested). Case- and whitespace-insensitive,
 * and ignores common corporate suffixes/punctuation so "Aon plc" matches "Aon"
 * but never matches a different company ("Chubb Limited"). Used as a guardrail so
 * an expensive grounding scan can only run against the company the caller named.
 */
export function companyNameMatches(expected: string, actual: string): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[.,]/g, " ")
      .replace(/\b(plc|inc|incorporated|ltd|limited|llc|llp|sa|spa|s\s*a|s\s*p\s*a|holdings|group|company|co|corp|corporation|the)\b/g, " ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const e = norm(expected);
  const a = norm(actual);
  if (!e || !a) return false;
  return e === a || a.startsWith(e + " ") || e.startsWith(a + " ");
}

export function shouldReplayGrounding(
  existingAccession: string | undefined | null,
  latestAccession: string | undefined | null,
  force: boolean,
): boolean {
  if (force) return false;
  if (!latestAccession) return false;
  return existingAccession === latestAccession;
}

export async function runGroundingRescan(configId: string, force = false, expectedCompany?: string): Promise<void> {
  state = { status: "running", configId, startedAt: new Date().toISOString(), stage: "lookup" };
  try {
    const rows = await db
      .select({ name: whiteLabelConfigs.companyName })
      .from(whiteLabelConfigs)
      .where(eq(whiteLabelConfigs.id, configId));
    if (!rows.length) throw new Error(`config ${configId} not found`);
    const company = rows[0].name;
    state.company = company;

    // Guardrail: abort BEFORE any EDGAR fetch or paid AI extraction if the
    // caller's named company doesn't match the config it resolved. This is what
    // stops a stale/wrong configId from silently scanning (and billing AI credits
    // against) the wrong tenant. Loose match (case/whitespace-insensitive) so
    // minor punctuation differences don't block a legitimate run.
    if (expectedCompany !== undefined && !companyNameMatches(expectedCompany, company)) {
      throw new Error(
        `tenant mismatch: configId ${configId} is "${company}", but caller expected "${expectedCompany}" — refusing to scan to avoid spending AI credits on the wrong company`,
      );
    }

    state.stage = "edgar-search";
    const filings = await searchEdgarCompany(company);
    if (!filings.length) throw new Error("no filings found on EDGAR");
    const latest = filings[0];
    state.accession = latest.adsh;

    // Merge over existing grounded_facts so enrichment markers (observability,
    // value-stream names, realism, etc.) survive — run-once-then-replay.
    const existing = (await getGroundedFacts(configId)) || ({} as any);
    const formLabel = latest.form || "10-K";

    // Filing-level replay guard: if this exact filing was already scanned for
    // this tenant, REPLAY the cached facts (re-apply to the dashboard) with ZERO
    // AI spend unless the caller explicitly forces a fresh scan. The paid
    // extraction is the only step we skip; override/apply/executives still run so
    // the dashboard is reconciled from the cached scan.
    let scanned: any;
    if (shouldReplayGrounding(existing.groundingAccession, latest.adsh, force)) {
      state.replayed = true;
      scanned = existing;
      console.log(
        `[grounding-rescan] replay for ${company}: filing ${latest.adsh} already scanned — reapplying cached facts, no AI spend`,
      );
    } else {
      state.stage = "fetch-document";
      const filingText = await fetchFilingDocument(latest);
      if (!filingText) throw new Error("could not retrieve filing text");

      state.stage = "scan";
      scanned = await extractGroundedFacts(company, [
        { filename: `SEC EDGAR ${formLabel} (CIK ${latest.cik})`, text: filingText },
      ]);
    }

    state.scanned = {
      executives: scanned.executives?.length || 0,
      financialKpis: scanned.financialKpis?.length || 0,
      businessSegments: scanned.businessSegments?.length || 0,
      strategicObjectives: scanned.strategicObjectives?.length || 0,
      initiatives: scanned.initiatives?.length || 0,
      enterpriseRisks: scanned.enterpriseRisks?.length || 0,
      policies: scanned.policies?.length || 0,
      capabilities: scanned.capabilities?.length || 0,
      climateMetrics: scanned.climateMetrics?.length || 0,
    };

    state.stage = "persist";
    await saveGroundedFacts(configId, {
      ...existing,
      ...scanned,
      groundingAccession: latest.adsh,
      groundedScanAt: new Date().toISOString(),
    });

    state.stage = "override-config";
    const override = await overrideConfigWithGroundedFacts(configId);
    state.overridden = override.overridden;

    state.stage = "apply-dashboard";
    const applied = await applyGroundedFactsToDashboard(configId);
    state.inserted = applied.inserted;

    state.stage = "executives";
    const execResult = await ensureTenantExecutives(configId);
    state.executives = execResult as Record<string, string>;

    state.status = "done";
    state.stage = undefined;
    state.finishedAt = new Date().toISOString();
    console.log(
      `[grounding-rescan] done for ${company}: scanned=${JSON.stringify(state.scanned)} inserted=${JSON.stringify(state.inserted)}`,
    );
  } catch (e: any) {
    state.status = "error";
    state.error = e?.message || String(e);
    state.finishedAt = new Date().toISOString();
    console.error(`[grounding-rescan] failed at stage "${state.stage}": ${state.error}`);
  }
}
