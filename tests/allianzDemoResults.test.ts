import assert from "node:assert/strict";
import test from "node:test";
import { ALLIANZ_DEMO_ID, allianzDemoTarget, buildAllianzDivisionResults } from "../shared/allianzDemoResults";
import { serializeKeyResults } from "../server/keyResults";

test("Allianz operating results are deterministic, populated, varied and linked to KPIs", () => {
  const variants = ["Property-Casualty", "Life/Health", "Asset Management", "Corporate and Other"]
    .map((name, index) => buildAllianzDivisionResults(`${ALLIANZ_DEMO_ID}-${index}`, name));
  for (const [index, result] of variants.entries()) {
    assert.deepEqual(result, buildAllianzDivisionResults(`${ALLIANZ_DEMO_ID}-${index}`, ["Property-Casualty", "Life/Health", "Asset Management", "Corporate and Other"][index]));
    assert.equal(result.keyResults.length, 3);
    for (const kr of result.keyResults) {
      assert.ok(kr.progress > 0 && kr.progress <= 100);
      assert.ok(kr.target > kr.progress && kr.target <= 100);
      assert.ok(result.kpis.some(kpi => kpi.id === kr.kpiId && kpi.current === kr.progress && kpi.target === kr.target));
      assert.equal(kr.measurementBasis, "synthetic");
      assert.doesNotMatch(kr.result, /modeled|unmeasured|not reported|proposed|requires approval/i);
    }
    assert.equal(JSON.parse(serializeKeyResults(result.keyResults))[0].measurementBasis, "synthetic");
  }
  assert.ok(new Set(variants.flatMap(result => result.keyResults.map(kr => kr.progress))).size > 6);
});

test("demo financial targets do not fabricate missing actual values", () => {
  assert.equal(allianzDemoTarget("Total business volume", "21,100"), 22366);
  assert.equal(allianzDemoTarget("Operating profit", "-565"), -497.2);
  assert.equal(allianzDemoTarget("Total revenues", "—"), null);
  assert.equal(allianzDemoTarget("Total revenues", "Not disclosed"), null);
});
