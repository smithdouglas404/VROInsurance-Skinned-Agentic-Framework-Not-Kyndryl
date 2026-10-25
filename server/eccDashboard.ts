import { createRequire } from "node:module";
import { dirname } from "node:path";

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
let cachedDashboardHtml: string | null = null;

/**
 * Serve ECC's original dashboard and packaged source library unchanged.
 * The dashboard is a read-only catalog; its CLI/agent authoring workflows
 * are not represented as an in-app editor here.
 */
export function renderEccCapabilitiesDashboard(): string {
  if (cachedDashboardHtml) return cachedDashboardHtml;

  const data: EccDashboardData = {
    agents: eccDashboard.loadAgents(eccPackageRoot),
    skills: eccDashboard.loadSkills(eccPackageRoot),
    commands: eccDashboard.loadCommands(eccPackageRoot),
    rules: eccDashboard.loadRules(eccPackageRoot),
    mcps: eccDashboard.loadMcps(eccPackageRoot),
    hooks: eccDashboard.loadHooks(eccPackageRoot),
  };

  cachedDashboardHtml = eccDashboard.renderHTML(data);
  return cachedDashboardHtml;
}
