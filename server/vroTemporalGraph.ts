import { createHash, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { mondayVroTemporalFacts } from "@shared/schema";
import { db } from "./db";

export interface MondayGraphProjection {
  configId: string;
  boardId: string;
  itemId: string;
  itemName: string;
  mappedEntityType: string;
  mappedEntityId?: string;
  sourceSystem?: string;
  sourceRecordKey?: string;
  sourceEventId: string;
  sourceRevision: string;
  sourceUpdatedAt?: Date | null;
  validFrom?: Date | null;
  validTo?: Date | null;
  mappingVersion: string;
  ontologyVersion?: string;
  /** Source locator and reviewed import context kept beside graph assertions. */
  sourceEvidence?: Record<string, unknown>;
  relationships?: Array<{
    predicate: string;
    entityType: string;
    entityId: string;
    displayName?: string;
    validFrom?: Date | null;
    validTo?: Date | null;
  }>;
  values: Array<{
    targetField: string;
    sourceColumnId: string;
    sourceColumnTitle?: string;
    value: unknown;
    unit?: string | null;
    currency?: string | null;
    periodLabel?: string | null;
    validFrom?: Date | null;
    validTo?: Date | null;
  }>;
}

export interface VroGraphReadOptions {
  entityId?: string;
  /** Maximum relationship hops from entityId; bounded to five for predictable reads. */
  maxHops?: number;
  /** Transaction-time cutoff: only evidence recorded at or before this instant is visible. */
  recordedAsOf?: Date;
  /** Valid/effective-time instant at which facts and relationships must apply. Defaults to now. */
  effectiveAsOf?: Date;
  limit?: number;
}

let schemaReady: Promise<void> | null = null;

export function ensureVroTemporalGraphSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = createVroTemporalGraphSchema().catch(error => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

async function createVroTemporalGraphSchema() {
  await db.execute(sql`CREATE TABLE IF NOT EXISTS vro_graph_entities (
    id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
    config_id text NOT NULL,
    entity_type text NOT NULL,
    canonical_key text NOT NULL,
    display_name text NOT NULL,
    source_system text,
    source_record_key text,
    source_identity jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamp NOT NULL DEFAULT now(),
    updated_at timestamp NOT NULL DEFAULT now()
  )`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS vro_graph_entities_identity_uidx
    ON vro_graph_entities(config_id, entity_type, canonical_key)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS vro_graph_entities_tenant_type_idx
    ON vro_graph_entities(config_id, entity_type)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS vro_graph_entities_source_idx
    ON vro_graph_entities(config_id, source_system, source_record_key)`);
  await db.execute(sql`CREATE TABLE IF NOT EXISTS vro_graph_entity_versions (
    id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
    config_id text NOT NULL,
    entity_id varchar NOT NULL REFERENCES vro_graph_entities(id) ON DELETE CASCADE,
    logical_key text NOT NULL,
    idempotency_key text NOT NULL,
    source_system text NOT NULL,
    source_record_key text NOT NULL,
    source_revision text NOT NULL,
    display_name text NOT NULL,
    source_identity jsonb NOT NULL DEFAULT '{}'::jsonb,
    valid_from timestamp,
    valid_to timestamp,
    recorded_at timestamp NOT NULL DEFAULT now(),
    source_updated_at timestamp,
    mapping_version text NOT NULL,
    ontology_version text NOT NULL DEFAULT '1.0.0',
    evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
    supersedes_entity_version_id varchar
  )`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS vro_graph_entity_versions_idempotency_uidx
    ON vro_graph_entity_versions(config_id, idempotency_key)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS vro_graph_entity_versions_history_idx
    ON vro_graph_entity_versions(config_id, entity_id, recorded_at)`);

  await db.execute(sql`CREATE TABLE IF NOT EXISTS vro_graph_facts (
    id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
    config_id text NOT NULL,
    entity_id varchar NOT NULL REFERENCES vro_graph_entities(id) ON DELETE RESTRICT,
    logical_key text NOT NULL,
    idempotency_key text NOT NULL,
    source_system text NOT NULL,
    source_record_key text NOT NULL,
    source_revision text NOT NULL,
    fact_type text NOT NULL,
    property_key text NOT NULL,
    value jsonb NOT NULL,
    unit text,
    currency varchar(3),
    period_start text,
    period_end text,
    valid_from timestamp,
    valid_to timestamp,
    recorded_at timestamp NOT NULL DEFAULT now(),
    source_updated_at timestamp,
    mapping_version text NOT NULL,
    ontology_version text NOT NULL DEFAULT '1.0.0',
    evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
    supersedes_fact_id varchar
  )`);
  await db.execute(sql`ALTER TABLE vro_graph_facts
    ADD COLUMN IF NOT EXISTS ontology_version text NOT NULL DEFAULT '1.0.0'`);
  await db.execute(sql`ALTER TABLE vro_graph_facts
    ADD COLUMN IF NOT EXISTS period_label text`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS vro_graph_facts_idempotency_uidx
    ON vro_graph_facts(config_id, idempotency_key)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS vro_graph_facts_logical_history_idx
    ON vro_graph_facts(config_id, logical_key, recorded_at)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS vro_graph_facts_entity_history_idx
    ON vro_graph_facts(config_id, entity_id, recorded_at)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS vro_graph_facts_source_history_idx
    ON vro_graph_facts(config_id, source_system, source_record_key, recorded_at)`);

  await db.execute(sql`CREATE TABLE IF NOT EXISTS vro_graph_relationships (
    id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
    config_id text NOT NULL,
    subject_entity_id varchar NOT NULL REFERENCES vro_graph_entities(id) ON DELETE RESTRICT,
    predicate text NOT NULL,
    object_entity_id varchar NOT NULL REFERENCES vro_graph_entities(id) ON DELETE RESTRICT,
    logical_key text NOT NULL,
    idempotency_key text NOT NULL,
    source_system text NOT NULL,
    source_record_key text NOT NULL,
    source_revision text NOT NULL,
    source_updated_at timestamp,
    valid_from timestamp,
    valid_to timestamp,
    recorded_at timestamp NOT NULL DEFAULT now(),
    mapping_version text NOT NULL,
    ontology_version text NOT NULL DEFAULT '1.0.0',
    evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
    supersedes_relationship_id varchar
  )`);
  await db.execute(sql`ALTER TABLE vro_graph_relationships
    ADD COLUMN IF NOT EXISTS ontology_version text NOT NULL DEFAULT '1.0.0'`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS vro_graph_relationships_idempotency_uidx
    ON vro_graph_relationships(config_id, idempotency_key)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS vro_graph_relationships_logical_history_idx
    ON vro_graph_relationships(config_id, logical_key, recorded_at)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS vro_graph_relationships_subject_idx
    ON vro_graph_relationships(config_id, subject_entity_id, predicate, recorded_at)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS vro_graph_relationships_object_idx
    ON vro_graph_relationships(config_id, object_entity_id, predicate, recorded_at)`);
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

async function upsertEntity(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  input: {
    configId: string;
    entityType: string;
    canonicalKey: string;
    displayName: string;
    sourceSystem: string;
    sourceRecordKey: string;
    sourceIdentity: Record<string, unknown>;
  },
): Promise<string> {
  const result = await tx.execute(sql`
    INSERT INTO vro_graph_entities
      (config_id, entity_type, canonical_key, display_name, source_system, source_record_key, source_identity)
    VALUES
      (${input.configId}, ${input.entityType}, ${input.canonicalKey}, ${input.displayName},
       ${input.sourceSystem}, ${input.sourceRecordKey}, ${JSON.stringify(input.sourceIdentity)}::jsonb)
    ON CONFLICT (config_id, entity_type, canonical_key)
    DO UPDATE SET
      display_name = EXCLUDED.display_name,
      source_identity = vro_graph_entities.source_identity || EXCLUDED.source_identity,
      updated_at = now()
    RETURNING id
  `);
  const id = result.rows[0]?.id;
  if (typeof id !== "string") throw new Error("The temporal graph could not persist an entity.");
  return id;
}

async function recordEntityVersion(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  input: { entityId: string; displayName: string; sourceIdentity: Record<string, unknown> },
  projection: MondayGraphProjection,
) {
  const sourceSystem = projection.sourceSystem || "monday";
  const sourceRecordKey = projection.sourceRecordKey || `${sourceSystem}:${projection.boardId}:${projection.itemId}`;
  const logicalKey = `${input.entityId}:metadata`;
  const ontologyVersion = projection.ontologyVersion || "1.0.0";
  const idempotencyKey = hash(JSON.stringify({
    configId: projection.configId,
    entityId: input.entityId,
    sourceRecordKey,
    sourceRevision: projection.sourceRevision,
    mappingVersion: projection.mappingVersion,
    ontologyVersion,
    displayName: input.displayName,
    sourceIdentity: input.sourceIdentity,
  }));
  const previous = await tx.execute(sql`
    SELECT id FROM vro_graph_entity_versions
    WHERE config_id=${projection.configId} AND logical_key=${logicalKey}
    ORDER BY recorded_at DESC, id DESC LIMIT 1
  `);
  await tx.execute(sql`
    INSERT INTO vro_graph_entity_versions
      (config_id, entity_id, logical_key, idempotency_key, source_system, source_record_key,
       source_revision, display_name, source_identity, valid_from, valid_to, source_updated_at,
       mapping_version, ontology_version, evidence, supersedes_entity_version_id)
    VALUES
      (${projection.configId}, ${input.entityId}, ${logicalKey}, ${idempotencyKey}, ${sourceSystem},
       ${sourceRecordKey}, ${projection.sourceRevision}, ${input.displayName},
       ${JSON.stringify(input.sourceIdentity)}::jsonb, ${projection.validFrom || null}, ${projection.validTo || null},
       ${projection.sourceUpdatedAt || null}, ${projection.mappingVersion}, ${ontologyVersion},
        ${JSON.stringify({
         boardId: projection.boardId,
         itemId: projection.itemId,
         sourceEventId: projection.sourceEventId,
          ...(projection.sourceEvidence ? { source: projection.sourceEvidence } : {}),
       })}::jsonb, ${previous.rows[0]?.id || null})
    ON CONFLICT (config_id, idempotency_key) DO NOTHING
  `);
}

async function persistProjection(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  projection: MondayGraphProjection,
) {
  const sourceSystem = projection.sourceSystem || "monday";
  const sourceRecordKey = projection.sourceRecordKey || `${sourceSystem}:${projection.boardId}:${projection.itemId}`;
  const sourceIdentity = { boardId: projection.boardId, itemId: projection.itemId, mappedEntityType: projection.mappedEntityType };
  const sourceEntityId = await upsertEntity(tx, {
    configId: projection.configId,
    entityType: "source_record",
    canonicalKey: sourceRecordKey,
    displayName: projection.itemName,
    sourceSystem,
    sourceRecordKey,
    sourceIdentity,
  });
  await recordEntityVersion(tx, { entityId: sourceEntityId, displayName: projection.itemName, sourceIdentity }, projection);

  // The source locator is provenance, not the canonical identity of the
  // ontology entity. Reuse a previously generated VRO identity for this source
  // record when it is still unlinked; otherwise allocate an internal identity.
  const previousUnlinkedTarget = projection.mappedEntityId
    ? null
    : await tx.execute(sql`
        SELECT target.canonical_key
        FROM vro_graph_relationships mapping
        JOIN vro_graph_entities target
          ON target.id=mapping.object_entity_id AND target.config_id=mapping.config_id
        WHERE mapping.config_id=${projection.configId}
          AND mapping.subject_entity_id=${sourceEntityId}
          AND mapping.predicate='maps_to'
          AND target.entity_type=${projection.mappedEntityType}
          AND target.source_identity->>'canonicalId' IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM vro_graph_relationships successor
            WHERE successor.config_id=mapping.config_id
              AND successor.supersedes_relationship_id=mapping.id
          )
        ORDER BY mapping.recorded_at DESC, mapping.id DESC
        LIMIT 1
      `);
  const canonicalEntityKey = projection.mappedEntityId
    ? `vro:${projection.mappedEntityType}:${projection.mappedEntityId}`
    : String(previousUnlinkedTarget?.rows[0]?.canonical_key || `vro:${projection.mappedEntityType}:${randomUUID()}`);
  const targetIdentity = {
    canonicalId: projection.mappedEntityId || null,
    boardId: projection.boardId,
    itemId: projection.itemId,
    sourceSystem,
  };
  const targetEntityId = await upsertEntity(tx, {
    configId: projection.configId,
    entityType: projection.mappedEntityType,
    canonicalKey: canonicalEntityKey,
    displayName: projection.itemName,
    sourceSystem,
    sourceRecordKey,
    sourceIdentity: targetIdentity,
  });
  await recordEntityVersion(tx, { entityId: targetEntityId, displayName: projection.itemName, sourceIdentity: targetIdentity }, projection);

  const writeRelationship = async (
    subjectEntityId: string,
    predicate: string,
    objectEntityId: string,
    logicalKey: string,
    evidence: Record<string, unknown>,
    validFrom?: Date | null,
    validTo?: Date | null,
  ) => {
    const idempotencyKey = hash(`${logicalKey}:${objectEntityId}:${projection.mappingVersion}:${projection.sourceRevision}`);
    const previous = await tx.execute(sql`
      SELECT id FROM vro_graph_relationships
      WHERE config_id=${projection.configId} AND logical_key=${logicalKey}
      ORDER BY recorded_at DESC, id DESC LIMIT 1
    `);
    const supersedesId = previous.rows[0]?.id || null;
    await tx.execute(sql`
      INSERT INTO vro_graph_relationships
        (config_id, subject_entity_id, predicate, object_entity_id, logical_key, idempotency_key,
         source_system, source_record_key, source_revision, source_updated_at, valid_from, valid_to,
         mapping_version, ontology_version, evidence, supersedes_relationship_id)
      VALUES
        (${projection.configId}, ${subjectEntityId}, ${predicate}, ${objectEntityId}, ${logicalKey}, ${idempotencyKey},
         ${sourceSystem}, ${sourceRecordKey}, ${projection.sourceRevision}, ${projection.sourceUpdatedAt || null},
         ${validFrom ?? projection.validFrom ?? null}, ${validTo ?? projection.validTo ?? null},
         ${projection.mappingVersion}, ${projection.ontologyVersion || "1.0.0"}, ${JSON.stringify(evidence)}::jsonb, ${supersedesId})
      ON CONFLICT (config_id, idempotency_key) DO NOTHING
    `);
  };

  await writeRelationship(
    sourceEntityId,
    "maps_to",
    targetEntityId,
    `${sourceRecordKey}:maps_to:${projection.mappedEntityType}`,
    {
      boardId: projection.boardId,
      itemId: projection.itemId,
      sourceEventId: projection.sourceEventId,
      ...(projection.sourceEvidence ? { source: projection.sourceEvidence } : {}),
    },
  );

  for (const relationship of projection.relationships || []) {
    const targetIdentity = { canonicalId: relationship.entityId };
    const targetName = relationship.displayName || relationship.entityId;
    const targetId = await upsertEntity(tx, {
      configId: projection.configId,
      entityType: relationship.entityType,
      canonicalKey: `vro:${relationship.entityType}:${relationship.entityId}`,
      displayName: targetName,
      sourceSystem,
      sourceRecordKey,
      sourceIdentity: targetIdentity,
    });
    await recordEntityVersion(tx, { entityId: targetId, displayName: targetName, sourceIdentity: targetIdentity }, projection);
    await writeRelationship(
      targetEntityId,
      relationship.predicate,
      targetId,
      `${sourceRecordKey}:${relationship.predicate}:${relationship.entityType}`,
      {
        boardId: projection.boardId,
        itemId: projection.itemId,
        sourceEventId: projection.sourceEventId,
        ...(projection.sourceEvidence ? { source: projection.sourceEvidence } : {}),
      },
      relationship.validFrom,
      relationship.validTo,
    );
  }

  for (const fact of projection.values) {
    const factType = fact.targetField === "modeledValue" ? "modeled_forecast" : "source_annotation";
    const logicalKey = `${sourceRecordKey}:${fact.targetField}`;
    const valueHash = hash(JSON.stringify(fact.value));
    const idempotencyKey = hash(`${projection.configId}:${logicalKey}:${projection.sourceRevision}:${fact.sourceColumnId}:${projection.mappingVersion}:${targetEntityId}:${valueHash}`);
    const previous = await tx.execute(sql`
      SELECT id FROM vro_graph_facts
      WHERE config_id=${projection.configId} AND logical_key=${logicalKey}
      ORDER BY recorded_at DESC, id DESC LIMIT 1
    `);
    const supersedesFactId = previous.rows[0]?.id || null;
    await tx.execute(sql`
      INSERT INTO vro_graph_facts
        (config_id, entity_id, logical_key, idempotency_key, source_system, source_record_key,
         source_revision, fact_type, property_key, value, unit, currency, period_label, recorded_at, source_updated_at,
         valid_from, valid_to, mapping_version, ontology_version, evidence, supersedes_fact_id)
      VALUES
        (${projection.configId}, ${targetEntityId}, ${logicalKey}, ${idempotencyKey}, ${sourceSystem}, ${sourceRecordKey},
          ${projection.sourceRevision}, ${factType}, ${fact.targetField}, ${JSON.stringify(fact.value)}::jsonb,
          ${fact.unit || null}, ${fact.currency || null}, ${fact.periodLabel || null},
          now(), ${projection.sourceUpdatedAt || null},
          ${fact.validFrom ?? projection.validFrom ?? null}, ${fact.validTo ?? projection.validTo ?? null},
         ${projection.mappingVersion}, ${projection.ontologyVersion || "1.0.0"},
         ${JSON.stringify({
           boardId: projection.boardId,
           itemId: projection.itemId,
           itemName: projection.itemName,
           sourceEventId: projection.sourceEventId,
           sourceColumnId: fact.sourceColumnId,
           sourceColumnTitle: fact.sourceColumnTitle || null,
            ...(projection.sourceEvidence ? { source: projection.sourceEvidence } : {}),
         })}::jsonb,
         ${supersedesFactId})
      ON CONFLICT (config_id, idempotency_key) DO NOTHING
    `);
  }
}

export async function persistMondayWebhookProjection(
  facts: Array<typeof mondayVroTemporalFacts.$inferInsert>,
  projection: MondayGraphProjection,
) {
  await ensureVroTemporalGraphSchema();
  await db.transaction(async tx => {
    if (facts.length) await tx.insert(mondayVroTemporalFacts).values(facts).onConflictDoNothing();
    await persistProjection(tx, projection);
  });
}

export async function appendMondayGraphProjection(projection: MondayGraphProjection) {
  await ensureVroTemporalGraphSchema();
  await db.transaction(tx => persistProjection(tx, projection));
}

export async function appendVroSourceProjection(projection: MondayGraphProjection) {
  await ensureVroTemporalGraphSchema();
  await db.transaction(tx => persistProjection(tx, projection));
}

export async function readVroTemporalGraph(configId: string, options: VroGraphReadOptions = {}) {
  await ensureVroTemporalGraphSchema();
  const limit = Math.min(Math.max(Math.trunc(options.limit || 100), 1), 500);
  const effectiveAsOf = options.effectiveAsOf || new Date();
  const maxHops = options.entityId ? Math.min(Math.max(Math.trunc(options.maxHops || 1), 1), 5) : 0;
  const entityRecordedFilter = options.recordedAsOf
    ? sql`AND e.created_at <= ${options.recordedAsOf}`
    : sql``;
  const entityVersionRecordedFilter = options.recordedAsOf
    ? sql`AND ev.recorded_at <= ${options.recordedAsOf}`
    : sql``;
  const entityVersionEffectiveFilter = sql`AND (ev.valid_from IS NULL OR ev.valid_from <= ${effectiveAsOf})
    AND (ev.valid_to IS NULL OR ev.valid_to > ${effectiveAsOf})`;
  const entityVersionSupersededFilter = options.recordedAsOf
    ? sql`AND NOT EXISTS (
        SELECT 1 FROM vro_graph_entity_versions successor
        WHERE successor.config_id=ev.config_id AND successor.supersedes_entity_version_id=ev.id
          AND successor.recorded_at <= ${options.recordedAsOf}
      )`
    : sql`AND NOT EXISTS (
        SELECT 1 FROM vro_graph_entity_versions successor
        WHERE successor.config_id=ev.config_id AND successor.supersedes_entity_version_id=ev.id
      )`;
  const factRecordedFilter = options.recordedAsOf ? sql`AND f.recorded_at <= ${options.recordedAsOf}` : sql``;
  const relationshipRecordedFilter = options.recordedAsOf ? sql`AND r.recorded_at <= ${options.recordedAsOf}` : sql``;
  const factSupersededFilter = options.recordedAsOf
    ? sql`AND NOT EXISTS (
        SELECT 1 FROM vro_graph_facts successor
        WHERE successor.config_id=f.config_id AND successor.supersedes_fact_id=f.id
          AND successor.recorded_at <= ${options.recordedAsOf}
      )`
    : sql`AND NOT EXISTS (
        SELECT 1 FROM vro_graph_facts successor
        WHERE successor.config_id=f.config_id AND successor.supersedes_fact_id=f.id
      )`;
  const relationshipSupersededFilter = options.recordedAsOf
    ? sql`AND NOT EXISTS (
        SELECT 1 FROM vro_graph_relationships successor
        WHERE successor.config_id=r.config_id AND successor.supersedes_relationship_id=r.id
          AND successor.recorded_at <= ${options.recordedAsOf}
      )`
    : sql`AND NOT EXISTS (
        SELECT 1 FROM vro_graph_relationships successor
        WHERE successor.config_id=r.config_id AND successor.supersedes_relationship_id=r.id
      )`;
  let reachableIds: string[] | null = null;
  if (options.entityId) {
    const reachable = await db.execute(sql`
      WITH RECURSIVE visible_relationships AS (
        SELECT r.subject_entity_id, r.object_entity_id
        FROM vro_graph_relationships r
        WHERE r.config_id=${configId} ${relationshipRecordedFilter} ${relationshipSupersededFilter}
          AND (r.valid_from IS NULL OR r.valid_from <= ${effectiveAsOf})
          AND (r.valid_to IS NULL OR r.valid_to > ${effectiveAsOf})
          AND EXISTS (
            SELECT 1 FROM vro_graph_entities subject_entity
            WHERE subject_entity.id=r.subject_entity_id AND subject_entity.config_id=r.config_id
          )
          AND EXISTS (
            SELECT 1 FROM vro_graph_entities object_entity
            WHERE object_entity.id=r.object_entity_id AND object_entity.config_id=r.config_id
          )
      ),
      walk(entity_id, depth, path) AS (
        SELECT e.id, 0, ARRAY[e.id]::varchar[]
        FROM vro_graph_entities e
        WHERE e.config_id=${configId} AND e.id=${options.entityId}
          ${entityRecordedFilter}
        UNION ALL
        SELECT next_entity.id, walk.depth + 1, walk.path || next_entity.id
        FROM walk
        JOIN visible_relationships r
          ON r.subject_entity_id=walk.entity_id OR r.object_entity_id=walk.entity_id
        CROSS JOIN LATERAL (
          SELECT CASE WHEN r.subject_entity_id=walk.entity_id THEN r.object_entity_id ELSE r.subject_entity_id END AS id
        ) next_entity
        WHERE walk.depth < ${maxHops} AND NOT next_entity.id=ANY(walk.path)
      )
      SELECT DISTINCT entity_id FROM walk
    `);
    reachableIds = reachable.rows.map(row => String(row.entity_id));
  }
  const reachableFilter = reachableIds?.length
    ? sql.join(reachableIds.map(id => sql`${id}`), sql`, `)
    : null;
  const entityFilter = reachableIds
    ? reachableFilter
      ? sql`AND e.id IN (${reachableFilter})`
      : sql`AND e.id=${options.entityId}`
    : sql``;
  const factEntityFilter = reachableIds
    ? reachableFilter
      ? sql`AND f.entity_id IN (${reachableFilter})`
      : sql`AND f.entity_id=${options.entityId}`
    : sql``;
  const relationshipFilter = reachableIds
    ? reachableFilter
      ? sql`AND r.subject_entity_id IN (${reachableFilter}) AND r.object_entity_id IN (${reachableFilter})`
      : sql`AND (r.subject_entity_id=${options.entityId} OR r.object_entity_id=${options.entityId})`
    : sql``;
  const entities = await db.execute(sql`
    SELECT e.id, e.config_id, e.entity_type, e.canonical_key,
      CASE WHEN ${Boolean(options.recordedAsOf)} THEN ev.display_name ELSE COALESCE(ev.display_name, e.display_name) END AS display_name,
      e.source_system, e.source_record_key,
      CASE WHEN ${Boolean(options.recordedAsOf)} THEN ev.source_identity ELSE COALESCE(ev.source_identity, e.source_identity) END AS source_identity,
      e.created_at, e.updated_at,
      ev.id AS metadata_version_id, ev.recorded_at AS metadata_recorded_at,
      ev.mapping_version AS metadata_mapping_version, ev.ontology_version AS metadata_ontology_version,
      (ev.id IS NOT NULL) AS metadata_version_available
    FROM vro_graph_entities e
    LEFT JOIN LATERAL (
      SELECT ev.* FROM vro_graph_entity_versions ev
      WHERE ev.config_id=e.config_id AND ev.entity_id=e.id
        ${entityVersionRecordedFilter} ${entityVersionEffectiveFilter} ${entityVersionSupersededFilter}
      ORDER BY ev.recorded_at DESC, ev.id DESC LIMIT 1
    ) ev ON TRUE
    WHERE e.config_id=${configId} ${entityFilter} ${entityRecordedFilter}
    ORDER BY e.updated_at DESC, e.id
    LIMIT ${limit}
  `);
  const facts = await db.execute(sql`
    SELECT f.* FROM vro_graph_facts f
    WHERE f.config_id=${configId} ${factEntityFilter} ${factRecordedFilter}
      ${factSupersededFilter}
      AND (f.valid_from IS NULL OR f.valid_from <= ${effectiveAsOf})
      AND (f.valid_to IS NULL OR f.valid_to > ${effectiveAsOf})
      AND EXISTS (
        SELECT 1 FROM vro_graph_entities fact_entity
        WHERE fact_entity.id=f.entity_id AND fact_entity.config_id=f.config_id
      )
    ORDER BY f.recorded_at DESC, f.id
    LIMIT ${limit}
  `);
  const relationships = await db.execute(sql`
    SELECT r.* FROM vro_graph_relationships r
    WHERE r.config_id=${configId} ${relationshipFilter} ${relationshipRecordedFilter}
      ${relationshipSupersededFilter}
      AND (r.valid_from IS NULL OR r.valid_from <= ${effectiveAsOf})
      AND (r.valid_to IS NULL OR r.valid_to > ${effectiveAsOf})
      AND EXISTS (
        SELECT 1 FROM vro_graph_entities subject_entity
        WHERE subject_entity.id=r.subject_entity_id AND subject_entity.config_id=r.config_id
      )
      AND EXISTS (
        SELECT 1 FROM vro_graph_entities object_entity
        WHERE object_entity.id=r.object_entity_id AND object_entity.config_id=r.config_id
      )
    ORDER BY r.recorded_at DESC, r.id
    LIMIT ${limit}
  `);
  return {
    entities: entities.rows,
    facts: facts.rows,
    relationships: relationships.rows,
    traversal: { startEntityId: options.entityId || null, maxHops },
  };
}
