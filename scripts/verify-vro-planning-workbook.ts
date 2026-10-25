import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { and, eq } from "drizzle-orm";
import { db, pool } from "../server/db";
import { vroFocusBillingRecords } from "../shared/schema";
import { ALLIANZ_VRO_CONFIG_ID } from "../shared/vroAgent";
import { isOpportunityRecord, type BusinessCaseLifecycle } from "../shared/businessCaseLifecycle";
import { createVroPlanningWorkbook, parseVroPlanningWorkbook } from "../client/src/lib/vroPlanningWorkbook";

const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const headers = { "x-config-id": ALLIANZ_VRO_CONFIG_ID, "x-vro-demo-persona": "admin", "Content-Type": "application/json" };
async function request(path: string, options: RequestInit = {}) {
  const response = await fetch(`${base}${path}`, { ...options, headers: { ...headers, ...options.headers } });
  const body = await response.json();
  if (!response.ok) throw new Error(`${path}: ${response.status} ${body.error || ""}`);
  return body;
}
const sourceName = `Workbook verification ${randomUUID()}.xlsx`;
try {
  assert.equal((await request("/api/white-label/active")).id, ALLIANZ_VRO_CONFIG_ID);
  const [lifecycle, objectives] = await Promise.all([
    request("/api/business-case-lifecycle"), request("/api/vro-objectives"),
  ]);
  assert.equal(objectives.configId, ALLIANZ_VRO_CONFIG_ID);
  const context = {
    cases: lifecycle.cases.map((c: { lifecycle: BusinessCaseLifecycle }) => c.lifecycle)
      .filter((c: BusinessCaseLifecycle) => !isOpportunityRecord(c)),
    projects: objectives.projects, segments: lifecycle.divisions,
  };
  const data = createVroPlanningWorkbook(context, "data");
  const template = createVroPlanningWorkbook(context, "template");
  const parsed = parseVroPlanningWorkbook(data, context);
  assert.ok(parsed.cases.every(c => !c.error && c.changes.length === 0));
  assert.ok(parsed.costs, "Current project inputs must supply planning cost rows.");
  assert.ok(parsed.costs.billingExport.rows.every(row => row.dataBasis === "planning"));
  await mkdir("generated-artifacts/vro-workbooks", { recursive: true });
  await writeFile("generated-artifacts/vro-workbooks/Allianz-VRO-current-data.xlsx", Buffer.from(data));
  await writeFile("generated-artifacts/vro-workbooks/Allianz-VRO-template.xlsx", Buffer.from(template));
  const receipt: Record<string, unknown> = {
    businessCases: context.cases.length, planningRows: parsed.costs.billingExport.rows.length,
    unchangedCaseRoundTrip: true, planningBasisOnly: true, filesGenerated: true,
  };
  if (process.argv.includes("--verify-import")) {
    const row = { ...parsed.costs.billingExport.rows[0], resource: "Workbook verification",
      resourceId: randomUUID(), cost: 100, dataBasis: "planning" };
    const input = {
      billingExport: { provider: "Cloud & AI", sourceExportName: sourceName, rows: [row] },
      mappings: [{ rowIndex: 0, projectId: parsed.costs.mappings[0].projectId }],
      approval: { approved: true, rationale: "Temporary planning-workbook verification; no provider bill or savings approval." },
    };
    const post = () => request("/api/vro/focus-billing/import", { method: "POST", body: JSON.stringify(input) });
    const results = await Promise.all([post(), post()]);
    assert.equal(results.reduce((sum, r) => sum + r.importedRows, 0), 1, "Concurrent retries must not duplicate costs.");
    row.cost = 125;
    assert.equal((await post()).importedRows, 1, "A reviewed cost correction creates a revision.");
    const current = await request("/api/vro/focus-billing");
    const visible = current.records.filter((r: any) => r.sourceExportName === sourceName);
    assert.equal(visible.length, 1);
    assert.equal(Number(visible[0].cost), 125);
    assert.equal(visible[0].sourceRow.dataBasis, "planning");
    assert.ok(visible[0].sourceRow.replacesRecordId);
    const history = await db.select().from(vroFocusBillingRecords).where(and(
      eq(vroFocusBillingRecords.configId, ALLIANZ_VRO_CONFIG_ID), eq(vroFocusBillingRecords.sourceExportName, sourceName),
    ));
    assert.equal(history.length, 2, "The earlier cost evidence must remain intact.");
    const denied = await fetch(`${base}/api/vro/focus-billing/import`, {
      method: "POST", headers: { ...headers, "x-vro-demo-persona": "cfo" }, body: JSON.stringify(input),
    });
    assert.equal(denied.status, 403);
    Object.assign(receipt, { concurrentRetryIsIdempotent: true, correctionRetainsHistory: true,
      currentCostNotDoubleCounted: true, nonAdminDenied: true });
  }
  console.log(JSON.stringify(receipt));
} finally {
  await db.delete(vroFocusBillingRecords).where(and(
    eq(vroFocusBillingRecords.configId, ALLIANZ_VRO_CONFIG_ID),
    eq(vroFocusBillingRecords.sourceExportName, sourceName),
  ));
  await pool.end();
}
