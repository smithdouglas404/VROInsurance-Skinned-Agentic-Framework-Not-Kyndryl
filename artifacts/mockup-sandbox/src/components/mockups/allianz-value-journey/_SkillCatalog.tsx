import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowRight, BookOpen, Check, ChevronRight, CircleHelp, Clock3, FileCode2,
  GitBranch, Info, Layers3, Search, ShieldCheck, Sparkles, Target, Users2, X,
} from "lucide-react";
import "./_skill-catalog.css";

export type SkillRecordType = "Opportunity" | "Business case" | "Project";
export type SkillStage = "Opportunity assessment" | "Business Case review" | "Project delivery";

export type SkillRevision = {
  version: string;
  publishedAt: string;
  author: string;
  note: string;
  instructions?: string;
  rules?: string[];
};

export type CatalogSkill = {
  id: string;
  name: string;
  category: string;
  description: string;
  businessValue: string;
  businessOutcomes: string[];
  agents: string[];
  stages: SkillStage[];
  recordTypes: SkillRecordType[];
  segments: string[];
  owner: string;
  ownerRole: string;
  contact?: string;
  repository?: string;
  version: string;
  updatedAt?: string;
  instructions: string;
  rules: string[];
  requiredInputs: string[];
  outputs: string[];
  useGuidance: string[];
  strengths: string[];
  limitations: string[];
  files?: { path: string; description: string }[];
  history: SkillRevision[];
};

export type SkillUsageRecord = {
  id: string;
  name: string;
  recordType: SkillRecordType;
  segment: string;
  stage: string;
  skillIds: string[];
  status?: string;
};

export type SkillRevisionInput = {
  version: string;
  instructions: string;
  rules: string[];
  note: string;
  publishedAt: string;
};

export type SkillCatalogProps = {
  skills: CatalogSkill[];
  usageRecords: SkillUsageRecord[];
  onSaveRevision: (skillId: string, revision: SkillRevisionInput) => void | Promise<void>;
  onOpenUsage?: (record: SkillUsageRecord) => void;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
};

type CatalogTab = "business" | "technical";
type StageFilter = "All" | SkillStage;
type SkillDraft = { instructions: string; rules: string; note: string };

const stageFilters: StageFilter[] = [
  "All",
  "Opportunity assessment",
  "Business Case review",
  "Project delivery",
];

const initialsFor = (name: string) =>
  name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();

const formatDate = (value?: string) => {
  if (!value) return "Date not supplied";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(date);
};

const nextPatchVersion = (version: string) => {
  const match = version.match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return `${version}.1`;
  return `${match[1]}.${match[2]}.${Number(match[3]) + 1}`;
};

/**
 * Business-facing catalog of the guidance available to opportunity, business-case
 * and project agents. The parent owns the skill and usage data plus revision writes.
 */
export function SkillCatalog({
  skills,
  usageRecords,
  onSaveRevision,
  onOpenUsage,
  loading = false,
  error = null,
  onRetry,
}: SkillCatalogProps) {
  const [query, setQuery] = useState("");
  const [stageFilter, setStageFilter] = useState<StageFilter>("All");
  const [selectedId, setSelectedId] = useState<string | null>(skills[0]?.id ?? null);
  const [tab, setTab] = useState<CatalogTab>("business");
  const [draft, setDraft] = useState<SkillDraft>({ instructions: "", rules: "", note: "" });
  const [publishing, setPublishing] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const filteredSkills = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return skills.filter((skill) => {
      const matchesStage = stageFilter === "All" || skill.stages.includes(stageFilter);
      const searchable = [
        skill.name,
        skill.category,
        skill.description,
        skill.businessValue,
        skill.owner,
        skill.ownerRole,
        ...skill.agents,
        ...skill.segments,
      ].join(" ").toLowerCase();
      return matchesStage && (!needle || searchable.includes(needle));
    });
  }, [skills, query, stageFilter]);

  const selectedSkill = filteredSkills.find((skill) => skill.id === selectedId) ?? filteredSkills[0] ?? null;
  const selectedUsage = useMemo(
    () => selectedSkill ? usageRecords.filter((record) => record.skillIds.includes(selectedSkill.id)) : [],
    [usageRecords, selectedSkill],
  );

  useEffect(() => {
    if (selectedSkill && selectedSkill.id !== selectedId) setSelectedId(selectedSkill.id);
    if (!selectedSkill && selectedId !== null) setSelectedId(null);
  }, [selectedId, selectedSkill]);

  useEffect(() => {
    if (!selectedSkill) {
      setDraft({ instructions: "", rules: "", note: "" });
      setNotice(null);
      return;
    }
    setDraft({
      instructions: selectedSkill.instructions,
      rules: selectedSkill.rules.join("\n"),
      note: "",
    });
    setNotice(null);
  }, [selectedSkill?.id, selectedSkill?.version]);

  const submitRevision = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedSkill || publishing) return;
    const rules = draft.rules.split("\n").map((rule) => rule.trim()).filter(Boolean);
    if (!draft.instructions.trim() || rules.length === 0 || !draft.note.trim()) {
      setNotice({ kind: "error", text: "Add the instructions, at least one rule, and a revision note before publishing." });
      return;
    }
    setPublishing(true);
    setNotice(null);
    try {
      await onSaveRevision(selectedSkill.id, {
        version: nextPatchVersion(selectedSkill.version),
        instructions: draft.instructions.trim(),
        rules,
        note: draft.note.trim(),
        publishedAt: new Date().toISOString(),
      });
      setNotice({ kind: "success", text: "Revision submitted to the workspace. The parent application owns persistence and version history." });
    } catch {
      setNotice({ kind: "error", text: "The revision could not be saved. Your draft remains in the editor; try again." });
    } finally {
      setPublishing(false);
    }
  };

  if (loading) {
    return (
      <section className="aj-skill-catalog" aria-label="Skills catalog loading" aria-busy="true">
        <header className="aj-skill-catalog__header">
          <div className="aj-skill-skeleton aj-skill-skeleton--eyebrow" />
          <div className="aj-skill-skeleton aj-skill-skeleton--title" />
          <div className="aj-skill-skeleton aj-skill-skeleton--copy" />
        </header>
        <div className="aj-skill-loading-grid">
          <div className="aj-skill-skeleton aj-skill-skeleton--list" />
          <div className="aj-skill-skeleton aj-skill-skeleton--detail" />
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="aj-skill-catalog" aria-labelledby="aj-skill-error-title">
        <div className="aj-skill-state aj-skill-state--error" role="alert">
          <ShieldCheck size={24} aria-hidden="true" />
          <div>
            <h2 id="aj-skill-error-title">The skills catalog did not load</h2>
            <p>{error}</p>
            {onRetry && <button className="aj-skill-button aj-skill-button--primary" type="button" onClick={onRetry}>Retry</button>}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="aj-skill-catalog" aria-labelledby="aj-skill-catalog-title">
      <header className="aj-skill-catalog__header">
        <div className="aj-skill-catalog__intro">
          <div className="aj-skill-overline"><BookOpen size={14} aria-hidden="true" /> Operating model / Skills library</div>
          <div className="aj-skill-title-row">
            <div>
              <h1 id="aj-skill-catalog-title">Skills catalog</h1>
              <p>Understand which agent guidance applies, where it is used, and what it contributes to value decisions.</p>
            </div>
            <div className="aj-skill-catalog__stamp"><Layers3 size={16} /> {skills.length} workspace skills</div>
          </div>
        </div>
        <div className="aj-skill-metrics" aria-label="Skills catalog summary">
          <div><strong>{skills.length}</strong><span>Guidance entries</span></div>
          <div><strong>{new Set(skills.flatMap((skill) => skill.agents)).size}</strong><span>Agent roles</span></div>
          <div><strong>{usageRecords.length}</strong><span>Linked records</span></div>
        </div>
      </header>

      <div className="aj-skill-workspace">
        <aside className="aj-skill-directory" aria-label="Skill directory">
          <div className="aj-skill-directory__heading">
            <div>
              <span className="aj-skill-section-label">Workspace library</span>
              <h2>Browse skills</h2>
            </div>
            <span className="aj-skill-directory__count">{filteredSkills.length}</span>
          </div>
          <label className="aj-skill-search">
            <Search size={15} aria-hidden="true" />
            <span className="aj-sr-only">Search skills</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, agent, segment…" />
            {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}><X size={14} /></button>}
          </label>
          <div className="aj-skill-stage-filter" aria-label="Filter by application stage">
            {stageFilters.map((filter) => (
              <button key={filter} type="button" className={stageFilter === filter ? "is-active" : ""} aria-pressed={stageFilter === filter} onClick={() => setStageFilter(filter)}>
                {filter === "All" ? "All stages" : filter.replace(" assessment", "").replace(" review", "").replace(" delivery", "")}
              </button>
            ))}
          </div>
          <div className="aj-skill-list">
            {filteredSkills.map((skill, index) => {
              const usageCount = usageRecords.filter((record) => record.skillIds.includes(skill.id)).length;
              return (
                <button
                  className={`aj-skill-list-item${selectedSkill?.id === skill.id ? " is-selected" : ""}`}
                  type="button"
                  key={skill.id}
                  aria-pressed={selectedSkill?.id === skill.id}
                  onClick={() => { setSelectedId(skill.id); setTab("business"); }}
                >
                  <span className="aj-skill-list-item__number">{String(index + 1).padStart(2, "0")}</span>
                  <span className="aj-skill-list-item__copy">
                    <strong>{skill.name}</strong>
                    <span>{skill.category}</span>
                    <small>{skill.stages.length} stages <i /> {usageCount} linked {usageCount === 1 ? "record" : "records"}</small>
                  </span>
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              );
            })}
            {filteredSkills.length === 0 && (
              <div className="aj-skill-empty">
                <Search size={19} aria-hidden="true" />
                <strong>No skills match those filters</strong>
                <span>Try another term or clear the stage filter.</span>
                <button type="button" onClick={() => { setQuery(""); setStageFilter("All"); }}>Clear filters</button>
              </div>
            )}
          </div>
          <div className="aj-skill-directory__foot"><Info size={14} /> Select a skill to see its business purpose, record usage and technical guidance.</div>
        </aside>

        {selectedSkill ? (
          <main className="aj-catalog-detail" aria-labelledby="aj-skill-detail-title">
            <header className="aj-skill-detail__hero">
              <div className="aj-skill-detail__identity">
                <span className="aj-skill-category">{selectedSkill.category}</span>
                <h2 id="aj-skill-detail-title">{selectedSkill.name}</h2>
                <p>{selectedSkill.description}</p>
                <div className="aj-skill-badges">
                  <span><GitBranch size={13} /> v{selectedSkill.version.replace(/^v/, "")}</span>
                  <span><Clock3 size={13} /> Updated {formatDate(selectedSkill.updatedAt)}</span>
                  {selectedSkill.repository && <span><FileCode2 size={13} /> {selectedSkill.repository}</span>}
                </div>
              </div>
              <div className="aj-skill-owner">
                <span className="aj-skill-owner__avatar">{initialsFor(selectedSkill.owner)}</span>
                <div><span>Skill owner</span><strong>{selectedSkill.owner}</strong><small>{selectedSkill.ownerRole}{selectedSkill.contact ? ` · ${selectedSkill.contact}` : ""}</small></div>
              </div>
            </header>

            <div className="aj-skill-tabs" role="tablist" aria-label="Skill details">
              <button id="aj-skill-business-tab" role="tab" type="button" aria-selected={tab === "business"} aria-controls="aj-skill-panel" onClick={() => setTab("business")}>
                <Target size={15} /> Business view
              </button>
              <button id="aj-skill-technical-tab" role="tab" type="button" aria-selected={tab === "technical"} aria-controls="aj-skill-panel" onClick={() => setTab("technical")}>
                <FileCode2 size={15} /> Technical specification
              </button>
              <span className="aj-skill-tab-version">Current revision <b>v{selectedSkill.version.replace(/^v/, "")}</b></span>
            </div>

            <div id="aj-skill-panel" className="aj-skill-panel" role="tabpanel" aria-labelledby={tab === "business" ? "aj-skill-business-tab" : "aj-skill-technical-tab"}>
              {tab === "business" ? (
                <div className="aj-skill-business-view">
                  <section className="aj-skill-value-banner">
                    <div className="aj-skill-value-mark"><Sparkles size={18} /></div>
                    <div><span className="aj-skill-section-label">Why this skill matters</span><p>{selectedSkill.businessValue}</p></div>
                    <div className="aj-skill-outcomes">{selectedSkill.businessOutcomes.map((outcome) => <span key={outcome}>{outcome}</span>)}</div>
                  </section>

                  <div className="aj-skill-business-grid">
                    <section className="aj-skill-card aj-skill-card--wide">
                      <div className="aj-skill-card__heading"><div><span className="aj-skill-section-label">Agent coverage</span><h3>Who uses this guidance</h3></div><Users2 size={17} /></div>
                      <div className="aj-skill-agent-list">
                        {selectedSkill.agents.map((agent, index) => (
                          <div className="aj-skill-agent" key={agent}><span className="aj-skill-agent__index">0{index + 1}</span><strong>{agent}</strong><span>Applies when the record matches the skill scope</span></div>
                        ))}
                        {selectedSkill.agents.length === 0 && <p className="aj-skill-muted">No agent roles are associated with this skill yet.</p>}
                      </div>
                    </section>
                    <section className="aj-skill-card">
                      <div className="aj-skill-card__heading"><div><span className="aj-skill-section-label">Where it applies</span><h3>Business context</h3></div><Layers3 size={17} /></div>
                      <div className="aj-skill-meta-block"><span>Record types</span><div className="aj-skill-chip-row">{selectedSkill.recordTypes.map((type) => <span className="aj-skill-chip aj-skill-chip--blue" key={type}>{type}</span>)}</div></div>
                      <div className="aj-skill-meta-block"><span>Pipeline stages</span><div className="aj-skill-chip-row">{selectedSkill.stages.map((stage) => <span className="aj-skill-chip" key={stage}>{stage}</span>)}</div></div>
                      <div className="aj-skill-meta-block"><span>Segments</span><div className="aj-skill-chip-row">{selectedSkill.segments.map((segment) => <span className="aj-skill-chip" key={segment}>{segment}</span>)}</div></div>
                    </section>
                    <section className="aj-skill-card aj-skill-card--wide">
                      <div className="aj-skill-card__heading"><div><span className="aj-skill-section-label">Connected records</span><h3>In use across this workspace</h3></div><span className="aj-skill-connected-count">{selectedUsage.length}</span></div>
                      <div className="aj-skill-usage-list">
                        {selectedUsage.map((record) => (
                          <div className="aj-skill-usage-row" key={record.id}>
                            <span className={`aj-skill-record-icon aj-skill-record-icon--${record.recordType.toLowerCase().replace(/\s+/g, "-")}`}><BookOpen size={15} /></span>
                            <div><span>{record.recordType} · {record.segment}</span><strong>{record.name}</strong><small>{record.stage}{record.status ? ` · ${record.status}` : ""}</small></div>
                            {onOpenUsage && <button type="button" aria-label={`Open ${record.name}`} onClick={() => onOpenUsage(record)}><ArrowRight size={15} /></button>}
                          </div>
                        ))}
                        {selectedUsage.length === 0 && (
                          <div className="aj-skill-empty-inline"><CircleHelp size={17} /><span>This skill is not linked to a local opportunity, business case or project.</span></div>
                        )}
                      </div>
                    </section>
                    <section className="aj-skill-card">
                      <div className="aj-skill-card__heading"><div><span className="aj-skill-section-label">Balanced view</span><h3>Strengths & limitations</h3></div><ShieldCheck size={17} /></div>
                      <div className="aj-skill-pros-cons">
                        <div><h4>Strengths</h4><ul>{selectedSkill.strengths.map((item) => <li key={item}>{item}</li>)}</ul></div>
                        <div><h4>Limitations</h4><ul>{selectedSkill.limitations.map((item) => <li key={item}>{item}</li>)}</ul></div>
                      </div>
                    </section>
                  </div>
                </div>
              ) : (
                <div className="aj-skill-technical-view">
                  <div className="aj-skill-governance-note" role="note">
                    <Info size={17} />
                    <div><strong>Agent guidance, not policy enforcement</strong><p>Publishing changes this skill’s recorded instructions and version history. It does not itself enforce regulatory controls, change system permissions, or approve an investment.</p></div>
                  </div>
                  <div className="aj-skill-technical-grid">
                    <form className="aj-skill-card aj-skill-editor" onSubmit={submitRevision}>
                      <div className="aj-skill-card__heading">
                        <div><span className="aj-skill-section-label">Versioned instructions</span><h3>Edit agent guidance</h3></div>
                        <span className="aj-skill-draft-badge">Draft editor</span>
                      </div>
                      <label className="aj-skill-field"><span>Skill instructions</span><textarea rows={7} value={draft.instructions} onChange={(event) => setDraft((current) => ({ ...current, instructions: event.target.value }))} required /></label>
                      <label className="aj-skill-field"><span>Review rules <small>One instruction per line</small></span><textarea rows={6} value={draft.rules} onChange={(event) => setDraft((current) => ({ ...current, rules: event.target.value }))} required /></label>
                      <label className="aj-skill-field"><span>Revision note</span><input value={draft.note} onChange={(event) => setDraft((current) => ({ ...current, note: event.target.value }))} placeholder="What changed and why?" required /></label>
                      {notice && <div className={`aj-skill-save-notice aj-skill-save-notice--${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}>{notice.kind === "success" ? <Check size={15} /> : <Info size={15} />}{notice.text}</div>}
                      <div className="aj-skill-editor__actions">
                        <button className="aj-skill-button" type="button" onClick={() => { setDraft({ instructions: selectedSkill.instructions, rules: selectedSkill.rules.join("\n"), note: "" }); setNotice(null); }}>
                          Discard edits
                        </button>
                        <button className="aj-skill-button aj-skill-button--primary" type="submit" disabled={publishing}>
                          {publishing ? "Submitting…" : "Publish revision"} <ArrowRight size={15} />
                        </button>
                      </div>
                    </form>

                    <div className="aj-skill-technical-stack">
                      <section className="aj-skill-card">
                        <div className="aj-skill-card__heading"><div><span className="aj-skill-section-label">Skill contract</span><h3>Inputs & outputs</h3></div><GitBranch size={17} /></div>
                        <div className="aj-skill-contract-block"><h4>Required inputs</h4><ul>{selectedSkill.requiredInputs.map((input) => <li key={input}>{input}</li>)}</ul></div>
                        <div className="aj-skill-contract-block"><h4>Expected outputs</h4><ul>{selectedSkill.outputs.map((output) => <li key={output}>{output}</li>)}</ul></div>
                        <div className="aj-skill-contract-block"><h4>How to use</h4><ul>{selectedSkill.useGuidance.map((item) => <li key={item}>{item}</li>)}</ul></div>
                      </section>
                      <section className="aj-skill-card">
                        <div className="aj-skill-card__heading"><div><span className="aj-skill-section-label">Repository contents</span><h3>Reference files</h3></div><FileCode2 size={17} /></div>
                        <div className="aj-skill-file-list">
                          {(selectedSkill.files ?? []).map((file) => <div key={file.path}><code>{file.path}</code><span>{file.description}</span></div>)}
                          {!selectedSkill.files?.length && <p className="aj-skill-muted">No companion files are listed for this workspace skill.</p>}
                        </div>
                        {selectedSkill.repository && <p className="aj-skill-repository"><GitBranch size={13} /> Repository reference: <strong>{selectedSkill.repository}</strong></p>}
                      </section>
                    </div>
                  </div>
                  <section className="aj-skill-card aj-skill-history">
                    <div className="aj-skill-card__heading"><div><span className="aj-skill-section-label">Change record</span><h3>Revision history</h3></div><Clock3 size={17} /></div>
                    {selectedSkill.history.length ? (
                      <div className="aj-skill-revision-list">
                        {[...selectedSkill.history].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).map((revision) => (
                          <article className="aj-skill-revision" key={`${revision.version}-${revision.publishedAt}`}>
                            <span className="aj-skill-revision__marker" />
                            <div><div className="aj-skill-revision__top"><strong>v{revision.version.replace(/^v/, "")}</strong><span>{formatDate(revision.publishedAt)}</span></div><p>{revision.note || "Version recorded."}</p><small>Published by {revision.author}</small></div>
                          </article>
                        ))}
                      </div>
                    ) : <p className="aj-skill-muted">No earlier revisions are attached to this skill.</p>}
                    <div className="aj-skill-version-boundary"><ShieldCheck size={15} /> Version history records guidance changes; it is not an audit of control execution.</div>
                  </section>
                </div>
              )}
            </div>
          </main>
        ) : (
          <main className="aj-catalog-detail aj-catalog-detail--empty">
            <div className="aj-skill-empty-state">
              <BookOpen size={24} />
              <h2>{skills.length === 0 ? "Your workspace skills will appear here" : "No skill selected"}</h2>
              <p>{skills.length === 0 ? "Add workspace guidance to make its business purpose, agent use and revision history visible." : "Choose a skill from the directory to see its business and technical details."}</p>
            </div>
          </main>
        )}
      </div>
    </section>
  );
}

export default SkillCatalog;
