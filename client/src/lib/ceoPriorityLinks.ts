// Mapping helpers for the CEO Priorities strategic-framework widget.
//
// CEO Priorities are short free-text agenda items stored under
// `strategic_plan.ceoPriorities` in `white_label_configs`. They sit alongside
// the 3 strategy pillars (e.g. "Grow / Simplify / Transform") and the company
// Key Initiative OKRs. To make the framework navigable we infer two links per
// priority:
//
//   1. priorityToPillarIndex(priority, pillars) — the best-matching pillar by
//      keyword overlap between the priority text and each pillar's name +
//      description. Returns -1 when no pillar shares a meaningful token.
//
//   2. priorityToOkrIds(priority, okrs)        — every Key Initiative OKR
//      whose objective text shares a meaningful keyword with the priority.
//      Returns an array (priorities can map to 0, 1, or many initiatives).
//
// Both helpers tokenise the input the same way: lowercase, split on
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
