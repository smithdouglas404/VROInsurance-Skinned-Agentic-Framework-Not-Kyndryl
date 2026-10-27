import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "../server/db";
import { buildExcelVroGraphProjection } from "../server/vroImportCenter";
import {
  appendVroSourceProjection,
  appendVroSourceProjections,
  buildVroBusinessCaseDiscoveryGraphProjections,
  buildVroBusinessCaseQuestionUpdateProjection,
  buildVroMnaAgentRunGraphProjections,
  buildVroMnaDuplicateCandidateProjections,
  buildVroMnaValuationScenarioProjections,
  buildVroSkillRunGraphProjections,
  readVroTemporalGraph,
} from "../server/vroTemporalGraph";
import {
  previewVroTemporalGraphReset,
  resetVroTemporalGraphForConfig,
  VroTemporalGraphPreviewChangedError,
} from "../server/vroTemporalGraphAdmin";
import type { VroSkillRun } from "../shared/vroPortfolio";
import { VRO_ONTOLOGY_VERSION } from "../shared/vroOntology";

const dbAvailable = Boolean(process.env.DATABASE_URL);

test("native skill runs, findings and recommendations map to versioned graph entities", () => {
  const run = {
    id: "run-123",
    skillVersionId: "skill-v4",
    benefitId: "benefit-7",
    at: "2026-10-26T12:00:00.000Z",
    status: "completed",
    runtime: "claude-native",
    input: { fingerprint: "a".repeat(64), confidential: "must not be copied to graph evidence" },
    findings: [{ controlId: "baseline-check", requirement: "Confirm source period", passed: false, message: "No baseline period is cited." }],
    output: "One finding.",
    snapshot: {
      configId: "tenant-1",
      actorId: "actor-1",
      agentId: "allianz-vro-agent",
      skillVersionId: "skill-v4",
      skillFingerprint: "b".repeat(64),
      inputFingerprint: "a".repeat(64),
      dependenciesFingerprint: "c".repeat(64),
      sourceRevision: { portfolioVersion: 3, benefitVersion: 2, graphFingerprint: "d".repeat(64), mappingVersions: ["mapping-v2"] },
      effectiveAsOf: "2026-10-25T00:00:00.000Z",
      recordedAsOf: "2026-10-26T11:59:00.000Z",
      recordedAt: "2026-10-26T12:00:00.000Z",
      ontologyVersion: "2.2.0",
      mappingVersion: "mapping-v2",
      skill: {} as NonNullable<VroSkillRun["snapshot"]>["skill"],
      input: {},
      result: {
        authority: "advisory-only",
        status: "completed",
        runtime: "claude-native",
        findings: [{ controlId: "baseline-check", requirement: "Confirm source period", passed: false, message: "No baseline period is cited." }],
        recommendations: [{
          id: "benefit-7:baseline",
          benefitId: "benefit-7",
          projectId: "project-2",
          title: "Review the baseline",
          reason: "The evidence does not identify a period.",
          action: "Confirm the period with Finance.",
          priority: "high",
        }],
        output: "One finding.",
      },
    },
  } as VroSkillRun;

  const projections = buildVroSkillRunGraphProjections("tenant-1", run);
  assert.deepEqual(projections.map(item => item.mappedEntityType), ["agent_run", "insight", "recommendation"]);
  assert.equal(projections[0].sourceRevision, "c".repeat(64));
  assert.equal(projections[0].ontologyVersion, "2.2.0");
  assert.equal(projections[1].relationships?.[0].predicate, "generated_insight");
  assert.equal(projections[1].relationships?.[0].direction, "incoming");
  assert.equal(projections[2].relationships?.[0].predicate, "generated_recommendation");
  assert.equal(projections[2].relationships?.[0].direction, "incoming");
  assert.ok(projections.every(item => item.factType === "agent_output"));
  assert.equal("input" in (projections[0].sourceEvidence || {}), false);
});

test("Excel workbook projection preserves row evidence in the shared temporal graph", {
  skip: !dbAvailable,
}, async () => {
  const tag = randomUUID();
  const configId = `excel-graph-${tag}`;
  const sourceKey = `PRJ-${tag}`;
  const mapping = {
    displayNameColumn: "Project Name",
    fields: [
      { sourceColumn: "Project Name", sourceColumnId: "project-name", targetField: "title" },
      { sourceColumn: "Methodology", sourceColumnId: "methodology", targetField: "methodology" },
      { sourceColumn: "Phase", sourceColumnId: "phase", targetField: "waterfall_phase" },
    ],
  } as Parameters<typeof buildExcelVroGraphProjection>[0]["mapping"];
  const raw = {
    "Project ID": sourceKey,
    "Project Name": "Test Waterfall project",
    Methodology: "waterfall",
    Phase: "Execution",
  };
  const projection = buildExcelVroGraphProjection({
    configId,
    batchId: `batch-${tag}`,
    entityType: "project",
    mappingIdentity: `test-mapping-${tag}`,
    mappingVersion: "v1",
    sourceKey,
    raw,
    mapped: {
      title: "Test Waterfall project",
      methodology: "waterfall",
      waterfall_phase: "Execution",
      __resolvedRelationships: [{
        predicate: "belongs_to_segment",
        entityType: "segment",
        entityId: `segment-${tag}`,
        displayName: "Test segment",
        referenceOnly: true,
      }],
    },
    mapping,
    headers: ["Project ID", "Project Name", "Methodology", "Phase"],
    rowNumber: 2,
    sourceFileName: "test-project-plan.xlsx",
    sourceFileSha256: "a".repeat(64),
    sheetName: "Projects",
  });

  try {
    assert.equal(projection.sourceSystem, "excel");
    assert.equal(projection.sourceRecordKey, `excel:${configId}:project:test-mapping-${tag}:${sourceKey}`);
    assert.equal(projection.mappingVersion, "v1");
    assert.equal(projection.ontologyVersion, VRO_ONTOLOGY_VERSION);
    assert.deepEqual(projection.sourceEvidence?.cells, [
      { sourceColumn: "Project Name", sourceColumnId: "project-name", cellAddress: "B2", value: "Test Waterfall project" },
      { sourceColumn: "Methodology", sourceColumnId: "methodology", cellAddress: "C2", value: "waterfall" },
      { sourceColumn: "Phase", sourceColumnId: "phase", cellAddress: "D2", value: "Execution" },
    ]);

    await appendVroSourceProjection(projection);
    const graph = await readVroTemporalGraph(configId);
    const project = graph.entities.find(entity =>
      entity.entity_type === "project" && entity.source_record_key === projection.sourceRecordKey,
    );
    assert.ok(project, "the workbook row should create a canonical project graph entity");
    assert.equal(project.source_system, "excel");
    assert.equal(project.source_record_key, projection.sourceRecordKey);
    assert.ok(graph.facts.some(fact =>
      fact.source_record_key === projection.sourceRecordKey &&
      fact.property_key === "waterfall_phase" && fact.value === "Execution",
    ), "Waterfall profile data should persist as a graph fact");
    const segment = graph.entities.find(entity =>
      entity.entity_type === "segment" && entity.canonical_key === `vro:segment:segment-${tag}`,
    );
    assert.ok(segment, "the mapped segment should resolve to a canonical graph node");
    assert.ok(graph.relationships.some(edge =>
      edge.source_record_key === projection.sourceRecordKey &&
      edge.predicate === "belongs_to_segment" && edge.object_entity_id === segment.id,
    ), "the typed project-to-segment relationship should persist");
  } finally {
    await db.execute(sql`DELETE FROM vro_graph_facts WHERE config_id = ${configId}`);
    await db.execute(sql`DELETE FROM vro_graph_relationships WHERE config_id = ${configId}`);
    await db.execute(sql`DELETE FROM vro_graph_entities WHERE config_id = ${configId}`);
  }
});

test("reference-only graph links do not steal a canonical node's source provenance", {
  skip: !dbAvailable,
}, async () => {
  const tag = randomUUID();
  const configId = `provenance-${tag}`;
  const childId = `child-${tag}`;
  const parentId = `parent-${tag}`;
  const parentSourceKey = `projects:${parentId}`;

  try {
    await appendVroSourceProjections([
      {
        configId,
        boardId: "features",
        itemId: childId,
        itemName: "Child feature",
        mappedEntityType: "safe_feature",
        mappedEntityId: childId,
        sourceSystem: "vro-relational",
        sourceRecordKey: `features:${childId}`,
        sourceEventId: "feature-revision-1",
        sourceRevision: "feature-revision-1",
        mappingVersion: "test-reference-provenance-v1",
        promoteSourceIdentity: true,
        relationships: [{
          predicate: "belongs_to_project",
          entityType: "project",
          entityId: parentId,
          displayName: "Parent project",
          referenceOnly: true,
        }],
        values: [],
      },
      {
        configId,
        boardId: "projects",
        itemId: parentId,
        itemName: "Parent project",
        mappedEntityType: "project",
        mappedEntityId: parentId,
        sourceSystem: "vro-relational",
        sourceRecordKey: parentSourceKey,
        sourceEventId: "project-revision-1",
        sourceRevision: "project-revision-1",
        mappingVersion: "test-reference-provenance-v1",
        promoteSourceIdentity: true,
        values: [],
      },
    ]);

    const graph = await readVroTemporalGraph(configId);
    const parent = graph.entities.find(entity =>
      entity.entity_type === "project" && entity.canonical_key === `vro:project:${parentId}`,
    );
    assert.ok(parent);
    assert.equal(parent.source_system, "vro-relational");
    assert.equal(parent.source_record_key, parentSourceKey);

    const versions = await db.execute<{ source_record_key: string }>(sql`
      SELECT source_record_key
      FROM vro_graph_entity_versions
      WHERE config_id = ${configId} AND entity_id = ${parent.id}
    `);
    assert.deepEqual(versions.rows.map(row => row.source_record_key), [parentSourceKey]);
  } finally {
    await db.execute(sql`DELETE FROM vro_graph_facts WHERE config_id = ${configId}`);
    await db.execute(sql`DELETE FROM vro_graph_relationships WHERE config_id = ${configId}`);
    await db.execute(sql`DELETE FROM vro_graph_entities WHERE config_id = ${configId}`);
  }
});

test("graph reset is preview-bound, audited, and isolated to the selected tenant", {
  skip: !dbAvailable,
}, async () => {
  const tag = randomUUID();
  const selectedConfigId = `graph-reset-${tag}`;
  const otherConfigId = `graph-reset-other-${tag}`;
  const actorId = `graph-reset-test-${tag}`;
  const append = async (configId: string, itemId: string) => appendVroSourceProjection({
    configId,
    boardId: "graph-reset-test-board",
    itemId,
    itemName: `Test opportunity ${itemId}`,
    mappedEntityType: "opportunity",
    mappedEntityId: itemId,
    sourceSystem: "monday",
    sourceRecordKey: `graph-reset:${itemId}`,
    sourceEventId: `graph-reset-event:${itemId}`,
    sourceRevision: "revision-1",
    mappingVersion: "graph-reset-test-v1",
    ontologyVersion: VRO_ONTOLOGY_VERSION,
    values: [{ targetField: "title", sourceColumnId: "title", value: `Test opportunity ${itemId}` }],
  });

  try {
    await append(selectedConfigId, `selected-${tag}-1`);
    await append(otherConfigId, `other-${tag}-1`);
    const stalePreview = await previewVroTemporalGraphReset(selectedConfigId);
    await append(selectedConfigId, `selected-${tag}-2`);

    await assert.rejects(
      resetVroTemporalGraphForConfig(selectedConfigId, stalePreview, actorId),
      VroTemporalGraphPreviewChangedError,
    );
    assert.equal((await readVroTemporalGraph(selectedConfigId)).entities.length > 0, true,
      "a stale preview must not delete any graph data");

    const currentPreview = await previewVroTemporalGraphReset(selectedConfigId);
    const reset = await resetVroTemporalGraphForConfig(selectedConfigId, currentPreview, actorId);
    assert.deepEqual(reset.counts, currentPreview.counts);
    assert.equal(reset.approvedReviewsToRequeue, currentPreview.approvedReviewsToRequeue);
    assert.equal((await readVroTemporalGraph(selectedConfigId)).entities.length, 0);
    assert.ok((await readVroTemporalGraph(otherConfigId)).entities.length > 0,
      "a tenant reset must preserve every other tenant's graph");

    const audit = await db.execute<{ action_type: string; entity_id: string; user_id: string }>(sql`
      SELECT action_type, entity_id, user_id FROM audit_trail
      WHERE config_id=${selectedConfigId} AND action_type='vro_graph_reset'
    `);
    assert.equal(audit.rows.length, 1);
    assert.equal(audit.rows[0]?.entity_id, selectedConfigId);
    assert.equal(audit.rows[0]?.user_id, actorId);
  } finally {
    for (const configId of [selectedConfigId, otherConfigId]) {
      await db.execute(sql`DELETE FROM vro_graph_relationships WHERE config_id=${configId}`);
      await db.execute(sql`DELETE FROM vro_graph_facts WHERE config_id=${configId}`);
      await db.execute(sql`DELETE FROM vro_graph_entity_versions WHERE config_id=${configId}`);
      await db.execute(sql`DELETE FROM vro_graph_entities WHERE config_id=${configId}`);
      await db.execute(sql`DELETE FROM audit_trail WHERE config_id=${configId} AND action_type='vro_graph_reset'`);
    }
  }
});

test("Business Case discovery history maps questions and unapproved proposals without copying its intake", () => {
  const projections = buildVroBusinessCaseDiscoveryGraphProjections({
    configId: "tenant-1",
    caseId: "case-9",
    caseEntityType: "business_case",
    runId: "discovery-run-4",
    actorId: "actor-1",
    at: "2026-10-26T12:00:00.000Z",
    revision: 5,
    inputSnapshot: {
      intake: { confidential: "not projected" },
      sourceDocuments: [{ id: "doc-2", sha256: "e".repeat(64) }],
      modelRoute: "managed-model",
    },
    skillVersionIds: ["skill-2"],
    summary: "Review missing operating baseline evidence.",
    findings: ["The saved intake does not establish a baseline period."],
    recommendations: ["Confirm the baseline period before approval."],
    proposedChanges: [{
      field: "problem",
      value: "Set a verified operating baseline.",
      rationale: "The source intake does not specify the measured period.",
      sourceReferences: ["Plan.xlsx · Business Case Data · row 4"],
    }],
    questions: [{
      id: "question-5",
      question: "Which reporting period should be used?",
      required: true,
      answered: "",
      answeredAt: "",
    }],
  });

  assert.deepEqual(
    projections.map(item => item.mappedEntityType),
    ["agent_run", "insight", "recommendation", "question", "proposed_change"],
  );
  assert.equal(projections[0].ontologyVersion, VRO_ONTOLOGY_VERSION);
  assert.equal(projections[3].relationships?.[0].predicate, "asks_question");
  assert.equal(projections[3].relationships?.[1].predicate, "has_question");
  assert.ok(projections[4].values.some(item => item.targetField === "approvalState" && item.value === "pending"));
  assert.equal("intake" in (projections[0].sourceEvidence || {}), false);

  const answerProjection = buildVroBusinessCaseQuestionUpdateProjection({
    configId: "tenant-1",
    caseId: "case-9",
    caseEntityType: "business_case",
    question: {
      id: "question-5",
      question: "Which reporting period should be used?",
      required: true,
      answered: "A confidential answer retained in the lifecycle record.",
      answeredAt: "2026-10-27T12:00:00.000Z",
      askedAt: "2026-10-26T12:00:00.000Z",
    },
    actorId: "actor-2",
    revision: 6,
    runId: "discovery-run-4",
  });
  assert.equal(answerProjection.sourceRecordKey, projections[3].sourceRecordKey);
  assert.notEqual(answerProjection.sourceRevision, projections[3].sourceRevision);
  assert.equal(JSON.stringify(answerProjection).includes("confidential answer"), false);
  assert.ok(answerProjection.values.some(item => item.targetField === "status" && item.value === "answered"));
});

test("M&A duplicate candidates retain source locators and human review as temporal records", () => {
  const references = [{
    sourceId: "evidence-1",
    filename: "contracts.pdf",
    page: 3,
    quote: "Sensitive source text that must remain in the evidence store.",
  }];
  const initial = buildVroMnaDuplicateCandidateProjections({
    configId: "allianz-config",
    dealId: "deal-4",
    sourceEventId: "scan-1",
    updatedAt: "2026-10-26T12:00:00.000Z",
    candidates: [
      {
        candidateKey: "vendor-row-a:vendor-row-b:vendor_overlap",
        kind: "vendor_overlap",
        title: "Possible vendor overlap",
        description: "Review identity; no savings are inferred.",
        vendorNames: ["North Star"],
        references,
      },
      {
        candidateKey: "source-1:p3:1:renewal",
        kind: "renewal",
        title: "Renewal clause",
        description: "Review notice terms.",
        vendorNames: [],
        references,
      },
    ],
  });
  assert.equal(initial.length, 1);
  assert.equal(initial[0].mappedEntityType, "duplicate_candidate");
  assert.deepEqual(initial[0].sourceEvidence?.sourceReferences, [{ sourceId: "evidence-1", page: 3 }]);
  assert.equal(JSON.stringify(initial[0]).includes("Sensitive source text"), false);

  const reviewed = buildVroMnaDuplicateCandidateProjections({
    configId: "allianz-config",
    dealId: "deal-4",
    sourceEventId: "review-1",
    updatedAt: "2026-10-27T12:00:00.000Z",
    candidates: [{
      candidateKey: "vendor-row-a:vendor-row-b:vendor_overlap",
      kind: "vendor_overlap",
      title: "Possible vendor overlap",
      description: "Review identity; no savings are inferred.",
      vendorNames: ["North Star"],
      references,
      status: "rejected",
      reviewedBy: "reviewer-2",
      reviewedAt: "2026-10-27T12:00:00.000Z",
    }],
  });
  assert.equal(reviewed[0].sourceRecordKey, initial[0].sourceRecordKey);
  assert.notEqual(reviewed[0].sourceRevision, initial[0].sourceRevision);
  assert.ok(reviewed[0].values.some(item => item.targetField === "status" && item.value === "rejected"));
});

test("M&A agent runs and saved valuation models retain rule versions and scenario provenance", () => {
  const deal = {
    id: "deal-4",
    name: "Northwind / Contoso",
    acquirer: "Northwind",
    target: "Contoso",
    transactionSide: "acquirer",
    stage: "integration",
    status: "active",
    dataClassification: "public_source",
  };
  const runProjections = buildVroMnaAgentRunGraphProjections({
    configId: "allianz-config",
    deal,
    run: {
      id: "mna-run-7",
      triggerType: "risk:updated",
      triggerEntityType: "risk",
      triggerEntityId: "risk-1",
      triggeredBy: "actor-3",
      status: "completed",
      summary: "One open risk needs an owner review.",
      createdAt: "2026-10-26T12:00:00.000Z",
      startedAt: "2026-10-26T12:00:01.000Z",
      completedAt: "2026-10-26T12:00:10.000Z",
      ruleSnapshot: [{ id: "rule-1", ruleKey: "risk-follow-up", version: 4 }],
    },
    inputSnapshot: { sourceText: "must not be copied into graph evidence" },
    ruleSnapshot: [{ id: "rule-1", ruleKey: "risk-follow-up", version: 4, name: "Risk follow-up", autonomyMode: "hitl" }],
    insights: [
      {
        id: "insight-1",
        kind: "alert",
        severity: "high",
        title: "Risk owner missing",
        body: "Assign an owner before the due date.",
        evidence: [{ recordId: "risk-1" }],
        ruleId: null,
        status: "open",
        createdAt: "2026-10-26T12:00:08.000Z",
      },
      {
        id: "recommendation-1",
        kind: "recommendation",
        severity: "medium",
        title: "Review the integration risk",
        body: "Confirm a mitigation owner.",
        evidence: [{ recordId: "risk-1" }],
        ruleId: "rule-1",
        status: "open",
        createdAt: "2026-10-26T12:00:09.000Z",
      },
    ],
  });
  assert.deepEqual(runProjections.map(item => item.mappedEntityType), ["mna_deal", "agent_run", "insight", "recommendation"]);
  assert.equal(runProjections[1].relationships?.[0].predicate, "has_agent_run");
  assert.ok(JSON.stringify(runProjections).includes("risk-follow-up"));
  assert.equal(JSON.stringify(runProjections).includes("must not be copied"), false);

  const scenarioProjections = buildVroMnaValuationScenarioProjections({
    configId: "allianz-config",
    deal,
    model: {
      id: "valuation-3",
      version: 3,
      name: "Base case",
      assumptions: { synergyRampMonths: 18 },
      calculation: { currency: "USD", modeledAnnualValue: "1250000" },
      createdAt: "2026-10-26T12:05:00.000Z",
      createdBy: "actor-3",
    },
  });
  assert.deepEqual(scenarioProjections.map(item => item.mappedEntityType), ["mna_deal", "scenario"]);
  assert.equal(scenarioProjections[1].factType, "modeled_forecast");
  assert.equal(scenarioProjections[1].relationships?.[0].predicate, "has_scenario");
  assert.ok(scenarioProjections[1].values.some(item => item.targetField === "dataClassification" && item.value === "modeled_scenario"));
  assert.ok(scenarioProjections[1].values.some(item => item.targetField === "description" && String(item.value).includes("not reported or realized")));
});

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
