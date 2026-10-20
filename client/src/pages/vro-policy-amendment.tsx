import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import {
  AlertCircle, ArrowDownRight, ArrowRight, Check, ChevronRight, CircleHelp,
  Clock3, FileText, RefreshCw, RotateCcw, Save, ShieldAlert, Workflow, X,
} from "lucide-react";
import { AgentSidebar, MobileMenuButton } from "@/components/AgentSidebar";
import { CompanyLogo } from "@/components/CompanyLogo";
import { VroValuePanel } from "@/components/vro-agent/VroValuePanel";
import { useCompanyConfig } from "@/lib/company-config-context";
import { useVroAgent } from "@/hooks/useVroAgent";
import {
  ALLIANZ_VRO_CONFIG_ID, defaultVroRequestFields, getVroArea, vroAreas,
  type VroAreaId, type VroInputs, type VroRun, type VroProfile,
} from "@shared/vroAgent";

type Risk = "low" | "high";
type Drafts = Partial<Record<VroAreaId, VroInputs>>;
type ActionDrafts = Partial<Record<VroAreaId, boolean[]>>;
type FieldDrafts = Partial<Record<string, Partial<Record<Risk, Record<string, string>>>>>;
type RiskDrafts = Partial<Record<string, Risk>>;
type ScenarioVersions = Partial<Record<VroAreaId, number>>;
type ScenarioDirty = Partial<Record<VroAreaId, boolean>>;

const stamp = (date: string) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(date));
const runStatus: Record<VroRun["status"], { label: string; style: string }> = {
  completed: { label: "Completed", style: "bg-[#e5f2e9] text-[#32704b]" },
  awaiting_review: { label: "Human review", style: "bg-[#fbefd9] text-[#97651e]" },
  awaiting_data: { label: "Awaiting data", style: "bg-[#e7eff1] text-[#426b75]" },
  declined: { label: "Declined", style: "bg-[#f6e7e4] text-[#98574d]" },
};

function WorkflowSteps({ run }: { run: VroRun }) {
  return (
    <ol className="mt-4 space-y-2.5">
      {run.steps.map((step, index) => {
        const completed = step.status === "completed";
        const paused = step.status === "paused";
        return (
          <li key={`${run.id}-${index}`} className="flex gap-3">
            <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${completed ? "border-[#9cc7ac] bg-[#e7f2e9] text-[#387450]" : paused ? "border-[#dfb467] bg-[#fbefd9] text-[#96651c]" : step.status === "cancelled" ? "border-[#d7dedd] text-[#8a9897]" : "border-[#d7e1de] text-[#a1afab]"}`}>
              {completed ? <Check className="h-3 w-3" /> : paused ? <Clock3 className="h-3 w-3" /> : <span className="text-[9px] font-bold">{index + 1}</span>}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-x-2">
                <span className={`text-xs font-semibold ${completed ? "text-[#38524c]" : paused ? "text-[#785b2b]" : "text-[#7c8a88]"}`}>{step.label}</span>
                <span className="text-[9px] font-bold uppercase tracking-[.1em] text-[#93a09e]">{step.status}</span>
              </div>
              <p className="mt-0.5 text-[11px] leading-4 text-[#83908e]">{step.detail}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function ReviewDialog({ run, pending, error, onClose, onDecide }: {
  run: VroRun; pending: boolean; error: string | null; onClose: () => void;
  onDecide: (action: "approve" | "request_data" | "decline" | "submit_data", note: string, surcharge?: number) => Promise<void>;
}) {
  const [notes, setNotes] = useState("");
  const [surcharge, setSurcharge] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const noteRequired = run.status === "awaiting_data";
  const canSubmitData = notes.trim().length >= 10;
  const canRequest = notes.trim().length >= 5;
  const surchargeValue = Number(surcharge);
  const canApprove = surcharge.trim() !== "" && Number.isFinite(surchargeValue) && surchargeValue > 0 && surchargeValue <= 1000;

  useEffect(() => {
    dialogRef.current?.focus();
    const keyboardControls = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) onCloseRef.current();
      if (event.key !== "Tab" || !dialogRef.current) return;
      const controls = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled])'));
      if (!controls.length) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", keyboardControls);
    return () => window.removeEventListener("keydown", keyboardControls);
  }, [submitting]);

  const decide = async (action: "approve" | "request_data" | "decline" | "submit_data", pct?: number) => {
    setSubmitting(true);
    try { await onDecide(action, notes.trim(), pct); }
    finally { setSubmitting(false); }
  };
  const closed = run.status === "completed" || run.status === "declined";

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-[#11282e]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget && !submitting) onClose(); }}>
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="review-title" className="max-h-[94dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-[#dbe4df] bg-[#fbfcf8] shadow-2xl outline-none sm:rounded-xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#e5ebe7] bg-[#f2f5ef] px-5 py-5 sm:px-7">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.16em] text-[#a26e24]"><ShieldAlert className="h-4 w-4" /> Underwriter decision · {run.id.slice(0, 13)}</div>
            <h2 id="review-title" className="mt-2 font-serif text-2xl font-semibold tracking-[-.04em] text-[#19363d]">AI Underwriter Decision Memo</h2>
            <p className="mt-1 text-sm text-[#627674]">{getVroArea(run.area).shortLabel} · {run.scenario}</p>
          </div>
          <button type="button" onClick={onClose} disabled={submitting} aria-label="Close decision memo" className="rounded-md p-2 text-[#6f817d] hover:bg-white disabled:opacity-40"><X className="h-4 w-4" /></button>
        </div>
        <div className="space-y-5 px-5 py-5 sm:px-7">
          <div className="rounded-lg border border-[#ead9b8] bg-[#fcf7e9] p-4">
            <div className="text-[10px] font-bold uppercase tracking-[.13em] text-[#97703a]">Exception rationale</div>
            <p className="mt-2 text-sm leading-6 text-[#4e5143]">{run.memo}</p>
            {run.ruleVersionId && <p className="mt-2 text-xs text-[#637d75]">Enforced control version: {run.ruleVersionId}</p>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
                {getVroArea(run.area, run.profile).fields.map((field) => (
              <div key={field.key} className="rounded-md border border-[#e3e9e5] bg-white px-3 py-2">
                <div className="text-[9px] font-bold uppercase tracking-[.12em] text-[#889591]">{field.label}</div>
                <div className="mt-1 break-words text-sm font-medium text-[#344d4d]">{run.fields[field.key]}</div>
              </div>
            ))}
          </div>
          {closed ? (
            <div className="rounded-lg border border-[#dce7e1] bg-white p-4 text-sm text-[#536b66]">This request is closed. No further decision can be recorded.</div>
          ) : (
            <>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-[#425b59]">{noteRequired ? "Supporting information" : "Decision notes"} {noteRequired && <span className="font-normal text-[#82908e]">(10 characters minimum)</span>}</span>
                <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} maxLength={3000} placeholder={noteRequired ? "Describe the evidence or context supplied…" : "Record the basis for this decision…"} className="w-full resize-y rounded-md border border-[#d5dfda] bg-white px-3 py-2.5 text-sm text-[#294144] outline-none focus:border-[#147c72] focus:ring-2 focus:ring-[#147c72]/10" />
              </label>
              {run.status === "awaiting_review" && (
                <label className="block max-w-xs">
                  <span className="mb-1.5 block text-xs font-semibold text-[#425b59]">Approve surcharge <span className="font-normal text-[#82908e]">required to approve</span></span>
                  <span className="flex items-center rounded-md border border-[#d5dfda] bg-white focus-within:border-[#147c72]">
                    <input type="number" min="0.01" max="1000" step="0.1" value={surcharge} onChange={(event) => setSurcharge(event.target.value)} className="w-full bg-transparent px-3 py-2.5 text-sm outline-none" aria-label="Surcharge percentage" />
                    <span className="pr-3 text-sm text-[#78878c]">%</span>
                  </span>
                </label>
              )}
            </>
          )}
          {error && <div role="alert" className="flex items-start gap-2 rounded-md border border-[#e8c9c2] bg-[#fcf0ed] px-3 py-2.5 text-xs leading-5 text-[#9b5145]"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
        </div>
        {!closed && (
          <footer className="flex flex-col-reverse gap-2 border-t border-[#e5ebe7] bg-[#f7f9f5] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
            <button type="button" disabled={pending || submitting} onClick={() => decide("decline")} className="rounded-md px-3 py-2 text-sm font-semibold text-[#9b594e] hover:bg-[#f7eae7] disabled:opacity-40">Decline endorsement</button>
            <div className="flex flex-col gap-2 sm:flex-row">
              {run.status === "awaiting_data" ? (
                <button type="button" disabled={pending || submitting || !canSubmitData} onClick={() => decide("submit_data")} className="rounded-md border border-[#cbd9d3] bg-white px-3.5 py-2 text-sm font-semibold text-[#45645e] hover:bg-[#f1f6f2] disabled:cursor-not-allowed disabled:opacity-40">Submit supporting data</button>
              ) : (
                <>
                  <button type="button" disabled={pending || submitting || !canRequest} onClick={() => decide("request_data")} className="rounded-md border border-[#cbd9d3] bg-white px-3.5 py-2 text-sm font-semibold text-[#45645e] hover:bg-[#f1f6f2] disabled:cursor-not-allowed disabled:opacity-40">Request supporting data</button>
                  <button type="button" disabled={pending || submitting || !canApprove} onClick={() => decide("approve", surchargeValue)} className="rounded-md bg-[#176e62] px-4 py-2 text-sm font-semibold text-white hover:bg-[#105b52] disabled:cursor-not-allowed disabled:opacity-40">{pending || submitting ? "Recording…" : "Approve surcharge"}</button>
                </>
              )}
            </div>
          </footer>
        )}
      </div>
    </div>
  );
}

export default function VROAgentDashboard() {
  const company = useCompanyConfig();
  const agent = useVroAgent();
  const search = new URLSearchParams(window.location.search);
  const initialArea = vroAreas.some(item => item.id === search.get("area")) ? search.get("area") as VroAreaId : "retail";
  const initialProfile: VroProfile = initialArea === "commercial" && search.get("profile") !== "fleet" ? "property" : "fleet";
  const [area, setArea] = useState<VroAreaId>(initialArea);
  const [profile, setProfile] = useState<VroProfile>(initialProfile);
  const [scenarioDrafts, setScenarioDrafts] = useState<Drafts>({});
  const [actionDrafts, setActionDrafts] = useState<ActionDrafts>({});
  const [scenarioVersions, setScenarioVersions] = useState<ScenarioVersions>({});
  const [scenarioDirty, setScenarioDirty] = useState<ScenarioDirty>({});
  const [riskDrafts, setRiskDrafts] = useState<RiskDrafts>({});
  const [fieldDrafts, setFieldDrafts] = useState<FieldDrafts>({});
  const [filter, setFilter] = useState<"all" | "open" | "completed" | "declined">("all");
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [reviewRunId, setReviewRunId] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<"create" | "save" | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const profileKey = `${area}:${area === "commercial" ? profile : "fleet"}`;
  const areaDef = getVroArea(area, profile);
  const scenario = agent.workspace?.scenarios[area];
  const inputs = scenarioDrafts[area] ?? scenario?.inputs ?? areaDef.defaults;
  const actions = actionDrafts[area] ?? scenario?.actions ?? [false, false, false];
  const draftVersion = scenarioVersions[area] ?? scenario?.version;
  const scenarioStale = !!scenario && draftVersion !== scenario.version;
  const isScenarioDirty = !!scenarioDirty[area];
  const risk = riskDrafts[profileKey] ?? "low";
  const fields = fieldDrafts[profileKey]?.[risk] ?? defaultVroRequestFields(area, risk, profile);

  useEffect(() => {
    if (!agent.workspace) return;
    const currentWorkspace = agent.workspace;
    setScenarioDrafts((current) => {
      const next = { ...current };
      for (const def of vroAreas) if (!scenarioDirty[def.id]) next[def.id] = { ...currentWorkspace.scenarios[def.id].inputs };
      return next;
    });
    setActionDrafts((current) => {
      const next = { ...current };
      for (const def of vroAreas) if (!scenarioDirty[def.id]) next[def.id] = [...currentWorkspace.scenarios[def.id].actions];
      return next;
    });
    setScenarioVersions((current) => {
      const next = { ...current };
      for (const def of vroAreas) if (!scenarioDirty[def.id]) next[def.id] = currentWorkspace.scenarios[def.id].version;
      return next;
    });
    setFieldDrafts((current) => {
      const next = { ...current };
      for (const def of vroAreas) for (const itemProfile of (def.id === "commercial" ? ["fleet", "property"] as const : ["fleet"] as const)) {
        const key = `${def.id}:${itemProfile}`;
        if (!next[key]) next[key] = {
          low: defaultVroRequestFields(def.id, "low", itemProfile),
          high: defaultVroRequestFields(def.id, "high", itemProfile),
        };
      }
      return next;
    });
  }, [agent.workspace, scenarioDirty]);

  const areaRuns = useMemo(() => (agent.workspace?.runs ?? []).filter((run) => run.area === area), [agent.workspace?.runs, area]);
  const visibleRuns = areaRuns.filter((run) => filter === "all" || (filter === "open" ? run.status === "awaiting_review" || run.status === "awaiting_data" : filter === "completed" ? run.status === "completed" : run.status === "declined"));
  const selectedRun = areaRuns.find((run) => run.id === selectedRunId) ?? areaRuns[0] ?? null;
  const reviewRun = agent.workspace?.runs.find((run) => run.id === reviewRunId) ?? null;
  const reviewQueue = areaRuns.filter((run) => run.status === "awaiting_review" || run.status === "awaiting_data").length;

  if (company.id !== ALLIANZ_VRO_CONFIG_ID) {
    return (
      <div className="flex min-h-[100dvh] flex-col bg-[#f3f5f0]">
        <header className="flex h-16 items-center gap-4 border-b border-[#dfe6e0] bg-[#fbfcf8] px-4 md:px-7"><Link href="/dashboard"><CompanyLogo size="md" /></Link></header>
        <main className="mx-auto flex w-full max-w-3xl flex-1 items-center px-5 py-16">
          <section className="w-full rounded-xl border border-[#dce5df] bg-[#fbfcf8] p-7 shadow-sm sm:p-10">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#e9f0e9] text-[#476e62]"><CircleHelp className="h-5 w-5" /></div>
            <p className="mt-6 text-[10px] font-bold uppercase tracking-[.18em] text-[#638078]">Scoped workspace</p>
            <h1 className="mt-2 font-serif text-3xl font-semibold tracking-[-.04em] text-[#19363d]">VRO Agent is unavailable here</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#667977]">This operational workspace is scoped to Allianz Group. Switch to the Allianz workspace to manage policy amendments, underwriting decisions, and value assumptions.</p>
            <Link href="/dashboard" className="mt-6 inline-flex items-center gap-2 rounded-md bg-[#173a40] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#214e53]">Return to dashboard <ArrowRight className="h-4 w-4" /></Link>
          </section>
        </main>
      </div>
    );
  }

  const setInput = (key: keyof VroInputs, value: number) => {
    setScenarioDrafts((draft) => ({ ...draft, [area]: { ...inputs, [key]: value } }));
    setScenarioDirty((draft) => ({ ...draft, [area]: true }));
    setSaveMessage(null);
  };
  const resetPreset = () => {
    setScenarioDrafts((draft) => ({ ...draft, [area]: { ...areaDef.defaults } }));
    setActionDrafts((draft) => ({ ...draft, [area]: [false, false, false] }));
    if (scenario) setScenarioVersions((draft) => ({ ...draft, [area]: scenario.version }));
    setScenarioDirty((draft) => ({ ...draft, [area]: true }));
    setSaveMessage(null);
  };
  const reloadSaved = () => {
    if (!scenario) return;
    setScenarioDrafts((draft) => ({ ...draft, [area]: { ...scenario.inputs } }));
    setActionDrafts((draft) => ({ ...draft, [area]: [...scenario.actions] }));
    setScenarioVersions((draft) => ({ ...draft, [area]: scenario.version }));
    setScenarioDirty((draft) => ({ ...draft, [area]: false }));
    setSaveMessage("Saved assumptions reloaded.");
  };
  const saveScenario = async () => {
    if (!scenario || draftVersion === undefined || scenarioStale) return;
    setBusy("save");
    setSaveMessage(null);
    try {
      const updated = await agent.saveScenario(area, inputs, actions, draftVersion);
      setScenarioVersions((draft) => ({ ...draft, [area]: updated.scenarios[area].version }));
      setScenarioDrafts((draft) => ({ ...draft, [area]: { ...updated.scenarios[area].inputs } }));
      setActionDrafts((draft) => ({ ...draft, [area]: [...updated.scenarios[area].actions] }));
      setScenarioDirty((draft) => ({ ...draft, [area]: false }));
      setSaveMessage("Assumptions saved to this workspace.");
    } catch { /* Hook error is surfaced below without local fallback. */ }
    finally { setBusy(null); }
  };
  const createRun = async () => {
    setBusy("create");
    setCreateError(null);
    try {
      const run = await agent.createRun(area, risk, fields, area === "commercial" ? profile : undefined);
      setSelectedRunId(run.id);
      if (run.status === "awaiting_review") { setReviewRunId(run.id); setReviewError(null); }
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : "Could not start this workflow.");
    } finally { setBusy(null); }
  };
  const decide = async (action: "approve" | "request_data" | "decline" | "submit_data", notes: string, surchargePct?: number) => {
    if (!reviewRun) return;
    setReviewError(null);
    try {
      await agent.decideRun(reviewRun, action, notes, surchargePct);
      setReviewRunId(null);
      setSelectedRunId(reviewRun.id);
    } catch (error) {
      setReviewError(error instanceof Error ? error.message : "Could not record this decision.");
      return;
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#f1f4ef] text-[#183239]">
      <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-[#dfe6e0] bg-[#fbfcf8]/95 px-4 backdrop-blur-md md:px-7">
        <div className="flex min-w-0 items-center gap-4 md:gap-7"><MobileMenuButton /><Link href="/dashboard"><CompanyLogo size="md" /></Link><div className="hidden h-7 border-l border-[#dce4df] md:block" /><div className="hidden min-w-0 md:block"><div className="truncate text-[10px] font-bold uppercase tracking-[.12em] text-[#71817c]">Kyndryl Consult | Allianz Group</div><div className="text-xs font-semibold text-[#294448]">Value Realization Office (VRO)</div></div></div>
        <div className="flex items-center gap-2.5">
          <Link href="/dashboard/vro" className="inline-flex items-center gap-1.5 rounded-md px-2 py-2 text-[10px] font-semibold text-[#526865] hover:bg-[#eef3ed] sm:text-xs"><ArrowDownRight className="h-3.5 w-3.5 rotate-45" /> VRO Agent</Link>
          <span className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold sm:inline-flex ${agent.storageMode === "team" ? "bg-[#e4f0e9] text-[#3d7257]" : "bg-[#eef1e8] text-[#69744e]"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${agent.storageMode === "team" ? "bg-[#4c9870]" : "bg-[#87975d]"}`} />
            {!agent.workspace ? agent.error ? "Workspace unavailable" : "Workspace loading" : agent.storageMode === "team" ? "Team workspace" : "Saved on this device"}
          </span>
          <button type="button" onClick={() => void agent.refresh()} disabled={agent.isLoading || agent.isPending} className="flex items-center gap-2 rounded-md border border-[#d8e1dc] bg-white px-3 py-2 text-xs font-semibold text-[#526865] hover:border-[#9db7ad] disabled:opacity-50" aria-label="Refresh VRO workspace">
            <RefreshCw className={`h-3.5 w-3.5 ${agent.isLoading ? "animate-spin" : ""}`} /><span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </header>

      <div className="flex min-h-[calc(100dvh-4rem)]">
        <AgentSidebar activeTab="vro-agent" />
        <main className="min-w-0 flex-1 px-4 pb-12 pt-6 sm:px-6 lg:px-9 lg:pt-8">
          <div className="mx-auto max-w-[1500px]">
            <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.17em] text-[#71847d]"><span className="h-1.5 w-1.5 rounded-full bg-[#4a8c77]" /> Allianz Group · Operations</div>
                <h1 className="font-serif text-[clamp(30px,4vw,44px)] font-semibold leading-[1.05] tracking-[-.05em] text-[#18343b]">Policy Amendment Automation</h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6b7d79]">Run amendments, resolve underwriting exceptions, and see how operating assumptions translate into annual cash.</p>
              </div>
              <div className="flex items-center gap-2 rounded-md border border-[#d9e3dc] bg-[#fbfcf8] px-3 py-2 text-xs text-[#687b76]"><Workflow className="h-4 w-4 text-[#668c7b]" /> In-app workflow simulation</div>
            </div>

            {agent.error && <div role="alert" className="mb-5 flex items-start gap-2 rounded-lg border border-[#e6c8c1] bg-[#fcf0ed] px-4 py-3 text-sm text-[#994f43]"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><div className="min-w-0 flex-1"><span className="font-semibold">Workspace action could not be completed.</span> {agent.error}</div><button type="button" onClick={() => void agent.refresh()} className="shrink-0 text-xs font-semibold underline underline-offset-2">Retry</button></div>}

            <div className="mb-6 overflow-hidden rounded-xl border border-[#dce5df] bg-[#fbfcf8] shadow-[0_10px_26px_rgba(26,54,52,.04)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e4ebe6] px-5 py-4 sm:px-7">
                <div><div className="text-[10px] font-bold uppercase tracking-[.15em] text-[#73837d]">Business area</div><div className="mt-1 text-xs text-[#8a9792]">Assumptions and workflow scenarios are independent by line</div></div>
                <span className="rounded bg-[#eff3ee] px-2 py-1 font-mono text-[10px] text-[#71817a]">{vroAreas.findIndex((item) => item.id === area) + 1} / 4</span>
              </div>
              <div role="tablist" aria-label="Business area" className="grid grid-cols-2 sm:grid-cols-4">
                {vroAreas.map((item, index) => (
                  <button key={item.id} role="tab" aria-selected={area === item.id} onClick={() => { setArea(item.id); setProfile(item.id === "commercial" ? "property" : "fleet"); setSaveMessage(null); setCreateError(null); }} className={`relative flex min-h-[70px] items-center gap-3 px-4 py-3 text-left transition-colors sm:px-5 ${area === item.id ? "bg-[#edf4ee] text-[#20574e]" : "text-[#697b77] hover:bg-[#f5f7f2]"}`}>
                    <span className={`font-mono text-[10px] ${area === item.id ? "text-[#518b72]" : "text-[#a0aaa4]"}`}>0{index + 1}</span><span className="text-xs font-semibold leading-4 sm:text-sm">{item.shortLabel}</span>
                    {area === item.id && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#347e6c]" />}
                  </button>
                ))}
              </div>
            </div>

            {agent.error && !agent.workspace ? (
              <div className="rounded-xl border border-[#e6c8c1] bg-[#fbfcf8] px-6 py-10 text-center">
                <AlertCircle className="mx-auto h-7 w-7 text-[#a75a4c]" />
                <h2 className="mt-3 font-serif text-xl font-semibold text-[#294448]">Workspace could not be opened</h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-5 text-[#71817c]">{agent.error}</p>
                <button type="button" onClick={() => void agent.refresh()} className="mt-5 inline-flex items-center gap-2 rounded-md bg-[#173a40] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#214e53]"><RefreshCw className="h-4 w-4" />Retry workspace</button>
              </div>
            ) : agent.isLoading || !agent.workspace ? (
              <div className="space-y-5" aria-label="Loading VRO workspace">
                <div className="h-56 animate-pulse rounded-xl border border-[#dce5df] bg-[#e7ece6]" />
                <div className="grid gap-5 lg:grid-cols-2"><div className="h-96 animate-pulse rounded-xl bg-[#e7ece6]" /><div className="h-96 animate-pulse rounded-xl bg-[#e7ece6]" /></div>
              </div>
            ) : (
              <>
                <section className="mb-6 overflow-hidden rounded-xl border border-[#dce5df] bg-[#fbfcf8] shadow-[0_10px_26px_rgba(26,54,52,.04)]" aria-labelledby="workflow-title">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e4ebe6] px-5 py-5 sm:px-7">
                    <div>
                      <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.15em] text-[#71847d]"><Workflow className="h-3.5 w-3.5" /> Amendment workbench</div>
                      <h2 id="workflow-title" className="font-serif text-[22px] font-semibold tracking-[-.035em]">{areaDef.label}</h2>
                      <p className="mt-1 text-sm text-[#74837f]">Choose a request profile, review the supplied fields, then run the in-app workflow.</p>
                    </div>
                    <div className="flex items-center gap-2 rounded-md border border-[#e8d9b8] bg-[#fcf7e9] px-3 py-2 text-xs font-medium text-[#8d6b33]"><ShieldAlert className="h-3.5 w-3.5" /> {reviewQueue} in review queue</div>
                  </div>
                  <div className="grid lg:grid-cols-[minmax(0,.95fr)_minmax(360px,1.05fr)]">
                    <div className="border-b border-[#e4ebe6] px-5 py-5 sm:px-7 lg:border-b-0 lg:border-r">
                      <div className="text-[10px] font-bold uppercase tracking-[.14em] text-[#788983]">Request profile</div>
                      {area === "commercial" && <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Commercial request profile">
                        {(["property","fleet"] as const).map(item => <button key={item} type="button" aria-pressed={profile === item} onClick={() => { setProfile(item); setCreateError(null); }} className={`rounded-md border px-3 py-2 text-xs font-semibold ${profile===item?"border-[#8db79d] bg-[#edf5ee] text-[#20574e]":"border-[#e1e8e3] bg-white text-[#697b77] hover:border-[#bdcec5]"}`}>{item==="property"?"Commercial property endorsement":"Fleet endorsement"}</button>)}
                      </div>}
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {(["low", "high"] as const).map((item) => (
                          <button key={item} type="button" onClick={() => setRiskDrafts((draft) => ({ ...draft, [profileKey]: item }))} aria-pressed={risk === item} className={`rounded-lg border p-3.5 text-left transition-colors ${risk === item ? item === "low" ? "border-[#8db79d] bg-[#edf5ee]" : "border-[#d9b874] bg-[#fcf5e5]" : "border-[#e1e8e3] bg-white hover:border-[#bdcec5]"}`}>
                            <span className="flex items-center justify-between gap-2"><span className="text-xs font-bold text-[#3c5552]">{item === "low" ? "Low risk · STP" : "High risk · HITL"}</span><span className={`h-2 w-2 rounded-full ${item === "low" ? "bg-[#62a078]" : "bg-[#d4a347]"}`} /></span>
                            <span className="mt-1.5 block text-sm font-semibold leading-5 text-[#294145]">{areaDef.scenarios[item]}</span>
                          </button>
                        ))}
                      </div>
                      <div className="mt-5 grid gap-x-4 gap-y-3 sm:grid-cols-2">
                        {areaDef.fields.map((field) => (
                          <label key={field.key} className="block min-w-0">
                            <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[.1em] text-[#7a8a85]">{field.label}</span>
                            <input value={fields[field.key] ?? ""} maxLength={300} onChange={(event) => setFieldDrafts((draft) => ({ ...draft, [profileKey]: { ...draft[profileKey], [risk]: { ...fields, [field.key]: event.target.value } } }))} className="w-full rounded-md border border-[#d8e2dc] bg-white px-3 py-2.5 text-sm text-[#324b4c] outline-none transition focus:border-[#398274] focus:ring-2 focus:ring-[#398274]/10" />
                          </label>
                        ))}
                      </div>
                      {createError && <div role="alert" className="mt-4 flex gap-2 rounded-md border border-[#e6c8c1] bg-[#fcf0ed] p-3 text-xs leading-5 text-[#994f43]"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{createError}</div>}
                      <div className="mt-5 flex flex-wrap items-center gap-3">
                        <button type="button" onClick={() => void createRun()} disabled={busy !== null || agent.isPending || areaDef.fields.some((field) => !fields[field.key]?.trim())} className="inline-flex items-center gap-2 rounded-md bg-[#176e62] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#105b52] disabled:cursor-not-allowed disabled:opacity-45">{busy === "create" ? "Starting…" : risk === "high" ? "Run & open review memo" : "Run amendment"}<ArrowRight className="h-4 w-4" /></button>
                        <span className="text-[10px] leading-4 text-[#8a9792]">Workflow steps are an in-app simulation; no external policy checks are connected.</span>
                      </div>
                    </div>

                    <div className="px-5 py-5 sm:px-7">
                      <div className="flex items-center justify-between gap-3">
                        <div><div className="text-[10px] font-bold uppercase tracking-[.14em] text-[#788983]">In-app workflow</div><p className="mt-1 text-sm text-[#607571]">{areaDef.steps.length} domain-specific stages</p></div>
                        <span className="rounded-full bg-[#edf2ed] px-2.5 py-1 text-[10px] font-semibold text-[#647b72]">Simulation</span>
                      </div>
                      {selectedRun ? (
                        <div className="mt-4 rounded-lg border border-[#e1e8e3] bg-white p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div><div className="font-mono text-[10px] text-[#84928e]">{selectedRun.id}</div><div className="mt-1 text-sm font-semibold text-[#344d4d]">{selectedRun.scenario}</div></div>
                            <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${runStatus[selectedRun.status].style}`}>{runStatus[selectedRun.status].label}</span>
                          </div>
                          <WorkflowSteps run={selectedRun} />
                        </div>
                      ) : (
                        <div className="mt-4 rounded-lg border border-dashed border-[#d8e2dc] bg-[#f7f9f5] px-4 py-8 text-center"><Workflow className="mx-auto h-6 w-6 text-[#91a39b]" /><p className="mt-2 text-sm font-semibold text-[#526a66]">Select or run a request</p><p className="mt-1 text-xs text-[#87938f]">The workflow trace will appear here.</p></div>
                      )}
                    </div>
                  </div>
                </section>

                <VroValuePanel
                  inputs={inputs} onChange={(next) => {
                    setScenarioDrafts((draft) => ({ ...draft, [area]: next }));
                    setScenarioDirty((draft) => ({ ...draft, [area]: true }));
                    setSaveMessage(null);
                  }}
                  actions={actions} onActionChange={(index, checked) => {
                    const next = [...actions]; next[index] = checked;
                    setActionDrafts((draft) => ({ ...draft, [area]: next }));
                    setScenarioDirty((draft) => ({ ...draft, [area]: true }));
                    setSaveMessage(null);
                  }}
                />

                <section className="mt-6 overflow-hidden rounded-xl border border-[#dce5df] bg-[#fbfcf8] shadow-[0_10px_26px_rgba(26,54,52,.04)]" aria-labelledby="history-title">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e4ebe6] px-5 py-5 sm:px-7">
                    <div><div className="mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.15em] text-[#71847d]"><FileText className="h-3.5 w-3.5" /> Operational record</div><h2 id="history-title" className="font-serif text-xl font-semibold tracking-[-.03em]">Run history & decisions</h2></div>
                    <div className="flex items-center gap-2">
                      <label htmlFor="run-filter" className="sr-only">Filter runs</label>
                      <select id="run-filter" value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)} className="rounded-md border border-[#d8e2dc] bg-white px-3 py-2 text-xs font-semibold text-[#536a65] outline-none focus:border-[#398274]">
                        <option value="all">All runs</option><option value="open">Open queue</option><option value="completed">Completed</option><option value="declined">Declined</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid lg:grid-cols-[minmax(250px,.72fr)_minmax(0,1.28fr)]">
                    <div className="max-h-[430px] overflow-y-auto border-b border-[#e4ebe6] lg:border-b-0 lg:border-r">
                      {visibleRuns.length ? visibleRuns.map((run) => (
                        <button key={run.id} type="button" onClick={() => setSelectedRunId(run.id)} className={`w-full border-b border-[#edf0ec] px-5 py-4 text-left transition-colors hover:bg-[#f4f7f2] ${selectedRun?.id === run.id ? "bg-[#edf4ee]" : "bg-transparent"}`}>
                           <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-semibold text-[#324b4b]">{run.scenario}</span><ChevronRight className="h-4 w-4 shrink-0 text-[#9aaa9f]" /></span>
                           {run.area === "commercial" && <span className="mt-1 block text-[9px] font-semibold uppercase tracking-wider text-[#638078]">{run.profile === "property" ? "Commercial property" : "Commercial fleet"}</span>}
                          <span className="mt-1.5 flex items-center justify-between gap-2"><span className="font-mono text-[9px] text-[#889692]">{run.id.slice(0, 22)}</span><span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${runStatus[run.status].style}`}>{runStatus[run.status].label}</span></span>
                          <span className="mt-1 block text-[10px] text-[#9aa5a0]">{stamp(run.updatedAt)}</span>
                        </button>
                      )) : (
                        <div className="px-5 py-10 text-center"><Workflow className="mx-auto h-6 w-6 text-[#9aaba2]" /><p className="mt-2 text-sm font-semibold text-[#566d67]">No runs in this view</p><p className="mt-1 text-xs text-[#899691]">Change the filter or start a new amendment.</p></div>
                      )}
                    </div>
                    {selectedRun ? (
                      <div className="px-5 py-5 sm:px-7">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div><div className="font-mono text-[10px] text-[#899691]">{selectedRun.id}</div><h3 className="mt-1 text-base font-semibold text-[#2b4548]">{selectedRun.scenario}</h3><div className="mt-1 text-xs text-[#84918e]">Created {stamp(selectedRun.createdAt)} · Updated {stamp(selectedRun.updatedAt)}</div></div>
                          <div className="flex items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${runStatus[selectedRun.status].style}`}>{runStatus[selectedRun.status].label}</span>{selectedRun.status === "awaiting_review" || selectedRun.status === "awaiting_data" ? <button type="button" onClick={() => { setReviewRunId(selectedRun.id); setReviewError(null); }} className="rounded-md bg-[#173a40] px-3 py-2 text-xs font-semibold text-white hover:bg-[#214e53]">Review</button> : null}</div>
                        </div>
                           <div className="mt-5 grid gap-4 md:grid-cols-2">
                           <div><div className="text-[10px] font-bold uppercase tracking-[.13em] text-[#7e8d88]">Request fields</div><dl className="mt-2 space-y-2">{getVroArea(selectedRun.area, selectedRun.profile).fields.map((field) => <div key={field.key} className="flex justify-between gap-3 border-b border-[#edf0ec] pb-1.5 text-xs"><dt className="text-[#85928e]">{field.label}</dt><dd className="max-w-[60%] text-right font-medium text-[#425b59]">{selectedRun.fields[field.key]}</dd></div>)}</dl></div>
                          <div><div className="text-[10px] font-bold uppercase tracking-[.13em] text-[#7e8d88]">Decision & activity</div><p className="mt-2 rounded-md bg-[#f2f5f0] p-3 text-xs leading-5 text-[#657773]">{selectedRun.memo}</p><ol className="mt-3 space-y-2">{selectedRun.events.slice().reverse().map((event) => <li key={event.id} className="flex gap-2.5"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#79a18c]" /><div className="min-w-0"><div className="text-xs font-semibold text-[#4b635e]">{event.action.replaceAll("_", " ")}{event.surchargePct ? ` · ${event.surchargePct}% surcharge` : ""}</div><p className="mt-0.5 text-[10px] leading-4 text-[#8a9692]">{event.actor} · {stamp(event.at)}{event.notes ? ` · ${event.notes}` : ""}</p></div></li>)}</ol></div>
                        </div>
                        {(selectedRun.status === "awaiting_review" || selectedRun.status === "awaiting_data") && <div className="mt-4 flex items-start gap-2 rounded-md border border-[#ead9b8] bg-[#fcf7e9] px-3 py-2.5 text-xs leading-5 text-[#896b36]"><ArrowDownRight className="mt-0.5 h-4 w-4 shrink-0" />This request is waiting for a human underwriting decision. Open the memo to approve, request information, submit evidence, or decline.</div>}
                      </div>
                    ) : <div className="p-8 text-sm text-[#82908b]">Choose a run to inspect its timeline.</div>}
                  </div>
                </section>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#dfe7e1] bg-[#f9fbf7] px-4 py-3">
                  <div className="flex items-start gap-2 text-xs leading-5 text-[#71817c]"><CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-[#7b9b8a]" /><span>{scenarioStale ? "Saved assumptions changed since this draft began. Reload saved values or reset to preset before saving." : isScenarioDirty ? "Unsaved assumption changes. Save them to the selected workspace when ready." : "Scenario assumptions are up to date. Workflow events and decisions are recorded in the selected workspace."}</span></div>
                  <div className="flex max-w-full flex-wrap items-center gap-2">
                    {saveMessage && <span role="status" className="text-xs font-medium text-[#4d8265]">{saveMessage}</span>}
                    <button type="button" onClick={reloadSaved} disabled={busy !== null || !scenario} className="inline-flex items-center gap-1.5 rounded-md border border-[#d7e1db] bg-white px-3 py-2 text-xs font-semibold text-[#61746f] hover:bg-[#f1f5f0] disabled:opacity-50"><RefreshCw className="h-3.5 w-3.5" />Reload saved</button>
                    <button type="button" onClick={resetPreset} disabled={busy !== null} className="inline-flex items-center gap-1.5 rounded-md border border-[#d7e1db] bg-white px-3 py-2 text-xs font-semibold text-[#61746f] hover:bg-[#f1f5f0] disabled:opacity-50"><RotateCcw className="h-3.5 w-3.5" />Reset to preset</button>
                    <button type="button" onClick={() => void saveScenario()} disabled={busy !== null || agent.isPending || !scenario || scenarioStale} className="inline-flex items-center gap-1.5 rounded-md bg-[#173a40] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#214e53] disabled:opacity-50">{busy === "save" ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}Save assumptions</button>
                  </div>
                </div>
                <div className="mt-6 text-center text-[10px] font-semibold uppercase tracking-[.16em] text-[#9aa59f]">Kyndryl Consult | Allianz Group - Value Realization Office (VRO)</div>
              </>
            )}
          </div>
        </main>
      </div>
      {reviewRun && <ReviewDialog run={reviewRun} pending={agent.isPending} error={reviewError} onClose={() => setReviewRunId(null)} onDecide={decide} />}
    </div>
  );
}
