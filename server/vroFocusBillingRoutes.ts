import { randomUUID } from "node:crypto";
import type { Express, Request, RequestHandler } from "express";
import { eq, sql } from "drizzle-orm";
import { validateFocusBillingExport, validateFocusBillingMappings, focusBillingIdentity, currentFocusBillingRecords } from "@shared/vroFocusBilling";
import { vroFocusBillingRecords } from "@shared/schema";
import type { IStorage, TenantRequestLike } from "./storage";
import { db } from "./db";
import { authenticatedUserId } from "./accessPolicy";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";

export async function ensureVroFocusBillingSchema() {
  await db.execute(sql`CREATE TABLE IF NOT EXISTS vro_focus_billing_records (
    id varchar PRIMARY KEY,
    batch_id varchar NOT NULL,
    config_id text NOT NULL,
    provider text NOT NULL,
    source_export_name text NOT NULL,
    source_row_index integer NOT NULL,
    source_row jsonb NOT NULL,
    resource text NOT NULL,
    resource_id text,
    period_start text NOT NULL,
    period_end text NOT NULL,
    currency varchar(3) NOT NULL,
    cost numeric(20, 6) NOT NULL,
    project_id text NOT NULL,
    service_hub text NOT NULL,
    operating_entity text NOT NULL,
    mapping_approved_by text NOT NULL,
    mapping_approval_rationale text NOT NULL,
    imported_by text NOT NULL,
    imported_at timestamp NOT NULL DEFAULT now()
  )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS vro_focus_billing_batch_idx
    ON vro_focus_billing_records (config_id, batch_id)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS vro_focus_billing_project_idx
    ON vro_focus_billing_records (config_id, project_id)`);
}

interface VroFocusBillingRouteDependencies {
  storage: Pick<IStorage, "getProjects" | "getDivisions">;
  getExplicitRequestConfigId(req: TenantRequestLike): Promise<string>;
  requireOwnerApproval: RequestHandler;
}

export function registerVroFocusBillingRoutes(app: Express, dependencies: VroFocusBillingRouteDependencies) {
  app.get("/api/vro/focus-billing", dependencies.requireOwnerApproval, async (req, res) => {
    try {
      const configId = await dependencies.getExplicitRequestConfigId(req);
      if (configId !== ALLIANZ_VRO_CONFIG_ID) return res.status(404).json({ error: "FOCUS billing ingestion is available in the VRO workspace." });
      const records = await db.select().from(vroFocusBillingRecords)
        .where(eq(vroFocusBillingRecords.configId, configId));
      res.setHeader("Cache-Control", "no-store");
      res.json({ configId, records: currentFocusBillingRecords(records), historicalRows: records.length });
    } catch (error) {
      console.error("FOCUS billing records failed:", error);
      res.status(500).json({ error: "Failed to load imported billing records" });
    }
  });

  app.post("/api/vro/focus-billing/import", dependencies.requireOwnerApproval, async (req, res) => {
    try {
      const configId = await dependencies.getExplicitRequestConfigId(req);
      if (configId !== ALLIANZ_VRO_CONFIG_ID) return res.status(404).json({ error: "FOCUS billing ingestion is available in the VRO workspace." });
      const billingExport = validateFocusBillingExport(req.body?.billingExport);
      const mappings = validateFocusBillingMappings(
        billingExport.rows.length, req.body?.mappings, req.body?.approval,
      );
      const approvalRationale = (req.body.approval as { rationale: string }).rationale.trim();
      const [projects, divisions] = await Promise.all([
        dependencies.storage.getProjects(configId),
        dependencies.storage.getDivisions(configId),
      ]);
      const tenantProjects = new Map(projects.filter(project => project.configId === configId).map(project => [project.id, project]));
      const tenantDivisions = new Map(divisions.filter(division => division.configId === configId).map(division => [division.id, division]));
      const actorId = authenticatedUserId(req);
      if (!actorId) return res.status(401).json({ error: "Sign in required" });
      const batchId = randomUUID();
      const rawRows = (req.body.billingExport as { rows: unknown[] }).rows;
      const values = billingExport.rows.map((row, index) => {
        const mapping = mappings[index];
        const project = tenantProjects.get(mapping.projectId);
        if (!project) throw new Error(`Billing row ${index + 1} maps to a project outside the selected tenant or an unknown project.`);
        const divisionId = project.divisionId ?? project.businessUnitId ?? null;
        const operatingEntity = divisionId ? tenantDivisions.get(divisionId)?.name : null;
        const resolvedEntity = operatingEntity?.trim() || "Group";
        return {
          id: randomUUID(),
          batchId,
          configId,
          provider: row.provider || billingExport.provider,
          sourceExportName: billingExport.sourceExportName,
          sourceRowIndex: index,
          sourceRow: { ...(rawRows[index] as Record<string, unknown>), dataBasis: row.dataBasis || "source" },
          resource: row.resource,
          resourceId: row.resourceId ?? null,
          periodStart: row.billingPeriod.start,
          periodEnd: row.billingPeriod.end,
          currency: row.currency,
          cost: String(row.cost),
          projectId: project.id,
          serviceHub: `${resolvedEntity} Service Hub`,
          operatingEntity: resolvedEntity,
          mappingApprovedBy: actorId,
          mappingApprovalRationale: approvalRationale,
          importedBy: actorId,
        };
      });
      const identities = new Set(values.map(focusBillingIdentity));
      if (identities.size !== values.length) throw new Error("Billing export has duplicate resource/period/project rows.");
      const importedRows = await db.transaction(async tx => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`vro-billing:${configId}`}))`);
        const current = currentFocusBillingRecords(await tx.select().from(vroFocusBillingRecords)
          .where(eq(vroFocusBillingRecords.configId, configId)));
        const indexed = new Map(current.map(row => [focusBillingIdentity(row), row]));
        const changes = values.filter(row => {
          const prior = indexed.get(focusBillingIdentity(row));
          return !prior || Number(prior.cost) !== Number(row.cost) || prior.resource !== row.resource;
        }).map(row => {
          const prior = indexed.get(focusBillingIdentity(row));
          return { ...row, importedAt: new Date(), sourceRow: { ...row.sourceRow, ...(prior ? { replacesRecordId: prior.id } : {}) } };
        });
        if (changes.length) await tx.insert(vroFocusBillingRecords).values(changes);
        return changes.length;
      });
      res.status(importedRows ? 201 : 200).json({ success: true, batchId, importedRows, unchangedRows: values.length - importedRows });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to import billing export";
      const invalid = /billing export|billing row|project mapping|owner approval|map every|provider is required|source export name|resource|billing period|currency|finite, non-negative|must be|missing|invalid/i.test(message);
      if (!invalid) console.error("FOCUS billing import failed:", error);
      res.status(invalid ? 400 : 500).json({ error: invalid ? message : "Failed to import billing export" });
    }
  });
}
