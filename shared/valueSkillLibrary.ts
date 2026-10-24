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
  const defaults: ValueSkillProfile = {
    owner: skill.author, agent: "Value assessment agent", value: skill.description,
    inputs: skill.triggers.map(trigger => trigger === "measurement" ? "Owned baseline, target, current measurement and reporting period"
      : trigger === "delivery" ? "Linked project delivery status and operational signals"
      : "Business Case scope, investment criteria, answers and evidence"),
    outputs: ["Version-linked findings and rule evaluations", "Recommendations and accountable human follow-up"],
    controls: ["Tenant and reviewer authorization", "Separate sponsor and investment approval", "Explicit amendment of approved baselines"],
    tools: [
      ...(skill.triggers.includes("investment") ? ["Business Case intake and gate-eligibility validators"] : []),
      ...(skill.triggers.includes("measurement") ? ["Baseline, target and material-change evaluator"] : []),
      ...(skill.triggers.includes("delivery") ? ["Linked project status and saved change-event context"] : []),
      "Versioned deterministic fixture runner",
    ],
    references: [],
    opportunityTypes: [],
    regulatoryTags: [],
    reviewerResponsibilities: [
      "The assigned business sponsor reviews scope and evidence; this review does not authorize funding.",
      "A company Admin or CFO decides the investment gate; an assigned owner responds to material follow-up.",
      "Approved-baseline amendments require a separate authorized Admin review.",
    ],
    strengths: ["Reusable, version-pinned assessment", "Testable deterministic controls"],
    limitations: ["Recommendations do not authorize investment", "Native provider execution is configured separately"],
  };
  const saved = skill.profile;
  return {
    ...defaults,
    ...saved,
    tools: saved?.tools?.length ? saved.tools : defaults.tools,
    references: saved?.references ?? defaults.references,
    opportunityTypes: saved?.opportunityTypes ?? defaults.opportunityTypes,
    regulatoryTags: saved?.regulatoryTags ?? defaults.regulatoryTags,
    reviewerResponsibilities: saved?.reviewerResponsibilities?.length ? saved.reviewerResponsibilities : defaults.reviewerResponsibilities,
  };
}

const valueSkillProfileFields: Array<keyof ValueSkillProfile> = [
  "owner", "agent", "value", "inputs", "outputs", "controls", "tools", "references",
  "opportunityTypes", "regulatoryTags", "reviewerResponsibilities", "strengths", "limitations",
];

/** Shows how a saved version inherits application defaults and which fields its version explicitly overrides. */
export function valueSkillProfileLineage(skill: ValueSkill) {
  const inherited = valueSkillProfile({ ...skill, profile: undefined });
  const effective = valueSkillProfile(skill);
  const overriddenFields = valueSkillProfileFields.filter(field =>
    JSON.stringify(effective[field]) !== JSON.stringify(inherited[field]));
  return {
    base: "Application-managed core profile",
    origin: skill.profile ? `Saved profile on ${skill.skillId} v${skill.version} · ${skill.author}` : `Application defaults for ${skill.skillId}`,
    inheritedFields: valueSkillProfileFields.filter(field => !overriddenFields.includes(field)),
    overriddenFields,
  };
}

export type ValueSkillCatalogFilters = {
  segmentId?: string;
  stage?: string;
  projectType?: string;
  status?: string;
  search?: string;
};

export function filterValueSkillCatalog(
  skills: ValueSkill[],
  state: Pick<ValueOperationsState, "activeSkills" | "skillHistory">,
  filters: ValueSkillCatalogFilters,
) {
  const search = (filters.search || "").trim().toLowerCase();
  return skills.filter(skill => {
    const status = valueSkillStatus(state, skill);
    const active = state.activeSkills[skill.skillId] === skill.id;
    const matchesSegment = !filters.segmentId || skill.segmentIds.length === 0 || skill.segmentIds.includes(filters.segmentId);
    const matchesStage = !filters.stage || skill.triggers.includes(filters.stage);
    const matchesProjectType = !filters.projectType || skill.projectTypes.length === 0 || skill.projectTypes.includes(filters.projectType);
    const matchesStatus = !filters.status || filters.status === "all" ||
      (filters.status === "active" ? active && status === "active" : status === filters.status);
    const matchesSearch = !search || `${skill.name} ${skill.description} ${skill.triggers.join(" ")}`.toLowerCase().includes(search);
    return matchesSegment && matchesStage && matchesProjectType && matchesStatus && matchesSearch;
  });
}

/** Suggest only active, applicable skills with explicit metadata matches; a person still chooses the bundle. */
export function suggestValueSkills(
  skills: ValueSkill[],
  activeVersions: Record<string, string>,
  intake: BusinessCaseIntake,
) {
  const normalize = (value: string) => value.trim().toLowerCase();
  const requestedRegulations = new Set([
    ...(intake.regulatoryContext ?? []).map(normalize),
    ...(intake.isRegulatory ? ["regulatory"] : []),
  ]);
  return skills.flatMap(skill => {
    if (activeVersions[skill.skillId] !== skill.id) return [];
    if (intake.skillBundle.some(pin => pin.skillId === skill.skillId)) return [];
    const profile = valueSkillProfile(skill);
    const matchedRegulations = (profile.regulatoryTags ?? []).filter(tag => requestedRegulations.has(normalize(tag)));
    const matchedOpportunityType = !!intake.opportunityType &&
      (profile.opportunityTypes ?? []).includes(intake.opportunityType);
    if ((profile.opportunityTypes ?? []).length && !matchedOpportunityType) return [];
    if (skill.segmentIds.length && !skill.segmentIds.includes(intake.divisionId)) return [];
    if (skill.projectTypes.length && !skill.projectTypes.includes(intake.accountingType)) return [];
    if ((profile.regulatoryTags ?? []).length && !matchedRegulations.length) return [];
    const reasons = [
      ...(skill.segmentIds.includes(intake.divisionId) ? ["Segment match"] : []),
      ...(skill.projectTypes.includes(intake.accountingType) ? ["Work type match"] : []),
      ...(matchedOpportunityType && intake.opportunityType ? [`Opportunity type: ${intake.opportunityType.replaceAll("-", " ")}`] : []),
      ...matchedRegulations.map(tag => `Regulation: ${tag}`),
    ];
    return reasons.length ? [{ skill, reasons }] : [];
  }).sort((a, b) => b.reasons.length - a.reasons.length || a.skill.name.localeCompare(b.skill.name)).slice(0, 6);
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
  const indexBySkillId = new Map(skills.map((skill, index) => [skill.skillId, index]));
  for (const [index, skill] of skills.entries()) {
    for (const dependency of skill.dependencies) {
      const dependencyIndex = indexBySkillId.get(dependency);
      if (dependencyIndex === undefined) throw new Error(`Include all dependencies of ${skill.name}.`);
      if (dependencyIndex > index) throw new Error(`${dependency} must appear before ${skill.skillId} in the skill bundle.`);
    }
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
  const preferred = ["opportunity-discovery", "opportunity-planning", "benefit-assurance"]
    .filter(id => Boolean(activeSkills[id]));
  const measurement = skills.find(skill =>
    activeSkills[skill.skillId] === skill.id && skill.triggers.includes("measurement"));
  if (measurement && !preferred.includes(measurement.skillId)) preferred.push(measurement.skillId);
  return activeSkillPins(skills, activeSkills, preferred);
}
