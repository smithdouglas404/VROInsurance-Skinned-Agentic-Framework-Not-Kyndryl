import test from "node:test";
import assert from "node:assert/strict";
import { renameInText, metlifeInsight } from "../server/metlifeEnrichment";
import { METLIFE_NEWS, METLIFE_PROJECTS, METLIFE_SEGMENT_KPIS, METLIFE_VALUE_STREAMS } from "../shared/metlifeProfile";

test("renameInText replaces full and truncated project names only", () => {
  assert.equal(renameInText("Required for Pet Insurance Product.", "Pet Insurance Product Launch", "MIM Partnerships"), "Required for MIM Partnerships.");
  assert.equal(renameInText("Pet Insurance Product Launch - MVP", "Pet Insurance Product Launch", "X"), "X - MVP");
  assert.equal(renameInText("Pet care", "Pet Insurance Product Launch", "X"), "Pet care");
});

test("MetLife profile: every segment has >=3 projects, dated sourced news and reported KPIs", () => {
  for (const seg of Object.keys(METLIFE_VALUE_STREAMS)) {
    assert.ok(METLIFE_PROJECTS.filter(p => p.segment === seg).length >= 3, seg);
    assert.ok(METLIFE_SEGMENT_KPIS[seg].length >= 3, seg);
  }
  for (const n of METLIFE_NEWS) {
    assert.match(n.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(n.url, /^https:\/\/[^/]+\/.+/);
    assert.doesNotMatch(n.url, /newsroom\/$/);
  }
  const slugs = new Set(METLIFE_PROJECTS.map(p => p.slug));
  for (const n of METLIFE_NEWS) for (const p of n.projects) assert.ok(slugs.has(p), p);
  for (const p of METLIFE_PROJECTS) assert.ok(p.source.length > 0 && p.features.length === 3);
});

test("MetLife executive insight links to known projects and parses", () => {
  const [, , risks, opps] = metlifeInsight("cfg");
  const slugs = new Set(METLIFE_PROJECTS.map(p => `cfg-${p.slug}`));
  for (const r of [...JSON.parse(risks), ...JSON.parse(opps)]) assert.ok(slugs.has(r.linkedProjectId), r.linkedProjectId);
});

test("MetLife saved external context lists linked dated news only for MetLife", async () => {
  const { getSavedExternalContext } = await import("../server/externalForcesContext");
  const { METLIFE_CONFIG_ID } = await import("../shared/metlifeProfile");
  const ctx = getSavedExternalContext(METLIFE_CONFIG_ID, `${METLIFE_CONFIG_ID}-metlife-investment-management-capability-build`, "x", "MetLife, Inc.");
  assert.ok(ctx && ctx.forces.some(f => f.headline.includes("PineBridge")));
  assert.equal(getSavedExternalContext("other", `other-metlife-investment-management-capability-build`, "x", "MetLife, Inc."), null);
});
