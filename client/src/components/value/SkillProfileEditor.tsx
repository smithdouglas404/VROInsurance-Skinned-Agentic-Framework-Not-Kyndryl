import { useState } from "react";
import { valueSkillProfile } from "@shared/valueSkillLibrary";
import { valueOperationsCommandSchema, type ValueOperationsCommand, type ValueSkill } from "@shared/valueOperations";

export function SkillProfileEditor({ source, pending, onCommand, onCancel }: {
  source?: ValueSkill; pending: boolean; onCommand: (command: ValueOperationsCommand) => void; onCancel: () => void;
}) {
  const profile = source ? valueSkillProfile(source) : null;
  const [draft, setDraft] = useState({
    skillId: source?.skillId || "", name: source?.name || "", description: source?.description || "",
    instructions: source?.instructions || "", owner: profile?.owner || "", agent: profile?.agent || "Value assessment agent",
    value: profile?.value || "", inputs: profile?.inputs.join("\n") || "", outputs: profile?.outputs.join("\n") || "",
    tools: profile?.tools?.join("\n") || "Application-owned assessment validator\nVersioned deterministic fixture runner",
    references: profile?.references?.join("\n") || "",
    opportunityTypes: profile?.opportunityTypes?.join("\n") || "",
    regulatoryTags: profile?.regulatoryTags?.join("\n") || "",
    reviewerResponsibilities: profile?.reviewerResponsibilities?.join("\n") || "Assigned business sponsor reviews scope and evidence.\nCompany Admin or CFO decides the investment gate.",
    controls: profile?.controls.join("\n") || "", strengths: profile?.strengths.join("\n") || "",
    limitations: profile?.limitations.join("\n") || "", dependencies: source?.dependencies.join(", ") || "",
    segments: source?.segmentIds.join(", ") || "", projectTypes: source?.projectTypes.join(", ") || "",
    triggers: source?.triggers.join(", ") || "measurement,delivery,investment",
    materialChangePct: source?.rules.materialChangePct ?? 10, minimumProgressPct: source?.rules.minimumProgressPct ?? 70,
    notifyOnDeliveryRisk: source?.rules.notifyOnDeliveryRisk ?? true, note: "",
    fixtures: JSON.stringify(source?.fixtures || [
      { name: "Material drop", baseline: 0, target: 100, previous: 80, current: 50, material: true, atRisk: true },
      { name: "Stable progress", baseline: 0, target: 100, previous: 80, current: 82, material: false, atRisk: false },
    ], null, 2),
  });
  const [error, setError] = useState("");
  const field = (name: keyof typeof draft, value: string | number | boolean) => setDraft(current => ({ ...current, [name]: value }));
  const lines = (text: string) => text.split("\n").map(value => value.trim()).filter(Boolean);
  const list = (text: string) => text.split(",").map(value => value.trim()).filter(Boolean);
  return <form className="av-profile-editor" data-testid="skill-profile-editor" onSubmit={event => {
    event.preventDefault();
    try {
      const command = valueOperationsCommandSchema.parse({
        type: "draft-skill", skillId: draft.skillId, name: draft.name, description: draft.description,
        instructions: draft.instructions, segmentIds: list(draft.segments), projectTypes: list(draft.projectTypes),
        triggers: list(draft.triggers), dependencies: list(draft.dependencies), fixtures: JSON.parse(draft.fixtures),
        rules: { materialChangePct: Number(draft.materialChangePct), minimumProgressPct: Number(draft.minimumProgressPct), notifyOnDeliveryRisk: draft.notifyOnDeliveryRisk },
        profile: { owner: draft.owner, agent: draft.agent, value: draft.value, inputs: lines(draft.inputs), outputs: lines(draft.outputs),
          tools: lines(draft.tools), references: lines(draft.references),
          opportunityTypes: lines(draft.opportunityTypes) as ("innovation" | "revenue-generating" | "cost-reduction" | "efficiency")[],
          regulatoryTags: lines(draft.regulatoryTags),
          reviewerResponsibilities: lines(draft.reviewerResponsibilities),
          controls: lines(draft.controls), strengths: lines(draft.strengths), limitations: lines(draft.limitations) }, note: draft.note,
      });
      setError(""); onCommand(command);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Check the skill fields and fixtures."); }
  }}>
    <header><h3>{source ? `Draft a revision of ${source.name}` : "Create a skill profile"}</h3><p>Saving creates a new immutable version. Test, review and activation are separate recorded actions.</p></header>
    <div className="av-profile-fields">
      {([
        ["skillId", "Skill ID"], ["name", "Skill name"], ["owner", "Owner / contact"], ["agent", "Agent using this skill"],
        ["dependencies", "Required skill IDs · comma separated"], ["segments", "Applicable segment IDs · comma separated"],
        ["projectTypes", "Accounting applicability · capex, opex, mixed, undecided"], ["triggers", "Triggers · measurement, delivery, investment"],
      ] as const).map(([key, label]) => <label key={key}>{label}<input required={["skillId", "name", "owner", "agent", "triggers"].includes(key)} value={draft[key]} onChange={event => field(key, event.target.value)} /></label>)}
      {([
        ["description", "Purpose and description"], ["value", "Value this skill brings"], ["inputs", "Required inputs · one per line"],
        ["outputs", "Expected outputs · one per line"], ["tools", "Application tools and validators · one per line"],
         ["references", "Reference files or source links · one per line"],
         ["opportunityTypes", "Opportunity types that trigger this skill · use innovation, revenue-generating, cost-reduction, or efficiency"],
         ["regulatoryTags", "Regulations and control areas · one per line"],
        ["reviewerResponsibilities", "Reviewer responsibilities · one per line"],
        ["controls", "Governance and controls · one per line"],
        ["strengths", "Benefits of using this skill · one per line"], ["limitations", "Limitations and trade-offs · one per line"],
        ["instructions", "Agent instructions"],
      ] as const).map(([key, label]) => <label key={key} className={key === "instructions" || key === "references" ? "av-profile-wide" : ""}>{label}<textarea rows={3} required={!["strengths", "limitations", "references"].includes(key)} value={draft[key]} onChange={event => field(key, event.target.value)} /></label>)}
      <label>Material change threshold (%)<input type="number" min={1} max={100} required value={draft.materialChangePct} onChange={event => field("materialChangePct", event.target.value)} /></label>
      <label>Minimum target progress (%)<input type="number" min={0} max={100} required value={draft.minimumProgressPct} onChange={event => field("minimumProgressPct", event.target.value)} /></label>
      <label className="av-profile-wide"><span><input type="checkbox" checked={draft.notifyOnDeliveryRisk} onChange={event => field("notifyOnDeliveryRisk", event.target.checked)} /> Notify on delivery risk</span></label>
      <label className="av-profile-wide">Saved test examples · JSON<textarea rows={7} value={draft.fixtures} onChange={event => field("fixtures", event.target.value)} /></label>
      <label className="av-profile-wide">Reason for this version<input required minLength={5} value={draft.note} onChange={event => field("note", event.target.value)} /></label>
    </div>
    {error && <p role="alert">{error}</p>}
    <footer><button className="av-button av-button-primary" disabled={pending} type="submit">Save new draft version</button><button className="av-button" type="button" onClick={onCancel}>Close editor</button></footer>
  </form>;
}
