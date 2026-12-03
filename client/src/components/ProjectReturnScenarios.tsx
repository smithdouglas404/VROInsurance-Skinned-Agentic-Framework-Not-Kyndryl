import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, BookmarkPlus, RotateCcw, SlidersHorizontal } from "lucide-react";
import { calculatePacificReturnScenario, getPacificReturnAssumptions, PACIFIC_RETURN_ASSUMPTION_CONSTRAINTS, validatePacificReturnAssumptions, type PacificReturnAssumptions } from "@shared/pacificLifeReturnScenarios";
import type { PacificLifeReturnModel } from "@shared/pacificLifeProjectReturns";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { tenantFetch } from "@/lib/queryClient";
import { useCompanyConfig } from "@/lib/company-config-context";
import { useCapabilities } from "@/hooks/use-capabilities";
import { formatCompactCurrency } from "@shared/compactCurrency";
import { formatFiniteFixed, formatFiniteNumber } from "@/lib/formatters";

type ScenarioRow = { id: string; name: string; version: number; createdAt: string; assumptions: PacificReturnAssumptions; baselineAssumptions: PacificReturnAssumptions; model: PacificLifeReturnModel; baselineModel: PacificLifeReturnModel };
type ScenarioResponse = { canSave: boolean; scenarios: ScenarioRow[] };
type Props = { project: { id: string; budgetTotal?: unknown }; baselineModel: PacificLifeReturnModel };
const money = (n: number) => formatCompactCurrency(n * 1_000_000, "USD");
const percent = (n: number | null) => n == null || !Number.isFinite(n) ? "—" : `${formatFiniteFixed(n, 1)}%`;

function Metrics({ label, model }: { label: string; model: PacificLifeReturnModel }) {
  return <div className="min-w-[180px] rounded-md border border-slate-200 bg-white p-3">
    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
    <div className="mt-2 grid grid-cols-2 gap-y-2 text-sm"><span>ROI</span><b>{percent(model.roiPercent)}</b><span>IRR</span><b>{percent(model.irrPercent)}</b><span>NPV</span><b>{money(model.npvMillions)}</b><span>Payback</span><b>{model.paybackMonths == null ? "Beyond horizon" : `${formatFiniteFixed(model.paybackMonths, 1)} mo`}</b></div>
  </div>;
}

export function ProjectReturnScenarios({ project, baselineModel }: Props) {
  const config = useCompanyConfig();
  const capabilities = useCapabilities();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<PacificReturnAssumptions | null>(null);
  const [name, setName] = useState("");
  const [selectedId, setSelectedId] = useState("draft");
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [referenceAssumptions, setReferenceAssumptions] = useState<PacificReturnAssumptions | null>(null);
  const initializedKey = useRef<string | null>(null);
  const key = ["/api/projects", config.id, project.id, "return-scenarios"] as const;
  const scenariosQuery = useQuery<ScenarioResponse>({
    queryKey: key, enabled: open,
    queryFn: async ({ signal }) => {
      const r = await tenantFetch(`/api/projects/${project.id}/return-scenarios`, { signal, headers: { "x-config-id": config.id } });
      if (!r.ok) throw new Error("Saved return scenarios could not be loaded.");
      return r.json();
    },
  });
  const baseline = useMemo(() => getPacificReturnAssumptions(project), [project.id, project.budgetTotal]);
  useEffect(() => {
    const nextKey = `${config.id}:${project.id}:${String(project.budgetTotal)}`;
    if (initializedKey.current === nextKey) return;
    initializedKey.current = nextKey;
    setDraft(baseline); setReferenceAssumptions(baseline); setSelectedId("draft"); setError(null); setSavedNotice(null);
  }, [project.id, project.budgetTotal, config.id, baseline]);
  const validation = useMemo(() => {
    if (!draft) return { model: null, message: "Baseline assumptions are unavailable for this project." };
    try { return { model: calculatePacificReturnScenario(project, validatePacificReturnAssumptions(project, draft)), message: null }; }
    catch (e) { return { model: null, message: e instanceof Error ? e.message : "Complete the highlighted assumptions." }; }
  }, [draft, project]);
  const dirty = !!draft && !!referenceAssumptions && JSON.stringify(draft) !== JSON.stringify(referenceAssumptions);
  const selected = scenariosQuery.data?.scenarios.find(s => s.id === selectedId);
  const comparison = selected && !dirty ? selected.model : validation.model;
  const save = useMutation<ScenarioRow, Error, { assumptions: PacificReturnAssumptions; name: string; tenantId: string; projectId: string }>({
    mutationFn: async ({ assumptions, name: snapshotName, tenantId, projectId }) => {
      const parsed = validatePacificReturnAssumptions(project, assumptions);
      const r = await tenantFetch(`/api/projects/${projectId}/return-scenarios`, { method: "POST", headers: { "Content-Type": "application/json", "x-config-id": tenantId }, body: JSON.stringify({ name: snapshotName, assumptions: parsed }) });
      if (!r.ok) throw new Error((await r.text()) || "Scenario could not be saved.");
      return r.json() as Promise<ScenarioRow>;
    },
    onSuccess: (row) => {
      queryClient.setQueryData<ScenarioResponse>(key, old => ({ canSave: old?.canSave ?? true, scenarios: [...(old?.scenarios ?? []), row] }));
      setName(""); setSelectedId(row.id); setDraft(row.assumptions); setReferenceAssumptions(row.assumptions); setSavedNotice(`Saved ${row.name} as immutable version ${row.version}.`);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Scenario could not be saved."),
  });
  const update = (path: "investment" | "operating" | "ramp" | "volume" | "value", index: number, raw: string) => {
    if (!draft) return;
    const value = raw === "" ? Number.NaN : Number(raw);
    const next = structuredClone(draft);
    if (path === "investment") next.initialInvestmentMillions = value;
    else if (path === "operating") next.annualOperatingCostMillions = value;
    else if (path === "ramp") next.ramp[index] = value / 100;
    else if (path === "volume") next.benefitDrivers[index].volume = value;
    else next.benefitDrivers[index].unitValueDollars = value;
    setDraft(next); setSavedNotice(null);
  };
  const inputValue = (value: number | undefined, multiplier = 1) => value == null || !Number.isFinite(value) ? "" : value * multiplier;
   const reset = () => { if (!dirty || window.confirm("Discard unsaved edits and reset to the baseline?")) { setDraft(baseline); setReferenceAssumptions(baseline); setSelectedId("draft"); setError(null); setSavedNotice(null); } };
  if (!baseline) return null;
  const baselineForView = selected?.baselineAssumptions || baseline;
  const baselineModelForView = selected?.baselineModel || baselineModel;
  const comparisonLabel = selected ? (dirty ? `Draft edit of ${selected.name}` : `Saved: ${selected.name}`) : "Current draft";
  return <Card className="border-indigo-200" data-testid="project-return-scenarios">
    <CardHeader className="border-b border-indigo-100 bg-indigo-50/60">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2 text-indigo-950"><SlidersHorizontal className="h-5 w-5 text-indigo-700" /> Return scenarios</CardTitle><p className="mt-1 text-xs text-slate-600">Compare assumptions against the baseline and saved versions.</p></div>
      <Button variant={open ? "secondary" : "outline"} size="sm" onClick={() => setOpen(!open)}>{open ? "Close editor" : "Explore assumptions"}</Button></div>
    </CardHeader>
    <CardContent className="space-y-4 pt-5">
      {!open ? <p className="text-sm text-slate-600">Open the scenario editor to test benefit volumes, unit economics, ramp, and costs without changing the project financials.</p> : <>
        <div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${dirty ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>{dirty ? (selected ? `Unsaved edit of ${selected.name}` : "Unsaved local draft") : selected ? `Saved: ${selected.name}` : "Draft matches baseline"}</span>
          <select aria-label="Scenario comparison version" disabled={save.isPending} className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm" value={selectedId} onChange={e => { if (dirty && !window.confirm("Load another version and discard local edits?")) return; setSelectedId(e.target.value); const row = scenariosQuery.data?.scenarios.find(s => s.id === e.target.value); if (row) { setDraft(row.assumptions); setReferenceAssumptions(row.assumptions); } else { setDraft(baseline); setReferenceAssumptions(baseline); } }}>
            <option value="draft">Local draft</option>{scenariosQuery.data?.scenarios.map(s => <option key={s.id} value={s.id}>{s.name} · v{s.version} · {new Date(s.createdAt).toLocaleDateString()}</option>)}
           </select><Button variant="ghost" size="sm" disabled={save.isPending} onClick={reset}><RotateCcw className="mr-1 h-4 w-4" />Reset to baseline</Button></div>
        {scenariosQuery.isLoading && <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-500">Loading saved versions…</p>}
        {scenariosQuery.isError && <div className="flex items-center gap-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">Saved scenarios unavailable. You can still explore locally.<Button variant="outline" size="sm" onClick={() => scenariosQuery.refetch()}>Retry</Button></div>}
         <div className="grid gap-3 lg:grid-cols-2"><Metrics label="Immutable baseline" model={baselineModelForView} />{comparison ? <Metrics label={comparisonLabel} model={comparison} /> : <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Draft results unavailable pending correction of the invalid assumptions.</div>}</div>
         <div className="overflow-x-auto rounded-md border border-slate-200"><table className="w-full min-w-[560px] text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="p-2 text-left">Annual net cash flow</th>{baselineModelForView.annualCashFlowsMillions.map((_, i) => <th className="p-2 text-right" key={i}>Year {i + 1}</th>)}</tr></thead><tbody><tr className="border-t"><td className="p-2 font-medium">Baseline</td>{baselineModelForView.annualCashFlowsMillions.map((v, i) => <td className="p-2 text-right" key={i}>{money(v)}</td>)}</tr>{comparison && <tr className="border-t bg-indigo-50/30"><td className="p-2 font-medium">{comparisonLabel}</td>{comparison.annualCashFlowsMillions.map((v, i) => <td className="p-2 text-right font-semibold" key={i}>{money(v)}</td>)}</tr>}</tbody></table></div>
        <div className="overflow-x-auto rounded-md border border-slate-200"><table className="w-full min-w-[700px] text-sm"><thead className="bg-slate-50 text-left text-xs text-slate-500"><tr><th className="p-3">Assumption</th><th className="p-3">Baseline</th><th className="p-3">Current draft</th></tr></thead><tbody>
          <tr className="border-t"><td className="p-3">Initial investment (USD m)</td><td className="p-3">{formatFiniteNumber(baselineForView.initialInvestmentMillions)}</td><td className="p-2"><Input aria-label="Initial investment (USD m)" disabled={save.isPending} className="h-8" type="number" min={PACIFIC_RETURN_ASSUMPTION_CONSTRAINTS.initialInvestmentMillions.minExclusive} max={PACIFIC_RETURN_ASSUMPTION_CONSTRAINTS.initialInvestmentMillions.max} value={inputValue(draft?.initialInvestmentMillions)} onChange={e => update("investment", 0, e.target.value)} /></td></tr>
          <tr className="border-t"><td className="p-3">Annual operating cost (USD m)</td><td className="p-3">{formatFiniteNumber(baselineForView.annualOperatingCostMillions)}</td><td className="p-2"><Input aria-label="Annual operating cost (USD m)" disabled={save.isPending} className="h-8" type="number" min={PACIFIC_RETURN_ASSUMPTION_CONSTRAINTS.annualOperatingCostMillions.min} max={PACIFIC_RETURN_ASSUMPTION_CONSTRAINTS.annualOperatingCostMillions.max} value={inputValue(draft?.annualOperatingCostMillions)} onChange={e => update("operating", 0, e.target.value)} /></td></tr>
          {baselineForView.benefitDrivers.map((driver: PacificReturnAssumptions["benefitDrivers"][number], i: number) => { const details = baselineModelForView.benefitDrivers[i] as PacificLifeReturnModel["benefitDrivers"][number] & { volumeUnit?: string; unitValueLabel?: string }; return <tr className="border-t" key={`benefit-${i}`}><td className="p-3">{details?.label || `Benefit driver ${i + 1}`}<p className="mt-1 text-xs text-slate-500">Volume ({details?.volumeUnit || "annual units"}) · USD/unit ({details?.unitValueLabel || "per unit"})</p></td><td className="p-3">{formatFiniteNumber(driver.volume)} × {formatCompactCurrency(driver.unitValueDollars, "USD", "en-US", { maximumFractionDigits: 2 })}</td><td className="flex gap-2 p-2"><Input aria-label={`Volume ${i + 1}`} disabled={save.isPending} className="h-8" type="number" min={PACIFIC_RETURN_ASSUMPTION_CONSTRAINTS.volume.min} max={PACIFIC_RETURN_ASSUMPTION_CONSTRAINTS.volume.max} value={inputValue(draft?.benefitDrivers[i]?.volume)} onChange={e => update("volume", i, e.target.value)} /><Input aria-label={`Unit value ${i + 1}`} disabled={save.isPending} className="h-8" type="number" min={PACIFIC_RETURN_ASSUMPTION_CONSTRAINTS.unitValueDollars.min} max={PACIFIC_RETURN_ASSUMPTION_CONSTRAINTS.unitValueDollars.max} value={inputValue(draft?.benefitDrivers[i]?.unitValueDollars)} onChange={e => update("value", i, e.target.value)} /></td></tr>})}
          {baselineForView.ramp.map((r: number, i: number) => <tr className="border-t" key={`ramp-${i}`}><td className="p-3">Year {i + 1} benefit ramp</td><td className="p-3">{Number.isFinite(r) ? `${formatFiniteFixed(r * 100, 0)}%` : "—"}</td><td className="p-2"><Input aria-label={`Year ${i + 1} ramp`} disabled={save.isPending} className="h-8" type="number" min="0" max="100" value={inputValue(draft?.ramp[i], 100)} onChange={e => update("ramp", i, e.target.value)} /></td></tr>)}
        </tbody></table></div>
        <p className="text-xs text-slate-500">Ramp is a fixed five-year percentage and must be nondecreasing from 0% to 100%. NPV is shown at a fixed 10% discount rate. Empty or invalid values remain visible and cannot be saved.</p>
        {validation.message && <p className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"><AlertCircle className="h-4 w-4 shrink-0" />{validation.message}</p>}
        {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <div className="flex flex-wrap items-center gap-2 border-t pt-4"><Input aria-label="Scenario name" disabled={save.isPending} maxLength={80} placeholder="Name this version" className="max-w-sm" value={name} onChange={e => setName(e.target.value)} />
          <Button disabled={!capabilities.canEdit || !scenariosQuery.data?.canSave || !name.trim() || !!validation.message || save.isPending} onClick={() => draft && capabilities.canEdit && save.mutate({ assumptions: structuredClone(draft), name: name.trim(), tenantId: config.id, projectId: project.id })}><BookmarkPlus className="mr-1 h-4 w-4" />{save.isPending ? "Saving…" : "Save immutable version"}</Button>
          {(!capabilities.canEdit || (scenariosQuery.data && !scenariosQuery.data.canSave)) && <span className="text-xs text-slate-500">Saving is unavailable in this public demo. Local exploration remains available.</span>}
          {savedNotice && <span className="text-xs font-medium text-emerald-700">{savedNotice}</span>}
        </div>
      </>}
    </CardContent>
  </Card>;
}