import { test } from "node:test";
import assert from "node:assert/strict";
import { shouldGenerateObservability, normalizeCatalog } from "../server/observabilityGenerator";

test("shouldGenerateObservability gates on the attempt marker", () => {
  assert.equal(shouldGenerateObservability(null), true);
  assert.equal(shouldGenerateObservability({}), true);
  assert.equal(shouldGenerateObservability({ observabilityGeneratedAt: new Date().toISOString() }), false);
});

test("normalizeCatalog assigns stable unique slugs and clamps SLOs", () => {
  const cat = normalizeCatalog({
    services: [
      { name: "Quote Engine", tier: "tier-0", availability: 99.9, errorRate: 0.005, latencyMs: 200 },
      { name: "Quote Engine", tier: "tier-1" }, // dup name → unique slug
    ],
    dependencies: [],
    sops: [],
  } as any);
  assert.equal(cat.services.length, 2);
  assert.notEqual(cat.services[0].slug, cat.services[1].slug);
  // availability given as percentage (99.9) normalized to fraction
  assert.ok(cat.services[0].slo!.availability > 0.9 && cat.services[0].slo!.availability <= 1);
});

test("normalizeCatalog drops dependencies referencing unknown slugs", () => {
  const cat = normalizeCatalog({
    services: [
      { name: "A", tier: "tier-1" },
      { name: "B", tier: "tier-2" },
    ],
    dependencies: [
      { upstreamSlug: "a", downstreamSlug: "b", criticality: "high" },
      { upstreamSlug: "a", downstreamSlug: "ghost", criticality: "low" }, // dangling → dropped
      { upstreamSlug: "a", downstreamSlug: "a", criticality: "low" }, // self → dropped
    ],
  } as any);
  assert.equal(cat.dependencies.length, 1);
  assert.equal(cat.dependencies[0].upstreamSlug, "a");
  assert.equal(cat.dependencies[0].downstreamSlug, "b");
});
