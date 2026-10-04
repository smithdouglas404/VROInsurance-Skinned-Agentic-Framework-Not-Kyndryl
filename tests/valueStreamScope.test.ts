import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { valueStreamDivisionLabel } from "../shared/valueStreamScope";

test("Asia Pacific Property-Casualty remains distinguishable from Life/Health", () => {
  assert.equal(valueStreamDivisionLabel([
    { divisionName: "Asia Pacific (Property-Casualty)" },
    { divisionName: "Asia Pacific (Property-Casualty)" },
  ]), "Division: Asia Pacific (Property-Casualty)");
  assert.equal(valueStreamDivisionLabel([{ divisionName: "Asia Pacific (Life/Health)" }]), "Division: Asia Pacific (Life/Health)");
});

test("thematic groups show all contributing divisions without invented ownership", () => {
  assert.equal(valueStreamDivisionLabel([{ divisionName: "Life/Health" }, { divisionName: "Property-Casualty" }, { divisionName: "Life/Health" }]),
    "Divisions: Life/Health · Property-Casualty");
  assert.equal(valueStreamDivisionLabel([]), null);
  assert.equal(valueStreamDivisionLabel([{ divisionName: null }, {}]), null);
});

test("collapsed stream-card disclosure identifies generated, non-filing-sourced examples", () => {
  const source = readFileSync("client/src/components/ValueStreamsColumn.tsx", "utf8");
  assert.match(source, /generated planning examples, not filing-sourced/);
  assert.match(source, /isModeledPlanningExample/);
  assert.match(source, /Generated planning example; not a filing-sourced project/);
});

test("division scope is visible while the stream card is collapsed", () => {
  const source = readFileSync("client/src/components/ValueStreamsColumn.tsx", "utf8");
  const scope = source.indexOf("data-testid={`vs-division-scope-");
  const expandableContent = source.indexOf("{expanded && vs.projects");
  assert.ok(scope > 0 && expandableContent > scope);
  assert.match(source, /valueStreamDivisionLabel\(groupedProjects\)/);
});