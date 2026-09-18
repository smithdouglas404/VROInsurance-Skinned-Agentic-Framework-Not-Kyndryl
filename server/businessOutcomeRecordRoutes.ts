import type { Express, Request } from "express";

import { getExplicitRequestConfigId } from "./storage";
import {
  databaseBusinessOutcomeRecordRepository,
  ensureBusinessOutcomeRecordTable,
  type BusinessOutcomeRecordRepository,
} from "./businessOutcomeRecordStorage";
import {
  OutcomeRecordHttpError,
  createOutcomeRecord,
  deleteOutcomeRecord,
  loadOutcomeRecords,
  updateOutcomeRecord,
} from "./businessOutcomeRecordService";

export function authenticatedOutcomeUserId(req: Request): string | null {
  const request = req as Request & {
    user?: { id?: string; claims?: { sub?: string; exp?: number } };
    session?: { userId?: string };
  };
  const expiry = request.user?.claims?.exp;
  if (typeof expiry === "number" && (!Number.isFinite(expiry) || expiry <= Date.now() / 1000)) return null;
  const id = request.user?.claims?.sub ?? request.user?.id ?? request.session?.userId;
  if (!id || id === "anonymous" || id.startsWith("anon_")) return null;
  return id;
}

type TenantResolver = (req: Request) => Promise<string>;

function statusFor(error: unknown): number {
  return error instanceof OutcomeRecordHttpError ? error.status : 500;
}

function messageFor(error: unknown, fallback: string): string {
  return error instanceof OutcomeRecordHttpError ? error.message : fallback;
}

async function requestIdentity(req: Request, resolveTenant: TenantResolver) {
  let configId: string;
  try {
    configId = await resolveTenant(req);
  } catch {
    throw new OutcomeRecordHttpError(400, "A valid x-config-id tenant header is required");
  }
  const userId = authenticatedOutcomeUserId(req);
  if (!userId) throw new OutcomeRecordHttpError(401, "Authentication required");
  return { configId, userId };
}

export async function registerBusinessOutcomeRecordRoutes(
  app: Express,
  repo: BusinessOutcomeRecordRepository = databaseBusinessOutcomeRecordRepository,
  resolveTenant: TenantResolver = getExplicitRequestConfigId,
): Promise<void> {
  if (repo === databaseBusinessOutcomeRecordRepository) await ensureBusinessOutcomeRecordTable();

  app.get("/api/business-outcome-records", async (req, res) => {
    try {
      // Outcome reads are public in the existing demo; that grants no write
      // capability. Only a real tenant editor can persist any changes below.
      let configId: string;
      try { configId = await resolveTenant(req); }
      catch { throw new OutcomeRecordHttpError(400, "A valid x-config-id tenant header is required"); }
      res.json(await loadOutcomeRecords(repo, { configId, userId: authenticatedOutcomeUserId(req) }));
    } catch (error) {
      const status = statusFor(error);
      res.status(status).json({ error: messageFor(error, "Failed to load outcome records") });
    }
  });

  app.post("/api/business-outcome-records", async (req, res) => {
    try {
      const identity = await requestIdentity(req, resolveTenant);
      const record = await createOutcomeRecord(repo, { ...identity, body: req.body });
      res.status(201).json({ record });
    } catch (error) {
      const status = statusFor(error);
      res.status(status).json({ error: messageFor(error, "Failed to create outcome record") });
    }
  });

  app.put("/api/business-outcome-records/:id", async (req, res) => {
    try {
      const identity = await requestIdentity(req, resolveTenant);
      const record = await updateOutcomeRecord(repo, { ...identity, id: req.params.id, body: req.body });
      res.json({ record });
    } catch (error) {
      const status = statusFor(error);
      res.status(status).json({ error: messageFor(error, "Failed to update outcome record") });
    }
  });

  app.delete("/api/business-outcome-records/:id", async (req, res) => {
    try {
      const identity = await requestIdentity(req, resolveTenant);
      await deleteOutcomeRecord(repo, { ...identity, id: req.params.id });
      res.json({ success: true });
    } catch (error) {
      const status = statusFor(error);
      res.status(status).json({ error: messageFor(error, "Failed to delete outcome record") });
    }
  });
}