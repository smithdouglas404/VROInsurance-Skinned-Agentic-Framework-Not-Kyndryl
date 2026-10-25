import { createHash } from "node:crypto";
import type { ValueSkill } from "./valueOperations";

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => [key, canonical(entry)]));
  }
  return value;
}

/** Stable SHA-256 of a skill's executable and authoring content; version metadata is tracked separately. */
export function valueSkillContentHash(skill: Pick<ValueSkill,
  "skillId" | "skillKind" | "name" | "description" | "instructions" | "segmentIds" | "projectTypes" |
  "triggers" | "dependencies" | "rules" | "fixtures" | "profile">): string {
  const content = canonical({
    skillId: skill.skillId,
    skillKind: skill.skillKind || "general",
    name: skill.name,
    description: skill.description,
    instructions: skill.instructions,
    segmentIds: skill.segmentIds,
    projectTypes: skill.projectTypes,
    triggers: skill.triggers,
    dependencies: skill.dependencies,
    rules: skill.rules,
    fixtures: skill.fixtures,
    profile: skill.profile || null,
  });
  return createHash("sha256").update(JSON.stringify(content)).digest("hex");
}
