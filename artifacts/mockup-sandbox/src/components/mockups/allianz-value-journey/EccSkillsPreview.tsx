import { useMemo } from "react";
import type { CatalogSkill, SkillUsageRecord } from "./_SkillCatalog";
import dashboardSource from "../../../../../../node_modules/ecc-universal/scripts/dashboard-web.js?raw";
import "./EccSkillsPreview.css";

type EccEntry = { n: string; d: string; b: string };
type EccDashboardData = {
  agents: unknown[];
  skills: EccEntry[];
  commands: unknown[];
  rules: unknown[];
  mcps: unknown[];
  hooks: unknown[];
};

const rawFiles = {
  ...import.meta.glob("../../../../../../node_modules/ecc-universal/agents/*.md", { eager: true, query: "?raw", import: "default" }),
  ...import.meta.glob("../../../../../../node_modules/ecc-universal/skills/*/SKILL.md", { eager: true, query: "?raw", import: "default" }),
  ...import.meta.glob("../../../../../../node_modules/ecc-universal/commands/*.md", { eager: true, query: "?raw", import: "default" }),
  ...import.meta.glob("../../../../../../node_modules/ecc-universal/rules/**/*.md", { eager: true, query: "?raw", import: "default" }),
  ...import.meta.glob("../../../../../../node_modules/ecc-universal/mcp-configs/*.json", { eager: true, query: "?raw", import: "default" }),
  ...import.meta.glob("../../../../../../node_modules/ecc-universal/.mcp.json", { eager: true, query: "?raw", import: "default" }),
  ...import.meta.glob("../../../../../../node_modules/ecc-universal/hooks/*.json", { eager: true, query: "?raw", import: "default" }),
} as Record<string, string>;

const packageRoot = "/workspace/node_modules/ecc-universal";
const packageFile = new Map(Object.entries(rawFiles).map(([key, value]) => [
  key.replace(/\\/g, "/").slice(key.replace(/\\/g, "/").indexOf("node_modules/ecc-universal/") + "node_modules/ecc-universal/".length),
  value,
]));

const pathShim = {
  join: (...parts: string[]) => parts.join("/").replace(/\/+/g, "/"),
};

const relativePath = (value: string) => value.replace(/\\/g, "/").replace(/^.*?node_modules\/ecc-universal\//, "");
const filesIn = (directory: string) => {
  const prefix = `${relativePath(directory).replace(/\/$/, "")}/`;
  return [...packageFile.keys()].filter((path) => path.startsWith(prefix));
};
const fileShim = {
  existsSync: (value: string) => packageFile.has(relativePath(value)) || filesIn(value).length > 0,
  readdirSync: (value: string) => {
    const prefix = `${relativePath(value).replace(/\/$/, "")}/`;
    return [...new Set(filesIn(value).map((file) => file.slice(prefix.length).split("/")[0]))].sort();
  },
  statSync: (value: string) => ({ isDirectory: () => !packageFile.has(relativePath(value)) && filesIn(value).length > 0 }),
  readFileSync: (value: string) => packageFile.get(relativePath(value)) ?? "",
};

function extractFunction(name: string) {
  const start = dashboardSource.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`ECC packaged dashboard function is missing: ${name}`);
  const nextFunction = dashboardSource.indexOf("\nfunction ", start + 1);
  const nextLanguageBlock = dashboardSource.indexOf("\nconst LANG =", start + 1);
  const next = [nextFunction, nextLanguageBlock].filter((index) => index >= 0).sort((a, b) => a - b)[0] ?? -1;
  return dashboardSource.slice(start, next < 0 ? dashboardSource.length : next);
}

function compilePackageFunction<T extends (...args: any[]) => any>(name: string, parameters: string[], values: unknown[]) {
  return new Function(...parameters, `return (${extractFunction(name)});`)(...values) as T;
}

function normalizeTools(value: string) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return value.replace(/^\[|\]$/g, "").split(",").map((item) => item.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
  }
}

function loadPackageDashboardData(): EccDashboardData {
  const readFrontmatter = compilePackageFunction("readFrontmatter", ["fs", "normalizeAgentTools"], [fileShim, normalizeTools]);
  const readSkill = compilePackageFunction("readSkill", ["fs", "readFrontmatter"], [fileShim, readFrontmatter]);
  const loadAgents = compilePackageFunction("loadAgents", ["fs", "path", "readFrontmatter", "normalizeAgentTools"], [fileShim, pathShim, readFrontmatter, normalizeTools]);
  const loadSkills = compilePackageFunction("loadSkills", ["fs", "path", "readSkill"], [fileShim, pathShim, readSkill]);
  const loadCommands = compilePackageFunction("loadCommands", ["fs", "path", "readFrontmatter"], [fileShim, pathShim, readFrontmatter]);
  const loadRules = compilePackageFunction("loadRules", ["fs", "path"], [fileShim, pathShim]);
  const loadMcps = compilePackageFunction("loadMcps", ["fs", "path"], [fileShim, pathShim]);
  const readHooksConfig = (hooksPath: string) => {
    const current = JSON.parse(fileShim.readFileSync(hooksPath));
    const metadataPath = pathShim.join(hooksPath.slice(0, hooksPath.lastIndexOf("/")), "hooks.metadata.json");
    const metadata = JSON.parse(fileShim.readFileSync(metadataPath));
    for (const [event, entries] of Object.entries(current.hooks ?? {})) {
      const eventMetadata = metadata.entries?.[event];
      if (!Array.isArray(entries) || !Array.isArray(eventMetadata)) continue;
      current.hooks[event] = entries.map((entry: Record<string, unknown>, index: number) => ({
        ...entry,
        ...(typeof eventMetadata[index]?.id === "string" ? { id: eventMetadata[index].id } : {}),
        ...(typeof eventMetadata[index]?.description === "string" ? { description: eventMetadata[index].description } : {}),
      }));
    }
    return current;
  };
  const loadHooks = compilePackageFunction("loadHooks", ["fs", "path", "readHooksConfig", "loadPostToolUseChildren"], [fileShim, pathShim, readHooksConfig, () => []]);
  return {
    agents: loadAgents(packageRoot) as unknown[],
    skills: loadSkills(packageRoot) as EccEntry[],
    commands: loadCommands(packageRoot) as unknown[],
    rules: loadRules(packageRoot) as unknown[],
    mcps: loadMcps(packageRoot) as unknown[],
    hooks: loadHooks(packageRoot) as unknown[],
  };
}

function renderOriginalDashboard(data: EccDashboardData) {
  const langStart = dashboardSource.indexOf("const LANG = {");
  const langEnd = dashboardSource.indexOf("\nconst LANG_KEYS =", langStart);
  const renderStart = dashboardSource.indexOf("function renderHTML(data) {");
  const renderEnd = dashboardSource.indexOf("\nfunction sendJson(", renderStart);
  if (langStart < 0 || langEnd < 0 || renderStart < 0 || renderEnd < 0) {
    throw new Error("ECC packaged dashboard source markers changed.");
  }
  const languageObject = dashboardSource.slice(langStart, langEnd).replace(/^const /, "return ");
  const languages = new Function(languageObject)() as Record<string, unknown>;
  const renderFunction = dashboardSource.slice(renderStart, renderEnd);
  const render = new Function("LANG", "LANG_KEYS", "PORT", `return (${renderFunction});`)(
    languages,
    Object.keys(languages),
    "static preview",
  ) as (payload: EccDashboardData) => string;
  let html = render(data);
  html = html.replace(
    "handleRoute();\n</script>",
    `handleRoute();\nif (!location.hash) showTab('skills', document.querySelector('.nav-it[data-tab="skills"]'));\n</script>`,
  );
  html = html.replace(
    "</head>",
    `<script>try{Object.defineProperty(window,"localStorage",{configurable:true,value:{getItem(){return null},setItem(){},removeItem(){},clear(){}}})}catch{}</script></head>`,
  );
  return html;
}

function mapAllianzSkills(skills: CatalogSkill[], usage: SkillUsageRecord[]): EccEntry[] {
  return skills.map((skill) => {
    const links = usage.filter((record) => record.skillIds.includes(skill.id));
    const linkedRecordSummary = links.length
      ? links.map((record) => `${record.recordType}: ${record.name} · ${record.segment} · ${record.stage} · ${record.status ?? "status not supplied"}`).join("\n")
      : "No linked opportunity, business case or project appears in this local preview snapshot.";
    return {
      n: `allianz-${skill.id}`,
      d: `${skill.category} · ${skill.description}`,
      b: [
        `Allianz skill: ${skill.name} · v${skill.version}`,
        `Business value: ${skill.businessValue}`,
        `Lifecycle stages: ${skill.stages.join(", ")}`,
        `Agents: ${skill.agents.join(", ")}`,
        `Local linked records (preview snapshot):\n${linkedRecordSummary}`,
        `Guidance:\n${skill.instructions}`,
        `Rules:\n${skill.rules.map((rule) => `- ${rule}`).join("\n")}`,
        "Preview boundary: these linked records are local prototype data. The packaged ECC dashboard interactions do not save changes to the application or database.",
      ].join("\n\n"),
    };
  });
}

export function EccSkillsPreview({ skills = [], usageRecords = [] }: { skills?: CatalogSkill[]; usageRecords?: SkillUsageRecord[] } = {}) {
  const html = useMemo(() => {
    const data = loadPackageDashboardData();
    data.skills = [...data.skills, ...mapAllianzSkills(skills, usageRecords)];
    return renderOriginalDashboard(data);
  }, [skills, usageRecords]);

  return (
    <section className="ecc-skills-preview" aria-label="ECC open-source capabilities dashboard preview">
      <div className="ecc-skills-preview__boundary">
        <strong>ECC open-source dashboard · package v2.2.3</strong>
        <span>Original packaged UI and navigation. Allianz case-linked skill rows are local preview snapshots; edits are not saved.</span>
      </div>
      <iframe
        title="ECC Capabilities · original packaged dashboard"
        srcDoc={html}
        sandbox="allow-scripts allow-forms allow-modals"
      />
    </section>
  );
}

export default EccSkillsPreview;
