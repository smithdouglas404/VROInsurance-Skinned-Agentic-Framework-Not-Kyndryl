/**
 * Tenant value-stream NAMER (run-once, then replay).
 * =================================================
 * The wizard seeds `value_streams` 1:1 from divisions, so each stream inherits
 * its division/segment name verbatim (e.g. "North America Commercial P&C
 * Insurance"). That is an ORG UNIT / reporting segment, NOT a value stream.
 *
 * A value stream is the end-to-end sequence of steps an organization uses to
 * deliver value to a customer (an OPERATIONAL value stream — e.g. for an insurer:
 * "Quote-to-Bind", "Claims Intake-to-Settlement", "Policy Servicing &
 * Renewals") or to build the systems that enable them (a DEVELOPMENT value
 * stream — e.g. "Core Policy Platform Modernization", "Data & Analytics
 * Platform"). It is named after the FLOW OF VALUE, never a geography, legal
 * entity, business segment or org unit.
 *
 * This module rewrites each tenant's segment-named streams into genuine
 * value-stream names via Anthropic, grounded in the company's industry and that
 * stream's own projects. It preserves the existing rows + ids (so ART / epic /
 * project foreign keys stay intact) and only changes name / type / description.
 *
 * Credit-safe like the realism + observability passes: the rename map is cached
 * in grounded_facts BEFORE persisting, so an interrupted run never loses paid
 * output. The cache is keyed by the value-stream ID — which is deterministic
 * across re-apply (`${configId}-vs-${div.id}`, derived from the frozen research
 * blob) so a purge+reseed REPLAYS the cache with zero Anthropic spend — and
 * keeps the normalized original (seed) name as a defensive fallback key.
 */
import { generateObject } from "ai";
import { z } from "zod";
import { db } from "./db";
import { whiteLabelConfigs, valueStreams } from "@shared/schema";
import { eq, and } from "drizzle-orm";
import { storage } from "./storage";
import {
  anthropic,
  getGroundedFacts,
  saveGroundedFacts,
  emptyGroundedFacts,
} from "./documentGrounding";

const norm = (s: string): string => (s || "").toLowerCase().replace(/\s+/g, " ").trim();

export type ValueStreamNameEntry = {
  id: string;
  match: string;
  name: string;
  type: "operational" | "development";
  description: string;
};

type StreamLite = { id: string; name: string; type?: string | null; description?: string | null };

const NameGenSchema = z.object({
  index: z.number(),
  name: z.string(),
  type: z.enum(["operational", "development"]).catch("operational"),
  description: z.string().optional(),
});
const NamesSchema = z.object({
  valueStreams: z.array(NameGenSchema),
});

/**
 * Pure: the naming pass should run only when no prior attempt marker exists.
 * Once the marker is set (even if the pass produced nothing applicable) later
 * applies take the cheap replay/skip path. Unit-tested.
 */
export function shouldNameValueStreams(facts: { valueStreamsNamedAt?: string } | null): boolean {
  return !facts?.valueStreamsNamedAt;
}

/**
 * Pure: turn the raw AI output into the cached rename map, keyed by each
 * stream's stable ID (matched positionally by index so a mangled echo can't
 * break the join). Entries that don't resolve to a stream, or whose proposed
 * name is empty / unchanged from the original, are dropped. Duplicate seed names
 * are preserved (deduped by ID, not name). Unit-tested.
 */
export function normalizeValueStreamNames(
  streams: StreamLite[],
  raw: z.infer<typeof NamesSchema>,
): ValueStreamNameEntry[] {
  const out: ValueStreamNameEntry[] = [];
  const seenId = new Set<string>();
  for (const r of raw.valueStreams) {
    const stream = streams[r.index];
    if (!stream || !stream.id || seenId.has(stream.id)) continue;
    const match = norm(stream.name);
    const name = (r.name || "").trim();
    if (!name || norm(name) === match) continue; // empty or unchanged → skip
    seenId.add(stream.id);
    out.push({
      id: stream.id,
      match,
      name,
      type: r.type,
      description: (r.description || "").trim(),
    });
  }
  return out;
}

/**
 * Pure: given the current streams and a cached rename map, return the rows that
 * actually need updating (skipping no-ops so re-runs converge to zero changes).
 * Matches by stable ID first, then falls back to the normalized original name
 * (covers the unlikely case where ids drift across a reseed). Unit-tested.
 */
export function planRenames(
  streams: StreamLite[],
  cache: ValueStreamNameEntry[],
): Array<{ id: string; name: string; type: "operational" | "development"; description: string | null }> {
  const byId = new Map(cache.map((e) => [e.id, e]));
  const byMatch = new Map<string, ValueStreamNameEntry>();
  for (const e of cache) if (!byMatch.has(e.match)) byMatch.set(e.match, e);
  const updates: Array<{ id: string; name: string; type: "operational" | "development"; description: string | null }> = [];
  for (const s of streams) {
    const entry = byId.get(s.id) ?? byMatch.get(norm(s.name));
    if (!entry) continue;
    const description = entry.description || s.description || null;
    if (s.name === entry.name && (s.type ?? "") === entry.type && (s.description ?? null) === description) {
      continue; // already applied → no-op
    }
    updates.push({ id: s.id, name: entry.name, type: entry.type, description });
  }
  return updates;
}

async function generateNames(
  companyName: string,
  industry: string | undefined,
  streams: Array<StreamLite & { projectNames: string[] }>,
): Promise<{ ok: boolean; entries: ValueStreamNameEntry[] }> {
  const ctxLabel = industry ? `${companyName} (${industry})` : companyName;
  const list = streams
    .map(
      (s, i) =>
        `${i}. current name: "${s.name}" | current type: ${s.type || "operational"} | representative projects: ${s.projectNames.slice(0, 4).join("; ") || "n/a"}`,
    )
    .join("\n");

  const system = `You are a SAFe portfolio / value-stream architect.

A VALUE STREAM is the end-to-end sequence of steps an organization repeats to deliver value:
- OPERATIONAL value stream = the flow that delivers a product or service to a customer (e.g. for an insurer: "Quote-to-Bind", "Claims Intake-to-Settlement", "Policy Servicing & Renewals", "Premium Billing & Collections"; for a bank: "Loan Origination-to-Funding"; for a manufacturer: "Order-to-Delivery").
- DEVELOPMENT value stream = the flow that builds and sustains the systems enabling the operational ones (e.g. "Core Platform Modernization", "Digital Customer Experience Delivery", "Data & Analytics Platform").

A value stream is NEVER named after a geography/region (North America, EMEA), a legal entity, a reporting/business SEGMENT, or an org UNIT/division. Those are org structure, not flows of value.

You will receive streams that were INCORRECTLY named after org segments. For EACH one, rename it to the genuine value stream it most represents, inferred from its name and its representative projects. Keep names concise (2-5 words) and DISTINCT from one another. Classify each as "operational" or "development". Echo back the same numeric index.`;

  const prompt = `Company: ${ctxLabel}

Streams to rename (echo each index):
${list}

Return one entry per stream with a proper value-stream name, type, and a one-sentence description of the flow.`;

  let anyOk = false;
  let best: ValueStreamNameEntry[] = [];
  for (const model of ["claude-haiku-4-5", "claude-sonnet-4-5"]) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 75_000);
    try {
      const { object } = await generateObject({
        model: anthropic(model),
        schema: NamesSchema,
        system,
        prompt,
        maxOutputTokens: 3000,
        maxRetries: 1,
        abortSignal: controller.signal,
      });
      anyOk = true;
      const mapped = normalizeValueStreamNames(streams, object);
      if (mapped.length) {
        console.log(`[ValueStreamNamer] generated ${mapped.length} value-stream names for "${companyName}"`);
        return { ok: true, entries: mapped };
      }
      best = mapped; // valid call, but nothing applicable — try a stronger model
    } catch (e: any) {
      console.warn(`[ValueStreamNamer] ${model} call failed: ${e.message}`);
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: anyOk, entries: best };
}

/** Apply a cached rename map onto the tenant's value_streams. Idempotent. */
async function applyNames(
  configId: string,
  streams: StreamLite[],
  cache: ValueStreamNameEntry[],
): Promise<{ renamed: number }> {
  const updates = planRenames(streams, cache);
  for (const u of updates) {
    await db
      .update(valueStreams)
      .set({ name: u.name, type: u.type, description: u.description })
      .where(and(eq(valueStreams.id, u.id), eq(valueStreams.configId, configId)));
  }
  return { renamed: updates.length };
}

/**
 * Ensure a tenant's value_streams are named as genuine value streams (flows of
 * value), not the org/segment names the wizard seeds them with. Run-once, then
 * replay; idempotent; per-config; credit-safe.
 */
export async function ensureTenantValueStreams(configId: string): Promise<{ renamed: number }> {
  const facts = await getGroundedFacts(configId);
  const streams = await storage.getValueStreams(undefined, configId);
  if (!streams.length) return { renamed: 0 };

  // Reconcile-from-cache FIRST: if we already generated a rename map, apply it
  // onto whatever the rows currently say (covers a fresh tenant AND a re-applied
  // one whose rows were recreated with the original seed names) — no AI spend.
  if (facts?.valueStreamNames?.length) {
    const r = await applyNames(configId, streams, facts.valueStreamNames);
    if (r.renamed) console.log(`[ValueStreamNamer] replayed cache — renamed ${r.renamed} streams (no AI spend)`);
    return r;
  }

  // No cache, but a prior attempt was marked → it produced nothing applicable;
  // don't re-spend (a doc upload that rebuilds grounded_facts clears the marker).
  if (!shouldNameValueStreams(facts)) return { renamed: 0 };

  // Off-switch for tests / CI — record the attempt so we don't loop, no live call.
  if (process.env.SKIP_VALUE_STREAM_NAMING === "1" || process.env.SKIP_STRATEGY_RESEARCH === "1") {
    await saveGroundedFacts(configId, {
      ...(facts ?? emptyGroundedFacts()),
      valueStreamsNamedAt: new Date().toISOString(),
    });
    return { renamed: 0 };
  }

  const cfgRows = await db
    .select({ companyName: whiteLabelConfigs.companyName, industry: whiteLabelConfigs.industry })
    .from(whiteLabelConfigs)
    .where(eq(whiteLabelConfigs.id, configId));
  const companyName = cfgRows[0]?.companyName;
  if (!companyName) return { renamed: 0 };

  const tenantProjects = await storage.getProjects(configId);
  const ctxStreams = streams.map((s) => ({
    id: s.id,
    name: s.name,
    type: s.type,
    description: s.description,
    projectNames: tenantProjects.filter((p) => p.valueStreamId === s.id).map((p) => p.name).filter(Boolean),
  }));

  const gen = await generateNames(companyName, cfgRows[0]?.industry ?? undefined, ctxStreams);
  if (!gen.ok) {
    // Every model call threw — transient. Leave unmarked so the next apply retries.
    console.warn(`[ValueStreamNamer] all model calls failed for "${companyName}" — leaving unmarked to retry`);
    return { renamed: 0 };
  }

  // Cache the map + marker BEFORE applying, so the (paid) AI output is never lost
  // if the rename loop is interrupted; the next run replays from cache. A valid
  // but empty result still sets the marker (with an empty map) so we never
  // re-spend on a tenant the model had nothing to rename for.
  await saveGroundedFacts(configId, {
    ...(facts ?? emptyGroundedFacts()),
    valueStreamNames: gen.entries,
    valueStreamsNamedAt: new Date().toISOString(),
  });
  if (!gen.entries.length) return { renamed: 0 };
  return await applyNames(configId, streams, gen.entries);
}
