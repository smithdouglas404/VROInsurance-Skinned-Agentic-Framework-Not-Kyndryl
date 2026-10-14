import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Check, CircleAlert, Clock3, RotateCcw, Send, ShieldCheck, Sparkles, Undo2 } from "lucide-react";
import { tenantFetch } from "@/lib/queryClient";

type AgentWorkspace = {
  insights: any[];
  runs: any[];
  questions: any[];
  activeRules: any[];
};

type RuleProvenance = {
  status: "unavailable" | "available";
  source?: { id: string; ruleKey: string; version: number; name: string; autonomyMode: string };
  active?: { id: string; ruleKey: string; version: number; name: string } | null;
  activeState?: "current" | "different" | "inactive";
};

type AgentRule = {
  id: string;
  ruleKey: string;
  version: number;
  name: string;
  instructions: string;
  autonomyMode: "hitl" | "hootl";
  status: "draft" | "active" | "superseded";
  changeNote: string | null;
  activatedAt: string | null;
  createdAt: string;
};

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await tenantFetch(path, {
    ...init,
    headers: { ...(init?.headers || {}), ...(init?.body ? { "Content-Type": "application/json" } : {}) },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body as T;
}

const buttonPrimary = "inline-flex items-center justify-center gap-2 rounded-md bg-blue-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50";
const buttonSecondary = "inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const fieldClass = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const labelClass = "block text-xs font-semibold text-slate-600";

function PanelTitle({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="flex flex-wrap items-start justify-between gap-3">
    <div><h2 className="text-base font-bold text-slate-950">{title}</h2><p className="mt-1 max-w-3xl text-xs leading-5 text-slate-500">{description}</p></div>
    {action}
  </div>;
}

function ErrorBox({ message }: { message: string }) {
  return <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{message}</div>;
}

export function MnaAgentConsole({
  tenantId,
  dealId,
  view,
  selectedRuleId,
  onOpenRule,
}: {
  tenantId: string;
  dealId: string;
  view: "ai insights" | "agent inbox" | "agent rules";
  selectedRuleId?: string | null;
  onOpenRule: (dealId: string, ruleId: string) => void;
}) {
  if (view === "ai insights") return <InsightsPanel tenantId={tenantId} dealId={dealId} onOpenRule={onOpenRule} />;
  if (view === "agent inbox") return <InboxPanel tenantId={tenantId} onOpenRule={onOpenRule} />;
  return <RulesPanel tenantId={tenantId} selectedRuleId={selectedRuleId} />;
}

function InsightsPanel({ tenantId, dealId, onOpenRule }: { tenantId: string; dealId: string; onOpenRule: (dealId: string, ruleId: string) => void }) {
  const queryClient = useQueryClient();
  const [questionText, setQuestionText] = useState("");
  const [questionError, setQuestionError] = useState("");
  const [latestAnswer, setLatestAnswer] = useState<any>(null);
  const workspaceKey = ["/api/mna/deals", tenantId, dealId, "agent"];
  const workspaceQuery = useQuery({
    queryKey: workspaceKey,
    queryFn: () => api<AgentWorkspace>(`/api/mna/deals/${encodeURIComponent(dealId)}/agent`),
    refetchInterval: (query) => query.state.data?.runs?.some((run) => run.status === "queued" || run.status === "running") ? 2000 : false,
  });
  const refreshMutation = useMutation({
    mutationFn: () => api(`/api/mna/deals/${encodeURIComponent(dealId)}/agent/refresh`, { method: "POST", body: JSON.stringify({}) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: workspaceKey }),
  });
  const questionMutation = useMutation({
    mutationFn: (question: string) => api<any>(`/api/mna/deals/${encodeURIComponent(dealId)}/agent/questions`, {
      method: "POST",
      body: JSON.stringify({ question }),
    }),
    onSuccess: async (answer) => {
      setLatestAnswer(answer);
      setQuestionText("");
      setQuestionError("");
      await queryClient.invalidateQueries({ queryKey: workspaceKey });
    },
    onError: (error) => setQuestionError(error.message),
  });
  const workspace = workspaceQuery.data;
  const lastRun = workspace?.runs?.[0];

  return <div className="space-y-4">
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <PanelTitle
        title="AI insights and recommendations"
        description="The M&A agent re-reads this deal after recorded changes. Insights cite deal records; modeled entries remain labeled and finance approval is never automated."
        action={<button className={buttonSecondary} onClick={() => refreshMutation.mutate()} disabled={refreshMutation.isPending}>
          <RotateCcw className={`h-4 w-4 ${refreshMutation.isPending ? "animate-spin" : ""}`} />
          {refreshMutation.isPending ? "Starting…" : "Run analysis"}
        </button>}
      />
      {workspaceQuery.isError && <div className="mt-4"><ErrorBox message={(workspaceQuery.error as Error).message} /></div>}
      {refreshMutation.isError && <div className="mt-4"><ErrorBox message={(refreshMutation.error as Error).message} /></div>}
      {lastRun && <div className={`mt-4 flex items-start gap-2 rounded-md p-3 text-xs ${lastRun.status === "failed" ? "border border-red-200 bg-red-50 text-red-800" : "border border-slate-200 bg-slate-50 text-slate-600"}`}>
        {lastRun.status === "failed" ? <CircleAlert className="h-4 w-4 shrink-0" /> : lastRun.status === "queued" || lastRun.status === "running" ? <Clock3 className="h-4 w-4 shrink-0" /> : <Bot className="h-4 w-4 shrink-0" />}
        <span><strong>{lastRun.status === "queued" ? "Analysis queued" : lastRun.status === "running" ? "Analysis running" : lastRun.status === "failed" ? "Analysis failed" : "Latest analysis"}</strong>
          {lastRun.summary ? ` · ${lastRun.summary}` : ""}
          {lastRun.error ? ` · ${lastRun.error}` : ""}
        </span>
      </div>}
      {workspace?.activeRules?.length ? <p className="mt-3 text-[11px] text-slate-500">Applying {workspace.activeRules.length} active policy rule{workspace.activeRules.length === 1 ? "" : "s"}: {workspace.activeRules.map((rule: any) => `${rule.name} v${rule.version}`).join(", ")}.</p>
        : <p className="mt-3 text-[11px] text-slate-500">No custom policy rules are active; built-in evidence and approval controls still apply.</p>}
    </section>

    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="text-sm font-bold text-slate-900">Latest findings</h3>
      {workspaceQuery.isLoading ? <p className="mt-3 text-sm text-slate-500">Loading agent findings…</p>
        : !workspace?.insights?.length ? <p className="mt-3 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-sm text-slate-500">No findings yet. Run an analysis or update a deal record to start the agent.</p>
          : <div className="mt-3 space-y-3">{workspace.insights.map((item: any) => <article key={item.id} className={`rounded-lg border p-4 ${item.kind === "alert" ? "border-amber-200 bg-amber-50/50" : "border-slate-200"}`}>
            <div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase ${item.kind === "alert" ? "bg-amber-100 text-amber-900" : item.kind === "recommendation" ? "bg-blue-100 text-blue-800" : "bg-slate-100 text-slate-700"}`}>{item.kind === "recommendation" ? "Potential recommendation" : item.kind}</span><span className="rounded-full bg-white/70 px-2 py-1 text-[10px] font-semibold text-slate-600">{item.severity}</span><time className="ml-auto text-[10px] text-slate-400">{new Date(item.createdAt).toLocaleString()}</time></div>
            <h4 className="mt-2 text-sm font-semibold text-slate-900">{item.title}</h4>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-slate-700">{item.body}</p>
             {item.kind === "recommendation" && <RuleProvenanceNote provenance={item.ruleProvenance} dealId={dealId} onOpenRule={onOpenRule} />}
            {Array.isArray(item.evidence) && item.evidence.length > 0 && <p className="mt-2 text-[10px] text-slate-500">Evidence record IDs: {item.evidence.map((entry: any) => entry.recordId).join(", ")}</p>}
          </article>)}</div>}
    </section>

    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <PanelTitle title="Ask the M&A agent" description="Ask about this deal’s current records. The answer is saved with record references; unsupported facts should be called out, not guessed." />
      <form className="mt-4 space-y-3" onSubmit={(event: FormEvent) => {
        event.preventDefault();
        setQuestionError("");
        setLatestAnswer(null);
        questionMutation.mutate(questionText);
      }}>
        <label className={labelClass}>Question<textarea className={fieldClass} rows={3} maxLength={2000} required minLength={4} value={questionText} onChange={(event) => setQuestionText(event.target.value)} placeholder="What changed recently, and which integration milestone should I review first?" /></label>
        <button className={buttonPrimary} disabled={questionMutation.isPending || questionText.trim().length < 4}>
          <Send className="h-4 w-4" /> {questionMutation.isPending ? "Waiting for the agent…" : "Ask"}
        </button>
      </form>
      {questionError && <div className="mt-3"><ErrorBox message={questionError} /></div>}
      {latestAnswer && <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4">
        <p className="text-[10px] font-bold uppercase tracking-wide text-blue-800">Agent response</p>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-800">{latestAnswer.answer}</p>
        {latestAnswer.evidence?.length > 0 && <p className="mt-2 text-[10px] text-slate-500">Supporting records: {latestAnswer.evidence.map((entry: any) => entry.recordId).join(", ")}</p>}
      </div>}
      {workspace?.questions?.length ? <div className="mt-5 border-t border-slate-100 pt-4">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Recent questions</h3>
        <div className="mt-2 space-y-3">{workspace.questions.slice(0, 5).map((item: any) => <div key={item.id} className="rounded-md bg-slate-50 p-3">
          <p className="text-xs font-semibold text-slate-800">{item.question}</p><p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-600">{item.answer}</p>
        </div>)}</div>
      </div> : null}
    </section>
  </div>;
}

function InboxPanel({ tenantId, onOpenRule }: { tenantId: string; onOpenRule: (dealId: string, ruleId: string) => void }) {
  const queryClient = useQueryClient();
  const [showResolved, setShowResolved] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const inboxKey = ["/api/mna/agent/inbox", tenantId];
  const inboxQuery = useQuery({
    queryKey: inboxKey,
    queryFn: () => api<any[]>("/api/mna/agent/inbox"),
    refetchInterval: 4000,
  });
  const decisionMutation = useMutation({
    mutationFn: ({ id, decision, note }: { id: string; decision: string; note: string; dealId: string }) => api(`/api/mna/agent/inbox/${encodeURIComponent(id)}/decision`, {
      method: "POST",
      body: JSON.stringify({ decision, note: note || null }),
    }),
    onSuccess: async (_result, variables) => {
      setNotes((current) => ({ ...current, [variables.id]: "" }));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: inboxKey }),
        queryClient.invalidateQueries({ queryKey: ["/api/mna/deals", tenantId] }),
        queryClient.invalidateQueries({ queryKey: ["/api/mna/deals", tenantId, variables.dealId, "imo"] }),
      ]);
    },
  });
  const openStatuses = ["pending", "auto_applied_pending_review"];
  const items = inboxQuery.data ?? [];
  const visible = items.filter((item) => showResolved || openStatuses.includes(item.status));

  return <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
    <PanelTitle title="Human review inbox" description="HITL actions wait here before they change deal activity. HOOTL status suggestions may be applied first, then remain here for review and can be safely undone if the record has not changed again."
      action={<label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600"><input type="checkbox" checked={showResolved} onChange={(event) => setShowResolved(event.target.checked)} /> Show resolved</label>} />
    <div className="mt-3 rounded-md border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-900">
      <strong>Control boundary:</strong> HOOTL may only move a non-complete workstream or milestone to <em>In progress</em> or <em>Blocked</em>. Owner assignments and checklist evidence requests always require explicit human review, as do completion, deal/financial changes, and approvals.
    </div>
    {inboxQuery.isError && <div className="mt-4"><ErrorBox message={(inboxQuery.error as Error).message} /></div>}
    {decisionMutation.isError && <div className="mt-4"><ErrorBox message={(decisionMutation.error as Error).message} /></div>}
    {inboxQuery.isLoading ? <p className="mt-4 text-sm text-slate-500">Loading inbox…</p>
      : visible.length === 0 ? <p className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">No {showResolved ? "" : "open "}M&A agent actions. New recommendations will appear here after an analysis.</p>
        : <div className="mt-4 space-y-3">{visible.map((item) => {
          const pending = item.status === "pending";
          const autoApplied = item.status === "auto_applied_pending_review";
          const actionPending = decisionMutation.isPending && decisionMutation.variables?.id === item.id;
          const actionType = item.actionType || item.payload?.actionType || "";
          const isOwnerAssignment = actionType === "assign_workstream_owner";
          const isEvidenceRequest = actionType === "request_checklist_evidence";
          const requiresHumanReview = isOwnerAssignment || isEvidenceRequest;
          const evidenceIds = Array.isArray(item.payload?.evidenceIds) ? item.payload.evidenceIds : [];
          const before = item.before ?? item.beforeState ?? item.history?.before;
          const after = item.after ?? item.afterState ?? item.history?.after;
          const createdChecklistItemId = item.createdChecklistItemId ?? item.result?.createdChecklistItemId ?? after?.createdChecklistItemId;
          const sourceChecklistItemId = item.sourceChecklistItemId ?? item.result?.sourceChecklistItemId ?? before?.sourceChecklistItemId;
          const beforeOwner = before?.owner ?? before?.ownerName ?? before?.ownerId;
          const afterOwner = after?.owner ?? after?.ownerName ?? after?.ownerId;
          return <article key={item.id} className="rounded-lg border border-slate-200 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase ${pending ? "bg-amber-100 text-amber-900" : autoApplied ? "bg-blue-100 text-blue-800" : "bg-slate-100 text-slate-600"}`}>{titleCase(item.status)}</span>
              <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600">{requiresHumanReview ? "Human-in-the-loop · required" : item.executionMode === "hootl" ? "Human-on-the-loop" : "Human-in-the-loop"}</span>
              <span className="text-xs font-semibold text-slate-700">{item.dealName}</span>
              <time className="ml-auto text-[10px] text-slate-400">{new Date(item.createdAt).toLocaleString()}</time>
            </div>
            <h3 className="mt-2 text-sm font-bold text-slate-900">{item.title}</h3>
            <p className="mt-1 text-sm leading-5 text-slate-600">{item.rationale}</p>
            <RuleProvenanceNote provenance={item.ruleProvenance} dealId={item.dealId} onOpenRule={onOpenRule} />
            {item.payload?.targetId && <p className="mt-2 text-[10px] text-slate-500">Target record: {item.payload.targetId}{!isOwnerAssignment && !isEvidenceRequest && item.payload.proposedStatus ? ` · Proposed status: ${titleCase(item.payload.proposedStatus)}` : ""}</p>}
            {isOwnerAssignment && <div className="mt-3 rounded-md border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-950">
              <p><strong>Current owner:</strong> {item.payload?.expectedOwner || "Unassigned"} <span aria-hidden="true">→</span> <strong>Proposed owner: {item.payload?.proposedOwner || "Not specified"}</strong></p>
              <p className="mt-1">Target workstream record: {item.payload?.targetId || "Not specified"}</p>
            </div>}
            {isEvidenceRequest && <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-950">
              <p><strong>Evidence requested:</strong> {item.payload?.requestText || "No request text provided."}</p>
              <p className="mt-1">Target IMO checklist item: {item.payload?.targetId || "Not specified"}</p>
              {item.payload?.expectedStatus && <p>Expected status: {titleCase(item.payload.expectedStatus)}</p>}
              {item.payload?.expectedEvidenceSourceId && <p>Expected evidence source: {item.payload.expectedEvidenceSourceId}</p>}
              {item.payload?.expectedEvidenceNote && <p>Expected evidence note: {item.payload.expectedEvidenceNote}</p>}
              <p className="mt-2 font-semibold">Approving creates a new open IMO checklist task for this request. It does not certify evidence or complete the original task.</p>
            </div>}
            {evidenceIds.length > 0 && <p className="mt-2 text-[10px] text-slate-500">Supporting evidence IDs: {evidenceIds.map((entry: any) => typeof entry === "string" ? entry : entry?.id ?? entry?.recordId ?? JSON.stringify(entry)).join(", ")}</p>}
            {(createdChecklistItemId || sourceChecklistItemId || beforeOwner || afterOwner) && <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-[10px] leading-5 text-slate-600">
              <strong className="text-slate-700">Decision history</strong>
              {sourceChecklistItemId && <p>Source checklist item: {sourceChecklistItemId}</p>}
              {createdChecklistItemId && <p>Created checklist item: {createdChecklistItemId}</p>}
              {(beforeOwner || afterOwner) && <p>Assignment: {beforeOwner || "Unassigned"} <span aria-hidden="true">→</span> {afterOwner || "Unassigned"}</p>}
            </div>}
            {(pending || autoApplied) && <label className={`${labelClass} mt-3`}>Reviewer note<textarea className={fieldClass} rows={2} maxLength={4000} value={notes[item.id] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="Optional rationale for this decision" /></label>}
            {pending && <div className="mt-3 flex flex-wrap gap-2">
              <button className={buttonPrimary} disabled={actionPending} onClick={() => decisionMutation.mutate({ id: item.id, decision: "approve", note: notes[item.id] ?? "", dealId: item.dealId })}><Check className="h-4 w-4" /> Approve and apply</button>
              <button className={buttonSecondary} disabled={actionPending} onClick={() => decisionMutation.mutate({ id: item.id, decision: "reject", note: notes[item.id] ?? "", dealId: item.dealId })}>Reject</button>
            </div>}
            {autoApplied && <div className="mt-3 flex flex-wrap gap-2">
              <button className={buttonPrimary} disabled={actionPending} onClick={() => decisionMutation.mutate({ id: item.id, decision: "acknowledge", note: notes[item.id] ?? "", dealId: item.dealId })}><Check className="h-4 w-4" /> Acknowledge</button>
              <button className={buttonSecondary} disabled={actionPending} onClick={() => decisionMutation.mutate({ id: item.id, decision: "undo", note: notes[item.id] ?? "", dealId: item.dealId })}><Undo2 className="h-4 w-4" /> Undo if unchanged</button>
            </div>}
          </article>;
        })}</div>}
  </section>;
}

function RulesPanel({ tenantId, selectedRuleId }: { tenantId: string; selectedRuleId?: string | null }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    ruleKey: "",
    name: "",
    instructions: "",
    autonomyMode: "hitl",
    changeNote: "",
    activate: true,
  });
  const [formError, setFormError] = useState("");
  const rulesKey = ["/api/mna/agent/rules", tenantId];
  const rulesQuery = useQuery({ queryKey: rulesKey, queryFn: () => api<AgentRule[]>("/api/mna/agent/rules") });
  useEffect(() => {
    if (!selectedRuleId || !rulesQuery.data) return;
    document.getElementById(`mna-agent-rule-${selectedRuleId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [selectedRuleId, rulesQuery.data]);
  const saveMutation = useMutation({
    mutationFn: () => api<AgentRule>("/api/mna/agent/rules", { method: "POST", body: JSON.stringify(form) }),
    onSuccess: async () => {
      setFormError("");
      setForm({ ruleKey: "", name: "", instructions: "", autonomyMode: "hitl", changeNote: "", activate: true });
      await queryClient.invalidateQueries({ queryKey: rulesKey });
      await queryClient.invalidateQueries({ queryKey: ["/api/mna/deals"] });
    },
    onError: (error) => setFormError(error.message),
  });
  const activateMutation = useMutation({
    mutationFn: (ruleId: string) => api<AgentRule>(`/api/mna/agent/rules/${encodeURIComponent(ruleId)}/activate`, { method: "POST", body: JSON.stringify({}) }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: rulesKey });
      await queryClient.invalidateQueries({ queryKey: ["/api/mna/deals"] });
    },
  });
  const rules = rulesQuery.data ?? [];
  const grouped = [...rules].sort((a, b) => a.ruleKey.localeCompare(b.ruleKey) || b.version - a.version);

  return <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <PanelTitle title="M&A agent policy rules" description="Each save creates an immutable numbered revision. Multiple rule keys can be active together; activate an older version to roll a rule back." />
      <div className="mt-3 flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-950">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        <p>Rules guide the agent, but server-enforced controls remain in force. HOOTL auto-applies only reversible status changes to in-progress or blocked; financial and approval actions always require human review.</p>
      </div>
      {rulesQuery.isError && <div className="mt-4"><ErrorBox message={(rulesQuery.error as Error).message} /></div>}
      {activateMutation.isError && <div className="mt-4"><ErrorBox message={(activateMutation.error as Error).message} /></div>}
      {rulesQuery.isLoading ? <p className="mt-4 text-sm text-slate-500">Loading rule history…</p>
        : grouped.length === 0 ? <p className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-5 text-sm text-slate-500">No custom rules yet. The built-in evidence, tenant-isolation, and finance-approval controls are active.</p>
          : <div className="mt-4 space-y-3">{grouped.map((rule) => <article id={`mna-agent-rule-${rule.id}`} key={rule.id} className={`rounded-lg border p-4 ${selectedRuleId === rule.id ? "border-blue-400 ring-2 ring-blue-200" : "border-slate-200"}`}>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-slate-900">{rule.name}</h3>
              <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">{rule.ruleKey} · v{rule.version}</span>
              <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${rule.status === "active" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{rule.status}</span>
              <span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-800">{rule.autonomyMode.toUpperCase()}</span>
              {rule.status !== "active" && <button className="ml-auto text-xs font-semibold text-blue-700 hover:underline" disabled={activateMutation.isPending} onClick={() => activateMutation.mutate(rule.id)}>Activate this version</button>}
            </div>
            {rule.changeNote && <p className="mt-2 text-xs text-slate-500">Change note: {rule.changeNote}</p>}
            <details className="mt-2"><summary className="cursor-pointer text-xs font-semibold text-slate-600">View rule instructions</summary><p className="mt-2 whitespace-pre-wrap rounded bg-slate-50 p-3 text-xs leading-5 text-slate-700">{rule.instructions}</p></details>
            <p className="mt-2 text-[10px] text-slate-400">Created {new Date(rule.createdAt).toLocaleString()}{rule.activatedAt ? ` · activated ${new Date(rule.activatedAt).toLocaleString()}` : ""}</p>
          </article>)}</div>}
    </section>

    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-blue-700" /><h2 className="text-base font-bold text-slate-950">Create or revise a rule</h2></div>
      <p className="mt-1 text-xs leading-5 text-slate-500">Use the same rule key to create the next version. Saving does not overwrite earlier text.</p>
      <form className="mt-4 space-y-3" onSubmit={(event: FormEvent) => { event.preventDefault(); setFormError(""); saveMutation.mutate(); }}>
        <label className={labelClass}>Stable rule key<input className={fieldClass} required minLength={2} maxLength={48} pattern="[a-z][a-z0-9-]+" value={form.ruleKey} onChange={(event) => setForm({ ...form, ruleKey: event.target.value })} placeholder="regulatory-escalation" /></label>
        <label className={labelClass}>Rule name<input className={fieldClass} required minLength={2} maxLength={200} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Escalate regulatory blockers" /></label>
        <label className={labelClass}>Agent instructions<textarea className={fieldClass} required minLength={10} maxLength={5000} rows={7} value={form.instructions} onChange={(event) => setForm({ ...form, instructions: event.target.value })} placeholder="When a regulatory milestone becomes blocked, explain the impact, cite the milestone record, and recommend notifying the regulatory owner. Do not change close dates or mark approvals complete." /></label>
        <label className={labelClass}>Autonomy mode<select className={fieldClass} value={form.autonomyMode} onChange={(event) => setForm({ ...form, autonomyMode: event.target.value })}><option value="hitl">Human-in-the-loop — wait for approval</option><option value="hootl">Human-on-the-loop — bounded auto status updates + review</option></select></label>
        <label className={labelClass}>Version change note<input className={fieldClass} maxLength={500} value={form.changeNote} onChange={(event) => setForm({ ...form, changeNote: event.target.value })} placeholder="Why this revision was made" /></label>
        <label className="flex items-start gap-2 text-xs text-slate-600"><input type="checkbox" className="mt-0.5" checked={form.activate} onChange={(event) => setForm({ ...form, activate: event.target.checked })} /><span>Activate immediately. Otherwise save as a draft for review.</span></label>
        {formError && <ErrorBox message={formError} />}
        <button className={`${buttonPrimary} w-full`} disabled={saveMutation.isPending}>{saveMutation.isPending ? "Saving new version…" : "Save version"}</button>
      </form>
    </section>
  </div>;
}

function RuleProvenanceNote({ provenance, dealId, onOpenRule }: {
  provenance?: RuleProvenance;
  dealId: string;
  onOpenRule: (dealId: string, ruleId: string) => void;
}) {
  if (provenance?.status !== "available" || !provenance.source) {
    return <p className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
      Historical policy attribution unavailable. This item was not rewritten or assigned to a current rule.
    </p>;
  }
  const { source, active, activeState } = provenance;
  return <div className={`mt-3 rounded-md border px-3 py-2 text-[11px] ${activeState === "different" || activeState === "inactive" ? "border-amber-200 bg-amber-50 text-amber-950" : "border-slate-200 bg-slate-50 text-slate-700"}`}>
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span><strong>Originating policy:</strong> {source.name} · v{source.version}</span>
      <button type="button" className="font-semibold text-blue-700 underline" onClick={() => onOpenRule(dealId, source.id)}>
        View historical revision
      </button>
    </div>
    {activeState === "different" && active && <p className="mt-1">A different revision is active now: {active.name} · v{active.version}. This item remains linked to v{source.version}.</p>}
    {activeState === "inactive" && <p className="mt-1">This policy is no longer active. The item remains linked to its original revision.</p>}
  </div>;
}

function titleCase(value: string) {
  return String(value || "").replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());
}
