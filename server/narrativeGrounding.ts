// Pure, dependency-free helpers for auditing AI-generated portfolio narrative
// (executive insights, Ask-PM answers, impact analysis) against the figures
// that were actually printed in the prompt context.
//
// Background (Task #45): the AI narrative once surfaced fabricated stats such
// as "13.5% value leakage despite 12.1% ROI" — precise-sounding numbers that
// are computed nowhere in the app. The generators were re-grounded so they
// feed the model only real DB-derived figures and instruct it to cite ONLY
// those. This module makes that contract *checkable*: given a generated
// narrative and the context it was built from, it flags any monetary or
// percentage token in the narrative whose numeric value does not appear
// anywhere in the context.
//
// The comparison is intentionally lenient about *formatting* (currency symbol,
// magnitude suffix, thousands separators) and strict about the *number* — the
// point is to catch invented values, not to police prose. It is not a
// substitute for the grounded prompts; it is a safety net and a test oracle.

export type FigureKind = 'money' | 'percent';

export interface FigureToken {
  /** The exact substring matched in the source text, e.g. "$2.5M" or "13.5%". */
  raw: string;
  /** The bare numeric value with thousands separators removed, e.g. "2.5". */
  core: string;
  kind: FigureKind;
}

// A figure-like token: an optional leading currency symbol, a number (with
// optional thousands separators and decimals), and an optional trailing unit
// (a percent sign or a K/M/B magnitude suffix). We only treat a number as a
// "figure" worth auditing when it carries a currency symbol, a percent sign,
// or a magnitude suffix — bare integers like "3 projects" or "92 vs 95" are
// prose, not fabricated stats, and would only add noise.
const FIGURE_RE =
  /([$€£¥₹])\s?(\d[\d,]*(?:\.\d+)?)\s?([KMB])?|(\d[\d,]*(?:\.\d+)?)\s?([KMB])\b|(\d[\d,]*(?:\.\d+)?)\s?%/gi;

// Every number in the text, regardless of unit — used to build the set of
// values the context "supports". A narrative figure is considered grounded if
// its numeric core appears among these, even if the formatting differs.
const NUMBER_RE = /\d[\d,]*(?:\.\d+)?/g;

function normalizeCore(num: string): string {
  return num.replace(/,/g, '');
}

/**
 * Extract the figure-like tokens (money / percentage) from a block of text.
 */
export function extractFigures(text: string): FigureToken[] {
  if (!text) return [];
  const out: FigureToken[] = [];
  for (const m of text.matchAll(FIGURE_RE)) {
    const raw = m[0];
    if (m[6] != null) {
      // "<num>%"
      out.push({ raw, core: normalizeCore(m[6]), kind: 'percent' });
    } else if (m[2] != null) {
      // "<sym><num>[KMB]"
      out.push({ raw, core: normalizeCore(m[2]), kind: 'money' });
    } else if (m[4] != null) {
      // "<num>[KMB]" (no currency symbol, e.g. "12.5M")
      out.push({ raw, core: normalizeCore(m[4]), kind: 'money' });
    }
  }
  return out;
}

/**
 * The set of numeric values (as normalized strings) that appear anywhere in the
 * text — the "supported" values a narrative may safely cite.
 */
export function numericCores(text: string): Set<string> {
  const set = new Set<string>();
  if (!text) return set;
  for (const m of text.matchAll(NUMBER_RE)) {
    set.add(normalizeCore(m[0]));
  }
  return set;
}

/**
 * Flag every monetary / percentage figure in `narrative` whose numeric value
 * does not appear anywhere in `context`. An empty result means the narrative is
 * fully grounded in the supplied context.
 */
export function findUnsupportedFigures(
  narrative: string,
  context: string,
): FigureToken[] {
  const supported = numericCores(context);
  return extractFigures(narrative).filter((f) => !supported.has(f.core));
}

/** Convenience predicate: true when the narrative introduces no invented figure. */
export function isNarrativeGrounded(narrative: string, context: string): boolean {
  return findUnsupportedFigures(narrative, context).length === 0;
}
