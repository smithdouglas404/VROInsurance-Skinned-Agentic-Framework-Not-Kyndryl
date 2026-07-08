import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeSubject,
  projectProgressPercent,
  projectToWorkPackageInput,
  planPush,
} from "../server/openProjectPush";
import type { Project } from "@shared/schema";
import type { OpenProjectWorkPackage } from "../server/openProjectClient";

function project(overrides: Partial<Project> = {}): Project {
  return {
    id: "p1",
    name: "Core Platform Modernization",
    description: "Replace legacy policy admin",
    status: "on-track",
    priority: "high",
    startDate: new Date("2026-01-15"),
    endDate: new Date("2026-12-15"),
    epicProgress: "45",
    timelineElapsed: null,
    timelineTotal: null,
    artName: "Platform ART",
    portfolioTheme: "Modernization",
    budgetSpent: "4.2",
    budgetTotal: "10",
    budgetUnit: "M USD",
    ...overrides,
  } as unknown as Project;
}

function wp(subject: string): OpenProjectWorkPackage {
  return { id: 1, subject } as OpenProjectWorkPackage;
}

test("normalizeSubject trims, lowercases, collapses whitespace", () => {
  assert.equal(normalizeSubject("  Core   Platform  "), "core platform");
});

test("projectProgressPercent prefers numeric epicProgress", () => {
  assert.equal(projectProgressPercent(project({ epicProgress: "45%" } as any)), 45);
  assert.equal(projectProgressPercent(project({ epicProgress: "45" } as any)), 45);
});

test("projectProgressPercent falls back to timeline ratio, else undefined", () => {
  assert.equal(
    projectProgressPercent(project({ epicProgress: null, timelineElapsed: 3, timelineTotal: 12 } as any)),
    25,
  );
  assert.equal(projectProgressPercent(project({ epicProgress: null } as any)), undefined);
  assert.equal(projectProgressPercent(project({ epicProgress: "n/a", timelineTotal: 0 } as any)), undefined);
});

test("projectToWorkPackageInput maps fields verbatim (no fabricated data)", () => {
  const input = projectToWorkPackageInput(project());
  assert.equal(input.subject, "Core Platform Modernization");
  assert.equal(input.startDate, "2026-01-15");
  assert.equal(input.dueDate, "2026-12-15");
  assert.equal(input.percentageDone, 45);
  assert.match(input.description!, /Replace legacy policy admin/);
  assert.match(input.description!, /Status: on-track/);
  assert.match(input.description!, /Budget: 4\.2 \/ 10 M USD/);
  assert.match(input.description!, /Pushed from Transformation Dashboard/);
});

test("projectToWorkPackageInput omits missing facts instead of inventing them", () => {
  const input = projectToWorkPackageInput(project({
    description: null, status: null, priority: null, artName: null,
    portfolioTheme: null, budgetTotal: null, startDate: null, endDate: null,
    epicProgress: null,
  } as any));
  assert.equal(input.startDate, undefined);
  assert.equal(input.dueDate, undefined);
  assert.equal(input.percentageDone, undefined);
  assert.doesNotMatch(input.description!, /Status:|Priority:|Budget:/);
});

test("planPush skips projects whose subject already exists (case/space-insensitive)", () => {
  const { toCreate, skipped } = planPush(
    [project(), project({ id: "p2", name: "Brand New Initiative" } as any)],
    [wp("core platform modernization")],
  );
  assert.deepEqual(toCreate.map(p => p.id), ["p2"]);
  assert.deepEqual(skipped.map(p => p.id), ["p1"]);
});

test("planPush dedupes within the batch itself", () => {
  const { toCreate, skipped } = planPush(
    [project(), project({ id: "p2" } as any)],
    [],
  );
  assert.equal(toCreate.length, 1);
  assert.equal(skipped.length, 1);
});
