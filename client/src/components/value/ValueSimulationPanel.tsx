import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { tenantFetch } from "@/lib/queryClient";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { applyScenarioCommand, createValueSimulation, replayValueSimulation, scenarioMetrics, scenarioTotals, type ScenarioCommand, type ScenarioProject, type ValueSimulation } from "@shared/valueSimulation";
import { Bell, Pause, Play, RotateCcw, Sparkles } from "lucide-react";

interface Props { configId: string; projects: ScenarioProject[]; onClose?: () => void }
export default function ValueSimulationPanel({ configId, projects }: Props) {
  const [run, setRun] = useState<ValueSimulation | null>(null);
  const [running, setRunning] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [answer, setAnswer] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [replayed, setReplayed] = useState(false);
  const [tab, setTab] = useState("changes");
  const scope = useRef(configId);
  const analysisGeneration = useRef(0);
  scope.current = configId;
  const key = `value-simulation:v1:${configId}`;
  useEffect(() => {
    analysisGeneration.current++;
    setRunning(false); setRun(null); setError(""); setAnswer(""); setReplayed(false); setAnalyzing(false); setReason("");
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const saved = JSON.parse(raw) as ValueSimulation;
        if (saved.configId !== configId || saved.schemaVersion !== 1 || !Array.isArray(saved.commands) || saved.commands.length > 500 ||
          saved.projects.some(p => !projects.some(known => known.id === p.id))) throw new Error("The saved scenario does not match these projects. Reset to start again.");
        setRun(replayValueSimulation(saved));
      }
    } catch (e) { setError(e instanceof Error ? e.message : "The saved run could not be loaded. Reset to start again."); }
  }, [key]); // A source refresh must not silently replace an active sandbox.
  const commit = (command: ScenarioCommand) => {
    analysisGeneration.current++;
    setError(""); setAnswer(""); setReplayed(false);
    setRun(current => {
      if (!current || current.configId !== configId) return current;
      try {
        const next = applyScenarioCommand(current, command);
        localStorage.setItem(key, JSON.stringify(next));
        return next;
      } catch (e) { setRunning(false); setError(e instanceof Error ? e.message : "The scenario change could not be saved."); return current; }
    });
  };
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => commit({ type: "step" }), 4000);
    return () => clearInterval(timer);
  }, [running, configId]);
  const start = () => {
    analysisGeneration.current++;
    try {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      const next = createValueSimulation(configId, projects, seed);
      localStorage.setItem(key, JSON.stringify(next));
      setRun(next); setError(""); setAnswer(""); setReplayed(false);
    } catch (e) { setError(e instanceof Error ? e.message : "The run could not be created."); }
  };
  const reset = () => {
    analysisGeneration.current++;
    setRunning(false);
    try { localStorage.removeItem(key); setRun(null); setError(""); setAnswer(""); setReplayed(false); }
    catch { setError("The saved run could not be removed."); }
  };
  const safeRun = run?.configId === configId ? run : null;
  const totals = safeRun ? scenarioTotals(safeRun) : null;
  const latestMaterial = safeRun?.events.filter(e => e.material).at(-1);
  const analyze = async () => {
    if (!safeRun || !latestMaterial || configId !== ALLIANZ_VRO_CONFIG_ID) return;
    setAnalyzing(true); setError(""); setAnswer("");
    const requestScope = configId;
    const generation = ++analysisGeneration.current;
    try {
      const response = await tenantFetch("/api/vro-portfolio/ask", {
        method: "POST", headers: { "Content-Type": "application/json", "x-config-id": configId },
        body: JSON.stringify({
          question: "Explain the latest isolated scenario change, its value implication, and the next human decision. Do not describe this scenario as company actuals or claim that approval happened unless the decision says so.",
          projectIds: [latestMaterial.projectId],
          simulation: {
            seed: safeRun.seed, eventId: latestMaterial.id, projectId: latestMaterial.projectId,
            metric: scenarioMetrics[latestMaterial.metric].label, unit: scenarioMetrics[latestMaterial.metric].unit,
            before: latestMaterial.before, after: latestMaterial.after,
            current: safeRun.current[latestMaterial.projectId][latestMaterial.metric],
            decision: safeRun.reviews.find(r => r.eventId === (latestMaterial.causeId || latestMaterial.id))?.status || "no-review-required",
          },
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "The analysis could not be generated.");
      if (scope.current === requestScope && analysisGeneration.current === generation) setAnswer(body.answer);
    } catch (e) { if (scope.current === requestScope && analysisGeneration.current === generation) setError(e instanceof Error ? e.message : "The analysis failed. No response has been invented."); }
    finally { if (scope.current === requestScope) setAnalyzing(false); }
  };
  return <div className="space-y-4 text-sm" data-testid="value-simulation-panel">
    <div className="rounded-lg border border-blue-100 bg-blue-50/70 p-4">
      <p className="font-semibold">Isolated simulation · saved on this device</p>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">Uses selected company project names with normalized scenario assumptions. Source data and approved baselines are never changed. Rules respond to saved changes; Claude analysis is optional and only enabled after a material change.</p>
    </div>
    <div className="flex flex-wrap gap-2">
      {!safeRun ? <Button onClick={start} disabled={!projects.length}>Start random scenario</Button> : <>
        <Button variant="outline" onClick={() => { setRunning(false); commit({ type: "step" }); }}>Generate one change</Button>
        <Button variant="outline" onClick={() => setRunning(v => !v)}>{running ? <Pause className="mr-2 h-4 w-4" /> : <Play className="mr-2 h-4 w-4" />}{running ? "Pause" : "Auto-run"}</Button>
        <Button variant="outline" onClick={() => {
          setRunning(false);
          try { const replay = replayValueSimulation(safeRun); localStorage.setItem(key, JSON.stringify(replay)); setRun(replay); setReplayed(true); setAnswer(""); }
          catch { setError("The saved run could not be replayed."); }
        }}><RotateCcw className="mr-2 h-4 w-4" />Replay saved run</Button>
      </>}
      <Button variant="ghost" onClick={reset}>Reset</Button>
    </div>
    {error && <p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-red-800">{error}</p>}
    {replayed && <p role="status" className="text-emerald-700">Replayed the saved changes and decisions from the same seed.</p>}
    {safeRun && totals && <>
      <div className="text-xs text-muted-foreground">Seed {safeRun.seed} · {safeRun.commands.length}/500 actions · {safeRun.projects.length} projects · {running ? "Running" : "Paused"}</div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[
        ["Value index", totals.valueIndex.toFixed(1)], ["Outcome achievement", `${totals.outcomeProgress.toFixed(1)}%`],
        ["Delivery confidence", `${totals.deliveryConfidence.toFixed(1)}%`], ["Reviews waiting", totals.pending],
      ].map(([label, value]) => <div key={String(label)} className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl font-semibold tabular-nums">{value}</p></div>)}</div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex h-auto flex-wrap justify-start"><TabsTrigger value="changes">Data changes</TabsTrigger><TabsTrigger value="reviews">Human review ({totals.pending})</TabsTrigger><TabsTrigger value="notifications"><Bell className="mr-1 h-3 w-3" />Notification Center</TabsTrigger></TabsList>
        <TabsContent value="changes" className="max-h-72 space-y-2 overflow-auto">
          {!safeRun.events.length && <p className="p-4 text-muted-foreground">Generate a change to start. No agent activity is created before an event.</p>}
          {[...safeRun.events].reverse().map(e => <div key={e.id} className="rounded-lg border p-3">
            <div className="flex justify-between gap-2"><b>{safeRun.projects.find(p => p.id === e.projectId)?.name}</b><span className="shrink-0 text-xs text-muted-foreground">{e.kind === "approved-action" ? "Human action applied" : e.material ? "Material change" : "Calculation only"}</span></div>
            <p className="mt-1">{scenarioMetrics[e.metric].label}: {e.before} → <b>{e.after}</b> {scenarioMetrics[e.metric].unit}</p>
            <p className="mt-1 text-xs text-muted-foreground">{e.id}{e.causeId ? ` · caused by ${e.causeId}` : ""}{!e.material ? " · no AI or review triggered" : ""}</p>
          </div>)}
        </TabsContent>
        <TabsContent value="reviews" className="space-y-3">
          <Input aria-label="Decision reason" placeholder="Reason for approve, return, defer or reject" value={reason} onChange={e => setReason(e.target.value)} />
          <p className="text-xs text-muted-foreground">Approval applies the stated recovery to this scenario only. It is not an investment authorization or evidence of realized company benefit.</p>
          <div className="max-h-72 space-y-2 overflow-auto">{[...safeRun.reviews].reverse().map(r => <div key={r.id} className="rounded-lg border p-3">
            <div className="flex justify-between gap-2"><b>{r.title}</b><span className="text-xs capitalize">{r.status}</span></div><p className="mt-1 text-xs leading-5">{r.rationale}</p>
            {["pending", "deferred"].includes(r.status) ? <div className="mt-2 flex flex-wrap gap-2">{(["approve", "return", "defer", "reject"] as const).map(decision => <Button key={decision} size="sm" variant={decision === "approve" ? "default" : "outline"} disabled={reason.trim().length < 3 || running} onClick={() => commit({ type: "decision", reviewId: r.id, decision, reason })}>{decision}</Button>)}</div> : <p className="mt-2 text-xs text-muted-foreground">{r.actor} · {r.decisionReason || "Replaced by a newer observation"}</p>}
          </div>)}{!safeRun.reviews.length && <p className="p-4 text-muted-foreground">Material declines create review items. Improvements do not require corrective approval.</p>}</div>
          {running && <p className="text-xs text-muted-foreground">Pause auto-run before making a decision.</p>}
        </TabsContent>
        <TabsContent value="notifications" className="max-h-72 space-y-2 overflow-auto">
          {[...safeRun.notifications].reverse().map(n => <div key={n.id} className="rounded-lg border p-3"><div className="flex justify-between gap-2"><b>{n.title}</b><span className="text-xs">{n.status}</span></div><p className="mt-1 text-xs leading-5">{n.message}</p><p className="mt-1 text-xs text-muted-foreground">To {n.recipient} · In-app only · {n.eventId}</p>{n.reviewId && n.status === "waiting" && <Button variant="link" size="sm" onClick={() => setTab("reviews")}>Open review</Button>}</div>)}
          {!safeRun.notifications.length && <p className="p-4 text-muted-foreground">Material events and human decisions appear here. No email is sent.</p>}
        </TabsContent>
      </Tabs>
      {configId === ALLIANZ_VRO_CONFIG_ID && <div className="border-t pt-3">
        <Button variant="outline" disabled={!latestMaterial || analyzing || running} onClick={() => void analyze()}><Sparkles className="mr-2 h-4 w-4" />{analyzing ? "Analyzing…" : "Analyze latest material change"}</Button>
        {answer && <p className="mt-3 whitespace-pre-wrap rounded-lg border bg-muted/30 p-4 leading-6">{answer}</p>}
      </div>}
    </>}
  </div>;
}
