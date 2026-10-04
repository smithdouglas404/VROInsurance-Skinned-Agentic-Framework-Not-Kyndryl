import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchEnrichedProjects, invalidateProjectsCache } from "../client/src/lib/projectsApi";

test("enriched project mapping preserves division IDs for segment filtering", async () => {
  const originalFetch = globalThis.fetch;
  invalidateProjectsCache();
  globalThis.fetch = async () => new Response(JSON.stringify([{
    id: "project-1",
    name: "International project",
    description: "",
    status: "at-risk",
    businessUnitId: "International Businesses",
    divisionId: "tenant-international",
    startDate: "2026-01-01",
    endDate: "2026-12-31",
    priority: "medium",
    expectedRoi: "",
    roiValue: "",
    artName: "",
    portfolioTheme: "",
    safeStage: "implementing",
    currentPi: "",
    totalPis: "",
    velocity: "0",
    predictability: "62%",
    flowEfficiency: "42%",
    epicId: "",
    epicName: "",
    epicProgress: "32",
    budgetSpent: "",
    budgetTotal: "",
    budgetUnit: "USD",
  }]), { status: 200 });

  try {
    const projects = await fetchEnrichedProjects();
    assert.equal(projects[0].divisionId, "tenant-international");
  } finally {
    globalThis.fetch = originalFetch;
    invalidateProjectsCache();
  }
});