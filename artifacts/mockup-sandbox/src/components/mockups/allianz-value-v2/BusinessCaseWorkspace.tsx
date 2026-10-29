import { useState } from "react";
import { Bell, ChevronDown, ChevronUp, Command, Gauge, GitBranch, Inbox, Layers, Search, Settings } from "lucide-react";
import { GovernedValueRecord } from "./GovernedValueRecord";
import "./BusinessCaseWorkspace.css";

export function BusinessCaseWorkspace() {
  const [mode, setMode] = useState<"case" | "opportunity">("case");
  const [menuGroup, setMenuGroup] = useState<"value" | "connected" | null>(null);
  const [notice, setNotice] = useState("");
  return <main className="bcw-shell uv2-app">
    <header className="uv2-topbar">
      <div className="uv2-brand-lockup"><div className="uv2-brand-mark"><span /></div><div><strong>Allianz Value</strong><small>Value Office</small></div></div>
      <div className="uv2-topbar-context"><span>Portfolio workbench</span><ChevronDown size={14} /></div>
      <label className="uv2-command-trigger"><Search size={16} aria-hidden="true" /><input aria-label="Search records or workspaces" placeholder="Search records, open a workspace, or run an action" /><kbd><Command size={12} /> K</kbd></label>
      <button className="uv2-inbox-trigger" onClick={() => setNotice("Action Inbox is a local preview. Review activity is shown within the record.")} type="button"><Inbox size={16} /><span>Action Inbox</span></button>
      <button className="uv2-top-icon" aria-label="Notifications" onClick={() => setNotice("No source notifications are provided.")} type="button"><Bell size={17} /></button>
      <button className="uv2-avatar" aria-label="Preview account" onClick={() => setNotice("Value Office preview session. No authenticated identity.")} type="button">VO</button>
    </header>
    {notice && <div className="bcw-shell-popover" role="status"><strong>Preview</strong><span>{notice}</span><button type="button" onClick={() => setNotice("")}>Dismiss</button></div>}
    <div className="bcw-page"><GovernedValueRecord mode={mode} /></div>
    <nav className="uv2-bottom-menu" aria-label="Unified Workbench navigation">
      {menuGroup && <div className="uv2-bottom-panel">
        <div className="uv2-bottom-section"><button className="uv2-bottom-section-head" aria-expanded={menuGroup === "value"} onClick={() => setMenuGroup(menuGroup === "value" ? null : "value")} type="button"><span><Layers size={16} />Value Realization</span>{menuGroup === "value" ? <ChevronDown size={15} /> : <ChevronUp size={15} />}</button>
          {menuGroup === "value" && <div className="uv2-bottom-section-items"><button type="button" onClick={() => setNotice("Portfolio overview is outside this record workspace.")}>Value Realization Overview</button><button className={mode === "opportunity" ? "is-active" : ""} type="button" onClick={() => { setMode("opportunity"); setMenuGroup(null); }}>Opportunities</button><button className={mode === "case" ? "is-active" : ""} aria-current={mode === "case" ? "page" : undefined} type="button" onClick={() => { setMode("case"); setMenuGroup(null); }}>Business / Investment Cases</button><button type="button" onClick={() => setNotice("Portfolio exploration is outside this record workspace.")}>Explore Portfolio</button></div>}
        </div>
        <div className="uv2-bottom-section"><button className="uv2-bottom-section-head" aria-expanded={menuGroup === "connected"} onClick={() => setMenuGroup(menuGroup === "connected" ? null : "connected")} type="button"><span><GitBranch size={16} />Connected work</span>{menuGroup === "connected" ? <ChevronDown size={15} /> : <ChevronUp size={14} />}</button>
          {menuGroup === "connected" && <div className="uv2-bottom-section-items">{["Projects", "KPIs", "Program Management", "Skills Library"].map((item) => <button key={item} type="button" onClick={() => setNotice(`${item} is outside this record preview.`)}>{item}</button>)}</div>}
        </div>
      </div>}
      <div className="uv2-bottom-bar">
        <button className="uv2-bottom-item" onClick={() => setNotice("Portfolio overview is outside this record workspace.")} type="button"><Gauge size={17} /><span>Overview</span></button>
        <button className="uv2-bottom-item is-active" aria-expanded={menuGroup === "value"} onClick={() => setMenuGroup(menuGroup === "value" ? null : "value")} type="button"><Layers size={17} /><span>Value Realization</span>{menuGroup === "value" ? <ChevronDown size={14} /> : <ChevronUp size={14} />}</button>
        <button className="uv2-bottom-item" aria-expanded={menuGroup === "connected"} onClick={() => setMenuGroup(menuGroup === "connected" ? null : "connected")} type="button"><GitBranch size={17} /><span>Connected work</span>{menuGroup === "connected" ? <ChevronDown size={14} /> : <ChevronUp size={14} />}</button>
        <span className="uv2-bottom-spacer" />
        <button className="uv2-bottom-item" onClick={() => setNotice("Review queue is local preview only.")} type="button"><Inbox size={17} /><span>Action Inbox</span></button>
        <button className="uv2-bottom-item" onClick={() => setNotice("Settings are outside this record preview.")} type="button"><Settings size={17} /><span>Settings</span></button>
      </div>
    </nav>
  </main>;
}
