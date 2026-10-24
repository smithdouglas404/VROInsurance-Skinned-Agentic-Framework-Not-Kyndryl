import { useMemo, useState } from "react";
import { BookOpen, ChevronRight, Download, FileCode2, History, Search, ShieldCheck } from "lucide-react";
import type { ValueOperationsCommand, ValueOperationsState, ValueSkill, skillAuthoringEvaluationSchema } from "@shared/valueOperations";
import type { z } from "zod";
import { valueReviewHref } from "@shared/valueReviewInbox";
import { filterValueSkillCatalog, valueSkillProfile, valueSkillProfileLineage, valueSkillStatus } from "@shared/valueSkillLibrary";
import { renderValueSkillPackage } from "@shared/valueSkillPackage";
import { SkillProfileEditor } from "./SkillProfileEditor";

type Usage = {
  id: string; name: string; projectId: string | null; projectName: string | null; versionIds: string[]; measures: string[];
  executions: { id: string; versionIds: string[]; at: string; type: string; summary: string; status: string;
    reviews: { id: string; kind: string; status: string; title: string }[] }[];
};
type Props = {
  skills: ValueSkill[];
  activeVersions: Record<string, string>;
  segments: { id: string; name: string }[];
  usage: Usage[];
  canEdit: boolean;
  canAdmin: boolean;
  pending: boolean;
  governance: Pick<ValueOperationsState, "tests" | "skillHistory">;
  onCommand: (command: ValueOperationsCommand) => void;
  onOpenCase: (id: string) => void;
  onDraftRevision: (skill: ValueSkill) => void;
  onEvaluate: (draft: z.infer<typeof skillAuthoringEvaluationSchema>) => Promise<{ summary: string; gaps: string[]; followUpQuestions: string[] }>;
};

/** UI graduation only: every version, rule and usage link comes from the saved repository. */
export function GovernedSkillsCatalog({ skills, activeVersions, segments, usage, canEdit, canAdmin, pending, governance, onCommand, onOpenCase, onDraftRevision, onEvaluate, initialTab = "business" }: Props & { initialTab?: "business" | "technical" | "history" | "schematic" }) {
  const [search, setSearch] = useState("");
  const [segmentFilter, setSegmentFilter] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [projectTypeFilter, setProjectTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("active");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<"business" | "technical" | "history" | "schematic">(initialTab);
  const [editing, setEditing] = useState<"new" | "revision" | null>(null);
  const [decisionNote, setDecisionNote] = useState("");
  const [consoleOpen, setConsoleOpen] = useState(false);
  const library = { ...governance, activeSkills: activeVersions };
  const segmentOptions = useMemo(() => [...new Set(skills.flatMap(skill => skill.segmentIds))].sort(), [skills]);
  const stageOptions = useMemo(() => [...new Set(skills.flatMap(skill => skill.triggers))].sort(), [skills]);
  const projectTypeOptions = useMemo(() => [...new Set(skills.flatMap(skill => skill.projectTypes))].sort(), [skills]);
  const visible = useMemo(() => filterValueSkillCatalog(skills, library, {
    segmentId: segmentFilter, stage: stageFilter, projectType: projectTypeFilter, status: statusFilter, search,
  }), [skills, library, segmentFilter, stageFilter, projectTypeFilter, statusFilter, search]);
  const selected = visible.find(skill => skill.id === selectedId) || visible.find(skill => activeVersions[skill.skillId] === skill.id) || visible[0];
  const selectedUsage = usage.filter(item => selected && item.versionIds.includes(selected.id));
  const profile = selected ? valueSkillProfile(selected) : null;
  const profileLineage = selected ? valueSkillProfileLineage(selected) : null;
  const status = selected ? valueSkillStatus(library, selected) : "draft";
  const tested = selected && governance.tests.find(test => test.versionId === selected.id)?.passed;
  const packageContents = selected ? renderValueSkillPackage(selected) : "";
  const downloadPackage = () => {
    if (!selected) return;
    const url = URL.createObjectURL(new Blob([packageContents], { type: "text/markdown;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `${selected.skillId}-v${selected.version}.md`;
    document.body.appendChild(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 0);
  };
  return <section className="av-skill-catalog allianz-value-workspace" data-console-open={consoleOpen} data-testid="governed-skills-catalog">
    <header className="av-heading"><div><p className="av-eyebrow">Allianz Group · Agent capabilities</p><h1>Skills Library</h1><p>Inspect the expertise, rules and saved versions used across the value lifecycle.</p></div><button className="av-button" onClick={() => setConsoleOpen(value => !value)} aria-expanded={consoleOpen}><ShieldCheck size={16} />{consoleOpen ? "Hide governance console" : "Governance & publishing"}</button></header>
    <div className="av-catalog-summary"><span><b>{new Set(skills.map(skill => skill.skillId)).size}</b> skills</span><span><b>{skills.length}</b> saved versions</span><span><b>{usage.filter(item => item.versionIds.length).length}</b> linked cases</span></div>
    <label className="av-catalog-search"><Search size={17} /><span className="sr-only">Search skills</span><input aria-label="Search skills" placeholder="Search by skill, purpose or trigger…" value={search} onChange={event => setSearch(event.target.value)} /></label>
    <div className="grid grid-cols-2 gap-2 md:grid-cols-4" aria-label="Filter skills">
      <label className="text-xs text-[#60756a]">Segment<select className="mt-1 w-full rounded-md border border-[#d5dfd7] bg-white px-2 py-2 text-xs" value={segmentFilter} onChange={event => setSegmentFilter(event.target.value)}><option value="">All segments</option>{segmentOptions.map(id => <option key={id} value={id}>{segments.find(segment => segment.id === id)?.name || id}</option>)}</select></label>
      <label className="text-xs text-[#60756a]">Lifecycle stage<select className="mt-1 w-full rounded-md border border-[#d5dfd7] bg-white px-2 py-2 text-xs" value={stageFilter} onChange={event => setStageFilter(event.target.value)}><option value="">All stages</option>{stageOptions.map(stage => <option key={stage} value={stage}>{stage}</option>)}</select></label>
      <label className="text-xs text-[#60756a]">Project type<select className="mt-1 w-full rounded-md border border-[#d5dfd7] bg-white px-2 py-2 text-xs" value={projectTypeFilter} onChange={event => setProjectTypeFilter(event.target.value)}><option value="">All project types</option>{projectTypeOptions.map(type => <option key={type} value={type}>{type}</option>)}</select></label>
      <label className="text-xs text-[#60756a]">Status<select className="mt-1 w-full rounded-md border border-[#d5dfd7] bg-white px-2 py-2 text-xs" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="active">Active versions</option><option value="all">All statuses</option><option value="reviewed">Reviewed</option><option value="draft">Draft</option><option value="retired">Retired</option></select></label>
    </div>
    {canEdit && <button className="av-button" onClick={() => setEditing("new")}>Create a skill</button>}
    {editing && <SkillProfileEditor key={`${editing}:${editing === "revision" ? selected?.id : "new"}`} source={editing === "revision" ? selected : undefined} pending={pending} onCommand={onCommand} onCancel={() => setEditing(null)} onEvaluate={onEvaluate} />}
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
            <h3>Purpose &amp; value</h3><p>{profile?.value && profile.value !== selected.description ? profile.value : selected.description}</p>
            <dl><div><dt>Owner / contact</dt><dd>{profile?.owner}</dd></div><div><dt>Agent</dt><dd>{profile?.agent}</dd></div><div><dt>Version state</dt><dd>{status}</dd></div></dl>
            <h3>Required inputs</h3><ul>{profile?.inputs.map(input => <li key={input}>{input}</li>)}</ul>
            <h3>Expected outputs</h3><ul>{profile?.outputs.map(output => <li key={output}>{output}</li>)}</ul>
            <h3>Application tools and validators</h3><ul>{profile?.tools?.map(tool => <li key={tool}>{tool}</li>)}</ul>
            <h3>Reference files and source links</h3>{profile?.references?.length ? <ul>{profile.references.map(reference => <li key={reference}>{reference}</li>)}</ul> : <p>No reference files or source links are attached to this version.</p>}
            <h3>Regulations and control areas</h3><p>{profile?.regulatoryTags?.length ? profile.regulatoryTags.join(" · ") : "No regulation tags configured"}</p>
            <h3>Opportunity types</h3><p>{profile?.opportunityTypes?.length ? profile.opportunityTypes.map(type => type.replaceAll("-", " ")).join(" · ") : "Available for any opportunity type"}</p>
            <h3>Reviewer responsibilities</h3><ul>{profile?.reviewerResponsibilities?.map(item => <li key={item}>{item}</li>)}</ul>
            <h3>Where the agent applies this skill</h3><p>{selected.triggers.join(" · ")}</p>
            <h3>Applicability</h3><p>Segments: {selected.segmentIds.length ? selected.segmentIds.join(" · ") : "All configured segments"}<br />Project types: {selected.projectTypes.length ? selected.projectTypes.join(" · ") : "All configured project types"}</p>
            {profileLineage && <><h3>Profile origin and inherited defaults</h3>
              <p>{profileLineage.base} · {profileLineage.origin}</p>
              <p><strong>Inherited:</strong> {profileLineage.inheritedFields.join(" · ") || "None"}</p>
              <p><strong>Overrides in this version:</strong> {profileLineage.overriddenFields.join(" · ") || "None"}</p>
              <p>Overrides follow the version review and activation flow. Tenant permissions, approval authority and enforced rules remain application-owned.</p>
            </>}
            <h3>Governance rules</h3><ul><li>Material change threshold: {selected.rules.materialChangePct}%</li><li>Minimum target progress: {selected.rules.minimumProgressPct}%</li><li>Delivery-risk notifications: {selected.rules.notifyOnDeliveryRisk ? "Enabled" : "Disabled"}</li></ul>
            <h3>Profile control guidance</h3><ul>{profile?.controls.map(control => <li key={control}>{control}</li>)}</ul>
            <p>Profile text cannot change tenant permissions, assigned reviewers, investment authority or approved-baseline amendment requirements.</p>
            <h3>Dependencies</h3><p>{selected.dependencies.length ? selected.dependencies.join(" · ") : "Self-contained skill"}</p>
            <h3>Benefits &amp; trade-offs</h3><ul>{profile?.strengths.map(value => <li key={value}>{value}</li>)}{profile?.limitations.map(value => <li key={value}>{value}</li>)}</ul>
            <h3>Where this version is used and execution history</h3>{selectedUsage.length ? selectedUsage.map(item => {
              const executions = item.executions.filter(execution => execution.versionIds.includes(selected.id));
              return <div className="av-catalog-usage" key={item.id}>
                <button className="font-semibold text-[#426c5e] hover:underline" onClick={() => onOpenCase(item.id)}>{item.name}<ChevronRight size={15} /></button>
                {item.projectId && <a className="mt-1 inline-block text-[10px] font-semibold text-[#426c5e] hover:underline" href={`/project/${encodeURIComponent(item.projectId)}`}>Project: {item.projectName || item.projectId}</a>}
                {executions.length ? <ul className="mt-2 w-full space-y-2">{executions.slice(0, 4).map(execution => <li key={execution.id} className="text-[10px] leading-4 text-[#718078]">
                  <b>{execution.type.replaceAll("_", " ")}</b> · {new Date(execution.at).toLocaleString()} · {execution.status}<br />{execution.summary}
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                    <button className="font-semibold text-[#426c5e] hover:underline" onClick={() => onOpenCase(item.id)}>Open case</button>
                    {execution.reviews.map(review => <a key={review.id} className="font-semibold text-[#426c5e] hover:underline"
                      href={valueReviewHref(item.id, review.id)}>Open {review.kind.replaceAll("-", " ")} review · {review.status}</a>)}
                  </div>
                </li>)}</ul> : <small className="mt-1 block text-[10px] text-[#87938a]">Attached to this case; no execution event is recorded for this version.</small>}
              </div>;
            }) : <p>This version is available for attachment through the governance console; no linked case or execution is recorded yet.</p>}
          </>}
          {tab === "schematic" && <>
            <h3>Configured assessment flow</h3>
            <div className="av-skill-flow">
              <button onClick={() => setTab("business")}>Inputs<small>{profile?.inputs.length} defined inputs</small></button><span>→</span>
              <button onClick={() => setTab("technical")}>Skill instructions<small>{selected.skillId} v{selected.version}</small></button><span>→</span>
              <button onClick={() => setTab("business")}>Tools &amp; controls<small>{profile?.tools?.length || 0} tools · {profile?.controls.length} controls</small></button><span>→</span>
              <a href="/value-operations?tab=inbox">Human review<small>Approval &amp; oversight</small></a><span>→</span>
              <button onClick={() => setTab("business")}>Outputs &amp; measures<small>{profile?.outputs.length} outputs · {selectedUsage.reduce((count, item) => count + item.measures.length, 0)} linked measures</small></button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <section className="rounded-lg border border-[#dbe4dc] bg-white p-3"><h4 className="text-xs font-semibold text-[#3b5246]">Fixture results</h4>
                {governance.tests.find(item => item.versionId === selected.id) ? <div className="mt-2 space-y-1 text-[10px] text-[#718078]">
                  {governance.tests.find(item => item.versionId === selected.id)!.results.map(result => <p key={result.name}><b>{result.passed ? "Passed" : "Failed"}</b> · {result.name} · {result.material ? "material" : "below threshold"} · {result.atRisk ? "at risk" : "within threshold"}</p>)}
                </div> : <p className="mt-2 text-[10px] text-[#718078]">No fixture run is recorded for this saved version.</p>}
              </section>
              <section className="rounded-lg border border-[#dbe4dc] bg-white p-3"><h4 className="text-xs font-semibold text-[#3b5246]">Affected measures</h4>
                {selectedUsage.length ? <div className="mt-2 space-y-2 text-[10px] text-[#718078]">{selectedUsage.map(item => <p key={item.id}><button className="font-semibold text-[#426c5e] hover:underline" onClick={() => onOpenCase(item.id)}>{item.name}</button> · {item.measures.join(", ") || "No measures linked"}</p>)}</div>
                  : <p className="mt-2 text-[10px] text-[#718078]">Measures appear here when this version is attached to a case.</p>}
              </section>
            </div>
            <section className="mt-3 rounded-lg border border-[#dbe4dc] bg-white p-3"><h4 className="text-xs font-semibold text-[#3b5246]">Recorded execution results</h4>
              {selectedUsage.flatMap(item => item.executions.filter(execution => execution.versionIds.includes(selected.id)).map(execution => ({ ...execution, caseName: item.name }))).length
                ? selectedUsage.flatMap(item => item.executions.filter(execution => execution.versionIds.includes(selected.id)).map(execution => ({ ...execution, caseName: item.name }))).slice(0, 6).map(execution => <p key={execution.id} className="mt-2 text-[10px] leading-4 text-[#718078]"><b>{execution.caseName}</b> · {execution.type.replaceAll("_", " ")} · {new Date(execution.at).toLocaleString()} · {execution.status}<br />{execution.summary}</p>)
                : <p className="mt-2 text-[10px] text-[#718078]">No case execution event is recorded for this saved version.</p>}
            </section>
          </>}
          {tab === "technical" && <><div className="flex flex-wrap items-center justify-between gap-2"><h3><FileCode2 size={16} />SKILL.md · saved-version representation</h3><button className="av-button" data-testid="download-skill-version" onClick={downloadPackage}><Download size={14} />Download saved version</button></div><p>Review or export this saved version. The file excludes case and personal data and does not install or execute a provider-native Skill.</p><pre>{packageContents}</pre></>}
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
