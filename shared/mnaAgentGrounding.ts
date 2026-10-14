function canonicalNumber(value: string, suffix = ""): string | null {
  const parsed = Number(value.replaceAll(",", ""));
  if (!Number.isFinite(parsed)) return null;
  const multiplier = {
    k: 1_000,
    thousand: 1_000,
    m: 1_000_000,
    million: 1_000_000,
    b: 1_000_000_000,
    billion: 1_000_000_000,
  }[suffix.toLowerCase()] ?? 1;
  return String(Number((parsed * multiplier).toFixed(6)));
}

function collectNumbers(value: unknown, allowed: Set<string>, key = "") {
  if (/(^id$|id$|_id$)/i.test(key)) return;
  if (typeof value === "number" && Number.isFinite(value)) {
    allowed.add(String(Number(value.toFixed(6))));
    return;
  }
  if (value instanceof Date) {
    collectNumbers(value.toISOString(), allowed);
    return;
  }
  if (typeof value === "string") {
    const pattern = /(?<![A-Za-z0-9_])(?:[$€£]\s*)?(-?\d[\d,]*(?:\.\d+)?)(?:\s*(thousand|million|billion|k|m|b)(?![A-Za-z]))?\s*%?/gi;
    for (const match of value.matchAll(pattern)) {
      const normalized = canonicalNumber(match[1], match[2] ?? "");
      if (normalized) allowed.add(normalized);
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry) => collectNumbers(entry, allowed));
    return;
  }
  if (value && typeof value === "object") {
    for (const [childKey, childValue] of Object.entries(value)) collectNumbers(childValue, allowed, childKey);
  }
}

/** Return unsupported numeric claims from AI narrative without considering IDs as evidence. */
export function unsupportedMnaNumbers(narratives: string[], context: unknown): string[] {
  const allowed = new Set<string>();
  collectNumbers(context, allowed);
  const unsupported = new Set<string>();
  const pattern = /(?<![A-Za-z0-9_])(?:[$€£]\s*)?(-?\d[\d,]*(?:\.\d+)?)(?:\s*(thousand|million|billion|k|m|b)(?![A-Za-z]))?\s*%?/gi;
  for (const narrative of narratives) {
    for (const match of narrative.matchAll(pattern)) {
      const normalized = canonicalNumber(match[1], match[2] ?? "");
      if (normalized && !allowed.has(normalized)) unsupported.add(match[0].trim());
    }
  }
  return [...unsupported];
}

export function unsupportedMnaTemporalClaims(narratives: string[], context: unknown): string[] {
  const dealContext = context && typeof context === "object" && "dealContext" in context
    ? (context as { dealContext?: unknown }).dealContext
    : context;
  const overdueItems = dealContext && typeof dealContext === "object" && "overdueItems" in dealContext
    ? (dealContext as { overdueItems?: unknown }).overdueItems
    : [];
  const hasOverdueRecord = Array.isArray(overdueItems) && overdueItems.length > 0;
  if (hasOverdueRecord) return [];
  const claimsOverdue = /\b(?:overdue|past due|missed deadline)\b/i;
  const deniesOverdue = /\b(?:no|none|not|never|without)\b[\s\S]{0,45}\b(?:overdue|past due|missed deadline)\b/i;
  return narratives.some((narrative) => claimsOverdue.test(narrative) && !deniesOverdue.test(narrative))
    ? ["overdue"]
    : [];
}
