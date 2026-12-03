import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { tenantFetch } from "@/lib/queryClient";
import { clearValueSimulation, saveValueSimulation, valueSimulationStorageKey } from "@/lib/value-simulation-storage";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { applyScenarioCommand, createValueSimulation, replayValueSimulation, scenarioMetrics, scenarioTotals, type ScenarioCommand, type ScenarioProject, type ValueSimulation } from "@shared/valueSimulation";
import { Pause, Play, RotateCcw, Sparkles } from "lucide-react";
import { formatFiniteFixed, formatFinitePercent } from "@/lib/formatters";

interface Props { configId: string; projects: ScenarioProject[]; onClose?: () => void }
const formatTimestamp = (value?: string) => value
  ? new Date(value).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })
  : "Time unavailable";
export default function ValueSimulationPanel({ configId, projects }: Props) {
  const [run, setRun] = useState<ValueSimulation | null>(null);
  const [reviewReasons, setReviewReasons] = useState<Record<string, string>>({});
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [answer, setAnswer] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [replayed, setReplayed] = useState(false);
  const scope = useRef(configId);
  const analysisGeneration = useRef(0);
  scope.current = configId;
  const key = valueSimulationStorageKey(configId);
  useEffect(() => {
    analysisGeneration.current++;
    setRunning(false); setRun(null); setError(""); setAnswer(""); setReplayed(false); setAnalyzing(false);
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
        saveValueSimulation(next);
        return next;
      } catch (e) { setRunning(false); setError(e instanceof Error ? e.message : "The scenario change could not be saved."); return current; }
    });
  };
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => commit({ type: "step", at: new Date().toISOString() }), 4000);
    return () => clearInterval(timer);
  }, [running, configId]);
  const start = () => {
    analysisGeneration.current++;
    try {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      const next = createValueSimulation(configId, projects, seed, new Date().toISOString());
      saveValueSimulation(next);
      setRun(next); setError(""); setAnswer(""); setReplayed(false);
    } catch (e) { setError(e instanceof Error ? e.message : "The run could not be created."); }
  };
  const reset = () => {
    analysisGeneration.current++;
    setRunning(false);
    try { clearValueSimulation(configId); setRun(null); setReviewReasons({}); setError(""); setAnswer(""); setReplayed(false); }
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
      <p className="mt-1 text-xs leading-5 text-muted-foreground">Uses selected company project names with normalized scenario assumptions. Source data and approved baselines are never changed. Rules respond to saved changes; AI analysis is optional and only enabled after a material change.</p>
    </div>
    <div className="flex flex-wrap gap-2">
      {!safeRun ? <Button onClick={start} disabled={!projects.length}>Start random scenario</Button> : <>
        <Button variant="outline" onClick={() => { setRunning(false); commit({ type: "step", at: new Date().toISOString() }); }}>Generate one change</Button>
        <Button variant="outline" onClick={() => setRunning(v => !v)}>{running ? <Pause className="mr-2 h-4 w-4" /> : <Play className="mr-2 h-4 w-4" />}{running ? "Pause" : "Auto-run"}</Button>
        <Button variant="outline" onClick={() => {
          setRunning(false);
          try { const replay = replayValueSimulation(safeRun); saveValueSimulation(replay); setRun(replay); setReplayed(true); setAnswer(""); }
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
        ["Value index", formatFiniteFixed(totals.valueIndex, 1)], ["Outcome achievement", formatFinitePercent(totals.outcomeProgress, 1)],
        ["Delivery confidence", formatFinitePercent(totals.deliveryConfidence, 1)], ["Reviews waiting", totals.pending],
      ].map(([label, value]) => <div key={String(label)} className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl font-semibold tabular-nums">{value}</p></div>)}</div>
      <section aria-labelledby="scenario-reviews-heading" className="space-y-3 rounded-lg border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="scenario-reviews-heading" className="font-semibold">Scenario reviews</h2>
          <span className="text-xs text-muted-foreground">{totals.pending} waiting</span>
        </div>
        {safeRun.reviews.filter(review => ["pending", "deferred"].includes(review.status)).length
          ? safeRun.reviews.filter(review => ["pending", "deferred"].includes(review.status)).map(review => {
            const reason = reviewReasons[review.id] ?? "";
            const sourceEvent = safeRun.events.find(event => event.id === review.eventId);
            return <article key={review.id} className="space-y-2 rounded-lg border bg-background p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-medium">{review.title}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {safeRun.projects.find(project => project.id === review.projectId)?.name ?? review.projectId}
                    {" · "}{scenarioMetrics[review.metric].label}: {sourceEvent?.before ?? "—"} → {sourceEvent?.after ?? "—"}
                    {" · proposed "}{review.proposedValue}
                  </p>
                </div>
                <span className="rounded-full bg-muted px-2 py-1 text-xs capitalize">{review.status}</span>
              </div>
              <p className="text-xs leading-5 text-muted-foreground">{review.rationale}</p>
              <label className="block">
                <span className="mb-1 block text-xs font-medium">Decision reason (required)</span>
                <textarea
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  rows={2}
                  value={reason}
                  onChange={event => setReviewReasons(previous => ({ ...previous, [review.id]: event.target.value }))}
                  placeholder="Why are you making this decision?"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                {(["approve", "reject", "return", "defer"] as const).map(decision => {
                  const label = decision[0].toUpperCase() + decision.slice(1);
                  return <Button
                    key={decision}
                    variant={decision === "approve" ? "default" : "outline"}
                    disabled={reason.trim().length < 3}
                    onClick={() => commit({ type: "decision", reviewId: review.id, decision, reason, at: new Date().toISOString() })}
                  >{label}</Button>;
                })}
              </div>
            </article>;
          })
          : <p className="text-sm text-muted-foreground">No reviews are waiting.</p>}
      </section>
      <section aria-labelledby="scenario-history-heading" className="space-y-3 rounded-lg border p-4">
        <h2 id="scenario-history-heading" className="font-semibold">Decision history</h2>
        {safeRun.reviews.filter(review => !["pending", "deferred"].includes(review.status)).length
          ? safeRun.reviews.filter(review => !["pending", "deferred"].includes(review.status)).slice().reverse().map(review =>
            <article key={review.id} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <b>{review.title}</b><span className="text-xs capitalize text-muted-foreground">{review.status}</span>
              </div>
              {review.decisionReason && <p className="mt-1 text-sm">{review.decisionReason}</p>}
              <p className="mt-1 text-xs text-muted-foreground">{review.actor ?? "Scenario"} · {formatTimestamp(review.decisionAt ?? review.createdAt)}</p>
            </article>)
          : <p className="text-sm text-muted-foreground">No decisions yet.</p>}
      </section>
      <section aria-labelledby="scenario-notifications-heading" className="space-y-3 rounded-lg border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="scenario-notifications-heading" className="font-semibold">Scenario notifications</h2>
          <span className="text-xs text-muted-foreground">{safeRun.notifications.length}</span>
        </div>
        {safeRun.notifications.length
          ? [...safeRun.notifications].reverse().map(notification => <article key={notification.id} className="rounded-lg border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <b>{notification.title}</b><span className="text-xs capitalize text-muted-foreground">{notification.status}</span>
            </div>
            <p className="mt-1 text-sm">{notification.message}</p>
            <p className="mt-1 text-xs text-muted-foreground">To {notification.recipient} · {formatTimestamp(notification.at)}</p>
          </article>)
          : <p className="text-sm text-muted-foreground">No notifications yet.</p>}
      </section>
      <div className="max-h-72 space-y-2 overflow-auto">
        {!safeRun.events.length && <p className="p-4 text-muted-foreground">Generate a change to start. No agent activity is created before an event.</p>}
        {[...safeRun.events].reverse().map(e => <div key={e.id} className="rounded-lg border p-3">
          <div className="flex justify-between gap-2"><b>{safeRun.projects.find(p => p.id === e.projectId)?.name}</b><span className="shrink-0 text-xs text-muted-foreground">{e.kind === "approved-action" ? "Human action applied" : e.material ? "Material change" : "Calculation only"}</span></div>
          <p className="mt-1">{scenarioMetrics[e.metric].label}: {e.before} → <b>{e.after}</b> {scenarioMetrics[e.metric].unit}</p>
          <p className="mt-1 text-xs text-muted-foreground">{formatTimestamp(e.at)} · {e.id} · Scenario {e.seed}{e.causeId ? ` · caused by ${e.causeId}` : ""}{!e.material ? " · no AI or review triggered" : ""}</p>
        </div>)}
      </div>
      {configId === ALLIANZ_VRO_CONFIG_ID && <div className="border-t pt-3">
        <Button variant="outline" disabled={!latestMaterial || analyzing || running} onClick={() => void analyze()}><Sparkles className="mr-2 h-4 w-4" />{analyzing ? "Analyzing…" : "Analyze latest material change"}</Button>
        {answer && <p className="mt-3 whitespace-pre-wrap rounded-lg border bg-muted/30 p-4 leading-6">{answer}</p>}
      </div>}
    </>}
  </div>;
}
