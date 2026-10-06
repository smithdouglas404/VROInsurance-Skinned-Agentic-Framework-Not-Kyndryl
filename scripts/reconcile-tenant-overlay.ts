import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { pool } from "../server/db";
import { overlayTenantData } from "../server/tenantOverlay";

// Explicit ID only. This is the same non-destructive path offered by onboarding.
// No active-tenant default, no paid AI, no purge, no delete, no reseed.
const configId = process.argv[2];
if (!configId) throw new Error("Provide an exact tenant ID.");
try {
  const tables = (await pool.query(`select table_name from information_schema.columns
    where table_schema='public' and column_name='config_id'
    and table_name in (select table_name from information_schema.columns where table_schema='public' and column_name='id')`)).rows.map(row => row.table_name as string);
  const snapshot = async () => {
    const result: Record<string, string[]> = {};
    for (const table of tables) {
      if (!/^[a-z_]+$/.test(table)) throw new Error("Invalid table name");
      result[table] = (await pool.query(`select id::text from "${table}" where config_id=$1 order by id`, [configId])).rows.map(row => row.id);
    }
    return result;
  };
  const before = await snapshot();
  const financials = (await pool.query("select * from project_financials where config_id=$1 order by id", [configId])).rows;
   const projectMoney = (await pool.query("select id,budget_total,budget_spent,budget_unit,expected_roi,roi_value from projects where config_id=$1 order by id", [configId])).rows;
   // Risk and score are derived integrity fields; authored content, money,
   // approval evidence and all other fields must remain byte-for-byte intact.
   const cases = (await pool.query("select id,md5((to_jsonb(b)-'risk_level'-'go_no_go_score')::text) fingerprint from business_cases b where config_id=$1 order by id", [configId])).rows;
   const configsBefore = (await pool.query("select id,applied_at from white_label_configs order by id")).rows;
  let result: unknown;
  let auditError: string | undefined;
  try { result = await overlayTenantData(configId); }
  catch (error) { auditError = (error as Error).message; }
  const after = await snapshot();
  for (const table of tables) {
    const retained = new Set(after[table]);
    assert.ok(before[table].every(id => retained.has(id)), `Overlay removed a record from ${table}`);
  }
  const currentFinancials = (await pool.query("select * from project_financials where config_id=$1 order by id", [configId])).rows;
   const currentProjectMoney = (await pool.query("select id,budget_total,budget_spent,budget_unit,expected_roi,roi_value from projects where config_id=$1 order by id", [configId])).rows;
   for (const saved of projectMoney) {
     const current = currentProjectMoney.find(row => row.id === saved.id);
     assert.ok(current, "Existing project must be retained");
     for (const [key, value] of Object.entries(saved)) {
       if (value != null && String(value).trim() !== "") assert.deepEqual(current[key], value, `Saved project money changed: ${saved.id}.${key}`);
     }
   }
  for (const before of financials) {
    const after = currentFinancials.find(row => row.id === before.id);
    assert.ok(after, "Existing financial row must be retained");
    for (const [key, value] of Object.entries(before)) {
      if (value != null && String(value).trim() !== "") assert.deepEqual(after[key], value, `Saved financial value changed: ${before.id}.${key}`);
    }
  }
   assert.deepEqual((await pool.query("select id,md5((to_jsonb(b)-'risk_level'-'go_no_go_score')::text) fingerprint from business_cases b where config_id=$1 order by id", [configId])).rows, cases, "Authored business cases must not be reset by overlay");
   assert.deepEqual((await pool.query("select id,applied_at from white_label_configs order by id")).rows, configsBefore, "Repair must not switch the active tenant");
  const report = { configId, result, auditError, recordsRetained: true, financialsPreserved: true, businessCasesPreserved: true,
    counts: Object.fromEntries(tables.map(table => [table, { before: before[table].length, after: after[table].length }])) };
  await mkdir("reports", { recursive: true });
   await writeFile(`reports/tenant-overlay-audit-${configId.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`, JSON.stringify({ ...report, activeTenantPreserved: true }, null, 2));
  console.log(JSON.stringify({ result, auditError, recordsRetained: true, financialsPreserved: true, businessCasesPreserved: true }, null, 2));
  if (auditError) process.exitCode = 1;
} finally { await pool.end(); }
