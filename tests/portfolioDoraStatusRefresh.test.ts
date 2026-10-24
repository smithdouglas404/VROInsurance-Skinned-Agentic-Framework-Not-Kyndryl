import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import type { Project } from "../shared/schema";
import { auditTrail, projects } from "../shared/schema";
import { buildPortfolioDoraSummary } from "../server/portfolioDora";
import { generateDoraMetrics } from "../server/observabilityAgent";
import { EDITABLE_PROJECT_STATUSES, getProjectStatus, normalizeEditableProjectStatus, summarizeProjectStatuses } from "../shared/projectStatus";
import { ALLIANZ_VRO_CONFIG_ID } from "../shared/vroAgent";
import { db } from "../server/db";
import { updateProjectStatusTx } from "../server/projectStatusUpdate";
import { randomUUID } from "node:crypto";

function project(id: string, configId: string, status: string, predictability: string): Project {
  return {
    id,
    configId,
    name: id,
    status,
    predictability,
    budgetSpent: null,
    budgetTotal: null,
  } as Project;
}

test("project status changes refresh the open-project DORA aggregate without changing synthetic project readings", () => {
  const configId = "fixture-pmo";
  const target = project("fixture-target", configId, "active", "80%");
  const peer = project("fixture-peer", configId, "active", "60%");
  const foreign = project("fixture-foreign", "another-fixture", "active", "100%");
  const initial = buildPortfolioDoraSummary([target, peer, foreign], configId);
  const targetDrilldownBefore = generateDoraMetrics(target.id);

  // Model an authorized project lifecycle update using an immutable fixture;
  // no shared tenant or Allianz data is written.
  const updatedTarget = { ...target, status: "completed" };
  const refreshed = buildPortfolioDoraSummary([updatedTarget, peer, foreign], configId);
  const targetDrilldownAfter = generateDoraMetrics(target.id);

  assert.equal(initial.projectCount, 2);
  assert.deepEqual(initial.projects.map(row => row.projectId).sort(), [target.id, peer.id].sort());
  assert.equal(refreshed.projectCount, 1);
  assert.deepEqual(refreshed.projects.map(row => row.projectId), [peer.id]);
  assert.notEqual(
    initial.averages.deploymentFrequencyPerWeek,
    refreshed.averages.deploymentFrequencyPerWeek,
    "the portfolio mean must be recomputed from the current open-project set",
  );
  assert.equal(refreshed.averages.deploymentFrequencyPerWeek, generateDoraMetrics(peer.id).deploymentFrequencyPerWeek);
  assert.equal(refreshed.averages.deliveryPredictability, 60);

  // The per-project drilldown remains deterministically stable and explicitly
  // synthetic; lifecycle status is not used to manufacture DORA observations.
  assert.deepEqual(targetDrilldownAfter, targetDrilldownBefore);
  assert.equal(targetDrilldownAfter.source, "simulated");
  assert.deepEqual(targetDrilldownAfter, generateDoraMetrics(target.id));
});

test("project status editor accepts canonical values and documented aliases only", () => {
  assert.deepEqual(EDITABLE_PROJECT_STATUSES, [
    "planning", "on-track", "at-risk", "critical", "delayed", "blocked",
    "on-hold", "completed", "cancelled",
  ]);
  assert.equal(normalizeEditableProjectStatus("active"), "on-track");
  assert.equal(normalizeEditableProjectStatus("At Risk"), "at-risk");
  assert.equal(normalizeEditableProjectStatus("done"), "completed");
  assert.equal(normalizeEditableProjectStatus("unknown-status"), null);
  assert.equal(normalizeEditableProjectStatus({ status: "completed" }), null);
});

test("Y04 rollback-only status save refreshes PMO, the linked Value Stream and project detail without persisting", {
  skip: process.env.RUN_DB_INTEGRATION !== "1" || process.env.NODE_ENV !== "development" || process.env.REPLIT_DEPLOYMENT === "1",
  timeout: 120_000,
}, async () => {
  const actorId = `y04-rollback-${randomUUID()}`;
  const rollback = new Error("intentional Y04 fixture rollback");
  let projectId = "";
  let originalStatus: string | null = null;
  try {
    await db.transaction(async tx => {
      const rows = await tx.select().from(projects).where(eq(projects.configId, ALLIANZ_VRO_CONFIG_ID));
      const target = rows.find(row => row.valueStreamId && !["completed", "cancelled"].includes(getProjectStatus(row.status).key));
      assert.ok(target, "the Allianz development tenant needs an open project linked to a Value Stream for the rollback fixture");
      projectId = target.id;
      originalStatus = target.status ?? null;
      const before = buildPortfolioDoraSummary(rows, ALLIANZ_VRO_CONFIG_ID);
      const beforeStream = summarizeProjectStatuses(rows.filter(row => row.valueStreamId === target.valueStreamId));
      const updated = await updateProjectStatusTx(tx, {
        configId: ALLIANZ_VRO_CONFIG_ID,
        projectId: target.id,
        projectName: target.name,
        previousStatus: originalStatus,
        status: "completed",
        actorId,
      });
      assert.equal(updated?.status, "completed");

      const refreshedRows = await tx.select().from(projects).where(eq(projects.configId, ALLIANZ_VRO_CONFIG_ID));
      const refreshed = buildPortfolioDoraSummary(refreshedRows, ALLIANZ_VRO_CONFIG_ID);
      const refreshedStream = summarizeProjectStatuses(refreshedRows.filter(row => row.valueStreamId === target.valueStreamId));
      assert.equal(refreshed.projectCount, before.projectCount - 1);
      assert.deepEqual(refreshed.projects.some(project => project.projectId === target.id), false);
      assert.notDeepEqual(refreshedStream.byStatus, beforeStream.byStatus);
      const updatedProject = refreshedRows.find(row => row.id === target.id);
      assert.equal(updatedProject?.status, "completed");
      assert.equal(updatedProject?.valueStreamId, target.valueStreamId);
      const audits = await tx.select().from(auditTrail).where(eq(auditTrail.userId, actorId));
      assert.equal(audits.length, 1);
      assert.equal(audits[0].actionType, "project.status.changed");
      assert.equal(JSON.parse(audits[0].metadata || "{}").previousStatus, originalStatus);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }

  const [persisted] = await db.select({ status: projects.status }).from(projects).where(eq(projects.id, projectId));
  assert.equal(persisted?.status ?? null, originalStatus, "project status must be unchanged after rollback");
  const persistedAudits = await db.select().from(auditTrail).where(eq(auditTrail.userId, actorId));
  assert.equal(persistedAudits.length, 0, "audit row must roll back with the fixture");
});
