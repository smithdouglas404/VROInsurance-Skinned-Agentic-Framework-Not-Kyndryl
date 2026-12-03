import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import * as XLSX from "xlsx";
import { businessCaseIntakeSchema, newBusinessCaseLifecycle } from "../shared/businessCaseLifecycle";
import { createVroPlanningWorkbook, parseVroPlanningWorkbook, syntheticCloudCosts, type WorkbookContext } from "../client/src/lib/vroPlanningWorkbook";
import { currentFocusBillingRecords, previewFocusBillingExport, validateFocusBillingExport } from "../shared/vroFocusBilling";
import { LiveProjectKpis, selectProjectKpis } from "../client/src/components/value/LiveProjectKpis";

function context(): WorkbookContext {
  const intake = businessCaseIntakeSchema.parse({
    entryPoint: "business-case", name: "Claims automation", problem: "Manual intake",
    intendedOutcome: "Faster claims", sponsor: "Sponsor", businessOwner: "Operations",
    divisionId: "segment-1", portfolioId: null, valueStreamId: null, scope: "Claims",
    alternatives: "Keep manual intake", dependencies: "Platform",
    risksAndMitigations: "Monitor quality", accountingType: "mixed", investment: 100000,
    currency: "EUR", documents: [], financials: null, opportunityType: "efficiency",
    criteria: [{ id: "fit", name: "Fit", weight: 100, score: 50, evidence: "Strategy" },
      { id: "economics", name: "Economics", weight: 0, score: 0, evidence: "" }],
    measures: [{ id: "m1", objective: "Service", keyResult: "Reduce effort", kpi: "Time",
      category: "customer", improvementDirection: "lower", baseline: 100, current: 90,
      target: 70, unit: "hours", period: "2026", targetDate: "2026-12-31", owner: "Operations",
      cadence: "quarterly", formula: "Hours per claim" }],
    skillBundle: [{ skillId: "opportunity-assessment", version: "1", trigger: "discovery",
      dependsOn: [], responsibility: "Assess opportunity" }],
    existingProjectId: "p1", existingBenefitId: null,
  });
  return {
    cases: [newBusinessCaseLifecycle({ caseId: "case-1", configId: "tenant-1", actorId: "owner-1", intake })],
    projects: [{ projectId: "p1", name: "Claims", divisionId: "segment-1", divisionName: "P&C",
      cases: [{ id: "case-1", name: "Claims automation" }], annualTechRunEuros: 10.01, aiEnabled: true } as any],
    segments: [{ id: "segment-1", name: "P&C" }],
  };
}
function edited(ctx: WorkbookContext, edit: (book: XLSX.WorkBook) => void) {
  const book = XLSX.read(createVroPlanningWorkbook(ctx, "data", 2026), { type: "array" });
  edit(book);
  return XLSX.write(book, { type: "array", bookType: "xlsx" });
}
test("workbook has instructions and both data tabs; exported costs reconcile to project inputs", () => {
  const ctx = context();
  const buffer = createVroPlanningWorkbook(ctx, "data", 2026);
  const book = XLSX.read(buffer, { type: "array" });
  assert.deepEqual(book.SheetNames, ["Instructions", "Business Case Data", "Cloud & AI Costs"]);
  const parsed = parseVroPlanningWorkbook(buffer, ctx);
  assert.equal(parsed.cases[0].changes.length, 0);
  assert.equal(parsed.cases[0].error, undefined);
  assert.equal(parsed.costs!.billingExport.rows.reduce((s, r) => s + r.cost, 0), 10.01);
  assert.ok(parsed.costs!.billingExport.rows.every(r => r.dataBasis === "planning"));
  assert.equal(syntheticCloudCosts(ctx.projects, 2026).length, 2);
});
test("Excel proposes whitelisted case fields without mutating the case or its approved baseline", () => {
  const ctx = context(); const before = structuredClone(ctx.cases[0]);
  const result = parseVroPlanningWorkbook(edited(ctx, book => {
    book.Sheets["Business Case Data"].F2 = { t: "s", v: "Improved claims intake" };
  }), ctx);
  assert.deepEqual(result.cases[0].changes, ["Title"]);
  assert.equal(result.cases[0].intake!.name, "Improved claims intake");
  assert.deepEqual(ctx.cases[0], before);
  assert.deepEqual(result.cases[0].intake!.measures, before.intake.measures);
});
test("stale versions, protected project links, unknown segments and approved baselines are rejected", () => {
  for (const mutate of [
    (b: XLSX.WorkBook) => { b.Sheets["Business Case Data"].B2 = { t: "n", v: 999 }; },
    (b: XLSX.WorkBook) => { b.Sheets["Business Case Data"].C2 = { t: "s", v: "foreign-project" }; },
    (b: XLSX.WorkBook) => { b.Sheets["Business Case Data"].K2 = { t: "s", v: "foreign-segment" }; },
  ]) {
    const ctx = context();
    const result = parseVroPlanningWorkbook(edited(ctx, b => {
      b.Sheets["Business Case Data"].F2 = { t: "s", v: "Proposed name" }; mutate(b);
    }), ctx);
    assert.ok(result.cases[0].error);
    assert.equal(result.cases[0].intake, undefined);
  }
  const ctx = context(); ctx.cases[0].stage = "converted";
  const result = parseVroPlanningWorkbook(edited(ctx, b => {
    b.Sheets["Business Case Data"].F2 = { t: "s", v: "Proposed name" };
  }), ctx);
  assert.match(result.cases[0].error!, /amendment/);
});
test("template blanks retain fields; formulas and unknown projects cannot be imported", () => {
  const ctx = context();
  assert.equal(parseVroPlanningWorkbook(createVroPlanningWorkbook(ctx, "template"), ctx).cases[0].changes.length, 0);
  assert.throws(() => parseVroPlanningWorkbook(edited(ctx, b => {
    b.Sheets["Business Case Data"].F2 = { t: "s", v: "Calculated", f: '"Calculated"' };
  }), ctx), /paste values/);
  assert.throws(() => parseVroPlanningWorkbook(edited(ctx, b => {
    b.Sheets["Cloud & AI Costs"].H2 = { t: "s", v: "foreign-project" };
  }), ctx), /unknown project/);
});
test("Excel date cells are accepted and Business Case IDs can be derived from a valid project", () => {
  const ctx = context();
  const result = parseVroPlanningWorkbook(edited(ctx, b => {
    b.Sheets["Cloud & AI Costs"].D2 = { t: "n", v: 46023, z: "yyyy-mm-dd" };
    b.Sheets["Cloud & AI Costs"].I2 = { t: "s", v: "" };
  }), ctx);
  assert.equal(result.costs!.billingExport.rows[0].billingPeriod.start, "2026-01-01");
});
test("planning and source costs stay separate; current revisions retain one resource input", () => {
  const data = validateFocusBillingExport({ provider: "Cloud & AI", sourceExportName: "costs.xlsx", rows: [
    { provider: "Azure", resource: "Compute", billingPeriod: { start: "2026-01-01", end: "2026-12-31" }, currency: "EUR", cost: 12, dataBasis: "planning" },
    { provider: "Azure", resource: "Compute", billingPeriod: { start: "2026-01-01", end: "2026-12-31" }, currency: "EUR", cost: 8, dataBasis: "source" },
  ] });
  assert.deepEqual(previewFocusBillingExport(data).totalsByBasis, { planning: { EUR: 12 }, source: { EUR: 8 } });
  const original = { ...data.rows[0], provider: "Azure", projectId: "p1", periodStart: "2026-01-01", periodEnd: "2026-12-31",
    sourceRow: { dataBasis: "planning" }, importedAt: "2026-01-01T00:00:00Z" };
  const correction = { ...original, cost: 20, importedAt: "2026-01-02T00:00:00Z" };
  const source = { ...original, sourceRow: { dataBasis: "source" } };
  const current = currentFocusBillingRecords([original, correction, source]);
  assert.equal(current.length, 2);
  assert.equal(current.find(r => r.sourceRow.dataBasis === "planning")!.cost, 20);
});
test("new KPI assignments and value changes resolve into both linked views by reference", () => {
  const response: any = {
    kpis: [{ id: "k1", name: "Claim quality", currentValue: "90" }],
    coverage: { projects: [{ projectId: "p1" }], metrics: [{
      metricId: "k1", scope: { type: "division", name: "P&C" }, projectLinks: [],
    }] },
  };
  assert.equal(selectProjectKpis(response, "p1").length, 0);
  response.coverage.metrics[0].projectLinks.push({ projectId: "p1", basis: "related", reason: "Contribution" });
  assert.equal(selectProjectKpis(response, "p1")[0].kpi.currentValue, "90");
  response.kpis[0].currentValue = "95";
  assert.equal(selectProjectKpis(response, "p1")[0].kpi.currentValue, "95");
  assert.equal(selectProjectKpis(response, "foreign-project").length, 0);
  assert.equal(context().cases[0].intake.measures[0].current, 90);
});

test("linked project KPI cards omit rows with no usable current or target value", () => {
  const response: any = {
    kpis: [{ id: "unknown-kpi", name: "Unknown metric", currentValue: "NaN", targetValue: "N/A", unit: "%" }],
    coverage: {
      projects: [{ projectId: "p1" }],
      metrics: [{ metricId: "unknown-kpi", projectLinks: [{ projectId: "p1", basis: "direct", reason: "Direct reference" }] }],
    },
  };
  assert.equal(selectProjectKpis(response, "p1").length, 0);
  response.kpis[0].currentValue = 0;
  assert.equal(selectProjectKpis(response, "p1")[0].kpi.currentValue, 0);
});
test("linked project details use the approved KPI card layout with project mapping at its bottom", () => {
  const client = new QueryClient();
  client.setQueryData(["/api/kpis", { configId: "tenant-1" }], {
    kpis: [{ id: "kpi-1", name: "Activated customer records with valid consent lineage",
      projectId: "p1", category: "Customer", currentValue: "94%", targetValue: "94%",
      reportingPeriod: "FY2026", dataSource: "Customer operations system", improvementDirection: "higher" }],
    coverage: {
      projects: [{ projectId: "p1" }],
      metrics: [{ metricId: "kpi-1", status: "on-track", statusReason: "Approved target met (higher is better).",
        scope: { type: "project", id: "p1", name: "Consent-aware customer data activation" },
        projectLinks: [{ projectId: "p1", projectName: "Consent-aware customer data activation",
          basis: "direct", reason: "KPI row contains a validated direct project reference." }],
        warnings: [] }],
    },
  });
  const markup = renderToStaticMarkup(React.createElement(Router, { hook: () => ["/project/p1", () => undefined] },
    React.createElement(QueryClientProvider, { client },
      React.createElement(LiveProjectKpis, { configId: "tenant-1", projectId: "p1" }))));
  client.clear();
  assert.match(markup, /Customer/);
  assert.match(markup, /On Track/);
  assert.match(markup, /Activated customer records with valid consent lineage/);
  assert.match(markup, /94%<\/span><span[^>]*>target 94%/);
  assert.match(markup, /Project scope:<\/span> Consent-aware customer data activation/);
  assert.match(markup, /Period\/source:<\/span> FY2026 · Customer operations system/);
  assert.match(markup, /href="\/project\/p1"/);
  assert.match(markup, /direct/i);
  assert.match(markup, /KPI row contains a validated direct project reference\./);
  assert.ok(markup.indexOf("Period/source:") < markup.lastIndexOf("Consent-aware customer data activation"),
    "The linked project belongs below the KPI evidence on the same card.");
});
