// Mapping helpers for the CEO Priorities strategic-framework widget.
//
// CEO Priorities are short agenda items stored under
// `strategic_plan.ceoPriorities` in `white_label_configs`. They sit alongside
// the 3 strategy pillars (e.g. "Grow / Simplify / Transform") and the company
// Key Initiative OKRs.
//
// A priority can be stored two ways:
//
//   • Legacy plain string  — "Digital Transformation"
//   • Tagged object        — { text, pillarName?, linkedOkrIds? }
//
// When the CEO has explicitly tagged a priority (object form with non-empty
// `pillarName` / `linkedOkrIds`), those declared links are authoritative.
// Otherwise we fall back to keyword-overlap heuristics so legacy data and
// hastily-typed priorities still surface a useful framework.
//
// Heuristic helpers (used as fallback):
//
//   1. priorityToPillarIndex(priority, pillars) — the best-matching pillar by
//      keyword overlap between the priority text and each pillar's name +
//      description. Returns -1 when no pillar shares a meaningful token.
//
//   2. priorityToOkrIds(priority, okrs)        — every Key Initiative OKR
//      whose objective text shares a meaningful keyword with the priority.
//      Returns an array (priorities can map to 0, 1, or many initiatives).
//
// Both heuristics tokenise the input the same way: lowercase, split on
// non-letters, drop tokens of length <= 3, drop a small stop-word list. Using
// the same tokeniser keeps the linkage symmetric and makes the behaviour
// trivial to assert in tests.

export interface PriorityPillar {
  name: string;
  description?: string;
}

export interface PriorityOkr {
  id: string;
  objective: string;
}

/**
 * Tagged CEO priority — the CEO has explicitly declared which pillar this
 * priority sits under and/or which Key Initiative OKRs carry it. Empty / unset
 * fields fall back to the keyword heuristic.
 */
export interface CeoPriorityTagged {
  text: string;
  pillarName?: string;
  linkedOkrIds?: string[];
}

/**
 * On-disk shape: legacy free-text strings remain valid alongside tagged
 * objects, so existing data and UIs that emit plain strings keep working.
 */
export type CeoPriority = string | CeoPriorityTagged;

/** Coerces either shape into the tagged object form. Always safe. */
export function normalizeCeoPriority(p: CeoPriority): CeoPriorityTagged {
  if (typeof p === 'string') return { text: p };
  return {
    text: p?.text ?? '',
    pillarName: p?.pillarName?.trim() || undefined,
    linkedOkrIds: Array.isArray(p?.linkedOkrIds) && p.linkedOkrIds.length > 0
      ? p.linkedOkrIds.filter((s) => typeof s === 'string' && s.length > 0)
      : undefined,
  };
}

/** True when an explicit pillar tag is present. */
export function hasExplicitPillar(p: CeoPriority): boolean {
  const n = normalizeCeoPriority(p);
  return !!n.pillarName;
}

/** True when explicit OKR links are present. */
export function hasExplicitOkrLinks(p: CeoPriority): boolean {
  const n = normalizeCeoPriority(p);
  return !!n.linkedOkrIds && n.linkedOkrIds.length > 0;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'into', 'that', 'this', 'their', 'these',
  'those', 'have', 'will', 'across', 'about', 'than', 'over', 'under', 'between',
  'such', 'each', 'where', 'while', 'when', 'what', 'which', 'they', 'them',
  'also', 'should', 'would', 'could', 'been', 'being', 'were', 'are', 'our',
  'centric', 'leadership', 'management', 'engagement', 'responsibility',
  'corporate', 'global',
]);

export function tokenize(text: string): string[] {
  if (!text) return [];
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 3 && !STOP_WORDS.has(t));
}

/**
 * Best-matching pillar index for a CEO priority, or -1 when no pillar shares
 * a token. Score is the number of overlapping unique tokens.
 */
export function priorityToPillarIndex(
  priority: string,
  pillars: ReadonlyArray<PriorityPillar>,
): number {
  if (!pillars.length) return -1;
  const priorityTokens = new Set(tokenize(priority));
  if (priorityTokens.size === 0) return -1;
  let bestIdx = -1;
  let bestScore = 0;
  pillars.forEach((p, idx) => {
    const pillarTokens = new Set(tokenize(`${p.name} ${p.description || ''}`));
    let score = 0;
    for (const t of priorityTokens) if (pillarTokens.has(t)) score++;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  });
  return bestScore > 0 ? bestIdx : -1;
}

/**
 * Returns the ids of every OKR whose objective text shares at least one
 * meaningful token with the priority. Order is preserved from the input list.
 */
export function priorityToOkrIds(
  priority: string,
  okrs: ReadonlyArray<PriorityOkr>,
): string[] {
  const priorityTokens = new Set(tokenize(priority));
  if (priorityTokens.size === 0) return [];
  const matches: string[] = [];
  for (const okr of okrs) {
    const okrTokens = tokenize(okr.objective || '');
    if (okrTokens.some((t) => priorityTokens.has(t))) {
      matches.push(okr.id);
    }
  }
  return matches;
}

// ─── Resolve helpers ───────────────────────────────────────────────────────
// Prefer explicit CEO-declared tags when present, fall back to the heuristic
// otherwise. These are what the widget should call — heuristic-only callers
// remain supported for backwards compatibility.

export interface ResolvedPillarLink {
  /** Index into the pillars array, or -1 when no pillar matched. */
  index: number;
  /** "explicit" when the CEO tagged it, "inferred" when keyword overlap chose it. */
  source: 'explicit' | 'inferred' | 'none';
}

export interface ResolvedOkrLink {
  /** Ordered ids that the priority maps to. */
  ids: string[];
  /** "explicit" when the CEO declared the links, "inferred" otherwise. */
  source: 'explicit' | 'inferred' | 'none';
}

/**
 * Resolves the pillar this priority belongs to, preferring an explicit
 * `pillarName` tag over the keyword heuristic. An explicit name that does not
 * match any current pillar returns index -1 with source 'explicit' so the UI
 * can flag the broken tag instead of silently downgrading to the heuristic.
 */
export function resolvePriorityPillarIndex(
  priority: CeoPriority,
  pillars: ReadonlyArray<PriorityPillar>,
): ResolvedPillarLink {
  const n = normalizeCeoPriority(priority);
  if (n.pillarName) {
    const target = n.pillarName.toLowerCase();
    const idx = pillars.findIndex((p) => (p.name || '').toLowerCase() === target);
    return { index: idx, source: 'explicit' };
  }
  const inferred = priorityToPillarIndex(n.text, pillars);
  return { index: inferred, source: inferred >= 0 ? 'inferred' : 'none' };
}

/**
 * Resolves the OKRs that carry this priority, preferring `linkedOkrIds` when
 * the CEO has declared them. Explicit ids are filtered against the OKR list so
 * stale references (e.g. an OKR that has since been deleted) silently drop
 * out instead of breaking the renderer. If at least one explicit id resolves,
 * the source is 'explicit'; otherwise we fall back to the heuristic.
 */
export function resolvePriorityOkrIds(
  priority: CeoPriority,
  okrs: ReadonlyArray<PriorityOkr>,
): ResolvedOkrLink {
  const n = normalizeCeoPriority(priority);
  if (n.linkedOkrIds && n.linkedOkrIds.length > 0) {
    const valid = new Set(okrs.map((o) => o.id));
    const ids = n.linkedOkrIds.filter((id) => valid.has(id));
    if (ids.length > 0) return { ids, source: 'explicit' };
    // explicit ids exist but none resolve against the current OKR list — surface
    // as 'explicit' with no ids so the UI can prompt the CEO to re-tag.
    return { ids: [], source: 'explicit' };
  }
  const inferred = priorityToOkrIds(n.text, okrs);
  return { ids: inferred, source: inferred.length > 0 ? 'inferred' : 'none' };
}

// ─── Inversion: priorities-by-pillar ──────────────────────────────────────
// The CEO Priorities panel reads "for each priority, which pillar?" — the
// strategic-pillars widget needs the inverse: "for each pillar, which
// priorities point at it?". Both views share `resolvePriorityPillarIndex`
// so the two surfaces always agree on tagged-vs-inferred status.

export interface PriorityForPillar {
  /** The original CEO priority entry (string or tagged object). */
  priority: CeoPriority;
  /**
   * Index of the priority in the input `priorities` array. Stable identifier
   * the pillar widget uses to scroll/jump to the matching row in the CEO
   * Priorities panel (which keys its rows by the same array index).
   */
  originalIndex: number;
  /** "explicit" when the CEO declared the pillar tag, "inferred" otherwise. */
  source: 'explicit' | 'inferred';
}

/**
 * Buckets every CEO priority under the pillar it resolves to. Returns one
 * array per input pillar, in the same order. Priorities whose pillar resolves
 * to -1 — including stale explicit tags pointing at a pillar that no longer
 * exists — are dropped (the CEO Priorities panel already surfaces those as
 * "missing"/"cross-cutting" so the pillar widget doesn't need to repeat the
 * warning).
 */
export function prioritiesByPillar(
  priorities: ReadonlyArray<CeoPriority>,
  pillars: ReadonlyArray<PriorityPillar>,
): PriorityForPillar[][] {
  const buckets: PriorityForPillar[][] = pillars.map(() => []);
  priorities.forEach((priority, originalIndex) => {
    const link = resolvePriorityPillarIndex(priority, pillars);
    if (link.index < 0 || link.source === 'none') return;
    buckets[link.index].push({
      priority,
      originalIndex,
      source: link.source,
    });
  });
  return buckets;
}
