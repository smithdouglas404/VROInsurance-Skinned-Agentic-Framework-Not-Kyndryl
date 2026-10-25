import { createRequire } from "node:module";
import { dirname } from "node:path";
import type { EccCatalogEntry } from "@shared/eccSkillFormat";
import type { ValueSkillAuthoringKind, ValueSkillAuthoringTemplate } from "@shared/valueOperations";
import type { EccSkillCaseLink } from "@shared/eccSkillFormat";

export type EccAllianzSkillMetadata = {
  entryName: string;
  skillId: string;
  versionId: string;
  skillKind: ValueSkillAuthoringKind;
  active: boolean;
  caseLinks: EccSkillCaseLink[];
};

export type EccAllianzCaseOption = {
  caseId: string;
  name: string;
  stage: string;
  phase: "opportunity-product" | "business-case";
};

type EccDashboardData = {
  agents: unknown[];
  skills: unknown[];
  commands: unknown[];
  rules: unknown[];
  mcps: unknown[];
  hooks: unknown[];
};

type EccDashboardModule = {
  loadAgents(root: string): unknown[];
  loadSkills(root: string): unknown[];
  loadCommands(root: string): unknown[];
  loadRules(root: string): unknown[];
  loadMcps(root: string): unknown[];
  loadHooks(root: string): unknown[];
  renderHTML(data: EccDashboardData): string;
};

const appRequire = createRequire(`${process.cwd()}/package.json`);
const eccPackageRoot = dirname(appRequire.resolve("ecc-universal/package.json"));
const eccDashboard = appRequire("ecc-universal/scripts/dashboard-web.js") as EccDashboardModule;
let cachedDashboardData: EccDashboardData | null = null;
let cachedDashboardHtml: string | null = null;

function baseDashboardData(): EccDashboardData {
  if (!cachedDashboardData) {
    cachedDashboardData = {
      agents: eccDashboard.loadAgents(eccPackageRoot),
      skills: eccDashboard.loadSkills(eccPackageRoot),
      commands: eccDashboard.loadCommands(eccPackageRoot),
      rules: eccDashboard.loadRules(eccPackageRoot),
      mcps: eccDashboard.loadMcps(eccPackageRoot),
      hooks: eccDashboard.loadHooks(eccPackageRoot),
    };
  }
  return cachedDashboardData;
}

function openSkillsTabByDefault(html: string): string {
  const marker = "handleRoute();\n</script>";
  if (!html.includes(marker)) throw new Error("ECC dashboard startup marker was not found.");
  return html.replace(marker,
    `handleRoute();\nif (!location.hash) showTab('skills', document.querySelector('.nav-it[data-tab="skills"]'));\n</script>`);
}

function safeInlineJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function addAllianzSkillControls(
  html: string,
  templates: Partial<Record<ValueSkillAuthoringKind, ValueSkillAuthoringTemplate>>,
  skillMetadata: EccAllianzSkillMetadata[],
  caseOptions: EccAllianzCaseOption[],
): string {
  const marker = "</body>";
  if (!html.includes(marker)) throw new Error("ECC dashboard body marker was not found.");
  const controls = `<script>window.__ALLIANZ_SKILL_TEMPLATES=${safeInlineJson(templates)};window.__ALLIANZ_SKILL_METADATA=${safeInlineJson(skillMetadata)};window.__ALLIANZ_CASE_OPTIONS=${safeInlineJson(caseOptions)};</script><script src="/ecc-dashboard-allianz.js"></script>`;
  return html.replace(marker, `${controls}</body>`);
}

/**
 * Render ECC's original dashboard with Allianz's database-owned skill
 * documents and a thin adapter for the app's versioned authoring/governance
 * commands. The bundled ECC catalog remains the source for its agents,
 * commands, rules, MCPs and hooks.
 */
export function renderEccCapabilitiesDashboard(
  allianzSkills: EccCatalogEntry[] = [],
  templates: Partial<Record<ValueSkillAuthoringKind, ValueSkillAuthoringTemplate>> = {},
  skillMetadata: EccAllianzSkillMetadata[] = [],
  caseOptions: EccAllianzCaseOption[] = [],
): string {
  const data = baseDashboardData();
  cachedDashboardHtml ??= eccDashboard.renderHTML(data);
  if (!allianzSkills.length)
    return addAllianzSkillControls(openSkillsTabByDefault(cachedDashboardHtml), templates, skillMetadata, caseOptions);

  const skills = [...(data.skills as EccCatalogEntry[]), ...allianzSkills];
  const safeSkillsJson = safeInlineJson(skills);
  const result = cachedDashboardHtml.replace(/^const SKILLS = .*;$/m, () => `const SKILLS = ${safeSkillsJson};`);
  if (result === cachedDashboardHtml) throw new Error("ECC dashboard skill data insertion point was not found.");
  return addAllianzSkillControls(openSkillsTabByDefault(result), templates, skillMetadata, caseOptions);
}
