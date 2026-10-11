// NO-AI white-label IMPORT endpoint regression tests.
//
// The import path (`POST /api/white-label/import`) onboards a company from a
// pre-built ResearchResult JSON WITHOUT spending any Replit AI credits — the
// intended workflow where the user's own Claude Code subscription produces the
// data and the app merely stores + applies it via
// `applyWhiteLabel(id, { skipAi: true })`.
//
// `validateImportPayload` is the gatekeeper: it rejects a malformed payload
// BEFORE a config row is created, mirroring the minimum `applyWhiteLabel`
// itself requires (companyName + non-empty divisions + projects). If it
// silently lets garbage through, the import would create an orphaned config or
// throw deep inside the executor.

import { test } from "node:test";
import assert from "node:assert/strict";

import { generateProjectFinancials, generateRichBusinessCases, validateImportPayload } from "../server/whiteLabelWizard.ts";

const goodResearch = {
  companyName: "Acme Corp",
  divisions: [{ id: "d1", name: "Retail" }],
  projects: [{ id: "p1", name: "Modernization", divisionId: "d1" }],
};

test("validateImportPayload: accepts a minimal valid payload and returns the trimmed name", () => {
  const r = validateImportPayload({ research: goodResearch });
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.companyName, "Acme Corp");
});

test("validateImportPayload: trims whitespace from the company name", () => {
  const r = validateImportPayload({ research: { ...goodResearch, companyName: "  Acme Corp  " } });
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.companyName, "Acme Corp");
});

test("validateImportPayload: rejects a missing/non-object research blob", () => {
  for (const body of [undefined, {}, { research: null }, { research: "x" }, { research: [] }]) {
    const r = validateImportPayload(body as any);
    assert.equal(r.ok, false);
    if (!r.ok) assert.match(r.error, /research/);
  }
});

test("validateImportPayload: rejects an empty or non-string companyName", () => {
  for (const companyName of ["", "   ", 123, null, undefined]) {
    const r = validateImportPayload({ research: { ...goodResearch, companyName } });
    assert.equal(r.ok, false);
    if (!r.ok) assert.match(r.error, /companyName/);
  }
});

test("validateImportPayload: rejects missing or empty divisions", () => {
  for (const divisions of [undefined, [], "x", {}]) {
    const r = validateImportPayload({ research: { ...goodResearch, divisions } });
    assert.equal(r.ok, false);
    if (!r.ok) assert.match(r.error, /divisions/);
  }
});

test("validateImportPayload: rejects missing or empty projects", () => {
  for (const projects of [undefined, [], "x", {}]) {
    const r = validateImportPayload({ research: { ...goodResearch, projects } });
    assert.equal(r.ok, false);
    if (!r.ok) assert.match(r.error, /projects/);
  }
});

test("generated project financial fallbacks leave unsupported values unvalued", () => {
  const financials = generateProjectFinancials([
    { id: "p1", budgetTotal: "25", name: "Modernization" },
  ] as any);
  assert.equal(financials.length, 1);
  for (const field of ["npv", "irr", "paybackMonths"] as const) {
    assert.match(financials[0][field], /^Not valued/);
  }
  for (const field of ["capex", "opex", "contingency"] as const) {
    assert.match(financials[0][field], /^Not disclosed/);
  }
  assert.doesNotMatch(JSON.stringify(financials[0]), /"(?:npv|irr|paybackMonths|capex|opex|contingency)":"[^"]*\d/);
});

test("unvalued business cases cover every modeled project without financial valuations", () => {
  const divisions = [
    { id: "if", name: "Individual & Family Plans" },
    { id: "corp", name: "Corporate Plans" },
    { id: "pc", name: "Private Client" },
    { id: "digital", name: "Digital & Member Care" },
  ];
  const statusByDivision = [
    ["active", "active", "at-risk"],
    ["active", "active", "at-risk", "delayed"],
    ["active", "active", "active", "at-risk", "delayed"],
    ["active", "active", "at-risk", "delayed"],
  ];
  const projects = divisions.flatMap((division, divisionIndex) =>
    statusByDivision[divisionIndex].map((status, projectIndex) => ({
      id: `${division.id}-${projectIndex}`,
      name: `${division.name} planning scenario ${projectIndex + 1}`,
      description: `Modeled planning scenario in ${division.name}; not reported or approved.`,
      divisionId: division.id,
      status,
      priority: projectIndex % 2 === 0 ? "high" : "medium",
      type: "business",
      budgetTotal: `${2 + projectIndex}`,
    })),
  );
  const research = {
    businessCaseMode: "not-valued",
    currency: "GBP",
    divisions,
    projects,
  };

  const cases = generateRichBusinessCases(research as any, "bupa-config", {
    if: "bupa-config-if",
    corp: "bupa-config-corp",
    pc: "bupa-config-pc",
    digital: "bupa-config-digital",
  });

  assert.equal(cases.length, projects.length);
  assert.equal(new Set(cases.flatMap((businessCase) => businessCase.linkedProjects)).size, projects.length);
  for (const businessCase of cases) {
    assert.equal(businessCase.status, "draft");
    assert.equal(businessCase.linkedProjects.length, 1);
    assert.match(businessCase.investment, /not set.*owner confirmation required/i);
    for (const field of ["expectedRoi", "npv", "irr", "paybackPeriod"] as const) {
      assert.match(businessCase[field], /^Not valued/);
      assert.doesNotMatch(businessCase[field], /\d/);
    }
    assert.equal(businessCase.aiScore, "Not scored — evidence and sponsor review required");
    assert.equal(businessCase.goNoGoScore, "Not assessed — draft only");
    assert.equal(businessCase.score, null);
    assert.deepEqual(businessCase.goNoGoCriteria, []);
    assert.deepEqual(businessCase.stakeholderFeedback, []);
  }
});

test("standard business cases are capped at six and never imply approval or financial returns", () => {
  const projects = Array.from({ length: 9 }, (_, index) => ({
    id: `p${index + 1}`,
    name: `Planning project ${index + 1}`,
    description: "Modeled planning project.",
    divisionId: "d1",
    status: "active",
    priority: "high",
    budgetTotal: "12",
    budgetUnit: "million",
  }));
  const cases = generateRichBusinessCases({
    companyName: "Acme Corp",
    divisions: [{ id: "d1", name: "Operations" }],
    projects,
  } as any, "acme-config", { d1: "acme-config-d1" });

  assert.equal(cases.length, 6);
  for (const businessCase of cases) {
    assert.equal(businessCase.status, "draft");
    assert.equal(businessCase.riskLevel, "not-assessed");
    assert.match(businessCase.expectedRoi, /^Not valued/);
    assert.match(businessCase.npv, /^Not valued/);
    assert.match(businessCase.irr, /^Not valued/);
    assert.match(businessCase.paybackPeriod, /^Not valued/);
    assert.equal(businessCase.score, null);
    assert.deepEqual(businessCase.stakeholderFeedback, []);
  }
});
