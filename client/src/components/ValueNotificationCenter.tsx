import { useMemo, useState } from "react";
import { ArrowLeft, ArrowUpRight, Bell, Check, Filter } from "lucide-react";
import { Link } from "wouter";
import { valueReviewHref } from "@shared/valueReviewInbox";
import type { ValueOperationsCommand, ValueOperationsReply } from "@shared/valueOperations";

type Props = { reply: ValueOperationsReply; busy: boolean; onCommand: (command: ValueOperationsCommand) => void };
const panel = "rounded-xl border border-[#dbe4dc] bg-[#fbfcf8]";
const button = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#d5dfd7] bg-[#fbfcf8] px-3 py-2 text-[10px] font-semibold text-[#36594e] transition hover:bg-[#edf3ed] disabled:cursor-not-allowed disabled:opacity-45";
const when = (value: string) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
const tone = (status: string) => status === "completed" ? "bg-[#e4f0e8] text-[#376b57]" : status === "waiting" ? "bg-[#f5efdf] text-[#8b6c31]" : "bg-[#eef2ed] text-[#5b6c63]";

export function ValueNotificationCenter({ reply, busy, onCommand }: Props) {
  const [filter, setFilter] = useState<"all" | "sent" | "waiting" | "completed">("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const notices = reply.state.notifications ?? [];
  const reviews = reply.state.reviews ?? [];
  const overdueReviews = reviews.filter(review => review.status === "pending" && !!review.dueAt &&
    Date.parse(review.dueAt) < Date.now() && (reply.role === "admin" || review.recipient === reply.actorId));
  const filtered = useMemo(() => notices.filter(notice => {
    if (filter === "sent" && (!reply.actorId || notice.sender !== reply.actorId)) return false;
    if (filter === "waiting" && notice.status !== "waiting") return false;
    if (filter === "completed" && notice.status !== "completed") return false;
    if (unreadOnly && (!reply.actorId || notice.readBy.includes(reply.actorId))) return false;
    return true;
  }).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)), [notices, filter, reply.actorId, unreadOnly]);
  const cases = reply.cases ?? [];
  const actorLabel = (id: string | null) => id
    ? reply.demoPersonas.find(person => person.actorId === id)?.name ??
      reply.reviewers.find(person => person.id === id)?.name ?? id
    : "Unassigned";
  const tabs = [["all", "All"], ["sent", "Sent"], ["waiting", "Waiting"], ["completed", "Completed"]] as const;
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#638174]">Traceable correspondence</p><h2 className="mt-1 text-lg font-semibold tracking-tight text-[#30483d]">Notifications</h2><p className="mt-1 text-[11px] text-[#7c8980]">Persistent message history, linked to the exact value review when available.</p></div>
      <Link href="/dashboard?tab=business-cases" className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#426c5e] hover:underline"><ArrowLeft size={13} /> Business cases</Link>
    </div>
    {overdueReviews.length > 0 && <section className="rounded-xl border border-[#e8cfbd] bg-[#fff9f2] p-4" data-testid="overdue-review-alerts" aria-label="Overdue reviews">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-[#704a2e]">Overdue reviews</h3><span className="rounded-full bg-[#f7e6d4] px-2 py-1 text-[10px] font-semibold text-[#704a2e]">{overdueReviews.length}</span></div>
      <div className="mt-2 divide-y divide-[#efdfcf]">{overdueReviews.map(review => <article key={review.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
        <div><p className="text-xs font-semibold text-[#4c4237]">{review.title}</p><p className="mt-1 text-[10px] text-[#796f64]">Due {when(review.dueAt!)} · Assigned to {actorLabel(review.recipient)}</p></div>
        <Link href={valueReviewHref(review.caseId, review.id)} className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#765331] hover:underline">Open review <ArrowUpRight size={12} /></Link>
      </article>)}</div>
    </section>}
    <section className={`${panel} overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5ebe4] p-3">
        <div className="flex flex-wrap gap-1 rounded-lg bg-[#f0f4ef] p-1" role="tablist" aria-label="Notification filter">{tabs.map(([id, title]) => <button key={id} role="tab" aria-selected={filter === id} onClick={() => setFilter(id)} className={`rounded-md px-3 py-1.5 text-[10px] font-semibold transition ${filter === id ? "bg-[#fbfcf8] text-[#315d50] shadow-sm" : "text-[#748279] hover:text-[#36594e]"}`}>{title}</button>)}</div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-[10px] text-[#68786e]"><input type="checkbox" checked={unreadOnly} onChange={event => setUnreadOnly(event.target.checked)} className="accent-[#477766]" /><Filter size={12} /> Unread only</label>
      </div>
      {filtered.length ? <div className="divide-y divide-[#e7ece5]">
        {filtered.map(notice => {
          const unread = !!reply.actorId && !notice.readBy.includes(reply.actorId);
          const review = notice.reviewId ? reviews.find(item => item.id === notice.reviewId) : undefined;
          const record = cases.find(item => item.caseId === notice.caseId);
          const href = review ? valueReviewHref(review.caseId, review.id) :
            notice.reviewId ? valueReviewHref(notice.caseId, notice.reviewId) :
            `/value-operations?case=${encodeURIComponent(notice.caseId)}`;
          return <article key={notice.id} className={`grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] ${unread ? "bg-[#f7faf6]" : ""}`}>
            <div className="flex min-w-0 gap-3">
              <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${unread ? "bg-[#5c8876]" : "bg-[#cbd5cc]"}`} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><h3 className="text-xs font-semibold text-[#3b5146]">{notice.title}</h3><span className={`rounded-full px-2 py-0.5 text-[9px] font-semibold capitalize ${tone(notice.status)}`}>{notice.status}</span>{unread && <span className="rounded-full bg-[#e4f0e8] px-2 py-0.5 text-[9px] font-semibold text-[#376b57]">Unread</span>}</div>
                <p className="mt-1 max-w-4xl text-[11px] leading-5 text-[#718078]">{notice.message}</p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#87938b]"><span>From <b className="font-medium text-[#64766b]">{actorLabel(notice.sender)}</b></span><span>To <b className="font-medium text-[#64766b]">{actorLabel(notice.recipient)}</b></span><span>{when(notice.at)}</span><span>{record?.intake.name ?? notice.caseId}</span><span>Case status: {record?.stage ?? review?.status ?? "Record unavailable"}</span>{review && <span>Decision: {review.decisions.at(-1)?.decision ?? (review.status === "pending" ? "Pending" : review.status === "superseded" ? "No decision required" : review.status)}</span>}</div>
                <Link href={href} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#426c5e] hover:underline">{notice.reviewId ? "Open review" : "Open case"} <ArrowUpRight size={12} /></Link>
              </div>
            </div>
            {unread && <button className={`${button} self-start`} disabled={!reply.canEdit || busy} title={!reply.canEdit ? "Marking shared read state requires an authenticated editor." : ""} onClick={() => onCommand({ type: "read", notificationId: notice.id })}><Check size={12} /> Mark read</button>}
          </article>;
        })}
      </div> : <div className="px-5 py-8 text-center"><div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-[#eef3ec] text-[#638174]"><Bell size={16} /></div><p className="mt-3 text-xs font-semibold text-[#42584c]">{notices.length ? "No notifications in this view" : "No notifications recorded"}</p><p className="mx-auto mt-1 max-w-md text-[11px] leading-5 text-[#7d8b82]">{notices.length ? "Try another category or clear the unread filter. History remains available in All." : "New review messages and decisions will appear here when the workflow records them; no sample activity is added."}</p></div>}
    </section>
  </div>;
}
