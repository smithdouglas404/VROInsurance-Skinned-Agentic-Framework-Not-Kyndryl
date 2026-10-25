import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowUpRight, Check, ChevronDown, Clock3, FileText, RotateCcw, Search, ShieldCheck, UserRound } from "lucide-react";
import { Link } from "wouter";
import { formatCompactCurrency } from "@shared/compactCurrency";
import { canAssignValueReview, canDecideValueReview, canResumeValueReview, eligibleValueGateReviewers } from "@shared/valueReviewInbox";
import type { ValueOperationsCommand, ValueOperationsReply, ValueReview } from "@shared/valueOperations";

type Decision = "approve" | "return" | "reject" | "defer";
type Props = {
  reply: ValueOperationsReply;
  busy: boolean;
  onCommand: (command: ValueOperationsCommand) => void;
  onDecision: (review: ValueReview, decision: Decision, notes: string) => void;
  onSelect: (review: ValueReview) => void;
  selectedReviewId: string;
  selectedCaseId: string;
  asanaPendingCount?: number;
  asanaReviews?: ReactNode;
};

const panel = "rounded-xl border border-[#dbe4dc] bg-[#fbfcf8]";
const input = "w-full rounded-lg border border-[#d5dfd7] bg-[#fbfcf8] px-3 py-2 text-xs text-[#263d35] outline-none transition focus:border-[#538274] focus:ring-2 focus:ring-[#538274]/15";
const primary = "inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#28594e] px-3 py-2 text-[11px] font-semibold text-white transition hover:bg-[#1f493f] disabled:cursor-not-allowed disabled:opacity-45";
const secondary = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#d5dfd7] bg-[#fbfcf8] px-3 py-2 text-[11px] font-semibold text-[#36594e] transition hover:bg-[#edf3ed] disabled:cursor-not-allowed disabled:opacity-45";
const label = "mb-1 block text-[9px] font-bold uppercase tracking-[.12em] text-[#718078]";
const when = (value?: string | null) => value ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Not scheduled";
const currency = (code: string, value: number) => formatCompactCurrency(value, code);
const approvalKinds = ["sponsor", "executive", "investment", "project-approval"];
const localDateTime = (date = new Date(Date.now() + 24 * 60 * 60 * 1000)) => {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const statusTone = (status: string) => /approved|resolved/.test(status) ? "bg-[#e4f0e8] text-[#376b57]" : /rejected/.test(status) ? "bg-[#f7e9e5] text-[#975344]" : "bg-[#f5efdf] text-[#8b6c31]";

export function ValueReviewInbox({ reply, busy, onCommand, onDecision, onSelect, selectedReviewId, selectedCaseId,
  asanaPendingCount: asanaPending = 0, asanaReviews }: Props) {
  const linkedReview = reply.state.reviews.find(review => review.id === selectedReviewId);
  const [filter, setFilter] = useState<"mine" | "open" | "history">(() =>
    linkedReview && linkedReview.status !== "pending" ? "history" :
      reply.role === "admin" && !linkedReview ? "open" :
      reply.actorId && (!linkedReview || linkedReview.recipient === reply.actorId) ? "mine" : "open");
  const [queue, setQueue] = useState<"approvals" | "oversight">(() =>
    (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("asanaReview")) ||
      (linkedReview && !approvalKinds.includes(linkedReview.kind)) ? "oversight" : "approvals");
  const [kind, setKind] = useState("all");
  const [search, setSearch] = useState("");
  const [notes, setNotes] = useState("");
  const [reviewerId, setReviewerId] = useState("");
  const [dueAt, setDueAt] = useState(localDateTime);
  const [showHistory, setShowHistory] = useState(false);
  const actor = { actorId: reply.actorId, role: reply.role };
  const displayActor = (id?: string | null) => id
    ? reply.reviewers.find(person => person.id === id)?.name || id
    : "Unassigned";
  const allReviews = reply.state.reviews ?? [];
  useEffect(() => {
    if (!linkedReview) return;
    setQueue(approvalKinds.includes(linkedReview.kind) ? "approvals" : "oversight");
    setFilter(current => linkedReview.status !== "pending" ? "history" :
      current === "history" || (current === "mine" && linkedReview.recipient !== reply.actorId) ? "open" : current);
    setNotes("");
  }, [selectedReviewId, linkedReview?.status]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allReviews.filter(review => {
      const isApproval = approvalKinds.includes(review.kind);
      if (queue === "approvals" ? !isApproval : isApproval) return false;
      const isHistory = review.status !== "pending";
      if (filter === "mine" && (isHistory || !reply.actorId || review.recipient !== reply.actorId)) return false;
      if (filter === "open" && isHistory) return false;
      if (filter === "history" && !["returned", "deferred", "approved", "rejected", "resolved", "superseded"].includes(review.status)) return false;
      if (kind !== "all" && review.kind !== kind) return false;
      if (q && !`${review.title} ${review.snapshot.name} ${review.kind} ${review.sender} ${review.recipient ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }, [allReviews, filter, kind, reply.actorId, search, queue]);
  const selected = filtered.find(review => review.id === selectedReviewId) ??
    filtered.find(review => review.caseId === selectedCaseId) ??
    filtered[0];
  const record = selected ? reply.cases.find(item => item.caseId === selected.caseId) : undefined;
  const gate = !!selected && ["sponsor", "executive", "investment"].includes(selected.kind);
  const mayDecide = selected ? canDecideValueReview(selected, record, actor) &&
    (selected.kind !== "executive" || reply.demoPersonaModeEnabled) : false;
  const mayAssign = selected ? canAssignValueReview(selected, record, actor) &&
    (selected.kind !== "executive" || reply.demoPersonaModeEnabled) : false;
  const mayResume = selected ? canResumeValueReview(selected, record, actor) &&
    (selected.kind !== "executive" || reply.demoPersonaModeEnabled) : false;
  const eligible = selected && gate ? eligibleValueGateReviewers(selected, record, reply.reviewers) : [];
  const linkedProjectId = record?.projectId ?? selected?.snapshot.existingProjectId;
  const project = linkedProjectId ? reply.projects.find(item => item.id === linkedProjectId) : undefined;
  const setTab = (next: typeof filter) => { setFilter(next); setNotes(""); };
  const submitDecision = (decision: Decision) => {
    if (!selected || notes.trim().length < 5) return;
    onDecision(selected, decision, notes.trim());
  };

  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#638174]">Value case decision record</p><h2 className="mt-1 text-lg font-semibold tracking-tight text-[#30483d]">Action Inbox</h2></div>
      <Link href="/dashboard?tab=business-cases" className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#426c5e] hover:underline"><ArrowLeft size={13} /> Business cases</Link>
    </div>
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Action Inbox queues">
      {([["approvals", "Approvals"], ["oversight", "Oversight"]] as const).map(([id, title]) =>
        <button key={id} role="tab" aria-selected={queue === id} className={queue === id ? primary : secondary} onClick={() => { setQueue(id); setKind("all"); setNotes(""); }}>{title} · {allReviews.filter(review => review.status === "pending" && (approvalKinds.includes(review.kind) === (id === "approvals"))).length + (id === "oversight" ? asanaPending : 0)}</button>)}
    </div>
    {queue === "oversight" && asanaReviews}
    <div className="grid items-start gap-3 xl:grid-cols-[minmax(265px,.78fr)_minmax(0,1.7fr)]">
      <section className={`${panel} overflow-hidden`}>
        <div className="border-b border-[#e5ebe4] p-3">
          <div className="flex gap-1 rounded-lg bg-[#f0f4ef] p-1" role="tablist" aria-label="Review filter">
            {([["mine", "Mine"], ["open", "All open"], ["history", "History"]] as const).map(([id, title]) =>
              <button key={id} role="tab" aria-selected={filter === id} onClick={() => setTab(id)} className={`flex-1 rounded-md px-2 py-1.5 text-[10px] font-semibold transition ${filter === id ? "bg-[#fbfcf8] text-[#315d50] shadow-sm" : "text-[#748279] hover:text-[#36594e]"}`}>{title}</button>)}
          </div>
          <div className="mt-2 grid grid-cols-[1fr_auto] gap-2">
            <label className="relative"><Search size={13} className="absolute left-2.5 top-2.5 text-[#819087]" /><input className={`${input} pl-8`} value={search} onChange={e => setSearch(e.target.value)} placeholder="Find a case or review" aria-label="Search reviews" /></label>
            <select className={`${input} w-auto`} aria-label="Review type" value={kind} onChange={e => setKind(e.target.value)}><option value="all">All types</option>{["sponsor", "executive", "investment", "amendment", "correction", "recommendation"].map(item => <option key={item} value={item}>{item}</option>)}</select>
          </div>
          <div className="mt-2 flex justify-between text-[10px] text-[#849189]"><span>{filtered.length} {filter === "history" ? "history records" : "reviews"}</span><span>{reply.actorId ? "Assigned work is identity-matched" : "Sign in to see assigned work"}</span></div>
        </div>
        {filtered.length ? <div className="max-h-[690px] divide-y divide-[#e8ede7] overflow-auto">
          {filtered.map(review => <button key={review.id} onClick={() => { setNotes(""); onSelect(review); }} aria-current={selected?.id === review.id ? "true" : undefined} className={`w-full border-l-2 px-3 py-3 text-left transition hover:bg-[#f3f6f1] ${selected?.id === review.id ? "border-[#4f806f] bg-[#edf3ec]" : "border-transparent"}`}>
            <div className="flex items-start justify-between gap-2"><b className="line-clamp-2 text-xs leading-4 text-[#3c5247]">{review.title}</b><span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-semibold capitalize ${statusTone(review.status)}`}>{review.status}</span></div>
            <p className="mt-1 truncate text-[10px] text-[#718078]">{review.snapshot.name} · {review.kind}</p>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[9px] text-[#829087]"><span>From {displayActor(review.sender)}</span><span>To {displayActor(review.recipient)}</span><span>{when(review.at)}</span></div>
          </button>)}
        </div> : <div className="p-5">
          <p className="text-xs font-semibold text-[#42584c]">{filter === "mine" ? "Nothing assigned to you" : "No reviews match these filters"}</p>
          <p className="mt-1 text-[11px] leading-5 text-[#7d8b82]">{filter === "mine" ? "Assigned reviewer identity is matched exactly. Open All open to inspect the shared queue." : "Try another status, review type, or search term. No sample records are shown."}</p>
          {filter === "mine" && <button className={`${secondary} mt-3`} onClick={() => setFilter("open")}>View all open reviews</button>}
        </div>}
      </section>

      {selected ? <section className="space-y-3">
        <div className={`${panel} overflow-hidden`}>
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e5ebe4] px-4 py-3">
            <div className="min-w-0"><div className="flex flex-wrap items-center gap-2 text-[9px] font-bold uppercase tracking-[.1em] text-[#718078]"><span>{selected.kind} gate</span><span>·</span><span>Revision {selected.revision}</span><span>·</span><span>Snapshot v{selected.caseVersion}</span></div><h3 className="mt-1 text-base font-semibold text-[#30483d]">{selected.title}</h3><p className="mt-0.5 text-[11px] text-[#79877e]">{selected.snapshot.name} · {record?.stage ?? "Case record unavailable"}{project ? ` · Project: ${project.name}` : ""}</p></div>
            <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold capitalize ${statusTone(selected.status)}`}>{selected.status}</span>
          </header>
          <div className="grid gap-x-4 gap-y-2 border-b border-[#e8ede7] px-4 py-3 sm:grid-cols-4">
            <div><span className={label}>Submitted by</span><span className="text-[11px] text-[#40564a]">{selected.sender}</span><span className="mt-0.5 block text-[9px] text-[#87938a]">{when(selected.at)}</span></div>
            <div><span className={label}>Recipient</span><span className="text-[11px] text-[#40564a]">{displayActor(selected.recipient)}</span><span className="mt-0.5 block text-[9px] text-[#87938a]">Gate role: {selected.recipientRole}</span></div>
            <div><span className={label}>Decision due</span><span className="text-[11px] text-[#40564a]">{when(selected.dueAt)}</span></div>
            <div><span className={label}>Case reference</span><span className="font-mono text-[10px] text-[#40564a]">{selected.caseId}</span></div>
          </div>
          <div className="grid gap-3 p-4 lg:grid-cols-[1.1fr_.9fr]">
            <div className="space-y-3">
              <div className="rounded-lg border border-[#e1e8e0] bg-[#f8faf6] p-3"><span className={label}>Submitted rationale</span><p className="whitespace-pre-wrap text-xs leading-5 text-[#53675a]">{selected.notes || "No rationale supplied."}</p></div>
              {selected.kind === "project-approval" ? <div className="rounded-lg border border-[#e1e8e0] bg-[#f1f5ef] p-3">
                <span className={label}>Separate project activation decision</span>
                <p className="text-[11px] leading-4 text-[#52675b]">Business Case funding is already approved. This Admin review decides whether the draft project can be activated in its previously selected segment; it does not authorize or change case funding.</p>
                <p className="mt-2 text-[10px] font-semibold text-[#41584b]">Selected segment · {reply.divisions.find(item => item.id === record?.projectApproval?.divisionId)?.name || "Not available"}</p>
                {record?.projectApproval?.projectType && <p className="mt-1 text-[10px] text-[#52675b]">Project type · {record.projectApproval.projectType === "use-case" ? "Use Case" : "Traditional Project"}</p>}
                {record?.projectApproval?.bmadDraft && <details className="mt-3 rounded-md border border-[#dce6da] bg-white p-3">
                  <summary className="cursor-pointer text-[10px] font-bold text-[#41584b]">Review BRD / TRD · v{record.projectApproval.bmadDraft.version}</summary>
                  <p className="mt-2 text-[10px] font-semibold text-[#52675b]">Business Requirements Document</p>
                  <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap text-[10px] leading-4 text-[#596c60]">{record.projectApproval.bmadDraft.brd}</pre>
                  <p className="mt-3 text-[10px] font-semibold text-[#52675b]">Technical Requirements Document</p>
                  <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap text-[10px] leading-4 text-[#596c60]">{record.projectApproval.bmadDraft.trd}</pre>
                  {record.projectApproval.bmadDraft.openQuestions.length > 0 && <div className="mt-3"><p className="text-[10px] font-semibold text-[#52675b]">Open questions</p><ul className="mt-1 list-disc pl-5 text-[10px] text-[#718078]">{record.projectApproval.bmadDraft.openQuestions.map((question, index) => <li key={index}>{question}</li>)}</ul></div>}
                </details>}
              </div> : selected.kind === "executive" ? <div className="rounded-lg border border-[#e1e8e0] bg-[#f1f5ef] p-3">
                <span className={label}>Executive decision boundary</span>
                <p className="text-[11px] leading-4 text-[#52675b]">Review the Business Case, evidence, proposed value and stakeholder input for this version. Approval advances to a separate funding decision; it does not authorize investment.</p>
                <div className="mt-3 space-y-2 border-t border-[#dfe8dd] pt-2">
                  <p className="text-[10px] font-semibold text-[#41584b]">Advisory stakeholder input</p>
                  {record?.contributions.length ? record.contributions.map(item => <div key={item.id} className="rounded-md bg-white p-2 text-[10px] text-[#52675b]">
                    <span className="font-semibold capitalize">{item.actorRole.replaceAll("_", " ")} · {item.vote}</span>
                    {item.comment && <p className="mt-1 whitespace-pre-wrap">{item.comment}</p>}
                  </div>) : <p className="text-[10px] text-[#748279]">No stakeholder input was submitted. This does not prevent the independent executive decision.</p>}
                </div>
                {!reply.demoPersonaModeEnabled && <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-2 text-[10px] text-amber-900">Executive approval authority has not been configured for this environment.</p>}
              </div> : <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-lg bg-[#f1f5ef] p-3"><span className={label}>Sponsor / operating case</span><p className="text-[11px] leading-4 text-[#52675b]">{selected.snapshot.businessOwner} owns delivery and the promised outcome. Sponsor: {selected.snapshot.sponsor}.</p><p className="mt-2 text-[10px] text-[#41584b]">{selected.snapshot.intendedOutcome}</p></div>
                <div className="rounded-lg bg-[#eff3f3] p-3"><span className={label}>Independent investment view</span><p className="text-[11px] leading-4 text-[#52675b]">Finance weighs alternatives, evidence, risk and affordability independently of the sponsor’s delivery case.</p><p className="mt-2 text-[10px] font-semibold text-[#41584b]">Requested investment · {selected.snapshot.investment == null ? "—" : currency(selected.snapshot.currency, selected.snapshot.investment)} · {selected.snapshot.accountingType}</p></div>
              </div>}
              {selected.snapshot.financials && <div className="rounded-lg border border-[#e4eae3] px-3 py-2.5"><span className={label}>Financial assumptions · {selected.snapshot.financials.period}</span><div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[10px] text-[#5b6e62] sm:grid-cols-3"><span>Implementation {currency(selected.snapshot.financials.currency, selected.snapshot.financials.implementationCost)}</span><span>Operating {currency(selected.snapshot.financials.currency, selected.snapshot.financials.operatingCost)}</span><span>Volume {new Intl.NumberFormat("en-GB").format(selected.snapshot.financials.volume)}</span><span>Unit cost {currency(selected.snapshot.financials.currency, selected.snapshot.financials.unitCost)}</span><span>Expected benefit {selected.snapshot.financials.expectedBenefitPct}%</span><span>Cash conversion {selected.snapshot.financials.cashConversionPct}%</span></div></div>}
              <div className="rounded-lg border border-[#e4eae3] px-3 py-2.5"><span className={label}>Investment criteria</span><div className="divide-y divide-[#e9eee8]">{selected.snapshot.criteria.map(item => <div key={item.id} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 py-2 first:pt-0 last:pb-0"><div className="min-w-0 flex-1"><b className="text-[10px] text-[#455a4e]">{item.name}</b><p className="mt-0.5 text-[10px] leading-4 text-[#78877e]">{item.evidence || "No evidence rationale in snapshot."}</p></div><span className="shrink-0 font-mono text-[9px] text-[#688073]">{item.weight}% · {item.score == null ? "unscored" : `${item.score}/100`}</span></div>)}</div></div>
              <div className="rounded-lg border border-[#e4eae3] px-3 py-2.5"><span className={label}>Outcome measures · frozen snapshot</span><div className="divide-y divide-[#e9eee8]">{selected.snapshot.measures.map(measure => <div key={measure.id} className="py-2 first:pt-0 last:pb-0"><div className="flex flex-wrap justify-between gap-2"><b className="text-xs text-[#455a4e]">{measure.kpi}</b><span className="font-mono text-xs text-[#688073]">{measure.baseline}{measure.unit} → {measure.target}{measure.unit}</span></div><p className="mt-0.5 text-xs leading-4 text-[#78877e]">{measure.objective} · {measure.owner} · {measure.period} · due {measure.targetDate}{measure.baselinePeriod ? ` · baseline period ${measure.baselinePeriod}` : ""}</p>{measure.baselineReference && <p className="text-xs text-[#87938a]">Baseline reference: {measure.baselineReference}</p>}<p className="text-xs text-[#87938a]">Formula: {measure.formula}</p></div>)}</div></div>
              <div className="grid gap-2 sm:grid-cols-2"><div className="rounded-lg bg-[#f7f8f4] p-3"><span className={label}>Alternatives & scope</span><p className="text-[10px] leading-4 text-[#68786e]"><b>Alternatives:</b> {selected.snapshot.alternatives}</p><p className="mt-1 text-[10px] leading-4 text-[#68786e]"><b>Scope:</b> {selected.snapshot.scope}</p></div><div className="rounded-lg bg-[#f7f8f4] p-3"><span className={label}>Risks & dependencies</span><p className="text-[10px] leading-4 text-[#68786e]">{selected.snapshot.risksAndMitigations}</p>{selected.snapshot.dependencies && <p className="mt-1 text-[10px] leading-4 text-[#68786e]"><b>Dependencies:</b> {selected.snapshot.dependencies}</p>}</div></div>
              {selected.snapshot.documents.length > 0 && <div className="rounded-lg border border-[#e4eae3] px-3 py-2.5"><span className={label}>Supporting documents</span><div className="flex flex-wrap gap-2">{selected.snapshot.documents.map((doc, index) => <a key={`${doc.url}-${index}`} href={doc.url} target="_blank" rel="noreferrer" className="inline-flex items-start gap-1.5 rounded-md bg-[#f0f4ef] px-2.5 py-2 text-[10px] font-semibold text-[#426c5e] hover:bg-[#e7eee7]"><FileText size={12} className="mt-0.5 shrink-0" /><span>{doc.title}{doc.note && <small className="block font-normal text-[#7c8980]">{doc.note}</small>}</span><ArrowUpRight size={11} /></a>)}</div></div>}
            </div>
            <div className="space-y-3">
              <details className="rounded-lg border border-[#e1e8e0] px-3 py-2.5" open={showHistory} onToggle={event => setShowHistory(event.currentTarget.open)}>
                <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] font-semibold text-[#40564a]"><span className="inline-flex items-center gap-2"><Clock3 size={13} />Workflow history · {(selected.assignments?.length ?? 0) + selected.decisions.length}</span><ChevronDown size={13} /></summary>
                <div className="mt-2 divide-y divide-[#e7ece5]">
                  {selected.assignments?.map(item => <div key={item.id} className="py-2 text-[10px]"><div className="flex flex-wrap justify-between gap-2"><b className="text-[#43594d]">Assigned to {item.recipient} · by {item.sender}</b><span className="text-[#87938a]">{when(item.at)}</span></div><p className="mt-1 leading-4 text-[#718078]">{item.note}</p><span className="text-[9px] text-[#87938a]">Due {when(item.dueAt)}</span></div>)}
                  {selected.decisions.map(item => <div key={item.id} className="py-2 text-[10px]"><div className="flex flex-wrap justify-between gap-2"><b className="capitalize text-[#43594d]">{item.decision} · {item.actor}</b><span className="text-[#87938a]">{when(item.at)}</span></div><p className="mt-1 leading-4 text-[#718078]">{item.reason}</p></div>)}
                  {!selected.assignments?.length && !selected.decisions.length && <p className="py-1 text-[10px] text-[#7c8980]">No assignment or decision history recorded yet.</p>}
                </div>
              </details>
              {record?.decisions.length ? <details className="rounded-lg border border-[#e1e8e0] px-3 py-2.5"><summary className="cursor-pointer text-[10px] font-semibold text-[#40564a]">Case lifecycle decisions · {record.decisions.length}</summary><div className="mt-2 divide-y divide-[#e7ece5]">{record.decisions.map(item => <div key={item.id} className="py-2 text-[10px]"><b className="capitalize">{item.gate}: {item.decision}</b><span className="ml-2 text-[#87938a]">{when(item.at)}</span><p className="mt-1 text-[#718078]">{item.notes}</p></div>)}</div></details> : null}
              {linkedProjectId && <div className="rounded-lg bg-[#f1f5ef] p-3"><span className={label}>Existing linked project</span><p className="text-xs font-semibold text-[#40564a]">{project?.name || linkedProjectId}</p>{project && <p className="mt-1 text-[10px] text-[#78877e]">{project.status} · {project.id}</p>}</div>}
              {(mayDecide || mayAssign || mayResume) ? <div className="rounded-lg border border-[#dbe4dc] bg-[#f8faf6] p-3">
                <div className="mb-3 flex items-center gap-2 text-[11px] font-semibold text-[#40564a]"><ShieldCheck size={14} className="text-[#608477]" />Authorized review controls</div>
                {mayAssign && <div className="mb-3 space-y-2 border-b border-[#e3e9e2] pb-3">
                  <label><span className={label}>Eligible gate reviewer</span><select className={input} value={reviewerId} onChange={e => setReviewerId(e.target.value)}><option value="">Choose reviewer</option>{eligible.map(person => <option key={person.id} value={person.id}>{person.name} · {person.role}</option>)}</select></label>
                  <label><span className={label}>Future due date</span><input className={input} type="datetime-local" min={localDateTime(new Date())} value={dueAt} onChange={e => setDueAt(e.target.value)} /></label>
                  <label><span className={label}>Assignment reason</span><textarea className={input} rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="At least five characters" /></label>
                  <button className={secondary} disabled={busy || !reviewerId || !eligible.some(person => person.id === reviewerId) || !dueAt || Date.parse(dueAt) <= Date.now() || notes.trim().length < 5} onClick={() => onCommand({ type: "assign", caseId: selected.caseId, gate: selected.kind as "sponsor" | "executive" | "investment", reviewerId, dueAt: new Date(dueAt).toISOString(), note: notes.trim() })}><UserRound size={12} /> Assign reviewer</button>
                </div>}
                {(mayDecide || mayResume) && <><label><span className={label}>{mayResume ? "Resume / decision reason" : "Decision rationale · at least 5 characters"}</span><textarea className={input} rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Record the decision rationale" /></label>
                  <div className="mt-2 flex flex-wrap gap-1.5">{mayDecide && (["approve", "return", "defer", "reject"] as Decision[]).map(decision => <button key={decision} className={decision === "approve" ? primary : secondary} disabled={busy || notes.trim().length < 5} onClick={() => submitDecision(decision)}><Check size={12} />{decision === "approve" && selected.kind === "sponsor" ? "Approve for assessment" : decision === "approve" && selected.kind === "executive" ? "Executive approve with comments" : decision === "approve" && selected.kind === "investment" ? "Approve funding" : decision === "reject" && selected.kind === "executive" ? "Reject with comments" : decision[0].toUpperCase() + decision.slice(1)}</button>)}{mayResume && <button className={secondary} disabled={busy || notes.trim().length < 5} onClick={() => onCommand({ type: "resume", reviewId: selected.id, note: notes.trim() })}><RotateCcw size={12} /> Resume review</button>}</div>
                </>}
                <p className="mt-2 text-[9px] leading-4 text-[#819087]">Authority is evaluated against the saved actor ID, exact role and case lifecycle—not display names or public read access.</p>
              </div> : <div className="rounded-lg bg-[#f2f5f1] px-3 py-2.5 text-[10px] leading-4 text-[#75847a]"><ShieldCheck size={12} className="mr-1 inline" />Read-only for this identity or state. A public view does not grant decision authority.</div>}
            </div>
          </div>
        </div>
      </section> : <section className={`${panel} flex min-h-56 flex-col items-center justify-center p-7 text-center`}>
        <div className="rounded-full bg-[#eef3ec] p-3 text-[#638174]"><Clock3 size={18} /></div><h3 className="mt-3 text-sm font-semibold text-[#40564a]">No review selected</h3><p className="mt-1 max-w-sm text-[11px] leading-5 text-[#7d8b82]">Choose a review from the list, or check the business-case inventory for cases not yet routed for review.</p><Link href="/dashboard?tab=business-cases" className="mt-3 text-[11px] font-semibold text-[#426c5e] hover:underline">Open business cases</Link>
      </section>}
    </div>
  </div>;
}
