import { createHash } from "node:crypto";
import { and, asc, eq, or, sql } from "drizzle-orm";
import {
  arts,
  capabilities,
  epics,
  features,
  portfolios,
  programIncrements,
  projects,
  vroGraphEntities,
  sprints,
  stories,
  strategicThemes,
  tasks,
  teams,
  valueStreams,
} from "@shared/schema";
import { VRO_ENTITIES, VRO_ONTOLOGY_VERSION } from "@shared/vroOntology";
import { db } from "./db";
import {
  appendVroSourceProjections,
  type MondayGraphProjection,
} from "./vroTemporalGraph";

const MAPPING_VERSION = "safe-relational-projection:1";
const SOURCE_SYSTEM = "vro-relational";
const MIGRATED_ENTITY_TYPES = [
  "project",
  "safe_strategic_theme",
  "safe_portfolio",
  "value_stream",
  "safe_art",
  "safe_team",
  "safe_program_increment",
  "safe_portfolio_epic",
  "safe_capability",
  "safe_feature",
  "safe_story",
  "safe_task",
  "safe_iteration",
] as const;

type SafeEntityType = (typeof MIGRATED_ENTITY_TYPES)[number];
type SourceRow = Record<string, unknown>;
export type SafeRelationalSourceRows = {
  strategicThemes: SourceRow[];
  portfolios: SourceRow[];
  valueStreams: SourceRow[];
  arts: SourceRow[];
  teams: SourceRow[];
  programIncrements: SourceRow[];
  epics: SourceRow[];
  capabilities: SourceRow[];
  features: SourceRow[];
  stories: SourceRow[];
  tasks: SourceRow[];
  sprints: SourceRow[];
  projects: SourceRow[];
};

type SourceGroup = {
  table: string;
  entityType: SafeEntityType;
  rows: SourceRow[];
};

type PlannedRecord = {
  sourceTable: string;
  sourceId: string;
  entityType: SafeEntityType;
  displayName: string;
  facts: Array<{ sourceField: string; targetField: string; value: unknown }>;
  relationships: Array<{
    predicate: string;
    targetType: string;
    targetId: string;
    targetName: string;
  }>;
};

export type SafeRelationalProjectionPreview = {
  configId: string;
  mappingVersion: string;
  ontologyVersion: string;
  fingerprint: string;
  entityCounts: Record<SafeEntityType, number>;
  totalEntities: number;
  totalFacts: number;
  totalRelationships: number;
  unresolvedReferenceCount: number;
  unresolvedReferences: Array<{
    sourceTable: string;
    sourceId: string;
    sourceField: string;
    targetType: string;
    targetId: string;
  }>;
  conflictCount: number;
  conflicts: Array<{
    entityType: string;
    canonicalKey: string;
    existingSourceSystem: string | null;
    existingSourceRecordKey: string | null;
  }>;
  graphSchemaAvailable: boolean;
  records: PlannedRecord[];
  sourceValuesArePreserved: true;
  sourceRowsWillBeUpdated: false;
};

export type SafeRelationalProjectionApplyResult = {
  configId: string;
  fingerprint: string;
  appliedEntities: number;
  facts: number;
  relationships: number;
  sourceRowsUpdated: 0;
};

function stableValue(value: unknown): unknown {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, stableValue(item)]),
    );
  }
  return value;
}

function stableJson(value: unknown): string {
  return JSON.stringify(stableValue(value));
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function asText(value: unknown): string {
  return value == null ? "" : String(value).trim();
}

function asDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== "string" || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

async function loadSourceRows(configId: string): Promise<SafeRelationalSourceRows> {
  const [
    themeRows,
    portfolioRows,
    valueStreamRows,
    artRows,
    teamRows,
    piRows,
    epicRows,
    capabilityRows,
    featureRows,
    storyRows,
    taskRows,
    sprintRows,
    projectRows,
  ] = await Promise.all([
    db.select().from(strategicThemes).where(eq(strategicThemes.configId, configId)).orderBy(asc(strategicThemes.id)),
    db.select().from(portfolios).where(eq(portfolios.configId, configId)).orderBy(asc(portfolios.id)),
    db.select().from(valueStreams).where(eq(valueStreams.configId, configId)).orderBy(asc(valueStreams.id)),
    db.select().from(arts).where(eq(arts.configId, configId)).orderBy(asc(arts.id)),
    db.select().from(teams).where(eq(teams.configId, configId)).orderBy(asc(teams.id)),
    db.select().from(programIncrements).where(eq(programIncrements.configId, configId)).orderBy(asc(programIncrements.id)),
    db.select().from(epics).where(eq(epics.configId, configId)).orderBy(asc(epics.id)),
    db.select().from(capabilities).where(eq(capabilities.configId, configId)).orderBy(asc(capabilities.id)),
    db.select().from(features).where(eq(features.configId, configId)).orderBy(asc(features.id)),
    db.select().from(stories).where(eq(stories.configId, configId)).orderBy(asc(stories.id)),
    db.select().from(tasks).where(eq(tasks.configId, configId)).orderBy(asc(tasks.id)),
    db.select().from(sprints).where(eq(sprints.configId, configId)).orderBy(asc(sprints.id)),
    db.select().from(projects).where(eq(projects.configId, configId)).orderBy(asc(projects.id)),
  ]);
  return {
    strategicThemes: themeRows as SourceRow[],
    portfolios: portfolioRows as SourceRow[],
    valueStreams: valueStreamRows as SourceRow[],
    arts: artRows as SourceRow[],
    teams: teamRows as SourceRow[],
    programIncrements: piRows as SourceRow[],
    epics: epicRows as SourceRow[],
    capabilities: capabilityRows as SourceRow[],
    features: featureRows as SourceRow[],
    stories: storyRows as SourceRow[],
    tasks: taskRows as SourceRow[],
    sprints: sprintRows as SourceRow[],
    projects: projectRows as SourceRow[],
  };
}

function sourceGroups(rows: SafeRelationalSourceRows): SourceGroup[] {
  const projectIdsWithPlanItems = new Set([
    ...rows.features.map(row => asText(row.projectId)),
    ...rows.stories.map(row => asText(row.projectId)),
    ...rows.tasks.map(row => asText(row.projectId)),
  ].filter(Boolean));
  const safeProjects = rows.projects.filter(row =>
    projectIdsWithPlanItems.has(asText(row.id)) ||
    ["portfolioId", "valueStreamId", "artId", "teamId", "epicId", "currentPi", "artName", "portfolioTheme"]
      .some(field => asText(row[field]) !== ""),
  );
  const groups: SourceGroup[] = [
    { table: "strategic_themes", entityType: "safe_strategic_theme", rows: rows.strategicThemes },
    { table: "portfolios", entityType: "safe_portfolio", rows: rows.portfolios },
    { table: "value_streams", entityType: "value_stream", rows: rows.valueStreams },
    { table: "arts", entityType: "safe_art", rows: rows.arts },
    { table: "teams", entityType: "safe_team", rows: rows.teams },
    { table: "program_increments", entityType: "safe_program_increment", rows: rows.programIncrements },
    { table: "epics", entityType: "safe_portfolio_epic", rows: rows.epics },
    { table: "capabilities", entityType: "safe_capability", rows: rows.capabilities },
    { table: "features", entityType: "safe_feature", rows: rows.features },
    { table: "stories", entityType: "safe_story", rows: rows.stories },
    { table: "tasks", entityType: "safe_task", rows: rows.tasks },
    { table: "sprints", entityType: "safe_iteration", rows: rows.sprints },
    { table: "projects", entityType: "project", rows: safeProjects },
  ];
  return groups.map(group => ({
    ...group,
    rows: [...group.rows].sort((left, right) => asText(left.id).localeCompare(asText(right.id))),
  }));
}

function createProjection(
  configId: string,
  group: SourceGroup,
  row: SourceRow,
): MondayGraphProjection {
  const id = asText(row.id);
  if (!id) throw new Error(`A ${group.table} record has no stable ID; it cannot be projected.`);
  const displayName = asText(row.name) || asText(row.title) || id;
  const allowedFields = new Set(Object.keys(VRO_ENTITIES[group.entityType].fields));
  const values = Object.entries(row).flatMap(([sourceField, rawValue]) => {
    if (["id", "configId", "createdAt", "updatedAt"].includes(sourceField)) return [];
    const targetField = sourceField === "name" ? "title" : sourceField;
    if (!allowedFields.has(targetField) || rawValue === null || rawValue === undefined) return [];
    return [{
      targetField,
      sourceColumnId: `${group.table}.${sourceField}`,
      sourceColumnTitle: sourceField,
      value: stableValue(rawValue),
    }];
  });
  const revision = hash(stableJson(row));
  const sourceUpdatedAt = asDate(row.updatedAt) || asDate(row.createdAt);
  return {
    configId,
    boardId: group.table,
    itemId: id,
    itemName: displayName,
    mappedEntityType: group.entityType,
    mappedEntityId: id,
    sourceSystem: SOURCE_SYSTEM,
    sourceRecordKey: `${group.table}:${id}`,
    promoteSourceIdentity: true,
    sourceEventId: revision,
    sourceRevision: revision,
    sourceUpdatedAt,
    validFrom: null,
    mappingVersion: MAPPING_VERSION,
    ontologyVersion: VRO_ONTOLOGY_VERSION,
    sourceEvidence: {
      sourceTable: group.table,
      sourcePrimaryKey: id,
      sourceConfigId: configId,
      sourceCreatedAt: stableValue(row.createdAt) ?? null,
      sourceUpdatedAt: stableValue(row.updatedAt) ?? stableValue(row.createdAt) ?? null,
      effectiveDateNotAsserted: true,
    },
    values,
    relationships: [],
  };
}

function planProjections(configId: string, rows: SafeRelationalSourceRows) {
  const groups = sourceGroups(rows);
  const projections = groups.flatMap(group => group.rows.map(row => createProjection(configId, group, row)));
  const projectionByKey = new Map(
    projections.map(projection => [
      `${projection.mappedEntityType}:${projection.mappedEntityId}`,
      projection,
    ]),
  );
  const byType = new Map<string, Map<string, { name: string; projection: MondayGraphProjection }>>();
  for (const group of groups) {
    const entries = new Map<string, { name: string; projection: MondayGraphProjection }>();
    for (const row of group.rows) {
      const id = asText(row.id);
      const projection = projectionByKey.get(`${group.entityType}:${id}`);
      if (projection) entries.set(id, { name: asText(row.name) || asText(row.title) || id, projection });
    }
    byType.set(group.entityType, entries);
  }

  const unresolved: SafeRelationalProjectionPreview["unresolvedReferences"] = [];
  const connect = (
    sourceType: SafeEntityType,
    sourceId: unknown,
    sourceField: string,
    targetType: SafeEntityType,
    targetId: unknown,
    predicate: string,
    direction: "outgoing" | "incoming" = "outgoing",
    required = true,
  ) => {
    const sourceKey = asText(sourceId);
    const targetKey = asText(targetId);
    if (!sourceKey || !targetKey) return;
    const source = byType.get(sourceType)?.get(sourceKey)?.projection;
    const target = byType.get(targetType)?.get(targetKey);
    if (!source) return;
    if (!target) {
      if (required) unresolved.push({
        sourceTable: source.boardId,
        sourceId: sourceKey,
        sourceField,
        targetType,
        targetId: targetKey,
      });
      return;
    }
    source.relationships ||= [];
    source.relationships.push({
      predicate,
      entityType: targetType,
      entityId: targetKey,
      displayName: target.name,
      direction,
      referenceOnly: true,
    });
  };

  for (const row of rows.strategicThemes) connect("safe_strategic_theme", row.id, "portfolioId", "safe_portfolio", row.portfolioId, "contains_strategic_theme", "incoming");
  for (const row of rows.valueStreams) connect("value_stream", row.id, "portfolioId", "safe_portfolio", row.portfolioId, "organizes", "incoming");
  for (const row of rows.arts) {
    connect("safe_art", row.id, "valueStreamId", "value_stream", row.valueStreamId, "has_art", "incoming");
    connect("safe_art", row.id, "portfolioId", "safe_portfolio", row.portfolioId, "belongs_to_portfolio");
  }
  for (const row of rows.teams) connect("safe_team", row.id, "artId", "safe_art", row.artId, "contains_team", "incoming");
  for (const row of rows.programIncrements) connect("safe_program_increment", row.id, "artId", "safe_art", row.artId, "plans_in", "incoming");
  for (const row of rows.epics) {
    connect("safe_portfolio_epic", row.id, "portfolioId", "safe_portfolio", row.portfolioId, "contains_epic", "incoming");
    connect("safe_portfolio_epic", row.id, "valueStreamId", "value_stream", row.valueStreamId, "aligns_to_value_stream");
  }
  for (const row of rows.capabilities) {
    connect("safe_capability", row.id, "epicId", "safe_portfolio_epic", row.epicId, "decomposes_into", "incoming");
    connect("safe_capability", row.id, "valueStreamId", "value_stream", row.valueStreamId, "aligns_to_value_stream");
  }
  for (const row of rows.features) {
    connect("safe_feature", row.id, "projectId", "project", row.projectId, "belongs_to_project");
  }
  for (const row of rows.stories) {
    connect("safe_story", row.id, "projectId", "project", row.projectId, "belongs_to_project");
    connect("safe_story", row.id, "featureId", "safe_feature", row.featureId, "implements_feature");
  }
  for (const row of rows.tasks) {
    connect("safe_task", row.id, "projectId", "project", row.projectId, "belongs_to_project");
    connect("safe_task", row.id, "featureId", "safe_feature", row.featureId, "supports_feature");
    connect("safe_task", row.id, "storyId", "safe_story", row.storyId, "implements_story");
  }
  for (const row of rows.sprints) {
    connect("safe_iteration", row.id, "programIncrementId", "safe_program_increment", row.programIncrementId, "contains_iteration", "incoming");
    connect("safe_iteration", row.id, "teamId", "safe_team", row.teamId, "works_in", "incoming");
  }
  for (const row of rows.projects) {
    const safeProject = byType.get("project")?.get(asText(row.id));
    if (!safeProject) continue;
    connect("project", row.id, "portfolioId", "safe_portfolio", row.portfolioId, "belongs_to_portfolio");
    connect("project", row.id, "valueStreamId", "value_stream", row.valueStreamId, "aligns_to_value_stream");
    connect("project", row.id, "artId", "safe_art", row.artId, "belongs_to_art");
    connect("project", row.id, "teamId", "safe_team", row.teamId, "assigned_to_team");
    connect("project", row.id, "epicId", "safe_portfolio_epic", row.epicId, "supports_epic");
  }

  return { groups, projections, unresolved };
}

export function buildSafeRelationalProjectionPlan(configId: string, rows: SafeRelationalSourceRows) {
  const { groups, projections, unresolved } = planProjections(configId, rows);
  const entityCounts = Object.fromEntries(
    MIGRATED_ENTITY_TYPES.map(entityType => [
      entityType,
      groups.find(group => group.entityType === entityType)?.rows.length || 0,
    ]),
  ) as Record<SafeEntityType, number>;
  return { projections, unresolvedReferences: unresolved, entityCounts };
}

async function existingGraphEntities(configId: string, projections: MondayGraphProjection[]) {
  const exists = await db.execute<{ present: boolean }>(sql`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = current_schema() AND table_name = 'vro_graph_entities'
    ) AS present
  `);
  const present = exists.rows[0]?.present;
  const graphSchemaAvailable = present === true;
  if (!graphSchemaAvailable || projections.length === 0) return { graphSchemaAvailable, existing: [] as Array<{
    entityType: string; canonicalKey: string; sourceSystem: string | null; sourceRecordKey: string | null;
  }> };

  const existing: Array<{ entityType: string; canonicalKey: string; sourceSystem: string | null; sourceRecordKey: string | null }> = [];
  for (let offset = 0; offset < projections.length; offset += 200) {
    const chunk = projections.slice(offset, offset + 200);
    const keyChecks = chunk.map(projection => and(
      eq(vroGraphEntities.entityType, projection.mappedEntityType),
      eq(vroGraphEntities.canonicalKey, `vro:${projection.mappedEntityType}:${projection.mappedEntityId}`),
    )).filter((item): item is NonNullable<typeof item> => Boolean(item));
    if (!keyChecks.length) continue;
    const found = await db.select({
      entityType: vroGraphEntities.entityType,
      canonicalKey: vroGraphEntities.canonicalKey,
      sourceSystem: vroGraphEntities.sourceSystem,
      sourceRecordKey: vroGraphEntities.sourceRecordKey,
    }).from(vroGraphEntities).where(and(
      eq(vroGraphEntities.configId, configId),
      or(...keyChecks),
    ));
    existing.push(...found);
  }
  return { graphSchemaAvailable, existing };
}

async function buildPlan(configId: string) {
  const rows = await loadSourceRows(configId);
  const { groups, projections, unresolved } = planProjections(configId, rows);
  const graph = await existingGraphEntities(configId, projections);
  const existing = new Map(graph.existing.map(entity => [`${entity.entityType}|${entity.canonicalKey}`, entity]));
  const conflicts = projections.flatMap(projection => {
    const canonicalKey = `vro:${projection.mappedEntityType}:${projection.mappedEntityId}`;
    const found = existing.get(`${projection.mappedEntityType}|${canonicalKey}`);
    if (!found) return [];
    if (found.sourceSystem === SOURCE_SYSTEM && found.sourceRecordKey === projection.sourceRecordKey) return [];
    return [{
      entityType: projection.mappedEntityType,
      canonicalKey,
      existingSourceSystem: found.sourceSystem,
      existingSourceRecordKey: found.sourceRecordKey,
    }];
  });
  const entityCounts = Object.fromEntries(
    MIGRATED_ENTITY_TYPES.map(entityType => [
      entityType,
      groups.find(group => group.entityType === entityType)?.rows.length || 0,
    ]),
  ) as Record<SafeEntityType, number>;
  const records: PlannedRecord[] = projections.map(projection => ({
    sourceTable: projection.boardId,
    sourceId: projection.itemId,
    entityType: projection.mappedEntityType as SafeEntityType,
    displayName: projection.itemName,
    facts: projection.values.map(value => ({
      sourceField: value.sourceColumnTitle || value.sourceColumnId,
      targetField: value.targetField,
      value: value.value,
    })),
    relationships: (projection.relationships || []).map(relationship => ({
      predicate: relationship.predicate,
      targetType: relationship.entityType,
      targetId: relationship.entityId,
      targetName: relationship.displayName || relationship.entityId,
    })),
  }));
  const fingerprint = hash(stableJson({
    configId,
    mappingVersion: MAPPING_VERSION,
    ontologyVersion: VRO_ONTOLOGY_VERSION,
    records,
    unresolved,
    conflicts,
  }));
  const preview: SafeRelationalProjectionPreview = {
    configId,
    mappingVersion: MAPPING_VERSION,
    ontologyVersion: VRO_ONTOLOGY_VERSION,
    fingerprint,
    entityCounts,
    totalEntities: projections.length,
    totalFacts: projections.reduce((sum, projection) => sum + projection.values.length, 0),
    totalRelationships: projections.reduce((sum, projection) => sum + (projection.relationships?.length || 0), 0),
    unresolvedReferenceCount: unresolved.length,
    unresolvedReferences: unresolved,
    conflictCount: conflicts.length,
    conflicts,
    graphSchemaAvailable: graph.graphSchemaAvailable,
    records,
    sourceValuesArePreserved: true,
    sourceRowsWillBeUpdated: false,
  };
  return { preview, projections };
}

export async function previewSafeRelationalGraphProjection(configId: string) {
  return (await buildPlan(configId)).preview;
}

export async function applySafeRelationalGraphProjection(
  configId: string,
  expectedFingerprint: string,
  appliedBy: string,
): Promise<SafeRelationalProjectionApplyResult> {
  const { preview, projections } = await buildPlan(configId);
  if (preview.fingerprint !== expectedFingerprint) {
    throw new Error("The SAFe records or graph changed after preview. Generate and review a new preview before applying.");
  }
  if (preview.conflictCount) {
    throw new Error("The preview contains graph identity conflicts. Resolve them before applying this projection.");
  }
  if (!projections.length) {
    return {
      configId,
      fingerprint: preview.fingerprint,
      appliedEntities: 0,
      facts: 0,
      relationships: 0,
      sourceRowsUpdated: 0,
    };
  }
  for (const projection of projections) {
    projection.sourceEvidence = {
      ...projection.sourceEvidence,
      projectionKind: "reviewed_saferelational_backfill",
      appliedBy,
    };
  }
  for (let offset = 0; offset < projections.length; offset += 40) {
    await appendVroSourceProjections(projections.slice(offset, offset + 40));
  }
  return {
    configId,
    fingerprint: preview.fingerprint,
    appliedEntities: projections.length,
    facts: preview.totalFacts,
    relationships: preview.totalRelationships,
    sourceRowsUpdated: 0,
  };
}

export async function repairSafeRelationalProjectionIdentityMetadata(
  configId: string,
  expectedFingerprint: string,
): Promise<{ repairedEntities: number; fingerprint: string }> {
  const { preview, projections } = await buildPlan(configId);
  if (preview.fingerprint !== expectedFingerprint) {
    throw new Error("The graph changed during provenance repair. Generate a fresh preview before continuing.");
  }
  if (!preview.graphSchemaAvailable || preview.unresolvedReferenceCount > 0) {
    throw new Error("The current graph preview is not safe for provenance repair.");
  }
  if (!preview.conflictCount) return { repairedEntities: 0, fingerprint: preview.fingerprint };

  const plannedSourceKeys = new Set(
    projections.map(projection => projection.sourceRecordKey).filter((key): key is string => Boolean(key)),
  );
  const projectionByCanonicalKey = new Map(
    projections.map(projection => [
      `vro:${projection.mappedEntityType}:${projection.mappedEntityId}`,
      projection,
    ]),
  );
  const repairs = preview.conflicts.map(conflict => {
    const target = projectionByCanonicalKey.get(conflict.canonicalKey);
    if (
      conflict.existingSourceSystem !== SOURCE_SYSTEM ||
      !conflict.existingSourceRecordKey ||
      !plannedSourceKeys.has(conflict.existingSourceRecordKey) ||
      !target?.sourceRecordKey
    ) {
      throw new Error("A graph identity conflict is not attributable to this relational projection.");
    }
    return {
      entityType: conflict.entityType,
      canonicalKey: conflict.canonicalKey,
      previousSourceRecordKey: conflict.existingSourceRecordKey,
      expectedSourceRecordKey: target.sourceRecordKey,
    };
  });

  await db.transaction(async tx => {
    for (let offset = 0; offset < repairs.length; offset += 100) {
      const chunk = repairs.slice(offset, offset + 100);
      const values = chunk.map(repair => sql`(
        ${repair.entityType}::text,
        ${repair.canonicalKey}::text,
        ${repair.previousSourceRecordKey}::text,
        ${repair.expectedSourceRecordKey}::text
      )`);
      await tx.execute(sql`
        UPDATE vro_graph_entities AS entity
        SET source_system = ${SOURCE_SYSTEM},
            source_record_key = repair.expected_source_record_key,
            updated_at = now()
        FROM (VALUES ${sql.join(values, sql`, `)}) AS repair(
          entity_type, canonical_key, previous_source_record_key, expected_source_record_key
        )
        WHERE entity.config_id = ${configId}
          AND entity.entity_type = repair.entity_type
          AND entity.canonical_key = repair.canonical_key
          AND entity.source_system = ${SOURCE_SYSTEM}
          AND entity.source_record_key = repair.previous_source_record_key
      `);
    }
  });

  const after = await previewSafeRelationalGraphProjection(configId);
  if (after.conflictCount || after.unresolvedReferenceCount) {
    throw new Error("Graph identity conflicts remain after provenance repair.");
  }
  return { repairedEntities: repairs.length, fingerprint: after.fingerprint };
}
