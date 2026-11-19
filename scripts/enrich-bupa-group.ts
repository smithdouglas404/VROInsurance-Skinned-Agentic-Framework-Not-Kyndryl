import assert from "node:assert/strict";
import { pool } from "../server/db";
import { enrichBupaGroup } from "../server/bupaGroupEnrichment";
import { BUPA_GROUP_ID, bupaGroupSegments } from "../shared/bupaGroupReport";
import { bupaSegmentMetrics } from "../shared/bupaGroupRevenue";

const tables = ["white_label_configs", "divisions", "division_kpis", "kpis", "company_overview",
  "enterprise_risks", "enterprise_risk_categories", "policies", "sops", "division_risks",
  "projects", "business_cases", "project_financials", "value_streams", "okrs", "key_results", "services", "climate_metrics"];
async function fingerprints() {
  const result = [];
  for (const table of tables) {
    const key = table === "white_label_configs" ? "id" : "config_id";
    const { rows: [r] } = await pool.query(`SELECT count(*)::int count,
      md5(COALESCE(string_agg(to_jsonb(t)::text,'|' ORDER BY id),'')) hash
      FROM "${table}" t WHERE "${key}" IS DISTINCT FROM $1`, [BUPA_GROUP_ID]);
    result.push(r);
  }
  // Uploaded analysis outputs are immutable, including Bupa Group's originals.
  result.push((await pool.query("SELECT md5(string_agg(to_jsonb(t)::text,'|' ORDER BY id)) hash FROM document_analysis_jobs t")).rows[0]);
  result.push((await pool.query(`SELECT md5(COALESCE(string_agg(to_jsonb(l)::text,'|' ORDER BY l.id),'')) hash
    FROM policy_project_links l JOIN projects p ON p.id=l.project_id WHERE p.config_id <> $1`,[BUPA_GROUP_ID])).rows[0]);
  return result;
}
try {
  const before = await fingerprints();
  console.log(await enrichBupaGroup(BUPA_GROUP_ID));
  assert.deepEqual(await fingerprints(), before, "Other company records or original document analysis changed");
  const { rows: divisions } = await pool.query("SELECT id,profit_2024,profit_2025,parent_id FROM divisions WHERE config_id=$1", [BUPA_GROUP_ID]);
  for (const segment of bupaGroupSegments) {
    const saved = divisions.find(d => d.id === `${BUPA_GROUP_ID}-${segment.key}`);
    assert.ok(saved, segment.name);
    assert.equal(saved.parent_id, segment.parent ? `${BUPA_GROUP_ID}-${segment.parent}` : null);
    if (segment.profit !== undefined) {
      assert.equal(saved.profit_2025, segment.profit); assert.equal(saved.profit_2024, segment.priorProfit);
    }
  }
  const {rows:[source]}=await pool.query("SELECT grounded_facts::jsonb->'bupaGroupReportLibrary' library FROM white_label_configs WHERE id=$1",[BUPA_GROUP_ID]);
  assert.equal(source.library.pageCount,162);
  assert.equal(source.library.pages.length,162);
  assert.equal(new Set(source.library.pages.map((p:any)=>p.pdfPage)).size,162);
  assert.ok(source.library.pages.find((p:any)=>p.printedPage===91).text.includes("1,134"));
  const { rows: [counts] } = await pool.query(`SELECT
    (SELECT count(*) FROM division_kpis WHERE config_id=$1 AND evidence_verified=true) metrics,
    (SELECT count(*) FROM enterprise_risks WHERE config_id=$1) risks,
    (SELECT count(*) FROM policies WHERE config_id=$1) policies,
    (SELECT count(*) FROM sops WHERE config_id=$1) sops`, [BUPA_GROUP_ID]);
  const expectedMetrics = bupaGroupSegments.reduce((sum,s) => sum+bupaSegmentMetrics(s).length,0);
  assert.equal(Number(counts.metrics), expectedMetrics);
  assert.equal(Number(counts.risks), 11);
  assert.equal(Number(counts.policies), 7);
  assert.equal(Number(counts.sops), 7);
  const { rows: [links] } = await pool.query(`SELECT count(*)::int projects,
    count(*) FILTER(WHERE budget_spent IS NOT NULL AND budget_unit='GBP m')::int complete_budgets,
    count(*) FILTER(WHERE EXISTS(SELECT 1 FROM business_cases c WHERE c.config_id=p.config_id AND p.id=ANY(c.linked_projects)))::int linked_cases,
    count(*) FILTER(WHERE EXISTS(SELECT 1 FROM project_financials f WHERE f.config_id=p.config_id AND f.project_id=p.id))::int financials,
    count(*) FILTER(WHERE EXISTS(SELECT 1 FROM value_streams v WHERE v.config_id=p.config_id AND v.id=p.value_stream_id))::int streams,
    count(*) FILTER(WHERE EXISTS(SELECT 1 FROM services s WHERE s.config_id=p.config_id AND s.project_id=p.id))::int services
    FROM projects p WHERE config_id=$1`,[BUPA_GROUP_ID]);
  assert.equal(links.projects,6);
  for(const key of ["complete_budgets","linked_cases","financials","streams","services"]) assert.equal(links[key],links.projects,key);
  console.log("PASS report-backed hierarchy, AER financials and report coverage", counts);
  console.log("PASS linked synthetic delivery model (separate from reported results)",links);
  console.log("PASS Bupa Global, Allianz, all other companies and original extractions unchanged");
} finally { await pool.end(); }
