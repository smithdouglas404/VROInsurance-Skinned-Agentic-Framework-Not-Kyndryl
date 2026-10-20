import type { Express, Request } from "express";
import { z } from "zod";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { accessPolicy, authenticatedUserId, getUserRole } from "./roleMiddleware";
import { getExplicitRequestConfigId } from "./storage";

const personaDefinitions = [
  { id: "admin", name: "Admin", title: "Workspace administrator", role: "admin" },
  { id: "cfo", name: "CFO", title: "Finance approver", role: "cfo" },
  { id: "cio", name: "CIO", title: "Technology executive", role: "editor" },
  { id: "segment-lead", name: "Segment Lead", title: "Business segment sponsor", role: "editor" },
] as const;
const personaIdSchema = z.enum(["admin", "cfo", "cio", "segment-lead"]);

type PersonaId = typeof personaDefinitions[number]["id"];
type DemoSessionState = { configId: string; signedInUserId: string; personaId: PersonaId };
type SessionWithDemoPersona = NonNullable<Request["session"]> & { vroDemoPersona?: DemoSessionState };
type DemoRequest = Request & { session?: SessionWithDemoPersona };

export type VroDemoPersona = {
  id: PersonaId;
  actorId: string;
  name: string;
  title: string;
  role: "admin" | "cfo" | "editor";
};

export type VroDemoPersonaState = {
  enabled: boolean;
  personas: VroDemoPersona[];
  activePersonaId: PersonaId | null;
  active: VroDemoPersona | null;
};

function actorIdFor(configId: string, personaId: PersonaId) {
  return `demo:${configId}:${personaId}`;
}

function developmentPersonaRuntime() {
  return process.env.NODE_ENV === "development" && process.env.REPLIT_DEPLOYMENT !== "1";
}

function personasFor(configId: string): VroDemoPersona[] {
  return personaDefinitions.map(persona => ({
    ...persona,
    actorId: actorIdFor(configId, persona.id),
  }));
}

function sessionFor(req: Request) {
  return (req as DemoRequest).session;
}

export async function getVroDemoPersonaState(req: Request, configId: string): Promise<VroDemoPersonaState> {
  if (!developmentPersonaRuntime() || configId !== ALLIANZ_VRO_CONFIG_ID) {
    return { enabled: false, personas: [], activePersonaId: null, active: null };
  }
  const userId = authenticatedUserId(req);
  if (!userId) return { enabled: false, personas: [], activePersonaId: null, active: null };
  const [platformAccess, tenantAccess] = await Promise.all([
    getUserRole(userId),
    accessPolicy.capabilities(req),
  ]);
  if (platformAccess.role !== "admin" || tenantAccess.configId !== configId ||
      !["admin", "editor"].includes(tenantAccess.role || "")) {
    return { enabled: false, personas: [], activePersonaId: null, active: null };
  }

  const personas = personasFor(configId);
  const stored = sessionFor(req)?.vroDemoPersona;
  const active = stored?.configId === configId && stored.signedInUserId === userId
    ? personas.find(persona => persona.id === stored.personaId) || null
    : null;
  return { enabled: true, personas, activePersonaId: active?.id || null, active };
}

function saveSession(req: Request) {
  const session = sessionFor(req);
  if (!session) return Promise.reject(new Error("A signed-in session is required for demo personas."));
  return new Promise<void>((resolve, reject) => {
    session.save(error => error ? reject(error) : resolve());
  });
}

export function registerVroDemoPersonaRoutes(app: Express) {
  app.get("/api/vro/demo-personas", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const configId = await getExplicitRequestConfigId(req);
      const state = await getVroDemoPersonaState(req, configId);
      res.json({
        enabled: state.enabled,
        personas: state.personas.map(({ id, name, title, role }) => ({ id, name, title, role })),
        activePersonaId: state.activePersonaId,
      });
    } catch {
      res.status(503).json({ error: "Unable to verify demo persona access." });
    }
  });

  app.post("/api/vro/demo-personas/active", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const configId = await getExplicitRequestConfigId(req);
      const state = await getVroDemoPersonaState(req, configId);
      if (!state.enabled) return res.status(403).json({ error: "Demo personas are available only to an authenticated platform administrator in the Allianz development workspace." });
      const body = z.object({ personaId: z.union([personaIdSchema, z.null()]) }).strict().parse(req.body);
      const session = sessionFor(req);
      if (!session) return res.status(401).json({ error: "A signed-in session is required." });
      if (body.personaId) {
        const userId = authenticatedUserId(req);
        if (!userId) return res.status(401).json({ error: "A signed-in session is required." });
        session.vroDemoPersona = { configId, signedInUserId: userId, personaId: body.personaId };
      } else {
        delete session.vroDemoPersona;
      }
      await saveSession(req);
      const updated = await getVroDemoPersonaState(req, configId);
      res.json({
        enabled: updated.enabled,
        personas: updated.personas.map(({ id, name, title, role }) => ({ id, name, title, role })),
        activePersonaId: updated.activePersonaId,
      });
    } catch (error) {
      if (error instanceof z.ZodError) return res.status(400).json({ error: "Choose a listed demo persona or return to your signed-in account." });
      res.status(503).json({ error: "Unable to update the demo persona." });
    }
  });
}
