import type { Express, Request, RequestHandler } from "express";
import { ZodError } from "zod";
import { accessPolicy, authenticatedUserId } from "./roleMiddleware";
import { getExplicitRequestConfigId } from "./storage";
import {
  ALLIANZ_VRO_CONFIG_ID, createVroWorkspace, vroCommandSchema,
  VroConflictError, VroInputError,
} from "@shared/vroAgent";
import {
  databaseVroAgentStore, isAllianzVroCompany, type VroAgentStore,
} from "./vroAgentStore";

interface VroAccess {
  role: string | null;
  canEdit: boolean;
  configId: string | null;
}
export interface VroRouteOptions {
  store?: VroAgentStore;
  resolveTenant?: (req: Request) => Promise<string>;
  companyAllowed?: (configId: string) => Promise<boolean>;
  capabilities?: (req: Request) => Promise<VroAccess>;
  writeGuard?: RequestHandler;
  actorId?: (req: Request) => string | null;
}

export function registerVroAgentRoutes(app: Express, options: VroRouteOptions = {}) {
  const store = options.store ?? databaseVroAgentStore;
  const resolveTenant = options.resolveTenant ?? getExplicitRequestConfigId;
  const companyAllowed = options.companyAllowed ?? isAllianzVroCompany;
  const capabilities = options.capabilities ?? (req => accessPolicy.capabilities(req));
  const writeGuard = options.writeGuard ?? accessPolicy.requireRoles("admin", "editor");
  const actorId = options.actorId ?? authenticatedUserId;
  async function scope(req: Request) {
    const configId = await resolveTenant(req);
    if (configId !== ALLIANZ_VRO_CONFIG_ID || !await companyAllowed(configId))
      throw new VroScopeError("VRO Agent is available for Allianz.");
    return configId;
  }
  function failure(error: unknown, res: import("express").Response) {
    if (error instanceof ZodError) return res.status(400).json({
      error: error.issues.map(i => `${i.path.join(".")}: ${i.message}`).join("; "),
    });
    if (error instanceof VroInputError) return res.status(400).json({ error: error.message });
    if (error instanceof VroConflictError) return res.status(409).json({ error: error.message });
    if (error instanceof VroScopeError) return res.status(403).json({ error: error.message });
    if (error instanceof Error && /valid x-config-id/i.test(error.message))
      return res.status(400).json({ error: "A valid x-config-id tenant header is required." });
    console.error("[VRO Agent]", error);
    return res.status(500).json({ error: "The VRO workspace could not be saved or loaded. Please retry." });
  }

  app.get("/api/vro-agent", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const configId = await scope(req);
      const access = await capabilities(req);
      const member = !!actorId(req) && !!access.role && access.configId === configId;
      // Public exploration never discloses a team's saved request fields or reviewer history.
      res.json({
        workspace: member ? await store.load(configId) : createVroWorkspace(configId),
        canPersist: member && access.canEdit,
        actorId: actorId(req),
      });
    } catch (error) { failure(error, res); }
  });
  app.post("/api/vro-agent/commands", writeGuard, async (req, res) => {
    try {
      const configId = await scope(req);
      const actor = actorId(req);
      const access = await capabilities(req);
      if (!actor) return void res.status(401).json({ error: "Sign in to save the team workspace." });
      if (!access.canEdit || access.configId !== configId)
        return void res.status(403).json({ error: "An Allianz editor role is required." });
      const command = vroCommandSchema.parse(req.body);
      const workspace = await store.mutate(configId, command, actor);
      res.json({ workspace, canPersist: true, actorId: actor });
    } catch (error) { failure(error, res); }
  });
}
class VroScopeError extends Error {}
