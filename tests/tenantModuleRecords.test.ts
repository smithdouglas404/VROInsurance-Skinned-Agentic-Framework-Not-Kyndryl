import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { isTenantRecordModule, tenantRecordModules } from "../shared/tenantModuleRecords.ts";
import { loadTenantModuleRecords, registerTenantModuleRecordRoutes } from "../server/tenantModuleRecords.ts";

test("all module reads use the requested tenant and preserve saved nulls, text and simulation markers", async () => {
  for (const module of tenantRecordModules) {
    const queries: string[] = [];
    const result = await loadTenantModuleRecords("bupa-only", module, async (sql, params) => {
      queries.push(sql);
      assert.deepEqual(params, ["bupa-only"]);
      assert.match(sql, /^SELECT /);
      if (sql.includes("FROM white_label_configs")) return { rows: [{
        id: "bupa-only", company_name: "Bupa Global",
        ai_research_data: { ocmData: { trainingPrograms: [{ name: "Original program", enrolled: null }] }, governanceData: { boardSize: null, complianceItems: [{ name: "Original control" }] } },
      }] };
      assert.match(sql, /config_id = \$1/);
      if (sql.includes("FROM document_analysis_jobs")) return { rows: [] };
      return { rows: [{ id: "saved-1", config_id: "bupa-only", name: "Original saved record", status: "simulated", actual: null }] };
    });
    assert.equal(result?.configId, "bupa-only");
    assert.equal(result?.module, module);
    const savedRows = result!.groups.flatMap(group => group.records).filter(row => row.id);
    assert.ok(savedRows.length);
    assert.ok(savedRows.every(row => row.actual === null && row.status === "simulated"));
    if (module === "governance") {
      assert.ok(queries.some(sql => /policy.config_id = \$1 AND project.config_id = \$1/.test(sql)));
      assert.equal(result?.groups[0].records[0].boardSize, null);
    }
    if (module === "ocm") assert.deepEqual(result?.groups[0].records[0].trainingPrograms, [{ name: "Original program", enrolled: null }]);
    if (module === "okrs") assert.ok(queries.some(sql => sql.includes("okr_objective, okr_key_result, okr_progress")));
  }
});

test("retained report data stays visible as historical evidence, never merged into active records", async () => {
  const result = await loadTenantModuleRecords("bupa-only", "okrs", async (sql, params) => {
    assert.deepEqual(params, ["bupa-only"]);
    if (sql.includes("FROM white_label_configs")) return { rows: [{ id: "bupa-only", company_name: "Bupa Global" }] };
    if (sql.includes("FROM document_analysis_jobs")) return { rows: [{
      id: "original-analysis", created_at: "2026-10-10", result: {
        groundedFacts: { source: "Bupa Group annual report", strategicObjectives: [{ objective: "Source objective", target: null }] },
        updatedResearch: { strategicPlan: { name: "Saved original plan" } },
      },
    }] };
    return { rows: [] };
  });
  assert.equal(result?.groups.find(g => g.key === "okrs")?.records.length, 0);
  const historical = result?.groups.find(g => g.key === "historical_sources")?.records[0];
  assert.match(String(historical?.status), /not adopted/);
  assert.match(String(historical?.scope), /not standalone Bupa Global/);
  assert.deepEqual(historical?.extracted_strategicObjectives, [{ objective: "Source objective", target: null }]);
});

test("unknown tenants return no records, and malformed saved plans fail explicitly", async () => {
  assert.equal(await loadTenantModuleRecords("missing", "projects", async () => ({ rows: [] })), null);
  await assert.rejects(loadTenantModuleRecords("bupa", "ocm", async () => ({ rows: [{
    company_name: "Bupa", ai_research_data: "{broken",
  }] })));
  assert.equal(isTenantRecordModule("projects; DELETE FROM projects"), false);
});

test("public read route requires an explicit tenant, rejects unknown modules, and has no write route", async () => {
  const app = express();
  const calls: string[] = [];
  registerTenantModuleRecordRoutes(app, async (configId, module) => {
    calls.push(configId);
    return { configId, module, companyName: configId, groups: [] };
  }, async req => {
    const id = req.get("x-config-id");
    if (!id) throw new Error("missing");
    return id;
  });
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as { port: number };
  const url = `http://127.0.0.1:${address.port}/api/tenant-records/okrs`;
  try {
    assert.equal((await fetch(url)).status, 400);
    for (const tenant of ["bupa", "allianz"]) {
      const response = await fetch(url, { headers: { "x-config-id": tenant } });
      assert.equal(response.status, 200);
      assert.match(response.headers.get("cache-control")!, /no-store/);
      assert.equal((await response.json()).configId, tenant);
    }
    assert.equal((await fetch(url.replace("okrs", "unknown"), { headers: { "x-config-id": "bupa" } })).status, 404);
    assert.equal((await fetch(url, { method: "POST", headers: { "x-config-id": "bupa" } })).status, 404);
    assert.deepEqual(calls, ["bupa", "allianz"]);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test("every requested screen includes the saved-records panel and client guards against tenant mismatch", () => {
  for (const [file, module] of [
    ["dashboard-ocm.tsx", "ocm"], ["dashboard-governance.tsx", "governance"],
    ["dashboard-risk.tsx", "risk"], ["dashboard-okr.tsx", "okrs"], ["AiopsObservabilityPage.tsx", "aiops"],
  ]) {
    assert.ok(readFileSync(`client/src/pages/${file}`, "utf8").includes(`<SavedTenantRecords module="${module}"`));
  }
  const dashboard = readFileSync("client/src/pages/dashboard.tsx", "utf8");
  for (const module of ["segments", "projects", "kpis", "business-cases"]) assert.ok(dashboard.includes(`<SavedTenantRecords module="${module}"`));
  const client = readFileSync("client/src/components/SavedTenantRecords.tsx", "utf8");
  assert.match(client, /queryKey: \["saved-tenant-records", config.id, module\]/);
  assert.match(client, /result.configId !== config.id/);
  assert.ok(client.includes('"x-config-id": config.id'));
});

test("segment records retain saved relationship identifiers and keep historical divisions separate", async () => {
  const result = await loadTenantModuleRecords("bupa", "segments", async (sql, values) => {
    assert.deepEqual(values, ["bupa"]);
    if (sql.includes("FROM white_label_configs")) return { rows: [{ company_name: "Bupa Global" }] };
    if (sql.includes("FROM document_analysis_jobs")) return { rows: [{
      id: "old-source", result: { updatedResearch: { divisions: [{ id: "group-region", name: "Bupa Group region" }] } },
    }] };
    if (sql.includes('FROM "divisions"')) return { rows: [{ id: "saved-service-line", config_id: "bupa", parent_id: null }] };
    if (sql.includes('FROM "projects"')) return { rows: [{ id: "saved-project", config_id: "bupa", division_id: "saved-service-line" }] };
    if (/FROM "division_(kpis|okrs|risks)"/.test(sql)) return { rows: [{ id: "saved-measure", config_id: "bupa", division_id: "saved-service-line" }] };
    return { rows: [] };
  });
  assert.deepEqual(result?.groups.find(g => g.key === "divisions")?.records.map(r => r.id), ["saved-service-line"]);
  for (const key of ["projects", "division_kpis", "division_okrs", "division_risks"]) {
    assert.equal(result?.groups.find(g => g.key === key)?.records[0].division_id, "saved-service-line");
  }
  assert.deepEqual(result?.groups.find(g => g.key === "historical_sources")?.records[0].original_divisions, [{ id: "group-region", name: "Bupa Group region" }]);
});
