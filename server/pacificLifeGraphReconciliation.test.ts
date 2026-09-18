import assert from "node:assert/strict";
import test from "node:test";
import {
  explicitInterventionScope,
  PACIFIC_LIFE_GRAPH_CONFIG_ID,
  PACIFIC_LIFE_KNOWN_PROJECT_IDS,
  selectStablePrimaryTeam,
} from "./pacificLifeGraphReconciliation";

const projects = [
  { id: `${PACIFIC_LIFE_GRAPH_CONFIG_ID}-PROJ-RE-001`, name: "UnderwriteMe AI Engine" },
  { id: `${PACIFIC_LIFE_GRAPH_CONFIG_ID}-PROJ-RE-002`, name: "India Market Protection Expansion" },
];

test("known Pacific project IDs are exact tenant-prefixed IDs", () => {
  assert.ok(PACIFIC_LIFE_KNOWN_PROJECT_IDS.size >= 16);
  assert.ok([...PACIFIC_LIFE_KNOWN_PROJECT_IDS].every((id) =>
    id.startsWith(`${PACIFIC_LIFE_GRAPH_CONFIG_ID}-`)));
  assert.ok(PACIFIC_LIFE_KNOWN_PROJECT_IDS.has(`${PACIFIC_LIFE_GRAPH_CONFIG_ID}-PROJ-CORP-002`));
});

test("unscoped intervention attaches only on one unambiguous project name", () => {
  assert.deepEqual(explicitInterventionScope({
    title: "UnderwriteMe AI Engine production control",
    description: "Review pilot evidence",
  }, projects), {
    projectId: projects[0].id,
    projectName: projects[0].name,
  });
  assert.equal(explicitInterventionScope({
    title: "Cross-project decision",
    description: "Coordinate UnderwriteMe AI Engine and India Market Protection Expansion",
  }, projects), null);
});

test("genuinely enterprise intervention receives explicit company scope", () => {
  assert.deepEqual(explicitInterventionScope({
    title: "Company-wide resilience review",
    description: "Review controls across all divisions",
  }, projects), { scope: "company" });
  assert.equal(explicitInterventionScope({
    title: "Improve delivery",
    description: "Review controls",
  }, projects), null);
});

test("team selection preserves a valid team and otherwise picks the finite canonical primary", () => {
  const artId = `${PACIFIC_LIFE_GRAPH_CONFIG_ID}-art-DIV-INV`;
  const teams = [
    { id: `${PACIFIC_LIFE_GRAPH_CONFIG_ID}-team-DIV-INV-0-2`, artId },
    { id: `${PACIFIC_LIFE_GRAPH_CONFIG_ID}-team-DIV-INV-0-1`, artId },
    { id: `${PACIFIC_LIFE_GRAPH_CONFIG_ID}-team-DIV-WB-0-1`, artId: `${PACIFIC_LIFE_GRAPH_CONFIG_ID}-art-DIV-WB` },
  ];
  assert.equal(selectStablePrimaryTeam(artId, teams, teams[0].id)?.id, teams[0].id);
  assert.equal(selectStablePrimaryTeam(artId, teams, null)?.id, teams[1].id);
  assert.equal(selectStablePrimaryTeam(artId, teams.slice(0, 1), null)?.id, teams[0].id);
});