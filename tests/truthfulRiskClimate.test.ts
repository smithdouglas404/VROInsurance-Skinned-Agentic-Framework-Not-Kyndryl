import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { discloseLegacyKpi, discloseRecordedProfits, discloseRecordedClimate, isOnboardingSimulation } from "../shared/dataProvenance";
import * as reported from "../server/reportedSustainability";

const routes = readFileSync("server/routes.ts", "utf8");
function routeHandler(path: string, storage: object) {
  const start = routes.indexOf(`app.get("${path}"`);
  const end = routes.indexOf("\n  });", start) + "\n  });".length;
  assert.ok(start > 0 && end > start);
  const snippet = routes.slice(start, end)
    .replace('await import("./reportedSustainability")', "reported");
  const js = ts.transpileModule(snippet, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText;
  let handler: any;
  new Function("app", "storage", "getRequestConfigId", "cs", "reported", js)(
    { get: (_: string, fn: any) => { handler = fn; } }, storage, async () => "arbitrary-tenant", () => "$", reported,
  );
  return async () => {
    let response: any;
    await handler({}, {
      json: (data: any) => { response = data; },
      status: (status: number) => { throw new Error(`Unexpected HTTP ${status}`); },
    });
    return response;
  };
}

test("arbitrary company climate response never invents missing metrics or sources", async () => {
  const data = await routeHandler("/api/climate-data", {
    getCompanyOverview: async () => ({ companyName: "Unknown Services" }),
    getClimateMetrics: async (_: unknown, configId: string) => { assert.equal(configId, "arbitrary-tenant"); return []; },
  })();
  assert.equal(data.workforce.totalEmployees.value, null);
  assert.equal(data.operational.renewableEnergy.value, null);
  assert.equal(data.operational.fleetElectrification.value, null);
  assert.equal(data.headline.operationalFootprintReduction.value, null);
  assert.equal(data.headline.sbtiValidated, null);
  assert.equal(data.headline.netZeroTargetYear, null);
  assert.equal(data.headline.source, null);
  assert.equal(data.targets.carbonIntensityReduction.target, null);
  assert.deepEqual(data.insights, []);
  assert.match(data.provenance.disclosure, /unreported, not zero/);
});

test("recorded climate zero values and source labels survive without invented targets", async () => {
  const data = await routeHandler("/api/climate-data", {
    getCompanyOverview: async () => ({ companyName: "Curated Services", employees: 0 }),
    getClimateMetrics: async () => [
      { category: "headline", metricName: "operationalFootprintReduction", value: 0, source: "Reviewed disclosure" },
      { category: "targets", metricName: "esgPremiums", value: 0, targetValue: 0, targetYear: 2035 },
    ],
  })();
  assert.equal(data.headline.operationalFootprintReduction.value, 0);
  assert.equal(data.headline.source, "Reviewed disclosure");
  assert.equal(data.provenance.status, "unverified"); // a source label alone is not reviewed evidence
  assert.equal(data.headline.esgPremiumsTarget.value, 0);
  assert.equal(data.targets.esgPremiums.current, 0);
  assert.equal(data.workforce.totalEmployees.value, 0);
  assert.equal(data.headline.operationalFootprintReduction.baseYear, null);
});

test("risk register preserves recorded severity but review topics have unknown assessments", async () => {
  const data = await routeHandler("/api/risk-data", {
    getCompanyOverview: async () => ({ companyName: "Arbitrary Company" }),
    getFullEnterpriseRiskProfile: async (configId: string) => {
      assert.equal(configId, "arbitrary-tenant");
      return { categories: [{ id: "cat", name: "Curated risk", risks: [{ name: "Reviewed entry", severity: "high" }] }] };
    },
  })();
  assert.equal(data.categories[0].subRisks[0].severity, "high");
  assert.equal(data.overview.measurementBasis, null);
  assert.deepEqual(data.overview.largestExposures, []);
  assert.equal(data.source, null);
  assert.ok(data.emergingRisks.keyEmergingRisks.every((r: any) => r.probability === "unknown" && r.impact === "unknown"));
  assert.match(data.provenance.disclosure, /modeled review prompts/);
});

test("only exact legacy KPI generator signatures are masked at read time", () => {
  const legacy = { name: "Example Revenue Growth", source: "Industry-typical estimate for Example", unit: "%", value2023: "5", value2024: "8", target2025: "12" };
  const masked = discloseLegacyKpi(legacy);
  assert.equal(masked.value2024, null);
  assert.equal(legacy.value2024, "8"); // no mutation / DB rewrite
  const curated = { ...legacy, source: "Annual report" };
  assert.equal(discloseLegacyKpi(curated), curated);
  const edited = { ...legacy, value2024: "9" };
  assert.equal(discloseLegacyKpi(edited), edited);
});

test("both central KPI storage readers sanitize without writes or damaging edited/curated rows", async () => {
  const source = readFileSync("server/storage.ts", "utf8");
  const legacy = { name: "Example Revenue Growth", source: "Industry-typical estimate for Example", unit: "%", value2023: "5", value2024: "8", target2025: "12" };
  const curated = { ...legacy, source: "Reviewed annual report" };
  const edited = { ...legacy, value2024: "9" };
  for (const method of ["getDivisionKpis", "getDivisionKpisByConfig"]) {
    const start = source.indexOf(`  async ${method}(`);
    const end = source.indexOf("\n  }", start) + 4;
    assert.ok(start > 0);
    const js = ts.transpileModule(`return { ${source.slice(start, end)} };`, {
      compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
    }).outputText;
    const predicates: unknown[] = [];
    const db = { select: () => ({ from: () => ({ where: async (predicate: unknown) => {
      predicates.push(predicate); return [legacy, curated, edited];
    } }) }) };
    const reader = new Function("db", "divisionKpis", "eq", "discloseLegacyKpi", js)(
      db, { divisionId: "divisionId", configId: "configId" }, (field: string, value: string) => ({ field, value }), discloseLegacyKpi,
    );
    const rows = await reader[method]("scope-id");
    assert.equal(rows[0].value2024, null);
    assert.equal(rows[1], curated);
    assert.equal(rows[2], edited);
    assert.equal(legacy.value2024, "8");
    assert.deepEqual(predicates, [{ field: method === "getDivisionKpis" ? "divisionId" : "configId", value: "scope-id" }]);
  }
});

test("ambiguous stored profits and climate values are preserved but explicitly unverified", () => {
  const row = { profit2023: 42, profit2024: 72 };
  const annotated = discloseRecordedProfits(row);
  assert.equal(annotated.profit2024, 72);
  assert.equal(annotated.profitProvenance.status, "unverified");
  assert.match(annotated.profitProvenance.disclosure, /cannot be distinguished/);
  assert.deepEqual(row, { profit2023: 42, profit2024: 72 });
  const citedSegment = discloseRecordedProfits({
    profit2024: 875,
    description: "FY2024 adjusted operating income before income taxes. Source: Prudential Financial, Inc. 2025 Annual Report, printed p.18.",
  });
  assert.equal(citedSegment.profitProvenance.status, "verified");
  assert.match(citedSegment.profitProvenance.disclosure, /non-GAAP/);
  assert.match(citedSegment.profitProvenance.source, /printed p\.18/);
  const incompleteCitation = discloseRecordedProfits({
    profit2024: 875,
    description: "Prudential Financial, Inc. 2025 Annual Report, printed p.18.",
  });
  assert.equal(incompleteCitation.profitProvenance.status, "unverified");
  const climate = discloseRecordedClimate({ value: 0, source: "Example Sustainability Report" });
  assert.equal(climate.value, 0);
  assert.equal(climate.source, "Example Sustainability Report");
  assert.equal(climate.provenance.status, "unverified");
  const storage = readFileSync("server/storage.ts", "utf8");
  for (const method of ["getDivisions", "getDivision"]) {
    const start = storage.indexOf(`  async ${method}(`);
    assert.match(storage.slice(start, storage.indexOf("\n  }", start)), /discloseRecordedProfits/);
  }
  const start = storage.indexOf("  async getClimateMetrics(");
  const climateReader = storage.slice(start, storage.indexOf("\n  }", start));
  assert.equal(climateReader.match(/map\(discloseRecordedClimate\)/g)?.length, 2);
});

test("onboarding simulation recognition requires an explicit generator marker", () => {
  assert.equal(isOnboardingSimulation({ aiInsight: "AI-generated project for Example transformation" }), true);
  assert.equal(isOnboardingSimulation({ aiInsight: "Modeled simulation — not reported actuals. Delivery assumptions" }), true);
  assert.equal(isOnboardingSimulation({ aiInsight: "Reviewed project analysis" }), false);
});

test("generic writer leaves absent profit and KPIs unknown, scopes dashboard reads", () => {
  const wizard = readFileSync("server/whiteLabelWizard.ts", "utf8");
  const divisionWriter = wizard.slice(wizard.indexOf("const divisionIdMap:"), wizard.indexOf("if (div.okrs", wizard.indexOf("const divisionIdMap:")));
  assert.match(divisionWriter, /profit2024: null/);
  assert.match(divisionWriter, /profit2023: null/);
  assert.doesNotMatch(divisionWriter, /Math\.random|fallbackKpis|Industry-typical estimate/);
  const dashboard = routes.slice(routes.indexOf('app.get("/api/agent-dashboard-data"'), routes.indexOf("const divisionMap", routes.indexOf('app.get("/api/agent-dashboard-data"')));
  assert.match(dashboard, /getDivisions\(cfgId\)/);
  assert.match(dashboard, /getCompanyOverview\(cfgId\)/);
  assert.match(dashboard, /row\.configId === cfgId/);
  assert.match(dashboard, /getOkrsWithKeyResults\(cfgId\)/);
});