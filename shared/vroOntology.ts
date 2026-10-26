/**
 * Shared, methodology-neutral VRO ontology contract.
 *
 * This module describes canonical business entities and their relationships. It
 * intentionally does not translate methodology-specific constructs into one
 * another; profiles preserve those constructs in their native context.
 */

export const VRO_ONTOLOGY_VERSION = "1.0.0";

export const VRO_ENTITY_TYPES = [
  "opportunity",
  "business_case",
  "project",
  "use_case",
  "segment",
  "value_stream",
  "kpi",
] as const;

export type VroEntityType = (typeof VRO_ENTITY_TYPES)[number];

export type Cardinality = "one" | "many";

export interface CardinalityEnd {
  /** Minimum number of related records at this end. */
  min: 0 | 1;
  /** Maximum number of related records at this end. */
  max: Cardinality;
}

export interface VroRelationshipDefinition {
  predicate: string;
  subject: VroEntityType;
  object: VroEntityType;
  /** Cardinality from each subject record to matching object records. */
  subjectToObject: CardinalityEnd;
  /** Cardinality from each object record to matching subject records. */
  objectToSubject: CardinalityEnd;
  description: string;
}

export type FieldOwnership = "vro_owned" | "source_authoritative" | "shared_review";

export interface VroFieldMetadata {
  ownership: FieldOwnership;
  /** Protected fields require an explicit, authorized review to change. */
  protected: boolean;
}

export interface VroEntityDefinition {
  identity: {
    canonicalKey: string;
    sourceIdentity: readonly ["sourceSystem", "sourceRecordKey"];
    tenantScoped: true;
  };
  fields: Readonly<Record<string, VroFieldMetadata>>;
}

const vroOwned = (protectedField = false): VroFieldMetadata => ({
  ownership: "vro_owned",
  protected: protectedField,
});
const sourceOwned = (protectedField = false): VroFieldMetadata => ({
  ownership: "source_authoritative",
  protected: protectedField,
});
const sharedReview = (protectedField = false): VroFieldMetadata => ({
  ownership: "shared_review",
  protected: protectedField,
});

const identity = (canonicalKey: string): VroEntityDefinition["identity"] => ({
  canonicalKey,
  sourceIdentity: ["sourceSystem", "sourceRecordKey"],
  tenantScoped: true,
});

export const VRO_ENTITIES: Readonly<Record<VroEntityType, VroEntityDefinition>> = {
  opportunity: {
    identity: identity("opportunityId"),
    fields: {
      title: sourceOwned(),
      description: sourceOwned(),
      status: sourceOwned(true),
      requestedInvestment: sharedReview(true),
      indicativeAnnualValue: sharedReview(),
      valueMetrics: sharedReview(),
      businessSegmentId: sharedReview(),
      valueStreamId: sharedReview(),
      currency: sourceOwned(),
      baseline: sourceOwned(),
      unit: sourceOwned(),
      reportingPeriod: sourceOwned(),
    },
  },
  business_case: {
    identity: identity("businessCaseId"),
    fields: {
      title: sourceOwned(),
      description: sourceOwned(),
      status: sourceOwned(true),
      targetFinancialValue: sharedReview(true),
      requestedInvestment: sharedReview(true),
      npv: sharedReview(true),
      irr: sharedReview(true),
      paybackPeriodMonths: sharedReview(true),
      businessSegmentId: sharedReview(),
      valueStreamId: sharedReview(),
      opportunityId: sharedReview(),
      currency: sharedReview(true),
      baseline: sharedReview(true),
      unit: sourceOwned(),
      reportingPeriod: sourceOwned(),
      riskTier: sharedReview(),
    },
  },
  project: {
    identity: identity("projectId"),
    fields: {
      title: sourceOwned(),
      description: sourceOwned(),
      status: sourceOwned(true),
      methodology: sharedReview(true),
      projectType: sharedReview(),
      deliveryHealth: sharedReview(),
      progressPercent: sourceOwned(),
      startDate: sourceOwned(),
      endDate: sourceOwned(),
      businessCaseId: sharedReview(),
      businessSegmentId: sharedReview(),
      valueStreamId: sharedReview(),
      waterfallPhase: sourceOwned(),
      waterfallMilestone: sourceOwned(),
      wbsCode: sourceOwned(),
      artId: sourceOwned(),
      piId: sourceOwned(),
      featureId: sourceOwned(),
      storyId: sourceOwned(),
      currency: sourceOwned(),
      unit: sourceOwned(),
      reportingPeriod: sourceOwned(),
    },
  },
  use_case: {
    identity: identity("useCaseId"),
    fields: {
      title: sourceOwned(),
      description: sourceOwned(),
      status: sourceOwned(true),
      owner: sharedReview(),
      businessSegmentId: sharedReview(),
      valueStreamId: sharedReview(),
    },
  },
  segment: {
    identity: identity("segmentId"),
    fields: {
      title: sourceOwned(),
      description: sourceOwned(),
      operatingEntity: sourceOwned(),
      status: sourceOwned(true),
    },
  },
  value_stream: {
    identity: identity("valueStreamId"),
    fields: {
      title: sourceOwned(),
      description: sourceOwned(),
      status: sourceOwned(true),
      targetValue: sharedReview(),
      currentValue: sourceOwned(),
      unit: sourceOwned(),
      businessSegmentId: sharedReview(),
      currency: sourceOwned(),
      baseline: sourceOwned(),
      reportingPeriod: sourceOwned(),
    },
  },
  kpi: {
    identity: identity("kpiId"),
    fields: {
      title: sourceOwned(),
      description: sourceOwned(),
      status: sourceOwned(true),
      baseline: sourceOwned(),
      currentValue: sourceOwned(),
      targetValue: sharedReview(true),
      unit: sourceOwned(),
      direction: sourceOwned(),
      reportingPeriod: sourceOwned(),
      businessSegmentId: sharedReview(),
      currency: sourceOwned(),
    },
  },
};

const optionalOne = { min: 0, max: "one" } as const;
const zeroOrMany = { min: 0, max: "many" } as const;

export const VRO_RELATIONSHIPS: readonly VroRelationshipDefinition[] = [
  {
    predicate: "belongs_to_segment",
    subject: "opportunity",
    object: "segment",
    subjectToObject: optionalOne,
    objectToSubject: zeroOrMany,
    description: "Opportunity is associated with at most one business segment.",
  },
  {
    predicate: "aligns_to_value_stream",
    subject: "opportunity",
    object: "value_stream",
    subjectToObject: optionalOne,
    objectToSubject: zeroOrMany,
    description: "Opportunity is aligned to at most one value stream.",
  },
  {
    predicate: "arises_from_opportunity",
    subject: "business_case",
    object: "opportunity",
    subjectToObject: optionalOne,
    objectToSubject: zeroOrMany,
    description: "Business case may originate from one opportunity; an opportunity may inform multiple cases.",
  },
  {
    predicate: "belongs_to_segment",
    subject: "business_case",
    object: "segment",
    subjectToObject: optionalOne,
    objectToSubject: zeroOrMany,
    description: "Business case is associated with at most one business segment.",
  },
  {
    predicate: "aligns_to_value_stream",
    subject: "business_case",
    object: "value_stream",
    subjectToObject: optionalOne,
    objectToSubject: zeroOrMany,
    description: "Business case is aligned to at most one value stream.",
  },
  {
    predicate: "governed_by_business_case",
    subject: "project",
    object: "business_case",
    subjectToObject: optionalOne,
    objectToSubject: zeroOrMany,
    description: "Project may be governed by one business case; a case may govern multiple projects.",
  },
  {
    predicate: "belongs_to_segment",
    subject: "project",
    object: "segment",
    subjectToObject: optionalOne,
    objectToSubject: zeroOrMany,
    description: "Project is associated with at most one business segment.",
  },
  {
    predicate: "aligns_to_value_stream",
    subject: "project",
    object: "value_stream",
    subjectToObject: optionalOne,
    objectToSubject: zeroOrMany,
    description: "Project is aligned to at most one value stream.",
  },
  {
    predicate: "realized_by_project",
    subject: "use_case",
    object: "project",
    subjectToObject: zeroOrMany,
    objectToSubject: zeroOrMany,
    description: "A use case may be realized through multiple projects and a project may realize multiple use cases.",
  },
  {
    predicate: "belongs_to_segment",
    subject: "use_case",
    object: "segment",
    subjectToObject: optionalOne,
    objectToSubject: zeroOrMany,
    description: "Use case is associated with at most one business segment.",
  },
  {
    predicate: "aligns_to_value_stream",
    subject: "use_case",
    object: "value_stream",
    subjectToObject: optionalOne,
    objectToSubject: zeroOrMany,
    description: "Use case is aligned to at most one value stream.",
  },
  {
    predicate: "contains_value_stream",
    subject: "segment",
    object: "value_stream",
    subjectToObject: zeroOrMany,
    objectToSubject: optionalOne,
    description: "A segment may contain multiple value streams; each value stream belongs to at most one segment.",
  },
  {
    predicate: "measures_value_stream",
    subject: "kpi",
    object: "value_stream",
    subjectToObject: zeroOrMany,
    objectToSubject: zeroOrMany,
    description: "KPI may measure one or more value streams; a value stream may have multiple KPIs.",
  },
  {
    predicate: "measures_project",
    subject: "kpi",
    object: "project",
    subjectToObject: zeroOrMany,
    objectToSubject: zeroOrMany,
    description: "KPI may measure one or more projects; a project may be measured by multiple KPIs.",
  },
  {
    predicate: "measured_by_kpi",
    subject: "opportunity",
    object: "kpi",
    subjectToObject: zeroOrMany,
    objectToSubject: zeroOrMany,
    description: "Opportunity may be measured by multiple KPIs.",
  },
  {
    predicate: "measured_by_kpi",
    subject: "business_case",
    object: "kpi",
    subjectToObject: zeroOrMany,
    objectToSubject: zeroOrMany,
    description: "Business case may be measured by multiple KPIs.",
  },
  {
    predicate: "measured_by_kpi",
    subject: "project",
    object: "kpi",
    subjectToObject: zeroOrMany,
    objectToSubject: zeroOrMany,
    description: "Project may be measured by multiple KPIs.",
  },
  {
    predicate: "measured_by_kpi",
    subject: "use_case",
    object: "kpi",
    subjectToObject: zeroOrMany,
    objectToSubject: zeroOrMany,
    description: "Use case may be measured by multiple KPIs.",
  },
  {
    predicate: "tracks_use_case",
    subject: "kpi",
    object: "use_case",
    subjectToObject: zeroOrMany,
    objectToSubject: zeroOrMany,
    description: "KPI may track one or more use cases; a use case may be tracked by multiple KPIs.",
  },
  {
    predicate: "belongs_to_segment",
    subject: "kpi",
    object: "segment",
    subjectToObject: optionalOne,
    objectToSubject: zeroOrMany,
    description: "KPI is associated with at most one business segment.",
  },
] as const;

export interface VroRelationshipField {
  field: string;
  predicate: string;
  entityType: VroEntityType;
  label: string;
  multiple: boolean;
  sourceTypes: readonly VroEntityType[];
}

/** Shared source-field aliases used by both Monday and spreadsheet mapping. */
export const VRO_RELATIONSHIP_FIELDS: readonly VroRelationshipField[] = [
  {
    field: "business_segment_id",
    predicate: "belongs_to_segment",
    entityType: "segment",
    label: "Business segment",
    multiple: false,
    sourceTypes: ["opportunity", "business_case", "project", "use_case", "kpi"],
  },
  {
    field: "value_stream_id",
    predicate: "aligns_to_value_stream",
    entityType: "value_stream",
    label: "Value stream",
    multiple: false,
    sourceTypes: ["opportunity", "business_case", "project", "use_case"],
  },
  {
    field: "opportunity_id",
    predicate: "arises_from_opportunity",
    entityType: "opportunity",
    label: "Originating opportunity",
    multiple: false,
    sourceTypes: ["business_case"],
  },
  {
    field: "business_case_id",
    predicate: "governed_by_business_case",
    entityType: "business_case",
    label: "Business case",
    multiple: false,
    sourceTypes: ["project"],
  },
  {
    field: "kpi_ids",
    predicate: "measured_by_kpi",
    entityType: "kpi",
    label: "KPIs",
    multiple: true,
    sourceTypes: ["opportunity", "business_case", "project", "use_case"],
  },
];

export function findVroRelationshipField(sourceType: VroEntityType, field: string): VroRelationshipField | undefined {
  return VRO_RELATIONSHIP_FIELDS.find(relation => relation.field === field && relation.sourceTypes.includes(sourceType));
}

export type VroMethodology = "waterfall" | "safe";

export interface VroMethodologyProfile {
  label: string;
  /** Native constructs are descriptive vocabulary, not canonical entity aliases. */
  constructs: readonly string[];
  /** Native, profile-local relationships; these do not create canonical equivalences. */
  nativeRelationships: readonly {
    subject: string;
    predicate: string;
    object: string;
  }[];
  canonicalMappings: readonly [];
  notes: readonly string[];
}

export const VRO_METHODOLOGY_PROFILES: Readonly<Record<VroMethodology, VroMethodologyProfile>> = {
  waterfall: {
    label: "Waterfall",
    constructs: ["phase", "gate", "milestone", "deliverable", "work-breakdown-structure"],
    nativeRelationships: [
      { subject: "project", predicate: "has_phase", object: "phase" },
      { subject: "phase", predicate: "contains_gate", object: "gate" },
      { subject: "phase", predicate: "produces", object: "deliverable" },
      { subject: "phase", predicate: "has_milestone", object: "milestone" },
      { subject: "work-breakdown-structure", predicate: "decomposes_into", object: "deliverable" },
    ],
    canonicalMappings: [],
    notes: [
      "Preserve phase and gate as Waterfall constructs with their own identifiers and lifecycle.",
      "Do not infer equivalence between a Waterfall phase and a SAFe Program Increment.",
      "A department is an organizational unit, not a universal alias for a SAFe ART.",
    ],
  },
  safe: {
    label: "SAFe",
    constructs: ["portfolio", "value-stream", "ART", "program-increment", "team", "iteration", "feature", "story"],
    nativeRelationships: [
      { subject: "portfolio", predicate: "contains", object: "value-stream" },
      { subject: "value-stream", predicate: "organizes", object: "ART" },
      { subject: "ART", predicate: "plans_in", object: "program-increment" },
      { subject: "ART", predicate: "contains", object: "team" },
      { subject: "program-increment", predicate: "contains", object: "iteration" },
      { subject: "feature", predicate: "decomposes_into", object: "story" },
    ],
    canonicalMappings: [],
    notes: [
      "Preserve ARTs, Program Increments, teams, iterations, features, and stories as SAFe constructs.",
      "Do not infer equivalence between departments and ARTs or between Waterfall phases and Program Increments.",
    ],
  },
};

/** Look up a relationship only when both its predicate and typed endpoints match. */
export function findVroRelationship(
  predicate: string,
  subject: VroEntityType,
  object: VroEntityType,
): VroRelationshipDefinition | undefined {
  return VRO_RELATIONSHIPS.find((relationship) =>
    relationship.predicate === predicate &&
    relationship.subject === subject &&
    relationship.object === object,
  );
}

/** Field updates need explicit review when the contract marks the field protected. */
export function requiresVroFieldReview(entity: VroEntityType, field: string): boolean {
  return getVroFieldMetadata(entity, field)?.protected ?? false;
}

/** Source import names share the same governance metadata as canonical fields. */
const importFieldAliases: Readonly<Record<VroEntityType, Readonly<Record<string, string>>>> = {
  opportunity: {
    business_segment_id: "businessSegmentId",
    value_stream_id: "valueStreamId",
    requested_investment: "requestedInvestment",
    indicative_annual_value: "indicativeAnnualValue",
    value_metrics: "valueMetrics",
    baseline_value: "baseline",
    reporting_period: "reportingPeriod",
  },
  business_case: {
    business_segment_id: "businessSegmentId",
    value_stream_id: "valueStreamId",
    opportunity_id: "opportunityId",
    target_financial_value: "targetFinancialValue",
    requested_investment: "requestedInvestment",
    payback_period_months: "paybackPeriodMonths",
    baseline_value: "baseline",
    reporting_period: "reportingPeriod",
    risk_tier: "riskTier",
  },
  project: {
    business_segment_id: "businessSegmentId",
    value_stream_id: "valueStreamId",
    business_case_id: "businessCaseId",
    project_type: "projectType",
    delivery_health: "deliveryHealth",
    progress_percent: "progressPercent",
    start_date: "startDate",
    end_date: "endDate",
    waterfall_phase: "waterfallPhase",
    waterfall_milestone: "waterfallMilestone",
    wbs_code: "wbsCode",
    art_id: "artId",
    pi_id: "piId",
    feature_id: "featureId",
    story_id: "storyId",
    reporting_period: "reportingPeriod",
  },
  use_case: {
    business_segment_id: "businessSegmentId",
    value_stream_id: "valueStreamId",
  },
  segment: { operating_entity: "operatingEntity" },
  value_stream: {
    business_segment_id: "businessSegmentId",
    target_value: "targetValue",
    current_value: "currentValue",
    baseline_value: "baseline",
    reporting_period: "reportingPeriod",
  },
  kpi: {
    business_segment_id: "businessSegmentId",
    current_value: "currentValue",
    target_value: "targetValue",
    baseline_value: "baseline",
    reporting_period: "reportingPeriod",
  },
};

export function getVroFieldMetadata(entity: VroEntityType, field: string): VroFieldMetadata | undefined {
  return VRO_ENTITIES[entity].fields[canonicalVroField(entity, field)];
}

const numericFields = new Set([
  "requestedInvestment", "indicativeAnnualValue", "targetFinancialValue", "npv", "irr",
  "paybackPeriodMonths", "progressPercent", "targetValue", "currentValue", "baseline",
]);
const dateFields = new Set(["startDate", "endDate"]);

function canonicalVroField(entity: VroEntityType, field: string): string {
  return importFieldAliases[entity][field] || field;
}

/** Kind information is shared by Monday and spreadsheet column mapping. */
export function getVroFieldKind(
  entity: VroEntityType,
  field: string,
): "text" | "number" | "date" | undefined {
  const canonicalField = canonicalVroField(entity, field);
  if (!VRO_ENTITIES[entity].fields[canonicalField]) return undefined;
  if (numericFields.has(canonicalField)) return "number";
  if (dateFields.has(canonicalField)) return "date";
  return "text";
}
