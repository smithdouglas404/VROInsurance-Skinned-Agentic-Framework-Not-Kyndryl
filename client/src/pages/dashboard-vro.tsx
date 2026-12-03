import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { AgentSidebar, MobileMenuButton } from "@/components/AgentSidebar";
import { CompanyLogo } from "@/components/CompanyLogo";
import { useCompanyConfig } from "@/lib/company-config-context";
import { useVroPortfolio } from "@/hooks/useVroPortfolio";
import { allianzValueProposition, displayValueProposition, displayValueStreamName, displayValueText } from "@/lib/valuePresentation";
import {
  defaultPropertySample, vroPortfolioTotals, vroRecommendations, approvedVroBaseline,
  type VroAction, type VroBenefit, type VroPolicySample,
} from "@shared/vroPortfolio";
import { ALLIANZ_VRO_CONFIG_ID, calculateVroValue, getVroArea, type VroInputs } from "@shared/vroAgent";
import { formatCompactCurrency } from "@shared/compactCurrency";
import { formatFiniteFixed } from "@/lib/formatters";
import {
  Activity, AlertCircle, ArrowDownRight, ArrowRight, BriefcaseBusiness, ChevronRight,
  Clock3, Coins, ExternalLink, FileCheck2, Landmark, ListFilter, RefreshCw, ShieldCheck, Sparkles,
} from "lucide-react";
import { PortfolioShell, Panel, Eyebrow, Field, Button, StatusPill } from "@/components/vro-portfolio/ui";
import { ActionRegister } from "@/components/vro-portfolio/ActionRegister";
import { SkillsStudio } from "@/components/vro-portfolio/SkillsStudio";
import { AskVro } from "@/components/vro-portfolio/AskVro";

type View = "Enterprise" | "Function / OE" | "Finance";
const euro = (n: number) => formatCompactCurrency(n, "EUR", "en-IE");
const dateLabel = (date: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${date.slice(0,10)}T12:00:00`));
const blankSample = { ...defaultPropertySample };
type BenefitFields = { name: string; owner: string; route: string; metric: string; baselinePeriod: string; baselineReference: string; baseline: number; target: number; current: number; phase: number };

function BenefitEditor({ benefit, inputs, onChange, saving, onSave }: {
  benefit: VroBenefit; inputs: VroInputs; onChange: (next: VroInputs) => void; saving: boolean;
  onSave: (fields: BenefitFields) => void;
}) {
  const [name, setName] = useState(benefit.name);
  const [phase, setPhase] = useState(benefit.phase);
  const [owner, setOwner] = useState(benefit.owner);
  const [route, setRoute] = useState(benefit.route);
  const [metric, setMetric] = useState(benefit.metric);
  const [baseline, setBaseline] = useState(String(benefit.baseline));
  const [target, setTarget] = useState(String(benefit.target));
  const [current, setCurrent] = useState(String(benefit.current));
  const [period, setPeriod] = useState(benefit.baselinePeriod);
  const [baselineReference, setBaselineReference] = useState(benefit.baselineReference || "");
  const value = calculateVroValue(inputs);
  const changeInput = (key: keyof VroInputs, raw: string) => {
    const maximum = key === "volume" ? 1_000_000_000 : key === "implementationCost" ? 1_000_000_000_000
      : key === "baselineCost" || key === "aiRunCost" ? 100_000
      : key === "cashConversionPct" || key === "containmentPct" || key === "ahtCutPct" || key === "afterCallReductionPct" || key === "qualityAvoidancePct" ? 100
      : 1_000_000_000;
    const numeric = Math.max(0, Math.min(maximum, Number(raw) || 0));
    onChange({ ...inputs, [key]: key === "volume" ? Math.floor(numeric) : numeric });
  };
  return <Panel className="mt-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><Eyebrow>Benefit register · version {benefit.version}</Eyebrow><h3 className="mt-1 text-lg font-semibold">{benefit.name}</h3><p className="mt-1 text-sm text-[var(--muted)]">Operating measure → released capacity → conversion route → cash</p></div>
      <StatusPill tone={benefit.adopted ? "green" : "amber"}>{benefit.adopted ? "Adopted contribution" : "Opportunity · not in totals"}</StatusPill>
    </div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2"><Field label="Benefit name" value={name} onChange={setName} /><label className="text-xs font-semibold">Value lifecycle<select aria-label="Benefit lifecycle phase" className="vro-select mt-1 block w-full" value={phase} onChange={e => setPhase(Number(e.target.value))}>{["Define", "Baseline", "Plan", "Track", "Realize and validate"].map((p, i) => <option key={p} value={i}>{p}</option>)}</select></label></div>
    <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <Field label="Accountable owner" value={owner} onChange={setOwner} />
      <Field label="Conversion route" value={route} onChange={setRoute} />
      <Field label="Operating measure" value={metric} onChange={setMetric} />
      <Field label="Baseline period" value={period} onChange={setPeriod} />
      <Field label="Baseline source reference" value={baselineReference} onChange={setBaselineReference} />
      <Field label="Baseline" type="number" value={baseline} onChange={setBaseline} />
      <Field label="Target" type="number" value={target} onChange={setTarget} />
      <Field label="Current" type="number" value={current} onChange={setCurrent} />
      <div className="rounded-lg bg-[var(--mist)] px-4 py-3"><span className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">Forecast annual cash</span><div className="mt-1 font-mono text-xl font-semibold">{euro(value.annualCashValue)}</div><span className="text-xs text-[var(--muted)]">At {inputs.cashConversionPct}% conversion</span></div>
    </div>
    <div className="mt-5 border-t border-[var(--line)] pt-4">
      <Eyebrow>Financial model inputs · EUR annual unless noted</Eyebrow>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {([
          ["volume","Annual contact volume",""],["baselineCost","Baseline cost per contact","EUR"],["containmentPct","Self-service containment","%"],
          ["ahtCutPct","Agent-assist handling reduction","%"],["afterCallReductionPct","After-call work reduction","%"],
          ["qualityAvoidancePct","Repeat demand avoided","%"],["aiRunCost","AI run cost per contact","EUR"],
          ["implementationCost","Implementation investment","EUR"],["cashConversionPct","Capacity-to-cash conversion","%"],
        ] as const).map(([key,label,suffix])=><Field key={key} label={label} type="number" value={String(inputs[key])} suffix={suffix||undefined} onChange={v=>changeInput(key,v)} />)}
      </div>
      <details className="mt-4 rounded-lg bg-[var(--wash)] p-3"><summary className="cursor-pointer text-xs font-semibold">Value bridge and calculation detail</summary><dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">{[
        ["Self-service capacity", value.selfService], ["Agent-assist capacity", value.agentAssist],
        ["After-call work capacity", value.afterCall], ["Quality / repeat-demand capacity", value.quality],
        ["AI operating cost", -value.aiRunCosts], ["Net annual capacity", value.netCapacity],
        ["Forecast annual cash", value.annualCashValue], ["Year-one net value", value.yearOneNetValue],
      ].map(([label, amount])=><div key={String(label)} className="flex justify-between gap-2"><dt>{label}</dt><dd className="font-mono">{euro(Number(amount))}</dd></div>)}</dl><p className="mt-3 text-xs text-[var(--muted)]">Cash = net capacity × {inputs.cashConversionPct}%. Each extra lever uses the remaining human cost pool, not the original total. {!Number.isFinite(value.paybackMonths) ? "Payback requires positive annual cash and an investment amount." : `Investment payback: ${formatFiniteFixed(value.paybackMonths, 1)} months.`}</p></details>
      <div className="mt-4 flex justify-end"><Button disabled={saving || !name.trim() || !owner.trim() || !route.trim() || !metric.trim() || !period.trim() || !baselineReference.trim() || ![baseline,target,current].every(v=>Number.isFinite(Number(v)))} onClick={()=>onSave({ name, phase, owner, route, metric, baselinePeriod:period, baselineReference, baseline:Number(baseline), target:Number(target), current:Number(current) })}>{saving ? "Saving…" : "Save benefit revision"}</Button></div>
    </div>
  </Panel>;
}

function ReviewDesk({ benefit, state, pending, canEdit, canReviewFinance, onReview, onGate }: {
  benefit: VroBenefit; state: NonNullable<ReturnType<typeof useVroPortfolio>["state"]>; pending: boolean;
  canEdit: boolean; canReviewFinance: boolean;
  onReview: (kind: "baseline" | "finance", decision: "approve" | "return", amount: number, notes: string) => Promise<void>;
  onGate: (decision: "invest" | "scale" | "adjust" | "stop", notes: string) => Promise<void>;
}) {
  const [notes, setNotes] = useState("");
  const [amount, setAmount] = useState(String(calculateVroValue(benefit.inputs).annualCashValue));
  const baselineApproved = !!approvedVroBaseline(state, benefit);
  const openActions = state.actions.filter(a => a.benefitId === benefit.id && a.status !== "done" && a.cadence !== "quarterly");
  const latestFinance = state.reviews.find(r => r.benefitId === benefit.id && r.benefitVersion === benefit.version && r.kind === "finance");
  const financeApproved = latestFinance?.decision === "approve" ? latestFinance : undefined;
  const financeReturned = latestFinance?.decision === "return";
  const canChangeBaseline = canEdit && !benefit.id.startsWith("business-case:");
  return <Panel>
    <div className="flex items-start justify-between gap-3"><div><Eyebrow>Decision record</Eyebrow><h3 className="mt-1 text-lg font-semibold">Baseline & Finance review</h3></div><FileCheck2 className="h-5 w-5 text-[var(--teal)]" /></div>
    <div className="mt-4 grid gap-3 sm:grid-cols-3">
      <div className="rounded-lg bg-[var(--mist)] p-3"><div className="text-xs text-[var(--muted)]">Baseline · v{benefit.version}</div><StatusPill tone={baselineApproved ? "green" : "amber"}>{baselineApproved ? "Approved" : "Needs review"}</StatusPill></div>
      <div className="rounded-lg bg-[var(--mist)] p-3"><div className="text-xs text-[var(--muted)]">Conversion work</div><strong className="mt-1 block text-sm">{openActions.length} unresolved actions</strong></div>
      <div className="rounded-lg bg-[var(--mist)] p-3"><div className="text-xs text-[var(--muted)]">Finance validation</div><strong className="mt-1 block text-sm">{financeReturned ? "Returned · revision required" : financeApproved ? euro(financeApproved.amount) : "Awaiting sign-off"}</strong></div>
    </div>
    {financeReturned && <p role="status" className="mt-3 rounded-md border border-[var(--line)] bg-[var(--wash)] px-3 py-2 text-sm text-[var(--muted)]">Finance returned this value version. Update the requested conversion evidence or revise the value record before resubmitting. The baseline approval remains valid if its measures and source stay unchanged.</p>}
    <label className="mt-4 block"><span className="mb-1 block text-xs font-semibold">Review notes (5 characters minimum)</span><textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} maxLength={3000} className="vro-input w-full resize-y" placeholder="Record the basis, evidence and reviewer context…" /></label>
    <div className="mt-3 flex flex-wrap gap-2">
      <Button tone="outline" disabled={!canChangeBaseline || pending || notes.trim().length < 5} onClick={() => void onReview("baseline","approve",0,notes.trim())}>Approve baseline</Button>
      <Button tone="outline" disabled={!canChangeBaseline || pending || notes.trim().length < 5} onClick={() => void onReview("baseline","return",0,notes.trim())}>Return baseline</Button>
    </div>
    <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
      <Field label="Finance reviewed cash amount" type="number" value={amount} onChange={setAmount} suffix="EUR" disabled={!canReviewFinance || pending || financeReturned} />
      <div className="flex items-end gap-2"><Button disabled={!canReviewFinance || pending || financeReturned || !baselineApproved || openActions.length > 0 || notes.trim().length < 5 || !Number.isFinite(Number(amount)) || Number(amount) < 0} onClick={() => void onReview("finance","approve",Number(amount),notes.trim())}>Approve cash</Button><Button tone="outline" disabled={!canReviewFinance || pending || financeReturned || notes.trim().length < 5} onClick={() => void onReview("finance","return",0,notes.trim())}>Return</Button></div>
    </div>
    <div className="mt-5 border-t border-[var(--line)] pt-4"><Eyebrow>Portfolio stage gate</Eyebrow><div className="mt-2 flex flex-wrap gap-2">{(["invest","scale","adjust","stop"] as const).map(d => <Button key={d} tone="outline" disabled={!canChangeBaseline || pending || notes.trim().length < 5} onClick={() => void onGate(d,notes.trim())}>{d[0].toUpperCase()+d.slice(1)}</Button>)}</div></div>
    <div className="mt-4 space-y-2">
      {state.reviews.filter(r => r.benefitId === benefit.id).slice(0,4).map(r => <div key={r.id} className="flex flex-wrap justify-between gap-2 border-t border-[var(--line)] pt-2 text-xs"><span className="font-semibold">{r.kind} · {r.decision}{r.kind === "finance" ? ` · ${euro(r.amount)}` : ""}</span><span className="text-[var(--muted)]">{r.actor} · {dateLabel(r.at)}</span><p className="w-full text-[var(--muted)]">{r.notes}</p></div>)}
      {state.gates.filter(g => g.benefitId === benefit.id).slice(0,2).map(g => <div key={g.id} className="text-xs text-[var(--muted)]">Gate: <b>{g.decision}</b> · {g.actor} · {g.notes}</div>)}
    </div>
  </Panel>;
}

export default function VROAgentDashboard() {
  const company = useCompanyConfig();
  const vro = useVroPortfolio();
  const [view, setView] = useState<View>("Enterprise");
  const [requestedStream] = useState(() => new URLSearchParams(window.location.search).get("stream"));
  const [streamFilter, setStreamFilter] = useState("all");
  const [grouping, setGrouping] = useState<"division" | "theme">("division");
  const [division, setDivision] = useState("all");
  const [portfolio, setPortfolio] = useState("all");
  const [theme, setTheme] = useState("all");
  const [status, setStatus] = useState("all");
  const [owner, setOwner] = useState("all");
  const [expandedStreams, setExpandedStreams] = useState<string[]>([]);
  const [selectedBenefitId, setSelectedBenefitId] = useState<string | null>(() => new URLSearchParams(window.location.search).get("benefit"));
  const [inputs, setInputs] = useState<VroInputs | null>(null);
  const [draftVersion, setDraftVersion] = useState<number | null>(null);
  const [newProject, setNewProject] = useState("");
  const [selectedProject, setSelectedProject] = useState("");
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [sample, setSample] = useState<VroPolicySample>(blankSample);

  const state = vro.state;
  useEffect(() => {
    if (requestedStream && vro.streams.some(stream => stream.id === requestedStream)) setStreamFilter(requestedStream);
    else if (requestedStream && !vro.isLoading) setStreamFilter("all");
  }, [requestedStream, vro.streams, vro.isLoading]);
  const benefits = state?.benefits ?? [];
  const benefit = benefits.find(b => b.id === selectedBenefitId) ?? benefits[0];
  const chosenInputs = vro.storageMode === "team" && (!vro.canPersist || benefit?.id.startsWith("business-case:"))
    ? benefit?.inputs : inputs ?? benefit?.inputs;
  const totals = state ? vroPortfolioTotals(state) : null;
  const recommendations = useMemo(() => state ? vroRecommendations(state, new Date().toISOString(), vro.projects) : [], [state, vro.projects]);
  const ownerOptions = useMemo(() => [...new Set(vro.projects.map(p => p.owner).filter(Boolean))].sort(), [vro.projects]);
  const filteredProjects = vro.projects.filter(p => (division === "all" || p.divisionId === division) && (portfolio === "all" || p.portfolioId === portfolio) && (theme === "all" || p.theme === theme) && (status === "all" || p.status.toLowerCase() === status) && (owner === "all" || p.owner === owner));
  const streamProjects = (streamId: string) => filteredProjects.filter(p => {
    const stream = vro.streams.find(s => s.id === streamId);
    return stream?.projects[grouping].some(x => x.id === p.id);
  });
  const saveCommand = async (command: Parameters<typeof vro.command>[0]): Promise<boolean> => {
    setBusy(true); setLocalError(null);
    try { await vro.command(command); return true; }
    catch (e) { setLocalError(e instanceof Error ? e.message : "The change could not be saved."); return false; }
    finally { setBusy(false); }
  };
  const saveBenefit = async (fields: BenefitFields) => {
    if (!benefit || !chosenInputs) return;
    if (draftVersion !== null && draftVersion !== benefit.version) { setLocalError("The benefit changed while you were editing. Reload the saved inputs before saving a new revision."); return; }
    const ok = await saveCommand({ type: "save_benefit", benefit: { id: benefit.id, name: fields.name, projectId: benefit.projectId, owner: fields.owner, route: fields.route, phase: fields.phase, baselinePeriod: fields.baselinePeriod, baselineReference: fields.baselineReference, inputs: chosenInputs, metric: fields.metric, baseline: fields.baseline, target: fields.target, current: fields.current, unit: benefit.unit } });
    if (ok) { setInputs(null); setDraftVersion(null); }
  };
  const adopt = async (benefitId: string, projectId: string) => {
    if (!projectId || busy) return;
    if (await saveCommand({ type: "adopt_benefit", benefitId, projectId })) setSelectedProject("");
  };
  const createBenefit = async () => {
    const project = vro.projects.find(p => p.id === newProject); if (!project) return;
    const id = crypto.randomUUID();
    const ok = await saveCommand({ type: "save_benefit", benefit: { id, name: `${project.name} — value case`, projectId: project.id,
      owner: project.owner, route: "Workforce and vendor conversion", phase: 0, baselinePeriod: "Annual",
      baselineReference: `${project.name} project record — initial benefit baseline`,
      inputs: { ...getVroArea("retail").defaults }, metric: "Capacity conversion", baseline: 0, target: 60, current: 0, unit: "%" } });
    if (ok) { setSelectedBenefitId(id); setInputs(null); setDraftVersion(null); setNewProject(""); }
  };
  const review = async (kind: "baseline" | "finance", decision: "approve" | "return", amount: number, notes: string) => { if (benefit) await saveCommand({ type: "review", benefitId: benefit.id, kind, decision, amount, notes }); };
  const gate = async (decision: "invest"|"scale"|"adjust"|"stop", notes: string) => { if (benefit) await saveCommand({ type: "gate", benefitId: benefit.id, decision, notes }); };
  const updateRecommendation = async (id: string, status: "accepted" | "dismissed") => saveCommand({ type: "recommendation", recommendationId: id, status });
  const createFollowup = async (recId: string, title: string, actionOwner: string, dueDate: string, benefitId: string) => {
    const action: VroAction = { id: crypto.randomUUID(), benefitId, title, owner: actionOwner, dueDate, status: "open", evidence: "", cause: `Follow-up from recommendation ${recId}`, cadence: "once" };
    return saveCommand({ type: "save_action", action });
  };
  const openBenefit = (id: string) => {
    setSelectedBenefitId(id); setInputs(null); setDraftVersion(null); setView("Function / OE");
    window.setTimeout(() => document.getElementById("vro-benefit-editor")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  };

  const selectedStream = streamFilter === "all" ? null : vro.streams.find(s => s.id === streamFilter);
  const displayStreams = useMemo(() => vro.streams.map(stream => ({
    ...stream,
    name: displayValueStreamName(stream.name),
    description: displayValueProposition(
      stream.name,
      company.id === ALLIANZ_VRO_CONFIG_ID ? allianzValueProposition(stream.name) : null,
      stream.description,
      company.id === ALLIANZ_VRO_CONFIG_ID,
    ),
  })), [company.id, vro.streams]);
  const projectHref = (id: string) => `/project/${encodeURIComponent(id)}`;

  const valueStreamsPanel = state ? (
    <section className="mb-6 grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,.8fr)]">
      <Panel className="overflow-hidden p-0">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line)] px-5 py-4 sm:px-6"><div><Eyebrow>Portfolio value map</Eyebrow><h2 className="mt-1 text-xl font-semibold">Value streams & initiatives</h2><p className="mt-1 text-xs text-[var(--muted)]">Shared dashboard groupings · select a stream to inspect its contribution</p></div><label className="flex items-center gap-2 rounded-md border border-[var(--line)] bg-[var(--panel)] px-2.5"><ListFilter className="h-3.5 w-3.5 text-[var(--muted)]" /><select aria-label="Filter value stream" value={streamFilter} onChange={e => setStreamFilter(e.target.value)} className="bg-transparent py-2 text-xs outline-none"><option value="all">All streams</option>{displayStreams.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label></header>
        <div className="flex gap-2 border-b border-[var(--line)] px-5 py-2" aria-label="Value stream project grouping">{(["division", "theme"] as const).map(g => <button key={g} type="button" aria-pressed={grouping === g} onClick={() => setGrouping(g)} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${grouping === g ? "bg-[var(--ink)] text-[var(--panel)]" : "text-[var(--muted)] hover:bg-[var(--mist)]"}`}>{g === "division" ? "By assignment" : "By theme"}</button>)}</div>
        <div className="grid gap-0 lg:grid-cols-[minmax(210px,.7fr)_minmax(0,1.3fr)]">
          <div className="border-b border-[var(--line)] bg-[var(--wash)] p-3 lg:border-b-0 lg:border-r">{displayStreams.length ? displayStreams.map((s,i) => <button key={s.id} type="button" aria-pressed={streamFilter === s.id} onClick={() => { setStreamFilter(s.id); setExpandedStreams(prev => prev.includes(s.id) ? prev.filter(x=>x!==s.id) : [...prev,s.id]); }} className={`mb-1 w-full rounded-lg p-3 text-left ${streamFilter === s.id ? "bg-[var(--panel)] shadow-sm ring-1 ring-[var(--line)]" : "hover:bg-[var(--panel)]/70"}`}><span className="flex items-center justify-between"><span className="font-mono text-[10px] text-[var(--teal)]">0{i+1}</span><ChevronRight className={`h-4 w-4 text-[var(--muted)] transition-transform ${expandedStreams.includes(s.id) ? "rotate-90" : ""}`} /></span><b className="mt-1 block text-sm">{s.name}</b><span className="mt-1 block text-[11px] text-[var(--muted)]">{s.projects[grouping].length} projects · {streamHealth(s.health).label}</span></button>) : <div className="p-5 text-sm text-[var(--muted)]">No value streams are available.</div>}</div>
          <div className="p-5 sm:p-6">
            {selectedStream ? <div><div className="flex flex-wrap items-start justify-between gap-3"><div><Eyebrow>Stream outcomes</Eyebrow><h3 className="mt-1 text-lg font-semibold">{displayValueStreamName(selectedStream.name)}</h3><p className="mt-1 max-w-2xl text-sm text-[var(--muted)]">{displayValueProposition(selectedStream.name, company.id === ALLIANZ_VRO_CONFIG_ID ? allianzValueProposition(selectedStream.name) : null, selectedStream.description, company.id === ALLIANZ_VRO_CONFIG_ID) || "Operational outcomes and linked initiatives."}</p><p className="mt-2 text-xs text-[var(--muted)]">{selectedStream.owner ? <>Accountable owner · <b className="text-[var(--ink)]">{selectedStream.owner}</b> · </> : null}{selectedStream.stats.atRiskCount} delivery risks</p></div><StatusPill tone={streamHealth(selectedStream.health).tone}>{streamHealth(selectedStream.health).label}</StatusPill></div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">{selectedStream.impactedMetrics.vro.map(m => <div key={m.id} className="rounded-lg border border-[var(--line)] p-3"><Eyebrow>Operational measure</Eyebrow><div className="mt-1 flex justify-between gap-2"><b className="text-sm">{m.name}</b><span className="font-mono text-xs">{m.value ?? "—"}{m.unit}</span></div><div className="mt-1 text-[11px] text-[var(--muted)]">Target {m.target ?? "—"}{m.unit}</div></div>)}</div>
              <div className="mt-4"><Eyebrow>Contributing projects ({streamProjects(selectedStream.id).length})</Eyebrow><ProjectRows projects={streamProjects(selectedStream.id)} /></div>
              <div className="mt-4 border-t border-[var(--line)] pt-3"><Eyebrow>Linked actions & leakage</Eyebrow><div className="mt-2 space-y-2">{state.actions.filter(a=>{const b=benefits.find(x=>x.id===a.benefitId);return b&&streamProjects(selectedStream.id).some(p=>p.id===b.projectId)}).map(a=><div key={a.id} className="flex flex-wrap justify-between gap-2 rounded-md bg-[var(--wash)] px-3 py-2 text-xs"><span><b>{a.title}</b> · {a.owner}</span><span className="text-[var(--muted)]">{a.status.replace("_"," ")} · due {a.dueDate}</span></div>)}{!state.actions.some(a=>{const b=benefits.find(x=>x.id===a.benefitId);return b&&streamProjects(selectedStream.id).some(p=>p.id===b.projectId)})&&<p className="text-xs text-[var(--muted)]">No VRO actions are linked to this stream contribution yet.</p>}</div></div>
            </div> : <><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><Eyebrow>Project inventory</Eyebrow><h3 className="mt-1 text-lg font-semibold">All current initiatives</h3></div><div className="flex flex-wrap gap-2">
              <select aria-label="Filter by division" className="vro-select" value={division} onChange={e=>setDivision(e.target.value)}><option value="all">All divisions</option>{[...new Map(vro.projects.filter(p=>p.divisionId).map(p=>[p.divisionId!,p.divisionName])).entries()].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select>
              <select aria-label="Filter by portfolio" className="vro-select" value={portfolio} onChange={e=>setPortfolio(e.target.value)}><option value="all">All portfolios</option>{[...new Map(vro.projects.filter(p=>p.portfolioId).map(p=>[p.portfolioId!,p.portfolioName || p.portfolioId!])).entries()].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select>
              <select aria-label="Filter by theme" className="vro-select" value={theme} onChange={e=>setTheme(e.target.value)}><option value="all">All themes</option>{[...new Set(vro.projects.map(p=>p.theme).filter(Boolean))].map(x=><option key={x} value={x}>{x}</option>)}</select>
              <select aria-label="Filter project status" className="vro-select" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All statuses</option>{[...new Set(vro.projects.map(p=>p.status.toLowerCase()))].map(s=><option key={s} value={s}>{s}</option>)}</select>
              <select aria-label="Filter project owner" className="vro-select" value={owner} onChange={e=>setOwner(e.target.value)}><option value="all">All owners</option>{ownerOptions.map(x=><option key={x} value={x}>{x}</option>)}</select>
            </div></div><ProjectRows projects={filteredProjects} /></>}
          </div>
        </div>
      </Panel>
      <Panel className="vro-featured">
        <Eyebrow>Featured opportunity · capability</Eyebrow><div className="mt-2 flex items-start justify-between gap-3"><div><h2 className="vro-display text-2xl">Policy Amendment Automation</h2><p className="mt-2 text-sm leading-5 text-[var(--deepMuted)]">The opportunity connects self-service containment to capacity, vendor and workforce actions.</p></div><ShieldCheck className="h-6 w-6 shrink-0 text-[#b9d6c5]" /></div>
        {benefits.filter(b=>b.id==="policy-amendment").map(b=><div key={b.id} className="mt-5 border-t border-white/15 pt-4"><div className="flex items-end justify-between gap-2"><span className="text-xs text-[var(--deepMuted)]">Calculated annual cash opportunity</span><strong className="font-mono text-2xl">{euro(calculateVroValue(b.inputs).annualCashValue)}</strong></div><div className="mt-2 text-xs text-[var(--deepMuted)]">{b.adopted ? "Included in the linked project's VRO value register." : "Adopt into an existing project to include this contribution in the register."}</div><div className="mt-4 flex flex-col gap-2 sm:flex-row"><select aria-label="Select existing project to adopt benefit" value={selectedProject} onChange={e=>setSelectedProject(e.target.value)} className="vro-select min-w-0 flex-1"><option value="">Link to existing project…</option>{vro.projects.map(p=><option key={p.id} value={p.id}>{p.name} · {p.divisionName}</option>)}</select><Button disabled={busy || vro.isPending || !selectedProject || b.adopted} onClick={()=>void adopt(b.id,selectedProject)}>{b.adopted ? "Already adopted" : "Adopt benefit"}</Button></div></div>)}
        <Link href="/dashboard/vro/policy-amendment?area=commercial&profile=property" className="mt-5 flex items-center justify-between border-t border-white/15 pt-4 text-sm font-semibold text-[#d5e6dc] hover:text-white">Open capability workbench <ArrowRight className="h-4 w-4" /></Link>
      </Panel>
    </section>
  ) : null;

  if (!vro.enabled) return <PortfolioShell header={<><MobileMenuButton /><Link href="/dashboard"><CompanyLogo size="md" /></Link></>} right={<span className="text-xs text-[var(--muted)]">Scoped workspace</span>} sidebar={<AgentSidebar activeTab="vro-agent" />}><div className="mx-auto max-w-2xl px-4 py-24"><Panel><Eyebrow>Scoped workspace</Eyebrow><h1 className="mt-2 text-3xl font-semibold">VRO Agent is unavailable here</h1><p className="mt-3 text-sm text-[var(--muted)]">This operational portfolio is scoped to Allianz Group. No Allianz workspace data is shown in this company context.</p><Link href="/dashboard" className="vro-button mt-6 inline-flex">Return to dashboard</Link></Panel></div></PortfolioShell>;

  return <PortfolioShell header={<><MobileMenuButton /><Link href="/dashboard" className="shrink-0"><CompanyLogo size="md" /></Link><div className="hidden border-l border-[var(--line)] pl-4 md:block"><div className="text-[10px] font-bold uppercase tracking-[.13em] text-[var(--muted)]">Allianz Group</div><div className="text-xs font-semibold">Value Realization Office</div></div></>} right={<><StatusPill tone={vro.storageMode === "team" ? "green" : "amber"}>{vro.storageMode === "team" ? "Team workspace" : "Saved on this device"}</StatusPill><Button tone="outline" disabled={vro.isLoading || vro.isPending} onClick={() => void vro.refresh()}><RefreshCw className={`h-3.5 w-3.5 ${vro.isLoading ? "animate-spin" : ""}`} /> Refresh</Button></>} sidebar={<AgentSidebar activeTab="vro-agent" />}>
    <main className="mx-auto max-w-[1480px] px-4 pb-16 pt-7 sm:px-6 lg:px-9">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div><div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.18em] text-[var(--teal)]"><span className="h-1.5 w-1.5 rounded-full bg-[var(--teal)]" /> Allianz Group · Value office</div><h1 className="vro-display text-[clamp(32px,4vw,52px)] leading-[.98]">VRO Agent</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">Follow each initiative from operating signal to released capacity, conversion action and Finance-reviewed cash.</p></div>
        <div className="flex flex-wrap items-center gap-2"><span className="flex items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--muted)]"><Activity className="h-4 w-4 text-[var(--teal)]" /> Ongoing value control</span><Link href="/dashboard/vro/policy-amendment?area=commercial&profile=property" className="vro-button inline-flex"><ShieldCheck className="h-4 w-4" /> Policy Amendment Automation <ArrowRight className="h-4 w-4" /></Link></div>
      </div>
      {(vro.error || localError) && <div role="alert" className="mb-5 flex items-start gap-3 rounded-lg border border-[#e8c7bd] bg-[#fcf0ec] px-4 py-3 text-sm text-[#8a463b]"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><div className="flex-1"><b>Workspace action needs attention.</b> {localError || vro.error}</div><Button tone="outline" onClick={() => { setLocalError(null); void vro.refresh(); }}>Retry</Button></div>}
      {vro.isLoading || !state ? <div className="space-y-4" aria-label="Loading VRO portfolio"><div className="h-44 animate-pulse rounded-xl bg-[var(--skeleton)]" /><div className="grid gap-4 lg:grid-cols-3"><div className="h-48 animate-pulse rounded-xl bg-[var(--skeleton)]" /><div className="h-48 animate-pulse rounded-xl bg-[var(--skeleton)]" /><div className="h-48 animate-pulse rounded-xl bg-[var(--skeleton)]" /></div></div> : <>
        <nav className="mb-5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg border border-[var(--line)] bg-[var(--panel)] p-1" aria-label="Portfolio perspective">{(["Enterprise","Function / OE","Finance"] as const).map(v => <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} className={`whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold transition ${view === v ? "bg-[var(--ink)] text-[var(--panel)]" : "text-[var(--muted)] hover:bg-[var(--mist)]"}`}>{v}</button>)}</nav>
        <section className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {[
            { label: "Adopted forecast", value: euro(totals?.forecast ?? 0), meta: `${totals?.period || "Annual"} cash model`, icon: Coins, accent: "teal" },
            { label: "Finance validated", value: euro(totals?.delivered ?? 0), meta: "Current approved versions", icon: Landmark, accent: "green" },
            { label: "Value at risk", value: euro(totals?.atRisk ?? 0), meta: "Open conversion dependencies", icon: AlertCircle, accent: "amber" },
            { label: "Adopted benefits", value: String(totals?.adoptedBenefits ?? 0), meta: "Explicitly linked to projects", icon: BriefcaseBusiness, accent: "blue" },
            { label: "Recommendations", value: String(recommendations.length), meta: `${totals?.openActions ?? 0} open actions · separate action queue`, icon: Clock3, accent: "red" },
          ].map((k, i) => <Panel key={k.label} className={`relative overflow-hidden p-4 ${i === 0 ? "xl:col-span-1" : ""}`}><div className="flex items-center justify-between"><Eyebrow>{k.label}</Eyebrow><k.icon className="h-4 w-4 text-[var(--teal)]" /></div><div className="mt-3 font-mono text-2xl font-semibold tracking-tight tabular-nums">{k.value}</div><div className="mt-1 text-[11px] text-[var(--muted)]">{k.meta}</div></Panel>)}
        </section>
         {valueStreamsPanel}
        <div className="mb-6 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3 sm:px-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><Eyebrow>One initiative · shared decision record</Eyebrow><span className="text-[10px] text-[var(--muted)]">{view==="Enterprise"?"Portfolio exposure, delivery dependencies and investment gates":view==="Function / OE"?"Operational KPIs, named owners and conversion commitments":"Baseline snapshots, costs and Finance validation"}</span></div>
          <ol className="grid gap-2 sm:grid-cols-4">{[
            ["01","Operating measure","Target gap & baseline"],["02","Capacity released","Net capacity"],["03","Cash conversion","Named, dated actions"],["04","Finance reviewed","Approved amount & snapshot"],
          ].map((step,i)=><li key={step[0]} className="flex items-center gap-3"><span className="font-mono text-[10px] text-[var(--teal)]">{step[0]}</span><div><b className="block text-xs">{step[1]}</b><span className="text-[10px] text-[var(--muted)]">{step[2]}</span></div>{i<3&&<span className="ml-auto hidden h-px w-8 bg-[var(--line)] sm:block" />}</li>)}</ol>
        </div>
        {view === "Enterprise" && <Panel className="mb-6"><div data-testid="vro-enterprise-context">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><Eyebrow>Portfolio decision context</Eyebrow><h2 className="mt-1 text-lg font-semibold">Adoption, conversion and approvals</h2>
              <p className="mt-1 text-xs text-[var(--muted)]">Portfolio totals include only adopted, project-linked benefits. Each record keeps its operating measure, conversion dependencies and latest decision evidence together.</p></div>
            <span className="rounded-md bg-[var(--mist)] px-2.5 py-1.5 text-xs font-semibold">{benefits.length} benefit records · {euro(totals?.forecast ?? 0)} forecast</span>
          </div>
          <div className="mt-4 space-y-3">
            {benefits.map(candidate => {
              const project = candidate.projectId ? vro.projects.find(item => item.id === candidate.projectId) : undefined;
              const stream = project?.valueStreamId ? vro.streams.find(item => item.id === project.valueStreamId) : undefined;
              const openDependencies = state.actions.filter(action => action.benefitId === candidate.id && action.status !== "done" && action.cadence !== "quarterly");
              const baselineReview = state.reviews.find(review => review.benefitId === candidate.id && review.benefitVersion === candidate.version && review.kind === "baseline");
              const financeReview = state.reviews.find(review => review.benefitId === candidate.id && review.benefitVersion === candidate.version && review.kind === "finance");
              const investmentGate = state.gates.find(gate => gate.benefitId === candidate.id);
              return <article key={candidate.id} data-testid={`vro-enterprise-benefit-${candidate.id}`} className="rounded-lg border border-[var(--line)] bg-[var(--wash)] p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><h3 className="text-sm font-semibold">{candidate.name}</h3><p className="mt-1 text-xs text-[var(--muted)]">{candidate.metric}: baseline {candidate.baseline}{candidate.unit} · current {candidate.current}{candidate.unit} · target {candidate.target}{candidate.unit} · {candidate.baselinePeriod}</p>
                    {candidate.baselineReference && <p className="mt-1 text-xs text-[var(--muted)]">Baseline reference: {candidate.baselineReference}</p>}
                    <p className="mt-1 text-xs text-[var(--muted)]">Project: {project?.name ?? "Not linked"} · Value Stream: {stream?.name ?? "Not assigned"} · Owner: {candidate.owner}</p></div>
                  <span className="rounded-md border border-[var(--line)] bg-[var(--panel)] px-2 py-1 text-xs font-semibold">{candidate.adopted && candidate.projectId ? "Adopted in portfolio" : "Not included in portfolio totals"}</span>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div><div className="text-xs font-semibold">Baseline review</div><p className="mt-1 text-xs text-[var(--muted)]">{baselineReview ? `${baselineReview.decision} · ${baselineReview.actor} · ${dateLabel(baselineReview.at)}` : "Awaiting review"}</p></div>
                  <div><div className="text-xs font-semibold">Finance review</div><p className="mt-1 text-xs text-[var(--muted)]">{financeReview ? `${financeReview.decision} · ${euro(financeReview.amount)} · ${financeReview.actor}` : "Awaiting validation"}</p></div>
                  <div><div className="text-xs font-semibold">Investment gate</div><p className="mt-1 text-xs text-[var(--muted)]">{investmentGate ? `${investmentGate.decision} · ${investmentGate.actor} · ${dateLabel(investmentGate.at)}` : "No gate decision recorded"}</p></div>
                </div>
                <div className="mt-3 border-t border-[var(--line)] pt-2"><div className="text-xs font-semibold">Open conversion dependencies ({openDependencies.length})</div>
                  {openDependencies.length ? <ul className="mt-1 space-y-1">{openDependencies.map(action => <li key={action.id} className="text-xs text-[var(--muted)]">{action.title} · {action.owner} · due {action.dueDate} · {action.status.replace("_", " ")}</li>)}</ul> : <p className="mt-1 text-xs text-[var(--muted)]">No open conversion dependencies.</p>}
                </div>
              </article>;
            })}
          </div>
        </div></Panel>}
        {view !== "Enterprise" && benefit && <Panel className="mb-6"><Eyebrow>{view === "Finance" ? "Finance assurance" : "Function and operating entity execution"}</Eyebrow><div className="mt-3 grid gap-4 sm:grid-cols-3">{(view === "Finance" ? [
          ["Baseline period", benefit.baselinePeriod], ["Implementation investment", euro(benefit.inputs.implementationCost)], ["Annual AI operating cost", euro(calculateVroValue(benefit.inputs).aiRunCosts)],
        ] : [
          [benefit.metric, `${benefit.current}${benefit.unit} / ${benefit.target}${benefit.unit}`], ["Annual capacity released", euro(calculateVroValue(benefit.inputs).netCapacity)], ["Conversion work remaining", String(state.actions.filter(a=>a.benefitId===benefit.id&&a.status!=="done"&&a.cadence!=="quarterly").length)],
        ]).map(([label,value])=><div key={label}><div className="text-xs text-[var(--muted)]">{label}</div><strong className="mt-1 block text-lg">{value}</strong></div>)}</div></Panel>}
        <Panel className="mb-6"><Eyebrow>Company-wide benefits register</Eyebrow><div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold">Select value case<select aria-label="Select VRO benefit" className="vro-select mt-1 block w-full" value={benefit?.id || ""} onChange={e=>{setSelectedBenefitId(e.target.value);setInputs(null);setDraftVersion(null);}}>{benefits.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          <div className="flex min-w-0 items-end gap-2"><select aria-label="Project for new benefit" className="vro-select min-w-0 flex-1" value={newProject} onChange={e=>setNewProject(e.target.value)}><option value="">Choose project for a new value case…</option>{vro.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><Button disabled={busy || vro.isPending || !newProject} onClick={()=>void createBenefit()}>Add benefit</Button></div>
        </div>{benefit && !benefit.adopted && benefit.projectId && <Button className="mt-3" disabled={busy || vro.isPending} onClick={()=>void adopt(benefit.id,benefit.projectId!)}>Adopt selected benefit</Button>}
          {draftVersion !== null && <Button tone="outline" className="mt-3" onClick={()=>{setInputs(null);setDraftVersion(null);setLocalError(null);}}>Reload saved benefit inputs</Button>}
        </Panel>
        {vro.outcomes.length > 0 && <Panel className="mb-6"><Eyebrow>Existing executive business outcomes</Eyebrow><div className="mt-3 grid gap-4 sm:grid-cols-3">{vro.outcomes.filter(c=>["business-benefits","business-return","business-goals"].includes(c.id)).map(c=><Link key={c.id} href="/dashboard" className="rounded-lg border border-[var(--line)] p-3"><h3 className="text-sm font-semibold">{c.title}</h3><strong className="mt-2 block text-xl">{c.value}</strong><span className="text-xs text-[var(--muted)]">{c.valueLabel}</span></Link>)}</div></Panel>}
        {benefit && chosenInputs && <section id="vro-benefit-editor" className="mb-6 grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(360px,.8fr)]">
          {benefit.id.startsWith("business-case:") && <Link className="text-sm font-semibold text-[var(--teal)] underline" href={`/value-operations?case=${encodeURIComponent(benefit.id.slice("business-case:".length))}`}>Open value case</Link>}
          <fieldset className="min-w-0" disabled={benefit.id.startsWith("business-case:") || (vro.storageMode === "team" && !vro.canPersist)}>
            <BenefitEditor key={`editor:${benefit.id}:${benefit.version}`} benefit={benefit} inputs={chosenInputs} onChange={next=>{setDraftVersion(v=>v??benefit.version);setInputs(next);}} saving={busy || vro.isPending} onSave={fields=>void saveBenefit(fields)} />
          </fieldset>
          <ReviewDesk key={`review:${benefit.id}:${benefit.version}`} benefit={benefit} state={state} pending={busy || vro.isPending} canEdit={vro.canPersist || vro.storageMode === "device"} canReviewFinance={vro.canReviewFinance || vro.storageMode === "device"} onReview={review} onGate={gate} />
        </section>}
        <section className="mb-6 grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,.9fr)]">
          <Panel><div className="flex flex-wrap items-start justify-between gap-3"><div><Eyebrow>Human-action inbox</Eyebrow><h2 className="mt-1 text-xl font-semibold">Value leakage & conversion work</h2><p className="mt-1 text-sm text-[var(--muted)]">Assigned commitments, due dates and evidence govern review readiness.</p></div><span className="rounded-full bg-[var(--amberWash)] px-3 py-1 text-xs font-semibold text-[var(--amberInk)]">{state.actions.filter(a=>a.status!=="done").length} open</span></div><div className="mt-4"><ActionRegister actions={state.actions} benefits={benefits} events={state.events} pending={busy||vro.isPending} onSave={action=>saveCommand({type:"save_action",action})} /></div></Panel>
          <Panel><div className="flex items-start justify-between gap-3"><div><Eyebrow>Agent insights · grounded in current records</Eyebrow><h2 className="mt-1 text-xl font-semibold">Needs a human response</h2></div><Sparkles className="h-5 w-5 text-[var(--teal)]" /></div>
             <div className="mt-4 space-y-3">{recommendations.length ? recommendations.map(r=>{
               const relatedBenefit = benefits.find(b=>b.id===r.benefitId);
               const project = r.projectId ? vro.projects.find(p=>p.id===r.projectId) : undefined;
               const stream = project?.valueStreamId ? vro.streams.find(s=>s.id===project.valueStreamId) : undefined;
               return <Recommendation key={r.id} item={r} benefitName={relatedBenefit?.name ?? "Value case"}
                 project={project ? { id: project.id, name: project.name } : undefined}
                 stream={stream ? { id: stream.id, name: displayValueStreamName(stream.name) } : undefined}
                 openBenefit={()=>openBenefit(r.benefitId)}
                 accepted={state.recommendationReviews.some(x=>x.id===r.id&&x.status==="accepted")} pending={busy||vro.isPending}
                 onAccept={()=>void updateRecommendation(r.id,"accepted")} onDismiss={()=>void updateRecommendation(r.id,"dismissed")}
                 onFollowup={(title,who,due)=>createFollowup(r.id,title,who,due,r.benefitId)} />;
             }) : <div className="rounded-lg border border-dashed border-[var(--line)] px-4 py-7 text-center text-sm text-[var(--muted)]">No unresolved recommendations. The portfolio has no current generated signals.</div>}</div>
          </Panel>
        </section>
        <section className="mb-6 grid gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(320px,.95fr)]">
          <SkillsStudio state={state} benefits={benefits} sample={sample} setSample={setSample} pending={busy||vro.isPending} runSkill={vro.runSkill} command={vro.command} onError={setLocalError} />
          <AskVro streams={displayStreams} projects={vro.projects} benefits={benefits} answer={vro.answer} pending={vro.isPending} ask={vro.ask} onError={setLocalError} />
        </section>
        <section className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><Eyebrow>Shared work history</Eyebrow><h2 className="mt-1 text-lg font-semibold">Recent portfolio activity</h2></div><span className="text-xs text-[var(--muted)]">Perspective: {view} · views do not grant authorization</span></div>
          <ol className="mt-4 grid gap-2 md:grid-cols-2">{state.events.slice(0,8).map(e=><li key={e.id} className="flex gap-3 rounded-md bg-[var(--wash)] p-3"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--teal)]" /><div><b className="text-xs capitalize">{e.summary}</b><div className="mt-1 text-[11px] text-[var(--muted)]">{e.actor} · {dateLabel(e.at)}</div></div></li>)}</ol>
        </section>
      </>}
    </main>
  </PortfolioShell>;
}

function streamHealth(health: string): { label: string; tone: "green" | "amber" | "red" } {
  return health === "red" ? { label: "Critical", tone: "red" } : health === "amber" ? { label: "At risk", tone: "amber" } : { label: "On track", tone: "green" };
}

function displayProjectDescription(description: string | null | undefined) {
  return displayValueText(description);
}

function ProjectRows({ projects }: { projects: ReturnType<typeof useVroPortfolio>["projects"] }) {
  return <div className="mt-2 max-h-[390px] divide-y divide-[var(--line)] overflow-auto">{projects.length ? projects.map(p=><div key={p.id} data-testid="vro-project-row" data-project-id={p.id} data-division-id={p.divisionId ?? ""} data-portfolio-id={p.portfolioId ?? ""} data-theme={p.theme ?? ""} data-status={p.status.toLowerCase()} data-owner={p.owner} className="flex flex-wrap items-start justify-between gap-3 py-3"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><b className="text-sm">{p.name}</b><StatusPill tone={p.status.toLowerCase().includes("risk") ? "amber" : "neutral"}>{p.status}</StatusPill></div><div className="mt-1 text-xs text-[var(--muted)]">{p.divisionName} · {p.owner}</div><p className="mt-1 line-clamp-2 text-xs leading-5 text-[var(--muted)]">{displayProjectDescription(p.description)}</p></div><div className="flex shrink-0 items-center gap-1"><Link href={`/value-operations?project=${encodeURIComponent(p.id)}`} className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-[var(--teal)] hover:bg-[var(--mist)]">Value</Link><Link href={`/project/${encodeURIComponent(p.id)}?tab=milestones`} className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-[var(--muted)] hover:bg-[var(--mist)]">Delivery</Link><Link href={`/project/${encodeURIComponent(p.id)}`} className="rounded-md p-2 text-[var(--teal)] hover:bg-[var(--mist)]" aria-label={`Open ${p.name}`}><ExternalLink className="h-4 w-4" /></Link></div></div>) : <div className="py-8 text-center text-sm text-[var(--muted)]">No projects match these filters.</div>}</div>;
}

function Recommendation({ item, benefitName, project, stream, openBenefit, accepted, pending, onAccept, onDismiss, onFollowup }: {
  item: ReturnType<typeof vroRecommendations>[number]; accepted: boolean; pending: boolean;
  benefitName: string; project?: { id: string; name: string }; stream?: { id: string; name: string }; openBenefit: () => void;
  onAccept: () => void; onDismiss: () => void; onFollowup: (title: string, owner: string, date: string) => Promise<boolean>;
}) {
  const [form, setForm] = useState(false);
  const [title, setTitle] = useState(item.action);
  const [followOwner, setFollowOwner] = useState("VRO Portfolio Lead");
  const [due, setDue] = useState(new Date(Date.now()+7*86400000).toISOString().slice(0,10));
  const [created, setCreated] = useState(false);
  return <article data-testid="vro-recommendation" className="rounded-lg border border-[var(--line)] bg-[var(--wash)] p-3.5">
    <div className="flex items-start justify-between gap-2"><div className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${item.priority==="high"?"bg-[var(--red)]":"bg-[var(--amber)]"}`} /><span className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">{item.priority} priority</span></div>{accepted && <StatusPill tone="green">Accepted</StatusPill>}</div>
    {item.stale && <p className="mt-2 rounded-md border border-[var(--amber)]/30 bg-[var(--amberWash)] px-2.5 py-2 text-xs font-semibold text-[var(--amberInk)]">Stale evidence · rerun the skill before acting{item.staleReasons?.length ? ` (${item.staleReasons.join(", ")})` : ""}.</p>}
    <h3 className="mt-2 text-sm font-semibold">{item.title}</h3><p className="mt-1 text-xs leading-5 text-[var(--muted)]">{item.reason}</p><p className="mt-2 flex gap-2 text-xs leading-5"><ArrowDownRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--teal)]" />{item.action}</p>
    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-2 text-xs">
      <span>Related value record: <b>{benefitName}</b></span>
      {project && <Link href={`/project/${encodeURIComponent(project.id)}`} className="rounded-md border border-[var(--line)] bg-[var(--panel)] px-2 py-1 font-semibold text-[var(--teal)]">Project · {project.name}</Link>}
      {stream && <Link href={`/dashboard/vro?stream=${encodeURIComponent(stream.id)}`} className="rounded-md border border-[var(--line)] bg-[var(--panel)] px-2 py-1 font-semibold text-[var(--teal)]">Value Stream · {stream.name}</Link>}
      <Button tone="ghost" className="ml-auto" onClick={openBenefit}>Open value record</Button>
    </div>
    {form && <div className="mt-3 grid gap-2 rounded-md border border-[var(--line)] bg-[var(--panel)] p-3"><Field label="Follow-up" value={title} onChange={setTitle} /><div className="grid grid-cols-2 gap-2"><Field label="Owner" value={followOwner} onChange={setFollowOwner} /><Field label="Due date" type="date" value={due} onChange={setDue} /></div><Button disabled={pending||created||!title.trim()||!followOwner.trim()||!due} onClick={()=>void onFollowup(title,followOwner,due).then(ok=>{if(ok){setCreated(true);setForm(false);}})}>Create assigned action</Button></div>}
    <div className="mt-3 flex flex-wrap gap-2"><Button tone="outline" disabled={pending||item.stale} onClick={onAccept}>{item.stale?"Revalidate first":accepted?"Accepted":"Accept"}</Button><Button tone="ghost" disabled={pending} onClick={onDismiss}>Dismiss</Button><Button tone="ghost" disabled={pending||created||item.stale} onClick={()=>setForm(v=>!v)}>{created?"Follow-up created":form?"Cancel":item.stale?"Revalidate first":"Create follow-up"}</Button></div>
  </article>;
}
