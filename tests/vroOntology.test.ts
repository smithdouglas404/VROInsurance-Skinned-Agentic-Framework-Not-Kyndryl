import test from "node:test";
import assert from "node:assert/strict";
import {
  VRO_ENTITIES,
  VRO_ENTITY_TYPES,
  VRO_METHODOLOGY_PROFILES,
  VRO_ONTOLOGY_ENTITY_TYPES,
  VRO_ONTOLOGY_VERSION,
  VRO_RELATIONSHIPS,
  VRO_SAFE_ENTITY_TYPES,
  VRO_WATERFALL_ENTITY_TYPES,
  findVroRelationship,
  getVroFieldKind,
  requiresVroFieldReview,
} from "@shared/vroOntology";

test("opportunity ontology preserves structured intake and advisory review fields", () => {
  for (const field of [
    "businessSegment", "opportunityType", "lineOfBusiness", "strategicOpportunity",
    "regulatoryNature", "submitterName", "estimatedImplementationCost", "indicativeRoi",
    "valueRealizationStatement", "agentFindings", "initialStrategicScore",
  ]) {
    assert.ok(VRO_ENTITIES.opportunity.fields[field], `missing opportunity field ${field}`);
  }
  assert.equal(getVroFieldKind("opportunity", "estimatedImplementationCost"), "number");
  assert.equal(getVroFieldKind("opportunity", "indicativeRoi"), "number");
  assert.equal(getVroFieldKind("opportunity", "initialStrategicScore"), "number");
});

test("canonical ontology includes core VRO entities with tenant-scoped source identity", () => {
  assert.deepEqual(VRO_ENTITY_TYPES, [
    "opportunity",
    "business_case",
    "project",
    "use_case",
    "segment",
    "value_stream",
    "kpi",
  ]);

  for (const entityType of VRO_ENTITY_TYPES) {
    const identity = VRO_ENTITIES[entityType].identity;
    assert.ok(identity.canonicalKey);
    assert.deepEqual(identity.sourceIdentity, ["sourceSystem", "sourceRecordKey"]);
    assert.equal(identity.tenantScoped, true);
  }
});

test("expanded ontology covers governance, value, provenance, plans, and decision-support entities", () => {
  const requiredFamilies = [
    "objective", "okr", "kpi_definition", "kpi_observation", "target", "baseline",
    "benefit", "benefit_allocation", "evidence", "document", "decision",
    "source_record", "source_record_version", "mapping", "import_batch",
    "project_plan_version", "work_item", "milestone", "dependency", "risk", "issue",
    "deliverable", "review_request", "agent_run", "insight", "recommendation",
    "proposed_change", "scenario", "finance_input",
    "waterfall_project_charter", "waterfall_project_plan", "waterfall_management_product",
    "waterfall_product", "waterfall_requirement", "waterfall_baseline", "waterfall_change_request",
    "safe_strategic_theme", "safe_solution", "safe_solution_train", "safe_enabler",
    "safe_nonfunctional_requirement", "safe_risk",
  ];
  for (const entityType of requiredFamilies) {
    assert.ok((VRO_ONTOLOGY_ENTITY_TYPES as readonly string[]).includes(entityType), `${entityType} is present`);
    const definition = VRO_ENTITIES[entityType as keyof typeof VRO_ENTITIES];
    assert.ok(definition.identity.canonicalKey);
    assert.ok(definition.requiredFields.length > 0);
  }

  assert.equal(VRO_ENTITIES.project.fields.projectType.ownership, "shared_review");
  assert.equal(VRO_ENTITIES.project.fields.methodology.ownership, "shared_review");
  assert.notEqual(VRO_ENTITIES.project.fields.projectType, VRO_ENTITIES.project.fields.methodology);
  assert.equal(VRO_ENTITIES.source_record.identity.canonicalKey, "sourceRecordId");
  assert.deepEqual(VRO_ENTITIES.source_record.identity.sourceIdentity, ["sourceSystem", "sourceRecordKey"]);
  assert.notEqual(VRO_ENTITIES.source_record.identity.canonicalKey, "sourceRecordKey");
  assert.equal(getVroFieldKind("finance_input", "value"), "number");
  assert.equal(getVroFieldKind("waterfall_task", "startDate"), "date");
  assert.equal(getVroFieldKind("waterfall_project_charter", "authorizedBudget"), "number");
  assert.equal(getVroFieldKind("waterfall_product", "acceptanceCriteria"), "text");
  assert.equal(getVroFieldKind("safe_dependency", "blocking"), "boolean");
  assert.equal(getVroFieldKind("safe_feature", "wsjfScore"), "number");
  assert.equal(getVroFieldKind("safe_story", "definitionOfDone"), "json");
  assert.equal(getVroFieldKind("safe_strategic_theme", "linkedOkrIds"), "json");
  assert.equal(getVroFieldKind("safe_portfolio_epic", "wsjfScore"), "number");
  assert.equal(getVroFieldKind("safe_program_increment", "objectives"), "json");
  assert.equal(getVroFieldKind("safe_team", "memberCount"), "number");
  assert.equal(getVroFieldKind("value_stream", "flowSteps"), "json");
  for (const entityType of VRO_ONTOLOGY_ENTITY_TYPES) {
    assert.ok(VRO_ENTITIES[entityType]);
  }
  assert.deepEqual(VRO_ENTITIES.project.requiredFields, ["title"]);
  assert.equal(findVroRelationship("has_source_record", "safe_feature", "source_record")?.subjectToObject.max, "many");
});

test("relationships define typed endpoints and explicit directional cardinality", () => {
  const projectCase = findVroRelationship("governed_by_business_case", "project", "business_case");
  assert.ok(projectCase);
  assert.equal(projectCase.version, VRO_ONTOLOGY_VERSION);
  assert.equal(projectCase.ownership, "shared_review");
  assert.equal(projectCase.protected, false);
  assert.deepEqual(projectCase.subjectToObject, { min: 0, max: "one" });
  assert.deepEqual(projectCase.objectToSubject, { min: 0, max: "many" });
  assert.equal(findVroRelationship("governed_by_business_case", "opportunity", "business_case"), undefined);

  const contains = findVroRelationship("contains_value_stream", "segment", "value_stream");
  assert.ok(contains);
  assert.deepEqual(contains.subjectToObject, { min: 0, max: "many" });
  assert.deepEqual(contains.objectToSubject, { min: 0, max: "one" });

  const observedKpi = findVroRelationship("observes_kpi", "kpi_observation", "kpi_definition");
  assert.ok(observedKpi);
  assert.deepEqual(observedKpi.subjectToObject, { min: 1, max: "one" });
  assert.ok(findVroRelationship("has_plan_version", "project", "project_plan_version"));
  assert.ok(findVroRelationship("has_source_record", "project", "source_record"));

  for (const relationship of VRO_RELATIONSHIPS) {
    assert.equal(relationship.version, VRO_ONTOLOGY_VERSION);
    assert.ok((VRO_ONTOLOGY_ENTITY_TYPES as readonly string[]).includes(relationship.subject));
    assert.ok((VRO_ONTOLOGY_ENTITY_TYPES as readonly string[]).includes(relationship.object));
    assert.ok(["vro_owned", "source_authoritative", "shared_review"].includes(relationship.ownership));
    assert.equal(typeof relationship.protected, "boolean");
    for (const cardinality of [relationship.subjectToObject, relationship.objectToSubject]) {
      assert.ok(cardinality.min === 0 || cardinality.min === 1);
      assert.ok(cardinality.max === "one" || cardinality.max === "many");
      assert.ok(!(cardinality.min === 1 && cardinality.max === "many") || cardinality.min === 1);
    }
  }
});

test("Waterfall and SAFe retain separate native constructs without universal equivalences", () => {
  const waterfall = VRO_METHODOLOGY_PROFILES.waterfall;
  const safe = VRO_METHODOLOGY_PROFILES.safe;

  assert.ok(waterfall.constructs.includes("phase"));
  assert.ok(waterfall.constructs.includes("work-package"));
  assert.ok(waterfall.constructs.includes("calendar"));
  assert.ok(waterfall.constructs.includes("resource"));
  assert.ok(waterfall.constructs.includes("cost"));
  assert.ok(safe.constructs.includes("program-increment"));
  assert.ok(safe.constructs.includes("ART"));
  assert.ok(safe.constructs.includes("portfolio-epic"));
  assert.ok(safe.constructs.includes("capability"));
  assert.ok(safe.constructs.includes("iteration"));
  assert.ok(safe.constructs.includes("estimate"));
  assert.ok(waterfall.nativeEntityTypes.includes("waterfall_task"));
  assert.ok(safe.nativeEntityTypes.includes("safe_feature"));
  assert.ok(waterfall.nativeEntityTypes.every(entity => VRO_ONTOLOGY_ENTITY_TYPES.includes(entity)));
  assert.ok(safe.nativeEntityTypes.every(entity => VRO_ONTOLOGY_ENTITY_TYPES.includes(entity)));
  assert.deepEqual(waterfall.canonicalMappings, []);
  assert.deepEqual(safe.canonicalMappings, []);
  assert.ok(waterfall.nativeRelationships.some((relationship) =>
    relationship.subject === "project" && relationship.object === "phase"));
  assert.ok(safe.nativeRelationships.some((relationship) =>
    relationship.subject === "ART" && relationship.object === "program-increment"));

  const allProfileText = JSON.stringify(VRO_METHODOLOGY_PROFILES).toLowerCase();
  assert.match(allProfileText, /do not infer equivalence/);
  assert.doesNotMatch(allProfileText, /phase\s*(?:→|->|to)\s*(?:program increment|pi)/);
  assert.doesNotMatch(allProfileText, /department\s*(?:→|->|to)\s*art/);
  assert.equal(waterfall.nativeRelationships.some((relationship) =>
    relationship.object === "program-increment"), false);
  assert.equal(safe.nativeRelationships.some((relationship) =>
    relationship.subject === "department" || relationship.object === "department"), false);
  assert.ok(findVroRelationship("has_phase", "project", "waterfall_phase"));
  assert.ok(findVroRelationship("has_charter", "project", "waterfall_project_charter"));
  assert.ok(findVroRelationship("has_baseline", "project", "waterfall_baseline"));
  assert.ok(findVroRelationship("satisfies", "waterfall_product", "waterfall_requirement"));
  assert.ok(findVroRelationship("decomposes_into", "safe_portfolio_epic", "safe_capability"));
  assert.ok(findVroRelationship("decomposes_into", "safe_feature", "safe_story"));
  assert.ok(findVroRelationship("constrained_by", "safe_feature", "safe_nonfunctional_requirement"));
  assert.ok(findVroRelationship("has_risk", "safe_program_increment", "safe_risk"));
  assert.ok(VRO_WATERFALL_ENTITY_TYPES.includes("waterfall_project_charter"));
  assert.ok(VRO_SAFE_ENTITY_TYPES.includes("safe_strategic_theme"));
  assert.ok(VRO_SAFE_ENTITY_TYPES.includes("safe_solution_train"));
  assert.ok(VRO_WATERFALL_ENTITY_TYPES.every(entity => waterfall.nativeEntityTypes.includes(entity)));
  assert.ok(VRO_SAFE_ENTITY_TYPES.every(entity => safe.nativeEntityTypes.includes(entity)));
  assert.equal(VRO_METHODOLOGY_PROFILES.safe.storageBindings.safe_strategic_theme, "strategic_themes");
  assert.equal(VRO_METHODOLOGY_PROFILES.safe.storageBindings.safe_portfolio, "portfolios");
  assert.equal(VRO_METHODOLOGY_PROFILES.safe.storageBindings.safe_feature, "features");
  assert.ok(VRO_ENTITIES.safe_portfolio_epic.fields.estimatedCost);
  assert.ok(VRO_ENTITIES.safe_portfolio_epic.fields.expectedOutcome);
  assert.ok(VRO_ENTITIES.safe_program_increment.fields.ipIterationStart);
  assert.ok(VRO_ENTITIES.safe_program_increment.fields.committedPoints);
  assert.ok(VRO_ENTITIES.safe_team.fields.techLead);
  assert.ok(VRO_ENTITIES.safe_story.fields.assignedTeam);
  assert.ok(VRO_METHODOLOGY_PROFILES.waterfall.referenceUrls.some(url => url.includes("pmi.org")));
  assert.ok(VRO_METHODOLOGY_PROFILES.safe.referenceUrls.some(url => url.includes("scaledagile.com")));
});

test("field metadata records ownership and protects sensitive updates", () => {
  assert.equal(VRO_ENTITIES.opportunity.fields.title.ownership, "source_authoritative");
  assert.equal(VRO_ENTITIES.opportunity.fields.valueMetrics.ownership, "shared_review");
  assert.equal(VRO_ENTITIES.project.fields.methodology.protected, true);
  assert.equal(VRO_ENTITIES.business_case.fields.npv.protected, true);
  assert.equal(requiresVroFieldReview("project", "methodology"), true);
  assert.equal(requiresVroFieldReview("business_case", "npv"), true);
  assert.equal(requiresVroFieldReview("project", "description"), false);
  assert.equal(requiresVroFieldReview("project", "unknownField"), false);

  for (const entityType of VRO_ENTITY_TYPES) {
    for (const metadata of Object.values(VRO_ENTITIES[entityType].fields)) {
      assert.ok(["vro_owned", "source_authoritative", "shared_review"].includes(metadata.ownership));
      assert.equal(typeof metadata.protected, "boolean");
    }
  }
});
