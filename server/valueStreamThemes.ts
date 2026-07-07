// ============================================================
// VALUE STREAM THEMATIC MAPPING
// Deterministic, credit-free best-fit assignment of a tenant's
// real projects to its value streams by THEME (keyword overlap),
// alongside the existing division-based value_stream_id grouping.
// Pure functions — no DB access, no AI, no fabrication: every
// input project is assigned to exactly one existing stream.
// ============================================================

export interface ThemeStream {
  id: string;
  name: string;
  description?: string | null;
  valueProposition?: string | null;
  type?: string | null;
}

export interface ThemeProject {
  id: string;
  name: string;
  description?: string | null;
  valueStreamId?: string | null;
}

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "of", "to", "for", "in", "on", "with", "by",
  "from", "into", "at", "as", "is", "are", "be", "our", "their", "its",
  "delivery", "management", "program", "programme", "project", "initiative",
  "transformation", "enterprise", "strategic", "value", "stream", "streams",
  "end", "phase", "new", "improve", "improvement", "enhancement", "system",
  "systems", "solution", "solutions", "services",
]);

// Small synonym groups so e.g. "member" projects match "customer experience"
// streams without any tenant-specific hardcoding.
const SYNONYM_GROUPS: string[][] = [
  ["claim", "claims", "settlement", "adjudication", "fnol"],
  ["member", "customer", "patient", "policyholder", "client", "consumer"],
  ["digital", "portal", "mobile", "app", "online", "web", "experience", "engagement", "omnichannel"],
  ["platform", "core", "modernization", "modernisation", "cloud", "infrastructure", "architecture", "migration", "technology"],
  ["data", "analytics", "ai", "intelligence", "insights", "reporting"],
  ["quote", "bind", "underwriting", "pricing", "rating", "enrollment", "onboarding", "sales", "acquisition"],
  ["policy", "servicing", "renewal", "renewals", "billing", "payment", "payments"],
  ["care", "health", "clinical", "provider", "network", "wellness"],
  ["compliance", "regulatory", "risk", "governance", "security", "privacy"],
  ["operations", "operational", "process", "automation", "workflow", "efficiency"],
];

const SYNONYM_CANON = new Map<string, string>();
for (const group of SYNONYM_GROUPS) {
  for (const word of group) SYNONYM_CANON.set(word, group[0]);
}

export function tokenize(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(t => t.length >= 3 && !STOPWORDS.has(t))
    .map(t => SYNONYM_CANON.get(t) ?? t);
}

function streamTokens(vs: ThemeStream): Set<string> {
  return new Set([
    ...tokenize(vs.name),
    ...tokenize(vs.description),
    ...tokenize(vs.valueProposition),
  ]);
}

export function scoreMatch(projectTokens: string[], streamTokenSet: Set<string>): number {
  if (projectTokens.length === 0 || streamTokenSet.size === 0) return 0;
  let hits = 0;
  const seen = new Set<string>();
  for (const t of projectTokens) {
    if (seen.has(t)) continue;
    seen.add(t);
    if (streamTokenSet.has(t)) hits++;
  }
  return hits;
}

/**
 * Deterministically assigns each project to its best-fit stream by theme.
 * Ties break by stream order (stable). Projects with no thematic match keep
 * their division-based stream (valueStreamId); if that is also unset/unknown,
 * they are left out of the theme map (never fabricated into a stream).
 */
export function assignProjectsByTheme(
  streams: ThemeStream[],
  projects: ThemeProject[],
): Map<string, ThemeProject[]> {
  const result = new Map<string, ThemeProject[]>();
  for (const vs of streams) result.set(vs.id, []);

  const tokenSets = streams.map(vs => ({ id: vs.id, tokens: streamTokens(vs) }));
  const streamIds = new Set(streams.map(s => s.id));

  for (const p of projects) {
    const pTokens = [...tokenize(p.name), ...tokenize(p.description)];
    let bestId: string | null = null;
    let bestScore = 0;
    for (const { id, tokens } of tokenSets) {
      const score = scoreMatch(pTokens, tokens);
      if (score > bestScore) {
        bestScore = score;
        bestId = id;
      }
    }
    if (!bestId) {
      // No thematic signal — fall back to the division-based stream.
      bestId = p.valueStreamId && streamIds.has(p.valueStreamId) ? p.valueStreamId : null;
    }
    if (bestId) result.get(bestId)!.push(p);
  }

  return result;
}

/**
 * Pure: flatten the theme assignment into the persistable projectId → streamId
 * record stored in grounded_facts.
 */
export function buildThemeMapRecord(assignment: Map<string, ThemeProject[]>): Record<string, string> {
  const record: Record<string, string> = {};
  for (const [streamId, projs] of assignment) {
    for (const p of projs) record[p.id] = streamId;
  }
  return record;
}

/**
 * Pure: apply a STORED mapping to the current rows. Only real, still-existing
 * projects and streams participate — stale ids in the stored map are ignored,
 * and projects added since the map was computed are left out of the theme view
 * (they still appear in the division view).
 */
export function applyThemeMap(
  streams: ThemeStream[],
  projects: ThemeProject[],
  themeMap: Record<string, string>,
): Map<string, ThemeProject[]> {
  const result = new Map<string, ThemeProject[]>();
  for (const vs of streams) result.set(vs.id, []);
  for (const p of projects) {
    const streamId = themeMap[p.id];
    if (streamId && result.has(streamId)) result.get(streamId)!.push(p);
  }
  return result;
}

/**
 * Ensures the tenant has a persisted thematic mapping in grounded_facts.
 * Deterministic and credit-free (pure keyword matching — no AI), idempotent:
 * once `valueStreamThemesAt` is set, re-runs are no-ops unless the tenant's
 * project/stream rows changed enough that the stored map is missing >25% of
 * current projects, in which case it deterministically recomputes.
 * Never fabricates — only re-groups the tenant's real project rows.
 */
export async function ensureValueStreamThemeMapping(configId: string): Promise<{ mapped: number; recomputed: boolean }> {
  const { storage } = await import("./storage");
  const { getGroundedFacts, saveGroundedFacts, emptyGroundedFacts } = await import("./documentGrounding");

  const [streams, projects] = await Promise.all([
    storage.getValueStreams(undefined, configId),
    storage.getProjects(configId),
  ]);
  if (streams.length === 0 || projects.length === 0) return { mapped: 0, recomputed: false };

  const facts = (await getGroundedFacts(configId)) ?? emptyGroundedFacts();
  const existing = facts.valueStreamThemeMap;
  if (facts.valueStreamThemesAt && existing) {
    const covered = projects.filter(p => existing[p.id]).length;
    if (covered >= projects.length * 0.75) {
      return { mapped: covered, recomputed: false };
    }
  }

  const assignment = assignProjectsByTheme(streams, projects);
  const record = buildThemeMapRecord(assignment);
  facts.valueStreamThemeMap = record;
  facts.valueStreamThemesAt = new Date().toISOString();
  await saveGroundedFacts(configId, facts);
  return { mapped: Object.keys(record).length, recomputed: true };
}
