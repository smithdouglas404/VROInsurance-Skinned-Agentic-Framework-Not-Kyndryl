/**
 * Tenant observability-catalog generator (run-once, then replay).
 * ===============================================================
 * The Operational Health / AIOps page reads the per-tenant `services` table.
 * Only WTW and Tokio Marine ever had a catalog (hand-written seed scripts), so
 * every other tenant showed "No services registered." This module makes the
 * white-label apply pipeline GENERATE a realistic, project-linked service
 * catalog for any tenant that has none — via Anthropic, grounded in the
 * tenant's actual projects/divisions — so no tenant is left empty.
 *
 * Credit-safe like the project-realism pass: the generated catalog is cached in
 * grounded_facts and the attempt is marked, so a tenant whose `services` rows
 * were cleared replays the cache instead of re-spending Anthropic credits. The
 * curated WTW/Tokio seeds are untouched (those tenants already have services).
 */
import { generateObject } from "ai";
import { z } from "zod";
import { db } from "./db";
import { whiteLabelConfigs, divisions as divisionsTable, projects as projectsTable } from "@shared/schema";
import { eq } from "drizzle-orm";
import { storage } from "./storage";
import {
  anthropic,
  getGroundedFacts,
  saveGroundedFacts,
  emptyGroundedFacts,
  type ObservabilityCatalog,
} from "./documentGrounding";

const slugify = (s: string): string =>
  (s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60);

const TIERS = ["tier-0", "tier-1", "tier-2", "tier-3"] as const;
const CRITS = ["critical", "high", "medium", "low"] as const;

const ServiceGenSchema = z.object({
  name: z.string(),
  slug: z.string().optional(),
  tier: z.enum(TIERS).catch("tier-2"),
  domain: z.string().optional(),
  owner: z.string().optional(),
  region: z.string().optional(),
  description: z.string().optional(),
  latencyMs: z.number().optional(),
  errorRate: z.number().optional(),
  availability: z.number().optional(),
  linkedProjectName: z.string().optional(),
});
const DepGenSchema = z.object({
  upstreamSlug: z.string(),
  downstreamSlug: z.string(),
  criticality: z.enum(CRITS).catch("medium"),
});
const SopGenSchema = z.object({
  code: z.string(),
  title: z.string(),
  category: z.string(),
  regulator: z.string(),
  summary: z.string(),
  steps: z.array(z.object({ order: z.number(), action: z.string(), owner: z.string() })),
  triggers: z.array(z.string()),
});
const ServicesSchema = z.object({
  services: z.array(ServiceGenSchema),
  dependencies: z.array(DepGenSchema).optional(),
});
const SopsSchema = z.object({
  sops: z.array(SopGenSchema),
});
// Combined shape kept for the normalizer / cache type.
const CatalogSchema = z.object({
  services: z.array(ServiceGenSchema),
  dependencies: z.array(DepGenSchema).optional(),
  sops: z.array(SopGenSchema).optional(),
});

/**
 * Pure: generation should run only when no prior attempt marker exists. The
 * marker (set once a pass completes, even empty) is what flips later applies
 * into the cheap replay/skip path. Unit-tested.
 */
export function shouldGenerateObservability(facts: { observabilityGeneratedAt?: string } | null): boolean {
  return !facts?.observabilityGeneratedAt;
}

/** Normalize an AI catalog into the cached shape (stable slugs, clamped SLOs). */
export function normalizeCatalog(raw: z.infer<typeof CatalogSchema>): ObservabilityCatalog {
  const usedSlugs = new Set<string>();
  const services = raw.services.map((s, i) => {
    let slug = slugify(s.slug || s.name) || `svc-${i + 1}`;
    while (usedSlugs.has(slug)) slug = `${slug}-${i + 1}`;
    usedSlugs.add(slug);
    const latencyMs = Math.max(10, Math.round(s.latencyMs ?? 300));
    // accept either fraction (0.005) or percentage (0.5) style and clamp sane.
    const errorRate = Math.min(0.5, Math.max(0, s.errorRate ?? 0.01));
    let availability = s.availability ?? 0.999;
    if (availability > 1) availability = availability / 100;
    availability = Math.min(0.99999, Math.max(0.9, availability));
    return {
      name: s.name,
      slug,
      tier: s.tier,
      domain: s.domain,
      owner: s.owner,
      region: s.region,
      description: s.description,
      slo: { latencyMs, errorRate, availability },
      linkedProjectName: s.linkedProjectName,
    };
  });
  const valid = new Set(services.map((s) => s.slug));
  const dependencies = (raw.dependencies ?? [])
    .map((d) => ({
      upstreamSlug: slugify(d.upstreamSlug),
      downstreamSlug: slugify(d.downstreamSlug),
      criticality: d.criticality,
    }))
    .filter((d) => valid.has(d.upstreamSlug) && valid.has(d.downstreamSlug) && d.upstreamSlug !== d.downstreamSlug);
  const sops = (raw.sops ?? []).map((s) => ({ ...s }));
  return { services, dependencies, sops };
}

// Single structured call with its own abort timeout + no SDK retry multiplication.
async function genObject<S extends z.ZodTypeAny>(
  model: string,
  schema: S,
  system: string,
  prompt: string,
  maxOutputTokens: number,
  timeoutMs: number,
): Promise<z.infer<S> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const { object } = await generateObject({
      model: anthropic(model),
      schema,
      system,
      prompt,
      maxOutputTokens,
      maxRetries: 1,
      abortSignal: controller.signal,
    });
    return object;
  } catch (e: any) {
    console.warn(`[Observability] ${model} call failed: ${e.message}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function generateCatalog(
  companyName: string,
  industry: string | undefined,
  divisionNames: string[],
  projectNames: string[],
): Promise<ObservabilityCatalog | null> {
  const ctxLabel = industry ? `${companyName} (${industry})` : companyName;
  const ctx = `Company: ${ctxLabel}
Divisions: ${divisionNames.slice(0, 20).join(", ") || "n/a"}
Active projects (link services to these by exact name where relevant):
${projectNames.slice(0, 30).map((n, i) => `${i + 1}. ${n}`).join("\n") || "n/a"}`;

  // --- Call 1: services + dependencies (the critical path) ---
  const svcSystem = `You are an enterprise SRE / observability architect. Design a REALISTIC production service catalog — the platforms, microservices and internal tools this company would run to deliver its transformation projects.
Rules:
- Real-sounding internal platform/service names for the industry. Do NOT invent confidential company facts; plausible architecture only.
- Tiers: tier-0 = revenue/customer-facing, tier-1 = core platform, tier-2 = shared services, tier-3 = internal tools. Spread across all four.
- SLO per service: latencyMs (integer), errorRate as a fraction (e.g. 0.005), availability as a fraction (e.g. 0.999).
- linkedProjectName = EXACT name of the most relevant supplied project when one applies (else omit).
- dependencies: upstreamSlug -> downstreamSlug with criticality, using slugs you assign.`;
  const svcPrompt = `${ctx}

Design 12-14 services across tiers and their dependencies. Keep names/descriptions concise.`;

  let services: z.infer<typeof ServicesSchema> | null = null;
  for (const model of ["claude-haiku-4-5", "claude-sonnet-4-5"]) {
    services = await genObject(model, ServicesSchema, svcSystem, svcPrompt, 4000, 95_000);
    if (services?.services?.length) break;
  }
  if (!services?.services?.length) return null;

  // --- Call 2: SOPs (best-effort; catalog is still useful without them) ---
  const sopSystem = `You are a risk & compliance lead. Produce concise incident/change-management SOPs relevant to this industry's regulators. Each SOP: code, title, category, regulator, one-sentence summary, 3-4 ordered steps (order, action, owner), and 1-2 triggers.`;
  const sopPrompt = `${ctx}

Produce exactly 3 SOPs.`;
  const sopRes = await genObject("claude-haiku-4-5", SopsSchema, sopSystem, sopPrompt, 2000, 55_000);

  const cat = normalizeCatalog({
    services: services.services,
    dependencies: services.dependencies,
    sops: sopRes?.sops ?? [],
  });
  console.log(
    `[Observability] generated ${cat.services.length} services, ${cat.dependencies.length} deps, ${cat.sops.length} SOPs for "${companyName}"`,
  );
  return cat.services.length ? cat : null;
}

/** Insert a cached catalog into the tenant's services / dependencies / SOPs. Idempotent. */
async function persistCatalog(configId: string, catalog: ObservabilityCatalog): Promise<{ inserted: number; sopsInserted: number }> {
  const tenant = storage.scoped(configId);
  const existing = await storage.getServices(configId);
  const existingSlugs = new Set(existing.map((s) => s.slug));
  const tenantProjects = await storage.getProjects(configId);
  const projByName = new Map(tenantProjects.map((p) => [p.name.toLowerCase().trim(), p.id]));

  const slugToId = new Map<string, string>(existing.map((s) => [s.slug, s.id]));
  let inserted = 0;
  for (const s of catalog.services) {
    if (existingSlugs.has(s.slug)) continue;
    const projectId = s.linkedProjectName ? projByName.get(s.linkedProjectName.toLowerCase().trim()) : undefined;
    const created = await tenant.createService({
      name: s.name,
      slug: s.slug,
      tier: s.tier,
      domain: s.domain,
      owner: s.owner,
      region: s.region,
      status: "healthy",
      slo: s.slo ?? { latencyMs: 300, errorRate: 0.01, availability: 0.999 },
      description: s.description,
      ...(projectId ? { projectId } : {}),
    });
    slugToId.set(s.slug, created.id);
    inserted++;
  }

  // Dedupe dependencies against what already exists (so a replay/recovery run
  // does not duplicate edges). Key by upstream->downstream id pair.
  const existingDeps = await storage.getServiceDependencies(configId);
  const depSeen = new Set(existingDeps.map((d) => `${d.upstreamId}->${d.downstreamId}`));
  for (const d of catalog.dependencies) {
    const upId = slugToId.get(d.upstreamSlug);
    const downId = slugToId.get(d.downstreamSlug);
    if (!upId || !downId) continue;
    const key = `${upId}->${downId}`;
    if (depSeen.has(key)) continue;
    depSeen.add(key);
    await tenant.createServiceDependency({
      upstreamId: upId,
      downstreamId: downId,
      callType: "sync",
      criticality: d.criticality,
    });
  }

  const existingSops = await storage.getSops(configId);
  let sopsInserted = 0;
  if (existingSops.length === 0) {
    for (const sop of catalog.sops) {
      await tenant.createSop({
        code: sop.code,
        title: sop.title,
        category: sop.category,
        regulator: sop.regulator,
        summary: sop.summary,
        steps: sop.steps,
        triggers: sop.triggers,
      });
      sopsInserted++;
    }
  }
  return { inserted, sopsInserted };
}

// --- Connectivity floor -----------------------------------------------------
// The AI-generated dependency list is often sparse, leaving many services with
// zero edges. An isolated node has no blast radius (clicking it shows only
// itself) and makes the dependency graph read as "very weak cross-links". This
// pure planner guarantees every service participates in at least one edge,
// connecting it along the tier gradient so the blast-radius BFS stays correct:
// an edge is upstream -> downstream, and "when upstream breaks, downstream is
// affected", so the MORE-foundational service (higher tier index, e.g. tier-3
// shared infra) must be the upstream of a less-foundational consumer (tier-0
// customer-facing). Deterministic + idempotent: the plan is a pure function of
// the current graph, so once applied a re-run finds no isolated node and adds
// nothing.
export interface ConnNode {
  id: string;
  slug: string;
  tier: string;
}
export interface ConnEdge {
  upstreamId: string;
  downstreamId: string;
  criticality: string;
}

const tierIdx = (t: string): number => {
  const i = TIERS.indexOf(t as (typeof TIERS)[number]);
  return i < 0 ? 2 : i;
};

export function planConnectivityEdges(
  services: ConnNode[],
  existing: { upstreamId: string; downstreamId: string }[],
): ConnEdge[] {
  if (services.length < 2) return [];

  const pairSeen = new Set(existing.map((e) => `${e.upstreamId}->${e.downstreamId}`));
  const connected = new Set<string>();
  const edgeCount = new Map<string, number>(services.map((s) => [s.id, 0]));
  for (const e of existing) {
    connected.add(e.upstreamId);
    connected.add(e.downstreamId);
    edgeCount.set(e.upstreamId, (edgeCount.get(e.upstreamId) ?? 0) + 1);
    edgeCount.set(e.downstreamId, (edgeCount.get(e.downstreamId) ?? 0) + 1);
  }

  const byTier = new Map<number, ConnNode[]>();
  for (const s of services) {
    const ti = tierIdx(s.tier);
    if (!byTier.has(ti)) byTier.set(ti, []);
    byTier.get(ti)!.push(s);
  }
  const tiersPresent = [...byTier.keys()].sort((a, b) => a - b);

  const planned: ConnEdge[] = [];
  const addEdge = (upId: string, downId: string, crit: string): boolean => {
    if (upId === downId) return false;
    if (pairSeen.has(`${upId}->${downId}`) || pairSeen.has(`${downId}->${upId}`)) return false;
    pairSeen.add(`${upId}->${downId}`);
    edgeCount.set(upId, (edgeCount.get(upId) ?? 0) + 1);
    edgeCount.set(downId, (edgeCount.get(downId) ?? 0) + 1);
    connected.add(upId);
    connected.add(downId);
    planned.push({ upstreamId: upId, downstreamId: downId, criticality: crit });
    return true;
  };

  // Pick a deterministic target. Connectedness DOMINATES so an isolated node
  // bridges into the existing component instead of pairing with another isolated
  // node to form a disconnected island; among equally-connected candidates,
  // prefer the nearest tier (keeps the gradient sensible), then least-connected,
  // then slug. `refTier` is the tier of the node being connected.
  const pick = (cands: ConnNode[], excludeId: string, refTier: number): ConnNode | null => {
    const filtered = cands.filter((c) => c.id !== excludeId);
    if (!filtered.length) return null;
    return filtered.slice().sort((a, b) => {
      const ca = connected.has(a.id) ? 0 : 1;
      const cb = connected.has(b.id) ? 0 : 1;
      if (ca !== cb) return ca - cb;
      const da = Math.abs(tierIdx(a.tier) - refTier);
      const dbb = Math.abs(tierIdx(b.tier) - refTier);
      if (da !== dbb) return da - dbb;
      const ea = edgeCount.get(a.id) ?? 0;
      const eb = edgeCount.get(b.id) ?? 0;
      if (ea !== eb) return ea - eb;
      return a.slug.localeCompare(b.slug);
    })[0];
  };

  const ordered = services.slice().sort((a, b) => {
    const ta = tierIdx(a.tier);
    const tb = tierIdx(b.tier);
    if (ta !== tb) return ta - tb;
    return a.slug.localeCompare(b.slug);
  });

  for (const s of ordered) {
    if ((edgeCount.get(s.id) ?? 0) > 0) continue;
    const ti = tierIdx(s.tier);
    // Prefer linking to a MORE-foundational service (s depends on it):
    // foundational = upstream. Pool spans ALL higher tiers so an already-connected
    // foundational service wins over a closer-but-isolated one.
    const foundationals = services.filter((c) => tierIdx(c.tier) > ti);
    if (foundationals.length) {
      const target = pick(foundationals, s.id, ti);
      if (target && addEdge(target.id, s.id, "high")) continue;
    }
    // s is already the most-foundational present: a consumer depends on s (s=upstream).
    const consumers = services.filter((c) => tierIdx(c.tier) < ti);
    if (consumers.length) {
      const target = pick(consumers, s.id, ti);
      if (target && addEdge(s.id, target.id, "high")) continue;
    }
    // Single tier present: connect to a sibling.
    const sibling = pick(byTier.get(ti)!, s.id, ti);
    if (sibling) addEdge(sibling.id, s.id, "medium");
  }

  return planned;
}

/**
 * Apply the connectivity floor to a tenant: ensure no service is isolated in the
 * dependency graph. Deterministic + idempotent (a re-run adds nothing once every
 * node is connected); per-config; writes through the scoped storage view.
 */
export async function ensureServiceConnectivity(configId: string): Promise<number> {
  const services = await storage.getServices(configId);
  if (services.length < 2) return 0;
  const deps = await storage.getServiceDependencies(configId);
  const planned = planConnectivityEdges(
    services.map((s) => ({ id: s.id, slug: s.slug, tier: s.tier ?? "tier-2" })),
    deps.map((d) => ({ upstreamId: d.upstreamId, downstreamId: d.downstreamId })),
  );
  if (!planned.length) return 0;
  const tenant = storage.scoped(configId);
  for (const e of planned) {
    await tenant.createServiceDependency({
      upstreamId: e.upstreamId,
      downstreamId: e.downstreamId,
      callType: "sync",
      criticality: e.criticality,
    });
  }
  console.log(`[Observability] connectivity floor: +${planned.length} dependency edges for ${configId}`);
  return planned.length;
}

/**
 * Ensure a tenant has an observability catalog. Generates one with Anthropic on
 * the first apply (grounded in the tenant's projects/divisions), caches it, and
 * replays the cache on later applies if the services were cleared — never
 * re-spending credits. Tenants that already have services (WTW/Tokio curated
 * seeds, or a previously-generated tenant) are skipped.
 */
export async function ensureTenantObservability(configId: string): Promise<{ inserted: number; sopsInserted: number }> {
  const facts = await getGroundedFacts(configId);

  // If we already have a cached catalog (this tenant was generated before),
  // RECONCILE it onto whatever is currently present. persistCatalog only inserts
  // what's missing (conflict-safe services + deduped deps + guarded SOPs), so
  // this both fills a fresh tenant AND repairs a tenant left partial by an
  // interrupted earlier run — every run converges to the full catalog, with no
  // new AI spend.
  if (facts?.observability?.services?.length) {
    const r = await persistCatalog(configId, facts.observability);
    await ensureServiceConnectivity(configId);
    if (r.inserted || r.sopsInserted) {
      console.log(`[Observability] reconciled cached catalog (+${r.inserted} services, +${r.sopsInserted} sops) — no AI spend`);
    }
    return r;
  }

  // No cached catalog. If the tenant already has services (curated WTW/Tokio
  // seeds, or a hand-seeded catalog), leave it untouched.
  const existing = await storage.getServices(configId);
  if (existing.length > 0) return { inserted: 0, sopsInserted: 0 };

  // No cache, no services, but a prior attempt was marked → that attempt produced
  // nothing; don't re-spend credits chasing it.
  if (!shouldGenerateObservability(facts)) return { inserted: 0, sopsInserted: 0 };

  // Off-switch for tests / CI — record the attempt so we don't loop, no live call.
  if (process.env.SKIP_OBSERVABILITY === "1" || process.env.SKIP_STRATEGY_RESEARCH === "1") {
    await saveGroundedFacts(configId, {
      ...(facts ?? emptyGroundedFacts()),
      observabilityGeneratedAt: new Date().toISOString(),
    });
    return { inserted: 0, sopsInserted: 0 };
  }

  const cfgRows = await db
    .select({ companyName: whiteLabelConfigs.companyName, industry: whiteLabelConfigs.industry })
    .from(whiteLabelConfigs)
    .where(eq(whiteLabelConfigs.id, configId));
  const companyName = cfgRows[0]?.companyName;
  if (!companyName) return { inserted: 0, sopsInserted: 0 };

  const [divRows, projRows] = await Promise.all([
    db.select({ name: divisionsTable.name }).from(divisionsTable).where(eq(divisionsTable.configId, configId)),
    db.select({ name: projectsTable.name }).from(projectsTable).where(eq(projectsTable.configId, configId)),
  ]);

  const catalog = await generateCatalog(
    companyName,
    cfgRows[0]?.industry ?? undefined,
    divRows.map((d) => d.name).filter(Boolean) as string[],
    projRows.map((p) => p.name).filter(Boolean) as string[],
  );

  if (!catalog) {
    // Transient failure — leave unmarked so the next apply retries instead of
    // permanently caching nothing.
    console.warn(`[Observability] generation returned nothing for "${companyName}" — leaving unmarked to retry`);
    return { inserted: 0, sopsInserted: 0 };
  }

  // Cache the catalog + marker BEFORE persisting, so the (paid) AI output is
  // never lost: if persistence is interrupted mid-insert, the next run hits the
  // cache-reconcile path above and completes the catalog with zero AI spend.
  await saveGroundedFacts(configId, {
    ...(facts ?? emptyGroundedFacts()),
    observability: catalog,
    observabilityGeneratedAt: new Date().toISOString(),
  });
  const res = await persistCatalog(configId, catalog);
  await ensureServiceConnectivity(configId);
  return res;
}
