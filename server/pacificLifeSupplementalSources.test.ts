import assert from "node:assert/strict";
import test from "node:test";
import {
  extractAnimatedCounterEndValues,
  isPacificLifeSupplementalTarget,
  PACIFIC_LIFE_PRECISE_ANNUAL_CONFIRMATIONS,
  PACIFIC_LIFE_SUPPLEMENTAL_FACTS,
} from "./pacificLifeSupplementalSources";
import { PACIFIC_LIFE_REPORT_CONFIG_ID } from "./pacificLifeReportReconciliation";

test("supplemental registry has stable unique ids and Pacific Life scope", () => {
  assert.equal(PACIFIC_LIFE_SUPPLEMENTAL_FACTS.length, 16);
  assert.equal(new Set(PACIFIC_LIFE_SUPPLEMENTAL_FACTS.map((fact) => fact.id)).size, 16);
  assert.ok(PACIFIC_LIFE_SUPPLEMENTAL_FACTS.every((fact) =>
    fact.scope === "Pacific Life" && fact.sourceUrl.startsWith("https://www.pacificlife.com/")));
});

test("exact target guard excludes Pacific Life Re and every other config", () => {
  assert.equal(isPacificLifeSupplementalTarget(PACIFIC_LIFE_REPORT_CONFIG_ID, "Pacific Life"), true);
  assert.equal(isPacificLifeSupplementalTarget(PACIFIC_LIFE_REPORT_CONFIG_ID, "Pacific Life Re"), false);
  assert.equal(isPacificLifeSupplementalTarget("default", "Pacific Life"), false);
});

test("animated counters use raw end-value attributes rather than visible zero text", () => {
  const raw = `
    <div data-animating-numbers-end-value="9.7"><span>0</span>M</div>
    <div data-animating-numbers-end-value='2.6'><span>0</span>M</div>
    <div data-animating-numbers-end-value="21"><span>0</span>K</div>
    <div data-animating-numbers-end-value="19.4"><span>0</span>M</div>
    <div data-animating-numbers-end-value="5"><span>0</span>M+</div>
    <div data-animating-numbers-end-value="3.6"><span>0</span>M</div>
    <div data-animating-numbers-end-value="18.1"><span>0</span>B</div>
    <div data-animating-numbers-end-value="485"><span>0</span>M</div>
    <div data-animating-numbers-end-value="22"><span>0</span></div>`;
  assert.deepEqual(extractAnimatedCounterEndValues(raw), [9.7, 2.6, 21, 19.4, 5, 3.6, 18.1, 485, 22]);
});

test("CSR periods preserve cumulative, annual, commitment, and geographic qualifiers", () => {
  const byId = new Map(PACIFIC_LIFE_SUPPLEMENTAL_FACTS.map((fact) => [fact.id, fact]));
  assert.equal(byId.get("giving")?.displayValue, "$9.7M");
  assert.equal(byId.get("ocean")?.period, "Cumulative to date; includes $800,000 in 2025");
  assert.match(byId.get("seniors")?.period ?? "", /through 2030/);
  assert.match(byId.get("college")?.displayValue ?? "", /including \$1M\+ in 2025/);
  assert.equal(byId.get("impact-housing")?.displayValue, "$485M");
  assert.equal(byId.get("cleanups")?.displayValue, "22 in 8 cities");
});

test("PDF facts retain rating dates, footnotes, and precise annual-report values", () => {
  const ratings = PACIFIC_LIFE_SUPPLEMENTAL_FACTS.filter((fact) => fact.unit === "rating");
  assert.deepEqual(ratings.map((fact) => fact.displayValue), ["A+", "AA-", "Aa3", "AA-"]);
  assert.ok(ratings.every((fact) =>
    fact.period === "As of March 17, 2026" && fact.qualifiers.some((q) => q.includes("not a statement of fact"))));
  assert.equal(PACIFIC_LIFE_SUPPLEMENTAL_FACTS.find((fact) => fact.id === "fortune-rank")?.period, "Ranking as of June 2026");
  assert.equal(PACIFIC_LIFE_SUPPLEMENTAL_FACTS.find((fact) => fact.id === "years-in-business")?.displayValue, "158");
  assert.deepEqual(PACIFIC_LIFE_PRECISE_ANNUAL_CONFIRMATIONS.map((item) => item.value), ["$275.1B", "$18.8B", "$16.4B"]);
});