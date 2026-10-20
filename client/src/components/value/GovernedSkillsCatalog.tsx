import { useMemo, useState } from "react";
import { BookOpen, ChevronRight, FileCode2, History, Search, ShieldCheck } from "lucide-react";
import type { ValueOperationsCommand, ValueOperationsState, ValueSkill } from "@shared/valueOperations";
import { valueSkillProfile, valueSkillStatus } from "@shared/valueSkillLibrary";
import { SkillProfileEditor } from "./SkillProfileEditor";

type Usage = { id: string; name: string; versionIds: string[] };
type Props = {
  skills: ValueSkill[];
  activeVersions: Record<string, string>;
  usage: Usage[];
  canEdit: boolean;
  canAdmin: boolean;
  pending: boolean;
  governance: Pick<ValueOperationsState, "tests" | "skillHistory">;
  onCommand: (command: ValueOperationsCommand) => void;
  onOpenCase: (id: string) => void;
  onDraftRevision: (skill: ValueSkill) => void;
};

/** UI graduation only: every version, rule and usage link comes from the saved repository. */
export function GovernedSkillsCatalog({ skills, activeVersions, usage, canEdit, canAdmin, pending, governance, onCommand, onOpenCase, onDraftRevision }: Props) {
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<"business" | "technical" | "history" | "schematic">("business");
  const [editing, setEditing] = useState<"new" | "revision" | null>(null);
  const [decisionNote, setDecisionNote] = useState("");
  const [consoleOpen, setConsoleOpen] = useState(false);
  const selected = skills.find(skill => skill.id === selectedId) || skills.find(skill => activeVersions[skill.skillId] === skill.id) || skills[0];
  const visible = useMemo(() => skills.filter(skill => activeVersions[skill.skillId] === skill.id ||
    (!activeVersions[skill.skillId] && skills.find(item => item.skillId === skill.skillId)?.id === skill.id))
    .filter(skill => `${skill.name} ${skill.description} ${skill.triggers.join(" ")}`.toLowerCase().includes(search.toLowerCase())), [skills, activeVersions, search]);
  const selectedUsage = usage.filter(item => selected && item.versionIds.includes(selected.id));
  const library = { ...governance, activeSkills: activeVersions };
  const profile = selected ? valueSkillProfile(selected) : null;
  const status = selected ? valueSkillStatus(library, selected) : "draft";
  const tested = selected && governance.tests.find(test => test.versionId === selected.id)?.passed;
  return <section className="av-skill-catalog allianz-value-workspace" data-console-open={consoleOpen} data-testid="governed-skills-catalog">
    <header className="av-heading"><div><p className="av-eyebrow">Allianz Group · Agent capabilities</p><h1>Skills Library</h1><p>Inspect the expertise, rules and saved versions used across the value lifecycle.</p></div><button className="av-button" onClick={() => setConsoleOpen(value => !value)} aria-expanded={consoleOpen}><ShieldCheck size={16} />{consoleOpen ? "Hide governance console" : "Governance & publishing"}</button></header>
    <div className="av-catalog-summary"><span><b>{new Set(skills.map(skill => skill.skillId)).size}</b> skills</span><span><b>{skills.length}</b> saved versions</span><span><b>{usage.filter(item => item.versionIds.length).length}</b> linked cases</span></div>
    <label className="av-catalog-search"><Search size={17} /><span className="sr-only">Search skills</span><input aria-label="Search skills" placeholder="Search by skill, purpose or trigger…" value={search} onChange={event => setSearch(event.target.value)} /></label>
    {canEdit && <button className="av-button" onClick={() => setEditing("new")}>Create a skill</button>}
    {editing && <SkillProfileEditor key={`${editing}:${editing === "revision" ? selected?.id : "new"}`} source={editing === "revision" ? selected : undefined} pending={pending} onCommand={onCommand} onCancel={() => setEditing(null)} />}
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
        <div className="av-pmo-tabs" role="tablist" aria-label="Skill detail views">{(["business", "schematic", "technical", "history"] as const).map(id => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{id === "business" ? "Business value" : id === "schematic" ? "Skill schematic" : id === "technical" ? "Technical / SKILL.md" : "Version history"}</button>)}</div>
        <div role="tabpanel">
          {tab === "business" && <>
            <h3>Purpose &amp; value</h3><p>{selected.description}</p>
            <p>{profile?.value}</p>
            <dl><div><dt>Owner / contact</dt><dd>{profile?.owner}</dd></div><div><dt>Agent</dt><dd>{profile?.agent}</dd></div><div><dt>Version state</dt><dd>{status}</dd></div></dl>
            <h3>Required inputs</h3><ul>{profile?.inputs.map(input => <li key={input}>{input}</li>)}</ul>
            <h3>Expected outputs</h3><ul>{profile?.outputs.map(output => <li key={output}>{output}</li>)}</ul>
            <h3>Where the agent applies this skill</h3><p>{selected.triggers.join(" · ")}</p>
            <h3>Applicability</h3><p>{selected.projectTypes.length ? selected.projectTypes.join(" · ") : "All configured project types"}</p>
            <h3>Governance rules</h3><ul><li>Material change threshold: {selected.rules.materialChangePct}%</li><li>Minimum target progress: {selected.rules.minimumProgressPct}%</li><li>Delivery-risk notifications: {selected.rules.notifyOnDeliveryRisk ? "Enabled" : "Disabled"}</li></ul>
            <h3>Profile control guidance</h3><ul>{profile?.controls.map(control => <li key={control}>{control}</li>)}</ul>
            <p>Profile text cannot change tenant permissions, assigned reviewers, investment authority or approved-baseline amendment requirements.</p>
            <h3>Dependencies</h3><p>{selected.dependencies.length ? selected.dependencies.join(" · ") : "Self-contained skill"}</p>
            <h3>Benefits &amp; trade-offs</h3><ul>{profile?.strengths.map(value => <li key={value}>{value}</li>)}{profile?.limitations.map(value => <li key={value}>{value}</li>)}</ul>
            <h3>Where this version is used</h3>{selectedUsage.length ? selectedUsage.map(item => <button className="av-catalog-usage" key={item.id} onClick={() => onOpenCase(item.id)}>{item.name}<ChevronRight size={15} /></button>) : <p>This version is available for attachment through the governance console.</p>}
          </>}
          {tab === "schematic" && <><h3>Configured assessment flow</h3><div className="av-skill-flow">
            <button onClick={() => setTab("business")}>Inputs<small>{profile?.inputs.length} defined inputs</small></button><span>→</span>
            <button onClick={() => setTab("technical")}>Skill instructions<small>{selected.skillId} v{selected.version}</small></button><span>→</span>
            <button onClick={() => setTab("business")}>Controls<small>{profile?.controls.length} profile control statements</small></button><span>→</span>
            <a href="/value-operations?tab=inbox">Human review<small>Approval &amp; oversight</small></a><span>→</span>
            <button onClick={() => setTab("business")}>Outputs<small>{profile?.outputs.length} defined outputs</small></button>
          </div><p>Version-pinned design and enforced application controls. Recorded case usage and execution history remain separate from this schematic.</p></>}
          {tab === "technical" && <><h3><FileCode2 size={16} />SKILL.md · saved-version representation</h3><p>Instructions and controls below describe the saved catalog version; this preview does not install or execute a provider-native Skill.</p><pre>{`---\nname: ${selected.skillId}\nversion: ${selected.version}\n---\n\n# ${selected.name}\n\n${selected.description}\n\n## Instructions\n${selected.instructions}\n\n## Deterministic controls\n${JSON.stringify(selected.rules, null, 2)}\n\n## Dependencies\n${selected.dependencies.join("\n")}`}</pre></>}
          {tab === "history" && <><h3><History size={16} />Saved revisions</h3>{skills.filter(skill => skill.skillId === selected.skillId).sort((a, b) => b.version - a.version).map(skill => <button key={skill.id} className="av-catalog-usage" aria-pressed={selected.id === skill.id} onClick={() => setSelectedId(skill.id)}><span><b>Version {skill.version}</b> · {skill.author}<small>{skill.changeReason}</small></span><ChevronRight size={15} /></button>)}</>}
        </div>
        <footer><button className="av-button av-button-primary" disabled={!canEdit || pending} onClick={() => setEditing("revision")}>Draft a new version</button><button className="av-button" disabled={!canEdit} onClick={() => { setConsoleOpen(true); onDraftRevision(selected); }}>Advanced rules editor</button></footer>
        <section className="av-skill-governance" aria-label="Selected version governance">
          <h3>Test → review → activate</h3><p>Version {selected.version} · {status} · {tested ? "Latest fixtures passed" : "Run this version's fixtures"}</p>
          <label>Review / activation / retirement rationale<textarea aria-label="Skill decision rationale" value={decisionNote} onChange={event => setDecisionNote(event.target.value)} /></label>
          <div className="flex flex-wrap gap-2">
            <button className="av-button" disabled={!canEdit || pending || status === "retired"} onClick={() => onCommand({ type: "test-skill", versionId: selected.id })}>Run fixtures</button>
            <button className="av-button" disabled={!canEdit || pending || !tested || status === "retired" || decisionNote.trim().length < 5} onClick={() => onCommand({ type: "review-skill", versionId: selected.id, note: decisionNote })}>Record review</button>
            <button className="av-button av-button-primary" disabled={!canAdmin || pending || !tested || status !== "reviewed" || decisionNote.trim().length < 5} onClick={() => onCommand({ type: "activate-skill", versionId: selected.id, note: decisionNote })}>Activate version</button>
            <button className="av-button" disabled={!canAdmin || pending || status === "retired" || decisionNote.trim().length < 5} onClick={() => onCommand({ type: "retire-skill", versionId: selected.id, note: decisionNote })}>Retire version</button>
          </div>
          <h3>Version audit trail</h3>{governance.skillHistory.filter(item => item.versionId === selected.id).map(item => <p key={item.id}><b>{item.type}</b> · {item.actor} · {new Date(item.at).toLocaleString()}<br />{item.notes}</p>)}
        </section>
      </article>}
    </div>
  </section>;
}
