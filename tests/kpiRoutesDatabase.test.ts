import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { inArray } from "drizzle-orm";
import { db } from "../server/db";
import { storage, getRequestConfigId, invalidateConfigCache } from "../server/storage";
import { ensureKpiEntrySchema } from "../server/kpiEntrySchema";
import { registerKpiRoutes } from "../server/kpiRoutes";
import { isAuthenticated } from "../server/replit_integrations/auth/replitAuth";
import { whiteLabelConfigs, projects, divisions, divisionKpis, kpis } from "../shared/schema";

test("real KPI handlers persist scoped PostgreSQL edits and retain division context", {
  skip: !process.env.DATABASE_URL,
}, async t => {
  const tag = randomUUID();
  const tenantA = `kpi-test-a-${tag}`, tenantB = `kpi-test-b-${tag}`;
  const projectA = `kpi-project-a-${tag}`, projectB = `kpi-project-b-${tag}`;
  const divisionA = `kpi-division-a-${tag}`, divisionB = `kpi-division-b-${tag}`;
  const reportedId = `kpi-reported-${tag}`;
  const configs = [tenantA, tenantB];
  t.after(async () => {
    await db.delete(kpis).where(inArray(kpis.configId, configs));
    await db.delete(divisionKpis).where(inArray(divisionKpis.configId, configs));
    await db.delete(projects).where(inArray(projects.configId, configs));
    await db.delete(divisions).where(inArray(divisions.configId, configs));
    await db.delete(whiteLabelConfigs).where(inArray(whiteLabelConfigs.id, configs));
    invalidateConfigCache();
  });
  await ensureKpiEntrySchema();
  await ensureKpiEntrySchema(); // Startup DDL must be safe to replay.
  await db.insert(whiteLabelConfigs).values([
    { id: tenantA, companyName: `KPI test A ${tag}`, status: "draft" },
    { id: tenantB, companyName: `KPI test B ${tag}`, status: "draft" },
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
  registerKpiRoutes(app, { storage, getRequestConfigId, isAuthenticated });
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  async function request(method: string, path: string, body?: unknown, tenant = tenantA) {
    const response = await fetch(`${base}${path}`, {
      method, headers: { "content-type": "application/json", "x-config-id": tenant },
      body: body === undefined ? undefined : JSON.stringify(body),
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
  assert.equal(persisted.configId, tenantA);
  assert.equal((await request("PATCH", `/api/kpis/${id}`, { currentValue: "0" })).status, 200);
  assert.equal((await storage.getKpis(projectA, undefined, tenantA))[0].currentValue, "0");
  assert.equal((await request("PATCH", `/api/kpis/${id}`, { name: "Attack" }, tenantB)).status, 404);
  assert.equal((await request("POST", "/api/kpis", { ...data, projectId: projectB })).status, 400);
  assert.equal((await request("POST", "/api/kpis", { ...data, businessUnitId: divisionB })).status, 400);
  assert.equal((await request("PATCH", `/api/kpis/${id}`, { configId: tenantB })).status, 400);
  assert.equal((await request("PATCH", `/api/kpis/${reportedId}`, data)).status, 404);
  const read = await request("GET", "/api/kpis");
  assert.equal(read.body.canEdit, true);
  assert.equal(read.body.kpis.length, 2);
  assert.equal(read.body.kpis.find((row: any) => row.id === reportedId).currentValue, "More than 10");
  assert.equal(read.body.coverage.summary.directProjectMetrics, 1);
  assert.equal((await request("GET", "/api/kpis", undefined, tenantB)).body.kpis.length, 0);
});