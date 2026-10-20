import { useMemo, useState } from "react";
import { BookOpen, ChevronRight, FileCode2, History, Search, ShieldCheck } from "lucide-react";
import type { ValueSkill } from "@shared/valueOperations";
import "./allianz-value-workspace.css";

type Usage = { id: string; name: string; versionIds: string[] };
type Props = {
  skills: ValueSkill[];
  activeVersions: Record<string, string>;
  usage: Usage[];
  canEdit: boolean;
  onOpenCase: (id: string) => void;
  onDraftRevision: (skill: ValueSkill) => void;
};

/** UI graduation only: every version, rule and usage link comes from the saved repository. */
export function GovernedSkillsCatalog({ skills, activeVersions, usage, canEdit, onOpenCase, onDraftRevision }: Props) {
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<"business" | "technical" | "history">("business");
  const [consoleOpen, setConsoleOpen] = useState(false);
  const selected = skills.find(skill => skill.id === selectedId) || skills.find(skill => activeVersions[skill.skillId] === skill.id) || skills[0];
  const visible = useMemo(() => skills.filter(skill => activeVersions[skill.skillId] === skill.id || !activeVersions[skill.skillId])
    .filter(skill => `${skill.name} ${skill.description} ${skill.triggers.join(" ")}`.toLowerCase().includes(search.toLowerCase())), [skills, activeVersions, search]);
  const selectedUsage = usage.filter(item => selected && item.versionIds.includes(selected.id));
  return <section className="av-skill-catalog allianz-value-workspace" data-console-open={consoleOpen} data-testid="governed-skills-catalog">
    <header className="av-heading"><div><p className="av-eyebrow">Allianz Group · Agent capabilities</p><h1>Skills Library</h1><p>Inspect the expertise, rules and saved versions used across the value lifecycle.</p></div><button className="av-button" onClick={() => setConsoleOpen(value => !value)} aria-expanded={consoleOpen}><ShieldCheck size={16} />{consoleOpen ? "Hide governance console" : "Governance & publishing"}</button></header>
    <div className="av-catalog-summary"><span><b>{new Set(skills.map(skill => skill.skillId)).size}</b> skills</span><span><b>{skills.length}</b> saved versions</span><span><b>{usage.filter(item => item.versionIds.length).length}</b> linked cases</span></div>
    <label className="av-catalog-search"><Search size={17} /><span className="sr-only">Search skills</span><input aria-label="Search skills" placeholder="Search by skill, purpose or trigger…" value={search} onChange={event => setSearch(event.target.value)} /></label>
    <div className="av-catalog-layout">
      <div className="av-catalog-cards" aria-label="Skills catalog">
        {visible.map(skill => <button key={skill.id} className="av-catalog-card" aria-pressed={selected?.id === skill.id} onClick={() => { setSelectedId(skill.id); setTab("business"); }}>
          <span className="av-catalog-kicker"><BookOpen size={15} />{skill.skillId} · v{skill.version}</span>
          <h2>{skill.name}</h2><p>{skill.description}</p>
          <span className="av-catalog-tags">{skill.triggers.map(trigger => <span key={trigger}>{trigger}</span>)}</span>
          <span className="av-catalog-link">Inspect skill <ChevronRight size={14} /></span>
        </button>)}
        {!visible.length && <p>No skills match this search.</p>}
      </div>
      {selected && <article className="av-catalog-detail">
        <header><span className="av-eyebrow">{selected.skillId} · Version {selected.version}</span><h2>{selected.name}</h2><p>{selected.description}</p><dl><div><dt>Version author</dt><dd>{selected.author}</dd></div><div><dt>Published</dt><dd>{new Date(selected.createdAt).toLocaleDateString()}</dd></div><div><dt>Activation</dt><dd>{activeVersions[selected.skillId] === selected.id ? "Active default" : "Saved version"}</dd></div></dl></header>
        <div className="av-pmo-tabs" role="tablist" aria-label="Skill detail views">{(["business", "technical", "history"] as const).map(id => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{id === "business" ? "Business value" : id === "technical" ? "Technical / SKILL.md" : "Version history"}</button>)}</div>
        <div role="tabpanel">
          {tab === "business" && <>
            <h3>Purpose &amp; value</h3><p>{selected.description}</p>
            <h3>Where the agent applies this skill</h3><p>{selected.triggers.join(" · ")}</p>
            <h3>Applicability</h3><p>{selected.projectTypes.length ? selected.projectTypes.join(" · ") : "All configured project types"}</p>
            <h3>Governance rules</h3><ul><li>Material change threshold: {selected.rules.materialChangePct}%</li><li>Minimum target progress: {selected.rules.minimumProgressPct}%</li><li>Delivery-risk notifications: {selected.rules.notifyOnDeliveryRisk ? "Enabled" : "Disabled"}</li></ul>
            <h3>Where this version is used</h3>{selectedUsage.length ? selectedUsage.map(item => <button className="av-catalog-usage" key={item.id} onClick={() => onOpenCase(item.id)}>{item.name}<ChevronRight size={15} /></button>) : <p>This version is available for attachment through the governance console.</p>}
          </>}
          {tab === "technical" && <><h3><FileCode2 size={16} />SKILL.md · saved-version representation</h3><p>Instructions and controls below describe the saved catalog version; this preview does not install or execute a provider-native Skill.</p><pre>{`---\nname: ${selected.skillId}\nversion: ${selected.version}\n---\n\n# ${selected.name}\n\n${selected.description}\n\n## Instructions\n${selected.instructions}\n\n## Deterministic controls\n${JSON.stringify(selected.rules, null, 2)}\n\n## Dependencies\n${selected.dependencies.join("\n")}`}</pre></>}
          {tab === "history" && <><h3><History size={16} />Saved revisions</h3>{skills.filter(skill => skill.skillId === selected.skillId).sort((a, b) => b.version - a.version).map(skill => <button key={skill.id} className="av-catalog-usage" aria-pressed={selected.id === skill.id} onClick={() => setSelectedId(skill.id)}><span><b>Version {skill.version}</b> · {skill.author}<small>{skill.changeReason}</small></span><ChevronRight size={15} /></button>)}</>}
        </div>
        <footer><button className="av-button av-button-primary" disabled={!canEdit} onClick={() => { setConsoleOpen(true); onDraftRevision(selected); }}>Draft a new version</button><p>Publishing, tests, activation and explicit case adoption remain separate actions in the governance console.</p></footer>
      </article>}
    </div>
  </section>;
}
