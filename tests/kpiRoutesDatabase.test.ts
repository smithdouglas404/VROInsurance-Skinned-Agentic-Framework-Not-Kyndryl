import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { eq, inArray, sql } from "drizzle-orm";
import { db } from "../server/db";
import { storage, getRequestConfigId, invalidateConfigCache } from "../server/storage";
import { ensureKpiEntrySchema } from "../server/kpiEntrySchema";
import { registerKpiRoutes } from "../server/kpiRoutes";
import { accessPolicy } from "../server/roleMiddleware";
import {
  whiteLabelConfigs, projects, divisions, divisionKpis, kpis, kpiChangeHistory, tenantUserRoles,
} from "../shared/schema";

test("real KPI handlers persist scoped PostgreSQL edits and retain division context", {
  skip: !process.env.DATABASE_URL,
}, async t => {
  const tag = randomUUID();
  const tenantA = `kpi-test-a-${tag}`, tenantB = `kpi-test-b-${tag}`;
  const projectA = `kpi-project-a-${tag}`, projectB = `kpi-project-b-${tag}`;
  const divisionA = `kpi-division-a-${tag}`, divisionB = `kpi-division-b-${tag}`;
  const reportedId = `kpi-reported-${tag}`;
  const editorA = `kpi-editor-a-${tag}`, editorB = `kpi-editor-b-${tag}`;
  const adminA = `kpi-admin-a-${tag}`;
  const viewerA = `kpi-viewer-a-${tag}`, outsider = `kpi-outsider-${tag}`;
  const configs = [tenantA, tenantB];
  t.after(async () => {
    // ALTER takes a table lock. Keeping disable/delete/enable in one transaction
    // ensures no other session can mutate append-only history while unguarded.
    await db.transaction(async tx => {
      await tx.execute(sql`ALTER TABLE kpi_change_history DISABLE TRIGGER kpi_history_immutable`);
      await tx.delete(kpiChangeHistory).where(inArray(kpiChangeHistory.configId, configs));
      await tx.delete(kpis).where(inArray(kpis.configId, configs));
      await tx.delete(divisionKpis).where(inArray(divisionKpis.configId, configs));
      await tx.delete(projects).where(inArray(projects.configId, configs));
      await tx.delete(divisions).where(inArray(divisions.configId, configs));
      await tx.delete(tenantUserRoles).where(inArray(tenantUserRoles.configId, configs));
      await tx.delete(whiteLabelConfigs).where(inArray(whiteLabelConfigs.id, configs));
      await tx.execute(sql`ALTER TABLE kpi_change_history ENABLE TRIGGER kpi_history_immutable`);
    });
    invalidateConfigCache();
  });
  // Startup DDL must be safe to replay, including concurrent app/test startup.
  await Promise.all([ensureKpiEntrySchema(), ensureKpiEntrySchema()]);
  await db.insert(whiteLabelConfigs).values([
    { id: tenantA, companyName: `KPI test A ${tag}`, status: "draft" },
    { id: tenantB, companyName: `KPI test B ${tag}`, status: "draft" },
  ]);
  await db.insert(tenantUserRoles).values([
    { configId: tenantA, userId: editorA, role: "editor" },
    { configId: tenantA, userId: adminA, role: "admin" },
    { configId: tenantA, userId: viewerA, role: "viewer" },
    { configId: tenantB, userId: editorB, role: "editor" },
  ]);
  await db.insert(divisions).values([
    { id: divisionA, name: "Test division A", configId: tenantA },
    { id: divisionB, name: "Test division B", configId: tenantB },
  ]);
  await db.insert(projects).values([
    { id: projectA, name: "Test project A", divisionId: divisionA, configId: tenantA },
    { id: projectB, name: "Test project B", divisionId: divisionB, configId: tenantB },
  ]);
  await db.insert(divisionKpis).values({
    id: reportedId, divisionId: divisionA, name: "Reported test fact", configId: tenantA,
    value2024: "More than 10", target2025: "Not disclosed", source: "Test fixture report",
  });
  invalidateConfigCache();
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const userId = req.header("x-test-auth-user");
    req.isAuthenticated = () => Boolean(userId);
    if (userId) {
      const expiresAt = userId === "expired"
        ? Math.floor(Date.now() / 1000) - 60
        : Math.floor(Date.now() / 1000) + 3600;
      req.user = {
        claims: { sub: userId, exp: expiresAt },
        expires_at: expiresAt,
      };
    }
    next();
  });
  app.use("/api", accessPolicy.writeBoundary);
  registerKpiRoutes(app, {
    storage,
    getRequestConfigId,
    requireEditor: accessPolicy.requireRoles("admin", "editor"),
    requireHistoryReader: accessPolicy.requireRoles("admin", "editor", "viewer"),
  });
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  async function request(
    method: string,
    path: string,
    body?: unknown,
    tenant = tenantA,
    user: string | null = editorA,
  ) {
    const headers: Record<string, string> = {
      "content-type": "application/json", "x-config-id": tenant,
    };
    if (user) headers["x-test-auth-user"] = user;
    const requestBody = method === "PATCH" && body && typeof body === "object" &&
      !Object.prototype.hasOwnProperty.call(body, "changeReason")
      ? { ...body, changeReason: "Database test correction" } : body;
    const response = await fetch(`${base}${path}`, {
      method, headers,
      body: requestBody === undefined ? undefined : JSON.stringify(requestBody),
    });
    return { status: response.status, body: await response.json() as any };
  }
  const data = {
    name: "Test project KPI", projectId: projectA, businessUnitId: divisionA,
    currentValue: null, targetValue: "0", unit: "count", dataSource: "Test project register",
    improvementDirection: "lower", reportingPeriod: "Q2 2026",
  };
  const created = await request("POST", "/api/kpis", data);
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const id = created.body.kpi.id;
  const persisted = (await storage.getKpis(projectA, undefined, tenantA))[0];
  assert.equal(persisted.currentValue, null);
  assert.equal(persisted.targetValue, "0");
  assert.equal(persisted.improvementDirection, "lower");
  assert.equal(persisted.reportingPeriod, "Q2 2026");
  assert.equal(persisted.entryOrigin, "owner_entered");
  assert.equal(persisted.configId, tenantA);
  let history = (await request("GET", `/api/kpis/${id}/history`)).body.history;
  assert.equal(history.length, 1);
  assert.equal(history[0].changeKind, "created");
  assert.equal(history[0].before, null);
  assert.equal(history[0].after.currentValue, null);
  assert.equal(history[0].actorId, editorA);
  assert.equal(history[0].changeReason, "Initial project KPI recorded");

  assert.equal((await request("PATCH", `/api/kpis/${id}`, { currentValue: "0" })).status, 200);
  assert.equal((await storage.getKpis(projectA, undefined, tenantA))[0].currentValue, "0");
  assert.equal((await request("PATCH", `/api/kpis/${id}`, {
    targetValue: "5", changeReason: "Target approved by steering committee",
  })).status, 200);
  assert.equal((await request("PATCH", `/api/kpis/${id}`, {
    currentValue: "2", targetValue: "6", changeReason: "Quarterly result and target approval",
  })).status, 200);
  assert.equal((await request("PATCH", `/api/kpis/${id}`, {
    dataSource: "Corrected evidence register",
    dataSourceUrl: "https://example.org/evidence/v2",
    changeReason: "Evidence reference refreshed",
  })).status, 200);
  assert.equal((await request("PATCH", `/api/kpis/${id}`, {
    currentValue: null, changeReason: "Result withdrawn pending validation",
  })).status, 200);
  const [unchangedSegmentTarget] = await db.select({ target: divisionKpis.target2025 })
    .from(divisionKpis).where(eq(divisionKpis.id, reportedId));
  assert.equal(unchangedSegmentTarget.target, "Not disclosed",
    "editing a project observation must never rewrite the source-owned segment target");

  history = (await request("GET", `/api/kpis/${id}/history`)).body.history;
  assert.deepEqual(history.slice(0, 5).map((item: any) => item.changeKind), [
    "result_correction", "evidence_update", "target_and_result_change",
    "approved_target_change", "result_correction",
  ]);
  const evidence = history.find((item: any) => item.changeKind === "evidence_update");
  assert.equal(evidence.before.dataSource, "Test project register");
  assert.equal(evidence.before.dataSourceUrl, null);
  assert.equal(evidence.after.dataSource, "Corrected evidence register");
  assert.equal(evidence.after.dataSourceUrl, "https://example.org/evidence/v2");
  assert.equal(history[0].after.currentValue, null);
  assert.equal(history[0].actorId, editorA);

  const auditCount = history.length;
  assert.equal((await request("PATCH", `/api/kpis/${id}`, {
    currentValue: null, changeReason: "Repeated unchanged submission",
  })).status, 200);
  assert.equal((await request("PATCH", `/api/kpis/${id}`, {
    currentValue: "not-a-number", changeReason: "Invalid attempted edit",
  })).status, 400);
  assert.equal((await request("GET", `/api/kpis/${id}/history`)).body.history.length, auditCount);

  assert.equal((await request("PATCH", `/api/kpis/${id}`, {
    currentValue: "3", changeReason: "Spoof attempt", actorId: editorB,
  })).status, 400);
  assert.equal((await request("PATCH", `/api/kpis/${id}`, {
    currentValue: "3", changeReason: "",
  })).status, 400);
  assert.equal((await request("PATCH", `/api/kpis/${id}`, {
    currentValue: "3", changeReason: "x".repeat(2001),
  })).status, 400);

  assert.equal((await request("PATCH", `/api/kpis/${id}`, { name: "Attack" }, tenantB, editorB)).status, 404);
  assert.equal((await request("GET", `/api/kpis/${id}/history`, undefined, tenantB, editorB)).status, 404);
  assert.equal((await request("POST", "/api/kpis", { ...data, projectId: projectB })).status, 400);
  assert.equal((await request("POST", "/api/kpis", { ...data, businessUnitId: divisionB })).status, 400);
  assert.equal((await request("PATCH", `/api/kpis/${id}`, { configId: tenantB })).status, 403);
  const protectedSourceUpdate = await request("PATCH", `/api/kpis/${reportedId}`, data);
  assert.equal(protectedSourceUpdate.status, 400);
  assert.match(protectedSourceUpdate.body.error, /source correction/i);
  const read = await request("GET", "/api/kpis");
  assert.equal(read.body.canEdit, true);
  assert.equal(read.body.canViewHistory, true);
  assert.equal(read.body.kpis.length, 2);
  assert.equal(read.body.kpis.find((row: any) => row.id === reportedId).currentValue, "More than 10");
  assert.equal(read.body.coverage.summary.directProjectMetrics, 1);
  assert.equal((await request("GET", "/api/kpis", undefined, tenantB)).body.kpis.length, 0);

  const beforeDeniedWrites = (await storage.getKpis(projectA, undefined, tenantA)).length;
  for (const [user, status, canViewHistory, historyStatus] of [
    [viewerA, 403, true, 200],
    [outsider, 403, false, 403],
    [null, 401, false, 401],
    ["expired", 401, false, 401],
  ] as const) {
    const deniedRead = await request("GET", "/api/kpis", undefined, tenantA, user);
    assert.equal(deniedRead.status, 200);
    assert.equal(deniedRead.body.canEdit, false, String(user));
    assert.equal(deniedRead.body.canViewHistory, canViewHistory, String(user));
    const historyRead = await request("GET", `/api/kpis/${id}/history`, undefined, tenantA, user);
    assert.equal(historyRead.status, historyStatus, String(user));
    assert.equal((await request("POST", "/api/kpis", {
      ...data, name: `Denied ${String(user)}`,
    }, tenantA, user)).status, status);
    assert.equal((await request("PATCH", `/api/kpis/${id}`, {
      name: `Denied ${String(user)}`,
    }, tenantA, user)).status, status);
  }
  for (const user of [editorA, viewerA, adminA]) {
    assert.equal((await request("GET", `/api/kpis/${id}/history`, undefined, tenantA, user)).status, 200, user);
  }
  assert.equal((await request("GET", `/api/kpis/${id}/history`, undefined, tenantA, editorB)).status, 403);
  assert.equal((await request("GET", `/api/kpis/${id}/history`, undefined, tenantB, editorB)).status, 404);
  assert.equal((await request("GET", "/api/kpis", undefined, tenantB, editorA)).body.canEdit, false);
  assert.equal((await request("POST", "/api/kpis", {
    ...data, projectId: projectB, businessUnitId: divisionB,
  }, tenantB, editorA)).status, 403);
  assert.equal((await storage.getKpis(projectA, undefined, tenantA)).length, beforeDeniedWrites);

  const rollbackId = `kpi-rollback-${tag}`;
  await assert.rejects(
    storage.scoped(tenantA).createKpiWithHistory({ ...data, id: rollbackId }, {
      actorId: editorA, changeReason: " ",
    }),
  );
  assert.equal((await storage.getKpis(undefined, undefined, tenantA))
    .some(row => row.id === rollbackId), false, "live insert rolls back when audit insertion fails");

  const originalHistory = await db.select().from(kpiChangeHistory)
    .where(eq(kpiChangeHistory.kpiId, id));
  await assert.rejects(db.transaction(async tx => {
    await tx.update(kpiChangeHistory).set({ changeReason: "tampered" })
      .where(eq(kpiChangeHistory.kpiId, id));
    throw new Error("mutation unexpectedly succeeded");
  }), /immutable/i);
  await assert.rejects(db.transaction(async tx => {
    await tx.delete(kpiChangeHistory).where(eq(kpiChangeHistory.kpiId, id));
    throw new Error("mutation unexpectedly succeeded");
  }), /immutable/i);
  // TRUNCATE necessarily targets the whole live table, so the explicit throw
  // guarantees rollback even if the immutability trigger has regressed.
  await assert.rejects(db.transaction(async tx => {
    await tx.execute(sql`TRUNCATE ONLY kpi_change_history`);
    throw new Error("mutation unexpectedly succeeded");
  }), /immutable/i);
  assert.equal((await db.select().from(kpiChangeHistory)
    .where(eq(kpiChangeHistory.kpiId, id))).length, originalHistory.length);

  const [simultaneousA, simultaneousB] = await Promise.all([
    request("PATCH", `/api/kpis/${id}`, {
      currentValue: "7", changeReason: "Concurrent correction A",
    }),
    request("PATCH", `/api/kpis/${id}`, {
      currentValue: "8", changeReason: "Concurrent correction B",
    }),
  ]);
  assert.equal(simultaneousA.status, 200, JSON.stringify(simultaneousA.body));
  assert.equal(simultaneousB.status, 200, JSON.stringify(simultaneousB.body));
  history = (await request("GET", `/api/kpis/${id}/history`)).body.history;
  const chronological = [...history].reverse();
  for (let index = 1; index < chronological.length; index++) {
    assert.deepEqual(chronological[index].before, chronological[index - 1].after,
      `history revision ${index} must continue from its predecessor`);
  }
});