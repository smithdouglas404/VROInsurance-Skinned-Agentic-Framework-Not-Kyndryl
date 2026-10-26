import test from "node:test";
import assert from "node:assert/strict";
import {
  VRO_ENTITIES,
  VRO_ENTITY_TYPES,
  VRO_METHODOLOGY_PROFILES,
  VRO_RELATIONSHIPS,
  findVroRelationship,
  requiresVroFieldReview,
} from "@shared/vroOntology";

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

test("relationships define typed endpoints and explicit directional cardinality", () => {
  const projectCase = findVroRelationship("governed_by_business_case", "project", "business_case");
  assert.ok(projectCase);
  assert.deepEqual(projectCase.subjectToObject, { min: 0, max: "one" });
  assert.deepEqual(projectCase.objectToSubject, { min: 0, max: "many" });
  assert.equal(findVroRelationship("governed_by_business_case", "opportunity", "business_case"), undefined);

  const contains = findVroRelationship("contains_value_stream", "segment", "value_stream");
  assert.ok(contains);
  assert.deepEqual(contains.subjectToObject, { min: 0, max: "many" });
  assert.deepEqual(contains.objectToSubject, { min: 0, max: "one" });

  for (const relationship of VRO_RELATIONSHIPS) {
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
  assert.ok(safe.constructs.includes("program-increment"));
  assert.ok(safe.constructs.includes("ART"));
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
