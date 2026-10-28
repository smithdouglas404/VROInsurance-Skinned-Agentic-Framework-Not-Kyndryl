import type { Request } from "express";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";

export const developmentVroPersonas = [
  { id: "admin", name: "Admin", title: "Workspace administrator", role: "admin" },
  { id: "cfo", name: "CFO", title: "Finance approver", role: "cfo" },
  { id: "cio", name: "CIO", title: "Technology executive", role: "editor" },
  { id: "segment-lead", name: "Segment Lead", title: "Business segment sponsor", role: "editor" },
  { id: "review-admin", name: "Review Administrator", title: "Independent baseline and source reviewer", role: "admin" },
] as const;
export type DevelopmentVroPersonaId = typeof developmentVroPersonas[number]["id"];
export type DevelopmentVroPersona = {
  id: DevelopmentVroPersonaId; actorId: string; name: string; title: string;
  role: "admin" | "cfo" | "editor";
};
const workspacePaths = [
  "/api/auth/capabilities", "/api/business-case-lifecycle",
  "/api/value-operations", "/api/vro-portfolio", "/api/vro/demo-personas",
];
const workspaceExactPaths = new Set([
  "/api/kpis", "/api/projects/ingest", "/api/value-streams/dashboard", "/api/portfolio/dora",
  "/api/vro/asana/intake",
  "/api/vro/asana/sync", "/api/vro/asana/sync/settings", "/api/vro/asana/sync/refresh", "/api/vro/asana/sync/link",
  "/api/vro/focus-billing", "/api/vro/focus-billing/import",
  "/api/vro/monday-integration/setup", "/api/vro/monday-integration/verify-connection",
  "/api/vro/monday-integration/opportunity-reviews",
  "/api/vro/monday-integration/decision-syncs",
  "/api/vro/monday-integration/graph-reset-preview", "/api/vro/monday-integration/graph-reset",
  "/api/vro/monday-integration/workforms/setup", "/api/vro/monday-integration/preview",
  "/api/vro/monday-integration/webhooks/register",
  "/api/vro/import-center", "/api/vro/import-center/ontology",
  "/api/vro/import-center/safe-relational/preview", "/api/vro/import-center/safe-relational/apply",
  "/api/vro/import-center/uploads/inspect", "/api/vro/import-center/uploads",
  "/api/vro/import-center/mappings",
]);

function isAllowedWorkspacePath(path: string): boolean {
  return workspaceExactPaths.has(path) ||
    workspacePaths.some(prefix => path === prefix || path.startsWith(`${prefix}/`)) ||
    /^\/api\/projects\/[^/]+\/(?:full|status)$/.test(path) ||
    /^\/api\/vro\/monday-integration\/boards\/[^/]+\/columns$/.test(path) ||
    /^\/api\/vro\/monday-integration\/webhooks\/[a-f0-9-]{36}$/.test(path) ||
      /^\/api\/vro\/monday-integration\/opportunity-reviews\/[a-f0-9-]{36}\/approve$/.test(path) ||
    /^\/api\/vro\/monday-integration\/opportunity-reviews\/[a-f0-9-]{36}\/reject$/.test(path) ||
    /^\/api\/vro\/import-center\/mappings\/[^/]+\/approve$/.test(path) ||
    /^\/api\/vro\/import-center\/batches\/[^/]+(?:\/preview|\/apply)?$/.test(path) ||
     /^\/api\/vro\/asana\/intake\/\d{5,30}(?:\/evidence)?$/.test(path) ||
     /^\/api\/vro\/asana\/sync\/reviews\/[a-f0-9-]{36}\/(?:reject|evidence)$/.test(path) ||
    /^\/api\/kpis\/[^/]+\/history$/.test(path);
}

export function developmentVroRuntime(runtime = {
  nodeEnv: process.env.NODE_ENV, deployment: process.env.REPLIT_DEPLOYMENT,
}) {
  return runtime.nodeEnv === "development" && runtime.deployment !== "1";
}

export function listDevelopmentVroPersonas(): DevelopmentVroPersona[] {
  return developmentVroPersonas.map(persona => ({
    ...persona, actorId: `demo:${ALLIANZ_VRO_CONFIG_ID}:${persona.id}`,
  }));
}

/** Owner-authorized preview access only; never an OAuth identity or platform grant. */
export function developmentVroPersona(
  req: Pick<Request, "headers" | "originalUrl" | "path">,
  configId?: string | null,
  runtime = { nodeEnv: process.env.NODE_ENV, deployment: process.env.REPLIT_DEPLOYMENT },
): DevelopmentVroPersona | null {
  if (!developmentVroRuntime(runtime)) return null;
  const header = req.headers?.["x-config-id"];
  if (header !== ALLIANZ_VRO_CONFIG_ID || (configId && configId !== header)) return null;
  const path = (req.originalUrl || req.path || "").split("?")[0].replace(/\/+$/, "");
  if (/\\|\.\.|%2e|%2f/i.test(path) || !isAllowedWorkspacePath(path)) return null;
  const selected = req.headers?.["x-vro-demo-persona"] ?? "admin";
  if (typeof selected !== "string") return null;
  return listDevelopmentVroPersonas().find(persona => persona.id === selected) ?? null;
}
