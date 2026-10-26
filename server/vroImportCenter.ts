import { createHash, randomUUID } from "node:crypto";
import type { Express, Request, Response } from "express";
import multer from "multer";
import * as XLSX from "xlsx";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { accessPolicy } from "./roleMiddleware";
import { getExplicitRequestConfigId } from "./storage";
import { isAllianzVroCompany } from "./vroAgentStore";
import { db } from "./db";
import { appendVroSourceProjection } from "./vroTemporalGraph";
import { broadcastVroRefresh } from "./websocket";

const ENTITY_TYPES = ["opportunity", "business_case", "project", "kpi", "value_stream", "segment"] as const;
type EntityType = typeof ENTITY_TYPES[number];

const FIELDS: Record<EntityType, Array<{ key: string; label: string; kind: "text" | "number" | "date" }>> = {
  opportunity: [
    { key: "title", label: "Title", kind: "text" },
    { key: "description", label: "Description", kind: "text" },
    { key: "opportunity_type", label: "Opportunity type", kind: "text" },
    { key: "business_segment_id", label: "Business segment", kind: "text" },
    { key: "value_stream_id", label: "Value stream", kind: "text" },
    { key: "indicative_annual_value", label: "Indicative annual value", kind: "number" },
    { key: "requested_investment", label: "Requested investment", kind: "number" },
    { key: "currency", label: "Currency", kind: "text" },
    { key: "value_statement", label: "Value statement", kind: "text" },
    { key: "value_metrics", label: "Value metrics", kind: "text" },
    { key: "status", label: "Status", kind: "text" },
  ],
  business_case: [
    { key: "title", label: "Title", kind: "text" },
    { key: "description", label: "Description", kind: "text" },
    { key: "business_segment_id", label: "Business segment", kind: "text" },
    { key: "value_stream_id", label: "Value stream", kind: "text" },
    { key: "opportunity_id", label: "Linked opportunity", kind: "text" },
    { key: "target_financial_value", label: "Target financial value", kind: "number" },
    { key: "requested_investment", label: "Requested investment", kind: "number" },
    { key: "npv", label: "NPV", kind: "number" },
    { key: "irr", label: "IRR", kind: "number" },
    { key: "payback_period_months", label: "Payback period (months)", kind: "number" },
    { key: "currency", label: "Currency", kind: "text" },
    { key: "risk_tier", label: "Risk tier", kind: "text" },
    { key: "status", label: "Status", kind: "text" },
  ],
  project: [
    { key: "title", label: "Title", kind: "text" },
    { key: "description", label: "Description", kind: "text" },
    { key: "business_segment_id", label: "Business segment", kind: "text" },
    { key: "business_case_id", label: "Business case", kind: "text" },
    { key: "value_stream_id", label: "Value stream", kind: "text" },
    { key: "methodology", label: "Methodology", kind: "text" },
    { key: "project_type", label: "Project type", kind: "text" },
    { key: "delivery_health", label: "Delivery health", kind: "text" },
    { key: "progress_percent", label: "Progress (%)", kind: "number" },
    { key: "start_date", label: "Start date", kind: "date" },
    { key: "end_date", label: "End date", kind: "date" },
    { key: "status", label: "Status", kind: "text" },
  ],
  kpi: [
    { key: "title", label: "Title", kind: "text" },
    { key: "description", label: "Description", kind: "text" },
    { key: "business_segment_id", label: "Business segment", kind: "text" },
    { key: "current_value", label: "Current value", kind: "number" },
    { key: "target_value", label: "Target value", kind: "number" },
    { key: "unit", label: "Unit", kind: "text" },
    { key: "direction", label: "Improvement direction", kind: "text" },
    { key: "reporting_period", label: "Reporting period", kind: "text" },
    { key: "status", label: "Status", kind: "text" },
  ],
  value_stream: [
    { key: "title", label: "Title", kind: "text" },
    { key: "description", label: "Description", kind: "text" },
    { key: "business_segment_id", label: "Business segment", kind: "text" },
    { key: "target_value", label: "Target value", kind: "number" },
    { key: "current_value", label: "Current value", kind: "number" },
    { key: "unit", label: "Unit", kind: "text" },
    { key: "status", label: "Status", kind: "text" },
  ],
  segment: [
    { key: "title", label: "Title", kind: "text" },
    { key: "description", label: "Description", kind: "text" },
    { key: "operating_entity", label: "Operating entity", kind: "text" },
    { key: "status", label: "Status", kind: "text" },
  ],
};

const RELATION_FIELDS: Record<string, { predicate: string; entityType: EntityType }> = {
  business_segment_id: { predicate: "belongs_to_segment", entityType: "segment" },
  value_stream_id: { predicate: "aligns_to_value_stream", entityType: "value_stream" },
  opportunity_id: { predicate: "arises_from_opportunity", entityType: "opportunity" },
  business_case_id: { predicate: "governed_by_business_case", entityType: "business_case" },
};

const mappingSchema = z.object({
  batchId: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  entityType: z.enum(ENTITY_TYPES),
  sourceKeyColumn: z.string().trim().min(1).max(200),
  displayNameColumn: z.string().trim().min(1).max(200),
  fields: z.array(z.object({
    sourceColumn: z.string().trim().min(1).max(200),
    targetField: z.string().trim().min(1).max(100),
  }).strict()).min(1).max(60),
}).strict();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const allowed = /\.(xlsx|xls|csv)$/i.test(file.originalname);
    if (!allowed) {
      callback(new Error("Upload an .xlsx, .xls, or .csv file."));
      return;
    }
    callback(null, true);
  },
});

let schemaReady: Promise<void> | null = null;
async function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      await db.execute(sql`CREATE TABLE IF NOT EXISTS vro_import_mappings (
        id varchar PRIMARY KEY,
        config_id text NOT NULL,
        name text NOT NULL,
        entity_type text NOT NULL,
        source_schema_hash text NOT NULL,
        mapping_json jsonb NOT NULL,
        version integer NOT NULL DEFAULT 1,
        status text NOT NULL DEFAULT 'pending_approval',
        created_by text NOT NULL,
        approved_by text,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )`);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS vro_import_mappings_tenant_idx
        ON vro_import_mappings(config_id, status, updated_at DESC)`);
      await db.execute(sql`CREATE TABLE IF NOT EXISTS vro_import_batches (
        id varchar PRIMARY KEY,
        config_id text NOT NULL,
        source_file_name text NOT NULL,
        source_file_sha256 text NOT NULL,
        sheet_name text NOT NULL,
        headers jsonb NOT NULL,
        raw_rows jsonb NOT NULL,
        mapping_id varchar REFERENCES vro_import_mappings(id),
        status text NOT NULL DEFAULT 'uploaded',
        total_rows integer NOT NULL,
        mapped_rows integer NOT NULL DEFAULT 0,
        rejected_rows integer NOT NULL DEFAULT 0,
        created_by text NOT NULL,
        created_at timestamp NOT NULL DEFAULT now(),
        applied_at timestamp
      )`);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS vro_import_batches_tenant_idx
        ON vro_import_batches(config_id, created_at DESC)`);
      await db.execute(sql`CREATE TABLE IF NOT EXISTS vro_import_rows (
        id varchar PRIMARY KEY,
        config_id text NOT NULL,
        batch_id varchar NOT NULL REFERENCES vro_import_batches(id) ON DELETE CASCADE,
        row_number integer NOT NULL,
        source_key text NOT NULL,
        raw_data jsonb NOT NULL,
        mapped_data jsonb,
        validation_errors jsonb NOT NULL DEFAULT '[]'::jsonb,
        status text NOT NULL DEFAULT 'staged',
        applied_at timestamp,
        UNIQUE(batch_id, row_number)
      )`);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS vro_import_rows_batch_idx
        ON vro_import_rows(config_id, batch_id, status, row_number)`);
    })().catch(error => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

function actor(req: Request): { id: string; role: string } {
  const user = req.user as { id?: string; username?: string; role?: string } | undefined;
  return { id: user?.id || user?.username || "authenticated-user", role: user?.role || "" };
}

async function authorizeAllianz(req: Request, res: Response): Promise<string | null> {
  const configId = await getExplicitRequestConfigId(req);
  if (configId !== ALLIANZ_VRO_CONFIG_ID || !await isAllianzVroCompany(configId)) {
    res.status(403).json({ error: "Select the Allianz VRO workspace." });
    return null;
  }
  return configId;
}

function safeCellValue(value: unknown): unknown {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number" || typeof value === "boolean" || value === null) return value;
  return value == null ? null : String(value);
}

function parseWorkbook(buffer: Buffer, fileName: string) {
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true, raw: true });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error("The workbook has no sheets.");
  const sheet = workbook.Sheets[sheetName];
  const range = sheet?.["!ref"];
  if (!range) throw new Error("The first worksheet is empty.");
  const decoded = XLSX.utils.decode_range(range);
  if (decoded.e.r - decoded.s.r > 2000 || decoded.e.c - decoded.s.c > 59) {
    throw new Error("The import is limited to 2,000 data rows and 60 columns.");
  }
  for (const [address, cell] of Object.entries(sheet)) {
    if (address.startsWith("!")) continue;
    if (cell && typeof cell === "object" && "f" in cell && (cell as XLSX.CellObject).f) {
      throw new Error("Formula cells are not accepted. Replace formulas with reviewed values before upload.");
    }
  }
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null, raw: true });
  if (!rows.length) throw new Error("The first worksheet has no data rows.");
  const headers = Object.keys(rows[0]);
  if (!headers.length) throw new Error("The worksheet does not have a header row.");
  const cleanRows = rows.map(row => Object.fromEntries(
    headers.map(header => [header, safeCellValue(row[header])]),
  ));
  return {
    sheetName,
    headers,
    rows: cleanRows,
    hash: createHash("sha256").update(buffer).digest("hex"),
    sourceFileName: fileName.slice(0, 250),
  };
}

function validateFieldMapping(
  mapping: z.infer<typeof mappingSchema>,
  headers: string[],
) {
  const errors: string[] = [];
  const available = new Set(headers);
  if (!available.has(mapping.sourceKeyColumn)) errors.push("The selected source key column is missing from this worksheet.");
  if (!available.has(mapping.displayNameColumn)) errors.push("The selected title column is missing from this worksheet.");
  const entityFields = new Set(FIELDS[mapping.entityType].map(field => field.key));
  const targetFields = new Set<string>();
  for (const field of mapping.fields) {
    if (!available.has(field.sourceColumn)) errors.push(`Source column "${field.sourceColumn}" does not exist in the uploaded worksheet.`);
    if (!entityFields.has(field.targetField)) errors.push(`"${field.targetField}" is not a supported ${mapping.entityType.replaceAll("_", " ")} field.`);
    if (RELATION_FIELDS[field.targetField]) errors.push(`"${field.targetField}" is a relationship; map it with a saved relationship field instead of a fact.`);
    if (targetFields.has(field.targetField)) errors.push(`Target field "${field.targetField}" is mapped more than once.`);
    targetFields.add(field.targetField);
  }
  if (!targetFields.has("title")) errors.push("Map a source column to Title.");
  return errors;
}

export function registerVroImportCenterRoutes(app: Express) {
  const submitter = accessPolicy.requireRoles("admin", "editor");
  const admin = accessPolicy.requireRoles("admin");

  app.get("/api/admin/import-center/ontology", submitter, async (req, res) => {
    const configId = await authorizeAllianz(req, res);
    if (!configId) return;
    res.json({
      configId,
      entityTypes: ENTITY_TYPES.map(entityType => ({
        entityType,
        fields: FIELDS[entityType],
        relationships: Object.entries(RELATION_FIELDS).map(([field, relation]) => ({ field, ...relation })),
      })),
    });
  });

  app.get("/api/admin/import-center", submitter, async (req, res) => {
    try {
      const configId = await authorizeAllianz(req, res);
      if (!configId) return;
      await ensureSchema();
      const [mappings, batches] = await Promise.all([
        db.execute(sql`SELECT id, name, entity_type, version, status, created_by, approved_by, created_at, updated_at
          FROM vro_import_mappings WHERE config_id=${configId} ORDER BY updated_at DESC LIMIT 100`),
        db.execute(sql`SELECT id, source_file_name, sheet_name, mapping_id, status, total_rows, mapped_rows,
          rejected_rows, created_by, created_at, applied_at
          FROM vro_import_batches WHERE config_id=${configId} ORDER BY created_at DESC LIMIT 100`),
      ]);
      res.json({ mappings: mappings.rows, batches: batches.rows, scope: "Allianz tenant" });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Could not load Import Center." });
    }
  });

  app.post("/api/admin/import-center/uploads", submitter, upload.single("file"), async (req, res) => {
    try {
      const configId = await authorizeAllianz(req, res);
      if (!configId) return;
      if (!req.file) return res.status(400).json({ error: "Choose an Excel or CSV file." });
      await ensureSchema();
      const parsed = parseWorkbook(req.file.buffer, req.file.originalname);
      const id = randomUUID();
      const user = actor(req);
      await db.execute(sql`INSERT INTO vro_import_batches
        (id, config_id, source_file_name, source_file_sha256, sheet_name, headers, raw_rows, status, total_rows, created_by)
        VALUES (${id}, ${configId}, ${parsed.sourceFileName}, ${parsed.hash}, ${parsed.sheetName},
          ${JSON.stringify(parsed.headers)}::jsonb, ${JSON.stringify(parsed.rows)}::jsonb, 'uploaded',
          ${parsed.rows.length}, ${user.id})`);
      res.status(201).json({
        batch: { id, sourceFileName: parsed.sourceFileName, sheetName: parsed.sheetName, totalRows: parsed.rows.length, status: "uploaded" },
        headers: parsed.headers,
        sampleRows: parsed.rows.slice(0, 8),
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Could not read the workbook." });
    }
  });

  app.post("/api/admin/import-center/mappings", submitter, async (req, res) => {
    try {
      const parsed = mappingSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Invalid mapping definition.", details: parsed.error.flatten() });
      const configId = await authorizeAllianz(req, res);
      if (!configId) return;
      await ensureSchema();
      const [batchResult] = (await db.execute(sql`SELECT headers FROM vro_import_batches
        WHERE id=${parsed.data.batchId} AND config_id=${configId}`)).rows;
      if (!batchResult) return res.status(404).json({ error: "The uploaded workbook was not found in this workspace." });
      const headers = batchResult.headers as string[];
      const validationErrors = validateFieldMapping(parsed.data, headers);
      if (validationErrors.length) return res.status(400).json({ error: "Fix the mapping before saving it.", details: validationErrors });
      const user = actor(req);
      const id = randomUUID();
      const mappingData = {
        sourceKeyColumn: parsed.data.sourceKeyColumn,
        displayNameColumn: parsed.data.displayNameColumn,
        fields: parsed.data.fields,
      };
      const schemaHash = createHash("sha256").update(JSON.stringify(headers)).digest("hex");
      const status = user.role === "admin" ? "approved" : "pending_approval";
      await db.execute(sql`INSERT INTO vro_import_mappings
        (id, config_id, name, entity_type, source_schema_hash, mapping_json, version, status, created_by, approved_by)
        VALUES (${id}, ${configId}, ${parsed.data.name}, ${parsed.data.entityType}, ${schemaHash},
          ${JSON.stringify(mappingData)}::jsonb, 1, ${status}, ${user.id}, ${status === "approved" ? user.id : null})`);
      await db.execute(sql`UPDATE vro_import_batches SET mapping_id=${id} WHERE id=${parsed.data.batchId} AND config_id=${configId}`);
      res.status(201).json({ mapping: { id, name: parsed.data.name, entityType: parsed.data.entityType, version: 1, status } });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Could not save the mapping." });
    }
  });

  app.post("/api/admin/import-center/mappings/:id/approve", admin, async (req, res) => {
    try {
      const configId = await authorizeAllianz(req, res);
      if (!configId) return;
      await ensureSchema();
      const user = actor(req);
      const updated = await db.execute(sql`UPDATE vro_import_mappings SET status='approved', approved_by=${user.id}, updated_at=now()
        WHERE id=${req.params.id} AND config_id=${configId} RETURNING id, name, status, version`);
      if (!updated.rows[0]) return res.status(404).json({ error: "Mapping not found in this workspace." });
      res.json({ mapping: updated.rows[0] });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Could not approve the mapping." });
    }
  });

  app.post("/api/admin/import-center/batches/:id/preview", submitter, async (req, res) => {
    try {
      const configId = await authorizeAllianz(req, res);
      if (!configId) return;
      await ensureSchema();
      const mappingId = z.string().uuid().safeParse(req.body?.mappingId);
      if (!mappingId.success) return res.status(400).json({ error: "Select a saved mapping." });
      const [batch] = (await db.execute(sql`SELECT * FROM vro_import_batches WHERE id=${req.params.id} AND config_id=${configId}`)).rows as any[];
      if (!batch) return res.status(404).json({ error: "Import batch not found." });
      const [mappingRow] = (await db.execute(sql`SELECT * FROM vro_import_mappings WHERE id=${mappingId.data} AND config_id=${configId}`)).rows as any[];
      if (!mappingRow) return res.status(404).json({ error: "Saved mapping not found." });
      const headers = batch.headers as string[];
      const schemaHash = createHash("sha256").update(JSON.stringify(headers)).digest("hex");
      if (schemaHash !== mappingRow.source_schema_hash) return res.status(409).json({ error: "The worksheet columns differ from this saved mapping. Create a new mapping version." });
      const mapping = mappingRow.mapping_json as { sourceKeyColumn: string; displayNameColumn: string; fields: Array<{ sourceColumn: string; targetField: string }> };
      const definition = mappingSchema.parse({
        batchId: batch.id, name: mappingRow.name, entityType: mappingRow.entity_type,
        sourceKeyColumn: mapping.sourceKeyColumn, displayNameColumn: mapping.displayNameColumn, fields: mapping.fields,
      });
      const mapErrors = validateFieldMapping(definition, headers);
      if (mapErrors.length) return res.status(400).json({ error: "Saved mapping is not valid for this file.", details: mapErrors });
      const rawRows = batch.raw_rows as Array<Record<string, unknown>>;
      await db.execute(sql`DELETE FROM vro_import_rows WHERE config_id=${configId} AND batch_id=${batch.id}`);
      const preview: Array<{ rowNumber: number; sourceKey: string; title: string; mapped: Record<string, unknown>; errors: string[] }> = [];
      let mappedCount = 0;
      for (let index = 0; index < rawRows.length; index++) {
        const raw = rawRows[index];
        const sourceKey = String(raw[mapping.sourceKeyColumn] ?? "").trim();
        const title = String(raw[mapping.displayNameColumn] ?? "").trim();
        const mapped: Record<string, unknown> = { title };
        const errors: string[] = [];
        if (!sourceKey) errors.push(`Missing stable source key in "${mapping.sourceKeyColumn}".`);
        if (!title) errors.push(`Missing title in "${mapping.displayNameColumn}".`);
        for (const field of mapping.fields) {
          const descriptor = FIELDS[mappingRow.entity_type as EntityType].find(item => item.key === field.targetField);
          const value = safeCellValue(raw[field.sourceColumn]);
          if (value === null || value === undefined || value === "") continue;
          if (descriptor?.kind === "number") {
            const numeric = typeof value === "number" ? value : Number(String(value).replace(/,/g, ""));
            if (!Number.isFinite(numeric)) errors.push(`"${field.sourceColumn}" must be numeric for ${descriptor.label}.`);
            else mapped[field.targetField] = numeric;
          } else if (descriptor?.kind === "date") {
            const date = value instanceof Date ? value : new Date(String(value));
            if (Number.isNaN(date.getTime())) errors.push(`"${field.sourceColumn}" must contain a valid date.`);
            else mapped[field.targetField] = date.toISOString();
          } else {
            mapped[field.targetField] = value;
          }
        }
        const rowId = randomUUID();
        const status = errors.length ? "rejected" : "validated";
        if (!errors.length) mappedCount++;
        await db.execute(sql`INSERT INTO vro_import_rows
          (id, config_id, batch_id, row_number, source_key, raw_data, mapped_data, validation_errors, status)
          VALUES (${rowId}, ${configId}, ${batch.id}, ${index + 2}, ${sourceKey || `row-${index + 2}`},
            ${JSON.stringify(raw)}::jsonb, ${JSON.stringify(mapped)}::jsonb, ${JSON.stringify(errors)}::jsonb, ${status})`);
        if (preview.length < 25) preview.push({ rowNumber: index + 2, sourceKey, title, mapped, errors });
      }
      const rejectedCount = rawRows.length - mappedCount;
      const batchStatus = mappingRow.status === "approved" ? "previewed" : "awaiting_mapping_approval";
      await db.execute(sql`UPDATE vro_import_batches SET mapping_id=${mappingRow.id}, status=${batchStatus},
        mapped_rows=${mappedCount}, rejected_rows=${rejectedCount} WHERE id=${batch.id} AND config_id=${configId}`);
      res.json({ batchId: batch.id, mappingStatus: mappingRow.status, status: batchStatus, totalRows: rawRows.length, mappedRows: mappedCount, rejectedRows: rejectedCount, preview });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Could not preview the import." });
    }
  });

  app.post("/api/admin/import-center/batches/:id/apply", submitter, async (req, res) => {
    try {
      const configId = await authorizeAllianz(req, res);
      if (!configId) return;
      await ensureSchema();
      const [batch] = (await db.execute(sql`SELECT b.*, m.entity_type, m.mapping_json, m.version AS mapping_version, m.status AS mapping_status
        FROM vro_import_batches b JOIN vro_import_mappings m ON m.id=b.mapping_id
        WHERE b.id=${req.params.id} AND b.config_id=${configId} AND m.config_id=${configId}`)).rows as any[];
      if (!batch) return res.status(404).json({ error: "Import batch or saved mapping not found." });
      if (batch.mapping_status !== "approved") return res.status(409).json({ error: "An administrator must approve this mapping before data can be applied." });
      if (!["previewed", "partial"].includes(batch.status)) return res.status(409).json({ error: "Preview the batch with its approved mapping before applying it." });
      const mapping = batch.mapping_json as { sourceKeyColumn: string; displayNameColumn: string; fields: Array<{ sourceColumn: string; targetField: string }> };
      const rows = await db.execute(sql`SELECT * FROM vro_import_rows
        WHERE config_id=${configId} AND batch_id=${batch.id} AND status='validated' ORDER BY row_number`);
      let applied = 0;
      for (const row of rows.rows as any[]) {
        const raw = row.raw_data as Record<string, unknown>;
        const mapped = row.mapped_data as Record<string, unknown>;
        const sourceRecordKey = `excel:${configId}:${batch.id}:${row.source_key}`;
        const values = mapping.fields.flatMap(field => {
          const value = mapped[field.targetField];
          return value === undefined ? [] : [{
            targetField: field.targetField,
            sourceColumnId: field.sourceColumn,
            sourceColumnTitle: field.sourceColumn,
            value,
          }];
        });
        const relations = Object.entries(RELATION_FIELDS).flatMap(([field, relation]) => {
          const value = mapped[field];
          if (value === undefined || value === null || value === "") return [];
          return [{
            predicate: relation.predicate,
            entityType: relation.entityType,
            entityId: String(value),
            displayName: String(value),
          }];
        });
        const sourceRevision = createHash("sha256").update(JSON.stringify({ raw, mapped })).digest("hex");
        await appendVroSourceProjection({
          configId,
          boardId: `import:${batch.id}`,
          itemId: String(row.row_number),
          itemName: String(mapped.title || raw[mapping.displayNameColumn] || row.source_key),
          mappedEntityType: batch.entity_type,
          sourceSystem: "excel",
          sourceRecordKey,
          canonicalEntityKey: `excel:${batch.entity_type}:${batch.mapping_id}:${row.source_key}`,
          sourceEventId: batch.id,
          sourceRevision,
          mappingVersion: `v${batch.mapping_version}`,
          relationships: relations,
          values,
        });
        await db.execute(sql`UPDATE vro_import_rows SET status='applied', applied_at=now()
          WHERE id=${row.id} AND config_id=${configId} AND batch_id=${batch.id}`);
        applied++;
      }
      const finalStatus = Number(batch.rejected_rows) > 0 ? "partial" : "applied";
      await db.execute(sql`UPDATE vro_import_batches SET status=${finalStatus}, applied_at=now()
        WHERE id=${batch.id} AND config_id=${configId}`);
      broadcastVroRefresh(configId);
      res.json({ batchId: batch.id, status: finalStatus, appliedRows: applied, rejectedRows: Number(batch.rejected_rows) });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Could not apply the import." });
    }
  });
}
