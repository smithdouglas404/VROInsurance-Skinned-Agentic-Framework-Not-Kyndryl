import { useState } from "react";
import type { ReactNode } from "react";
import { Activity, ArrowRight, Bell, Eye } from "lucide-react";

export type ApprovalWorkItem = {
  id: string;
  title: string;
  recordType: "Opportunity" | "Business Case" | "Project";
  status: string;
  routeLabel: string;
  reason: string;
  context: string;
  open: () => void;
  reviewPanel?: ReactNode;
};
export type OversightEntry = {
  id: string;
  title: string;
  recordType: "Opportunity" | "Business Case" | "Project";
  status: string;
  source: string;
  timestamp?: string;
  detail: string;
  open: () => void;
  evidencePanel?: ReactNode;
};
type Props = {
  approvalItems: ApprovalWorkItem[];
  oversightItems: OversightEntry[];
  notificationCenter: () => void;
};
type Tab = "Approval" | "Oversight";

export function ActionInbox({ approvalItems, oversightItems, notificationCenter }: Props) {
  const [tab, setTab] = useState<Tab>("Approval");
  return <>
    <div className="aj-headrow"><div><div className="aj-kicker">Human review · one local work queue</div><h1 className="aj-title">Action Inbox</h1><p className="aj-subtitle">Opportunity and Business Case decisions share one queue with project-level agent recommendations and oversight history.</p></div><span className="aj-pill">{approvalItems.length} awaiting a human decision</span></div>
    <div className="aj-tabs" role="tablist" aria-label="Action Inbox tabs">{(["Approval", "Oversight"] as const).map(value => <button key={value} role="tab" aria-selected={tab === value} onClick={() => setTab(value)}>{value}{value === "Approval" ? ` · ${approvalItems.length}` : ` · ${oversightItems.length}`}</button>)}</div>
    {tab === "Approval" ? <section className="aj-card">
      <div className="aj-section-top"><h2 className="aj-section-title">Needs a human decision</h2><span className="aj-label">Open the existing decision flow</span></div>
      {approvalItems.length ? approvalItems.map(item => <article className="aj-review-queue-item" key={item.id}>
        <div className="aj-review-queue-mark"><Activity size={16} /></div>
        <div className="aj-review-queue-main"><div className="aj-review-queue-title"><span className="aj-label">{item.recordType} · {item.routeLabel}</span><span className="aj-pill aj-pill-gold">{item.status}</span></div><h3>{item.title}</h3><p>{item.reason}</p><small>{item.context}</small>{item.reviewPanel}</div>
        <button className="aj-btn" onClick={item.open}>Open review <ArrowRight /></button>
      </article>) : <div className="aj-empty"><div className="aj-review-queue-mark"><Activity size={16} /></div><h3>No approval items in the current record states</h3><p>Assessment / HOLD Opportunities and Executive / CFO review Business Cases will appear here when those records are waiting.</p><button className="aj-link" onClick={notificationCenter}>Open Notification Center <Bell size={12} /></button></div>}
    </section> : <>
       <div className="aj-notice">Oversight retains local record history, rule-guided prototype findings and human decisions. It does not represent a live AI provider run or persistent backend execution log.</div>
      <section className="aj-card" style={{ marginTop: 14 }}><div className="aj-section-top"><h2 className="aj-section-title">Recorded local history</h2><span className="aj-label">{oversightItems.length} record entries</span></div>
         {oversightItems.length ? oversightItems.map(item => <article className="aj-oversight-entry" key={item.id}><div className="aj-oversight-icon"><Eye size={14} /></div><div><div className="aj-oversight-heading"><b>{item.title}</b><span className="aj-pill">{item.status}</span></div><p>{item.detail}</p><small>{item.recordType} · {item.source}{item.timestamp ? ` · ${item.timestamp}` : ""}</small>{item.evidencePanel}<button className="aj-link" onClick={item.open}>Open record <ArrowRight size={12} /></button></div></article>) : <div className="aj-empty">No local record history is available yet.</div>}
      </section>
       <section className="aj-card aj-agent-boundary" style={{ marginTop: 14 }}><div className="aj-label">Agent execution & write policy</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>Prototype write boundary</h2><p>Local rule-guided findings and their human decisions appear in this history. Approval may add the proposed follow-up to the linked project; rejection applies no follow-up. The prototype does not call a live agent/provider or persist these events to a backend.</p><p>Editing catalog descriptions does not reconfigure the hardcoded materiality threshold or execute a new policy version.</p><button className="aj-link" onClick={notificationCenter}>Open Notification Center <Bell size={12} /></button></section>
    </>}
  </>;
}
