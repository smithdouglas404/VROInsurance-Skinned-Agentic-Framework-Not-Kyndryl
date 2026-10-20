import { useEffect, useState } from "react";
import { ArrowUpRight, Bell, Check, Clock3 } from "lucide-react";
import { applyScenarioCommand, type ScenarioReview, type ValueSimulation } from "@shared/valueSimulation";
import { loadValueSimulation, VALUE_SIMULATION_UPDATED_EVENT, saveValueSimulation } from "@/lib/value-simulation-storage";

type Props = { configId: string };
type Decision = "approve" | "return" | "defer" | "reject";
const panel = "rounded-xl border border-[#dbe4dc] bg-[#fbfcf8] shadow-[0_2px_10px_rgba(41,67,54,.035)]";
const button = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#d5dfd7] bg-[#fbfcf8] px-3 py-2 text-xs font-semibold text-[#36594e] transition hover:bg-[#edf3ed] disabled:cursor-not-allowed disabled:opacity-45";
const primary = "inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#28594e] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#1f493f] disabled:cursor-not-allowed disabled:opacity-45";
const formatTimestamp = (value?: string) => value
  ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
  : "Time unavailable";

function useScenario(configId: string) {
  const [run, setRun] = useState<ValueSimulation | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const refresh = () => {
      try {
        setRun(loadValueSimulation(configId));
        setError("");
      } catch (e) {
        setRun(null);
        setError(e instanceof Error ? e.message : "The device scenario could not be loaded.");
      }
    };
    const onScenarioUpdate = (event: Event) => {
      const detail = (event as CustomEvent<{ configId?: string }>).detail;
      if (!detail?.configId || detail.configId === configId) refresh();
    };
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener(VALUE_SIMULATION_UPDATED_EVENT, onScenarioUpdate);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(VALUE_SIMULATION_UPDATED_EVENT, onScenarioUpdate);
    };
  }, [configId]);
  return { run, setRun, error, setError };
}

export function ValueScenarioReviewQueue({ configId }: Props) {
  const { run, setRun, error, setError } = useScenario(configId);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  if (!run && !error) return null;
  const reviews = (run?.reviews ?? []).filter(review => ["pending", "deferred"].includes(review.status)).reverse();
  const decide = (review: ScenarioReview, decision: Decision) => {
    const reason = reasons[review.id]?.trim() ?? "";
    if (reason.length < 3) return;
    try {
      const current = loadValueSimulation(configId);
      if (!current) throw new Error("Start a scenario before reviewing its actions.");
      const next = applyScenarioCommand(current, {
        type: "decision", reviewId: review.id, decision, reason, at: new Date().toISOString(),
      });
      saveValueSimulation(next);
      setRun(next);
      setReasons(previous => ({ ...previous, [review.id]: "" }));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The scenario decision could not be saved.");
    }
  };
  return <section className={`${panel} mt-4 overflow-hidden`} data-testid="scenario-review-queue">
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e5ebe4] px-4 py-3">
      <div><p className="text-[10px] font-bold uppercase tracking-[.12em] text-[#638174]">Device-local scenario</p><h2 className="mt-1 text-base font-semibold text-[#30483d]">Scenario actions</h2><p className="mt-1 text-xs leading-5 text-[#7c8980]">These decisions update only the saved scenario, not source records or approved baselines.</p></div>
      {run && <span className="rounded-full bg-[#eef2ed] px-2.5 py-1 text-[10px] font-semibold text-[#5b6c63]">Scenario {run.seed}</span>}
    </div>
    {error && <p role="alert" className="m-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
    {reviews.length ? <div className="divide-y divide-[#e7ece5]">
      {reviews.map(review => {
        const event = run?.events.find(item => item.id === review.eventId);
        const project = run?.projects.find(item => item.id === review.projectId);
        const reason = reasons[review.id] ?? "";
        return <article key={review.id} className="space-y-3 px-4 py-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><h3 className="text-sm font-semibold text-[#3b5146]">{review.title}</h3><p className="mt-1 text-xs text-[#748279]">{project?.name ?? review.projectId} · {event?.before ?? "—"} → {event?.after ?? "—"} · proposed {review.proposedValue}</p></div>
            <span className="rounded-full bg-[#f5efdf] px-2.5 py-1 text-[10px] font-semibold capitalize text-[#8b6c31]">{review.status}</span>
          </div>
          <p className="text-xs leading-5 text-[#63746a]">{review.rationale}</p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[#87938b]"><span className="inline-flex items-center gap-1"><Clock3 size={12} /> Opened {formatTimestamp(review.createdAt)}</span><span>{review.eventId}</span><span>{event ? `${event.metric}: ${event.before} → ${event.after}` : "Originating event unavailable"}</span></p>
          <label className="block"><span className="mb-1 block text-[10px] font-semibold text-[#718078]">Decision reason</span><textarea className="w-full rounded-lg border border-[#d5dfd7] bg-white px-3 py-2 text-sm text-[#263d35] outline-none focus:border-[#538274] focus:ring-2 focus:ring-[#538274]/15" rows={2} value={reason} onChange={event => setReasons(previous => ({ ...previous, [review.id]: event.target.value }))} placeholder="Why is this scenario action approved, returned, deferred, or rejected?" /></label>
          <div className="flex flex-wrap gap-2">{(["approve", "return", "defer", "reject"] as const).map(decision => <button key={decision} className={decision === "approve" ? primary : button} disabled={reason.trim().length < 3} onClick={() => decide(review, decision)}>{decision === "approve" && <Check size={13} />}{decision}</button>)}</div>
        </article>;
      })}
    </div> : run ? <div className="px-4 py-5 text-sm text-[#748279]">No scenario actions are waiting for review.</div> : null}
  </section>;
}

export function ValueScenarioNotificationHistory({ configId }: Props) {
  const { run, error } = useScenario(configId);
  if (!run && !error) return null;
  const notifications = [...(run?.notifications ?? [])].reverse();
  return <section className={`${panel} mt-4 overflow-hidden`} data-testid="scenario-notification-history">
    <div className="flex items-start gap-3 border-b border-[#e5ebe4] px-4 py-3">
      <Bell size={16} className="mt-0.5 text-[#608477]" />
      <div><p className="text-[10px] font-bold uppercase tracking-[.12em] text-[#638174]">Device-local scenario</p><h2 className="mt-1 text-base font-semibold text-[#30483d]">Scenario notifications</h2><p className="mt-1 text-xs leading-5 text-[#7c8980]">In-app history for this isolated scenario; no email is sent.</p></div>
    </div>
    {error && <p role="alert" className="m-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
    {notifications.length ? <div className="divide-y divide-[#e7ece5]">{notifications.map(notification => <article key={notification.id} className="px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-[#3b5146]">{notification.title}</h3><span className="rounded-full bg-[#eef2ed] px-2.5 py-1 text-[10px] font-semibold capitalize text-[#5b6c63]">{notification.status}</span></div>
      <p className="mt-1 text-xs leading-5 text-[#718078]">{notification.message}</p>
      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-[#87938b]"><span>To {notification.recipient}</span><span>{formatTimestamp(notification.at)}</span><span>{notification.eventId}</span><span>Scenario {run?.seed}</span></p>
      {notification.reviewId && notification.status === "waiting" && <a href="/value-operations?tab=inbox" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#426c5e] hover:underline">Open Action Inbox <ArrowUpRight size={13} /></a>}
    </article>)}</div> : run ? <div className="px-4 py-5 text-sm text-[#748279]">No scenario notifications yet.</div> : null}
  </section>;
}
