import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "../server/db";
import { appendVroSourceProjection, readVroTemporalGraph } from "../server/vroTemporalGraph";

const dbAvailable = Boolean(process.env.DATABASE_URL);

test("VRO temporal graph separates effective and recorded time and preserves tenant-scoped correction history", {
  skip: !dbAvailable,
}, async () => {
  const tag = randomUUID();
  const configA = `temporal-a-${tag}`;
  const configB = `temporal-b-${tag}`;
  const recordKey = `temporal-source-${tag}`;
  const projection = (
    configId: string,
    revision: string,
    value: string,
    relatedId: string,
    overrides: { sourceRecordKey?: string; mappedEntityType?: string; mappedEntityId?: string | null; relatedType?: string; itemName?: string } = {},
  ) => ({
    configId,
    boardId: "temporal-test",
    itemId: overrides.sourceRecordKey || recordKey,
    itemName: overrides.itemName || "Temporal test record",
    mappedEntityType: overrides.mappedEntityType || "temporal_test",
    ...(overrides.mappedEntityId === null ? {} : { mappedEntityId: overrides.mappedEntityId || recordKey }),
    sourceRecordKey: overrides.sourceRecordKey || recordKey,
    sourceEventId: `event-${revision}`,
    sourceRevision: revision,
    mappingVersion: "test-mapping-v1",
    ontologyVersion: "test-ontology-v2",
    relationships: [{
      predicate: "assigned_to",
      entityType: overrides.relatedType || "temporal_test_target",
      entityId: relatedId,
      validFrom: new Date("2020-01-01T00:00:00.000Z"),
      validTo: new Date("2030-01-01T00:00:00.000Z"),
    }],
    values: [{
      targetField: "temporalStatus",
      sourceColumnId: "status-column",
      value,
      validFrom: new Date("2020-01-01T00:00:00.000Z"),
      validTo: new Date("2030-01-01T00:00:00.000Z"),
    }],
  });

  try {
    await appendVroSourceProjection(projection(configA, "rev-1", "original", "target-original"));
    await appendVroSourceProjection(projection(configB, "rev-1", "other-tenant", "target-tenant-b"));
    await appendVroSourceProjection(projection(
      configA,
      "chain-1",
      "chain",
      "leaf-original",
      {
        sourceRecordKey: `temporal-chain-${tag}`,
        mappedEntityType: "temporal_test_target",
        mappedEntityId: "target-original",
        relatedType: "temporal_test_leaf",
      },
    ));

    const first = await readVroTemporalGraph(configA, { effectiveAsOf: new Date("2024-01-01T00:00:00.000Z") });
    const firstFact = first.facts.find(fact => fact.property_key === "temporalStatus" && fact.source_record_key === recordKey);
    assert.ok(firstFact, "initial effective fact should be visible");
    assert.equal(firstFact.ontology_version, "test-ontology-v2");
    const unlinkedKey = `temporal-unlinked-${tag}`;
    await appendVroSourceProjection(projection(configA, "unlinked-1", "source", "target-unlinked", {
      sourceRecordKey: unlinkedKey,
      mappedEntityId: null,
    }));
    const unlinkedFirst = await readVroTemporalGraph(configA, { effectiveAsOf: new Date("2024-01-01T00:00:00.000Z") });
    const generatedEntity = unlinkedFirst.entities.find(entity =>
      entity.entity_type === "temporal_test" && entity.source_record_key === unlinkedKey);
    assert.ok(generatedEntity);
    assert.notEqual(generatedEntity.canonical_key, unlinkedKey, "external source IDs remain provenance rather than canonical identity");
    await appendVroSourceProjection(projection(configA, "unlinked-2", "corrected", "target-unlinked", {
      sourceRecordKey: unlinkedKey,
      mappedEntityId: null,
    }));
    const unlinkedCorrected = await readVroTemporalGraph(configA, { effectiveAsOf: new Date("2024-01-01T00:00:00.000Z") });
    assert.equal(unlinkedCorrected.entities.find(entity =>
      entity.entity_type === "temporal_test" && entity.source_record_key === unlinkedKey)?.id, generatedEntity.id,
    "revisions retain the generated canonical identity for the same source record");
    const firstRecordedAt = new Date(firstFact.recorded_at as string | Date);
    // pg timestamps can retain sub-millisecond precision that the JS Date parser
    // cannot represent. Put the cutoff safely after the first write, then ensure
    // the correction is recorded after it.
    firstRecordedAt.setTime(firstRecordedAt.getTime() + 10);
    const firstRelationship = first.relationships.find(edge =>
      edge.predicate === "assigned_to" && edge.source_record_key === recordKey);
    assert.ok(firstRelationship, "initial relationship should be visible");
    const rootEntity = first.entities.find(entity => entity.entity_type === "temporal_test");
    assert.ok(rootEntity, "source projection should create its mapped ontology entity");
    const direct = await readVroTemporalGraph(configA, {
      entityId: String(rootEntity.id),
      maxHops: 1,
      effectiveAsOf: new Date("2024-01-01T00:00:00.000Z"),
    });
    assert.ok(!direct.entities.some(entity => entity.entity_type === "temporal_test_leaf"), "one-hop view stays bounded");
    const expanded = await readVroTemporalGraph(configA, {
      entityId: String(rootEntity.id),
      maxHops: 2,
      effectiveAsOf: new Date("2024-01-01T00:00:00.000Z"),
    });
    assert.ok(expanded.entities.some(entity => entity.entity_type === "temporal_test_leaf"), "two-hop view follows a tenant-scoped path");

    await new Promise(resolve => setTimeout(resolve, 25));
    await appendVroSourceProjection(projection(configA, "rev-2", "corrected-late", "target-corrected", {
      itemName: "Updated temporal test record",
    }));

    const current = await readVroTemporalGraph(configA, { effectiveAsOf: new Date("2024-01-01T00:00:00.000Z") });
    const currentFact = current.facts.find(fact => fact.property_key === "temporalStatus" && fact.source_record_key === recordKey);
    assert.equal(currentFact?.value, "corrected-late");
    assert.equal(current.entities.find(entity => entity.id === rootEntity.id)?.display_name, "Updated temporal test record");
    assert.ok(current.relationships.some(row => row.predicate === "assigned_to" && row.source_record_key === recordKey &&
      row.object_entity_id !== firstRelationship.object_entity_id));
    assert.ok(!current.facts.some(fact => fact.id === firstFact.id), "superseded version is absent from current view");

    const historical = await readVroTemporalGraph(configA, {
      effectiveAsOf: new Date("2024-01-01T00:00:00.000Z"),
      recordedAsOf: firstRecordedAt,
    });
    assert.equal(historical.facts.find(fact => fact.property_key === "temporalStatus" && fact.source_record_key === recordKey)?.value, "original",
      "recorded-time cutoff retains the earlier answer after a late correction");
    assert.equal(historical.entities.find(entity => entity.id === rootEntity.id)?.display_name, "Temporal test record",
      "recorded-time cutoff retains the earlier entity label after a rename");
    assert.equal(historical.entities.find(entity => entity.id === rootEntity.id)?.metadata_version_available, true);
    assert.ok(historical.relationships.some(row => row.predicate === "assigned_to" && row.source_record_key === recordKey &&
      row.object_entity_id === firstRelationship.object_entity_id));

    const outsideEffectivePeriod = await readVroTemporalGraph(configA, {
      effectiveAsOf: new Date("2031-01-01T00:00:00.000Z"),
    });
    assert.ok(!outsideEffectivePeriod.facts.some(fact => fact.property_key === "temporalStatus"));
    assert.ok(!outsideEffectivePeriod.relationships.some(row => row.predicate === "assigned_to"));

    const otherTenant = await readVroTemporalGraph(configB, { effectiveAsOf: new Date("2024-01-01T00:00:00.000Z") });
    assert.equal(otherTenant.facts.find(fact => fact.property_key === "temporalStatus" && fact.source_record_key === recordKey)?.value, "other-tenant");
    assert.ok(!current.facts.some(fact => fact.value === "other-tenant"), "query cannot cross config_id");

    const foreignEndpoint = otherTenant.relationships.find(row => row.predicate === "assigned_to");
    assert.ok(foreignEndpoint);
    await db.execute(sql`
      INSERT INTO vro_graph_relationships
        (config_id, subject_entity_id, predicate, object_entity_id, logical_key, idempotency_key,
         source_system, source_record_key, source_revision, mapping_version)
      VALUES
        (${configA}, ${firstRelationship.subject_entity_id}, 'cross_tenant_probe', ${foreignEndpoint.object_entity_id},
         ${`cross-tenant-${tag}`}, ${`cross-tenant-idempotency-${tag}`},
         'test', ${recordKey}, 'probe', 'test-mapping-v1')
    `);
    const afterForeignEdge = await readVroTemporalGraph(configA, { effectiveAsOf: new Date("2024-01-01T00:00:00.000Z") });
    assert.ok(!afterForeignEdge.relationships.some(row => row.predicate === "cross_tenant_probe"),
      "relationship endpoints are required to belong to the relationship config_id");
  } finally {
    await db.execute(sql`DELETE FROM vro_graph_facts WHERE config_id IN (${configA}, ${configB})`);
    await db.execute(sql`DELETE FROM vro_graph_relationships WHERE config_id IN (${configA}, ${configB})`);
    await db.execute(sql`DELETE FROM vro_graph_entities WHERE config_id IN (${configA}, ${configB})`);
  }
});
