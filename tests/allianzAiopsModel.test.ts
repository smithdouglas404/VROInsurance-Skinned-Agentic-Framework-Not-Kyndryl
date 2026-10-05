import { test } from "node:test";
import assert from "node:assert/strict";
import { ALLIANZ_AIOPS_NOTICE, ALLIANZ_CATALOG_PROJECTS, buildAllianzProjectService, buildSyntheticIncidentResolution } from "../server/allianzAiopsModel";

test("project-specific synthetic AIOps services have stable identities and explicit provenance", () => {
  const project = { id: "allianz-project-1", name: "Customer Experience Reinvention" };
  const first = buildAllianzProjectService("allianz-config", project);
  assert.deepEqual(first, buildAllianzProjectService("allianz-config", project));
  assert.equal(first.projectId, project.id);
  assert.equal(first.slo.source, "simulated");
  assert.equal(first.slo.observed, false);
  assert.ok(first.description.includes(ALLIANZ_AIOPS_NOTICE));
  assert.ok(first.slo.latencyMs > 0 && first.slo.availability < 1);
});

test("proposed work packages receive telemetry targets without implying deployment", () => {
  const service = buildAllianzProjectService("allianz-config", {
    id: "allianz-modeled-work-claims", name: "Claims routing proposal",
  });
  assert.equal(service.status, "healthy");
  assert.match(service.description, /does not indicate deployment or delivery completion/);
});

test("synthetic work-package service signals follow the varied delivery state", () => {
  const service = buildAllianzProjectService("allianz-config", {
    id: "allianz-modeled-work-claims", name: "Claims routing", status: "at-risk",
  });
  assert.equal(service.status, "degraded");
  assert.doesNotMatch(service.description, /does not indicate deployment/);
});

test("existing catalog gaps have explicit domain-aligned project mappings", () => {
  assert.match(ALLIANZ_CATALOG_PROJECTS["premium-underwriting-api"], /underwriting/);
  assert.match(ALLIANZ_CATALOG_PROJECTS["lifeportal-online"], /Life\/Health/);
  assert.match(ALLIANZ_CATALOG_PROJECTS["iam-manager"], /Cybersecurity/);
});

test("missing synthetic resolution history is internally ordered and clearly labeled", () => {
  const incident = { id: "demo-incident", startedAt: new Date("2026-10-01T10:00:00Z"), timeline: [] };
  const result = buildSyntheticIncidentResolution(incident, new Date("2026-10-05T10:00:00Z"))!;
  assert.ok(result.resolvedAt > incident.startedAt);
  assert.match(String(result.timeline[0].detail), /modeled scenario, not observed/);
  assert.equal(result.timeline[0].action, "resolved");
  assert.deepEqual(result, buildSyntheticIncidentResolution(incident, new Date("2026-10-05T10:00:00Z")));
});
