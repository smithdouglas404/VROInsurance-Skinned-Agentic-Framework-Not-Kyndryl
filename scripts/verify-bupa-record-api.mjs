// One-off read-only reconciliation of screen data with stored Bupa field values.
// Run with: SKIP_STRATEGY_RESEARCH=1 node --import tsx scripts/verify-bupa-record-api.mjs
import assert from "node:assert/strict";
import { pool } from "../server/db.ts";
import { tenantRecordModules } from "../shared/tenantModuleRecords.ts";

const configId = "3fcab2c4-5700-4058-a7ab-1cb1fe6b828f";
const tables = new Set([
  "divisions", "business_units",
  "projects", "milestones", "resources", "dependencies", "services", "service_dependencies",
  "incidents", "deploy_gates", "interventions", "alerts", "project_metrics", "agent_messages",
  "okrs", "key_results", "division_okrs", "enterprise_risks", "enterprise_risk_categories",
  "division_risks", "risks", "policies", "sops", "business_cases", "project_financials",
  "kpis", "division_kpis", "vro_metrics", "portfolios", "value_streams", "strategic_themes",
  "epics", "capabilities", "features", "stories", "tasks", "arts", "teams", "program_increments", "sprints",
]);
const json = value => JSON.parse(JSON.stringify(value));
const parse = value => typeof value === "string" ? JSON.parse(value) : value;
const client = await pool.connect();
let fieldsCompared = 0;
try {
  await client.query("BEGIN READ ONLY");
  const research = parse((await client.query("SELECT ai_research_data FROM white_label_configs WHERE id=$1", [configId])).rows[0].ai_research_data);
  const analyses = (await client.query("SELECT id, result FROM document_analysis_jobs WHERE config_id=$1 AND status='completed'", [configId])).rows;
  for (const module of tenantRecordModules) {
    const response = await fetch(`https://${process.env.REPLIT_DEV_DOMAIN}/api/tenant-records/${module}`, { headers: { "x-config-id": configId } });
    assert.equal(response.status, 200, `${module}: HTTP ${response.status}`);
    const data = await response.json();
    assert.equal(data.configId, configId);
    for (const group of data.groups) {
      if (tables.has(group.key)) {
        const filter = module === "ocm" ? " AND (metric_key ILIKE '%adoption%' OR metric_key ILIKE '%change%' OR metric_key ILIKE '%training%' OR metric_key ILIKE '%readiness%')" : "";
        const expected = (await client.query(`SELECT * FROM "${group.key}" WHERE config_id=$1${filter} ORDER BY id`, [configId])).rows;
        assert.deepEqual(group.records, json(expected), `${module}/${group.key}: saved field mismatch`);
        fieldsCompared += expected.reduce((sum, row) => sum + Object.keys(row).length, 0);
      } else if (["ocmData", "governanceData"].includes(group.key)) {
        assert.deepEqual(group.records, [research[group.key]]);
      } else if (group.key === "project_okrs") {
        const expected = (await client.query("SELECT id,name,division_id,business_unit_id,okr_objective,okr_key_result,okr_progress FROM projects WHERE config_id=$1 ORDER BY id", [configId])).rows;
        assert.deepEqual(group.records, json(expected));
      } else if (group.key === "historical_sources") {
        for (const source of group.records) {
          const original = parse(analyses.find(row => row.id === source.id).result);
          for (const [key, value] of Object.entries(source)) {
            if (key.startsWith("original_")) assert.deepEqual(value, original.updatedResearch[key.slice(9)]);
            if (key.startsWith("extracted_")) assert.deepEqual(value, original.groundedFacts[key.slice(10)]);
          }
        }
      } else if (group.key === "policy_project_links") {
        const expected = (await client.query("SELECT links.* FROM policy_project_links links JOIN policies p ON p.id=links.policy_id JOIN projects project ON project.id=links.project_id WHERE p.config_id=$1 AND project.config_id=$1 ORDER BY links.id", [configId])).rows;
        assert.deepEqual(group.records, json(expected));
      } else throw new Error(`Unaudited record group: ${group.key}`);
    }
    console.log(`${module}: ${JSON.stringify(Object.fromEntries(data.groups.map(group => [group.key, group.records.length])))}`);
  }
  assert.equal((await fetch(`https://${process.env.REPLIT_DEV_DOMAIN}/api/tenant-records/okrs`)).status, 400);
  console.log(`PASS: ${fieldsCompared} field values matched their database sources, plus complete plans, project OKRs, and retained source sections.`);
} finally {
  await client.query("ROLLBACK");
  client.release();
  await pool.end();
}
