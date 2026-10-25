import test from "node:test";
import assert from "node:assert/strict";
import {
  selectActiveProgramProjects,
  selectPendingProgramProjects,
  type ProgramLifecycleSummary,
} from "../client/src/components/value/programProjectViews";

function lifecycle(
  id: string,
  projectId: string | null,
  status: "draft" | "pending-approval" | "approved" | "returned" | "deferred" | "rejected" | null,
  projectType: "traditional" | "use-case" | null,
  ready = false,
): ProgramLifecycleSummary {
  return {
    caseId: id,
    projectId,
    revision: 1,
    intake: {
      name: id,
      problem: `${id} description`,
      intendedOutcome: `${id} outcome`,
      divisionId: "segment-1",
    },
    projectApproval: status ? {
      status,
      divisionId: "segment-1",
      projectType,
      bmadDraft: ready ? { status: "reviewed", sourceVersion: 1 } : null,
      submittedAt: null,
      decisions: [],
    } : null,
  } as unknown as ProgramLifecycleSummary;
}

test("active PMO cards include approved projects and use cases, but omit waiting or closed records", () => {
  const projects = [
    { id: "new-approved", name: "New project", projectType: "traditional" as const, projectStatus: "planning" },
    { id: "approved-use-case", name: "Use case", projectType: "use-case" as const, projectStatus: "on-track" },
    { id: "pending", name: "Pending", projectType: "traditional" as const, projectStatus: "pending approval" },
    { id: "legacy-active", name: "Legacy", projectType: null, projectStatus: "on-track" },
    { id: "completed", name: "Completed", projectType: "traditional" as const, projectStatus: "completed" },
    { id: "unassessed", name: "Unassessed", projectType: "traditional" as const, projectStatus: "unknown-state" },
  ];
  const cases = [
    lifecycle("new-approved", "new-approved", "approved", "traditional"),
    lifecycle("approved-use-case", "approved-use-case", "approved", "use-case"),
    lifecycle("pending", "pending", "pending-approval", "traditional"),
  ];

  const result = selectActiveProgramProjects(projects, cases);
  assert.deepEqual(result.map((project) => project.id), ["new-approved", "approved-use-case", "legacy-active"]);
});

test("approval queue shows only created Draft, Ready, Pending, Returned or Deferred projects with their type", () => {
  const cases = [
    lifecycle("draft-project", "p-draft", "draft", "traditional"),
    lifecycle("ready-use-case", "p-ready", "draft", "use-case", true),
    lifecycle("submitted", "p-pending", "pending-approval", "traditional"),
    lifecycle("returned", "p-returned", "returned", "use-case"),
    lifecycle("deferred", "p-deferred", "deferred", "traditional"),
    lifecycle("approved", "p-approved", "approved", "traditional"),
    lifecycle("rejected", "p-rejected", "rejected", "use-case"),
    lifecycle("opportunity", null, null, null),
  ];
  const projects = ["p-draft", "p-ready", "p-pending", "p-returned", "p-deferred", "p-approved", "p-rejected"]
    .map((id) => ({ id, name: `Project ${id}` }));

  const result = selectPendingProgramProjects(cases, projects);
  assert.deepEqual(result.map((item) => item.statusLabel), [
    "Pending Approval", "Ready for Approval", "Draft", "Returned", "Deferred",
  ]);
  assert.equal(result.find((item) => item.lifecycle.caseId === "ready-use-case")?.typeLabel, "Use Case");
  assert.equal(result.find((item) => item.lifecycle.caseId === "draft-project")?.typeLabel, "Project");
  assert.equal(result.some((item) => item.lifecycle.caseId === "opportunity"), false);
});
