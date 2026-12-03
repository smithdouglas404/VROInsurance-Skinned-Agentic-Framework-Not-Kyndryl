import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowRight, ClipboardCheck, FileText, RefreshCw, Send, Sparkles } from "lucide-react";
import { Link } from "wouter";
import type { BusinessCaseLifecycle, ProjectBmadContent } from "@shared/businessCaseLifecycle";
import type { ProjectType } from "@shared/businessCaseLifecycle";
import { tenantFetch } from "@/lib/queryClient";
import { ProjectApplicationGenerator } from "./ProjectApplicationGenerator";
import { unifiedWorkbenchRecordPath } from "@/lib/unifiedWorkbenchNavigation";
import { formatFiniteNumber } from "@/lib/formatters";

type Project = { id: string; name: string; divisionId: string | null; valueStreamId?: string | null };
type Props = {
  lifecycle: BusinessCaseLifecycle;
  project?: Project;
  projectApprovalReviewId?: string;
  companyId: string;
  canEdit: boolean;
  divisionName: string;
  valueStreamName: string;
  workbench?: boolean;
};

async function post<T>(path: string, companyId: string, body: unknown): Promise<T> {
  const response = await tenantFetch(path, { method: "POST",
    headers: { "x-config-id": companyId, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
  return result as T;
}

export function ProductManagementProjectCard({ lifecycle, project, projectApprovalReviewId, companyId,
  canEdit, divisionName, valueStreamName, workbench = false }: Props) {
  const approval = lifecycle.projectApproval!;
  const queryClient = useQueryClient();
  const [projectType, setProjectType] = useState<ProjectType | "">(approval.projectType || "");
  const [bmad, setBmad] = useState<(ProjectBmadContent & { status: "generated" | "reviewed"; version: number }) | null>(
    approval.bmadDraft || null);
  const [bmadDirty, setBmadDirty] = useState(false);
  const [changeNote, setChangeNote] = useState("");
  const [submitNote, setSubmitNote] = useState("");
  const [error, setError] = useState("");
  const editable = canEdit && ["draft", "returned", "deferred"].includes(approval.status);
  const endpoint = `/api/business-case-lifecycle/${encodeURIComponent(lifecycle.caseId)}`;
  const refresh = async () => {
    setError("");
    setChangeNote("");
    setSubmitNote("");
    setBmadDirty(false);
    await queryClient.invalidateQueries({ queryKey: ["/api/business-case-lifecycle", { configId: companyId }] });
  };
  useEffect(() => {
    setProjectType(approval.projectType || "");
    setBmad(approval.bmadDraft || null);
    setBmadDirty(false);
  }, [approval.projectType, approval.bmadDraft]);

  const configure = useMutation({
    mutationFn: () => post(endpoint + "/project-planning", companyId, {
      action: "configure", expectedVersion: lifecycle.version, projectType,
      notes: changeNote.trim(),
    }),
    onSuccess: refresh, onError: (cause: Error) => setError(cause.message),
  });
  const generate = useMutation({
    mutationFn: () => post(endpoint + "/project-bmad/generate", companyId, {
      expectedVersion: lifecycle.version, notes: changeNote.trim(),
      answers: bmad?.questionAnswers || [],
    }),
    onSuccess: refresh, onError: (cause: Error) => setError(cause.message),
  });
  const saveBmad = useMutation({
    mutationFn: () => post(endpoint + "/project-planning", companyId, {
      action: "save-bmad", expectedVersion: lifecycle.version,
      bmad: bmad && { brd: bmad.brd, trd: bmad.trd, openQuestions: bmad.openQuestions,
        questionAnswers: bmad.questionAnswers, assumptions: bmad.assumptions, sources: bmad.sources },
      notes: changeNote.trim(),
    }),
    onSuccess: refresh, onError: (cause: Error) => setError(cause.message),
  });
  const submit = useMutation({
    mutationFn: () => post(endpoint + "/project-approval", companyId, {
      expectedVersion: lifecycle.version, action: "submit", notes: submitNote.trim(),
    }),
    onSuccess: refresh, onError: (cause: Error) => setError(cause.message),
  });
  const pending = configure.isPending || generate.isPending || saveBmad.isPending || submit.isPending;
  const setBmadField = (key: "brd" | "trd", value: string) => {
    setBmad(current => current ? { ...current, [key]: value, status: "generated" } : current);
    setBmadDirty(true);
  };
  const setQuestionAnswer = (question: string, answer: string) => {
    setBmad(current => current ? { ...current, status: "generated", questionAnswers: [
      ...current.questionAnswers.filter(item => item.question !== question), { question, answer },
    ] } : current);
    setBmadDirty(true);
  };
  const missingAnswers = bmad?.openQuestions.some(question =>
    !bmad.questionAnswers.find(item => item.question === question)?.answer.trim()) || false;
  const savedForSubmission = approval.bmadDraft?.status === "reviewed" && !bmadDirty &&
    approval.bmadDraft.sourceVersion === lifecycle.revision;

  return <section className="rounded-xl border border-[#dbe4dc] bg-white p-5 shadow-sm">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-wider text-[#718078]">Business Case · {lifecycle.caseId}</p>
        <h2 className="mt-1 text-lg font-semibold text-[#30483d]">{project?.name || lifecycle.intake.name}</h2>
        <p className="mt-1 text-xs text-[#79877e]">Segment · {divisionName || "Not selected"}{valueStreamName ? ` · Value Stream · ${valueStreamName}` : ""}</p>
        <p className="mt-1 text-xs text-[#79877e]">Sponsor · {lifecycle.intake.sponsor} · Business owner · {lifecycle.intake.businessOwner}</p>
      </div>
      <span className={`rounded-full px-3 py-1 text-[10px] font-bold ${approval.status === "pending-approval" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"}`}>
        {approval.status === "pending-approval" ? "Pending Approval" : "Draft"}
      </span>
    </div>

    <div className="mt-4 grid gap-2 sm:grid-cols-3">
      <div className="rounded-lg bg-[#f5f7f3] p-3"><p className="text-[10px] font-bold uppercase text-[#718078]">Investment</p><p className="mt-1 text-sm font-semibold text-[#30483d]">{lifecycle.intake.investment == null ? "Not supplied" : `${lifecycle.intake.currency} ${formatFiniteNumber(lifecycle.intake.investment)}`}</p></div>
      <div className="rounded-lg bg-[#f5f7f3] p-3"><p className="text-[10px] font-bold uppercase text-[#718078]">Project plan</p><p className="mt-1 text-sm font-semibold text-[#30483d]">{lifecycle.intake.projectTemplateId || "No template selected"}</p></div>
      <div className="rounded-lg bg-[#f5f7f3] p-3"><p className="text-[10px] font-bold uppercase text-[#718078]">Measures</p><p className="mt-1 text-sm font-semibold text-[#30483d]">{lifecycle.intake.measures.length} KPI / Key Result link{lifecycle.intake.measures.length === 1 ? "" : "s"}</p></div>
    </div>

    <details className="mt-4 rounded-lg border border-[#e4eae3]">
      <summary className="cursor-pointer px-3 py-2.5 text-xs font-semibold text-[#40564a]">Business Case inputs and linked measures</summary>
      <div className="space-y-3 border-t border-[#e4eae3] p-3">
        <p className="whitespace-pre-wrap text-xs leading-5 text-[#596c60]">{lifecycle.intake.problem}</p>
        <p className="text-xs text-[#596c60]"><b>Expected outcome:</b> {lifecycle.intake.intendedOutcome}</p>
        <div className="space-y-2">{lifecycle.intake.measures.map(measure => <div key={measure.id} className="rounded-lg bg-[#f5f7f3] p-3 text-xs">
          <div className="font-semibold text-[#3b5246]">{measure.kpi} · {measure.unit}</div>
          <div className="mt-1 text-[#718078]">{measure.objective} → {measure.keyResult}</div>
          <div className="mt-1 text-[#718078]">Baseline {measure.baseline} · Current {measure.current} · Target {measure.target} · {measure.period} · Owner {measure.owner}</div>
        </div>)}</div>
      </div>
    </details>

    <div className="mt-4 border-t border-[#e5ebe4] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="text-sm font-semibold text-[#354c41]">Project requirements · BRD → TRD</p><p className="mt-1 text-[11px] leading-5 text-[#7b8980]">BMAD-style planning is an explicit, editable draft from the accepted case. It does not approve the project or generate an application.</p></div>
        {project && <Link href={workbench ? unifiedWorkbenchRecordPath("project", project.id) : `/project/${encodeURIComponent(project.id)}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#426c5e] hover:underline">Open project record <ArrowRight size={13} /></Link>}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <label className="text-xs font-semibold text-[#52675b]">Project type
          <select aria-label={`Project type for ${project?.name || lifecycle.intake.name}`} className="mt-1 w-full rounded-lg border border-[#d5dfd7] bg-white px-3 py-2 text-xs" value={projectType} disabled={!editable || pending} onChange={event => setProjectType(event.target.value as ProjectType | "")}>
            <option value="">Choose a type</option><option value="traditional">Traditional Project</option><option value="use-case">Use Case</option>
          </select>
        </label>
        {editable && <button className="self-end rounded-lg border border-[#d5dfd7] px-3 py-2 text-xs font-semibold text-[#36594e] disabled:opacity-45" disabled={pending || !projectType || projectType === approval.projectType || changeNote.trim().length < 5} onClick={() => configure.mutate()}>Save project type</button>}
      </div>
      {editable && <div className="mt-3 space-y-2">
        <label className="block text-xs font-semibold text-[#52675b]">Planning note · at least 5 characters
          <input className="mt-1 w-full rounded-lg border border-[#d5dfd7] px-3 py-2 text-xs" value={changeNote} onChange={event => setChangeNote(event.target.value)} placeholder="Reason for this project-planning action" />
        </label>
        <button className="inline-flex items-center gap-2 rounded-lg bg-[#28594e] px-3 py-2 text-xs font-semibold text-white disabled:opacity-45" disabled={pending || !projectType || changeNote.trim().length < 5} onClick={() => generate.mutate()}>
          {generate.isPending ? <RefreshCw size={13} className="animate-spin" /> : <Sparkles size={13} />}
          {approval.bmadDraft ? "Regenerate BRD + TRD draft" : "Start BMAD · Generate BRD + TRD"}
        </button>
      </div>}
      {bmad && <div className="mt-4 space-y-3 rounded-lg border border-[#dbe4dc] bg-[#fbfcf8] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><b className="text-xs text-[#40564a]">BRD / TRD draft · v{bmad.version}</b><span className="text-[10px] text-[#7b8980]">{approval.bmadDraft?.status === "reviewed" && !bmadDirty ? "Saved for project review" : "Generated draft — review before saving"}</span></div>
        <p className="text-[11px] leading-5 text-[#77867c]">Generated from the accepted Business Case and attached source excerpts. Verify every statement. Unknowns remain questions; listed assumptions are not approved facts.</p>
        <label className="block text-xs font-semibold text-[#52675b]">Business Requirements Document (BRD)
          <textarea rows={8} readOnly={!editable} className="mt-1 w-full rounded-lg border border-[#d5dfd7] bg-white px-3 py-2 font-mono text-[11px] leading-5" value={bmad.brd} onChange={event => setBmadField("brd", event.target.value)} />
        </label>
        <label className="block text-xs font-semibold text-[#52675b]">Technical Requirements Document (TRD)
          <textarea rows={8} readOnly={!editable} className="mt-1 w-full rounded-lg border border-[#d5dfd7] bg-white px-3 py-2 font-mono text-[11px] leading-5" value={bmad.trd} onChange={event => setBmadField("trd", event.target.value)} />
        </label>
        {!!bmad.openQuestions.length && <div className="space-y-2"><p className="text-xs font-semibold text-[#52675b]">Questions for the project owner · answer or state “unknown”</p>{bmad.openQuestions.map((question, index) => <label key={`${question}-${index}`} className="block text-xs text-[#596c60]">{question}<textarea rows={2} readOnly={!editable} className="mt-1 w-full rounded-lg border border-[#d5dfd7] bg-white px-3 py-2 text-[11px]" value={bmad.questionAnswers.find(item => item.question === question)?.answer || ""} onChange={event => setQuestionAnswer(question, event.target.value)} /></label>)}</div>}
        {!!bmad.assumptions.length && <div><p className="text-xs font-semibold text-[#52675b]">Unapproved assumptions</p><ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-[#718078]">{bmad.assumptions.map((assumption, index) => <li key={index}>{assumption}</li>)}</ul></div>}
        {!!bmad.sources.length && <div><p className="text-xs font-semibold text-[#52675b]">Source materials provided</p><ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-[#718078]">{bmad.sources.map((source, index) => <li key={index}>{source}</li>)}</ul></div>}
        {editable && <button className="rounded-lg border border-[#d5dfd7] px-3 py-2 text-xs font-semibold text-[#36594e] disabled:opacity-45" disabled={pending || !bmadDirty || missingAnswers || changeNote.trim().length < 5 || bmad.brd.trim().length < 100 || bmad.trd.trim().length < 100} onClick={() => saveBmad.mutate()}><FileText size={13} className="mr-1 inline" />Save reviewed BRD / TRD</button>}
      </div>}
      {approval.projectType === "use-case" && <ProjectApplicationGenerator caseId={lifecycle.caseId} companyId={companyId}
        canEdit={canEdit} sourceVersion={lifecycle.version} unsavedChanges={bmadDirty || projectType !== approval.projectType} />}
    </div>

    {error && <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"><AlertCircle size={14} />{error}</p>}
    {approval.status === "pending-approval" && <Link href={`${workbench ? "/value-office" : "/value-operations"}?tab=inbox&case=${encodeURIComponent(lifecycle.caseId)}${projectApprovalReviewId ? `&review=${encodeURIComponent(projectApprovalReviewId)}` : ""}`} className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-[#426c5e] hover:underline"><ClipboardCheck size={14} />Open Action Inbox <ArrowRight size={14} /></Link>}
    {editable && <div className="mt-4 border-t border-[#e5ebe4] pt-4">
      <label className="block text-xs font-semibold text-[#52675b]">Submission note · at least 5 characters
        <input className="mt-1 w-full rounded-lg border border-[#d5dfd7] px-3 py-2 text-xs" value={submitNote} onChange={event => setSubmitNote(event.target.value)} placeholder="What should the Admin reviewer consider?" />
      </label>
      <button className="mt-2 inline-flex items-center gap-2 rounded-lg bg-[#28594e] px-3 py-2 text-xs font-semibold text-white disabled:opacity-45" disabled={pending || !savedForSubmission || submitNote.trim().length < 5} onClick={() => submit.mutate()}><Send size={13} />Submit for project approval</button>
      {!savedForSubmission && <p className="mt-1 text-[10px] text-[#87938a]">Choose a project type, start BMAD, answer or mark its open questions unknown, then save the reviewed BRD / TRD before submitting.</p>}
    </div>}
  </section>;
}
