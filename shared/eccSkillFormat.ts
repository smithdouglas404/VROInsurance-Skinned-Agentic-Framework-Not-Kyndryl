import type { ValueSkill } from "./valueOperations";
import { valueSkillContentHash } from "./valueSkillFingerprint";

export type EccCatalogEntry = { n: string; d: string; b: string };

export type EccSkillCaseExecution = {
  id: string;
  at: string;
  type: string;
  summary: string;
  status: string;
  reviews: { id: string; kind: string; status: string; title: string }[];
};

export type EccSkillCaseLink = {
  caseId: string;
  name: string;
  stage: string;
  phase: "opportunity-product" | "business-case";
  href: string;
  projectId?: string | null;
  projectName?: string | null;
  projectHref?: string | null;
  executions?: EccSkillCaseExecution[];
};

export function valueSkillAsEccSourceFile(skill: ValueSkill): string {
  const phase = skill.skillKind === "opportunity-product" ? "Opportunity / Product"
    : skill.skillKind === "business-case" ? "Business Case" : "General";
  const source = skill.source || "Allianz Value Operations (existing skill record)";
  const contentHash = skill.contentHash || valueSkillContentHash(skill);
  const yamlString = (value: string) => JSON.stringify(value);
  const profileSection = skill.profile
    ? `\n## Skill Profile\n\`\`\`json\n${JSON.stringify(skill.profile, null, 2)}\n\`\`\`\n`
    : "";
  return [
    "---",
    `name: ${yamlString(`allianz-${skill.skillId}-v${skill.version}`)}`,
    `description: ${yamlString(skill.description)}`,
    "metadata:",
    `  source: ${yamlString(source)}`,
    `  version: ${yamlString(String(skill.version))}`,
    `  content_sha256: ${yamlString(contentHash)}`,
    `  phase: ${yamlString(phase)}`,
    "---",
    "",
    `# ${skill.name}`,
    "",
    "## Purpose",
    skill.description,
    "",
    "## Instructions",
    skill.instructions,
    "",
    "## Applicability",
    `- Phase: ${phase}`,
    `- Segments: ${skill.segmentIds.length ? skill.segmentIds.join(", ") : "Not specified"}`,
    `- Project types: ${skill.projectTypes.length ? skill.projectTypes.join(", ") : "Not specified"}`,
    `- Triggers: ${skill.triggers.join(", ")}`,
    `- Dependencies: ${skill.dependencies.length ? skill.dependencies.join(", ") : "None"}`,
    "",
    "## Value Rules",
    "```json",
    JSON.stringify(skill.rules, null, 2),
    "```",
    "",
    "## Evaluation Fixtures",
    "```json",
    JSON.stringify(skill.fixtures, null, 2),
    "```",
    profileSection,
    `## Version History\n- Version: ${skill.version}\n- Created: ${skill.createdAt}\n- Author: ${skill.author}\n- Change reason: ${skill.changeReason}`,
  ].join("\n");
}

export function valueSkillAsEccCatalogEntry(input: {
  skill: ValueSkill;
  isActive: boolean;
  hasNewerVersion: boolean;
  caseLinks: EccSkillCaseLink[];
  lastTest?: { passed: boolean; at: string };
}): EccCatalogEntry {
  const { skill } = input;
  const phase = skill.skillKind === "opportunity-product" ? "Opportunity / Product"
    : skill.skillKind === "business-case" ? "Business Case" : "General";
  const status = input.isActive ? "Active" : input.hasNewerVersion ? "Historical" : "Not active";
  const caseNames = input.caseLinks.map(link => link.name);
  const summary = [
    "Allianz",
    phase,
    `Version ${skill.version}`,
    status,
    caseNames.length ? `Used by ${caseNames.length} Business Case${caseNames.length === 1 ? "" : "s"}` : "",
  ].filter(Boolean).join(" · ");
  const caseSection = input.caseLinks.length
    ? `\n## Linked opportunities and Business Cases\n${input.caseLinks.map(link =>
      `- ${link.phase === "opportunity-product" ? "Opportunity" : "Business Case"}: ${link.name} — ${link.stage}${link.projectName ? ` · Project: ${link.projectName}` : ""}`).join("\n")}\n`
    : "";
  const executionHistory = input.caseLinks.flatMap(link => (link.executions || []).map(execution => ({
    caseName: link.name, execution,
  })));
  const executionSection = executionHistory.length
    ? `\n## Execution History\n${executionHistory.map(({ caseName, execution }) =>
      `- ${caseName} · ${execution.type} · ${execution.at} · ${execution.status}: ${execution.summary}${execution.reviews.length
        ? `\n  Reviews: ${execution.reviews.map(review => `${review.title} (${review.status})`).join("; ")}` : ""}`).join("\n")}\n`
    : "";
  const testSection = input.lastTest
    ? `\n## Latest Test\n- Result: ${input.lastTest.passed ? "Passed" : "Failed"}\n- Recorded: ${input.lastTest.at}\n`
    : "";
  const computedHash = valueSkillContentHash(skill);
  if (skill.contentHash && skill.contentHash !== computedHash)
    throw new Error(`ECC skill integrity check failed for ${skill.skillId} v${skill.version}.`);
  const markdown = [
    skill.eccSourceFile || valueSkillAsEccSourceFile(skill),
    caseSection,
    executionSection,
    testSection,
    `\n## Current Status\n- ${status}`,
  ].join("\n");

  return {
    n: `allianz-${skill.skillId}-v${skill.version}`,
    d: `${summary} · ${skill.description}`,
    b: markdown,
  };
}
