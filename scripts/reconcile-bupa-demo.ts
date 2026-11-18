import assert from "node:assert/strict";
import { pool } from "../server/db";
import { reconcileBupaDemo } from "../server/bupaDemoReconciliation";
import { BUPA_DEMO_ID } from "../shared/bupaDemoScenario";

const tables = ["white_label_configs", "projects", "business_cases", "project_financials", "divisions", "division_kpis", "kpis", "project_metrics", "okrs", "key_results", "division_okrs", "value_streams", "vro_metrics", "portfolios", "alerts", "division_risks", "document_analysis_jobs", "services", "incidents"];
async function otherTenantFingerprints() {
  const hashes: string[] = [];
  for (const table of tables) {
    const column = table === "white_label_configs" ? "id" : "config_id";
    const { rows: [r] } = await pool.query(
      `SELECT md5(COALESCE(string_agg(to_jsonb(t)::text, '|' ORDER BY id),'')) AS hash FROM "${table}" t WHERE "${column}" IS DISTINCT FROM $1 ${table === "document_analysis_jobs" ? "OR config_id=$1" : ""}`,
      [BUPA_DEMO_ID],
    );
    hashes.push(r.hash);
  }
  return hashes;
}
try {
  const before = await otherTenantFingerprints();
  console.log(await reconcileBupaDemo(BUPA_DEMO_ID));
  assert.deepEqual(await otherTenantFingerprints(), before, "Non-Bupa records changed");
  const { rows: [r] } = await pool.query(`
    SELECT count(*)::int AS projects, sum(budget_total::numeric) AS investment_m,
      count(*) FILTER (WHERE budget_spent ~ '^[0-9.]+$' AND budget_unit='GBP m')::int AS complete_budgets,
      count(*) FILTER (WHERE name LIKE 'Proposed%')::int AS old_names,
      count(*) FILTER (WHERE value_stream_id IS NOT NULL)::int AS linked_streams,
      (SELECT count(*) FROM business_cases c WHERE c.config_id=$1 AND cardinality(c.linked_projects)=1
        AND EXISTS(SELECT 1 FROM projects p2 WHERE p2.id=c.linked_projects[1] AND p2.config_id=c.config_id))::int AS linked_cases,
      (SELECT count(*) FROM division_kpis WHERE config_id=$1 AND value_2024 !~ '^[0-9.]+$')::int AS empty_segment_metrics
    FROM projects WHERE config_id=$1`, [BUPA_DEMO_ID]);
  assert.equal(r.projects, 16);
  assert.equal(r.complete_budgets, r.projects);
  assert.equal(r.old_names, 0);
  assert.equal(r.linked_streams, r.projects);
  assert.equal(r.linked_cases, r.projects);
  assert.equal(r.empty_segment_metrics, 0);
  console.log("PASS Bupa project, budget, business-case and segment-metric links", r);
  console.log("PASS other company records unchanged in all affected tables");
} finally { await pool.end(); }
