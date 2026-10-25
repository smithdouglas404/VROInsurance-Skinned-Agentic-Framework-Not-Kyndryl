import { getProjectStatus } from "@shared/projectStatus";
import type { BusinessCaseLifecycle } from "@shared/businessCaseLifecycle";

export type ProgramProjectSummary = {
  id: string;
  name: string;
  projectType?: "traditional" | "use-case" | null;
  projectStatus?: string | null;
};

export type ProgramLifecycleSummary = Pick<
  BusinessCaseLifecycle,
  "caseId" | "projectId" | "intake" | "revision" | "projectApproval"
>;

export type PendingProgramProject = {
  lifecycle: ProgramLifecycleSummary;
  projectName: string;
  typeLabel: "Project" | "Use Case" | "Type Not Set";
  statusLabel: "Draft" | "Ready for Approval" | "Pending Approval" | "Returned" | "Deferred";
};

const PENDING_APPROVAL_STATES = new Set(["draft", "pending-approval", "returned", "deferred"]);
const CLOSED_PROJECT_STATES = new Set(["completed", "cancelled"]);
const ACTIVE_DELIVERY_STATES = new Set(["on-track", "at-risk", "critical", "delayed", "blocked"]);

/** Approved work stays in PMO even if delivery has not started; unapproved and closed work does not. */
export function selectActiveProgramProjects<T extends ProgramProjectSummary>(
  projects: T[],
  lifecycles: ProgramLifecycleSummary[],
): T[] {
  const approvalByProject = new Map(
    lifecycles.filter((item) => item.projectId).map((item) => [item.projectId!, item.projectApproval]),
  );
  return projects.filter((project) => {
    const status = getProjectStatus(project.projectStatus);
    if (CLOSED_PROJECT_STATES.has(status.key)) return false;
    const approval = approvalByProject.get(project.id);
    if (approval) return approval.status === "approved";
    return ACTIVE_DELIVERY_STATES.has(status.key);
  });
}

/** Include only created project/use-case records currently waiting for the next human gate. */
export function selectPendingProgramProjects(
  lifecycles: ProgramLifecycleSummary[],
  projects: Array<Pick<ProgramProjectSummary, "id" | "name">>,
): PendingProgramProject[] {
  const projectById = new Map(projects.map((project) => [project.id, project]));
  return lifecycles.flatMap((lifecycle) => {
    const approval = lifecycle.projectApproval;
    if (!lifecycle.projectId || !approval || !PENDING_APPROVAL_STATES.has(approval.status)) return [];
    const isReadyForApproval = approval.status === "draft" &&
      approval.bmadDraft?.status === "reviewed" &&
      approval.bmadDraft.sourceVersion === lifecycle.revision;
    const statusLabel: PendingProgramProject["statusLabel"] = approval.status === "draft"
      ? isReadyForApproval ? "Ready for Approval" : "Draft"
      : approval.status === "pending-approval" ? "Pending Approval"
      : approval.status === "returned" ? "Returned" : "Deferred";
    const projectType = approval.projectType;
    const typeLabel: PendingProgramProject["typeLabel"] = projectType === "use-case"
      ? "Use Case"
      : projectType === "traditional" ? "Project" : "Type Not Set";
    return [{
      lifecycle,
      projectName: projectById.get(lifecycle.projectId)?.name || lifecycle.intake.name,
      typeLabel,
      statusLabel,
    }];
  }).sort((a, b) => {
    const order: Record<PendingProgramProject["statusLabel"], number> = {
      "Pending Approval": 0, "Ready for Approval": 1, Draft: 2, Returned: 3, Deferred: 4,
    };
    return order[a.statusLabel] - order[b.statusLabel] || a.projectName.localeCompare(b.projectName);
  });
}
