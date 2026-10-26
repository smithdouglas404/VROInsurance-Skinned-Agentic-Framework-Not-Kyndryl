// Generates two navigation-layout proposals for the Unified Workbench from a type-scale copy:
//   B — bottom menu bar whose groups open upward as an accordion panel
//   C — navigation moved into the top bar, with a dropdown for Value Realization
// The left navigation column is removed in both so the middle section gets the width.
// Usage: node scripts/v2-layout-variants.mjs <sourceDir> <outDirB> <outDirC>
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const [src, outB, outC] = process.argv.slice(2);
const tsx = readFileSync(`${src}/UniversalValueWorkspaceV2.tsx`, "utf8");
const css = readFileSync(`${src}/UniversalValueWorkspaceV2.css`, "utf8");

function cut(text, startMarker, endMarker) {
  const start = text.indexOf(startMarker);
  const end = text.indexOf(endMarker, start) + endMarker.length;
  if (start < 0 || end < endMarker.length) throw new Error(`marker not found: ${startMarker}`);
  return [text.slice(0, start), text.slice(end)];
}

const STATE_ANCHOR = "  const [valueNavOpen, setValueNavOpen] = useState(true);";
const addState = (t) => t.replace(STATE_ANCHOR, `${STATE_ANCHOR}\n  const [menuGroup, setMenuGroup] = useState<null | "value" | "connected">(null);\n  const go = (id: string, stage: StageId) => { setMenuGroup(null); selectNavigation(id, stage); };`);
const removeRail = (t) => { const [a, b] = cut(t, `        <nav className="uv2-nav-rail"`, "        </nav>\n\n"); return a + b; };

const valueItems = `([
              ["overview", "measure", "Value Realization Overview"],
              ["opportunities", "discover", "Opportunities"],
              ["cases", "plan", "Business / Investment Cases"],
              ["explore", "measure", "Explore Portfolio"],
            ] as const)`;
const connectedItems = `([
              ["projects", "execute", "Projects", <FolderKanban size={16} />],
              ["kpis", "measure", "KPIs", <Target size={16} />],
              ["program", "execute", "Program Management", <BriefcaseBusiness size={16} />],
              ["skills", "optimize", "Skills Library", <Sparkles size={16} />],
            ] as const)`;
const valueActive = `["opportunities", "cases", "explore"].includes(activeNav)`;
const connectedActive = `["projects", "kpis", "program", "skills"].includes(activeNav)`;

// The rail's inbox badge may be a literal (design sample) or a live-data expression (app).
const inboxBadge = tsx.match(/uv2-nav-inbox[^\n]*?<span>Action Inbox<\/span><b>(.*?)<\/b>/)?.[1];
if (!inboxBadge) throw new Error("inbox badge not found");

// ---------- Variant B: bottom accordion menu ----------
let b = removeRail(addState(tsx));
const bottomMenu = `
      <nav className="uv2-bottom-menu" aria-label="Unified Workbench navigation">
        {menuGroup && <div className="uv2-bottom-panel">
          <div className="uv2-bottom-section">
            <button className="uv2-bottom-section-head" aria-expanded={menuGroup === "value"} onClick={() => setMenuGroup("value")} type="button"><span><Layers size={16} />Value Realization</span>{menuGroup === "value" ? <ChevronDown size={15} /> : <ChevronUp size={15} />}</button>
            {menuGroup === "value" && <div className="uv2-bottom-section-items">
              {${valueItems}.map(([id, stage, label]) => <button key={label} className={activeNav === id ? "is-active" : ""} onClick={() => go(id, stage)} type="button">{label}</button>)}
            </div>}
          </div>
          <div className="uv2-bottom-section">
            <button className="uv2-bottom-section-head" aria-expanded={menuGroup === "connected"} onClick={() => setMenuGroup("connected")} type="button"><span><GitBranch size={16} />Connected work</span>{menuGroup === "connected" ? <ChevronDown size={15} /> : <ChevronUp size={15} />}</button>
            {menuGroup === "connected" && <div className="uv2-bottom-section-items">
              {${connectedItems}.map(([id, stage, label, icon]) => <button key={label} className={activeNav === id ? "is-active" : ""} onClick={() => go(id, stage)} type="button">{icon}{label}</button>)}
            </div>}
          </div>
        </div>}
        <div className="uv2-bottom-bar">
          <button className={\`uv2-bottom-item \${activeNav === "overview" ? "is-active" : ""}\`} onClick={() => go("overview", "measure")} type="button"><Gauge size={17} /><span>Overview</span></button>
          <button className={\`uv2-bottom-item \${${valueActive} ? "is-active" : ""}\`} aria-expanded={menuGroup === "value"} onClick={() => setMenuGroup((g) => g === "value" ? null : "value")} type="button"><Layers size={17} /><span>Value Realization</span>{menuGroup === "value" ? <ChevronDown size={14} /> : <ChevronUp size={14} />}</button>
          <button className={\`uv2-bottom-item \${${connectedActive} ? "is-active" : ""}\`} aria-expanded={menuGroup === "connected"} onClick={() => setMenuGroup((g) => g === "connected" ? null : "connected")} type="button"><GitBranch size={17} /><span>Connected work</span>{menuGroup === "connected" ? <ChevronDown size={14} /> : <ChevronUp size={14} />}</button>
          <span className="uv2-bottom-spacer" />
          <button className={\`uv2-bottom-item \${activeNav === "inbox" ? "is-active" : ""}\`} onClick={() => { setMenuGroup(null); setActiveNav("inbox"); setInboxMode("approvals"); }} type="button"><Inbox size={17} /><span>Action Inbox</span><b>${inboxBadge}</b></button>
          <button className="uv2-bottom-item" onClick={() => notify("Workspace settings are part of the shared application shell.")} type="button"><Settings size={17} /><span>Settings</span></button>
        </div>
      </nav>`;
{
  const agentAt = b.indexOf(`<aside className="uv2-agent-dock">`);
  const close = b.indexOf("\n      </div>\n", agentAt) + "\n      </div>".length;
  b = b.slice(0, close) + "\n" + bottomMenu + b.slice(close);
}
const cssB = css + `

/* Layout option B — bottom accordion menu replaces the left navigation column */
.uv2-app { grid-template-columns: minmax(0, 1fr); grid-template-rows: 64px minmax(0, 1fr) 52px; position: relative; }
.uv2-workspace { grid-template-columns: 252px minmax(520px, 1fr) 296px; padding-bottom: 0; }
.uv2-bottom-menu { position: relative; z-index: 20; }
.uv2-bottom-bar { display: flex; height: 100%; align-items: center; gap: 4px; margin: 0 8px; padding: 0 8px; border: 1px solid var(--uv2-line); border-bottom: 0; border-radius: 8px 8px 0 0; background: var(--uv2-surface); }
.uv2-bottom-spacer { flex: 1; }
.uv2-bottom-item { position: relative; display: inline-flex; min-height: 38px; align-items: center; gap: 7px; padding: 0 12px; border: 0; border-radius: 6px; color: #385a70; background: transparent; font-size: 13px; font-weight: 700; white-space: nowrap; }
.uv2-bottom-item:hover { background: #edf4f8; }
.uv2-bottom-item.is-active { color: #1f628c; background: #e8f2f7; box-shadow: inset 0 -2px #2779a4; }
.uv2-bottom-item b { display: grid; min-width: 18px; height: 18px; place-items: center; padding: 0 5px; border-radius: 9px; color: #fff; background: var(--uv2-red); font-size: 10px; }
.uv2-bottom-panel { position: absolute; bottom: calc(100% + 6px); left: 8px; display: grid; width: 340px; gap: 2px; padding: 8px; border: 1px solid var(--uv2-line); border-radius: 8px; background: #fff; box-shadow: 0 -8px 28px rgba(28, 61, 87, .14); }
.uv2-bottom-section + .uv2-bottom-section { border-top: 1px solid var(--uv2-line-2); padding-top: 2px; }
.uv2-bottom-section-head { display: flex; width: 100%; min-height: 38px; align-items: center; justify-content: space-between; padding: 0 10px; border: 0; border-radius: 6px; color: #385a70; background: transparent; font-size: 13px; font-weight: 740; }
.uv2-bottom-section-head > span { display: flex; align-items: center; gap: 8px; }
.uv2-bottom-section-head:hover { background: #edf4f8; }
.uv2-bottom-section-items { display: grid; gap: 2px; margin: 0 0 6px 18px; padding-left: 10px; border-left: 1px solid #cfdee5; }
.uv2-bottom-section-items button { display: flex; min-height: 34px; align-items: center; gap: 8px; padding: 0 10px; border: 0; border-radius: 5px; color: #4f6a78; background: transparent; font-size: 13px; text-align: left; }
.uv2-bottom-section-items button:hover, .uv2-bottom-section-items button.is-active { color: #1f628c; background: #e8f2f7; }
@media (max-width: 1370px) { .uv2-workspace { grid-template-columns: 244px minmax(480px, 1fr) 264px; } }
@media (max-width: 1120px) { .uv2-workspace { grid-template-columns: 232px minmax(0, 1fr); } }
@media (max-width: 800px) {
  .uv2-app { grid-template-rows: 58px auto; }
  .uv2-bottom-menu { position: sticky; bottom: 0; }
  .uv2-bottom-bar { height: 56px; margin: 0; overflow-x: auto; border-radius: 0; }
  .uv2-bottom-item { flex: 1 1 0; min-width: 0; flex-direction: column; justify-content: center; gap: 2px; min-height: 48px; padding: 0 3px; font-size: 10px; line-height: 1.15; text-align: center; white-space: normal; }
  .uv2-bottom-item b { position: absolute; top: 2px; right: 6px; }
  .uv2-bottom-item > svg + span + svg { display: none; }
  .uv2-bottom-spacer { display: none; }
  .uv2-bottom-panel { position: fixed; bottom: 62px; left: 8px; right: 8px; width: auto; }
}
`;

// ---------- Variant C: top-bar menu ----------
let c = removeRail(addState(tsx));
const topNav = `<nav className="uv2-topnav" aria-label="Unified Workbench navigation">
          <button className={\`uv2-topnav-item \${activeNav === "overview" ? "is-active" : ""}\`} onClick={() => go("overview", "measure")} type="button"><Gauge size={16} />Overview</button>
          <div className="uv2-topnav-group">
            <button className={\`uv2-topnav-item \${${valueActive} ? "is-active" : ""}\`} aria-expanded={menuGroup === "value"} onClick={() => setMenuGroup((g) => g === "value" ? null : "value")} type="button"><Layers size={16} />Value Realization<ChevronDown size={14} /></button>
            {menuGroup === "value" && <div className="uv2-topnav-menu">
              {${valueItems}.map(([id, stage, label]) => <button key={label} className={activeNav === id ? "is-active" : ""} onClick={() => go(id, stage)} type="button">{label}</button>)}
            </div>}
          </div>
          {${connectedItems}.map(([id, stage, label, icon]) => <button key={label} className={\`uv2-topnav-item \${activeNav === id ? "is-active" : ""}\`} onClick={() => go(id, stage)} type="button">{icon}{label}</button>)}
        </nav>`;
c = c.replace(`<div className="uv2-topbar-context"><span>Portfolio workbench</span><ChevronDown size={14} /></div>`, topNav);
c = c.replace(`<button className="uv2-top-icon" aria-label="Notifications"`, `<button className="uv2-top-icon" aria-label="Settings" onClick={() => notify("Workspace settings are part of the shared application shell.")} type="button"><Settings size={17} /></button>\n        <button className="uv2-top-icon" aria-label="Notifications"`);
if (!c.includes("uv2-topnav")) throw new Error("top nav not inserted");
const cssC = css + `

/* Layout option C — navigation moves into the top bar; the left column is removed */
.uv2-topbar { grid-template-columns: 172px auto minmax(140px, 1fr) auto 38px 38px 38px; gap: 8px; }
.uv2-command-trigger kbd { display: none; }
.uv2-topnav { display: flex; min-width: 0; align-items: center; gap: 2px; }
.uv2-topnav-group { position: relative; }
.uv2-topnav-item { display: inline-flex; min-height: 38px; align-items: center; gap: 5px; padding: 0 8px; border: 0; border-radius: 6px; color: #385a70; background: transparent; font-size: 13px; font-weight: 700; white-space: nowrap; }
.uv2-topnav-item:hover { background: #edf4f8; }
.uv2-topnav-item.is-active { color: #1f628c; background: #e8f2f7; box-shadow: inset 0 -2px #2779a4; }
.uv2-topnav-menu { position: absolute; z-index: 30; top: calc(100% + 6px); left: 0; display: grid; width: 260px; gap: 2px; padding: 6px; border: 1px solid var(--uv2-line); border-radius: 8px; background: #fff; box-shadow: 0 10px 28px rgba(28, 61, 87, .14); }
.uv2-topnav-menu button { min-height: 34px; padding: 0 10px; border: 0; border-radius: 5px; color: #4f6a78; background: transparent; font-size: 13px; text-align: left; }
.uv2-topnav-menu button:hover, .uv2-topnav-menu button.is-active { color: #1f628c; background: #e8f2f7; }
.uv2-command-trigger > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.uv2-workspace { grid-template-columns: 252px minmax(520px, 1fr) 296px; }
@media (max-width: 1370px) {
  .uv2-workspace { grid-template-columns: 244px minmax(480px, 1fr) 264px; }
  .uv2-topbar { grid-template-columns: 150px auto minmax(44px, 1fr) auto 34px 34px 34px; }
  .uv2-topnav-item { padding: 0 7px; }
  .uv2-topnav-item > svg:first-child { display: none; }
  .uv2-command-trigger > span, .uv2-command-trigger kbd { display: none; }
}
@media (max-width: 1120px) { .uv2-workspace { grid-template-columns: 232px minmax(0, 1fr); } }
@media (max-width: 800px) {
  .uv2-app { grid-template-rows: auto auto; }
  .uv2-topbar { grid-template-columns: 146px minmax(0, 1fr) 34px; padding-bottom: 6px; }
  .uv2-topnav { grid-column: 1 / -1; grid-row: 2; overflow-x: auto; }
  .uv2-topnav-item > svg:first-child { display: inline; }
}
`;

for (const [dir, t, s] of [[outB, b, cssB], [outC, c, cssC]]) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/UniversalValueWorkspaceV2.tsx`, t);
  writeFileSync(`${dir}/UniversalValueWorkspaceV2.css`, s);
}
console.log("wrote", outB, outC);
