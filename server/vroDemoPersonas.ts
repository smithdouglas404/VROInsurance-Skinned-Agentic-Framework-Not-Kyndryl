import type { Express, Request } from "express";
import { z } from "zod";
import { getExplicitRequestConfigId } from "./storage";
import {
  developmentVroPersona, listDevelopmentVroPersonas,
  type DevelopmentVroPersona,
} from "./developmentVroIdentity";

export type VroDemoPersona = DevelopmentVroPersona;
export type VroDemoPersonaState = {
  enabled: boolean; personas: VroDemoPersona[];
  activePersonaId: VroDemoPersona["id"] | null; active: VroDemoPersona | null;
};

export async function getVroDemoPersonaState(req: Request, configId: string): Promise<VroDemoPersonaState> {
  const active = developmentVroPersona(req, configId);
  return active
    ? { enabled: true, personas: listDevelopmentVroPersonas(), activePersonaId: active.id, active }
    : { enabled: false, personas: [], activePersonaId: null, active: null };
}

export function registerVroDemoPersonaRoutes(app: Express) {
  app.get("/api/vro/demo-personas", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const state = await getVroDemoPersonaState(req, await getExplicitRequestConfigId(req));
      res.json(state);
    } catch {
      res.status(503).json({ error: "Unable to load workspace roles." });
    }
  });
  app.post("/api/vro/demo-personas/active", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const configId = await getExplicitRequestConfigId(req);
      const current = await getVroDemoPersonaState(req, configId);
      if (!current.enabled) return res.status(403).json({ error: "Workspace roles are available only in the Allianz development preview." });
      const body = z.object({ personaId: z.string().min(1).max(64).refine(
        id => listDevelopmentVroPersonas().some(persona => persona.id === id),
        "Select a supported workspace role.",
      ).nullable() }).strict().parse(req.body);
      const active = listDevelopmentVroPersonas().find(persona => persona.id === (body.personaId || "admin"))!;
      // Selection is carried explicitly by tenantFetch, not a sign-in/session cookie.
      res.json({ enabled: true, personas: current.personas, activePersonaId: active.id, active });
    } catch (error) {
      if (error instanceof z.ZodError) return res.status(400).json({ error: "Choose Admin, CFO, CIO or Segment Lead." });
      res.status(503).json({ error: "Unable to update the workspace role." });
    }
  });
}
