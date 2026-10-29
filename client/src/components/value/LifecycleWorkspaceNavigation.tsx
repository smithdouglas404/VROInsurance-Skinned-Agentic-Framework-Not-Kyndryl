import type { BusinessCaseLifecycle } from "@shared/businessCaseLifecycle";
import { canCreateBusinessCaseFromOpportunity, isOpportunityRecord } from "@shared/businessCaseLifecycle";
import { Link } from "wouter";
import "./lifecycle-workspace.css";

export const lifecycleWorkspaceTabs = [
  ["overview", "Overview"],
  ["investment", "Investment"],
  ["measures", "KPIs & OKRs"],
  ["governance", "Go / No-Go"],
  ["stakeholders", "Stakeholders"],
  ["skills", "Skills & questions"],
  ["evidence", "Evidence"],
  ["handoff", "Project handoff"],
  ["history", "Decision history"],
] as const;
export type LifecycleWorkspaceTab = typeof lifecycleWorkspaceTabs[number][0];

export function LifecycleWorkspaceTabs({ active, onChange, editing = false, opportunity = false }: {
  active: LifecycleWorkspaceTab;
  onChange: (tab: LifecycleWorkspaceTab) => void;
  editing?: boolean;
  opportunity?: boolean;
}) {
  const tabs = lifecycleWorkspaceTabs.filter(([id]) => !editing
    || ["overview", "investment", "measures", "skills"].includes(id));
  return <nav className="lifecycle-workspace-tabs" aria-label={editing ? "Assessment capture sections" : "Record workspace sections"}>
    {tabs.map(([id, label]) => <button key={id} type="button" aria-current={active === id ? "page" : undefined}
      onClick={() => onChange(id)}>{label}</button>)}
  </nav>;
}

export function LifecycleWorkspaceProgress({ record }: { record: BusinessCaseLifecycle }) {
  const opportunity = isOpportunityRecord(record);
  const unanswered = record.questions.filter(question => question.required && !question.answered.trim()).length;
  const stale = record.skillRuns.filter(run => run.inputRevision !== record.revision).length;
  const linkedCaseEligible = opportunity && canCreateBusinessCaseFromOpportunity(record);
  const next = record.stage === "returned" ? "Owner rework and explicit resubmission"
    : ["rejected", "deferred"].includes(record.stage) ? "Review the recorded decision before taking further action"
    : record.stage === "converted" ? record.projectApproval?.status === "approved"
      ? "Monitor the approved project's value delivery" : record.projectApproval
        ? "Configure and review the Draft project, then submit for project approval"
        : "Inspect the linked project's approval evidence — no project approval is recorded here"
    : record.stage === "investment-ready" ? "Assigned Finance / funding authority decides in Action Inbox"
    : record.stage === "approved" ? "Complete the governed project handoff"
    : linkedCaseEligible ? "Human GO recorded — prepare the linked Business Case"
    : record.stage === "assessment-approved" ? "Complete Skills, evidence and executive review"
    : "Complete the assessment and obtain sponsor review in Action Inbox";
  return <section className="lifecycle-workspace-progress" aria-label="Governed lifecycle">
    <ol><li data-current={opportunity || undefined}>Opportunity</li><li data-current={!opportunity && !record.projectId || undefined}>Business Case</li><li data-current={Boolean(record.projectId) && record.projectApproval?.status !== "approved" && record.projectApproval?.status !== "pending-approval" || undefined}>Draft project</li><li data-current={record.projectApproval?.status === "pending-approval" || undefined}>Project approval</li><li data-current={record.projectApproval?.status === "approved" || undefined}>Active value tracking</li></ol>
    <div className="lifecycle-workspace-next"><div><small>NEXT GOVERNED STEP · REVISION {record.revision}</small><strong>{next}</strong>
      <p>{unanswered ? `${unanswered} required planning question${unanswered === 1 ? "" : "s"} awaiting answers. ` : ""}
        {stale ? "Earlier Skill output remains historical; inspect the current revision before review. " : ""}
        Agent recommendations and stakeholder votes are not approvals.</p></div>
      <Link href={`/value-office?tab=inbox&case=${encodeURIComponent(record.caseId)}`}>Open human review</Link>
    </div>
  </section>;
}
