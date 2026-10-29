import { createHash, randomUUID } from "node:crypto";
import type { Express, Request, Response } from "express";
import multer from "multer";
import * as XLSX from "xlsx";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import {
  VRO_ENTITIES,
  getVroFieldMetadata,
  getVroFieldKind,
  VRO_ENTITY_TYPES,
  VRO_IMPORTABLE_ENTITY_TYPES,
  VRO_METHODOLOGY_PROFILES,
  VRO_ONTOLOGY_VERSION,
  VRO_RELATIONSHIPS,
  VRO_RELATIONSHIP_FIELDS,
  listVroOntologyRelationshipFields,
  VRO_SAFE_ENTITY_TYPES,
  VRO_WATERFALL_ENTITY_TYPES,
  type VroEntityType,
  type VroImportableEntityType,
  type VroOntologyEntityType,
  type VroRelationshipField,
  type VroOntologyRelationshipField,
} from "@shared/vroOntology";
import { accessPolicy } from "./roleMiddleware";
import { getExplicitRequestConfigId } from "./storage";
import { isAllianzVroCompany } from "./vroAgentStore";
import { db } from "./db";
import { appendVroSourceProjection, type MondayGraphProjection } from "./vroTemporalGraph";
import { getVroMappedTarget, resolveVroCanonicalReference, validateVroMappedMeasureContext } from "./vroMappingService";
import { broadcastVroRefresh } from "./websocket";
import { previewSafeRelationalGraphProjection } from "./vroSafeRelationalProjection";

const ENTITY_TYPES = VRO_IMPORTABLE_ENTITY_TYPES;
type EntityType = VroImportableEntityType;

const FIELDS: Record<VroEntityType, Array<{ key: string; label: string; kind: "text" | "number" | "date" | "boolean" | "json" }>> = {
  opportunity: [
    { key: "title", label: "Title", kind: "text" },
    { key: "description", label: "Description", kind: "text" },
    { key: "opportunity_type", label: "Opportunity type", kind: "text" },
    { key: "business_segment_id", label: "Business segment", kind: "text" },
    { key: "value_stream_id", label: "Value stream", kind: "text" },
    { key: "indicative_annual_value", label: "Indicative annual value", kind: "number" },
    { key: "requested_investment", label: "Requested investment", kind: "number" },
    { key: "currency", label: "Currency", kind: "text" },
    { key: "reporting_period", label: "Reporting period", kind: "text" },
    { key: "baseline_value", label: "Baseline value", kind: "number" },
    { key: "unit", label: "Value unit", kind: "text" },
    { key: "value_statement", label: "Value statement", kind: "text" },
    { key: "value_metrics", label: "Value metrics", kind: "text" },
  ],
  business_case: [
    { key: "title", label: "Title", kind: "text" },
    { key: "description", label: "Description", kind: "text" },
    { key: "intended_outcome", label: "Intended outcome", kind: "text" },
    { key: "sponsor", label: "Sponsor", kind: "text" },
    { key: "business_owner", label: "Business owner", kind: "text" },
    { key: "opportunity_type", label: "Opportunity type", kind: "text" },
    { key: "regulatory_nature", label: "Regulatory nature", kind: "boolean" },
    { key: "accounting_type", label: "Accounting treatment", kind: "text" },
    { key: "indicative_return_estimate", label: "Indicative return estimate", kind: "text" },
    { key: "value_realization_statement", label: "Value realization statement", kind: "text" },
    { key: "value_metric_ideas", label: "Value metrics or KPI ideas", kind: "text" },
    { key: "scope", label: "Scope and exclusions", kind: "text" },
    { key: "alternatives", label: "Alternatives", kind: "text" },
    { key: "dependencies", label: "Dependencies", kind: "text" },
    { key: "risks_and_mitigations", label: "Risks and mitigations", kind: "text" },
    { key: "regulatory_context", label: "Regulatory context", kind: "json" },
    { key: "business_segment_id", label: "Business segment", kind: "text" },
    { key: "value_stream_id", label: "Value stream", kind: "text" },
    { key: "opportunity_id", label: "Linked opportunity", kind: "text" },
    { key: "target_financial_value", label: "Target financial value", kind: "number" },
    { key: "requested_investment", label: "Requested investment", kind: "number" },
    { key: "payback_period_months", label: "Payback period (months)", kind: "number" },
    { key: "currency", label: "Currency", kind: "text" },
    { key: "reporting_period", label: "Reporting period", kind: "text" },
    { key: "baseline_value", label: "Baseline value", kind: "number" },
    { key: "unit", label: "Value unit", kind: "text" },
    { key: "risk_tier", label: "Risk tier", kind: "text" },
    { key: "annual_volume", label: "Financial · annual eligible volume", kind: "number" },
    { key: "unit_cost", label: "Financial · value per unit", kind: "number" },
    { key: "expected_benefit_pct", label: "Financial · expected benefit rate (%)", kind: "number" },
    { key: "annual_operating_cost", label: "Financial · annual operating cost", kind: "number" },
    { key: "cash_conversion_pct", label: "Financial · cash conversion (%)", kind: "number" },
    { key: "implementation_cost", label: "Financial · implementation cost", kind: "number" },
    { key: "adoption_pct", label: "Financial · adoption (%)", kind: "number" },
    { key: "containment_pct", label: "Financial · containment (%)", kind: "number" },
    { key: "handling_reduction_pct", label: "Financial · handling reduction (%)", kind: "number" },
    { key: "ai_run_cost_per_unit", label: "Financial · AI run cost per unit", kind: "number" },
    { key: "months_to_launch", label: "Financial · months to launch", kind: "number" },
    { key: "financial_period", label: "Financial · period", kind: "text" },
    { key: "measures", label: "Measures / KPIs", kind: "json" },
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
    { key: "waterfall_phase", label: "Waterfall phase", kind: "text" },
    { key: "waterfall_milestone", label: "Waterfall milestone", kind: "text" },
    { key: "wbs_code", label: "Work breakdown structure code", kind: "text" },
    { key: "art_id", label: "SAFe ART ID", kind: "text" },
    { key: "pi_id", label: "SAFe PI ID", kind: "text" },
    { key: "feature_id", label: "SAFe feature ID", kind: "text" },
    { key: "story_id", label: "SAFe story ID", kind: "text" },
    { key: "reporting_period", label: "Reporting period", kind: "text" },
    { key: "currency", label: "Currency", kind: "text" },
    { key: "unit", label: "Value unit", kind: "text" },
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
    { key: "baseline_value", label: "Baseline value", kind: "number" },
    { key: "currency", label: "Currency", kind: "text" },
  ],
  value_stream: [
    { key: "title", label: "Title", kind: "text" },
    { key: "description", label: "Description", kind: "text" },
    { key: "business_segment_id", label: "Business segment", kind: "text" },
    { key: "target_value", label: "Target value", kind: "number" },
    { key: "current_value", label: "Current value", kind: "number" },
    { key: "unit", label: "Unit", kind: "text" },
    { key: "currency", label: "Currency", kind: "text" },
    { key: "reporting_period", label: "Reporting period", kind: "text" },
    { key: "baseline_value", label: "Baseline value", kind: "number" },
  ],
  segment: [
    { key: "title", label: "Title", kind: "text" },
    { key: "description", label: "Description", kind: "text" },
    { key: "operating_entity", label: "Operating entity", kind: "text" },
  ],
  use_case: [
    { key: "title", label: "Title", kind: "text" },
    { key: "description", label: "Description", kind: "text" },
    { key: "owner", label: "Owner", kind: "text" },
  ],
};

const RELATION_FIELDS = Object.fromEntries(
  [
    ...VRO_RELATIONSHIP_FIELDS,
    ...VRO_IMPORTABLE_ENTITY_TYPES.flatMap(entityType => listVroOntologyRelationshipFields(entityType)),
  ].map(relation => [relation.field, relation]),
) as Record<string, VroRelationshipField | VroOntologyRelationshipField>;

function fieldsFor(entityType: EntityType) {
  if (VRO_ENTITY_TYPES.includes(entityType as VroEntityType)) return FIELDS[entityType as VroEntityType];
  return Object.keys(VRO_ENTITIES[entityType].fields).map(key => ({
    key,
    label: key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replaceAll("_", " ")
      .replace(/^./, character => character.toUpperCase()),
    kind: getVroFieldKind(entityType, key) || "text" as const,
  }));
}

const mappingSchema = z.object({
  batchId: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  entityType: z.enum(ENTITY_TYPES),
  sourceKeyColumn: z.string().trim().min(1).max(200),
  displayNameColumn: z.string().trim().min(1).max(200),
  fields: z.array(z.object({
    sourceColumn: z.string().trim().min(1).max(200),
    sourceColumnId: z.string().trim().min(1).max(240).optional(),
    targetField: z.string().trim().min(1).max(100),
  }).strict()).min(1).max(60),
  methodology: z.enum(["waterfall", "safe"]).optional(),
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
      await db.execute(sql`ALTER TABLE vro_import_batches
        ADD COLUMN IF NOT EXISTS header_row integer NOT NULL DEFAULT 1`);
      await db.execute(sql`ALTER TABLE vro_import_batches
        ADD COLUMN IF NOT EXISTS data_start_row integer NOT NULL DEFAULT 2`);
      await db.execute(sql`ALTER TABLE vro_import_batches
        ADD COLUMN IF NOT EXISTS data_end_row integer`);
      await db.execute(sql`ALTER TABLE vro_import_batches
        ADD COLUMN IF NOT EXISTS start_column integer NOT NULL DEFAULT 0`);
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
        projection_status text NOT NULL DEFAULT 'not_started',
        projection_error text,
        applied_at timestamp,
        UNIQUE(batch_id, row_number)
      )`);
      await db.execute(sql`ALTER TABLE vro_import_rows
        ADD COLUMN IF NOT EXISTS projection_status text NOT NULL DEFAULT 'not_started'`);
      await db.execute(sql`ALTER TABLE vro_import_rows
        ADD COLUMN IF NOT EXISTS projection_error text`);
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

export function parseWorkbook(
  buffer: Buffer,
  fileName: string,
  options: { sheetName?: string; headerRow?: number; dataStartRow?: number; dataEndRow?: number } = {},
) {
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true, raw: true });
  const sheetName = options.sheetName || workbook.SheetNames[0];
  if (!sheetName) throw new Error("The workbook has no sheets.");
  if (!workbook.SheetNames.includes(sheetName)) throw new Error(`Worksheet "${sheetName}" was not found in this workbook.`);
  const sheet = workbook.Sheets[sheetName];
  const range = sheet?.["!ref"];
  if (!range) throw new Error(`Worksheet "${sheetName}" is empty.`);
  const decoded = XLSX.utils.decode_range(range);
  const headerRow = options.headerRow ?? decoded.s.r + 1;
  const dataStartRow = options.dataStartRow ?? headerRow + 1;
  const dataEndRow = options.dataEndRow ?? decoded.e.r + 1;
  if (headerRow < decoded.s.r + 1 || dataStartRow <= headerRow || dataEndRow < dataStartRow || dataEndRow > decoded.e.r + 1) {
    throw new Error("Choose a valid header row and data range from the selected worksheet.");
  }
  if (dataEndRow - dataStartRow + 1 > 2000 || decoded.e.c - decoded.s.c > 59) {
    throw new Error("The import is limited to 2,000 data rows and 60 columns.");
  }
  for (const [address, cell] of Object.entries(sheet)) {
    if (address.startsWith("!")) continue;
    if (cell && typeof cell === "object" && "f" in cell && (cell as XLSX.CellObject).f) {
      throw new Error("Formula cells are not accepted. Replace formulas with reviewed values before upload.");
    }
  }
  const rowValues = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    range: { s: { r: headerRow - 1, c: decoded.s.c }, e: { r: dataEndRow - 1, c: decoded.e.c } },
    defval: null,
    raw: true,
    blankrows: true,
  });
  const headerValues = rowValues[0] || [];
  const headers = headerValues.map((value, index) => String(value ?? "").trim() || `Column ${index + 1}`);
  if (new Set(headers).size !== headers.length) throw new Error("Worksheet column headers must be unique before mapping.");
  if (headers.includes("__sourceRowNumber")) throw new Error('Rename the reserved "__sourceRowNumber" worksheet column.');
  const rows = rowValues.slice(dataStartRow - headerRow)
    .map((values, index) => {
      const row: Record<string, unknown> = Object.fromEntries(headers.map((header, columnIndex) => [header, values[columnIndex] ?? null]));
      row.__sourceRowNumber = dataStartRow + index;
      return row;
    })
    .filter(row => headers.some(header => row[header] !== null && row[header] !== ""));
  if (!rows.length) throw new Error("The selected worksheet range has no data rows.");
  if (!headers.length) throw new Error("The worksheet does not have a header row.");
  const cleanRows = rows.map(row => ({
    ...Object.fromEntries(headers.map(header => [header, safeCellValue(row[header])])),
    __sourceRowNumber: row.__sourceRowNumber,
  }));
  return {
    sheetName,
    headerRow,
    dataStartRow,
    dataEndRow,
    startColumn: decoded.s.c,
    headers,
    rows: cleanRows,
    hash: createHash("sha256").update(buffer).digest("hex"),
    sourceFileName: fileName.slice(0, 250),
  };
}

function importMappingIdentity(configId: string, entityType: string, name: string): string {
  return createHash("sha256")
    .update(`${configId}|${entityType}|${name.toLowerCase()}`)
    .digest("hex")
    .slice(0, 24);
}

function sourceRevisionFor(raw: Record<string, unknown>, mapped: Record<string, unknown>): string {
  const visibleMapped = Object.fromEntries(Object.entries(mapped).filter(([key]) => !key.startsWith("__")));
  const relationships = Array.isArray(mapped.__resolvedRelationships) ? mapped.__resolvedRelationships : [];
  return createHash("sha256").update(JSON.stringify({ raw, mapped: visibleMapped, relationships })).digest("hex");
}

export function validateFieldMapping(
  mapping: z.infer<typeof mappingSchema>,
  headers: string[],
) {
  const errors: string[] = [];
  const available = new Set(headers);
  if (!available.has(mapping.sourceKeyColumn)) errors.push("The selected source key column is missing from this worksheet.");
  if (!available.has(mapping.displayNameColumn)) errors.push("The selected title column is missing from this worksheet.");
  const entityFields = new Set(fieldsFor(mapping.entityType).map(field => field.key));
  const targetFields = new Set<string>();
  for (const field of mapping.fields) {
    if (!available.has(field.sourceColumn)) errors.push(`Source column "${field.sourceColumn}" does not exist in the uploaded worksheet.`);
    const relation = RELATION_FIELDS[field.targetField];
    const sharedTarget = getVroMappedTarget(mapping.entityType, field.targetField);
    if (!entityFields.has(field.targetField) && !sharedTarget) {
      errors.push(`"${field.targetField}" is not a supported ${mapping.entityType.replaceAll("_", " ")} field or relationship.`);
    }
    if (relation && !(relation.sourceTypes as readonly VroOntologyEntityType[]).includes(mapping.entityType)) {
      errors.push(`"${field.targetField}" is not a valid relationship for a ${mapping.entityType.replaceAll("_", " ")}.`);
    } else if (relation && sharedTarget?.kind !== "relationship") {
      errors.push(`"${field.targetField}" does not match a typed relationship in ontology version ${VRO_ONTOLOGY_VERSION}.`);
    }
    if (targetFields.has(field.targetField)) errors.push(`Target field "${field.targetField}" is mapped more than once.`);
    targetFields.add(field.targetField);
  }
  if (!mapping.fields.some(field => field.targetField === "title")) {
    errors.push("Map a source column to Title before saving this mapping.");
  }
  const waterfallNative = VRO_WATERFALL_ENTITY_TYPES.includes(mapping.entityType as (typeof VRO_WATERFALL_ENTITY_TYPES)[number]);
  const safeNative = VRO_SAFE_ENTITY_TYPES.includes(mapping.entityType as (typeof VRO_SAFE_ENTITY_TYPES)[number]);
  const nativePlanType = waterfallNative || safeNative;
  if (mapping.entityType === "project" && !mapping.methodology) {
    errors.push("Choose the project methodology explicitly: Waterfall or SAFe.");
  }
  if (nativePlanType && !mapping.methodology) {
    errors.push(`Choose the ${waterfallNative ? "Waterfall" : "SAFe"} methodology profile for this native plan entity.`);
  }
  if (waterfallNative && mapping.methodology !== "waterfall") {
    errors.push("Waterfall plan entities require the Waterfall profile.");
  }
  if (safeNative && mapping.methodology !== "safe") {
    errors.push("SAFe plan entities require the SAFe profile.");
  }
  if (mapping.methodology && mapping.entityType !== "project" && !nativePlanType) {
    errors.push("A methodology profile is only valid for a project or native plan entity.");
  }
  if (mapping.methodology === "waterfall" && ["art_id", "pi_id", "feature_id", "story_id"].some(key => targetFields.has(key))) {
    errors.push("SAFe ART/PI/feature/story fields cannot be mapped into a Waterfall project profile.");
  }
  if (mapping.methodology === "safe" && ["waterfall_phase", "waterfall_milestone", "wbs_code"].some(key => targetFields.has(key))) {
    errors.push("Waterfall phase/milestone/WBS fields cannot be mapped into a SAFe project profile.");
  }
  return errors;
}

export function validateMappedMeasureContext(
  mapped: Record<string, unknown>,
  mapping: Pick<z.infer<typeof mappingSchema>, "fields">,
) {
  return validateVroMappedMeasureContext(mapped, mapping);
}

export function sourceCellEvidence(
  headers: string[],
  mapping: Pick<z.infer<typeof mappingSchema>, "fields">,
  raw: Record<string, unknown>,
  rowNumber: number,
  sourceFileName: string,
  sourceFileSha256: string,
  sheetName: string,
  startColumn = 0,
) {
  const columns = [...new Set(mapping.fields.map(field => field.sourceColumn))];
  return {
    sourceSystem: "excel",
    sourceFileName,
    sourceFileSha256,
    sheetName,
    rowNumber,
    cells: columns.map(sourceColumn => {
      const columnIndex = headers.indexOf(sourceColumn);
      const mappedField = mapping.fields.find(field => field.sourceColumn === sourceColumn);
      return {
        sourceColumn,
        ...(mappedField?.sourceColumnId ? { sourceColumnId: mappedField.sourceColumnId } : {}),
        cellAddress: columnIndex >= 0
          ? XLSX.utils.encode_cell({ r: rowNumber - 1, c: startColumn + columnIndex })
          : null,
        value: safeCellValue(raw[sourceColumn]),
      };
    }),
  };
}

type WorkbookProjectionMapping = Pick<z.infer<typeof mappingSchema>, "displayNameColumn" | "fields">;

export function buildExcelVroGraphProjection(input: {
  configId: string;
  batchId: string;
  entityType: string;
  mappingIdentity: string;
  mappingVersion: string;
  sourceKey: string;
  raw: Record<string, unknown>;
  mapped: Record<string, unknown>;
  mapping: WorkbookProjectionMapping;
  headers: string[];
  rowNumber: number;
  sourceFileName: string;
  sourceFileSha256: string;
  sheetName: string;
  startColumn?: number;
}): MondayGraphProjection {
  const {
    configId, batchId, entityType, mappingIdentity, mappingVersion, sourceKey,
    raw, mapped, mapping, headers, rowNumber, sourceFileName, sourceFileSha256,
    sheetName, startColumn = 0,
  } = input;
  const relationships = Array.isArray(mapped.__resolvedRelationships)
    ? mapped.__resolvedRelationships as NonNullable<MondayGraphProjection["relationships"]>
    : [];

  return {
    configId,
    boardId: `import:${mappingIdentity}`,
    itemId: sourceKey,
    itemName: String(mapped.title || raw[mapping.displayNameColumn] || sourceKey),
    mappedEntityType: entityType,
    sourceSystem: "excel",
    sourceRecordKey: `excel:${configId}:${entityType}:${mappingIdentity}:${sourceKey}`,
    sourceEventId: batchId,
    sourceRevision: sourceRevisionFor(raw, mapped),
    mappingVersion,
    ontologyVersion: VRO_ONTOLOGY_VERSION,
    sourceEvidence: sourceCellEvidence(
      headers,
      mapping,
      raw,
      rowNumber,
      sourceFileName,
      sourceFileSha256,
      sheetName,
      startColumn,
    ),
    relationships,
    values: mapping.fields.flatMap(field => {
      if (RELATION_FIELDS[field.targetField]) return [];
      const value = mapped[field.targetField];
      return value === undefined ? [] : [{
        targetField: field.targetField,
        sourceColumnId: field.sourceColumnId || field.sourceColumn,
        sourceColumnTitle: field.sourceColumn,
        value,
        unit: typeof mapped.unit === "string" ? mapped.unit : null,
        currency: typeof mapped.currency === "string" ? mapped.currency : null,
        periodLabel: typeof mapped.reporting_period === "string" ? mapped.reporting_period : null,
      }];
    }),
  };
}

export function registerVroImportCenterRoutes(app: Express) {
  const submitter = accessPolicy.requireRoles("admin", "editor");
  const admin = accessPolicy.requireRoles("admin");

  app.get("/api/vro/import-center/ontology", submitter, async (req, res) => {
    const configId = await authorizeAllianz(req, res);
    if (!configId) return;
    res.json({
      configId,
      ontologyVersion: VRO_ONTOLOGY_VERSION,
      methodologyProfiles: VRO_METHODOLOGY_PROFILES,
      relationships: VRO_RELATIONSHIPS,
      entityTypes: ENTITY_TYPES.map(entityType => ({
        entityType,
        fields: fieldsFor(entityType).map(field => ({
          ...field,
          metadata: getVroFieldMetadata(entityType, field.key) || null,
        })),
        relationships: [
          ...VRO_RELATIONSHIP_FIELDS.filter(relation => relation.sourceTypes.includes(entityType as VroEntityType)),
          ...listVroOntologyRelationshipFields(entityType),
        ],
      })),
    });
  });

  app.post("/api/vro/import-center/safe-relational/preview", submitter, async (req, res) => {
    try {
      const configId = await authorizeAllianz(req, res);
      if (!configId) return;
      const preview = await previewSafeRelationalGraphProjection(configId);
      res.json(preview);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Could not preview the existing SAFe records." });
    }
  });

  app.post("/api/vro/import-center/safe-relational/apply", admin, async (_req, res) => {
    res.status(403).json({
      error: "This existing-record projection is preview-only. Separate owner approval is required before applying graph records.",
    });
  });

  app.get("/api/vro/import-center", submitter, async (req, res) => {
    try {
      const configId = await authorizeAllianz(req, res);
      if (!configId) return;
      await ensureSchema();
      const [mappings, batches] = await Promise.all([
        db.execute(sql`SELECT id, name, entity_type, version, status, created_by, approved_by, created_at, updated_at
          FROM vro_import_mappings WHERE config_id=${configId} ORDER BY updated_at DESC LIMIT 100`),
        db.execute(sql`SELECT id, source_file_name, sheet_name, header_row, data_start_row, data_end_row,
          mapping_id, status, total_rows, mapped_rows, rejected_rows, created_by, created_at, applied_at
          FROM vro_import_batches WHERE config_id=${configId} ORDER BY created_at DESC LIMIT 100`),
      ]);
      res.json({ mappings: mappings.rows, batches: batches.rows, scope: "Allianz tenant" });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Could not load Import Center." });
    }
  });

  app.post("/api/vro/import-center/uploads/inspect", submitter, upload.single("file"), async (req, res) => {
    try {
      const configId = await authorizeAllianz(req, res);
      if (!configId) return;
      if (!req.file) return res.status(400).json({ error: "Choose an Excel or CSV file to inspect." });
      const workbook = XLSX.read(req.file.buffer, { type: "buffer", cellDates: true, raw: true });
      if (!workbook.SheetNames.length) return res.status(400).json({ error: "The workbook has no worksheets." });
      const sheets = workbook.SheetNames.map(sheetName => {
        const sheet = workbook.Sheets[sheetName];
        const range = sheet?.["!ref"];
        if (!range) return { sheetName, headerPreview: [], rowCount: 0, columnCount: 0 };
        const decoded = XLSX.utils.decode_range(range);
        const header = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
          header: 1,
          range: decoded.s.r,
          defval: null,
          raw: true,
        })[0] || [];
        return {
          sheetName,
          headerPreview: header.slice(0, 60).map((value, index) => String(value ?? "").trim() || `Column ${index + 1}`),
          rowCount: decoded.e.r - decoded.s.r + 1,
          columnCount: Math.min(decoded.e.c - decoded.s.c + 1, 60),
          startRow: decoded.s.r + 1,
          endRow: decoded.e.r + 1,
        };
      });
      res.json({ sourceFileName: req.file.originalname.slice(0, 250), sheets, scope: "Allianz tenant" });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Could not inspect the workbook." });
    }
  });

  app.post("/api/vro/import-center/uploads", submitter, upload.single("file"), async (req, res) => {
    try {
      const configId = await authorizeAllianz(req, res);
      if (!configId) return;
      if (!req.file) return res.status(400).json({ error: "Choose an Excel or CSV file." });
      await ensureSchema();
      const optionsSchema = z.object({
        sheetName: z.string().trim().min(1).max(200).optional(),
        headerRow: z.coerce.number().int().min(1).max(2001).optional(),
        dataStartRow: z.coerce.number().int().min(2).max(2002).optional(),
        dataEndRow: z.coerce.number().int().min(2).max(2002).optional(),
      }).strict();
      const options = optionsSchema.parse({
        ...(req.body?.sheetName ? { sheetName: req.body.sheetName } : {}),
        ...(req.body?.headerRow ? { headerRow: req.body.headerRow } : {}),
        ...(req.body?.dataStartRow ? { dataStartRow: req.body.dataStartRow } : {}),
        ...(req.body?.dataEndRow ? { dataEndRow: req.body.dataEndRow } : {}),
      });
      const parsed = parseWorkbook(req.file.buffer, req.file.originalname, options);
      const id = randomUUID();
      const user = actor(req);
      await db.execute(sql`INSERT INTO vro_import_batches
        (id, config_id, source_file_name, source_file_sha256, sheet_name, header_row, data_start_row, data_end_row, start_column,
         headers, raw_rows, status, total_rows, created_by)
        VALUES (${id}, ${configId}, ${parsed.sourceFileName}, ${parsed.hash}, ${parsed.sheetName},
          ${parsed.headerRow}, ${parsed.dataStartRow}, ${parsed.dataEndRow}, ${parsed.startColumn},
          ${JSON.stringify(parsed.headers)}::jsonb, ${JSON.stringify(parsed.rows)}::jsonb, 'uploaded',
          ${parsed.rows.length}, ${user.id})`);
      res.status(201).json({
        batch: {
          id,
          sourceFileName: parsed.sourceFileName,
          sheetName: parsed.sheetName,
          headerRow: parsed.headerRow,
          dataStartRow: parsed.dataStartRow,
          dataEndRow: parsed.dataEndRow,
          totalRows: parsed.rows.length,
          status: "uploaded",
        },
        headers: parsed.headers,
        sampleRows: parsed.rows.slice(0, 8),
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Could not read the workbook." });
    }
  });

  app.post("/api/vro/import-center/mappings", submitter, async (req, res) => {
    try {
      const parsed = mappingSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Invalid mapping definition.", details: parsed.error.flatten() });
      const configId = await authorizeAllianz(req, res);
      if (!configId) return;
      await ensureSchema();
      const [batchResult] = (await db.execute(sql`SELECT headers, sheet_name FROM vro_import_batches
        WHERE id=${parsed.data.batchId} AND config_id=${configId}`)).rows;
      if (!batchResult) return res.status(404).json({ error: "The uploaded workbook was not found in this workspace." });
      const headers = batchResult.headers as string[];
      const validationErrors = validateFieldMapping(parsed.data, headers);
      if (validationErrors.length) return res.status(400).json({ error: "Fix the mapping before saving it.", details: validationErrors });
      const user = actor(req);
      const id = randomUUID();
      const schemaHash = createHash("sha256").update(JSON.stringify(headers)).digest("hex");
      const mappingData = {
        sourceKeyColumn: parsed.data.sourceKeyColumn,
        displayNameColumn: parsed.data.displayNameColumn,
        sourceSheetName: String(batchResult.sheet_name),
        sourceSchemaFingerprint: schemaHash,
        ontologyVersion: VRO_ONTOLOGY_VERSION,
        methodologyProfileVersion: parsed.data.methodology ? `${parsed.data.methodology}:1` : null,
        fields: parsed.data.fields.map(field => {
          const columnIndex = headers.indexOf(field.sourceColumn);
          const identityDigest = createHash("sha256")
            .update(`excel|${String(batchResult.sheet_name)}|${columnIndex}`)
            .digest("hex").slice(0, 20);
          return { ...field, sourceColumnId: `excel:${identityDigest}` };
        }),
        methodology: parsed.data.methodology || null,
      };
      const status = user.role === "admin" ? "approved" : "pending_approval";
      const previous = await db.execute(sql`SELECT COALESCE(MAX(version), 0)::integer AS version
        FROM vro_import_mappings
        WHERE config_id=${configId} AND name=${parsed.data.name} AND entity_type=${parsed.data.entityType}`);
      const version = Number(previous.rows[0]?.version || 0) + 1;
      await db.execute(sql`INSERT INTO vro_import_mappings
        (id, config_id, name, entity_type, source_schema_hash, mapping_json, version, status, created_by, approved_by)
        VALUES (${id}, ${configId}, ${parsed.data.name}, ${parsed.data.entityType}, ${schemaHash},
          ${JSON.stringify(mappingData)}::jsonb, ${version}, ${status}, ${user.id}, ${status === "approved" ? user.id : null})`);
      await db.execute(sql`UPDATE vro_import_batches SET mapping_id=${id} WHERE id=${parsed.data.batchId} AND config_id=${configId}`);
      res.status(201).json({ mapping: { id, name: parsed.data.name, entityType: parsed.data.entityType, version, status } });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Could not save the mapping." });
    }
  });

  app.post("/api/vro/import-center/mappings/:id/approve", admin, async (req, res) => {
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

  app.get("/api/vro/import-center/batches/:id", submitter, async (req, res) => {
    try {
      const configId = await authorizeAllianz(req, res);
      if (!configId) return;
      await ensureSchema();
      const [batch] = (await db.execute(sql`SELECT id, source_file_name, sheet_name, header_row, data_start_row,
        data_end_row, headers, raw_rows, status, total_rows
        FROM vro_import_batches WHERE id=${req.params.id} AND config_id=${configId}`)).rows as any[];
      if (!batch) return res.status(404).json({ error: "Import batch not found." });
      const rows = Array.isArray(batch.raw_rows) ? batch.raw_rows : [];
      res.json({
        batch: {
          id: batch.id,
          sourceFileName: batch.source_file_name,
          sheetName: batch.sheet_name,
          totalRows: batch.total_rows,
          status: batch.status,
        },
        headers: batch.headers,
        sampleRows: rows.slice(0, 8),
        range: {
          headerRow: batch.header_row,
          dataStartRow: batch.data_start_row,
          dataEndRow: batch.data_end_row,
        },
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Could not load the import batch." });
    }
  });

  app.post("/api/vro/import-center/batches/:id/preview", submitter, async (req, res) => {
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
      const mapping = mappingRow.mapping_json as {
        sourceKeyColumn: string;
        displayNameColumn: string;
        sourceSheetName?: string | null;
        fields: Array<{ sourceColumn: string; sourceColumnId?: string; targetField: string }>;
        methodology?: "waterfall" | "safe" | null;
      };
      if (mapping.sourceSheetName && mapping.sourceSheetName !== batch.sheet_name) {
        return res.status(409).json({ error: "This mapping belongs to a different worksheet. Create a new mapping version for this sheet." });
      }
      const definition = mappingSchema.parse({
        batchId: batch.id, name: mappingRow.name, entityType: mappingRow.entity_type,
        sourceKeyColumn: mapping.sourceKeyColumn, displayNameColumn: mapping.displayNameColumn,
        fields: mapping.fields, methodology: mapping.methodology || undefined,
      });
      const mapErrors = validateFieldMapping(definition, headers);
      if (mapErrors.length) return res.status(400).json({ error: "Saved mapping is not valid for this file.", details: mapErrors });
      const rawRows = batch.raw_rows as Array<Record<string, unknown>>;
      await db.execute(sql`DELETE FROM vro_import_rows WHERE config_id=${configId} AND batch_id=${batch.id}`);
      const preview: Array<{
        rowNumber: number;
        sourceKey: string;
        title: string;
        action: "create" | "update" | "unchanged" | "quarantined";
        before: Record<string, unknown>;
        mapped: Record<string, unknown>;
        errors: string[];
      }> = [];
      let mappedCount = 0;
      let createCount = 0;
      let updateCount = 0;
      let unchangedCount = 0;
      let quarantinedCount = 0;
      const mappingIdentity = importMappingIdentity(configId, mappingRow.entity_type, mappingRow.name);
      const sourceRecordPrefix = `excel:${configId}:${mappingRow.entity_type}:${mappingIdentity}:`;
      const existingRows = await db.execute(sql`
        SELECT DISTINCT ON (e.source_record_key) e.source_record_key, f.source_revision
        FROM vro_graph_entities e
        LEFT JOIN vro_graph_facts f ON f.config_id=e.config_id AND f.entity_id=e.id
        WHERE e.config_id=${configId} AND e.entity_type=${mappingRow.entity_type}
          AND left(e.source_record_key, length(${sourceRecordPrefix}))=${sourceRecordPrefix}
        ORDER BY e.source_record_key, f.recorded_at DESC NULLS LAST, f.id DESC
      `);
      const existingRevisionByKey = new Map<string, string | null>(
        existingRows.rows.map(row => [String(row.source_record_key), row.source_revision == null ? null : String(row.source_revision)]),
      );
      const sourceKeyCounts = new Map<string, number>();
      for (const raw of rawRows) {
        const key = String(raw[mapping.sourceKeyColumn] ?? "").trim();
        if (key) sourceKeyCounts.set(key, (sourceKeyCounts.get(key) || 0) + 1);
      }
      const referenceCache = new Map<string, ReturnType<typeof resolveVroCanonicalReference>>();
      for (let index = 0; index < rawRows.length; index++) {
        const raw = rawRows[index];
        const rowNumber = Number(raw.__sourceRowNumber || Number(batch.data_start_row || 2) + index);
        const sourceKey = String(raw[mapping.sourceKeyColumn] ?? "").trim();
        const title = String(raw[mapping.displayNameColumn] ?? "").trim();
        const mapped: Record<string, unknown> = { title };
        const errors: string[] = [];
        const resolvedRelationships: Array<{ predicate: string; entityType: VroOntologyEntityType; entityId: string; displayName: string }> = [];
        if (!sourceKey) errors.push(`Missing stable source key in "${mapping.sourceKeyColumn}".`);
        else if (sourceKey.length > 200) errors.push("Stable source keys must be no longer than 200 characters.");
        else if ((sourceKeyCounts.get(sourceKey) || 0) > 1) errors.push(`Source key "${sourceKey}" appears more than once in this worksheet.`);
        if (!title) errors.push(`Missing title in "${mapping.displayNameColumn}".`);
        for (const field of mapping.fields) {
          const relation = RELATION_FIELDS[field.targetField];
          const value = safeCellValue(raw[field.sourceColumn]);
          if (value === null || value === undefined || value === "") continue;
          if (relation) {
            const references = (relation.multiple ? String(value).split(/[;,]/) : [String(value)])
              .map(reference => reference.trim())
              .filter(Boolean);
            if (!references.length) {
              errors.push(`"${field.sourceColumn}" contains no ${relation.label} IDs.`);
              continue;
            }
            mapped[field.targetField] = relation.multiple ? references.join(", ") : references[0];
            for (const reference of references) {
              const cacheKey = `${relation.entityType}:${reference}`;
              let resolution = referenceCache.get(cacheKey);
              if (!resolution) {
                resolution = resolveVroCanonicalReference(configId, relation.entityType, reference);
                referenceCache.set(cacheKey, resolution);
              }
              const resolved = await resolution;
              if (resolved.status === "missing") {
                errors.push(`"${field.sourceColumn}" references unknown ${relation.label} ID "${reference}".`);
              } else if (resolved.status === "ambiguous") {
                errors.push(`"${field.sourceColumn}" references ambiguous ${relation.label} ID "${reference}".`);
              } else {
                resolvedRelationships.push({
                  predicate: relation.predicate,
                  entityType: relation.entityType,
                  entityId: resolved.entityId,
                  displayName: resolved.displayName,
                });
              }
            }
            continue;
          }
          const descriptor = fieldsFor(mappingRow.entity_type as EntityType).find(item => item.key === field.targetField);
          if (value === null || value === undefined || value === "") {
            mapped[field.targetField] = null;
            continue;
          }
          if (descriptor?.kind === "number") {
            const numeric = typeof value === "number" ? value : Number(String(value).replace(/,/g, ""));
            if (!Number.isFinite(numeric)) errors.push(`"${field.sourceColumn}" must be numeric for ${descriptor.label}.`);
            else mapped[field.targetField] = numeric;
          } else if (descriptor?.kind === "date") {
            const date = value instanceof Date ? value : new Date(String(value));
            if (Number.isNaN(date.getTime())) errors.push(`"${field.sourceColumn}" must contain a valid date.`);
            else mapped[field.targetField] = date.toISOString();
          } else if (descriptor?.kind === "boolean") {
            const normalized = String(value).trim().toLowerCase();
            if (["true", "yes", "1", "checked"].includes(normalized)) mapped[field.targetField] = true;
            else if (["false", "no", "0", "unchecked"].includes(normalized)) mapped[field.targetField] = false;
            else errors.push(`"${field.sourceColumn}" must contain a boolean value for ${descriptor.label}.`);
          } else if (descriptor?.kind === "json") {
            if (typeof value === "object" && value !== null) {
              mapped[field.targetField] = value;
            } else {
              try {
                mapped[field.targetField] = JSON.parse(String(value));
              } catch {
                errors.push(`"${field.sourceColumn}" must contain valid JSON for ${descriptor.label}.`);
              }
            }
          } else if (field.targetField === "currency") {
            const currency = String(value).trim().toUpperCase();
            if (!/^[A-Z]{3}$/.test(currency)) errors.push(`"${field.sourceColumn}" must contain a three-letter currency code.`);
            else mapped[field.targetField] = currency;
          } else if (field.targetField === "methodology") {
            const normalized = String(value).trim().toLowerCase();
            const rowMethodology = normalized === "safe" || normalized === "scaled agile framework"
              ? "safe" : normalized === "waterfall" ? "waterfall" : null;
            if (!rowMethodology) {
              errors.push(`"${field.sourceColumn}" must explicitly identify Waterfall or SAFe; no methodology conversion is inferred.`);
            } else if (mapping.methodology && rowMethodology !== mapping.methodology) {
              errors.push(`"${field.sourceColumn}" conflicts with the selected ${mapping.methodology === "safe" ? "SAFe" : "Waterfall"} profile.`);
            } else {
              mapped[field.targetField] = rowMethodology;
            }
          } else {
            mapped[field.targetField] = value;
          }
        }
        errors.push(...validateMappedMeasureContext(mapped, definition));
        if (mappingRow.entity_type === "project" && mapping.methodology && mapped.methodology === undefined) {
          mapped.methodology = mapping.methodology;
        }
        mapped.__resolvedRelationships = resolvedRelationships;
        const sourceRevision = sourceRevisionFor(raw, mapped);
        const sourceRecordKey = `${sourceRecordPrefix}${sourceKey}`;
        const hasExisting = sourceKey ? existingRevisionByKey.has(sourceRecordKey) : false;
        const existingRevision = existingRevisionByKey.get(sourceRecordKey);
        const action = errors.length
          ? "quarantined"
          : !hasExisting
            ? "create"
            : existingRevision === sourceRevision
              ? "unchanged"
              : "update";
        mapped.__action = action;
        const rowId = randomUUID();
        const status = errors.length ? "rejected" : "validated";
        if (!errors.length) mappedCount++;
        if (action === "create") createCount++;
        else if (action === "update") updateCount++;
        else if (action === "unchanged") unchangedCount++;
        else quarantinedCount++;
        await db.execute(sql`INSERT INTO vro_import_rows
          (id, config_id, batch_id, row_number, source_key, raw_data, mapped_data, validation_errors, status)
          VALUES (${rowId}, ${configId}, ${batch.id}, ${rowNumber}, ${sourceKey || `row-${rowNumber}`},
            ${JSON.stringify(raw)}::jsonb, ${JSON.stringify(mapped)}::jsonb, ${JSON.stringify(errors)}::jsonb, ${status})`);
        if (preview.length < 25) {
          const visibleMapped = Object.fromEntries(Object.entries(mapped).filter(([key]) => !key.startsWith("__")));
          let before: Record<string, unknown> = {};
          if (hasExisting) {
            const previousFacts = await db.execute(sql`
              SELECT DISTINCT ON (f.property_key) f.property_key, f.value
              FROM vro_graph_facts f
              JOIN vro_graph_entities e ON e.id=f.entity_id AND e.config_id=f.config_id
              WHERE f.config_id=${configId} AND e.source_record_key=${sourceRecordKey}
                AND NOT EXISTS (
                  SELECT 1 FROM vro_graph_facts successor
                  WHERE successor.config_id=f.config_id AND successor.supersedes_fact_id=f.id
                )
              ORDER BY f.property_key, f.recorded_at DESC, f.id DESC
            `);
            before = Object.fromEntries(previousFacts.rows.map(row => [String(row.property_key), row.value]));
          }
          preview.push({ rowNumber, sourceKey, title, action, before, mapped: visibleMapped, errors });
        }
      }
      const rejectedCount = rawRows.length - mappedCount;
      const batchStatus = mappingRow.status === "approved" ? "previewed" : "awaiting_mapping_approval";
      await db.execute(sql`UPDATE vro_import_batches SET mapping_id=${mappingRow.id}, status=${batchStatus},
        mapped_rows=${mappedCount}, rejected_rows=${rejectedCount} WHERE id=${batch.id} AND config_id=${configId}`);
      res.json({
        batchId: batch.id,
        mappingStatus: mappingRow.status,
        status: batchStatus,
        totalRows: rawRows.length,
        mappedRows: mappedCount,
        rejectedRows: rejectedCount,
        actions: { create: createCount, update: updateCount, unchanged: unchangedCount, quarantined: quarantinedCount },
        preview,
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Could not preview the import." });
    }
  });

  app.post("/api/vro/import-center/batches/:id/apply", submitter, async (req, res) => {
    try {
      const configId = await authorizeAllianz(req, res);
      if (!configId) return;
      await ensureSchema();
      const [batch] = (await db.execute(sql`SELECT b.*, m.name, m.entity_type, m.mapping_json, m.version AS mapping_version, m.status AS mapping_status
        FROM vro_import_batches b JOIN vro_import_mappings m ON m.id=b.mapping_id
        WHERE b.id=${req.params.id} AND b.config_id=${configId} AND m.config_id=${configId}`)).rows as any[];
      if (!batch) return res.status(404).json({ error: "Import batch or saved mapping not found." });
      if (batch.mapping_status !== "approved") return res.status(409).json({ error: "An administrator must approve this mapping before data can be applied." });
      if (!["previewed", "partial"].includes(batch.status)) return res.status(409).json({ error: "Preview the batch with its approved mapping before applying it." });
      const mapping = batch.mapping_json as {
        sourceKeyColumn: string;
        displayNameColumn: string;
        fields: Array<{ sourceColumn: string; sourceColumnId?: string; targetField: string }>;
        methodology?: "waterfall" | "safe" | null;
      };
      const mappingIdentity = importMappingIdentity(configId, batch.entity_type, String(batch.name || batch.mapping_id));
      const rows = await db.execute(sql`SELECT * FROM vro_import_rows
        WHERE config_id=${configId} AND batch_id=${batch.id} AND status='validated'
          AND projection_status <> 'succeeded'
        ORDER BY row_number`);
      let applied = 0;
      let unchanged = 0;
      let failed = 0;
      for (const row of rows.rows as any[]) {
        const raw = row.raw_data as Record<string, unknown>;
        const mapped = row.mapped_data as Record<string, unknown>;
        if (mapped.__action === "unchanged") {
          await db.execute(sql`UPDATE vro_import_rows SET status='unchanged'
            WHERE id=${row.id} AND config_id=${configId} AND batch_id=${batch.id}`);
          unchanged++;
          continue;
        }
        const projection = buildExcelVroGraphProjection({
          configId,
          batchId: String(batch.id),
          entityType: String(batch.entity_type),
          mappingIdentity,
          mappingVersion: `v${batch.mapping_version}`,
          sourceKey: String(row.source_key),
          raw,
          mapped,
          mapping,
          headers: batch.headers as string[],
          rowNumber: Number(row.row_number),
          sourceFileName: String(batch.source_file_name),
          sourceFileSha256: String(batch.source_file_sha256),
          sheetName: String(batch.sheet_name),
          startColumn: Number(batch.start_column || 0),
        });
        await db.execute(sql`UPDATE vro_import_rows SET projection_status='pending', projection_error=NULL
          WHERE id=${row.id} AND config_id=${configId} AND batch_id=${batch.id}`);
        try {
          await appendVroSourceProjection(projection);
          await db.execute(sql`UPDATE vro_import_rows SET status='applied', projection_status='succeeded',
            projection_error=NULL, applied_at=now()
            WHERE id=${row.id} AND config_id=${configId} AND batch_id=${batch.id}`);
          applied++;
        } catch (error) {
          const message = error instanceof Error ? error.message.slice(0, 1000) : "Graph projection failed.";
          await db.execute(sql`UPDATE vro_import_rows SET projection_status='failed', projection_error=${message}
            WHERE id=${row.id} AND config_id=${configId} AND batch_id=${batch.id}`);
          failed++;
        }
      }
      const finalStatus = Number(batch.rejected_rows) > 0 || failed > 0 ? "partial" : "applied";
      await db.execute(sql`UPDATE vro_import_batches SET status=${finalStatus}, applied_at=now()
        WHERE id=${batch.id} AND config_id=${configId}`);
      broadcastVroRefresh(configId);
      res.json({
        batchId: batch.id,
        status: finalStatus,
        appliedRows: applied,
        unchangedRows: unchanged,
        rejectedRows: Number(batch.rejected_rows),
        failedRows: failed,
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Could not apply the import." });
    }
  });
}
