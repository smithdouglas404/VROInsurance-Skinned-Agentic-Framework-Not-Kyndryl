// Readable type scale for the Unified Workbench V2 design.
// Remaps every pixel font size in the approved stylesheet onto a named scale with a 12px floor
// (labels, status pills, meta) and a 14px floor for body text, record titles, cells and fields.
// Usage: node scripts/v2-type-scale.mjs <input.css> <output.css>
import { readFileSync, writeFileSync } from "node:fs";

const [input, output, labelArg = "12", bodyArg = "14"] = process.argv.slice(2);
if (!input || !output) {
  console.error("Usage: node scripts/v2-type-scale.mjs <input.css> <output.css> [labelPx=12] [bodyPx=14]");
  process.exit(1);
}
const L = Number(labelArg);
const B = Number(bodyArg);
const d = B - 14;

// Named type scale (px), derived from the label floor (L) and body size (B).
export const TYPE_SCALE = {
  label: L,          // uppercase eyebrows, status pills, badges, keyboard hints
  meta: L + 1,       // secondary captions inside labels/pills that were 10–11px
  body: B,           // body copy, record titles, table cells, form fields, nav
  bodyStrong: B + 1,
  subhead: B + 2,
  title: B + 3,
  section: B + 4,
  figureSmall: 20 + d,
};

const LABEL_SELECTOR = /(status|badge|pill|chip|kbd|link-kind|kpi-state|stream-index|count|tag\b|eyebrow|rail-label|related-label)/i;

function isLabel(selector, body) {
  if (/text-transform\s*:\s*uppercase/i.test(body)) return true;
  const ls = body.match(/letter-spacing\s*:\s*([0-9.]+)em/i);
  if (ls && Number(ls[1]) >= 0.05) return true;
  return LABEL_SELECTOR.test(selector);
}

function mapSize(px, label) {
  return Math.max(px, rawSize(px, label));
}
function rawSize(px, label) {
  if (label) return px <= 10 ? TYPE_SCALE.label : px <= 12 ? TYPE_SCALE.meta : mapSize(px, false);
  if (px === 0) return 0;
  if (px <= 8.5) return TYPE_SCALE.label;
  if (px <= 10.5) return TYPE_SCALE.body;
  if (px <= 11.5) return TYPE_SCALE.bodyStrong;
  if (px <= 12) return TYPE_SCALE.subhead;
  if (px <= 13) return TYPE_SCALE.title;
  if (px <= 14) return TYPE_SCALE.section;
  if (px <= 16) return px + 3 + d;
  if (px <= 17) return TYPE_SCALE.figureSmall;
  if (px <= 19) return px + 3 + d;
  return px + 4 + d;
}

const css = readFileSync(input, "utf8");
let changed = 0;
// Innermost blocks: selector { declarations } with no nested braces.
const out = css.replace(/([^{}]*)\{([^{}]*)\}/g, (whole, selector, body) => {
  if (!/font(-size)?\s*:/.test(body)) return whole;
  if (selector.trim() === ".uv2-app") return `${selector}{${body.replace(/font-size\s*:\s*13px/, `font-size: ${Math.max(13, TYPE_SCALE.bodyStrong)}px`)}}`;
  const label = isLabel(selector, body);
  let ratio = 1;
  let next = body.replace(/(font-size\s*:\s*)([0-9.]+)px/g, (_m, p, v) => {
    const from = Number(v); const to = mapSize(from, label);
    if (from > 0) ratio = Math.max(ratio, to / from);
    changed++; return `${p}${to}px`;
  });
  next = next.replace(/(font\s*:\s*[0-9]{3}\s+)([0-9.]+)px/g, (_m, p, v) => {
    const from = Number(v); const to = mapSize(from, label);
    ratio = Math.max(ratio, to / from);
    changed++; return `${p}${to}px`;
  });
  // Keep fixed-size text boxes (badges, counters, index marks) large enough for their larger text.
  if (ratio > 1) {
    next = next.replace(/(^|[;\s{])((?:min-)?(?:width|height)\s*:\s*)([0-9.]+)px/g, (m, pre, p, v) => {
      const n = Number(v);
      if (n < 12 || n > 26) return m;
      return `${pre}${p}${Math.round(n * Math.min(ratio, 1.35))}px`;
    });
    next = next.replace(/(line-height\s*:\s*)([0-9.]+)px/g, (_m, p, v) => `${p}${Math.round(Number(v) * ratio)}px`);
  }
  return `${selector}{${next}}`;
});
// Layout rebalance for the larger type: widen the side columns and let multi-word labels wrap
// instead of shrinking or clipping text.
const REBALANCE = `
/* Type scale: label ${L}px, body ${B}px */

/* Readable type scale — column and rail rebalance */
.uv2-workspace { grid-template-columns: 214px 252px minmax(520px, 1fr) 296px; }
@media (min-width: 801px) {
  .uv2-nav-item span, .uv2-nav-group > span { white-space: normal; line-height: 1.25; }
}
.uv2-home-stage { grid-template-rows: 20px 36px auto; gap: 4px; }
.uv2-home-stage-label { min-height: 34px; }
.uv2-home-stage:not(:last-of-type)::after { top: 42px; }
.uv2-home-stage small { font-size: ${L + 1}px; line-height: 1.25; white-space: normal; text-overflow: clip; }
/* Lifecycle stage cards and case tabs: wrap rather than clip */
.uv2-stage-label { flex-direction: column; align-items: flex-start; gap: 1px; }
.uv2-stage-label small, .uv2-stage-skill { white-space: normal; text-overflow: clip; }
.uv2-stage-skill { align-items: flex-start; }
.uv2-case-tabs { flex-wrap: wrap; row-gap: 0; }
@media (max-width: 1370px) {
  .uv2-workspace { grid-template-columns: 188px 244px minmax(480px, 1fr) 264px; }
  .uv2-home-stage-label { padding: 5px 9px; }
  .uv2-home-stage-label::before { margin-right: 5px; }
}
@media (max-width: 1120px) {
  .uv2-workspace { grid-template-columns: 196px 232px minmax(0, 1fr); }
}
@media (max-width: 800px) {
  .uv2-records-panel { max-height: 600px; }
}
@media (max-width: 520px) {
  .uv2-topbar { grid-template-columns: 150px minmax(0, 1fr); }
  .uv2-brand-lockup strong { font-size: ${B + 1}px; white-space: nowrap; }
  .uv2-brand-lockup small { font-size: ${L}px; white-space: nowrap; }
}
`;
writeFileSync(output, out + REBALANCE);
console.log(`remapped ${changed} font sizes -> ${output}`);
