import { useState } from "react";
import {
  Activity,
  ArrowUpRight,
  Bell,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  ClipboardList,
  Command,
  FileCheck2,
  FileText,
  Gauge,
  GitBranch,
  Inbox,
  Info,
  Layers,
  Landmark,
  Link2,
  Search,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import "./BusinessCaseWorkspace.css";

type Section = "Investment" | "Go / No-Go" | "Stakeholders" | "Pipeline" | "AI Insights" | "AIOps";

const coreSections: { name: Section; icon: typeof FileText }[] = [
  { name: "Investment", icon: Landmark },
  { name: "Go / No-Go", icon: ShieldCheck },
  { name: "Stakeholders", icon: Users },
];

const optionalSections: Section[] = ["Pipeline", "AI Insights", "AIOps"];

function Unavailable({ children }: { children: string }) {
  return <span className="bcw-unavailable"><Info size={13} aria-hidden="true" />{children}</span>;
}

function SectionContent({ section }: { section: Section }) {
  if (section === "Investment") {
    return (
      <div className="bcw-content-grid">
        <section className="bcw-panel bcw-financial-panel" aria-labelledby="investment-title">
          <div className="bcw-panel-heading">
            <div><span className="bcw-eyebrow">CAPITAL & VALUE</span><h2 id="investment-title">Investment record</h2></div>
            <span className="bcw-readonly">Read-only record</span>
          </div>
          <div className="bcw-value-feature">
            <div className="bcw-value-orbit" aria-hidden="true"><Landmark size={20} /></div>
            <div>
              <span className="bcw-eyebrow">LINKED RECORD VALUE</span>
              <strong>€15.0M</strong>
              <p>Existing linked-record value from the Opportunity / Project sample. It is not a Finance-validated realized value.</p>
            </div>
            <span className="bcw-value-tag">Source-linked</span>
          </div>
          <div className="bcw-metric-grid">
            <div className="bcw-metric"><span>NPV · planning</span><Unavailable>Not supplied</Unavailable></div>
            <div className="bcw-metric"><span>ROI · planning</span><Unavailable>Not supplied</Unavailable></div>
            <div className="bcw-metric"><span>Payback period</span><Unavailable>Not supplied</Unavailable></div>
          </div>
          <div className="bcw-breakdown">
            <div className="bcw-breakdown-title"><h3>Investment composition</h3><span>Source detail unavailable</span></div>
            <div className="bcw-breakdown-row"><span>Implementation &amp; change</span><Unavailable>Not recorded</Unavailable></div>
            <div className="bcw-breakdown-row"><span>Annual operating cost</span><Unavailable>Not recorded</Unavailable></div>
            <div className="bcw-breakdown-row"><span>Benefit timing &amp; assumptions</span><Unavailable>Not recorded</Unavailable></div>
          </div>
          <div className="bcw-provenance">
            <Info size={15} aria-hidden="true" />
            <p><strong>Provenance note</strong> — The named funding decision history was not carried forward. The linked €15.0M is shown with its source meaning only; it does not establish an approved plan or realized benefit.</p>
          </div>
        </section>
        <aside className="bcw-side-stack">
          <section className="bcw-panel bcw-distinction" aria-labelledby="value-types-title">
            <span className="bcw-eyebrow">VALUE GOVERNANCE</span>
            <h2 id="value-types-title">Keep value states distinct</h2>
            <div className="bcw-value-state">
              <span className="bcw-state-mark bcw-state-mark--forecast">F</span>
              <div><strong>Forecast</strong><small>Not supplied for this record</small></div>
              <Unavailable>Unavailable</Unavailable>
            </div>
            <div className="bcw-value-state">
              <span className="bcw-state-mark bcw-state-mark--plan">P</span>
              <div><strong>Approved plan</strong><small>Not established by linked status</small></div>
              <Unavailable>Not recorded</Unavailable>
            </div>
            <div className="bcw-value-state">
              <span className="bcw-state-mark bcw-state-mark--actual">R</span>
              <div><strong>Finance-validated realized</strong><small>Requires finance validation</small></div>
              <Unavailable>Not recorded</Unavailable>
            </div>
          </section>
          <section className="bcw-panel bcw-linked-panel" aria-labelledby="linked-records-title">
            <div className="bcw-panel-heading"><div><span className="bcw-eyebrow">RECORD CONTEXT</span><h2 id="linked-records-title">Linked records</h2></div><Link2 size={17} /></div>
            <div className="bcw-linked-record">
              <span className="bcw-linked-icon"><FileText size={16} /></span>
              <div className="bcw-linked-copy"><small>OPPORTUNITY</small><strong>opp-climate-alerts</strong><span>GO baseline</span></div>
              <ArrowUpRight size={15} aria-hidden="true" />
            </div>
            <div className="bcw-link-connector" aria-hidden="true" />
            <div className="bcw-linked-record">
              <span className="bcw-linked-icon bcw-linked-icon--project"><BriefcaseBusiness size={16} /></span>
              <div className="bcw-linked-copy"><small>PROJECT</small><strong>pr-climate-alerts</strong><span>On Track</span></div>
              <ArrowUpRight size={15} aria-hidden="true" />
            </div>
            <div className="bcw-owner"><span>Project owner</span><strong>Customer Risk Prevention</strong></div>
            <p className="bcw-context-note">Related records are context only. Their details and workflows remain in their own workspaces.</p>
          </section>
        </aside>
      </div>
    );
  }

  if (section === "Go / No-Go") {
    return (
      <div className="bcw-review-layout">
        <section className="bcw-panel" aria-labelledby="criteria-title">
          <div className="bcw-panel-heading"><div><span className="bcw-eyebrow">HUMAN DECISION</span><h2 id="criteria-title">Go / No-Go assessment</h2></div><span className="bcw-status bcw-status--quiet">Not assessed</span></div>
          <p className="bcw-panel-lede">No scores or supporting evidence are present in this sample. Assessment and funding decisions remain with authorized reviewers.</p>
          {[
            ["Strategic fit & investment objective", "Score and evidence not supplied"],
            ["Financial case & total cost", "Score and evidence not supplied"],
            ["Customer and resilience outcomes", "Score and evidence not supplied"],
          ].map(([title, detail], index) => (
            <div className="bcw-criterion" key={title}>
              <span className="bcw-criterion-number">0{index + 1}</span>
              <div><strong>{title}</strong><small>{detail}</small></div>
              <Unavailable>Not assessed</Unavailable>
            </div>
          ))}
          <div className="bcw-human-gate">
            <ShieldCheck size={18} aria-hidden="true" />
            <div><strong>Funding approval is a separate human gate</strong><p>“Approved baseline” is a linked Business Case status, not evidence of a named funding decision. No live decision is represented here.</p></div>
          </div>
        </section>
        <aside className="bcw-panel bcw-gate-panel">
          <span className="bcw-gate-illustration"><FileCheck2 size={20} /></span>
          <span className="bcw-eyebrow">DECISION CONTROL</span>
          <h2>No decision action available</h2>
          <p>This preview is a read-only record. It does not submit, approve, reject, or alter case data.</p>
          <div className="bcw-gate-line"><span>01</span><div><strong>Evidence review</strong><small>Reviewer evidence not recorded</small></div></div>
          <div className="bcw-gate-line"><span>02</span><div><strong>Named funding decision</strong><small>History not carried forward</small></div></div>
          <div className="bcw-gate-line"><span>03</span><div><strong>Human authorization</strong><small>Must remain explicit</small></div></div>
          <div className="bcw-inline-note"><CircleAlert size={14} /> No simulated approval controls</div>
        </aside>
      </div>
    );
  }

  if (section === "Stakeholders") {
    return (
      <section className="bcw-panel bcw-stakeholder-panel" aria-labelledby="stakeholders-title">
        <div className="bcw-panel-heading"><div><span className="bcw-eyebrow">OWNERSHIP & REVIEW</span><h2 id="stakeholders-title">Stakeholder decisions</h2></div><Users size={18} /></div>
        <p className="bcw-panel-lede">Case-level stakeholder identities and decisions were not supplied. The linked Project owner is shown separately as project ownership, not as a case sponsor or approver.</p>
        <div className="bcw-stakeholder-table" role="table" aria-label="Business Case stakeholder decision records">
          <div className="bcw-stakeholder-header" role="row"><span role="columnheader">Review role</span><span role="columnheader">Named reviewer</span><span role="columnheader">Decision record</span></div>
          {["Business sponsor", "Finance approver", "Business segment reviewer"].map((role, index) => (
            <div className="bcw-stakeholder-row" role="row" key={role}>
              <span className="bcw-stakeholder-role"><i>{String(index + 1).padStart(2, "0")}</i><strong>{role}</strong></span>
              <span role="cell"><Unavailable>Not supplied</Unavailable></span>
              <span role="cell"><span className="bcw-decision-pill">Not recorded</span></span>
            </div>
          ))}
        </div>
        <div className="bcw-stakeholder-foot"><Info size={14} /> No named sponsor, finance approver, or case-level stakeholder decisions are inferred.</div>
      </section>
    );
  }

  const descriptions: Record<"Pipeline" | "AI Insights" | "AIOps", string> = {
    Pipeline: "Pipeline context is optional and no pipeline output is attached to this Business Case.",
    "AI Insights": "No AI-generated insight or evidence is supplied for this record.",
    AIOps: "No operational signal or AIOps output is attached to this record.",
  };
  return (
    <section className="bcw-optional-state">
      <span className="bcw-optional-icon"><Activity size={21} /></span>
      <span className="bcw-eyebrow">OPTIONAL CONTEXT · {section.toUpperCase()}</span>
      <h2>No {section === "AI Insights" ? "insights" : section === "AIOps" ? "operational signals" : "pipeline output"} recorded</h2>
      <p>{descriptions[section as "Pipeline" | "AI Insights" | "AIOps"]}</p>
      <div className="bcw-optional-foot"><Info size={14} /> Optional views do not replace Investment, Go / No-Go, or Stakeholder review.</div>
    </section>
  );
}

export function BusinessCaseWorkspace() {
  const [section, setSection] = useState<Section>("Investment");
  const [menuGroup, setMenuGroup] = useState<"value" | "connected" | null>(null);
  const [shellNotice, setShellNotice] = useState<"inbox" | "notifications" | "account" | "workspace" | null>(null);

  return (
    <main className="bcw-shell uv2-app">
      <header className="uv2-topbar">
        <div className="uv2-brand-lockup">
          <div className="uv2-brand-mark"><span /></div>
          <div><strong>Allianz Value</strong><small>Value Office</small></div>
        </div>
        <div className="uv2-topbar-context"><span>Portfolio workbench</span><ChevronDown size={14} /></div>
        <label className="uv2-command-trigger">
          <Search size={16} aria-hidden="true" />
          <input aria-label="Search records or workspaces" placeholder="Search records, open a workspace, or run an action" />
          <kbd><Command size={12} /> K</kbd>
        </label>
        <button className="uv2-inbox-trigger" onClick={() => setShellNotice(shellNotice === "inbox" ? null : "inbox")} type="button" aria-expanded={shellNotice === "inbox"}><Inbox size={16} /><span>Action Inbox</span></button>
        <button className="uv2-top-icon" aria-label="Notifications" onClick={() => setShellNotice(shellNotice === "notifications" ? null : "notifications")} type="button" aria-expanded={shellNotice === "notifications"}><Bell size={17} /></button>
        <button className="uv2-avatar" aria-label="Open account menu" onClick={() => setShellNotice(shellNotice === "account" ? null : "account")} type="button" aria-expanded={shellNotice === "account"}>VO</button>
      </header>
      {shellNotice && <div className="bcw-shell-popover" role="status">
        <strong>{shellNotice === "inbox" ? "Action Inbox" : shellNotice === "notifications" ? "Notifications" : shellNotice === "account" ? "Value Office account" : "Shared workbench"}</strong>
        <span>{shellNotice === "inbox" ? "No case-level funding decisions are available in this sample." : shellNotice === "notifications" ? "No new notifications." : shellNotice === "account" ? "Signed in as Value Office preview." : "This destination is outside the standalone Business Case record preview."}</span>
        <button type="button" aria-label="Dismiss message" onClick={() => setShellNotice(null)}>Dismiss</button>
      </div>}

      <div className="bcw-page">
        <div className="bcw-record-head">
          <div className="bcw-record-icon"><ClipboardList size={19} /></div>
          <div className="bcw-record-heading">
            <div className="bcw-record-kicker"><span>BUSINESS CASE</span><span className="bcw-dot">/</span><code>bc-climate-alerts</code></div>
            <h1>Climate adaptation customer prevention alerts</h1>
            <p>Improve prevention and customer resilience through earlier, more connected climate-risk servicing.</p>
          </div>
          <span className="bcw-status bcw-status--source">Source status · Approved baseline</span>
        </div>
        <div className="bcw-decision-warning"><CircleAlert size={15} aria-hidden="true" /><span><strong>Funding decision provenance:</strong> named funding decision history was not carried forward. This source status does not confirm current human funding approval.</span></div>

        <section className="bcw-record-facts" aria-label="Business Case record details">
          <div><small>Segment</small><strong>Property &amp; Casualty</strong></div>
          <div><small>Value stream</small><strong>Climate &amp; Resilience Risk Platform</strong></div>
          <div><small>Linked Opportunity</small><strong>opp-climate-alerts <em>GO baseline</em></strong></div>
          <div><small>Linked Project</small><strong>pr-climate-alerts <em>On Track</em></strong></div>
        </section>

        <div className="bcw-workspace-main">
          <div className="bcw-section-toolbar">
            <div><span className="bcw-eyebrow">INVESTMENT DECISION</span><h2>{section}</h2></div>
            <span className="bcw-record-mode"><Check size={13} /> Source-linked · read only</span>
          </div>
          <div className="bcw-tabs-wrap">
            <div className="bcw-tabs-group" role="tablist" aria-label="Core decision sections">
            {coreSections.map(({ name, icon: Icon }) => (
              <button type="button" role="tab" key={name} className={`bcw-tab ${section === name ? "is-active" : ""}`} aria-selected={section === name} aria-controls="bcw-section-panel" onClick={() => setSection(name)}>
                <Icon size={15} aria-hidden="true" /><span>{name}</span>
              </button>
            ))}
            </div>
            <span className="bcw-tab-divider" aria-hidden="true" />
            <div className="bcw-tabs-group bcw-tabs-group--optional" role="tablist" aria-label="Optional context sections">
            {optionalSections.map((name) => (
              <button type="button" role="tab" key={name} className={`bcw-tab bcw-tab--optional ${section === name ? "is-active" : ""}`} aria-selected={section === name} aria-controls="bcw-section-panel" onClick={() => setSection(name)}>
                <Activity size={14} aria-hidden="true" /><span>{name}</span><small>Optional</small>
              </button>
            ))}
            </div>
          </div>
          <div id="bcw-section-panel" role="tabpanel" aria-label={`${section} section`} tabIndex={0}>
            <SectionContent section={section} />
          </div>
        </div>
        <footer className="bcw-footer"><span><Info size={13} /> Sample record preview. No live approval or data change.</span><span>Provenance is shown where source values are available.</span></footer>
      </div>
      <nav className="uv2-bottom-menu" aria-label="Unified Workbench navigation">
        {menuGroup && <div className="uv2-bottom-panel">
          <div className="uv2-bottom-section">
            <button className="uv2-bottom-section-head" aria-expanded={menuGroup === "value"} onClick={() => setMenuGroup(menuGroup === "value" ? null : "value")} type="button"><span><Layers size={16} />Value Realization</span>{menuGroup === "value" ? <ChevronDown size={15} /> : <ChevronUp size={15} />}</button>
            {menuGroup === "value" && <div className="uv2-bottom-section-items">
              <button type="button" onClick={() => setShellNotice("workspace")}>Value Realization Overview</button>
              <button type="button" onClick={() => setShellNotice("workspace")}>Opportunities</button>
              <button className="is-active" aria-current="page" type="button">Business / Investment Cases</button>
              <button type="button" onClick={() => setShellNotice("workspace")}>Explore Portfolio</button>
            </div>}
          </div>
          <div className="uv2-bottom-section">
            <button className="uv2-bottom-section-head" aria-expanded={menuGroup === "connected"} onClick={() => setMenuGroup(menuGroup === "connected" ? null : "connected")} type="button"><span><GitBranch size={16} />Connected work</span>{menuGroup === "connected" ? <ChevronDown size={15} /> : <ChevronUp size={14} />}</button>
            {menuGroup === "connected" && <div className="uv2-bottom-section-items">
              <button type="button" onClick={() => setShellNotice("workspace")}><BriefcaseBusiness size={15} />Projects</button>
              <button type="button" onClick={() => setShellNotice("workspace")}>KPIs</button>
              <button type="button" onClick={() => setShellNotice("workspace")}>Program Management</button>
              <button type="button" onClick={() => setShellNotice("workspace")}>Skills Library</button>
            </div>}
          </div>
        </div>}
        <div className="uv2-bottom-bar">
          <button className="uv2-bottom-item" onClick={() => setShellNotice("workspace")} type="button"><Gauge size={17} /><span>Overview</span></button>
          <button className="uv2-bottom-item is-active" aria-expanded={menuGroup === "value"} onClick={() => setMenuGroup(menuGroup === "value" ? null : "value")} type="button"><Layers size={17} /><span>Value Realization</span>{menuGroup === "value" ? <ChevronDown size={14} /> : <ChevronUp size={14} />}</button>
          <button className="uv2-bottom-item" aria-expanded={menuGroup === "connected"} onClick={() => setMenuGroup(menuGroup === "connected" ? null : "connected")} type="button"><GitBranch size={17} /><span>Connected work</span>{menuGroup === "connected" ? <ChevronDown size={14} /> : <ChevronUp size={14} />}</button>
          <span className="uv2-bottom-spacer" />
          <button className="uv2-bottom-item" onClick={() => setShellNotice(shellNotice === "inbox" ? null : "inbox")} type="button"><Inbox size={17} /><span>Action Inbox</span></button>
          <button className="uv2-bottom-item" onClick={() => setShellNotice(shellNotice === "workspace" ? null : "workspace")} type="button"><Settings size={17} /><span>Settings</span></button>
        </div>
      </nav>
    </main>
  );
}
