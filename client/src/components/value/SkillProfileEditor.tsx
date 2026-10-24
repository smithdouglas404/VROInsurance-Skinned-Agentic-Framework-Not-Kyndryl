import { useState } from "react";
import { z } from "zod";
import { valueSkillProfile } from "@shared/valueSkillLibrary";
import { VALUE_SKILL_AUTHORING_TEMPLATES, skillAuthoringEvaluationSchema, valueOperationsCommandSchema, type ValueOperationsCommand, type ValueSkill, type ValueSkillAuthoringKind } from "@shared/valueOperations";

type Evaluation = { summary: string; gaps: string[]; followUpQuestions: string[] };
export function SkillProfileEditor({ source, pending, onCommand, onCancel, onEvaluate = async () => {
  throw new Error("Managed skill evaluation is unavailable.");
} }: {
  source?: ValueSkill; pending: boolean; onCommand: (command: ValueOperationsCommand) => void; onCancel: () => void;
  onEvaluate: (draft: z.infer<typeof skillAuthoringEvaluationSchema>) => Promise<Evaluation>;
}) {
  const profile = source ? valueSkillProfile(source) : null;
  const initialKind = source?.skillKind || (source?.skillId.includes("business-case") ? "business-case"
    : source?.skillId.includes("opportunity") ? "opportunity-product" : "general");
  const template = VALUE_SKILL_AUTHORING_TEMPLATES[initialKind];
  const [draft, setDraft] = useState({
    skillKind: initialKind,
    skillId: source?.skillId || (initialKind === "opportunity-product" ? "opportunity-product-planning" : initialKind === "business-case" ? "business-case-analysis" : ""),
    name: source?.name || template.name, description: source?.description || template.description,
    instructions: source?.instructions || template.instructions, owner: profile?.owner || template.profile!.owner, agent: profile?.agent || template.profile!.agent,
    value: profile?.value || template.profile!.value, inputs: profile?.inputs.join("\n") || template.profile!.inputs.join("\n"), outputs: profile?.outputs.join("\n") || template.profile!.outputs.join("\n"),
    tools: profile?.tools?.join("\n") || template.profile!.tools?.join("\n") || "",
    references: profile?.references?.join("\n") || "",
    opportunityTypes: profile?.opportunityTypes?.join("\n") || template.profile!.opportunityTypes?.join("\n") || "",
    regulatoryTags: profile?.regulatoryTags?.join("\n") || "",
    reviewerResponsibilities: profile?.reviewerResponsibilities?.join("\n") || template.profile!.reviewerResponsibilities?.join("\n") || "",
    controls: profile?.controls.join("\n") || template.profile!.controls.join("\n"), strengths: profile?.strengths.join("\n") || template.profile!.strengths.join("\n"),
    limitations: profile?.limitations.join("\n") || template.profile!.limitations.join("\n"), dependencies: source?.dependencies.join(", ") || template.dependencies.join(", "),
    segments: source?.segmentIds.join(", ") || "", projectTypes: source?.projectTypes.join(", ") || "",
    triggers: source?.triggers.join(", ") || template.triggers.join(", "),
    materialChangePct: source?.rules.materialChangePct ?? template.rules.materialChangePct, minimumProgressPct: source?.rules.minimumProgressPct ?? template.rules.minimumProgressPct,
    notifyOnDeliveryRisk: source?.rules.notifyOnDeliveryRisk ?? template.rules.notifyOnDeliveryRisk, note: "",
    fixtures: JSON.stringify(source?.fixtures || template.fixtures, null, 2),
  });
  const [error, setError] = useState("");
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [followUpQuestions, setFollowUpQuestions] = useState<string[]>([]);
  const [followUpAnswers, setFollowUpAnswers] = useState<Record<string, string>>({});
  const [evaluating, setEvaluating] = useState(false);
  const field = (name: keyof typeof draft, value: string | number | boolean) => {
    setDraft(current => ({ ...current, [name]: value }));
    setEvaluation(null);
    setFollowUpQuestions([]);
    setFollowUpAnswers({});
  };
  const lines = (text: string) => text.split("\n").map(value => value.trim()).filter(Boolean);
  const list = (text: string) => text.split(",").map(value => value.trim()).filter(Boolean);
  const evaluationDraft = () => skillAuthoringEvaluationSchema.parse({
    skillId: draft.skillId, skillKind: draft.skillKind, name: draft.name, description: draft.description,
    instructions: draft.instructions, segmentIds: list(draft.segments), projectTypes: list(draft.projectTypes),
    triggers: list(draft.triggers), dependencies: list(draft.dependencies), fixtures: JSON.parse(draft.fixtures),
    rules: { materialChangePct: Number(draft.materialChangePct), minimumProgressPct: Number(draft.minimumProgressPct), notifyOnDeliveryRisk: draft.notifyOnDeliveryRisk },
    profile: { owner: draft.owner, agent: draft.agent, value: draft.value, inputs: lines(draft.inputs), outputs: lines(draft.outputs),
      tools: lines(draft.tools), references: lines(draft.references),
      opportunityTypes: lines(draft.opportunityTypes) as ("innovation" | "revenue-generating" | "cost-reduction" | "efficiency")[],
      regulatoryTags: lines(draft.regulatoryTags), reviewerResponsibilities: lines(draft.reviewerResponsibilities),
      controls: lines(draft.controls), strengths: lines(draft.strengths), limitations: lines(draft.limitations) },
     authoringAnswers: followUpQuestions.map(question => ({ question, answer: followUpAnswers[question] || "" })),
  });
  const evaluate = async () => {
    try {
      setError(""); setEvaluation(null); setEvaluating(true);
      const result = await onEvaluate(evaluationDraft());
      setEvaluation(result);
      setFollowUpQuestions(result.followUpQuestions);
      setFollowUpAnswers(current => Object.fromEntries(result.followUpQuestions.map(question => [question, current[question] || ""])));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Evaluation failed. No draft was saved."); }
    finally { setEvaluating(false); }
  };
  const chooseTemplate = (kind: ValueSkillAuthoringKind) => {
    const next = VALUE_SKILL_AUTHORING_TEMPLATES[kind], p = next.profile!;
    setDraft(current => ({
      ...current, skillKind: kind, skillId: kind === "opportunity-product" ? "opportunity-product-planning" :
        kind === "business-case" ? "business-case-analysis" : "",
      name: next.name, description: next.description, instructions: next.instructions, owner: p.owner, agent: p.agent,
      value: p.value, inputs: p.inputs.join("\n"), outputs: p.outputs.join("\n"), tools: p.tools?.join("\n") || "",
      references: p.references?.join("\n") || "", opportunityTypes: p.opportunityTypes?.join("\n") || "",
      regulatoryTags: p.regulatoryTags?.join("\n") || "", reviewerResponsibilities: p.reviewerResponsibilities?.join("\n") || "",
      controls: p.controls.join("\n"), strengths: p.strengths.join("\n"), limitations: p.limitations.join("\n"),
      dependencies: next.dependencies.join(", "), segments: "", projectTypes: "", triggers: next.triggers.join(", "),
      materialChangePct: next.rules.materialChangePct, minimumProgressPct: next.rules.minimumProgressPct,
      notifyOnDeliveryRisk: next.rules.notifyOnDeliveryRisk, fixtures: JSON.stringify(next.fixtures, null, 2),
    }));
    setEvaluation(null); setFollowUpQuestions([]); setFollowUpAnswers({}); setError("");
  };
  return <form className="av-profile-editor" data-testid="skill-profile-editor" onSubmit={event => {
    event.preventDefault();
    try {
       if (!evaluation) throw new Error("Evaluate this skill draft before saving.");
       if (followUpQuestions.some(question => !followUpAnswers[question]?.trim()))
         throw new Error("Answer each evaluator question, then evaluate again before saving.");
       const evaluationRecord = [
         `Authoring evaluation: ${evaluation.summary}`,
         ...evaluation.gaps.map(gap => `Gap: ${gap}`),
         ...followUpQuestions.map(question => `Follow-up: ${question}\nAuthor response: ${followUpAnswers[question]}`),
       ].join("\n");
       const command = valueOperationsCommandSchema.parse({
        type: "draft-skill", skillId: draft.skillId, skillKind: draft.skillKind, name: draft.name, description: draft.description,
        instructions: draft.instructions, segmentIds: list(draft.segments), projectTypes: list(draft.projectTypes),
        triggers: list(draft.triggers), dependencies: list(draft.dependencies), fixtures: JSON.parse(draft.fixtures),
        rules: { materialChangePct: Number(draft.materialChangePct), minimumProgressPct: Number(draft.minimumProgressPct), notifyOnDeliveryRisk: draft.notifyOnDeliveryRisk },
        profile: { owner: draft.owner, agent: draft.agent, value: draft.value, inputs: lines(draft.inputs), outputs: lines(draft.outputs),
          tools: lines(draft.tools), references: lines(draft.references),
          opportunityTypes: lines(draft.opportunityTypes) as ("innovation" | "revenue-generating" | "cost-reduction" | "efficiency")[],
          regulatoryTags: lines(draft.regulatoryTags),
          reviewerResponsibilities: lines(draft.reviewerResponsibilities),
           controls: lines(draft.controls), strengths: lines(draft.strengths), limitations: lines(draft.limitations) },
         note: `${draft.note}\n\n${evaluationRecord}`.slice(0, 3000),
      });
      setError(""); onCommand(command);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Check the skill fields and fixtures."); }
  }}>
    <header><h3>{source ? `Draft a revision of ${source.name}` : "Create from an editable best-practice template"}</h3><p>Templates provide a guided starting point, not a blank page. Evaluate gaps and follow-up questions before explicitly saving; saving creates a new immutable version. Testing, review and activation are separate recorded actions.</p></header>
    <div className="av-profile-fields">
      {!source && <label>Best-practice template<select value={draft.skillKind} onChange={event => chooseTemplate(event.target.value as ValueSkillAuthoringKind)}>
        <option value="opportunity-product">Opportunity / Product skill</option><option value="business-case">Business Case skill</option><option value="general">General value skill</option>
      </select></label>}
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
    <section aria-label="Managed LLM skill evaluation">
      <button className="av-button" type="button" disabled={pending || evaluating} onClick={() => void evaluate()}>{evaluating ? "Evaluating…" : "Evaluate with managed LLM"}</button>
      <p>Evaluation identifies authoring gaps and asks follow-up questions. It does not save, test, approve or activate this skill.</p>
       {evaluation && <div role="status"><b>Evaluation</b><p>{evaluation.summary}</p><h4>Gaps</h4>{evaluation.gaps.length ? <ul>{evaluation.gaps.map((item, i) => <li key={i}>{item}</li>)}</ul> : <p>No material gaps identified.</p>}{!followUpQuestions.length && <p>No follow-up questions.</p>}</div>}
       {followUpQuestions.length > 0 && <div className="av-profile-wide"><h4>Evaluator follow-up · answer each item, then evaluate again</h4>
         {followUpQuestions.map((question, index) => <label key={`${question}-${index}`}>{question}<textarea rows={2} value={followUpAnswers[question] || ""} onChange={event => {
           setFollowUpAnswers(current => ({ ...current, [question]: event.target.value }));
           setEvaluation(null);
         }} /></label>)}
       </div>}
    </section>
    {error && <p role="alert">{error}</p>}
     <footer><button className="av-button av-button-primary" disabled={pending || !evaluation || followUpQuestions.some(question => !followUpAnswers[question]?.trim())} type="submit">Save new draft version</button><button className="av-button" type="button" onClick={onCancel}>Close editor</button></footer>
  </form>;
}
