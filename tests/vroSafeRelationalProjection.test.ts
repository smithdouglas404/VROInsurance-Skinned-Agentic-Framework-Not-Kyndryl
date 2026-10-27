import assert from "node:assert/strict";
import test from "node:test";
import { buildSafeRelationalProjectionPlan } from "../server/vroSafeRelationalProjection";

const rows = {
  strategicThemes: [{ id: "theme-1", configId: "tenant-a", name: "Reliable growth", portfolioId: "portfolio-1", createdAt: new Date("2026-01-01T00:00:00Z") }],
  portfolios: [{ id: "portfolio-1", configId: "tenant-a", name: "Core portfolio", status: "active" }],
  valueStreams: [{ id: "stream-1", configId: "tenant-a", name: "Claims", portfolioId: "portfolio-1" }],
  arts: [{ id: "art-1", configId: "tenant-a", name: "Claims ART", portfolioId: "portfolio-1", valueStreamId: "stream-1" }],
  teams: [{ id: "team-1", configId: "tenant-a", name: "Claims team", artId: "art-1" }],
  programIncrements: [{ id: "pi-1", configId: "tenant-a", name: "PI 1", artId: "art-1", objectives: '[{"name":"Reduce cycle time"}]' }],
  epics: [{ id: "epic-1", configId: "tenant-a", name: "Claims modernization", portfolioId: "portfolio-1", valueStreamId: "stream-1", wsjfScore: "18" }],
  capabilities: [{ id: "cap-1", configId: "tenant-a", name: "Digital intake", epicId: "epic-1", valueStreamId: "stream-1" }],
  features: [{ id: "feature-1", configId: "tenant-a", name: "Guided intake", projectId: "project-1", storyPoints: "13" }],
  stories: [{ id: "story-1", configId: "tenant-a", name: "Capture claim details", projectId: "project-1", featureId: "feature-1", assignedTeam: "team-1" }],
  tasks: [{ id: "task-1", configId: "tenant-a", name: "Add form validation", projectId: "project-1", featureId: "feature-1", storyId: "story-1" }],
  sprints: [{ id: "sprint-1", configId: "tenant-a", name: "Sprint 1", programIncrementId: "pi-1", teamId: "team-1" }],
  projects: [{ id: "project-1", configId: "tenant-a", name: "Claims project", portfolioId: "portfolio-1", artId: "art-1", teamId: "team-1", safeStage: "implementing", currentPi: "pi-1" }],
};

test("SAFe relational preview maps existing records and only links exact tenant-local IDs", () => {
  const before = structuredClone(rows);
  const plan = buildSafeRelationalProjectionPlan("tenant-a", rows);

  assert.equal(plan.projections.length, 13);
  assert.equal(plan.entityCounts.safe_strategic_theme, 1);
  assert.equal(plan.entityCounts.safe_portfolio, 1);
  assert.equal(plan.entityCounts.safe_iteration, 1);
  assert.equal(plan.unresolvedReferences.length, 0);

  const theme = plan.projections.find(item => item.mappedEntityType === "safe_strategic_theme");
  assert.equal(theme?.mappedEntityId, "theme-1");
  assert.equal(theme?.sourceRecordKey, "strategic_themes:theme-1");
  assert.equal(theme?.sourceEvidence?.effectiveDateNotAsserted, true);
  assert.equal(theme?.relationships?.[0]?.predicate, "contains_strategic_theme");
  assert.equal(theme?.relationships?.[0]?.direction, "incoming");
  assert.equal(plan.projections.every(projection => projection.promoteSourceIdentity), true);

  const task = plan.projections.find(item => item.mappedEntityType === "safe_task");
  assert.deepEqual(
    task?.relationships?.map(link => link.predicate).sort(),
    ["belongs_to_project", "implements_story", "supports_feature"],
  );
  assert.equal(task?.relationships?.every(link => link.referenceOnly), true);
  assert.deepEqual(rows, before, "planning must not mutate source rows");
});

test("SAFe relational preview reports unresolved foreign keys without fabricating target nodes", () => {
  const sample = structuredClone(rows);
  sample.strategicThemes.push({
    id: "theme-orphan",
    configId: "tenant-a",
    name: "Unlinked theme",
    portfolioId: "missing-portfolio",
  });
  const plan = buildSafeRelationalProjectionPlan("tenant-a", sample);
  const orphan = plan.projections.find(item => item.mappedEntityId === "theme-orphan");

  assert.equal(plan.unresolvedReferences.length, 1);
  assert.deepEqual(plan.unresolvedReferences[0], {
    sourceTable: "strategic_themes",
    sourceId: "theme-orphan",
    sourceField: "portfolioId",
    targetType: "safe_portfolio",
    targetId: "missing-portfolio",
  });
  assert.equal(orphan?.relationships?.length, 0);
  assert.equal(plan.projections.some(item => item.mappedEntityId === "missing-portfolio"), false);
});

test("SAFe projection preserves text-form source values and source identities", () => {
  const plan = buildSafeRelationalProjectionPlan("tenant-a", rows);
  const epic = plan.projections.find(item => item.mappedEntityType === "safe_portfolio_epic");
  const wsjf = epic?.values.find(value => value.targetField === "wsjfScore");

  assert.equal(wsjf?.value, "18");
  assert.equal(wsjf?.sourceColumnId, "epics.wsjfScore");
  assert.equal(epic?.mappedEntityId, "epic-1");
  assert.equal(epic?.mappingVersion, "safe-relational-projection:1");
});
