import type { BusinessCaseIntake } from "./businessCaseLifecycle";
import type { ValueOperationsState, ValueSkill, ValueSkillProfile } from "./valueOperations";

export function valueSkillStatus(state: Pick<ValueOperationsState, "activeSkills" | "skillHistory">, skill: ValueSkill) {
  if (state.activeSkills[skill.skillId] === skill.id) return "active";
  const latest = (state.skillHistory || []).find(item => item.versionId === skill.id &&
    ["draft", "test", "review", "activate", "retire"].includes(item.type));
  if (latest?.type === "retire") return "retired";
  return latest?.type === "review" || latest?.type === "activate" ? "reviewed" : "draft";
}

/** Legacy versions expose the application contract without rewriting their saved metadata. */
export function valueSkillProfile(skill: ValueSkill): ValueSkillProfile {
  return skill.profile || {
    owner: skill.author, agent: "Value assessment agent", value: skill.description,
    inputs: skill.triggers.map(trigger => trigger === "measurement" ? "Owned baseline, target, current measurement and reporting period"
      : trigger === "delivery" ? "Linked project delivery status and operational signals"
      : "Business Case scope, investment criteria, answers and evidence"),
    outputs: ["Version-linked findings and rule evaluations", "Recommendations and accountable human follow-up"],
    controls: ["Tenant and reviewer authorization", "Separate sponsor and investment approval", "Explicit amendment of approved baselines"],
    strengths: ["Reusable, version-pinned assessment", "Testable deterministic controls"],
    limitations: ["Recommendations do not authorize investment", "Native provider execution is configured separately"],
  };
}

export function validateValueSkillBundle(state: ValueOperationsState, intake: BusinessCaseIntake, previous?: BusinessCaseIntake) {
  const previousIds = new Set(previous?.skillBundle.map(pin => `${pin.skillId}:${Number(pin.version)}`));
  const skills = intake.skillBundle.map(pin => {
    if (!/^[1-9]\d*(?:\.0)?$/.test(pin.version)) throw new Error(`Choose a saved version for ${pin.skillId}.`);
    const skill = state.skills.find(item => item.id === `${pin.skillId}:${Number(pin.version)}`);
    if (!skill) throw new Error(`The selected skill ${pin.skillId} v${pin.version} is not in this company library.`);
    if (!previousIds.has(skill.id) && (state.activeSkills[skill.skillId] !== skill.id || valueSkillStatus(state, skill) === "retired"))
      throw new Error(`Choose the active version of ${skill.skillId}; existing case pins are preserved.`);
    if (skill.segmentIds.length && !skill.segmentIds.includes(intake.divisionId)) throw new Error(`${skill.name} does not apply to this segment.`);
    if (skill.projectTypes.length && !skill.projectTypes.includes(intake.accountingType)) throw new Error(`${skill.name} does not apply to this project type.`);
    return skill;
  });
  if (new Set(skills.map(skill => skill.skillId)).size !== skills.length) throw new Error("Attach one version per skill.");
  for (const skill of skills) {
    if (skill.dependencies.some(dep => !skills.some(item => item.skillId === dep))) throw new Error(`Include all dependencies of ${skill.name}.`);
  }
  const hasMeasurementControl = skills.some(skill => skill.triggers.includes("measurement"));
  const sameSavedBundle = previous !== undefined &&
    previous.skillBundle.length === intake.skillBundle.length &&
    previous.skillBundle.every(pin => intake.skillBundle.some(item =>
      item.skillId === pin.skillId && Number(item.version) === Number(pin.version)));
  const previousHadMeasurementControl = previous?.skillBundle.some(pin =>
    state.skills.find(skill => skill.id === `${pin.skillId}:${Number(pin.version)}`)?.triggers.includes("measurement")) ?? false;
  if (!hasMeasurementControl && !(sameSavedBundle && !previousHadMeasurementControl)) {
    throw new Error("Add an active measurement skill so the case can evaluate its KPIs and route material changes for review.");
  }
  return skills;
}

export function activeSkillPins(skills: ValueSkill[], activeSkills: Record<string, string>, ids: string[]) {
  const bundle: BusinessCaseIntake["skillBundle"] = [];
  const visiting = new Set<string>();
  const add = (id: string) => {
    if (bundle.some(pin => pin.skillId === id)) return;
    if (visiting.has(id)) throw new Error("The active skill dependency graph contains a cycle.");
    const skill = skills.find(item => item.id === activeSkills[id]);
    if (!skill) throw new Error(`No active version is available for ${id}.`);
    visiting.add(id);
    skill.dependencies.forEach(add);
    visiting.delete(id);
    bundle.push({ skillId: skill.skillId, version: String(skill.version), trigger: skill.triggers.join(", "),
      dependsOn: [...skill.dependencies], responsibility: skill.name });
  };
  ids.forEach(add);
  return bundle;
}

/** Seed a new case with the active KPI assurance skill, even if its default profile was retired. */
export function defaultValueSkillPins(skills: ValueSkill[], activeSkills: Record<string, string>) {
  const preferred = ["opportunity-discovery", "benefit-assurance"].filter(id => Boolean(activeSkills[id]));
  const measurement = skills.find(skill =>
    activeSkills[skill.skillId] === skill.id && skill.triggers.includes("measurement"));
  if (measurement && !preferred.includes(measurement.skillId)) preferred.push(measurement.skillId);
  return activeSkillPins(skills, activeSkills, preferred);
}
