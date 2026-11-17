// Compare live, read-only segment responses with saved tenant-owned relationships.
import assert from "node:assert/strict";
import { pool } from "../server/db.ts";
const tenants = ["3fcab2c4-5700-4058-a7ab-1cb1fe6b828f", "25ceec90-c1a0-49ad-9a7c-8e141695a0ac"];
const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const ids = rows => rows.map(row => row.id).sort();
const client = await pool.connect();
try {
  await client.query("BEGIN READ ONLY");
  for (const tenant of tenants) {
    const divisions = (await client.query("SELECT id,name FROM divisions WHERE config_id=$1 ORDER BY id", [tenant])).rows;
    const response = await fetch(`${base}/api/projects/enriched`, { headers: { "x-config-id": tenant } });
    assert.equal(response.status, 200);
    const projects = await response.json();
    for (const division of divisions) {
      const response = await fetch(`${base}/api/divisions/${encodeURIComponent(division.id)}/full`, { headers: { "x-config-id": tenant } });
      assert.equal(response.status, 200);
      const saved = await response.json();
      assert.equal(saved.division.id, division.id);
      assert.equal(saved.division.configId, tenant);
      const counts = {};
      for (const [key, table] of [["kpis", "division_kpis"], ["okrs", "division_okrs"], ["risks", "division_risks"], ["projects", "projects"]]) {
        const expected = (await client.query(`SELECT id FROM "${table}" WHERE config_id=$1 AND division_id=$2 ORDER BY id`, [tenant, division.id])).rows;
        const actual = key === "projects" ? projects.filter(project => project.divisionId === division.id) : saved[key];
        assert.deepEqual(ids(actual), ids(expected), `${division.name}: ${key} has missing or unrelated links`);
        counts[key] = actual.length;
      }
      console.log(`${division.name}: ${JSON.stringify(counts)}`);
      assert.equal((await fetch(`${base}/api/divisions/${encodeURIComponent(division.id)}/full`, { headers: { "x-config-id": "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de" } })).status, 404);
    }
  }
  console.log("PASS: every saved Bupa segment link matched its own tenant; Allianz requests could not read these segment details.");
} finally {
  await client.query("ROLLBACK");
  client.release();
  await pool.end();
}
