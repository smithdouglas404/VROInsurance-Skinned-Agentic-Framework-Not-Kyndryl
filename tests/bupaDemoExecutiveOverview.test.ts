import assert from "node:assert/strict";
import test from "node:test";
import { buildBupaDemoOverview, buildBupaGroupOverview, needsBupaDemoOverview } from "../server/bupaDemoExecutiveOverview";
import { cleanExecutiveText } from "../server/executiveNarrative";

test("only the known Bupa placeholders are projected", () => {
  const placeholder = "Modeled planning review — leadership validation required";
  assert.equal(needsBupaDemoOverview("3fcab2c4-5700-4058-a7ab-1cb1fe6b828f", placeholder), true);
  assert.equal(needsBupaDemoOverview("allianz", placeholder), false);
  assert.equal(needsBupaDemoOverview("25ceec90-c1a0-49ad-9a7c-8e141695a0ac", placeholder), true);
  assert.equal(needsBupaDemoOverview("3fcab2c4-5700-4058-a7ab-1cb1fe6b828f", "Historical executive assessment"), false);
});

test("Bupa Group overview keeps reported results separate from demo delivery health", () => {
  const result = buildBupaGroupOverview([{id:"group-project",name:"Care integration",status:"at-risk"}],"2026-11-18");
  assert.match(result.headline,/£18.154B/);
  assert.equal(result.portfolioHealth,"amber");
  assert.equal(result.keyRisks[0].linkedProjectId,"group-project");
  assert.match(result.healthSummary,/FY2025 reported/);
  assert.equal(result.kpiHighlights[1].delta,"£1.009B");
});

test("overview uses saved delivery statuses, links real project IDs and preserves records", () => {
  const projects = [
    { id: "a", name: "Proposed — Member services", status: "on-track" },
    { id: "b", name: "Clinical platform", status: "blocked" },
    { id: "c", name: "Claims", status: "at-risk" },
    { id: "d", name: "Planning", status: "planning" },
  ];
  const before = structuredClone(projects);
  const result = buildBupaDemoOverview(projects, "2026-11-18T12:00:00Z");
  assert.match(result.headline, /projects: 4 · amber: 1 · red: 1/);
  assert.equal(cleanExecutiveText(result.headline,
    "Stored project records: 4 across 2 divisions. Project status distribution: 1 Green | 1 Amber | 1 Red | 1 Neutral/Unassessed",
    "fallback"), result.headline);
  assert.equal(result.portfolioHealth, "red");
  assert.deepEqual(result.keyRisks.map(r => r.linkedProjectId), ["b", "c"]);
  assert.equal(result.opportunities[0].linkedProjectId, "a");
  assert.equal(result.healthSummary, "Project delivery: 1 green, 1 amber, 1 red and 1 unassessed or inactive.");
  assert.match(result.healthSummary, /1 green, 1 amber, 1 red and 1 unassessed/);
  assert.deepEqual(projects, before);
});

test("empty and unassessed portfolios do not claim healthy delivery", () => {
  assert.equal(buildBupaDemoOverview([], "now").portfolioHealth, "amber");
  const result = buildBupaDemoOverview([{ id: "a", name: "Unknown", status: null }], "now");
  assert.equal(result.keyRisks.length, 0);
  assert.equal(result.opportunities.length, 0);
  assert.equal(result.portfolioHealth, "amber");
});
