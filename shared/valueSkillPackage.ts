import type { ValueSkill } from "./valueOperations";
import { valueSkillProfile } from "./valueSkillLibrary";

/** Export a saved skill definition only; no case, project, person or financial records enter the package. */
export function renderValueSkillPackage(skill: ValueSkill): string {
  const profile = valueSkillProfile(skill);
  return [
    "---", `name: ${skill.skillId}`, `version: ${skill.version}`, `author: ${skill.author}`,
    `created: ${skill.createdAt}`, "---", "", `# ${skill.name}`, "", skill.description, "",
    "## Purpose and value", profile.value, "", "## Owner and agent",
    `- Owner/contact: ${profile.owner}`, `- Agent: ${profile.agent}`, "",
    "## Applicability", `- Segments: ${skill.segmentIds.join(", ") || "All configured segments"}`,
    `- Project types: ${skill.projectTypes.join(", ") || "All configured project types"}`,
    `- Opportunity types: ${profile.opportunityTypes?.join(", ") || "No opportunity-type restriction"}`,
    `- Regulations and control areas: ${profile.regulatoryTags?.join(", ") || "No regulation tags configured"}`,
    `- Triggers: ${skill.triggers.join(", ")}`, `- Dependencies: ${skill.dependencies.join(", ") || "None"}`, "",
    "## Required inputs", ...profile.inputs.map(value => `- ${value}`), "", "## Instructions", skill.instructions, "",
    "## Application tools and validators", ...(profile.tools || []).map(value => `- ${value}`), "",
    "## Reference files and source links", ...(profile.references?.length ? profile.references : ["No reference files or source links are attached to this saved version."]).map(value => `- ${value}`), "",
    "## Deterministic controls", ...profile.controls.map(value => `- ${value}`),
    "", "## Version rules", "```json", JSON.stringify(skill.rules, null, 2), "```",
    "", "## Expected outputs", ...profile.outputs.map(value => `- ${value}`),
    "", "## Reviewer responsibilities", ...(profile.reviewerResponsibilities || []).map(value => `- ${value}`), "",
    "## Test fixtures", "```json", JSON.stringify(skill.fixtures, null, 2), "```", "",
    "Execution history is kept separately in the application.",
    "This export contains the saved skill version only. It excludes case, project, personal and financial records and credentials.",
    "This package is an application-owned skill representation; it does not claim native Claude Skills execution.",
  ].join("\n");
}
