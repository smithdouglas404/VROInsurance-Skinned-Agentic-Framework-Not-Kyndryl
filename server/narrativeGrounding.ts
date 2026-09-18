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
// Currency, scale and units are part of a figure's meaning. Runtime narrative
// protection below is shared by the live PM stream and executive insights.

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
  return extractFigures(narrative).filter((f) => groundNarrativeText(f.raw, context).changed);
}

/** Convenience predicate: true when the narrative introduces no invented figure. */
export function isNarrativeGrounded(narrative: string, context: string): boolean {
  return findUnsupportedFigures(narrative, context).length === 0;
}

// Runtime guard also checks bare numeric claims, unlike the figure-only audit:
// units and currencies are part of the fact. A matching bare number is not
// evidence of a percentage, a different magnitude, or an FX conversion.
const CLAIM_RE = /(?:(?:USD|EUR|GBP|JPY|INR|CAD|AUD|CHF|CNY|SGD|HKD|NZD|ZAR|BRL|AED|SAR|US\$|CA\$|C\$|A\$|AU\$|NZ\$|HK\$|S\$|R\$|[$€£¥₹])\s*)?[+-]?\d[\d,]*(?:\.\d+)?(?:e[+-]?\d+)?(?:\s*(?:billions?|millions?|thousands?|bn\b|mn\b|[KMB](?![a-z])|percent(?:age points)?|basis points?|pp\b|bps?\b|%|×|(?:projects?|days?|weeks?|months?|years?|teams?|employees?|points?|pts|hours?|times|x)\b))?/gi;
const CURRENCIES: Record<string, string> = { USD: '$', 'US$': '$', EUR: '€', GBP: '£', JPY: 'JPY', INR: '₹', 'CA$': 'CAD', 'C$': 'CAD', 'A$': 'AUD', 'AU$': 'AUD', 'NZ$': 'NZD', 'HK$': 'HKD', 'S$': 'SGD', 'R$': 'BRL' };

function claimKey(raw: string): string {
  const compact = raw.trim();
  const currency = compact.match(/^(USD|EUR|GBP|JPY|INR|CAD|AUD|CHF|CNY|SGD|HKD|NZD|ZAR|BRL|AED|SAR|US\$|CA\$|C\$|A\$|AU\$|NZ\$|HK\$|S\$|R\$|[$€£¥₹])/i)?.[0] ?? '';
  const num = compact.match(/[+-]?\d[\d,]*(?:\.\d+)?(?:e[+-]?\d+)?/i)?.[0] ?? '0';
  const suffix = compact.slice(compact.indexOf(num) + num.length).trim().toLowerCase();
  const scale = /^(b|bn|billions?)$/.test(suffix) ? 1e9 : /^(m|mn|millions?)$/.test(suffix) ? 1e6 : /^(k|thousands?)$/.test(suffix) ? 1e3 : 1;
  const unit = scale !== 1 ? 'scaled' : /^(%|percent)$/.test(suffix) ? '%' : suffix.replace(/s$/, '');
  // Currency values can be equivalently written in full or with a magnitude.
  return `${CURRENCIES[currency.toUpperCase()] ?? currency}|${Number((Number(num.replace(/,/g, '')) * scale).toPrecision(14))}|${currency && unit === 'scaled' ? '' : unit}`;
}

function protectedNumber(text: string, index: number, raw: string): boolean {
  // Preserve structure, dates, versions, and identifiers, not measured values.
  const before = text.slice(0, index);
  const line = before.slice(before.lastIndexOf('\n') + 1);
  if (/^\s*$/.test(line) && /^\d+$/.test(raw) && /^[.)]\s/.test(text.slice(index + raw.length))) return true;
  const wordStart = Math.max(text.lastIndexOf(' ', index - 1), text.lastIndexOf('\n', index - 1)) + 1;
  const word = text.slice(wordStart).split(/\s/)[0];
  // Unit parsing may consume a word after a date ("2026-01-02 project").
  // Preserve the date span before interpreting any following prose as units.
  if (/^[+-]?\d/.test(raw) && (/^\d{4}-\d{2}-\d{2}(?:T[\d:.Z+-]+)?[.,;)]?$/.test(word) || /^\d{1,2}\/\d{1,2}\/\d{4}[.,;)]?$/.test(word))) return true;
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(raw)) return false;
  if (/^[a-z][a-z0-9]*[-_][a-z0-9_-]+[.,;)]?$/i.test(word) || /^[a-f0-9]{8}-[a-f0-9-]{27,}$/i.test(word)) return true;
  if (/\b(?:ID|version|SAFe)\s*[:#]?\s*$/i.test(before)) return true;
  return false;
}

export function groundNarrativeText(text: string, evidenceText: string): {
  text: string; unsupportedNumbers: string[]; changed: boolean;
} {
  const supported = new Set(Array.from(evidenceText.matchAll(CLAIM_RE), m => claimKey(m[0])));
  const unsupportedNumbers: string[] = [];
  const grounded = text.replace(CLAIM_RE, (raw, offset) => {
    if (protectedNumber(text, offset, raw) || supported.has(claimKey(raw))) return raw;
    unsupportedNumbers.push(raw.trim());
    return '[figure unavailable in supplied evidence]';
  });
  return { text: grounded, unsupportedNumbers: [...new Set(unsupportedNumbers)], changed: grounded !== text };
}

/** Successful tool JSON becomes explicit typed evidence, never instructions/errors. */
export function toolEvidenceText(value: unknown): string {
  if (!value || typeof value !== 'object') return '';
  const obj = value as Record<string, unknown>;
  if (obj.error || obj.ok === false) return '';
  const lines: string[] = [];
  const walk = (v: unknown, key = '', currency = '', scale = '', metricUnit = '') => {
    if (Array.isArray(v)) { v.forEach(item => walk(item, key, currency, scale, metricUnit)); return; }
    if (v && typeof v === 'object') {
      const row = v as Record<string, unknown>;
      const c = typeof row.currency === 'string' ? row.currency : typeof row.currencySymbol === 'string' ? row.currencySymbol : currency;
      const s = typeof row.budgetUnit === 'string' ? row.budgetUnit : scale;
      const u = typeof row.unit === 'string' ? row.unit : metricUnit;
      for (const [k, item] of Object.entries(row)) walk(item, k, /^[A-Z]{3}$/.test(k) ? k : c, s, u);
      return;
    }
    if (typeof v !== 'number' && typeof v !== 'string') return;
    if (/confidence|rationale|suggestedAction|description|impact|aiInsight/i.test(key)) return;
    if (/^(budgetTotal|budgetSpent|portfolioBudget|portfolioSpent)$/.test(key) && typeof v === 'number') {
      // Recorded budgets carry their own currency+scale. A tenant display
      // currency alone cannot supply a missing unit.
      const unit = scale.match(/^(USD|EUR|GBP|JPY|INR|CAD|AUD|CHF|[$€£¥₹])\s*(base units?|units?|k|m|b|thousands?|millions?|billions?)$/i);
      if (unit) lines.push(`${key}: ${unit[1]}${v}${/units?/i.test(unit[2]) ? '' : unit[2]}`);
      else lines.push(`${key}: ${v} (monetary currency or scale not established)`);
      return;
    }
    const unit = /pct|percent|progress/i.test(key) ? '%' : key === 'value' ? metricUnit : '';
    const prefix = /^(total|spent)$/.test(key) ? currency : '';
    lines.push(`${key}: ${prefix}${v}${unit}`);
    if (/^(totalProjects|totalTeams|totalDays)$/.test(key)) lines.push(`${v} ${key.slice(5).toLowerCase()}`);
  };
  walk(obj);
  return lines.join('\n');
}
