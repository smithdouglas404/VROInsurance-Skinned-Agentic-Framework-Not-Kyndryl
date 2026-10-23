import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("OKR objective cards do not render placeholder money when value inputs are empty", () => {
  const source = readFileSync(new URL("../client/src/pages/dashboard-okr.tsx", import.meta.url), "utf8");
  const tmoSource = readFileSync(new URL("../client/src/pages/dashboard-tmo.tsx", import.meta.url), "utf8");
  const transformerSource = readFileSync(new URL("../client/src/lib/agentDataTransformers.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /Awaiting entry|Not reported|Not recorded/i);
  assert.match(source, /objective\.totalValueImpact\.costSavings == null/);
  assert.match(source, /objective\.totalValueImpact\.revenueImpact == null/);
  assert.match(source, /valueImpactEntries\.length > 0/);
  assert.doesNotMatch(source, /totalValueAggregate|Total value at stake|of value contingent on recovery/i);
  assert.match(source, /label="Key Results"/);
  assert.doesNotMatch(tmoSource, /Awaiting entry|Not reported|Not recorded/i);
  assert.match(tmoSource, /okr\.valueImpact &&/);
  assert.doesNotMatch(transformerSource, /valueImpact: ['"]Awaiting entry['"]/i);
});
