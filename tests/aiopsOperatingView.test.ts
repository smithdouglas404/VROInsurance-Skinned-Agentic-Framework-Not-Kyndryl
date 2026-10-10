import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { storage } from "../server/storage";
import { operatingAiopsSource } from "../server/aiopsOperatingView";
import { aiopsAutomationSchema, aiopsGovernanceSchema, aiopsResourceAllocationSchema } from "../shared/schema";
import type { Project, Service } from "../shared/schema";

test("operating AIOps restores scores and tasks with owned project links, deterministically and without writes", async () => {
  const projects = [
    { id: "own-project", configId: "tenant-a", name: "Local delivery", status: "active", teamId: "team-a", valueStreamId: "stream-a", budgetTotal: "10", predictability: "82%", deliverablesTotal: 6, scopeDelivered: 12, createdAt: new Date("2026-01-01") },
    { id: "foreign-project", configId: "tenant-b", name: "Other company's delivery", status: "critical", createdAt: new Date("2026-01-01") },
  ] as Project[];
  const services = [
    { id: "foreign-service", configId: "tenant-b", projectId: "foreign-project", name: "Foreign" },
    { id: "bad-link", configId: "tenant-a", projectId: "foreign-project", name: "Cross-tenant link" },
  ] as Service[];
  const before = JSON.stringify({ projects, services });
  const mocks = [
    mock.method(storage, "getProjects", async () => projects),
    mock.method(storage, "getServices", async () => services),
    mock.method(storage, "getIncidents", async () => []),
  ];
  try {
    const first = await operatingAiopsSource.getAutomation("tenant-a");
    assert.deepEqual(first, await operatingAiopsSource.getAutomation("tenant-a"));
    aiopsAutomationSchema.parse(first);
    assert.equal(first.tasks.length, 1);
    assert.equal(first.tasks[0].projectId, "own-project");
    assert.ok(first.tasks[0].runsThisMonth! > 0);
    assert.equal(first.health[0].projectId, "own-project");
    assert.equal(first.health[0].href, "/project/own-project?tenant=tenant-a");
    assert.ok(first.health[0].latencyMs! > 0);
    assert.ok(!JSON.stringify(first).includes("foreign-project"));
    assert.ok(first.lineage?.fields.every(f => f.kind === "modeled"));
    const governance = await operatingAiopsSource.getGovernance("tenant-a");
    aiopsGovernanceSchema.parse(governance);
    assert.equal(governance.tiles.length, 4);
    assert.ok(governance.tiles.every(t => t.score != null));
    assert.ok(!JSON.stringify(governance).includes("Unassessed"));
    const resource = await operatingAiopsSource.getResourceAllocation("tenant-a");
    aiopsResourceAllocationSchema.parse(resource);
    assert.ok(resource.utilization.every(c => c.projectHref === "/project/own-project?tenant=tenant-a"));
    assert.equal(JSON.stringify({ projects, services }), before, "Read models must not mutate source rows");
  } finally {
    mocks.forEach(m => m.mock.restore());
  }
});
