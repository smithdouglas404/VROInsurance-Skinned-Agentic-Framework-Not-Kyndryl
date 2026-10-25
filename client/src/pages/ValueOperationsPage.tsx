import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, AlertCircle, ArrowRight, Bell, BookOpen, Check, ChevronRight, CircleDot, ClipboardList, Clock3, FileClock, RefreshCw, Send, ShieldCheck, SlidersHorizontal, Sparkles, Target } from "lucide-react";
import type { BusinessCaseFinancials, BusinessCaseLifecycle } from "@shared/businessCaseLifecycle";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import type { ValueOperationsCommand, ValueOperationsReply, ValueReview, ValueSkill } from "@shared/valueOperations";
import { latestValueObservations } from "@shared/valueOperations";
import { useCompanyConfig } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { AgentSidebar, MobileMenuButton } from "@/components/AgentSidebar";
import { CompanyLogo } from "@/components/CompanyLogo";
import { ValueMonitoringHistory } from "@/components/ValueMonitoringHistory";
import { ValueReviewInbox } from "@/components/ValueReviewInbox";
import { AsanaPlanningReviews, useAsanaPlanningSync } from "@/components/value/AsanaPlanningSync";
import { ValueNotificationCenter } from "@/components/ValueNotificationCenter";
import { valueReviewHref } from "@shared/valueReviewInbox";
import { GovernedSkillsCatalog } from "@/components/value/GovernedSkillsCatalog";
import { ValueScenarioNotificationHistory, ValueScenarioReviewQueue } from "@/components/value/ValueScenarioActivity";
import { isOpportunityRecord } from "@shared/businessCaseLifecycle";
import { DemoPersonaSwitcher } from "@/components/DemoPersonaSwitcher";
import "@/components/value/allianz-value-workspace.css";

type Tab = "monitoring" | "inbox" | "notifications" | "skills";
const tabs: { id: Tab; label: string; icon: typeof Activity }[] = [
  { id: "monitoring", label: "Monitoring", icon: Activity },
  { id: "inbox", label: "Review inbox", icon: ClipboardList },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "skills", label: "Skills", icon: BookOpen },
];
const dateText = (value?: string | null) => value ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Not scheduled";
const inputClass = "w-full rounded-lg border border-[#d5dfd7] bg-[#fbfcf8] px-3 py-2.5 text-sm text-[#263d35] outline-none transition focus:border-[#538274] focus:ring-2 focus:ring-[#538274]/15";
const buttonClass = "inline-flex items-center justify-center gap-2 rounded-lg bg-[#28594e] px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#1f493f] disabled:cursor-not-allowed disabled:opacity-45";
const secondaryClass = "inline-flex items-center justify-center gap-2 rounded-lg border border-[#d5dfd7] bg-[#fbfcf8] px-3.5 py-2.5 text-xs font-semibold text-[#36594e] transition hover:bg-[#edf3ed] disabled:cursor-not-allowed disabled:opacity-45";
const localDateTime = (date = new Date()) => {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

async function jsonRequest<T>(path: string, configId: string, body?: unknown): Promise<T> {
  const response = await tenantFetch(path, {
    method: body ? "POST" : "GET",
    headers: { "x-config-id": configId, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
  return result as T;
}
function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-[#dbe4dc] bg-[#fbfcf8] shadow-[0_2px_10px_rgba(41,67,54,.035)] ${className}`}>{children}</section>;
}
function Label({ children }: { children: ReactNode }) { return <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[.12em] text-[#718078]">{children}</span>; }
function Tag({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "green" | "amber" | "red" }) {
  const styles = { plain: "bg-[#eef2ed] text-[#5b6c63]", green: "bg-[#e4f0e8] text-[#376b57]", amber: "bg-[#f5efdf] text-[#8b6c31]", red: "bg-[#f7e9e5] text-[#975344]" };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-semibold capitalize ${styles[tone]}`}>{children}</span>;
}
function statusTone(status: string): "green" | "amber" | "red" | "plain" {
  return /approved|completed|resolved|converted|active/.test(status) ? "green" : /rejected|failed/.test(status) ? "red" : /pending|waiting|returned|deferred|queued|running/.test(status) ? "amber" : "plain";
}
function progressOf(measure: BusinessCaseLifecycle["intake"]["measures"][number], actual?: number) {
  const value = actual ?? measure.current;
  const span = measure.target - measure.baseline;
  if (!span) return value === measure.target ? 100 : 0;
  return Math.max(0, Math.min(100, (value - measure.baseline) / span * 100));
}

export default function ValueOperationsPage() {
  const company = useCompanyConfig();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const search = useSearch();
  const searchParams = new URLSearchParams(search);
  const queryTab = searchParams.get("tab") as Tab | null;
  const tab: Tab = tabs.some(item => item.id === queryTab) ? queryTab! : "monitoring";
  const initialCase = searchParams.get("case") || "";
  const projectQuery = searchParams.get("project") || "";
  const [selectedCase, setSelectedCase] = useState(initialCase);
  const scopeGeneration = useRef(0);
  const selectedReviewId = searchParams.get("review") || "";
  const [localError, setLocalError] = useState("");
  const [reason, setReason] = useState("");
  const [measureId, setMeasureId] = useState("");
  const [actual, setActual] = useState({ value: "", observedAt: localDateTime(), evidence: "", note: "" });
  const [correction, setCorrection] = useState({ value: "", observedAt: localDateTime(), evidence: "", note: "" });
  const [amendment, setAmendment] = useState({ investment: "", financials: "", measures: "", note: "" });
  const [ask, setAsk] = useState({ question: "", answer: "", eventId: "" });
  const [skillsLibraryMode, setSkillsLibraryMode] = useState<"vro" | "ecc">("vro");
  const [draftSkill, setDraftSkill] = useState({ skillId: "", name: "", description: "", instructions: "", segmentIds: "", projectTypes: "", triggers: "measurement,delivery,investment", dependencies: "", rules: '{"materialChangePct":10,"minimumProgressPct":70,"notifyOnDeliveryRisk":true}', fixtures: '[{"name":"Material drop","baseline":0,"target":100,"previous":80,"current":50,"material":true,"atRisk":true},{"name":"Stable movement","baseline":0,"target":100,"previous":80,"current":82,"material":false,"atRisk":false}]', note: "" });
  const [attachIds, setAttachIds] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const key = ["value-operations", company.id];
  const asanaSync = useAsanaPlanningSync(company.id, company.id === ALLIANZ_VRO_CONFIG_ID && !!company.id);
  const query = useQuery<ValueOperationsReply>({
    queryKey: key,
    queryFn: () => jsonRequest<ValueOperationsReply>("/api/value-operations", company.id),
    enabled: company.id === ALLIANZ_VRO_CONFIG_ID && !!company.id,
    refetchInterval: 15000,
    staleTime: 0,
  });
  const reply = query.data;
  const cases = reply?.cases ?? [];
  const monitoredCases = cases.filter(item => item.stage === "approved" || item.stage === "converted");
  const caseFromProject = projectQuery ? cases.find(item => item.projectId === projectQuery) : undefined;
  const selectionPool = tab === "skills" || tab === "inbox" ? cases : monitoredCases;
  const selected = selectionPool.find(item => item.caseId === initialCase) ??
    selectionPool.find(item => item.caseId === caseFromProject?.caseId) ??
    selectionPool.find(item => item.caseId === selectedCase) ?? selectionPool[0];
  const selectedId = selected?.caseId;
  useEffect(() => {
    if (initialCase && initialCase !== selectedCase) setSelectedCase(initialCase);
    else if (!initialCase && caseFromProject && caseFromProject.caseId !== selectedCase) setSelectedCase(caseFromProject.caseId);
  }, [initialCase, caseFromProject?.caseId]);
  useEffect(() => {
    scopeGeneration.current += 1;
    setAsk({ question: "", answer: "", eventId: "" });
    setMeasureId("");
    setActual({ value: "", observedAt: localDateTime(), evidence: "", note: "" });
    setCorrection({ value: "", observedAt: localDateTime(), evidence: "", note: "" });
  }, [selectedId, company.id]);
  const state = reply?.state!;
  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: key }),
      queryClient.invalidateQueries({ queryKey: ["/api/business-case-lifecycle", { configId: company.id }] }),
      queryClient.invalidateQueries({ queryKey: ["vro-portfolio", company.id] }),
      queryClient.invalidateQueries({ queryKey: ["vro-business-outcomes", company.id] }),
      queryClient.invalidateQueries({ queryKey: ["vro-objectives", company.id] }),
      queryClient.invalidateQueries({ queryKey: ["projects", "enriched"] }),
      queryClient.invalidateQueries({ queryKey: ["project"] }),
      queryClient.invalidateQueries({ queryKey: ["/api/divisions"] }),
      queryClient.invalidateQueries({ queryKey: ["kpis", company.id] }),
      queryClient.invalidateQueries({ queryKey: ["kpi-history", company.id] }),
    ]);
  };
  const commandMutation = useMutation({
    mutationFn: (command: ValueOperationsCommand) => jsonRequest<ValueOperationsReply>("/api/value-operations/commands", company.id, {
      id: crypto.randomUUID(), expectedVersion: query.data!.state.version, command,
    }),
    onSuccess: async () => { setLocalError(""); setReason(""); await invalidateAll(); },
    onError: error => setLocalError(error.message),
  });
  const gateMutation = useMutation({
    mutationFn: ({ record, review, decision, notes }: { record: BusinessCaseLifecycle; review: ValueReview; decision: string; notes: string }) =>
      jsonRequest("/api/business-case-lifecycle/" + encodeURIComponent(record.caseId) + "/decision", company.id, {
        expectedVersion: review.caseVersion, decisionId: review.id, gate: review.kind,
        decision: decision === "approve" && review.kind === "sponsor" ? "approve-for-assessment" : decision, notes,
      }),
    onSuccess: invalidateAll,
    onError: error => setLocalError(error.message),
  });
  const projectApprovalMutation = useMutation({
    mutationFn: ({ record, review, decision, notes }: { record: BusinessCaseLifecycle; review: ValueReview; decision: string; notes: string }) =>
      jsonRequest("/api/business-case-lifecycle/" + encodeURIComponent(record.caseId) + "/project-approval", company.id, {
        expectedVersion: record.version, action: decision, notes, reviewId: review.id,
      }),
    onSuccess: invalidateAll,
    onError: error => setLocalError(error.message),
  });
  const askMutation = useMutation({
    mutationFn: ({ caseId, question, generation }: { caseId: string; question: string; generation: number }) =>
      jsonRequest<{ answer: string; eventId: string; cached: boolean }>("/api/value-operations/ask", company.id, {
        caseId, question,
      }).then(result => ({ ...result, caseId, generation })),
    onSuccess: result => {
      if (result.generation !== scopeGeneration.current || result.caseId !== selectedId) return;
      setAsk(previous => ({ ...previous, answer: result.answer, eventId: result.eventId }));
    },
    onError: error => setLocalError(error.message),
  });
  const editor = reply?.canEdit === true;
  const admin = reply?.canAdmin === true;
  const navigate = (nextTab = tab, caseId = selectedId, projectId = "") => {
    const params = new URLSearchParams({ tab: nextTab });
    if (caseId) params.set("case", caseId);
    if (projectId) params.set("project", projectId);
    setLocation(`/value-operations?${params.toString()}`);
  };
  const setTab = (next: Tab) => navigate(next);
  const newestActual = useMemo(() => latestValueObservations(state?.observations ?? [], selectedId),
    [state?.observations, selectedId]);
  const submitCommand = (command: ValueOperationsCommand) => {
    if (!editor) { setLocalError("Shared changes require an authenticated tenant editor or administrator."); return; }
    setLocalError("");
    commandMutation.mutate(command);
  };
  const attachedSkillIds = selectedId
    ? state?.attachments[selectedId] ?? [state?.activeSkills["benefit-assurance"]].filter((id): id is string => !!id)
    : [];
  const attachHasMeasurement = attachIds.some(id => state?.skills.find(skill => skill.id === id)?.triggers.includes("measurement"));

  if (company.id !== ALLIANZ_VRO_CONFIG_ID) return <Shell><main className="mx-auto max-w-3xl px-5 py-16"><Panel className="p-7"><Tag>Tenant scope</Tag><h1 className="mt-4 text-3xl font-semibold tracking-tight text-[#263d35]">Value operations are scoped to Allianz</h1><p className="mt-3 max-w-xl text-sm leading-6 text-[#718078]">This shared operational workspace is disabled for the selected company. No Allianz cases, reviews, actuals or skill metadata are exposed here.</p><Link className={`${secondaryClass} mt-5`} href="/dashboard">Return to your dashboard <ArrowRight size={15} /></Link></Panel></main></Shell>;

  const pendingReviews = [...(state?.reviews ?? []).filter(item => item.status === "pending"),
    ...(asanaSync.data?.reviews ?? []).filter(item => item.status === "pending")];
  const selectedObservations = (state?.observations ?? []).filter(item => item.caseId === selectedId);
  const selectedEvents = (state?.events ?? []).filter(item => item.caseId === selectedId);
  const selectedAnalyses = (state?.analyses ?? []).filter(analysis => selectedEvents.some(event => event.id === analysis.eventId));
  const selectedBaseline = state?.baselines.filter(item => item.caseId === selectedId).at(-1);
  const firstMeasure = selected?.intake.measures[0];
  const targetMeasureId = measureId || firstMeasure?.id || "";
  const chosenMeasure = selected?.intake.measures.find(item => item.id === targetMeasureId);
  const sourceManagedIds = new Set(reply?.sourceManaged?.[selectedId || ""] ?? []);

  return <div className="allianz-value-operations"><Shell><main className="mx-auto max-w-[1540px] px-4 pb-16 pt-6 sm:px-6 lg:px-9">
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.18em] text-[#537a6d]"><span className="h-1.5 w-1.5 rounded-full bg-[#537a6d]" /> Allianz Group · Value office</div><h1 className={`${tab === "inbox" || tab === "notifications" ? "text-[clamp(23px,2.4vw,30px)]" : "text-[clamp(30px,4vw,46px)]"} font-semibold leading-none tracking-[-.04em] text-[#263d35]`}>Value operations</h1><p className="mt-2 max-w-2xl text-xs leading-5 text-[#718078]">A shared control room for committed outcomes, human decisions and governed value skills.</p></div>
      <div className="flex items-center gap-2"><Tag tone="green">Shared · v{state?.version ?? "—"}</Tag><button className={secondaryClass} onClick={() => void query.refetch()}><RefreshCw className={`h-3.5 w-3.5 ${query.isFetching ? "animate-spin" : ""}`} /> Refresh</button></div>
    </div>
    {query.isLoading && <div className="space-y-4" aria-label="Loading value operations"><div className="h-24 animate-pulse rounded-xl bg-[#e8eee7]" /><div className="grid gap-4 lg:grid-cols-3"><div className="h-72 animate-pulse rounded-xl bg-[#e8eee7]" /><div className="h-72 animate-pulse rounded-xl bg-[#e8eee7] lg:col-span-2" /></div></div>}
    {query.isError && <Panel className="flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center"><AlertCircle className="h-5 w-5 text-[#a25343]" /><div className="flex-1"><b className="text-sm text-[#633f37]">Shared operations could not be loaded.</b><p className="mt-1 text-xs text-[#855c52]">{query.error.message}</p></div><button className={secondaryClass} onClick={() => void query.refetch()}>Retry</button></Panel>}
    {reply && <>
      <DemoPersonaSwitcher
        configId={company.id}
        enabled={reply.demoPersonaModeEnabled}
        personas={reply.demoPersonas}
        activePersonaId={reply.activeDemoPersonaId}
        onChanged={() => Promise.all([
          queryClient.invalidateQueries({ queryKey: key }),
          queryClient.invalidateQueries({ queryKey: ["/api/business-case-lifecycle", { configId: company.id }] }),
        ])}
      />
      {tab === "skills" && <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Skills library source">
        <button type="button" role="tab" aria-selected={skillsLibraryMode === "vro"} className={skillsLibraryMode === "vro" ? buttonClass : secondaryClass} onClick={() => setSkillsLibraryMode("vro")}>VRO skills &amp; governance</button>
        <button type="button" role="tab" aria-selected={skillsLibraryMode === "ecc"} className={skillsLibraryMode === "ecc" ? buttonClass : secondaryClass} onClick={() => setSkillsLibraryMode("ecc")}>ECC source library</button>
      </div>}
      {tab === "skills" && skillsLibraryMode === "ecc" && <Panel className="mb-4 overflow-hidden">
        <header className="border-b border-[#e5ebe4] p-4">
          <Label>ECC source library</Label>
          <h2 className="text-base font-semibold text-[#30483d]">Skills &amp; capabilities</h2>
          <p className="mt-1 text-xs text-[#718078]">Original ECC dashboard and bundled library.</p>
        </header>
        <iframe
          title="ECC capabilities dashboard"
          src={`/api/value-operations/ecc/dashboard?configId=${encodeURIComponent(company.id)}`}
          className="h-[calc(100dvh-220px)] min-h-[760px] w-full bg-[#080a0e]"
          loading="lazy"
        />
      </Panel>}
      {!editor && <div className="mb-4 flex items-start gap-3 rounded-lg border border-[#d8e1d9] bg-[#f0f4ed] px-4 py-3 text-xs leading-5 text-[#586b60]"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#507565]" /><span><b>{reply.role === "cfo" ? "CFO review identity." : "Read-only view."}</b> {reply.role === "cfo" ? "This demo identity can approve assigned funding decisions, but does not have general workspace editing or administration rights." : "Shared mutations require an authenticated tenant editor; role-specific review and governance controls are enforced by the server."}</span></div>}
      {(localError || commandMutation.error || gateMutation.error || projectApprovalMutation.error || askMutation.error) && <div role="alert" className="mb-4 flex items-start gap-3 rounded-lg border border-[#e7c9c0] bg-[#fbf0eb] px-4 py-3 text-sm text-[#814b3d]"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><div className="flex-1">{localError || commandMutation.error?.message || gateMutation.error?.message || projectApprovalMutation.error?.message || askMutation.error?.message}</div><button className="underline" onClick={() => { setLocalError(""); commandMutation.reset(); gateMutation.reset(); projectApprovalMutation.reset(); askMutation.reset(); }}>Dismiss</button></div>}
      {tab !== "inbox" && tab !== "notifications" && <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Tracked cases", value: monitoredCases.length, note: "approved and converted", icon: Target },
          { label: "Pending human review", value: pendingReviews.length, note: "version-bound snapshots", icon: ClipboardList },
          { label: "Actuals recorded", value: state.observations.length, note: "owner and source entries", icon: Activity },
          { label: "Value events", value: state.events.length, note: `${state.skills.length} immutable skill versions`, icon: FileClock },
        ].map(metric => <Panel key={metric.label} className="p-4"><div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[.13em] text-[#718078]">{metric.label}<metric.icon className="h-4 w-4 text-[#628477]" /></div><div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#29463b]">{metric.value}</div><div className="mt-1 text-[11px] text-[#849189]">{metric.note}</div></Panel>)}
      </div>}
      <nav className="mb-5 flex w-full gap-1 overflow-x-auto rounded-xl border border-[#dbe4dc] bg-[#f1f4ef] p-1" aria-label="Value operations sections">{tabs.map(item => <button key={item.id} onClick={() => setTab(item.id)} aria-current={tab === item.id ? "page" : undefined} className={`flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2.5 text-xs font-semibold transition ${tab === item.id ? "bg-[#fbfcf8] text-[#294f43] shadow-sm" : "text-[#718078] hover:bg-white/60"}`}><item.icon className="h-3.5 w-3.5" />{item.label}{item.id === "inbox" && pendingReviews.length > 0 && <span className="rounded-full bg-[#e8eedf] px-1.5 py-0.5 text-[9px]">{pendingReviews.length}</span>}</button>)}</nav>
      {tab === "monitoring" && <div className="grid items-start gap-4 xl:grid-cols-[minmax(280px,.78fr)_minmax(0,1.7fr)]">
         <Panel className="overflow-hidden"><header className="border-b border-[#e4eae3] px-4 py-4"><div className="flex items-center justify-between"><div><Label>Approved / converted</Label><h2 className="text-base font-semibold text-[#294238]">Outcome register</h2></div><Tag>{monitoredCases.length} tracked</Tag></div></header>
           {monitoredCases.length ? <div className="divide-y divide-[#e8ede7]">{monitoredCases.map(record => <button key={record.caseId} onClick={() => { setSelectedCase(record.caseId); navigate("monitoring", record.caseId); }} className={`w-full px-4 py-3 text-left transition hover:bg-[#f3f6f1] ${selectedId === record.caseId ? "bg-[#edf3ec]" : ""}`}><div className="flex items-start justify-between gap-2"><span className="text-sm font-semibold text-[#344c42]">{record.intake.name}</span><ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-[#8b9a90]" /></div><div className="mt-1 text-[11px] text-[#849189]">{record.intake.businessOwner} · {record.projectId ? reply.projects.find(project => project.id === record.projectId)?.name || "Linked project" : "No project link"}</div><div className="mt-2 flex gap-1.5"><Tag tone={statusTone(record.stage)}>{record.stage.replaceAll("-", " ")}</Tag><Tag>v{record.version}</Tag></div></button>)}</div> : <div className="px-5 py-7"><p className="text-sm font-semibold text-[#40564b]">No approved value cases are available yet.</p><p className="mt-1 text-xs leading-5 text-[#818e85]">Approved cases appear here for actuals monitoring. Draft and in-assessment cases remain available in the skill workspace.</p><Link className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#37685c] hover:underline" href="/dashboard?tab=business-cases">Go to case intake <ArrowRight size={13} /></Link></div>}
        </Panel>
        {selected ? <div className="space-y-4">
          <Panel className="p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><Label>Case / {selected.caseId}</Label><h2 className="text-xl font-semibold tracking-tight text-[#2a4238]">{selected.intake.name}</h2><p className="mt-1 text-xs text-[#79877f]">{selected.intake.intendedOutcome}</p></div><div className="flex gap-2"><Tag tone={statusTone(selected.stage)}>{selected.stage.replaceAll("-", " ")}</Tag><Tag>Revision {selected.revision}</Tag></div></div>
            <div className="mt-4 grid gap-2 sm:grid-cols-3"><div className="rounded-lg bg-[#f1f5ef] p-3"><Label>Accountable owner</Label><div className="text-sm font-semibold text-[#354c41]">{selected.intake.businessOwner}</div></div><div className="rounded-lg bg-[#f1f5ef] p-3"><Label>Investment / baseline</Label><div className="font-mono text-sm font-semibold text-[#354c41]">{selected.intake.investment == null ? "—" : `${selected.intake.currency} ${selected.intake.investment.toLocaleString()}`}</div></div><div className="rounded-lg bg-[#f1f5ef] p-3"><Label>Review state</Label><div className="text-sm font-semibold text-[#354c41]">{state.closedCases[selected.caseId] ? "Value review closed" : "Open for value review"}</div></div></div>
             {selectedBaseline && <div className="mt-4 rounded-lg border border-[#dce7dc] px-3 py-2.5 text-xs text-[#64766b]"><b>Preserved baseline snapshot</b> · captured {dateText(selectedBaseline.at)} by {selectedBaseline.actor}; decision {selectedBaseline.decisionId}. Amendments propose changes and do not overwrite this snapshot.</div>}
            <ValueMonitoringHistory state={state} caseId={selected.caseId} />
             {selectedAnalyses.map(analysis => <Panel key={analysis.id} className="p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-[#608477]" /><h3 className="text-sm font-semibold text-[#354c41]">AI analysis</h3></div><span className="text-[10px] text-[#839087]">{dateText(analysis.at)}</span></div>{analysis.error ? <p role="alert" className="mt-2 rounded-lg border border-[#e7c9c0] bg-[#fbf0eb] px-3 py-2 text-xs text-[#814b3d]">{analysis.error}</p> : <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#445a4e]">{analysis.text}</p>}</Panel>)}
              <div className="mt-5">
                <div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold text-[#354c41]">Owned outcomes</h3><span className="text-xs text-[#839088]">Progress derives from approved baseline → target</span></div>
                <div className="space-y-3">{selected.intake.measures.map(measure => {
                  const observation = newestActual.get(measure.id);
                  const current = observation?.value ?? measure.current;
                  const progress = progressOf(measure, current);
                  const isManaged = sourceManagedIds.has(measure.id);
                  return <div key={measure.id} className="rounded-lg border border-[#e4eae3] p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#344c42]">{measure.kpi}{isManaged && <Tag tone="amber">Source-managed</Tag>}</div>
                        <div className="mt-0.5 text-xs text-[#7e8c83]">{measure.owner} · {measure.period} · target {measure.targetDate}</div>
                        {measure.baselinePeriod && <div className="mt-0.5 text-xs text-[#7e8c83]">Baseline period: {measure.baselinePeriod}</div>}
                        {measure.baselineReference && <div className="mt-0.5 text-xs text-[#7e8c83]">Baseline source: {measure.baselineReference}</div>}
                      </div>
                      <Tag tone={progress >= 70 ? "green" : "amber"}>{progress.toFixed(0)}% progress</Tag>
                    </div>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#e8eee7]"><div className="h-full rounded-full bg-[#578275] transition-[width]" style={{ width: `${progress}%` }} /></div>
                    <div className="mt-2 flex justify-between font-mono text-xs text-[#748278]"><span>Baseline {measure.baseline}{measure.unit}</span><span>Actual {current}{measure.unit}</span><span>Target {measure.target}{measure.unit}</span></div>
                    {isManaged && <p className="mt-2 text-xs leading-4 text-[#8b6c31]">Actuals arrive from the connected source. Use source correction only to record a verified correction; direct owner actual entry is disabled.</p>}
                    {observation && <p className="mt-2 text-xs text-[#89958d]">Latest saved {dateText(observation.observedAt)} · {observation.actor} · {observation.source} source</p>}
                  </div>;
                })}</div>
              </div>
            <div className="mt-5 flex flex-wrap gap-2 border-t border-[#e6ebe5] pt-4">{editor && !state.closedCases[selected.caseId] ? <button className={secondaryClass} onClick={() => { if (reason.trim().length < 5) { setLocalError("Add a reason of at least five characters before closing value review."); return; } submitCommand({ type: "close", caseId: selected.caseId, note: reason }); }}>Close value review</button> : null}{editor && state.closedCases[selected.caseId] && <button className={secondaryClass} onClick={() => { if (reason.trim().length < 5) { setLocalError("Add a reason of at least five characters before reopening value review."); return; } submitCommand({ type: "reopen", caseId: selected.caseId, note: reason }); }}>Reopen value review</button>}<input aria-label="Close or reopen reason" className={`${inputClass} max-w-md`} placeholder="Reason for close / reopen (5+ characters)" value={reason} onChange={event => setReason(event.target.value)} /></div>
          </Panel>
          <div className="grid gap-4 lg:grid-cols-2">
             <Panel className="p-5"><div className="mb-4 flex items-center gap-2"><Activity className="h-4 w-4 text-[#608477]" /><h3 className="text-sm font-semibold text-[#354c41]">Record owned actual</h3></div>{selected.intake.measures.length ? <div className="space-y-3"><label><Label>Measure</Label><select className={inputClass} value={targetMeasureId} onChange={event => setMeasureId(event.target.value)}>{selected.intake.measures.map(measure => <option key={measure.id} value={measure.id}>{measure.kpi} · {measure.unit}{sourceManagedIds.has(measure.id) ? " · source-managed" : ""}</option>)}</select></label>{chosenMeasure && sourceManagedIds.has(chosenMeasure.id) && <div className="rounded-lg border border-[#eadcb8] bg-[#faf5e8] px-3 py-2 text-xs leading-5 text-[#846b36]">This field is source-managed. Direct actual entry is disabled; submit a correction in the adjacent panel when source data needs a verified amendment.</div>}<div className="grid gap-3 sm:grid-cols-2"><label><Label>Actual value</Label><input className={inputClass} type="number" value={actual.value} disabled={sourceManagedIds.has(targetMeasureId)} onChange={event => setActual({ ...actual, value: event.target.value })} /></label><label><Label>Observed at</Label><input className={inputClass} type="datetime-local" value={actual.observedAt} disabled={sourceManagedIds.has(targetMeasureId)} onChange={event => setActual({ ...actual, observedAt: event.target.value })} /></label></div><label><Label>Evidence / reference</Label><input className={inputClass} value={actual.evidence} disabled={sourceManagedIds.has(targetMeasureId)} onChange={event => setActual({ ...actual, evidence: event.target.value })} placeholder="Report, metric extract or source" /></label><label><Label>Owner note · 5+ characters</Label><textarea className={inputClass} rows={2} value={actual.note} disabled={sourceManagedIds.has(targetMeasureId)} onChange={event => setActual({ ...actual, note: event.target.value })} /></label><button className={buttonClass} disabled={!editor || commandMutation.isPending || !chosenMeasure || sourceManagedIds.has(chosenMeasure.id) || actual.value === "" || actual.note.trim().length < 5} onClick={() => chosenMeasure && submitCommand({ type: "actual", caseId: selected.caseId, measureId: chosenMeasure.id, value: Number(actual.value), observedAt: new Date(actual.observedAt).toISOString(), evidence: actual.evidence, note: actual.note })}><Check size={14} /> Save actual</button></div> : <p className="text-xs text-[#78877d]">This case has no owned measures to update.</p>}</Panel>
            <Panel className="p-5"><div className="mb-4 flex items-center gap-2"><SlidersHorizontal className="h-4 w-4 text-[#608477]" /><h3 className="text-sm font-semibold text-[#354c41]">Correct a source value</h3></div><p className="mb-3 text-[11px] leading-5 text-[#7b8980]">Corrections require a durable evidence URL and a reason. The original observation remains in the audit trail.</p><div className="space-y-3"><label><Label>Measure</Label><select className={inputClass} value={targetMeasureId} onChange={event => setMeasureId(event.target.value)}>{selected.intake.measures.map(measure => <option key={measure.id} value={measure.id}>{measure.kpi} · {measure.unit}</option>)}</select></label><div className="grid gap-3 sm:grid-cols-2"><label><Label>Corrected value</Label><input className={inputClass} type="number" value={correction.value} onChange={event => setCorrection({ ...correction, value: event.target.value })} /></label><label><Label>Observed at</Label><input className={inputClass} type="datetime-local" value={correction.observedAt} onChange={event => setCorrection({ ...correction, observedAt: event.target.value })} /></label></div><label><Label>Evidence URL</Label><input className={inputClass} type="url" value={correction.evidence} onChange={event => setCorrection({ ...correction, evidence: event.target.value })} placeholder="https://" /></label><label><Label>Correction reason · 5+ characters</Label><textarea className={inputClass} rows={2} value={correction.note} onChange={event => setCorrection({ ...correction, note: event.target.value })} /></label><button className={secondaryClass} disabled={!editor || commandMutation.isPending || !chosenMeasure || correction.value === "" || !(correction.evidence.startsWith("https://") || correction.evidence.startsWith("http://")) || correction.note.trim().length < 5} onClick={() => chosenMeasure && submitCommand({ type: "correction", caseId: selected.caseId, measureId: chosenMeasure.id, value: Number(correction.value), observedAt: new Date(correction.observedAt).toISOString(), evidence: correction.evidence, note: correction.note })}>Submit source correction</button></div></Panel>
          </div>
          <Panel className="p-5"><div className="mb-4 flex items-center justify-between gap-3"><div><Label>Governed amendment proposal</Label><h3 className="text-sm font-semibold text-[#354c41]">Investment, financials and measures</h3></div><Tag tone="amber">Human review required</Tag></div><p className="mb-3 text-[11px] leading-5 text-[#7b8980]">Submit complete JSON schemas for proposed measures and financial assumptions. This creates a review snapshot; it does not change the approved baseline.</p><div className="grid gap-3 lg:grid-cols-3"><label><Label>Proposed investment</Label><input className={inputClass} type="number" value={amendment.investment} onChange={event => setAmendment({ ...amendment, investment: event.target.value })} /></label><label className="lg:col-span-1"><Label>Financials JSON or null</Label><textarea className={`${inputClass} font-mono text-[11px]`} rows={5} value={amendment.financials || JSON.stringify(selected.intake.financials, null, 2)} onChange={event => setAmendment({ ...amendment, financials: event.target.value })} /></label><label className="lg:col-span-1"><Label>Measures JSON array</Label><textarea className={`${inputClass} font-mono text-[11px]`} rows={5} value={amendment.measures || JSON.stringify(selected.intake.measures, null, 2)} onChange={event => setAmendment({ ...amendment, measures: event.target.value })} /></label></div><label className="mt-3 block"><Label>Proposal reason · 5+ characters</Label><input className={inputClass} value={amendment.note} onChange={event => setAmendment({ ...amendment, note: event.target.value })} /></label><div className="mt-3 flex flex-wrap items-center gap-3"><button className={buttonClass} disabled={!editor || commandMutation.isPending || amendment.note.trim().length < 5 || amendment.investment === ""} onClick={() => { try { const financials = JSON.parse(amendment.financials || JSON.stringify(selected.intake.financials)) as BusinessCaseFinancials | null; const measures = JSON.parse(amendment.measures || JSON.stringify(selected.intake.measures)) as BusinessCaseLifecycle["intake"]["measures"]; submitCommand({ type: "amendment", caseId: selected.caseId, investment: Number(amendment.investment), financials, measures, note: amendment.note }); } catch { setLocalError("Financials must be valid JSON or null, and measures must be a valid JSON array."); } }}>Propose amendment</button><span className="text-[10px] text-[#87938b]">{editor ? "Shared approval is completed separately in the review inbox." : "Editors only."}</span></div></Panel>
           <Panel className="p-5"><div className="mb-3 flex items-center gap-2"><Sparkles className="h-4 w-4 text-[#608477]" /><h3 className="text-sm font-semibold text-[#354c41]">Ask about this case</h3></div><div className="flex flex-col gap-2 sm:flex-row"><input className={`${inputClass} flex-1`} value={ask.question} onChange={event => setAsk({ ...ask, question: event.target.value })} placeholder="Ask a grounded question about this project's saved value record…" /><button className={buttonClass} disabled={askMutation.isPending || ask.question.trim().length < 5 || !selectedId} onClick={() => selectedId && askMutation.mutate({ caseId: selectedId, question: ask.question, generation: scopeGeneration.current })}><Send size={14} />{askMutation.isPending ? "Checking…" : "Ask"}</button></div>{ask.answer && <div className="mt-3 rounded-lg bg-[#f0f4ed] p-3 text-sm leading-6 text-[#445a4e]">{ask.answer}{ask.eventId && <div className="mt-2 border-t border-[#dce5da] pt-2 text-[10px] text-[#77867c]">Trace event {ask.eventId} · {state.events.find(event => event.id === ask.eventId)?.aiStatus || "analysis pending"}</div>}</div>}</Panel>
          <div className="grid gap-4 lg:grid-cols-2"><Panel className="p-5"><div className="mb-3 flex items-center gap-2"><Clock3 className="h-4 w-4 text-[#608477]" /><h3 className="text-sm font-semibold text-[#354c41]">Actuals & source history</h3></div>{selectedObservations.length ? <div className="space-y-2">{selectedObservations.map(item => <div key={item.id} className="border-t border-[#e7ece5] pt-2 text-xs"><div className="flex flex-wrap justify-between gap-2"><b>{selected.intake.measures.find(m => m.id === item.measureId)?.kpi}: {item.previous} → {item.value}</b><span className="text-[#839087]">{dateText(item.observedAt)}</span></div><p className="mt-1 text-[#78877e]">{item.actor} · {item.source} · {item.note}</p>{item.evidence && <p className="mt-1 break-all text-[#718078]">{item.evidence}</p>}</div>)}</div> : <p className="text-xs text-[#829087]">No actuals have been recorded for this case.</p>}</Panel><Panel className="p-5"><div className="mb-3 flex items-center gap-2"><FileClock className="h-4 w-4 text-[#608477]" /><h3 className="text-sm font-semibold text-[#354c41]">Audit history</h3></div>{[...selectedEvents].slice(0, 12).map(event => <div key={event.id} className="border-t border-[#e7ece5] py-2"><div className="flex flex-wrap justify-between gap-2 text-xs"><b className="capitalize text-[#43594d]">{event.type.replaceAll("_", " ")}</b><span className="text-[#839087]">{dateText(event.at)}</span></div><p className="mt-1 text-[11px] text-[#748279]">{event.actor} · {event.summary}</p>{event.material && <Tag tone="amber">Material</Tag>}{event.aiStatus !== "not-required" && <span className="ml-2"><Tag tone={statusTone(event.aiStatus)}>AI {event.aiStatus}</Tag></span>}</div>)}{!selectedEvents.length && <p className="text-xs text-[#829087]">No value events recorded yet.</p>}</Panel></div>
        </div> : <Panel className="p-8 text-sm text-[#738178]">No approved or converted cases are available for monitoring.</Panel>}
      </div>}
        {tab === "inbox" && <>
          <ValueReviewInbox reply={reply} asanaPendingCount={asanaSync.data?.reviews.filter(item => item.status === "pending").length || 0}
            asanaReviews={<AsanaPlanningReviews companyId={company.id} canEdit={["admin", "editor"].includes(reply.role)} />}
            busy={commandMutation.isPending || gateMutation.isPending || projectApprovalMutation.isPending} onCommand={submitCommand} selectedReviewId={selectedReviewId} selectedCaseId={initialCase} onSelect={review => { setSelectedCase(review.caseId); setLocation(valueReviewHref(review.caseId, review.id)); }} onDecision={(review, decision, notes) => {
          const record = cases.find(item => item.caseId === review.caseId);
          if (!record) { setLocalError("The live business-case record for this review is unavailable."); return; }
          setLocalError("");
          if (review.kind === "sponsor" || review.kind === "executive" || review.kind === "investment") {
            gateMutation.mutate({ record, review, decision, notes });
          } else if (review.kind === "project-approval") {
            projectApprovalMutation.mutate({ record, review, decision, notes });
          } else {
            submitCommand({ type: "decide", reviewId: review.id, decision, note: notes });
          }
         }} />
          <ValueScenarioReviewQueue configId={company.id} />
     </>}
      {tab === "notifications" && <>
        <ValueNotificationCenter reply={reply} busy={commandMutation.isPending} onCommand={submitCommand} />
        <ValueScenarioNotificationHistory configId={company.id} />
      </>}
      {tab === "skills" && skillsLibraryMode === "vro" && <GovernedSkillsCatalog
        skills={state.skills}
        activeVersions={state.activeSkills}
        segments={[...new Set([
          ...reply.projects.map(project => project.divisionId),
          ...cases.map(item => item.intake.divisionId),
        ].filter((id): id is string => typeof id === "string" && id.length > 0))]
          .sort().map(id => ({ id, name: id }))}
        usage={cases.map(item => {
          const events = state.events.filter(event => event.caseId === item.caseId);
          const versionIds = [...new Set([
            ...(state.attachments[item.caseId] ?? []),
            ...events.flatMap(event => event.skillVersionIds),
          ])];
          return { id: item.caseId, name: item.intake.name, projectId: item.projectId,
            projectName: reply.projects.find(project => project.id === item.projectId)?.name || null,
            versionIds, measures: item.intake.measures.map(measure => measure.kpi),
            executions: events.filter(event => event.skillVersionIds.some(id => versionIds.includes(id))).map(event => ({
              id: event.id, versionIds: event.skillVersionIds, at: event.at, type: event.type, summary: event.summary, status: event.aiStatus,
              reviews: state.reviews.filter(review => review.caseId === item.caseId && review.sourceEventId === event.id)
                .map(review => ({ id: review.id, kind: review.kind, status: review.status, title: review.title })),
            })) };
        })}
        canEdit={editor}
        canAdmin={admin}
        pending={commandMutation.isPending}
        governance={state}
        onCommand={submitCommand}
        onEvaluate={draft => jsonRequest<{ summary: string; gaps: string[]; followUpQuestions: string[] }>(
          "/api/value-operations/skills/evaluate", company.id, draft)}
        onOpenCase={id => {
          const record = cases.find(item => item.caseId === id);
          setLocation(record && isOpportunityRecord(record)
            ? `/dashboard?tab=opportunities&case=${encodeURIComponent(id)}`
            : `/dashboard?tab=business-cases&view=value-pipeline&case=${encodeURIComponent(id)}`);
        }}
        onDraftRevision={skill => setDraftSkill({
          skillId: skill.skillId, name: skill.name, description: skill.description, instructions: skill.instructions,
          segmentIds: skill.segmentIds.join(", "), projectTypes: skill.projectTypes.join(", "),
          triggers: skill.triggers.join(", "), dependencies: skill.dependencies.join(", "),
          rules: JSON.stringify(skill.rules, null, 2), fixtures: JSON.stringify(skill.fixtures, null, 2),
          note: `Revision of ${skill.id}`,
        })}
      />}
       {tab === "skills" && skillsLibraryMode === "vro" && <div className="grid items-start gap-4 xl:grid-cols-[minmax(300px,.9fr)_minmax(0,1.5fr)]"><div className="space-y-4"><Panel className="overflow-hidden"><header className="border-b border-[#e5ebe4] p-4"><Label>Governed repository</Label><h2 className="text-base font-semibold text-[#30483d]">Immutable skill versions</h2><p className="mt-2 text-[11px] leading-5 text-[#718078]">Built-ins include opportunity-discovery, benefit-assurance and policy-review. The app applies stored Claude instructions through its managed application run path, with deterministic rule evaluation around outputs; this is not a provider-native Skills API.</p></header>{state.skills.map(skill => <SkillRow key={skill.id} skill={skill} state={state} attachIds={attachIds} setAttachIds={setAttachIds} compareIds={compareIds} setCompareIds={setCompareIds} editor={editor} admin={admin} mutationPending={commandMutation.isPending} onCommand={submitCommand} onDraftRevision={() => setDraftSkill({ skillId: skill.skillId, name: skill.name, description: skill.description, instructions: skill.instructions, segmentIds: skill.segmentIds.join(", "), projectTypes: skill.projectTypes.join(", "), triggers: skill.triggers.join(", "), dependencies: skill.dependencies.join(", "), rules: JSON.stringify(skill.rules, null, 2), fixtures: JSON.stringify(skill.fixtures, null, 2), note: `Revision of ${skill.id}` })} attached={attachedSkillIds.includes(skill.id)} />)}</Panel>
           {compareIds.length > 0 && <SkillComparison skills={state.skills.filter(skill => compareIds.includes(skill.id))} onClear={() => setCompareIds([])} />}
           <Panel className="p-4"><Label>Attach versions to any case</Label><select className={inputClass} value={selectedId || ""} onChange={event => { setSelectedCase(event.target.value); navigate("skills", event.target.value); }}><option value="">Select case</option>{cases.map(item => <option key={item.caseId} value={item.caseId}>{item.intake.name} · {item.stage.replaceAll("-", " ")}</option>)}</select><div className="mt-3 rounded-lg bg-[#f1f5ef] p-3"><Label>Currently attached skills</Label>{attachedSkillIds.length ? <div className="flex flex-wrap gap-1.5">{attachedSkillIds.map(id => { const skill = state.skills.find(item => item.id === id); return <Tag key={id} tone="green">{skill?.name || id} · v{skill?.version ?? "?"}</Tag>; })}</div> : <p className="text-xs text-[#7d8b82]">No skill versions attached.</p>}<p className="mt-2 text-[10px] leading-4 text-[#859188]">Synchronization pins assurance and intake skills to cases. Each selected attachment set must include at least one measurement-trigger skill.</p></div><button className={`${secondaryClass} mt-3`} disabled={!editor || !selectedId || !attachIds.length || !attachHasMeasurement || reason.trim().length < 5 || commandMutation.isPending} onClick={() => submitCommand({ type: "attach", caseId: selectedId!, versionIds: attachIds, note: reason })}>Attach selected versions</button>{attachIds.length > 0 && !attachHasMeasurement && <p role="alert" className="mt-2 text-xs text-[#975344]">Select at least one version with the measurement trigger before attaching.</p>}<input className={`${inputClass} mt-3`} value={reason} onChange={event => setReason(event.target.value)} placeholder="Attachment reason (5+ characters)" /></Panel></div>
          <div className="space-y-4"><SkillDraftForm value={draftSkill} setValue={setDraftSkill} editor={editor} pending={commandMutation.isPending} onSubmit={payload => submitCommand(payload)} /><Panel className="p-5"><div className="mb-3 flex items-center gap-2"><FileClock className="h-4 w-4 text-[#608477]" /><h3 className="text-sm font-semibold text-[#354c41]">Test & activation history</h3></div>{state.tests.length ? state.tests.map(test => <div key={test.id} className="border-t border-[#e6ece5] py-2 text-xs"><div className="flex justify-between gap-2"><b>{state.skills.find(skill => skill.id === test.versionId)?.name || test.versionId} · {test.passed ? "Passed" : "Failed"}</b><span className="text-[#87938a]">{dateText(test.at)}</span></div><p className="mt-1 text-[#718078]">{test.actor} · {test.results.filter(result => result.passed).length}/{test.results.length} fixtures passed</p></div>) : <p className="text-xs text-[#7f8c83]">No test runs recorded yet.</p>}<div className="mt-4 border-t border-[#e6ece5] pt-3"><Label>Current activation by skill</Label>{Object.entries(state.activeSkills).map(([id, versionId]) => <div key={id} className="flex flex-wrap justify-between gap-2 py-1 text-xs"><span>{id}</span><b>{state.skills.find(skill => skill.id === versionId)?.name || versionId} · v{state.skills.find(skill => skill.id === versionId)?.version}</b></div>)}</div><div className="mt-4 border-t border-[#e6ece5] pt-3"><Label>Activation & change ledger</Label>{(state.skillHistory ?? []).length ? [...state.skillHistory].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 16).map(entry => { const skill = state.skills.find(item => item.id === entry.versionId); return <div key={entry.id} className="border-t border-[#e6ece5] py-2 text-xs"><div className="flex flex-wrap justify-between gap-2"><b className="text-[#43594d]">{entry.type.replaceAll("-", " ")} · {skill?.name || entry.versionId}{skill ? ` v${skill.version}` : ""}</b><span className="text-[#87938a]">{dateText(entry.at)}</span></div><p className="mt-1 text-[#718078]">{entry.actor}{entry.notes ? ` · ${entry.notes}` : ""}</p></div>; }) : <p className="text-xs text-[#7f8c83]">No skill activation or governance changes recorded yet.</p>}</div></Panel></div></div>}
    </>}
  </main></Shell></div>;
}

function Shell({ children }: { children: ReactNode }) {
  return <div className="min-h-[100dvh] bg-[#edf1eb] text-[#293e34]"><header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-[#dbe3db] bg-[#f8faf6]/95 px-4 backdrop-blur"><MobileMenuButton /><Link href="/dashboard" className="shrink-0"><CompanyLogo size="md" /></Link><div className="hidden border-l border-[#dbe3db] pl-4 sm:block"><div className="text-[9px] font-bold uppercase tracking-[.15em] text-[#7b8c81]">Allianz Group</div><div className="text-xs font-semibold text-[#3c5649]">Value Realization Office</div></div><span className="ml-auto flex items-center gap-1.5 text-[10px] text-[#7b8c81]"><CircleDot size={11} className="text-[#6d9680]" /> Shared workspace</span></header><div className="flex min-h-[calc(100dvh-56px)]"><AgentSidebar activeTab="vro-agent" /><div className="min-w-0 flex-1">{children}</div></div></div>;
}

function SkillRow({ skill, state, attachIds, setAttachIds, compareIds, setCompareIds, editor, admin, mutationPending, onCommand, onDraftRevision, attached }: {
  skill: ValueSkill; state: ValueOperationsReply["state"];
  attachIds: string[]; setAttachIds: (ids: string[]) => void; compareIds: string[]; setCompareIds: (ids: string[]) => void;
  editor: boolean; admin: boolean; mutationPending: boolean;
  onCommand: (command: ValueOperationsCommand) => void;
  onDraftRevision: () => void; attached: boolean;
}) {
  const [reason, setReason] = useState("");
  const test = state.tests.find(item => item.versionId === skill.id);
  const active = state.activeSkills[skill.skillId] === skill.id;
  return <details className="border-b border-[#e6ece5] p-4 last:border-0"><summary className="flex cursor-pointer list-none items-center justify-between gap-3"><span><b className="text-sm text-[#3b5246]">{skill.name}</b><span className="ml-2 font-mono text-[10px] text-[#87938a]">v{skill.version}</span><span className="mt-1 block text-[10px] text-[#7d8b82]">{skill.skillId} · by {skill.author}</span></span><span className="flex gap-1.5">{active && <Tag tone="green">Active</Tag>}{attached && <Tag tone="green">Attached</Tag>}{test && <Tag tone={test.passed ? "green" : "red"}>{test.passed ? "Test passed" : "Test failed"}</Tag>}</span></summary><div className="mt-3 space-y-3 text-xs leading-5 text-[#66766c]"><p>{skill.description}</p><div className="grid gap-2 sm:grid-cols-2"><div><Label>Applicability</Label>{skill.segmentIds.join(", ") || "All segments"} · {skill.projectTypes.join(", ") || "All project types"}</div><div><Label>Triggers / dependencies</Label>{skill.triggers.join(", ")} · {skill.dependencies.join(", ") || "none"}</div></div><div className="rounded-md bg-[#f1f5ef] p-3"><Label>Rules · immutable version {skill.version}</Label>Material change {skill.rules.materialChangePct}% · minimum progress {skill.rules.minimumProgressPct}% · risk notifications {skill.rules.notifyOnDeliveryRisk ? "on" : "off"}</div><details><summary className="cursor-pointer font-semibold">Instructions & fixtures · exact saved version</summary><pre className="mt-2 max-h-44 overflow-auto whitespace-pre-wrap rounded bg-[#f2f5f1] p-3 font-sans text-[11px]">{skill.instructions}</pre><div className="mt-2 space-y-1">{skill.fixtures.map(fixture => <div key={fixture.name} className="rounded border border-[#e4eae2] px-2 py-1">{fixture.name}: {fixture.baseline} → {fixture.target} · {fixture.previous} → {fixture.current} · material {String(fixture.material)} · at risk {String(fixture.atRisk)}</div>)}</div></details><p className="text-[10px] text-[#87938a]">Created {dateText(skill.createdAt)} · {skill.changeReason}</p><div className="flex flex-wrap gap-2"><button className={secondaryClass} disabled={!editor || mutationPending} onClick={() => onCommand({ type: "test-skill", versionId: skill.id })}>Run fixture tests</button><button className={secondaryClass} disabled={!admin || mutationPending || !test?.passed || reason.trim().length < 5} title={!admin ? "Activation requires a workspace administrator." : ""} onClick={() => onCommand({ type: "activate-skill", versionId: skill.id, note: reason })}>{active ? "Active version" : "Activate / rollback to this version"}</button><button className={secondaryClass} disabled={!editor} onClick={onDraftRevision}>Draft revision</button><label className="flex items-center gap-2 rounded-lg border border-[#d5dfd7] px-3 py-2 text-[10px]"><input type="checkbox" checked={compareIds.includes(skill.id)} onChange={event => setCompareIds(event.target.checked ? [...compareIds, skill.id].slice(-2) : compareIds.filter(id => id !== skill.id))} /> Compare version</label><label className="flex items-center gap-2 rounded-lg border border-[#d5dfd7] px-3 py-2 text-[10px]"><input type="checkbox" checked={attachIds.includes(skill.id)} onChange={event => setAttachIds(event.target.checked ? [...attachIds, skill.id].slice(0, 8) : attachIds.filter(id => id !== skill.id))} /> Select for attachment</label></div><input className={inputClass} value={reason} onChange={event => setReason(event.target.value)} placeholder="Activation reason (5+ characters)" />{attached && <Tag tone="green">Attached to selected case</Tag>}</div></details>;
}

function SkillComparison({ skills, onClear }: { skills: ValueSkill[]; onClear: () => void }) {
  const ordered = [...skills].sort((a, b) => a.skillId.localeCompare(b.skillId) || a.version - b.version);
  return <Panel className="p-4"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><Label>Immutable version comparison</Label><h3 className="text-sm font-semibold text-[#354c41]">Saved instructions & controls</h3></div><button className={secondaryClass} onClick={onClear}>Clear comparison</button></div>{ordered.length < 2 ? <p className="text-xs text-[#718078]">Select another immutable version to compare exact saved instructions and rules side by side.</p> : <div className="grid gap-3 lg:grid-cols-2">{ordered.map(skill => <section key={skill.id} className="min-w-0 rounded-lg border border-[#e2e9e1] p-3"><div className="mb-3 flex items-center justify-between gap-2"><b className="text-sm text-[#3b5246]">{skill.name}</b><Tag>{skill.skillId} · v{skill.version}</Tag></div><Label>Exact instructions</Label><pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-[#f1f5ef] p-3 text-[10px] leading-4 text-[#53675a]">{skill.instructions}</pre><Label>Deterministic rules</Label><pre className="overflow-auto rounded bg-[#f1f5ef] p-3 font-mono text-[10px] leading-4 text-[#53675a]">{JSON.stringify(skill.rules, null, 2)}</pre><Label>Fixtures · {skill.fixtures.length}</Label><div className="space-y-1">{skill.fixtures.map(fixture => <p key={fixture.name} className="rounded border border-[#e5ebe4] px-2 py-1 text-[10px] text-[#66766c]">{fixture.name}: {fixture.previous} → {fixture.current}; material {String(fixture.material)}, at risk {String(fixture.atRisk)}</p>)}</div><p className="mt-2 text-[10px] text-[#849188]">Immutable record {skill.id} · {skill.changeReason}</p></section>)}</div>}</Panel>;
}

type SkillDraft = { skillId: string; name: string; description: string; instructions: string; segmentIds: string; projectTypes: string; triggers: string; dependencies: string; rules: string; fixtures: string; note: string };
function SkillDraftForm({ value, setValue, editor, pending, onSubmit }: {
  value: SkillDraft;
  setValue: (value: SkillDraft) => void; editor: boolean; pending: boolean;
  onSubmit: (command: ValueOperationsCommand) => void;
}) {
  const [error, setError] = useState("");
  const update = (key: keyof typeof value, next: string) => setValue({ ...value, [key]: next });
  return <Panel className="p-5"><div className="mb-4 flex items-center gap-2"><BookOpen className="h-4 w-4 text-[#608477]" /><div><Label>Versioned governance</Label><h3 className="text-sm font-semibold text-[#354c41]">Draft a skill version</h3></div></div><p className="mb-4 text-[11px] leading-5 text-[#7b8980]">Versions are immutable after creation. Test the fixtures before activation; activating an older version is the rollback path.</p><div className="grid gap-3 sm:grid-cols-2"><label><Label>Skill ID · lowercase-hyphenated</Label><input className={inputClass} value={value.skillId} onChange={event => update("skillId", event.target.value)} placeholder="benefit-assurance" /></label><label><Label>Version name</Label><input className={inputClass} value={value.name} onChange={event => update("name", event.target.value)} /></label><label className="sm:col-span-2"><Label>Description · 10+ characters</Label><textarea className={inputClass} rows={2} value={value.description} onChange={event => update("description", event.target.value)} /></label><label className="sm:col-span-2"><Label>Instructions · 20+ characters</Label><textarea className={inputClass} rows={3} value={value.instructions} onChange={event => update("instructions", event.target.value)} /></label><label><Label>Segment IDs · comma separated</Label><input className={inputClass} value={value.segmentIds} onChange={event => update("segmentIds", event.target.value)} /></label><label><Label>Project types · comma separated</Label><input className={inputClass} value={value.projectTypes} onChange={event => update("projectTypes", event.target.value)} /></label><label><Label>Triggers · measurement, delivery, investment</Label><input className={inputClass} value={value.triggers} onChange={event => update("triggers", event.target.value)} /></label><label><Label>Dependencies · comma separated</Label><input className={inputClass} value={value.dependencies} onChange={event => update("dependencies", event.target.value)} /></label><label className="sm:col-span-2"><Label>Value rules JSON</Label><textarea className={`${inputClass} font-mono text-[11px]`} rows={3} value={value.rules} onChange={event => update("rules", event.target.value)} /></label><label className="sm:col-span-2"><Label>Fixtures JSON · 2–20</Label><textarea className={`${inputClass} font-mono text-[11px]`} rows={5} value={value.fixtures} onChange={event => update("fixtures", event.target.value)} /></label><label className="sm:col-span-2"><Label>Change reason · 5+ characters</Label><input className={inputClass} value={value.note} onChange={event => update("note", event.target.value)} /></label></div>{error && <p role="alert" className="mt-3 rounded-lg bg-[#fbf0eb] px-3 py-2 text-xs text-[#814b3d]">{error}</p>}<button className={`${buttonClass} mt-4`} disabled={!editor || pending || value.skillId.length < 3 || value.name.trim().length < 3 || value.description.trim().length < 10 || value.instructions.trim().length < 20 || value.note.trim().length < 5} onClick={() => { try { const rules = JSON.parse(value.rules); const fixtures = JSON.parse(value.fixtures); setError(""); onSubmit({ type: "draft-skill", skillId: value.skillId, skillKind: "general", name: value.name, description: value.description, instructions: value.instructions, segmentIds: value.segmentIds.split(",").map(s => s.trim()).filter(Boolean), projectTypes: value.projectTypes.split(",").map(s => s.trim()).filter(Boolean), triggers: value.triggers.split(",").map(s => s.trim()).filter(Boolean) as ("measurement" | "delivery" | "investment")[], dependencies: value.dependencies.split(",").map(s => s.trim()).filter(Boolean), rules, fixtures, note: value.note }); } catch { setError("Rules and fixtures must be valid JSON."); } }}>Create immutable draft</button></Panel>;
}
