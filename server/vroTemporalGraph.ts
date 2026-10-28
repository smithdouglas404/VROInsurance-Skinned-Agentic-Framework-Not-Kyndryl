import { createHash, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { mondayVroTemporalFacts } from "@shared/schema";
import { VRO_ONTOLOGY_VERSION } from "@shared/vroOntology";
import type { VroSkillRun } from "@shared/vroPortfolio";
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
  /** Source row is authoritative for canonical-node provenance after conflict checks. */
  promoteSourceIdentity?: boolean;
  sourceEventId: string;
  sourceRevision: string;
  sourceUpdatedAt?: Date | null;
  validFrom?: Date | null;
  validTo?: Date | null;
  mappingVersion: string;
  ontologyVersion?: string;
  /** Source locator and reviewed import context kept beside graph assertions. */
  sourceEvidence?: Record<string, unknown>;
  factType?: "source_annotation" | "modeled_forecast" | "agent_output";
  relationships?: Array<{
    predicate: string;
    entityType: string;
    entityId: string;
    displayName?: string;
    direction?: "outgoing" | "incoming";
    validFrom?: Date | null;
    validTo?: Date | null;
    /** This edge only references the target; it does not assert target metadata. */
    referenceOnly?: boolean;
  }>;
  values: Array<{
    targetField: string;
    sourceColumnId: string;
    sourceColumnTitle?: string;
    value: unknown;
    factType?: "source_annotation" | "modeled_forecast" | "agent_output";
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
  await db.execute(sql`CREATE INDEX IF NOT EXISTS vro_graph_entity_versions_supersedes_idx
    ON vro_graph_entity_versions(config_id, supersedes_entity_version_id, recorded_at)`);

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
  await db.execute(sql`CREATE INDEX IF NOT EXISTS vro_graph_facts_supersedes_idx
    ON vro_graph_facts(config_id, supersedes_fact_id, recorded_at)`);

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
  await db.execute(sql`CREATE INDEX IF NOT EXISTS vro_graph_relationships_supersedes_idx
    ON vro_graph_relationships(config_id, supersedes_relationship_id, recorded_at)`);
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
    sourceSystem: string | null;
    sourceRecordKey: string | null;
    sourceIdentity: Record<string, unknown>;
    promoteSourceIdentity?: boolean;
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
      source_system = CASE WHEN ${input.promoteSourceIdentity === true}
        THEN EXCLUDED.source_system
        ELSE COALESCE(vro_graph_entities.source_system, EXCLUDED.source_system)
      END,
      source_record_key = CASE WHEN ${input.promoteSourceIdentity === true}
        THEN EXCLUDED.source_record_key
        ELSE COALESCE(vro_graph_entities.source_record_key, EXCLUDED.source_record_key)
      END,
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
    promoteSourceIdentity: true,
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
    promoteSourceIdentity: projection.promoteSourceIdentity === true,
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
      sourceSystem: relationship.referenceOnly ? null : sourceSystem,
      sourceRecordKey: relationship.referenceOnly ? null : sourceRecordKey,
      sourceIdentity: targetIdentity,
    });
    if (!relationship.referenceOnly) {
      await recordEntityVersion(tx, { entityId: targetId, displayName: targetName, sourceIdentity: targetIdentity }, projection);
    }
    const incoming = relationship.direction === "incoming";
    await writeRelationship(
      incoming ? targetId : targetEntityId,
      relationship.predicate,
      incoming ? targetEntityId : targetId,
      `${sourceRecordKey}:${relationship.predicate}:${relationship.entityType}:${relationship.entityId}:${relationship.direction || "outgoing"}`,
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
    const factType = fact.factType || projection.factType ||
      (fact.targetField === "modeledValue" ? "modeled_forecast" : "source_annotation");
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
  return appendVroSourceProjections([projection]);
}

export async function appendVroSourceProjections(projections: MondayGraphProjection[]) {
  await ensureVroTemporalGraphSchema();
  await db.transaction(async tx => {
    for (const projection of projections) await persistProjection(tx, projection);
  });
}

function projectionValue(targetField: string, value: unknown): MondayGraphProjection["values"][number] {
  return {
    targetField,
    sourceColumnId: `vro-skill-run:${targetField}`,
    sourceColumnTitle: targetField,
    value,
  };
}

export function buildVroSkillRunGraphProjections(configId: string, run: VroSkillRun): MondayGraphProjection[] {
  const snapshot = run.snapshot;
  const inputFingerprint = snapshot?.inputFingerprint || hash(JSON.stringify(run.input));
  const sourceRevision = snapshot?.dependenciesFingerprint || inputFingerprint;
  const mappingVersion = snapshot?.mappingVersion || snapshot?.skillVersionId || run.skillVersionId;
  const ontologyVersion = snapshot?.ontologyVersion || VRO_ONTOLOGY_VERSION;
  const recordedAt = snapshot?.recordedAt || run.at;
  const sourceUpdatedAt = recordedAt ? new Date(recordedAt) : null;
  const validFrom = snapshot?.effectiveAsOf ? new Date(snapshot.effectiveAsOf) : null;
  const base = {
    configId,
    boardId: "vro-portfolio-agent",
    sourceSystem: "vro-portfolio-agent",
    sourceEventId: run.id,
    sourceRevision,
    sourceUpdatedAt,
    validFrom,
    mappingVersion,
    ontologyVersion,
    factType: "agent_output" as const,
    sourceEvidence: {
      agentId: snapshot?.agentId || "allianz-vro-agent",
      actorId: snapshot?.actorId || null,
      skillVersionId: run.skillVersionId,
      skillFingerprint: snapshot?.skillFingerprint || null,
      inputFingerprint,
      dependenciesFingerprint: snapshot?.dependenciesFingerprint || inputFingerprint,
      effectiveAsOf: snapshot?.effectiveAsOf || null,
      recordedAsOf: snapshot?.recordedAsOf || null,
      recordedAt,
      runtime: run.runtime,
      authority: snapshot?.result.authority || "advisory-only",
    },
  };
  const runProjection: MondayGraphProjection = {
    ...base,
    itemId: run.id,
    itemName: `VRO skill run ${run.skillVersionId}`,
    sourceRecordKey: `vro-skill-run:${run.id}`,
    mappedEntityType: "agent_run",
    mappedEntityId: run.id,
    values: [
      projectionValue("status", run.status),
      projectionValue("startedAt", recordedAt),
      projectionValue("completedAt", recordedAt),
      projectionValue("agent", snapshot?.agentId || "allianz-vro-agent"),
      projectionValue("inputReference", inputFingerprint),
      projectionValue("runtime", run.runtime),
      projectionValue("skillVersionId", run.skillVersionId),
    ],
  };
  const findingProjections = run.findings.map(finding => {
    const findingKey = hash(finding.controlId);
    const findingId = `${run.id}:${findingKey}`;
    return {
      ...base,
      itemId: findingId,
      itemName: finding.controlId,
      sourceRecordKey: `vro-skill-finding:${run.id}:${findingKey}`,
      mappedEntityType: "insight",
      mappedEntityId: findingId,
      relationships: [{
        predicate: "generated_insight",
        entityType: "agent_run",
        entityId: run.id,
        displayName: `VRO skill run ${run.skillVersionId}`,
        direction: "incoming" as const,
      }],
      values: [
        projectionValue("title", finding.controlId),
        projectionValue("description", `${finding.requirement}\n${finding.message}`),
        projectionValue("status", finding.passed ? "passed" : "failed"),
        projectionValue("generatedAt", recordedAt),
      ],
    };
  });
  const recommendationProjections = (snapshot?.result.recommendations || []).map(recommendation => {
    const recommendationKey = hash(recommendation.id);
    const recommendationId = `${run.id}:${recommendationKey}`;
    return {
      ...base,
      itemId: recommendationId,
      itemName: recommendation.title,
      sourceRecordKey: `vro-skill-recommendation:${run.id}:${recommendationKey}`,
      mappedEntityType: "recommendation",
      mappedEntityId: recommendationId,
      relationships: [{
        predicate: "generated_recommendation",
        entityType: "agent_run",
        entityId: run.id,
        displayName: `VRO skill run ${run.skillVersionId}`,
        direction: "incoming" as const,
      }],
      values: [
        projectionValue("title", recommendation.title),
        projectionValue("description", recommendation.reason),
        projectionValue("rationale", recommendation.reason),
        projectionValue("action", recommendation.action),
        projectionValue("priority", recommendation.priority),
        projectionValue("status", recommendation.stale ? "stale" : "proposed"),
      ],
    };
  });
  return [runProjection, ...findingProjections, ...recommendationProjections];
}

export interface VroBusinessCaseDiscoveryProjectionInput {
  configId: string;
  caseId: string;
  caseEntityType: "opportunity" | "business_case";
  runId: string;
  actorId: string;
  at: string;
  revision: number;
  inputSnapshot: Record<string, unknown>;
  skillVersionIds: string[];
  summary: string;
  findings: string[];
  recommendations: string[];
  proposedChanges: Array<{ field: string; value: string; rationale: string; sourceReferences: string[] }>;
  questions: Array<{ id: string; question: string; required: boolean; answered?: string; answeredAt?: string }>;
}

export function buildVroBusinessCaseDiscoveryGraphProjections(
  input: VroBusinessCaseDiscoveryProjectionInput,
): MondayGraphProjection[] {
  const inputFingerprint = hash(JSON.stringify(input.inputSnapshot));
  const sourceRevision = hash(`${input.revision}:${inputFingerprint}`);
  const mappingVersion = `skill-bundle:${hash(input.skillVersionIds.slice().sort().join("|"))}`;
  const base = {
    configId: input.configId,
    boardId: "business-case-lifecycle",
    sourceSystem: "business-case-discovery",
    sourceEventId: input.runId,
    sourceRevision,
    sourceUpdatedAt: new Date(input.at),
    mappingVersion,
    ontologyVersion: VRO_ONTOLOGY_VERSION,
    factType: "agent_output" as const,
    sourceEvidence: {
      actorId: input.actorId,
      caseId: input.caseId,
      caseEntityType: input.caseEntityType,
      revision: input.revision,
      inputFingerprint,
      skillVersionIds: input.skillVersionIds,
      modelRoute: input.inputSnapshot.modelRoute || null,
    },
  };
  const runProjection: MondayGraphProjection = {
    ...base,
    itemId: input.runId,
    itemName: `Discovery run for ${input.caseEntityType}`,
    sourceRecordKey: `business-case-discovery:${input.caseId}:${input.runId}`,
    mappedEntityType: "agent_run",
    mappedEntityId: input.runId,
    relationships: [{
      predicate: "has_agent_run",
      entityType: input.caseEntityType,
      entityId: input.caseId,
      direction: "incoming",
    }],
    values: [
      projectionValue("status", "completed"),
      projectionValue("startedAt", input.at),
      projectionValue("completedAt", input.at),
      projectionValue("agent", "opportunity-discovery"),
      projectionValue("inputReference", inputFingerprint),
      projectionValue("summary", input.summary),
    ],
  };
  const insightProjections = input.findings.map((finding, index) => {
    const findingId = `${input.runId}:finding:${index + 1}`;
    return {
      ...base,
      itemId: findingId,
      itemName: `Discovery finding ${index + 1}`,
      sourceRecordKey: `business-case-discovery-finding:${input.runId}:${index + 1}`,
      mappedEntityType: "insight",
      mappedEntityId: findingId,
      relationships: [{
        predicate: "generated_insight",
        entityType: "agent_run",
        entityId: input.runId,
        direction: "incoming" as const,
      }],
      values: [
        projectionValue("title", `Discovery finding ${index + 1}`),
        projectionValue("description", finding),
        projectionValue("status", "identified"),
        projectionValue("generatedAt", input.at),
      ],
    };
  });
  const recommendationProjections = input.recommendations.map((recommendation, index) => {
    const recommendationId = `${input.runId}:recommendation:${index + 1}`;
    return {
      ...base,
      itemId: recommendationId,
      itemName: `Discovery recommendation ${index + 1}`,
      sourceRecordKey: `business-case-discovery-recommendation:${input.runId}:${index + 1}`,
      mappedEntityType: "recommendation",
      mappedEntityId: recommendationId,
      relationships: [{
        predicate: "generated_recommendation",
        entityType: "agent_run",
        entityId: input.runId,
        direction: "incoming" as const,
      }],
      values: [
        projectionValue("title", `Discovery recommendation ${index + 1}`),
        projectionValue("description", recommendation),
        projectionValue("rationale", recommendation),
        projectionValue("status", "proposed"),
      ],
    };
  });
  const questionProjections = input.questions.map(question => {
    const answerFingerprint = question.answered?.trim()
      ? hash(question.answered.trim())
      : null;
    return {
      ...base,
      itemId: question.id,
      itemName: question.question,
      sourceRecordKey: `business-case-question:${input.caseId}:${question.id}`,
      sourceRevision: answerFingerprint
        ? hash(`${sourceRevision}:${question.answeredAt || ""}:${answerFingerprint}`)
        : sourceRevision,
      mappedEntityType: "question",
      mappedEntityId: question.id,
      relationships: [
        {
          predicate: "asks_question",
          entityType: "agent_run",
          entityId: input.runId,
          direction: "incoming" as const,
        },
        {
          predicate: "has_question",
          entityType: input.caseEntityType,
          entityId: input.caseId,
          direction: "incoming" as const,
        },
      ],
      values: [
        projectionValue("text", question.question),
        projectionValue("required", question.required),
        projectionValue("status", answerFingerprint ? "answered" : "open"),
        projectionValue("askedAt", input.at),
        projectionValue("answeredAt", question.answeredAt || null),
        projectionValue("answerFingerprint", answerFingerprint),
        projectionValue("sourceReferences", []),
      ],
    };
  });
  const proposedChangeProjections = input.proposedChanges.map((change, index) => {
    const changeId = `${input.runId}:change:${hash(`${change.field}:${index}`)}`;
    return {
      ...base,
      itemId: changeId,
      itemName: change.field,
      sourceRecordKey: `business-case-proposed-change:${input.caseId}:${changeId}`,
      mappedEntityType: "proposed_change",
      mappedEntityId: changeId,
      relationships: [{
        predicate: "generated_change",
        entityType: "agent_run",
        entityId: input.runId,
        direction: "incoming" as const,
      }],
      values: [
        projectionValue("title", change.field),
        projectionValue("description", change.value),
        projectionValue("status", "proposed"),
        projectionValue("proposedAt", input.at),
        projectionValue("approvalState", "pending"),
        projectionValue("sourceReferences", change.sourceReferences),
      ],
    };
  });
  return [
    runProjection,
    ...insightProjections,
    ...recommendationProjections,
    ...questionProjections,
    ...proposedChangeProjections,
  ];
}

export interface VroMnaDealGraphRecord {
  id: string;
  name: string;
  acquirer?: string | null;
  target?: string | null;
  transactionSide?: string | null;
  stage?: string | null;
  status?: string | null;
  dataClassification?: string | null;
}

export function buildVroMnaDealProjection(
  configId: string,
  deal: VroMnaDealGraphRecord,
  sourceEventId: string,
  sourceUpdatedAt: Date | string,
  sourceEvidence: Record<string, unknown> = {},
): MondayGraphProjection {
  const dealValues = {
    name: deal.name,
    acquirer: deal.acquirer ?? null,
    target: deal.target ?? null,
    transactionSide: deal.transactionSide ?? null,
    stage: deal.stage ?? null,
    status: deal.status ?? null,
    dataClassification: deal.dataClassification ?? null,
  };
  return {
    configId,
    boardId: "mna-deals",
    sourceSystem: "mna-deals",
    sourceRecordKey: `mna-deal:${deal.id}`,
    sourceEventId,
    itemId: deal.id,
    itemName: deal.name,
    mappedEntityType: "mna_deal",
    mappedEntityId: deal.id,
    sourceRevision: hash(JSON.stringify(dealValues)),
    sourceUpdatedAt: new Date(sourceUpdatedAt),
    mappingVersion: "mna-deal-v1",
    ontologyVersion: VRO_ONTOLOGY_VERSION,
    factType: "source_annotation",
    sourceEvidence: { dealId: deal.id, ...sourceEvidence },
    values: Object.entries(dealValues)
      .filter(([, value]) => value !== null)
      .map(([field, value]) => projectionValue(field, value)),
  };
}

export interface VroMnaDuplicateCandidateProjectionInput {
  configId: string;
  dealId: string;
  deal?: VroMnaDealGraphRecord;
  sourceEventId: string;
  updatedAt: string | Date;
  candidates: Array<{
    candidateKey: string;
    kind: string;
    title: string;
    description: string;
    vendorNames: string[];
    references: Array<{ sourceId: string; page?: number; row?: number }>;
    status?: string;
    reviewedBy?: string | null;
    reviewedAt?: string | Date | null;
  }>;
}

export function buildVroMnaDuplicateCandidateProjections(
  input: VroMnaDuplicateCandidateProjectionInput,
): MondayGraphProjection[] {
  const updatedAt = new Date(input.updatedAt);
  const candidateProjections = input.candidates
    .filter(candidate => ["vendor_overlap", "duplicate_service"].includes(candidate.kind))
    .map((candidate): MondayGraphProjection => {
      const targetId = `${input.dealId}:${candidate.candidateKey}`;
      const sourceReferences = candidate.references.map(reference => ({
        sourceId: reference.sourceId,
        ...(reference.page ? { page: reference.page } : {}),
        ...(reference.row ? { row: reference.row } : {}),
      }));
      const status = candidate.status || "pending";
      const sourceRevision = hash(JSON.stringify({
        candidateKey: candidate.candidateKey,
        kind: candidate.kind,
        title: candidate.title,
        description: candidate.description,
        vendorNames: candidate.vendorNames,
        sourceReferences,
        status,
        reviewedBy: candidate.reviewedBy || null,
        reviewedAt: candidate.reviewedAt ? new Date(candidate.reviewedAt).toISOString() : null,
      }));
      return {
        configId: input.configId,
        boardId: "mna-candidate-scan",
        sourceSystem: "mna-candidate-extraction",
        sourceEventId: input.sourceEventId,
        sourceRecordKey: `mna-duplicate-candidate:${input.dealId}:${candidate.candidateKey}`,
        itemId: targetId,
        itemName: candidate.title,
        mappedEntityType: "duplicate_candidate",
        mappedEntityId: targetId,
        sourceRevision,
        sourceUpdatedAt: updatedAt,
        mappingVersion: "mna-candidate-extraction-v1",
        ontologyVersion: VRO_ONTOLOGY_VERSION,
        factType: "agent_output",
        sourceEvidence: {
          dealId: input.dealId,
          candidateKey: candidate.candidateKey,
          humanReviewRequired: true,
          sourceReferences,
        },
        relationships: [{
          predicate: "has_duplicate_candidate",
          entityType: "mna_deal",
          entityId: input.dealId,
          direction: "incoming",
        }],
        values: [
          projectionValue("candidateKey", candidate.candidateKey),
          projectionValue("kind", candidate.kind),
          projectionValue("title", candidate.title),
          projectionValue("description", candidate.description),
          projectionValue("status", status),
          projectionValue("reviewState", status),
          projectionValue("vendorNames", candidate.vendorNames),
          projectionValue("sourceReferences", sourceReferences),
          projectionValue("reviewedBy", candidate.reviewedBy || null),
          projectionValue("reviewedAt", candidate.reviewedAt ? new Date(candidate.reviewedAt).toISOString() : null),
        ],
      };
    });
  return [
    ...(input.deal ? [buildVroMnaDealProjection(
      input.configId,
      input.deal,
      input.sourceEventId,
      updatedAt,
      { purpose: "candidate-scan" },
    )] : []),
    ...candidateProjections,
  ];
}

export interface VroMnaAgentInsightRecord {
  id: string;
  kind: string;
  severity: string;
  title: string;
  body: string;
  evidence: unknown;
  ruleId?: string | null;
  status: string;
  createdAt: Date | string;
}

export interface VroMnaAgentRunGraphInput {
  configId: string;
  deal: VroMnaDealGraphRecord;
  run: {
    id: string;
    triggerType: string;
    triggerEntityType?: string | null;
    triggerEntityId?: string | null;
    triggeredBy?: string | null;
    status: string;
    summary?: string | null;
    createdAt: Date | string;
    startedAt?: Date | string | null;
    completedAt?: Date | string | null;
    ruleSnapshot: unknown;
  };
  inputSnapshot: unknown;
  ruleSnapshot: Array<{ id?: string; ruleKey?: string; version?: number; name?: string; autonomyMode?: string }>;
  insights: VroMnaAgentInsightRecord[];
}

export function buildVroMnaAgentRunGraphProjections(input: VroMnaAgentRunGraphInput): MondayGraphProjection[] {
  const inputFingerprint = hash(JSON.stringify(input.inputSnapshot));
  const ruleSnapshot = input.ruleSnapshot.map(rule => ({
    id: rule.id || null,
    ruleKey: rule.ruleKey || null,
    version: rule.version ?? null,
    name: rule.name || null,
    autonomyMode: rule.autonomyMode || null,
  }));
  const ruleFingerprint = hash(JSON.stringify(ruleSnapshot));
  const mappingVersion = `mna-agent-rules:${ruleFingerprint}`;
  const sourceRevision = hash(`${inputFingerprint}:${ruleFingerprint}`);
  const at = input.run.completedAt || input.run.startedAt || input.run.createdAt;
  const dealProjection = buildVroMnaDealProjection(
    input.configId,
    input.deal,
    input.run.id,
    at,
    { purpose: "mna-agent-run", agentRunId: input.run.id },
  );
  const runProjection: MondayGraphProjection = {
    configId: input.configId,
    boardId: "mna-agent",
    sourceSystem: "mna-agent",
    sourceRecordKey: `mna-agent-run:${input.run.id}`,
    sourceEventId: input.run.id,
    itemId: input.run.id,
    itemName: `M&A review: ${input.deal.name}`,
    mappedEntityType: "agent_run",
    mappedEntityId: input.run.id,
    sourceRevision,
    sourceUpdatedAt: new Date(at),
    mappingVersion,
    ontologyVersion: VRO_ONTOLOGY_VERSION,
    factType: "agent_output",
    sourceEvidence: {
      dealId: input.deal.id,
      inputFingerprint,
      ruleSnapshot,
      triggerType: input.run.triggerType,
      triggerEntityType: input.run.triggerEntityType || null,
      triggerEntityId: input.run.triggerEntityId || null,
      triggeredBy: input.run.triggeredBy || null,
    },
    relationships: [{
      predicate: "has_agent_run",
      entityType: "mna_deal",
      entityId: input.deal.id,
      direction: "incoming",
    }],
    values: [
      projectionValue("status", input.run.status),
      projectionValue("startedAt", input.run.startedAt ? new Date(input.run.startedAt).toISOString() : null),
      projectionValue("completedAt", input.run.completedAt ? new Date(input.run.completedAt).toISOString() : null),
      projectionValue("agent", "mna-integration-agent"),
      projectionValue("inputReference", inputFingerprint),
      projectionValue("summary", input.run.summary || ""),
    ],
  };
  const insightProjections = input.insights.map(insight => {
    const isRecommendation = insight.kind === "recommendation";
    const entityType = isRecommendation ? "recommendation" : "insight";
    const evidenceReferences = Array.isArray(insight.evidence)
      ? insight.evidence.flatMap(reference => reference && typeof reference === "object" && "recordId" in reference
        ? [{ recordId: String(reference.recordId) }]
        : [])
      : [];
    const matchedRule = input.ruleSnapshot.find(rule => rule.id && rule.id === insight.ruleId);
    const rowRevision = hash(JSON.stringify({
      id: insight.id,
      kind: insight.kind,
      severity: insight.severity,
      title: insight.title,
      body: insight.body,
      evidenceReferences,
      ruleId: insight.ruleId || null,
      status: insight.status,
    }));
    return {
      configId: input.configId,
      boardId: "mna-agent",
      sourceSystem: "mna-agent",
      sourceRecordKey: `mna-agent-insight:${insight.id}`,
      sourceEventId: input.run.id,
      itemId: insight.id,
      itemName: insight.title,
      mappedEntityType: entityType,
      mappedEntityId: insight.id,
      sourceRevision: rowRevision,
      sourceUpdatedAt: new Date(insight.createdAt),
      mappingVersion,
      ontologyVersion: VRO_ONTOLOGY_VERSION,
      factType: "agent_output" as const,
      sourceEvidence: {
        dealId: input.deal.id,
        runId: input.run.id,
        ruleId: insight.ruleId || null,
        evidenceReferences,
      },
      relationships: [{
        predicate: isRecommendation ? "generated_recommendation" : "generated_insight",
        entityType: "agent_run",
        entityId: input.run.id,
        direction: "incoming" as const,
      }],
      values: isRecommendation
        ? [
          projectionValue("title", insight.title),
          projectionValue("description", insight.body),
          projectionValue("status", insight.status),
          projectionValue("rationale", insight.body),
          projectionValue("priority", insight.severity),
          projectionValue("ruleKey", matchedRule?.ruleKey || null),
          projectionValue("evidenceReferences", evidenceReferences),
        ]
        : [
          projectionValue("title", insight.title),
          projectionValue("description", insight.body),
          projectionValue("status", insight.status),
          projectionValue("kind", insight.kind),
          projectionValue("severity", insight.severity),
          projectionValue("evidenceReferences", evidenceReferences),
          projectionValue("generatedAt", new Date(insight.createdAt).toISOString()),
        ],
    };
  });
  return [dealProjection, runProjection, ...insightProjections];
}

export interface VroMnaValuationScenarioGraphInput {
  configId: string;
  deal: VroMnaDealGraphRecord;
  model: {
    id: string;
    version: number;
    name: string;
    assumptions: unknown;
    calculation: unknown;
    createdAt: Date | string;
    createdBy?: string | null;
  };
}

export function buildVroMnaValuationScenarioProjections(
  input: VroMnaValuationScenarioGraphInput,
): MondayGraphProjection[] {
  const at = new Date(input.model.createdAt);
  const sourceRevision = hash(JSON.stringify({
    modelId: input.model.id,
    version: input.model.version,
    name: input.model.name,
    assumptions: input.model.assumptions,
    calculation: input.model.calculation,
  }));
  const eventId = `mna-valuation:${input.model.id}`;
  return [
    buildVroMnaDealProjection(input.configId, input.deal, eventId, at, {
      purpose: "mna-valuation-scenario",
      modelId: input.model.id,
    }),
    {
      configId: input.configId,
      boardId: "mna-valuation",
      sourceSystem: "mna-valuation-model",
      sourceRecordKey: `mna-valuation-scenario:${input.deal.id}:${input.model.id}`,
      sourceEventId: eventId,
      itemId: input.model.id,
      itemName: input.model.name,
      mappedEntityType: "scenario",
      mappedEntityId: input.model.id,
      sourceRevision,
      sourceUpdatedAt: at,
      mappingVersion: "mna-valuation-model-v1",
      ontologyVersion: VRO_ONTOLOGY_VERSION,
      factType: "modeled_forecast",
      sourceEvidence: {
        dealId: input.deal.id,
        modelId: input.model.id,
        version: input.model.version,
        createdBy: input.model.createdBy || null,
        notReportedOrRealized: true,
      },
      relationships: [{
        predicate: "has_scenario",
        entityType: "mna_deal",
        entityId: input.deal.id,
        direction: "incoming",
      }],
      values: [
        projectionValue("title", input.model.name),
        projectionValue("description", "Versioned M&A valuation scenario; assumptions and calculations are not reported or realized deal outcomes."),
        projectionValue("status", "saved"),
        projectionValue("assumptions", input.model.assumptions),
        projectionValue("calculation", input.model.calculation),
        projectionValue("dataClassification", "modeled_scenario"),
        projectionValue("createdAt", at.toISOString()),
        projectionValue("version", input.model.version),
      ],
    },
  ];
}

export function buildVroBusinessCaseQuestionUpdateProjection(input: {
  configId: string;
  caseId: string;
  caseEntityType: "opportunity" | "business_case";
  question: { id: string; question: string; required: boolean; answered: string; answeredAt: string; askedAt?: string };
  actorId: string;
  revision: number;
  runId?: string;
}): MondayGraphProjection {
  const answerFingerprint = input.question.answered.trim()
    ? hash(input.question.answered.trim())
    : null;
  const sourceRevision = hash(JSON.stringify({
    questionId: input.question.id,
    revision: input.revision,
    answeredAt: input.question.answeredAt,
    answerFingerprint,
  }));
  return {
    configId: input.configId,
    boardId: "business-case-lifecycle",
    sourceSystem: "business-case-discovery",
    sourceRecordKey: `business-case-question:${input.caseId}:${input.question.id}`,
    sourceEventId: `answer:${input.question.id}:${input.question.answeredAt}`,
    itemId: input.question.id,
    itemName: input.question.question,
    mappedEntityType: "question",
    mappedEntityId: input.question.id,
    sourceRevision,
    sourceUpdatedAt: new Date(input.question.answeredAt),
    mappingVersion: "business-case-question-v1",
    ontologyVersion: VRO_ONTOLOGY_VERSION,
    factType: "source_annotation",
    sourceEvidence: {
      caseId: input.caseId,
      actorId: input.actorId,
      revision: input.revision,
      answerFingerprint,
      answerTextRetainedInLifecycleOnly: true,
    },
    relationships: [
      ...(input.runId ? [{
        predicate: "asks_question",
        entityType: "agent_run",
        entityId: input.runId,
        direction: "incoming" as const,
      }] : []),
      {
        predicate: "has_question",
        entityType: input.caseEntityType,
        entityId: input.caseId,
        direction: "incoming",
      },
    ],
    values: [
      projectionValue("text", input.question.question),
      projectionValue("required", input.question.required),
      projectionValue("status", "answered"),
      projectionValue("askedAt", input.question.askedAt || null),
      projectionValue("answeredAt", input.question.answeredAt),
      projectionValue("answerFingerprint", answerFingerprint),
      projectionValue("sourceReferences", []),
    ],
  };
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
  const [entities, facts, relationships] = await Promise.all([
    db.execute(sql`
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
    `),
    db.execute(sql`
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
    `),
    db.execute(sql`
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
    `),
  ]);
  return {
    entities: entities.rows,
    facts: facts.rows,
    relationships: relationships.rows,
    traversal: { startEntityId: options.entityId || null, maxHops },
  };
}
