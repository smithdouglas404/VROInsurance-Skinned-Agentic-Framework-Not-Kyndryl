import { useEffect, useMemo, useState } from "react";
import { Check, Code2, FlaskConical, ShieldAlert, Sparkles } from "lucide-react";
import type { VroBenefit, VroPolicySample, VroPortfolioState, VroSkillId } from "@shared/vroPortfolio";
import type { VroPortfolioCommand } from "@shared/vroPortfolio";
import { OPPORTUNITY_GATEKEEPER_SKILL_ID } from "@shared/opportunityGatekeeper";
import { BUSINESS_CASE_EVALUATOR_SKILL_ID } from "@shared/businessCaseEvaluator";
import { Button, Eyebrow, Field, Panel, StatusPill } from "./ui";
import { tenantFetch } from "@/lib/queryClient";

export function SkillsStudio({ state, benefits, sample, setSample, pending, runSkill, command, onError }: {
  state: VroPortfolioState; benefits: VroBenefit[]; sample: VroPolicySample; setSample: (s: VroPolicySample) => void; pending: boolean;
  runSkill: (versionId: string, benefitId: string, mode: "validate" | "claude", sample?: VroPolicySample) => Promise<VroPortfolioState>;
  command: (c: VroPortfolioCommand) => Promise<VroPortfolioState>; onError: (e: string | null) => void;
}) {
  // The gatekeeper (opportunity) and the Business Case evaluator (case) are not
  // benefit skills. They stay authorable in the studio below and available to
  // their own flows, but must not appear in this benefit-oriented run picker
  // (where users expect benefit skills).
  const nonBenefitSkillIds: string[] = [OPPORTUNITY_GATEKEEPER_SKILL_ID, BUSINESS_CASE_EVALUATOR_SKILL_ID];
  const benefitSkillVersions = state.skills.filter(s => !nonBenefitSkillIds.includes(s.skill));
  const [selected, setSelected] = useState(benefitSkillVersions[0]?.id ?? "");
  const [benefitId, setBenefitId] = useState(benefits[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [nativeRuntimeAvailable, setNativeRuntimeAvailable] = useState<boolean | null>(null);
  const [draftOpen, setDraftOpen] = useState(false);
  const [draftSkill, setDraftSkill] = useState<VroSkillId>("policy-review");
  const [instructions, setInstructions] = useState("");
  const [requirement, setRequirement] = useState("");
  const [controlId, setControlId] = useState("");
  const [threshold, setThreshold] = useState("0");
  const version = benefitSkillVersions.find(s => s.id === selected) ?? benefitSkillVersions[0];
  const runs = useMemo(() => state.skillRuns.filter(r => r.skillVersionId === version?.id).slice(0,8), [state.skillRuns, version?.id]);
  const staleRunReasons = [...new Set(runs.flatMap(run => run.freshness?.status === "stale" ? run.freshness.reasons : []))];
  const priorVersions = version ? state.skills.filter(s=>s.skill===version.skill).sort((a,b)=>a.version-b.version) : [];
  const newestRun = runs[0];
  const businessSnapshot = (input: Record<string, unknown>) => JSON.stringify({ benefit: input.benefit, sample: input.sample, actions: input.actions, reviews: input.reviews });
  const sameInput = newestRun ? state.skillRuns.filter(r=>priorVersions.some(v=>v.id===r.skillVersionId)&&businessSnapshot(r.input)===businessSnapshot(newestRun.input)).sort((a,b)=>a.at.localeCompare(b.at)) : [];
  useEffect(() => {
    let active = true;
    void tenantFetch("/api/vro-portfolio/skills/runtime", { headers: { "x-config-id": state.configId } })
      .then(async response => {
        if (!response.ok) throw new Error("Runtime check failed");
        return response.json() as Promise<{ available?: boolean }>;
      })
      .then(result => { if (active) setNativeRuntimeAvailable(result.available === true); })
      .catch(() => { if (active) setNativeRuntimeAvailable(false); });
    return () => { active = false; };
  }, [state.configId]);
  const run = async (runMode: "validate" | "claude") => {
    if (!version || !benefitId || pending || busy) return;
    setBusy(true); onError(null);
    try {
      const updated = await runSkill(version.id, benefitId, runMode, sample);
      const lastRun = updated.skillRuns.filter(r=>r.skillVersionId===version.id&&r.benefitId===benefitId).sort((a,b)=>b.at.localeCompare(a.at))[0];
      if(lastRun?.status==="failed") onError(lastRun.error || `${runMode==="claude"?"Native Claude Skill":"Validation"} run failed. See the recorded trace below.`);
    }
    catch(e) { onError(e instanceof Error ? e.message : `${runMode === "claude" ? "Native Claude Skill" : "Validation"} run failed.`); }
    finally { setBusy(false); }
  };
  const createDraft = async () => {
    if (pending || busy || instructions.trim().length < 20 || !requirement.trim() || !controlId.trim()) return;
    setBusy(true); onError(null);
    try { const next = await command({ type:"draft_skill", skill:draftSkill, instructions:instructions.trim(), requirement:requirement.trim(), controlId:controlId.trim(), threshold:Number(threshold) }); const created=next.skills.find(s=>s.skill===draftSkill&&!state.skills.some(old=>old.id===s.id)); if(created&&!nonBenefitSkillIds.includes(created.skill))setSelected(created.id); setDraftOpen(false); }
    catch(e) { onError(e instanceof Error?e.message:"Skill draft could not be saved."); }
    finally { setBusy(false); }
  };
  const activate = async () => {
    if (!version || pending || busy || !state.skillRuns.some(r=>r.skillVersionId===version.id&&r.status==="completed")) return;
    setBusy(true); onError(null);
    try { await command({ type:"activate_skill", versionId:version.id }); }
    catch(e) { onError(e instanceof Error?e.message:"Skill could not be activated."); }
    finally { setBusy(false); }
  };
  const updateSample = (key: keyof VroPolicySample, value: string) => setSample({ ...sample, [key]: key.includes("SumInsured") ? Number(value) : value } as VroPolicySample);
  return <Panel>
    <div className="flex flex-wrap items-start justify-between gap-3"><div><Eyebrow>Skills & controls · capability detail</Eyebrow><h2 className="mt-1 text-xl font-semibold">Versioned domain skills</h2><p className="mt-1 max-w-xl text-sm text-[var(--muted)]">The skill guides analysis; deterministic controls and accountable reviewers enforce decisions.</p></div><Code2 className="h-5 w-5 text-[var(--teal)]" /></div>
    <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
      <label><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">Skill version</span><select className="vro-select w-full" value={selected} onChange={e=>setSelected(e.target.value)}>{benefitSkillVersions.map(s=><option key={s.id} value={s.id}>{s.skill==="policy-review"?"Policy Amendment Review":"VRO Benefit Assurance"} · v{s.version}{s.active?" · active":""}</option>)}</select></label>
      <label><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">Benefit under test</span><select className="vro-select w-full" value={benefitId} onChange={e=>setBenefitId(e.target.value)}>{benefits.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
    </div>
    {version && <div className="mt-4 rounded-lg bg-[var(--wash)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-semibold">{version.skill==="policy-review"?"Policy Amendment Review":"VRO Benefit Assurance"} <span className="font-mono text-[var(--muted)]">v{version.version}</span></h3><p className="mt-1 text-xs text-[var(--muted)]">Scope: {version.skill==="policy-review"?"Insurance contract endorsement · commercial property":"VRO benefit baseline, capacity bridge and cash conversion"}</p></div><StatusPill tone={version.active?"green":"amber"}>{version.active?"Active version":"Draft version"}</StatusPill></div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2"><div><Eyebrow>Business requirement</Eyebrow><p className="mt-1 text-xs leading-5">{version.requirement}</p><p className="mt-1 text-[10px] text-[var(--muted)]">Control {version.controlId} · approved rule threshold {version.threshold}</p></div><div><Eyebrow>Instructions</Eyebrow><p className="mt-1 line-clamp-4 text-xs leading-5 text-[var(--muted)]">{version.instructions}</p></div></div>
    </div>}
    {version?.skill==="policy-review" && <div className="mt-4 rounded-lg border border-[var(--line)] p-3">
      <div className="mb-3 flex items-center justify-between gap-2"><div><Eyebrow>Commercial property example · editable request</Eyebrow><p className="mt-1 text-xs text-[var(--muted)]">Replay one saved request across versioned control rules.</p></div><ShieldAlert className="h-4 w-4 text-[var(--amber)]" /></div>
      <div className="grid gap-3 sm:grid-cols-2"><Field label="Policy" value={sample.policy} onChange={v=>updateSample("policy",v)} /><Field label="Insured location" value={sample.location} onChange={v=>updateSample("location",v)} /><Field label="Requested cover" value={sample.requestedCover} onChange={v=>updateSample("requestedCover",v)} /><Field label="Effective date" type="date" value={sample.effectiveDate} onChange={v=>updateSample("effectiveDate",v)} /><Field label="Current sum insured" type="number" value={String(sample.currentSumInsured)} onChange={v=>updateSample("currentSumInsured",v)} suffix="EUR" /><Field label="Requested sum insured" type="number" value={String(sample.requestedSumInsured)} onChange={v=>updateSample("requestedSumInsured",v)} suffix="EUR" /><div className="sm:col-span-2"><Field label="Business reason / supporting context" value={sample.reason} onChange={v=>updateSample("reason",v)} /></div></div>
    </div>}
    {version?.skill==="benefit-assurance" && <div className="mt-4 rounded-md border border-[var(--line)] bg-[var(--wash)] p-3 text-xs leading-5 text-[var(--muted)]">Run uses the selected benefit's current saved financial inputs, review snapshot, named owner, route and linked action evidence.</div>}
    {staleRunReasons.length > 0 && <div className="mt-3 rounded-md border border-[var(--amber)]/30 bg-[var(--amberWash)] p-3 text-xs leading-5 text-[var(--amberInk)]" role="status"><b>Saved results need revalidation.</b> Source evidence changed ({staleRunReasons.join(", ")}). Rerun the skill before acting on old findings.</div>}
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <Button disabled={pending||busy||!version||!benefitId} onClick={()=>void run("validate")}><FlaskConical className="h-3.5 w-3.5" /> Run deterministic validation</Button>
      <Button tone="outline" disabled={pending||busy||!version||!benefitId||nativeRuntimeAvailable!==true} onClick={()=>void run("claude")}><Sparkles className="h-3.5 w-3.5" /> {nativeRuntimeAvailable === true ? "Run native Claude Skill" : nativeRuntimeAvailable === null ? "Checking native Skills…" : "Native Skills unavailable"}</Button>
      <Button tone="outline" disabled={pending||busy||!version||version.active||!state.skillRuns.some(r=>r.skillVersionId===version.id&&r.status==="completed")} onClick={()=>void activate()}><Check className="h-3.5 w-3.5" /> Activate tested version</Button>
      <Button tone="ghost" disabled={pending||busy} onClick={()=>{if(!draftOpen&&version){setDraftSkill(version.skill);setInstructions(version.instructions);setRequirement(version.requirement);setControlId(version.controlId);setThreshold(String(version.threshold));}setDraftOpen(o=>!o);}}>{draftOpen?"Close draft":"Draft a revision"}</Button>
    </div>
    {nativeRuntimeAvailable === false && <p className="mt-2 text-xs text-[var(--muted)]" role="status">The configured provider does not support native Skills execution here. Deterministic validation remains available; use the app-managed assessment flow for AI-supported reviews.</p>}
    {draftOpen && <div className="mt-4 rounded-lg border border-[var(--teal)]/30 bg-[var(--wash)] p-4"><Eyebrow>New immutable revision</Eyebrow><div className="mt-3 grid gap-3 sm:grid-cols-2">
      <label><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">Skill package</span><select className="vro-select w-full" value={draftSkill} onChange={e=>setDraftSkill(e.target.value as typeof draftSkill)}><option value="policy-review">Policy Amendment Review</option><option value="benefit-assurance">VRO Benefit Assurance</option><option value="opportunity-gatekeeper">Opportunity Gatekeeper (advisory-only)</option><option value="business-case-evaluator">Business Case Evaluator (advisory-only)</option></select></label>
      <Field label="Control threshold" type="number" value={threshold} onChange={setThreshold} />
      <Field label="Requirement / BRD reference" value={requirement} onChange={setRequirement} />
      <Field label="Control ID" value={controlId} onChange={setControlId} />
      <div className="sm:col-span-2"><Field label="Editable skill instructions" type="textarea" value={instructions} onChange={setInstructions} /></div>
    </div><div className="mt-2 text-[10px] text-[var(--muted)]">Revision is saved inactive. Test the exact version with a saved example before activation.</div><div className="mt-3 flex justify-end"><Button disabled={pending||busy||instructions.trim().length<20||!requirement.trim()||!controlId.trim()||!Number.isFinite(Number(threshold))} onClick={()=>void createDraft()}>Save draft version</Button></div></div>}
    {sameInput.length>1 && <div className="mt-4 overflow-x-auto rounded-lg border border-[var(--line)]"><div className="border-b border-[var(--line)] px-3 py-2"><Eyebrow>Explicit version comparison · same saved request snapshot</Eyebrow></div><table className="w-full min-w-[450px] text-left text-xs"><thead className="text-[var(--muted)]"><tr><th className="px-3 py-2">Version</th><th className="px-3 py-2">Run time</th><th className="px-3 py-2">Result</th><th className="px-3 py-2">Finding summary</th></tr></thead><tbody>{sameInput.map(r=><tr key={r.id} className="border-t border-[var(--line)]"><td className="px-3 py-2 font-mono">{state.skills.find(s=>s.id===r.skillVersionId)?.version ?? "—"}</td><td className="px-3 py-2">{new Date(r.at).toLocaleString()}</td><td className="px-3 py-2">{r.status}</td><td className="px-3 py-2">{r.findings.map(f=>`${f.controlId}: ${f.passed?"pass":"review"}`).join(" · ")}</td></tr>)}</tbody></table></div>}
    <div className="mt-4"><Eyebrow>Execution trace · actual recorded runs</Eyebrow><div className="mt-2 space-y-2">{runs.length ? runs.map(r=><details key={r.id} className="rounded-lg border border-[var(--line)] bg-[var(--panel)]"><summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-3 py-2.5"><span className="font-mono text-[10px]">{r.id.slice(0,16)} · {new Date(r.at).toLocaleString()}</span><span className="flex items-center gap-2"><StatusPill tone={r.status==="completed"?"green":"red"}>{r.status}</StatusPill><span className="text-[10px] text-[var(--muted)]">{r.runtime}</span></span></summary><div className="border-t border-[var(--line)] p-3 text-xs"><p><b>Runtime:</b> {r.runtime}{r.providerSkillId?` · ${r.providerSkillId}`:""}{r.providerVersionId?` · ${r.providerVersionId}`:""}</p><p className="mt-1"><b>Input snapshot:</b> <code className="break-all text-[10px]">{JSON.stringify(r.input)}</code></p>{r.error&&<p className="mt-2 rounded bg-[#fbefec] p-2 text-[var(--red)]"><b>Error:</b> {r.error}</p>}<div className="mt-2 space-y-2">{r.findings.map((f,i)=><div key={`${f.controlId}-${i}`} className="rounded bg-[var(--wash)] p-2"><div className="flex items-center gap-2 font-semibold"><span className={f.passed?"text-[var(--teal)]":"text-[var(--amberInk)]"}>{f.passed?"PASS":"REVIEW"}</span>{f.controlId}</div><div className="mt-1 text-[var(--muted)]">{f.requirement}</div><div className="mt-1">{f.message}</div></div>)}</div><p className="mt-2 border-t border-[var(--line)] pt-2 leading-5 text-[var(--muted)]"><b>Output:</b> {r.output}</p></div></details>) : <div className="rounded-lg border border-dashed border-[var(--line)] px-4 py-5 text-xs text-[var(--muted)]">No execution for this version yet. Validate first; activating an untested draft is blocked.</div>}</div></div>
  </Panel>;
}
