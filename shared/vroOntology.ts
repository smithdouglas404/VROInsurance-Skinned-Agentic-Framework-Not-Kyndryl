/**
 * Shared, methodology-neutral VRO ontology contract.
 *
 * This module describes canonical business entities and their relationships. It
 * intentionally does not translate methodology-specific constructs into one
 * another; profiles preserve those constructs in their native context.
 */

export const VRO_ONTOLOGY_VERSION = "2.0.0";

/** Entity types currently accepted by the legacy field-mapping/import helpers. */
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

/**
 * Complete canonical entity vocabulary. The smaller VRO_ENTITY_TYPES tuple is
 * intentionally retained for import/mapping consumers that have not adopted
 * the expanded contract yet.
 */
export const VRO_ONTOLOGY_ENTITY_TYPES = [
  ...VRO_ENTITY_TYPES,
  "objective",
  "okr",
  "kpi_definition",
  "kpi_observation",
  "target",
  "baseline",
  "benefit",
  "benefit_allocation",
  "evidence",
  "document",
  "decision",
  "source_record",
  "source_record_version",
  "mapping",
  "import_batch",
  "project_plan_version",
  "work_item",
  "milestone",
  "dependency",
  "risk",
  "issue",
  "deliverable",
  "review_request",
  "agent_run",
  "insight",
  "recommendation",
  "proposed_change",
  "scenario",
  "finance_input",
  "waterfall_phase",
  "waterfall_wbs_element",
  "waterfall_work_package",
  "waterfall_task",
  "waterfall_milestone",
  "waterfall_dependency",
  "waterfall_calendar",
  "waterfall_resource",
  "waterfall_cost",
  "waterfall_gate",
  "safe_portfolio",
  "safe_portfolio_epic",
  "safe_capability",
  "safe_feature",
  "safe_story",
  "safe_task",
  "safe_art",
  "safe_program_increment",
  "safe_iteration",
  "safe_team",
  "safe_objective",
  "safe_estimate",
  "safe_dependency",
] as const;

export type VroOntologyEntityType = (typeof VRO_ONTOLOGY_ENTITY_TYPES)[number];

export type Cardinality = "one" | "many";

export interface CardinalityEnd {
  /** Minimum number of related records at this end. */
  min: 0 | 1;
  /** Maximum number of related records at this end. */
  max: Cardinality;
}

export interface VroRelationshipDefinition {
  /** Contract version at which this typed relationship was defined. */
  version: string;
  predicate: string;
  subject: VroOntologyEntityType;
  object: VroOntologyEntityType;
  /** Cardinality from each subject record to matching object records. */
  subjectToObject: CardinalityEnd;
  /** Cardinality from each object record to matching subject records. */
  objectToSubject: CardinalityEnd;
  description: string;
  ownership: FieldOwnership;
  protected: boolean;
}

export type FieldOwnership = "vro_owned" | "source_authoritative" | "shared_review";

export interface VroFieldMetadata {
  ownership: FieldOwnership;
  /** Protected fields require an explicit, authorized review to change. */
  protected: boolean;
}

export interface VroEntityDefinition {
  identity: {
    /** VRO's canonical identity field; source identifiers are provenance only. */
    canonicalKey: string;
    /** Source references are retained as provenance and never define canonical identity. */
    sourceIdentity: readonly ["sourceSystem", "sourceRecordKey"];
    tenantScoped: true;
  };
  /** Canonical fields that must be present when creating this entity. */
  requiredFields: readonly string[];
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

export const VRO_ENTITIES: Readonly<Record<VroOntologyEntityType, VroEntityDefinition>> = {
  opportunity: {
    identity: identity("opportunityId"),
    requiredFields: ["title"],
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
    requiredFields: ["title"],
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
    requiredFields: ["title"],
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
    requiredFields: ["title"],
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
    requiredFields: ["title"],
    fields: {
      title: sourceOwned(),
      description: sourceOwned(),
      operatingEntity: sourceOwned(),
      status: sourceOwned(true),
    },
  },
  value_stream: {
    identity: identity("valueStreamId"),
    requiredFields: ["title"],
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
    requiredFields: ["title"],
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
  ...Object.fromEntries(
    Object.entries({
      objective: ["objectiveId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), owner: sharedReview() }],
      okr: ["okrId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), period: sourceOwned() }],
      kpi_definition: ["kpiDefinitionId", { title: sourceOwned(), description: sourceOwned(), unit: sourceOwned(), direction: sourceOwned(), formula: sourceOwned(), status: sourceOwned(true) }],
      kpi_observation: ["kpiObservationId", { observedValue: sourceOwned(), observedAt: sourceOwned(), reportingPeriod: sourceOwned(), unit: sourceOwned(), confidence: sharedReview() }],
      target: ["targetId", { value: sharedReview(true), unit: sourceOwned(), dueDate: sourceOwned(), status: sourceOwned() }],
      baseline: ["baselineId", { value: sourceOwned(), unit: sourceOwned(), capturedAt: sourceOwned(), reportingPeriod: sourceOwned() }],
      benefit: ["benefitId", { title: sourceOwned(), description: sourceOwned(), benefitType: sourceOwned(), status: sourceOwned(true), value: sharedReview(), currency: sourceOwned(), unit: sourceOwned(), reportingPeriod: sourceOwned() }],
      benefit_allocation: ["benefitAllocationId", { allocatedValue: sharedReview(), currency: sourceOwned(), unit: sourceOwned(), allocationPercent: sharedReview(), reportingPeriod: sourceOwned() }],
      evidence: ["evidenceId", { title: sourceOwned(), description: sourceOwned(), evidenceType: sourceOwned(), uri: sourceOwned(), capturedAt: sourceOwned(), status: sourceOwned() }],
      document: ["documentId", { title: sourceOwned(), description: sourceOwned(), uri: sourceOwned(), mimeType: sourceOwned(), version: sourceOwned(), status: sourceOwned() }],
      decision: ["decisionId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), decidedAt: sourceOwned(), rationale: sharedReview(true), owner: sharedReview() }],
      source_record: ["sourceRecordId", { sourceSystem: sourceOwned(), sourceRecordKey: sourceOwned(), sourceEntityType: sourceOwned(), canonicalEntityType: sourceOwned(), firstSeenAt: sourceOwned(), lastSeenAt: sourceOwned() }],
      source_record_version: ["sourceRecordVersionId", { sourceSystem: sourceOwned(), sourceRecordKey: sourceOwned(), sourceVersion: sourceOwned(), observedAt: sourceOwned(), payloadHash: sourceOwned(), payload: sourceOwned() }],
      mapping: ["mappingId", { title: sourceOwned(), sourceSystem: sourceOwned(), version: sourceOwned(), status: sourceOwned(true), mappingDefinition: sourceOwned() }],
      import_batch: ["importBatchId", { title: sourceOwned(), sourceSystem: sourceOwned(), status: sourceOwned(true), startedAt: sourceOwned(), completedAt: sourceOwned(), rowCount: sourceOwned() }],
      project_plan_version: ["projectPlanVersionId", { title: sourceOwned(), version: sourceOwned(), status: sourceOwned(true), capturedAt: sourceOwned(), sourcePlanVersion: sourceOwned(), changeSummary: sharedReview() }],
      work_item: ["workItemId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), workItemType: sourceOwned(), startDate: sourceOwned(), dueDate: sourceOwned(), percentComplete: sourceOwned(), estimate: sourceOwned(), unit: sourceOwned() }],
      milestone: ["milestoneId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), plannedDate: sourceOwned(), actualDate: sourceOwned(), baselineDate: sourceOwned() }],
      dependency: ["dependencyId", { title: sourceOwned(), dependencyType: sourceOwned(), status: sourceOwned(), lag: sourceOwned(), unit: sourceOwned() }],
      risk: ["riskId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), probability: sharedReview(), impact: sharedReview(), mitigation: sharedReview() }],
      issue: ["issueId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), severity: sourceOwned(), owner: sharedReview(), dueDate: sourceOwned() }],
      deliverable: ["deliverableId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), dueDate: sourceOwned(), acceptedAt: sourceOwned() }],
      review_request: ["reviewRequestId", { title: sourceOwned(), status: sourceOwned(true), requestedAt: sourceOwned(), reviewer: sharedReview(), decision: sharedReview() }],
      agent_run: ["agentRunId", { status: sourceOwned(), startedAt: sourceOwned(), completedAt: sourceOwned(), agent: sourceOwned(), inputReference: sourceOwned() }],
      insight: ["insightId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(), confidence: sharedReview(), generatedAt: sourceOwned() }],
      recommendation: ["recommendationId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(), rationale: sharedReview(), confidence: sharedReview() }],
      proposed_change: ["proposedChangeId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), proposedAt: sourceOwned(), approvalState: sharedReview(true) }],
      scenario: ["scenarioId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(), assumptions: sharedReview(), version: sourceOwned() }],
      finance_input: ["financeInputId", { title: sourceOwned(), value: sourceOwned(), currency: sourceOwned(), unit: sourceOwned(), reportingPeriod: sourceOwned(), assumption: sharedReview() }],
      waterfall_phase: ["waterfallPhaseId", { title: sourceOwned(), description: sourceOwned(), sequence: sourceOwned(), status: sourceOwned(true), startDate: sourceOwned(), endDate: sourceOwned() }],
      waterfall_wbs_element: ["waterfallWbsElementId", { title: sourceOwned(), wbsCode: sourceOwned(), level: sourceOwned(), description: sourceOwned() }],
      waterfall_work_package: ["waterfallWorkPackageId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), startDate: sourceOwned(), endDate: sourceOwned(), effort: sourceOwned(), unit: sourceOwned() }],
      waterfall_task: ["waterfallTaskId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), startDate: sourceOwned(), endDate: sourceOwned(), duration: sourceOwned(), unit: sourceOwned(), resourceId: sourceOwned(), cost: sourceOwned(), currency: sourceOwned() }],
      waterfall_milestone: ["waterfallMilestoneId", { title: sourceOwned(), status: sourceOwned(true), plannedDate: sourceOwned(), actualDate: sourceOwned(), baselineDate: sourceOwned() }],
      waterfall_dependency: ["waterfallDependencyId", { dependencyType: sourceOwned(), lag: sourceOwned(), unit: sourceOwned() }],
      waterfall_calendar: ["waterfallCalendarId", { title: sourceOwned(), timezone: sourceOwned(), workingDays: sourceOwned(), exceptions: sourceOwned() }],
      waterfall_resource: ["waterfallResourceId", { title: sourceOwned(), resourceType: sourceOwned(), availability: sourceOwned(), costRate: sourceOwned(), currency: sourceOwned(), unit: sourceOwned() }],
      waterfall_cost: ["waterfallCostId", { title: sourceOwned(), amount: sourceOwned(), currency: sourceOwned(), costType: sourceOwned(), reportingPeriod: sourceOwned() }],
      waterfall_gate: ["waterfallGateId", { title: sourceOwned(), status: sourceOwned(true), decisionDate: sourceOwned(), criteria: sourceOwned() }],
      safe_portfolio: ["safePortfolioId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true) }],
      safe_portfolio_epic: ["safePortfolioEpicId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), hypothesis: sharedReview(), leadingIndicators: sharedReview() }],
      safe_capability: ["safeCapabilityId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), enabler: sourceOwned() }],
      safe_feature: ["safeFeatureId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), acceptanceCriteria: sourceOwned(), benefitHypothesis: sharedReview() }],
      safe_story: ["safeStoryId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), acceptanceCriteria: sourceOwned(), estimate: sourceOwned() }],
      safe_task: ["safeTaskId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), estimate: sourceOwned(), unit: sourceOwned() }],
      safe_art: ["safeArtId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), cadence: sourceOwned() }],
      safe_program_increment: ["safeProgramIncrementId", { title: sourceOwned(), status: sourceOwned(true), startDate: sourceOwned(), endDate: sourceOwned(), objectiveSummary: sharedReview() }],
      safe_iteration: ["safeIterationId", { title: sourceOwned(), status: sourceOwned(true), startDate: sourceOwned(), endDate: sourceOwned(), sequence: sourceOwned() }],
      safe_team: ["safeTeamId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), capacity: sourceOwned(), unit: sourceOwned() }],
      safe_objective: ["safeObjectiveId", { title: sourceOwned(), description: sourceOwned(), objectiveType: sourceOwned(), businessValue: sharedReview(), status: sourceOwned() }],
      safe_estimate: ["safeEstimateId", { value: sourceOwned(), unit: sourceOwned(), estimateScale: sourceOwned(), confidence: sharedReview() }],
      safe_dependency: ["safeDependencyId", { dependencyType: sourceOwned(), status: sourceOwned(), description: sourceOwned() }],
    } as Record<string, [string, Record<string, VroFieldMetadata>]>).map(([type, [key, fields]]) => [
      type,
      {
        identity: identity(key),
        requiredFields: ["title"],
        fields: { title: sourceOwned(), ...fields, sourceSystem: sourceOwned(), sourceRecordKey: sourceOwned() },
      },
    ]),
  ) as unknown as Record<Exclude<VroOntologyEntityType, VroEntityType>, VroEntityDefinition>,
};

const optionalOne = { min: 0, max: "one" } as const;
const zeroOrMany = { min: 0, max: "many" } as const;

type VroRelationshipDraft = Omit<VroRelationshipDefinition, "version" | "ownership" | "protected">;
const relationshipDefinitions: readonly VroRelationshipDraft[] = [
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
];

const defineRelationship = (definition: VroRelationshipDraft): VroRelationshipDefinition => ({
  ...definition,
  version: VRO_ONTOLOGY_VERSION,
  ownership: "shared_review",
  protected: false,
});

const manyToMany = (
  predicate: string,
  subject: VroOntologyEntityType,
  object: VroOntologyEntityType,
  description: string,
): VroRelationshipDraft => ({
  predicate, subject, object, subjectToObject: zeroOrMany, objectToSubject: zeroOrMany, description,
});

const requiredToMany = (
  predicate: string,
  subject: VroOntologyEntityType,
  object: VroOntologyEntityType,
  description: string,
): VroRelationshipDraft => ({
  predicate, subject, object, subjectToObject: { min: 1, max: "one" }, objectToSubject: zeroOrMany, description,
});

const additionalRelationships: VroRelationshipDraft[] = [
  // Objectives, measurement definitions, observations, targets, and baselines.
  ...(["opportunity", "business_case", "project", "use_case", "value_stream"] as const)
    .map(subject => manyToMany("supports_objective", subject, "objective", `${subject} may support multiple objectives.`)),
  manyToMany("defines_okr", "objective", "okr", "An objective may be expressed through multiple OKRs."),
  manyToMany("has_kpi_definition", "objective", "kpi_definition", "An objective may be measured by KPI definitions."),
  requiredToMany("observes_kpi", "kpi_observation", "kpi_definition", "Each observation is for one KPI definition."),
  manyToMany("has_observation", "kpi_definition", "kpi_observation", "A KPI definition may have multiple observations."),
  manyToMany("has_target", "kpi_definition", "target", "A KPI definition may have multiple targets."),
  manyToMany("has_baseline", "kpi_definition", "baseline", "A KPI definition may have multiple baseline records."),
  manyToMany("has_kpi_definition", "value_stream", "kpi_definition", "A value stream may be measured by multiple KPI definitions."),
  manyToMany("has_kpi_definition", "project", "kpi_definition", "A project may be measured by multiple KPI definitions."),
  manyToMany("has_benefit", "business_case", "benefit", "A business case may describe multiple benefits."),
  manyToMany("has_benefit", "project", "benefit", "A project may realize multiple benefits."),
  requiredToMany("allocates_benefit", "benefit_allocation", "benefit", "Each benefit allocation applies to one benefit."),
  manyToMany("allocates_to", "benefit_allocation", "project", "A benefit allocation may be attributed to one or more projects."),
  manyToMany("has_evidence", "opportunity", "evidence", "An opportunity may have multiple evidence records."),
  manyToMany("has_evidence", "business_case", "evidence", "A business case may have multiple evidence records."),
  manyToMany("has_evidence", "project", "evidence", "A project may have multiple evidence records."),
  manyToMany("has_evidence", "decision", "evidence", "A decision may be supported by multiple evidence records."),
  manyToMany("documents", "project", "document", "A project may have multiple associated documents."),
  manyToMany("has_decision", "project", "decision", "A project may have multiple decisions."),
  ...VRO_ONTOLOGY_ENTITY_TYPES
    .filter((entityType): entityType is Exclude<VroOntologyEntityType, "source_record" | "source_record_version"> =>
      entityType !== "source_record" && entityType !== "source_record_version")
    .map(entityType => manyToMany(
      "has_source_record",
      entityType,
      "source_record",
      `${entityType} retains linked source records as provenance, not as canonical identity.`,
    )),
  manyToMany("has_version", "source_record", "source_record_version", "A source record may retain multiple source versions."),
  manyToMany("uses_mapping", "import_batch", "mapping", "An import batch may use a versioned mapping."),
  manyToMany("contains_import_batch", "source_record", "import_batch", "Source records may be traced to import batches."),
  manyToMany("has_plan_version", "project", "project_plan_version", "A project retains multiple plan versions."),
  manyToMany("contains_work_item", "project_plan_version", "work_item", "A plan version preserves its native work items."),
  manyToMany("contains_milestone", "project_plan_version", "milestone", "A plan version preserves its milestones."),
  manyToMany("depends_on", "work_item", "work_item", "Work items may have typed dependencies on other work items."),
  manyToMany("has_dependency", "project", "dependency", "A project may have multiple explicit dependencies."),
  manyToMany("has_risk", "project", "risk", "A project may have multiple risks."),
  manyToMany("has_issue", "project", "issue", "A project may have multiple issues."),
  manyToMany("produces_deliverable", "project", "deliverable", "A project may produce multiple deliverables."),
  manyToMany("requests_review", "project", "review_request", "A project may have multiple review requests."),
  manyToMany("has_agent_run", "project", "agent_run", "Agent runs may be associated with projects."),
  manyToMany("generated_insight", "agent_run", "insight", "An agent run may generate multiple insights."),
  manyToMany("generated_recommendation", "agent_run", "recommendation", "An agent run may generate multiple recommendations."),
  manyToMany("proposes_change", "recommendation", "proposed_change", "A recommendation may propose multiple changes."),
  manyToMany("evaluates_scenario", "finance_input", "scenario", "Finance inputs may be evaluated in multiple scenarios."),
  manyToMany("has_finance_input", "scenario", "finance_input", "A scenario may contain multiple finance inputs."),
  manyToMany("has_finance_input", "business_case", "finance_input", "A business case may preserve multiple finance inputs."),
  // Native Waterfall graph; never normalized to SAFe constructs.
  manyToMany("has_phase", "project", "waterfall_phase", "A Waterfall project preserves its native phases."),
  manyToMany("decomposes_into", "waterfall_wbs_element", "waterfall_wbs_element", "WBS elements retain their native hierarchy."),
  manyToMany("contains_wbs_element", "waterfall_phase", "waterfall_wbs_element", "A Waterfall phase may contain WBS elements."),
  manyToMany("contains_work_package", "waterfall_wbs_element", "waterfall_work_package", "WBS elements may contain work packages."),
  manyToMany("contains_task", "waterfall_work_package", "waterfall_task", "Work packages may contain native tasks."),
  manyToMany("has_milestone", "waterfall_phase", "waterfall_milestone", "Waterfall phases retain native milestones."),
  manyToMany("depends_on", "waterfall_task", "waterfall_task", "Waterfall tasks retain task dependencies."),
  manyToMany("has_dependency", "waterfall_task", "waterfall_dependency", "Waterfall tasks retain typed dependency records."),
  manyToMany("uses_calendar", "project", "waterfall_calendar", "Waterfall schedule calendars remain explicit."),
  manyToMany("assigned_resource", "waterfall_task", "waterfall_resource", "Waterfall tasks retain resource assignments."),
  manyToMany("has_cost", "waterfall_task", "waterfall_cost", "Waterfall tasks retain cost records."),
  manyToMany("contains_gate", "waterfall_phase", "waterfall_gate", "Waterfall phases retain their native governance gates."),
  // Native SAFe graph: portfolio, optional capabilities, ARTs, PI/iteration and team plans.
  manyToMany("contains_epic", "safe_portfolio", "safe_portfolio_epic", "SAFe portfolios may contain portfolio epics."),
  manyToMany("decomposes_into", "safe_portfolio_epic", "safe_capability", "A portfolio epic may optionally decompose into capabilities."),
  manyToMany("decomposes_into", "safe_capability", "safe_feature", "A capability may decompose into features."),
  manyToMany("decomposes_into", "safe_portfolio_epic", "safe_feature", "A portfolio epic may decompose directly into features."),
  manyToMany("decomposes_into", "safe_feature", "safe_story", "SAFe features decompose into stories."),
  manyToMany("decomposes_into", "safe_story", "safe_task", "SAFe stories decompose into tasks."),
  manyToMany("organizes", "safe_portfolio", "value_stream", "SAFe portfolios organize value streams."),
  manyToMany("has_art", "value_stream", "safe_art", "Value streams may organize multiple ARTs."),
  manyToMany("plans_in", "safe_art", "safe_program_increment", "ARTs plan in program increments."),
  manyToMany("contains_team", "safe_art", "safe_team", "ARTs contain teams."),
  manyToMany("contains_iteration", "safe_program_increment", "safe_iteration", "Program increments contain iterations."),
  manyToMany("works_in", "safe_team", "safe_iteration", "SAFe teams participate in native iterations."),
  manyToMany("assigned_to_team", "safe_story", "safe_team", "Stories may be assigned to SAFe teams."),
  manyToMany("planned_in", "safe_feature", "safe_program_increment", "Features may be planned in program increments."),
  manyToMany("has_objective", "safe_program_increment", "safe_objective", "Program increments retain PI objectives."),
  manyToMany("has_objective", "safe_team", "safe_objective", "Teams retain their objectives."),
  manyToMany("has_estimate", "safe_story", "safe_estimate", "Stories retain explicit estimates."),
  manyToMany("has_estimate", "safe_feature", "safe_estimate", "Features retain explicit estimates."),
  manyToMany("depends_on", "safe_feature", "safe_feature", "SAFe feature dependencies remain explicit."),
  manyToMany("has_dependency", "safe_feature", "safe_dependency", "SAFe features may reference typed dependencies."),
  manyToMany("has_evidence", "safe_feature", "evidence", "SAFe features may retain evidence."),
  manyToMany("has_evidence", "safe_story", "evidence", "SAFe stories may retain evidence."),
];

export const VRO_RELATIONSHIPS: readonly VroRelationshipDefinition[] = [
  ...relationshipDefinitions.map(defineRelationship),
  ...additionalRelationships.map(defineRelationship),
];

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
  /** Explicit native entity types, kept distinct from methodology-neutral types. */
  nativeEntityTypes: readonly VroOntologyEntityType[];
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
    constructs: [
      "phase", "work-breakdown-structure", "work-package", "task", "milestone",
      "dependency", "calendar", "resource", "cost", "gate", "deliverable",
    ],
    nativeEntityTypes: [
      "waterfall_phase", "waterfall_wbs_element", "waterfall_work_package", "waterfall_task",
      "waterfall_milestone", "waterfall_dependency", "waterfall_calendar", "waterfall_resource",
      "waterfall_cost", "waterfall_gate",
    ],
    nativeRelationships: [
      { subject: "project", predicate: "has_phase", object: "phase" },
      { subject: "phase", predicate: "contains_wbs_element", object: "work-breakdown-structure" },
      { subject: "work-breakdown-structure", predicate: "contains_work_package", object: "work-package" },
      { subject: "work-package", predicate: "contains_task", object: "task" },
      { subject: "phase", predicate: "contains_gate", object: "gate" },
      { subject: "phase", predicate: "has_milestone", object: "milestone" },
      { subject: "task", predicate: "depends_on", object: "task" },
      { subject: "project", predicate: "uses_calendar", object: "calendar" },
      { subject: "task", predicate: "assigned_resource", object: "resource" },
      { subject: "task", predicate: "has_cost", object: "cost" },
      { subject: "work-package", predicate: "produces", object: "deliverable" },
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
    constructs: [
      "portfolio", "portfolio-epic", "capability", "value-stream", "ART", "program-increment",
      "team", "iteration", "PI-objective", "feature", "story", "task", "estimate", "dependency", "evidence",
    ],
    nativeEntityTypes: [
      "safe_portfolio", "safe_portfolio_epic", "safe_capability", "safe_feature", "safe_story",
      "safe_task", "safe_art", "safe_program_increment", "safe_iteration", "safe_team",
      "safe_objective", "safe_estimate", "safe_dependency",
    ],
    nativeRelationships: [
      { subject: "portfolio", predicate: "contains_epic", object: "portfolio-epic" },
      { subject: "portfolio-epic", predicate: "optionally_decomposes_into", object: "capability" },
      { subject: "portfolio-epic", predicate: "decomposes_into", object: "feature" },
      { subject: "capability", predicate: "decomposes_into", object: "feature" },
      { subject: "portfolio", predicate: "organizes", object: "value-stream" },
      { subject: "value-stream", predicate: "organizes", object: "ART" },
      { subject: "ART", predicate: "plans_in", object: "program-increment" },
      { subject: "ART", predicate: "contains", object: "team" },
      { subject: "program-increment", predicate: "contains", object: "iteration" },
      { subject: "program-increment", predicate: "has_objective", object: "PI-objective" },
      { subject: "team", predicate: "has_objective", object: "PI-objective" },
      { subject: "feature", predicate: "planned_in", object: "program-increment" },
      { subject: "feature", predicate: "decomposes_into", object: "story" },
      { subject: "story", predicate: "decomposes_into", object: "task" },
      { subject: "story", predicate: "has_estimate", object: "estimate" },
      { subject: "feature", predicate: "depends_on", object: "feature" },
      { subject: "feature", predicate: "has_evidence", object: "evidence" },
      { subject: "story", predicate: "has_evidence", object: "evidence" },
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
  subject: VroOntologyEntityType,
  object: VroOntologyEntityType,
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
const importFieldAliases: Readonly<Partial<Record<VroOntologyEntityType, Readonly<Record<string, string>>>>> = {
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

export function getVroFieldMetadata(entity: VroOntologyEntityType, field: string): VroFieldMetadata | undefined {
  return VRO_ENTITIES[entity].fields[canonicalVroField(entity, field)];
}

const numericFields = new Set([
  "requestedInvestment", "indicativeAnnualValue", "targetFinancialValue", "npv", "irr",
  "paybackPeriodMonths", "progressPercent", "targetValue", "currentValue", "baseline",
  "value", "observedValue", "allocatedValue", "allocationPercent", "probability", "impact",
  "percentComplete", "estimate", "lag", "rowCount", "sequence", "level", "effort", "duration",
  "cost", "amount", "costRate", "availability", "capacity", "businessValue",
]);
const dateFields = new Set([
  "startDate", "endDate", "dueDate", "plannedDate", "actualDate", "baselineDate",
  "capturedAt", "observedAt", "decidedAt", "requestedAt", "startedAt", "completedAt",
  "generatedAt", "proposedAt", "decisionDate", "firstSeenAt", "lastSeenAt",
]);

function canonicalVroField(entity: VroOntologyEntityType, field: string): string {
  return importFieldAliases[entity]?.[field] || field;
}

/** Kind information is shared by Monday and spreadsheet column mapping. */
export function getVroFieldKind(
  entity: VroOntologyEntityType,
  field: string,
): "text" | "number" | "date" | undefined {
  const canonicalField = canonicalVroField(entity, field);
  if (!VRO_ENTITIES[entity].fields[canonicalField]) return undefined;
  if (numericFields.has(canonicalField)) return "number";
  if (dateFields.has(canonicalField)) return "date";
  return "text";
}
