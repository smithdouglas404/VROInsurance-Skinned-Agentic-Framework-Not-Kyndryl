/**
 * Shared, methodology-neutral VRO ontology contract.
 *
 * This module describes canonical business entities and their relationships. It
 * intentionally does not translate methodology-specific constructs into one
 * another; profiles preserve those constructs in their native context.
 */

export const VRO_ONTOLOGY_VERSION = "2.8.0";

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
  "mna_deal",
  "portfolio",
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
  "question",
  "duplicate_candidate",
  "agent_run",
  "insight",
  "recommendation",
  "proposed_change",
  "scenario",
  "finance_input",
  "waterfall_phase",
  "waterfall_project_charter",
  "waterfall_project_plan",
  "waterfall_management_product",
  "waterfall_product",
  "waterfall_requirement",
  "waterfall_baseline",
  "waterfall_change_request",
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
  "safe_strategic_theme",
  "safe_portfolio_epic",
  "safe_solution",
  "safe_solution_train",
  "safe_capability",
  "safe_feature",
  "safe_enabler",
  "safe_nonfunctional_requirement",
  "safe_story",
  "safe_task",
  "safe_art",
  "safe_program_increment",
  "safe_iteration",
  "safe_team",
  "safe_objective",
  "safe_estimate",
  "safe_dependency",
  "safe_risk",
] as const;

export type VroOntologyEntityType = (typeof VRO_ONTOLOGY_ENTITY_TYPES)[number];

/** Source adapters may map operating facts and plan nodes, but not fabricate agent-run or governance decisions. */
export const VRO_IMPORTABLE_ENTITY_TYPES = [
  ...VRO_ENTITY_TYPES,
  "portfolio",
  "objective", "okr", "kpi_definition", "kpi_observation", "target", "baseline", "benefit",
  "benefit_allocation", "evidence", "document", "decision", "project_plan_version", "work_item",
  "milestone", "dependency", "risk", "issue", "deliverable", "review_request",
  "waterfall_phase", "waterfall_project_charter", "waterfall_project_plan", "waterfall_management_product",
  "waterfall_product", "waterfall_requirement", "waterfall_baseline", "waterfall_change_request",
  "waterfall_wbs_element", "waterfall_work_package", "waterfall_task",
  "waterfall_milestone", "waterfall_dependency", "waterfall_calendar", "waterfall_resource",
  "waterfall_cost", "waterfall_gate", "safe_portfolio", "safe_portfolio_epic", "safe_capability",
  "safe_strategic_theme", "safe_solution", "safe_solution_train", "safe_feature", "safe_enabler",
  "safe_nonfunctional_requirement", "safe_story", "safe_task", "safe_art", "safe_program_increment",
  "safe_iteration", "safe_team", "safe_objective", "safe_estimate", "safe_dependency", "safe_risk",
] as const satisfies readonly VroOntologyEntityType[];
export type VroImportableEntityType = (typeof VRO_IMPORTABLE_ENTITY_TYPES)[number];

export const VRO_WATERFALL_ENTITY_TYPES = [
  "waterfall_phase", "waterfall_project_charter", "waterfall_project_plan", "waterfall_management_product",
  "waterfall_product", "waterfall_requirement", "waterfall_baseline", "waterfall_change_request",
  "waterfall_wbs_element", "waterfall_work_package", "waterfall_task",
  "waterfall_milestone", "waterfall_dependency", "waterfall_calendar", "waterfall_resource",
  "waterfall_cost", "waterfall_gate",
] as const satisfies readonly VroImportableEntityType[];
export const VRO_SAFE_ENTITY_TYPES = [
  "safe_portfolio", "safe_strategic_theme", "safe_portfolio_epic", "safe_solution", "safe_solution_train",
  "safe_capability", "safe_feature", "safe_enabler", "safe_nonfunctional_requirement",
  "safe_story", "safe_task", "safe_art", "safe_program_increment", "safe_iteration", "safe_team",
  "safe_objective", "safe_estimate", "safe_dependency", "safe_risk",
] as const satisfies readonly VroImportableEntityType[];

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
      businessSegment: sourceOwned(),
      opportunityType: sourceOwned(),
      lineOfBusiness: sourceOwned(),
      strategicOpportunity: sourceOwned(),
      regulatoryNature: sourceOwned(),
      submitterName: sourceOwned(),
      estimatedImplementationCost: sharedReview(true),
      indicativeRoi: sharedReview(),
      valueRealizationStatement: sharedReview(),
      agentFindings: sharedReview(),
      initialStrategicScore: sharedReview(),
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
      intendedOutcome: sharedReview(),
      sponsor: sharedReview(),
      businessOwner: sharedReview(),
      opportunityType: sourceOwned(),
      regulatoryNature: sourceOwned(),
      accountingType: sharedReview(),
      indicativeReturnEstimate: sharedReview(),
      valueRealizationStatement: sharedReview(),
      valueMetricIdeas: sharedReview(),
      scope: sharedReview(),
      alternatives: sharedReview(),
      dependencies: sharedReview(),
      risksAndMitigations: sharedReview(),
      regulatoryContext: sharedReview(),
      annualVolume: sharedReview(true),
      unitCost: sharedReview(true),
      expectedBenefitPct: sharedReview(true),
      annualOperatingCost: sharedReview(true),
      cashConversionPct: sharedReview(true),
      implementationCost: sharedReview(true),
      adoptionPct: sharedReview(true),
      containmentPct: sharedReview(true),
      handlingReductionPct: sharedReview(true),
      aiRunCostPerUnit: sharedReview(true),
      monthsToLaunch: sharedReview(true),
      financialPeriod: sharedReview(),
      measures: sharedReview(),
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
      divisionId: sourceOwned(),
      portfolioId: sourceOwned(),
      portfolioTheme: sourceOwned(),
      valueStreamId: sharedReview(),
      safeStage: sourceOwned(),
      artName: sourceOwned(),
      currentPi: sourceOwned(),
      totalPis: sourceOwned(),
      velocity: sourceOwned(),
      predictability: sourceOwned(),
      flowEfficiency: sourceOwned(),
      epicName: sourceOwned(),
      epicProgress: sourceOwned(),
      budgetSpent: sourceOwned(),
      budgetTotal: sourceOwned(),
      budgetUnit: sourceOwned(),
      okrObjective: sharedReview(),
      okrKeyResult: sharedReview(),
      okrProgress: sourceOwned(),
      timelineElapsed: sourceOwned(),
      timelineTotal: sourceOwned(),
      deliverablesDone: sourceOwned(),
      deliverablesTotal: sourceOwned(),
      nextMilestone: sourceOwned(),
      valueStatus: sharedReview(),
      strategicAlignment: sharedReview(),
      piTrend: sourceOwned(),
      trendData: sourceOwned(),
      keyOutcomes: sourceOwned(),
      scopeDelivered: sourceOwned(),
      scopeTotal: sourceOwned(),
      scopeUnit: sourceOwned(),
      waterfallPhase: sourceOwned(),
      waterfallMilestone: sourceOwned(),
      wbsCode: sourceOwned(),
      artId: sourceOwned(),
      teamId: sourceOwned(),
      epicId: sourceOwned(),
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
      type: sourceOwned(),
      customer: sourceOwned(),
      customerSegment: sourceOwned(),
      valueProposition: sourceOwned(),
      trigger: sourceOwned(),
      outcome: sourceOwned(),
      productsServices: sourceOwned(),
      flowSteps: sourceOwned(),
      leadTime: sourceOwned(),
      touchTime: sourceOwned(),
      throughput: sourceOwned(),
      fundingModel: sourceOwned(),
      owner: sharedReview(),
      externalSystem: sourceOwned(),
      externalId: sourceOwned(),
      externalUrl: sourceOwned(),
      lastSyncAt: sourceOwned(),
      syncStatus: sourceOwned(),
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
      portfolio: ["portfolioId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), owner: sharedReview() }],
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
      risk: ["riskId", {
        title: sourceOwned(), description: sourceOwned(), riskType: sourceOwned(), cause: sourceOwned(),
        status: sourceOwned(true), probability: sharedReview(), impact: sharedReview(), severity: sharedReview(),
        mitigation: sharedReview(), response: sharedReview(), responseOwner: sharedReview(), dueDate: sourceOwned(),
        residualProbability: sharedReview(), residualImpact: sharedReview(), exposure: sharedReview(),
      }],
      issue: ["issueId", {
        title: sourceOwned(), description: sourceOwned(), issueType: sourceOwned(), status: sourceOwned(true),
        severity: sourceOwned(), priority: sourceOwned(), owner: sharedReview(), dueDate: sourceOwned(),
        raisedAt: sourceOwned(), raisedBy: sourceOwned(), impact: sharedReview(), action: sharedReview(),
        resolution: sourceOwned(), resolvedAt: sourceOwned(),
      }],
      deliverable: ["deliverableId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), dueDate: sourceOwned(), acceptedAt: sourceOwned() }],
      review_request: ["reviewRequestId", { title: sourceOwned(), status: sourceOwned(true), requestedAt: sourceOwned(), reviewer: sharedReview(), decision: sharedReview() }],
      mna_deal: ["mnaDealId", { name: sourceOwned(), acquirer: sourceOwned(), target: sourceOwned(), transactionSide: sourceOwned(), stage: sourceOwned(), status: sourceOwned(), dataClassification: sourceOwned() }],
      agent_run: ["agentRunId", { status: sourceOwned(), startedAt: sourceOwned(), completedAt: sourceOwned(), agent: sourceOwned(), inputReference: sourceOwned(), summary: sourceOwned() }],
       question: ["questionId", { text: sourceOwned(), required: sourceOwned(), status: sourceOwned(), askedAt: sourceOwned(), answeredAt: sourceOwned(), answerFingerprint: sourceOwned(), sourceReferences: sourceOwned() }],
       duplicate_candidate: ["duplicateCandidateId", { candidateKey: sourceOwned(), kind: sourceOwned(), title: sourceOwned(), description: sourceOwned(), status: sourceOwned(), reviewState: sourceOwned(), vendorNames: sourceOwned(), sourceReferences: sourceOwned(), reviewedBy: sourceOwned(), reviewedAt: sourceOwned() }],
      insight: ["insightId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(), kind: sourceOwned(), severity: sourceOwned(), evidenceReferences: sourceOwned(), confidence: sharedReview(), generatedAt: sourceOwned() }],
      recommendation: ["recommendationId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(), rationale: sharedReview(), action: sourceOwned(), priority: sourceOwned(), ruleKey: sourceOwned(), evidenceReferences: sourceOwned(), confidence: sharedReview() }],
       proposed_change: ["proposedChangeId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), proposedAt: sourceOwned(), approvalState: sharedReview(true), sourceReferences: sourceOwned() }],
      scenario: ["scenarioId", { title: sourceOwned(), description: sourceOwned(), status: sourceOwned(), assumptions: sharedReview(), calculation: sourceOwned(), dataClassification: sourceOwned(), createdAt: sourceOwned(), version: sourceOwned() }],
      finance_input: ["financeInputId", { title: sourceOwned(), value: sourceOwned(), currency: sourceOwned(), unit: sourceOwned(), reportingPeriod: sourceOwned(), assumption: sharedReview() }],
      waterfall_project_charter: ["waterfallProjectCharterId", {
        projectPurpose: sourceOwned(), businessNeed: sourceOwned(), measurableObjectives: sourceOwned(),
        successCriteria: sourceOwned(), scopeSummary: sourceOwned(), highLevelRequirements: sourceOwned(),
        assumptions: sourceOwned(), constraints: sourceOwned(), highLevelRisks: sourceOwned(),
        authorizedBudget: sourceOwned(), currency: sourceOwned(), sponsor: sourceOwned(), projectManager: sourceOwned(),
        approvalStatus: sourceOwned(true), approvedAt: sourceOwned(), approvedBy: sourceOwned(),
      }],
      waterfall_project_plan: ["waterfallProjectPlanId", {
        planType: sourceOwned(), status: sourceOwned(true), version: sourceOwned(), owner: sharedReview(),
        scopeBaselineId: sourceOwned(), scheduleBaselineId: sourceOwned(), costBaselineId: sourceOwned(),
        deliveryApproach: sourceOwned(), governanceModel: sourceOwned(), riskApproach: sourceOwned(),
        qualityApproach: sourceOwned(), changeControlApproach: sourceOwned(), communicationApproach: sourceOwned(),
        resourceApproach: sourceOwned(), procurementApproach: sourceOwned(), stakeholderApproach: sourceOwned(),
        benefitsReviewPlan: sourceOwned(), tolerances: sourceOwned(), approvedAt: sourceOwned(), approvedBy: sourceOwned(),
      }],
      waterfall_management_product: ["waterfallManagementProductId", {
        productType: sourceOwned(), version: sourceOwned(), status: sourceOwned(true), owner: sharedReview(),
        approvalState: sharedReview(true), issueDate: sourceOwned(), dueDate: sourceOwned(), reviewDate: sourceOwned(),
        baselineRevision: sourceOwned(), sourceUri: sourceOwned(), purpose: sourceOwned(), content: sourceOwned(),
        approvedBy: sourceOwned(), approvedAt: sourceOwned(),
      }],
      waterfall_product: ["waterfallProductId", {
        productType: sourceOwned(), description: sourceOwned(), productOwner: sharedReview(), version: sourceOwned(),
        status: sourceOwned(true), acceptanceCriteria: sourceOwned(), qualityCriteria: sourceOwned(),
        qualityMethod: sourceOwned(), approvalState: sharedReview(true), approvedAt: sourceOwned(),
        dueDate: sourceOwned(), actualDeliveryDate: sourceOwned(),
      }],
      waterfall_requirement: ["waterfallRequirementId", {
        requirementType: sourceOwned(), description: sourceOwned(), priority: sourceOwned(), status: sourceOwned(true),
        source: sourceOwned(), owner: sharedReview(), acceptanceCriteria: sourceOwned(),
        verificationMethod: sourceOwned(), traceabilityKey: sourceOwned(), version: sourceOwned(),
        changeState: sourceOwned(),
      }],
      waterfall_baseline: ["waterfallBaselineId", {
        baselineType: sourceOwned(), version: sourceOwned(), status: sourceOwned(true), approvedAt: sourceOwned(),
        approvedBy: sourceOwned(), startDate: sourceOwned(), endDate: sourceOwned(), budget: sourceOwned(),
        currency: sourceOwned(), scopeReference: sourceOwned(), scheduleReference: sourceOwned(),
        costReference: sourceOwned(), changeReason: sourceOwned(),
      }],
      waterfall_change_request: ["waterfallChangeRequestId", {
        requestType: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), requestedBy: sourceOwned(),
        requestedAt: sourceOwned(), impactScope: sourceOwned(), impactScheduleDays: sourceOwned(),
        impactCost: sourceOwned(), currency: sourceOwned(), recommendation: sourceOwned(),
        decision: sourceOwned(), decidedAt: sourceOwned(), owner: sharedReview(), reason: sourceOwned(),
      }],
      waterfall_phase: ["waterfallPhaseId", {
        title: sourceOwned(), description: sourceOwned(), phaseType: sourceOwned(), sequence: sourceOwned(),
        status: sourceOwned(true), startDate: sourceOwned(), endDate: sourceOwned(), entryCriteria: sourceOwned(),
        exitCriteria: sourceOwned(), baselineId: sourceOwned(), stageManager: sharedReview(), approvalStatus: sourceOwned(),
      }],
      waterfall_wbs_element: ["waterfallWbsElementId", {
        title: sourceOwned(), wbsCode: sourceOwned(), parentCode: sourceOwned(), level: sourceOwned(),
        elementType: sourceOwned(), controlAccountCode: sourceOwned(), owner: sharedReview(), description: sourceOwned(),
        plannedStartDate: sourceOwned(), plannedEndDate: sourceOwned(), budgetCost: sourceOwned(),
        acceptanceCriteria: sourceOwned(),
      }],
      waterfall_work_package: ["waterfallWorkPackageId", {
        title: sourceOwned(), description: sourceOwned(), workPackageType: sourceOwned(), status: sourceOwned(true),
        startDate: sourceOwned(), endDate: sourceOwned(), effort: sourceOwned(), plannedHours: sourceOwned(),
        actualHours: sourceOwned(), unit: sourceOwned(), responsibleOwner: sharedReview(), controlAccountCode: sourceOwned(),
        budgetCost: sourceOwned(), acceptanceCriteria: sourceOwned(),
      }],
      waterfall_task: ["waterfallTaskId", {
        title: sourceOwned(), description: sourceOwned(), activityCode: sourceOwned(), taskType: sourceOwned(),
        status: sourceOwned(true), priority: sourceOwned(), startDate: sourceOwned(), endDate: sourceOwned(),
        actualStartDate: sourceOwned(), actualEndDate: sourceOwned(), duration: sourceOwned(), remainingDuration: sourceOwned(),
        totalFloat: sourceOwned(), unit: sourceOwned(), resourceId: sourceOwned(), calendarId: sourceOwned(),
        cost: sourceOwned(), currency: sourceOwned(), percentComplete: sourceOwned(),
      }],
      waterfall_milestone: ["waterfallMilestoneId", {
        title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), milestoneType: sourceOwned(),
        plannedDate: sourceOwned(), actualDate: sourceOwned(), baselineDate: sourceOwned(),
        owner: sharedReview(), acceptanceState: sourceOwned(),
      }],
      waterfall_dependency: ["waterfallDependencyId", {
        dependencyType: sourceOwned(), relationType: sourceOwned(), lag: sourceOwned(), unit: sourceOwned(),
        status: sourceOwned(), constraintType: sourceOwned(), predecessorId: sourceOwned(), successorId: sourceOwned(),
      }],
      waterfall_calendar: ["waterfallCalendarId", {
        title: sourceOwned(), timezone: sourceOwned(), workingDays: sourceOwned(), holidays: sourceOwned(),
        exceptions: sourceOwned(), hoursPerDay: sourceOwned(), startOfWeek: sourceOwned(),
      }],
      waterfall_resource: ["waterfallResourceId", {
        title: sourceOwned(), resourceType: sourceOwned(), role: sourceOwned(), skillSet: sourceOwned(),
        availability: sourceOwned(), costRate: sourceOwned(), currency: sourceOwned(), unit: sourceOwned(),
        calendarId: sourceOwned(), startDate: sourceOwned(), endDate: sourceOwned(), maxUnits: sourceOwned(),
      }],
      waterfall_cost: ["waterfallCostId", {
        title: sourceOwned(), amount: sourceOwned(), currency: sourceOwned(), costType: sourceOwned(),
        estimateClass: sourceOwned(), confidence: sourceOwned(), plannedAmount: sourceOwned(),
        actualAmount: sourceOwned(), forecastAmount: sourceOwned(), contingencyAmount: sourceOwned(),
        reportingPeriod: sourceOwned(),
      }],
      waterfall_gate: ["waterfallGateId", {
        title: sourceOwned(), gateType: sourceOwned(), status: sourceOwned(true), decisionDate: sourceOwned(),
        criteria: sourceOwned(), exitCriteria: sourceOwned(), decision: sourceOwned(),
        approver: sharedReview(), approvalEvidenceUri: sourceOwned(), tolerance: sourceOwned(),
      }],
      safe_strategic_theme: ["safeStrategicThemeId", {
        title: sourceOwned(), description: sourceOwned(), portfolioId: sourceOwned(), timeHorizon: sourceOwned(),
        budgetAllocation: sourceOwned(), status: sourceOwned(true), linkedOkrIds: sourceOwned(),
      }],
      safe_portfolio: ["safePortfolioId", {
        title: sourceOwned(), description: sourceOwned(), vision: sourceOwned(), status: sourceOwned(true),
        owner: sharedReview(), strategicThemes: sourceOwned(),
        budgetAllocation: sourceOwned(), budgetUnit: sourceOwned(), fiscalYear: sourceOwned(),
        leanBudgets: sourceOwned(), budgetGuardrails: sourceOwned(), portfolioKanbanStage: sourceOwned(),
        strategyReviewPeriod: sourceOwned(), externalSystem: sourceOwned(), externalId: sourceOwned(),
        externalUrl: sourceOwned(), lastSyncAt: sourceOwned(), syncStatus: sourceOwned(),
      }],
      safe_portfolio_epic: ["safePortfolioEpicId", {
        title: sourceOwned(), description: sourceOwned(), epicType: sourceOwned(), status: sourceOwned(true),
        hypothesis: sharedReview(), benefitHypothesis: sharedReview(), leadingIndicators: sharedReview(),
        expectedOutcome: sharedReview(), acceptanceCriteria: sourceOwned(), estimatedSize: sourceOwned(),
        mvp: sourceOwned(), wsjfScore: sourceOwned(),
        costOfDelay: sourceOwned(), jobSize: sourceOwned(), epicOwner: sharedReview(), owner: sharedReview(),
        portfolioKanbanStage: sourceOwned(), investmentReviewState: sourceOwned(), strategicTheme: sourceOwned(),
        businessValue: sharedReview(), estimatedCost: sourceOwned(), estimatedBenefit: sourceOwned(),
        budgetUnit: sourceOwned(), targetPi: sourceOwned(), actualPi: sourceOwned(), progress: sourceOwned(),
        startDate: sourceOwned(), endDate: sourceOwned(), valueStreamId: sourceOwned(),
        externalSystem: sourceOwned(), externalId: sourceOwned(), externalUrl: sourceOwned(),
        lastSyncAt: sourceOwned(), syncStatus: sourceOwned(),
      }],
      safe_solution: ["safeSolutionId", {
        title: sourceOwned(), description: sourceOwned(), solutionType: sourceOwned(), status: sourceOwned(true),
        vision: sourceOwned(), solutionContext: sourceOwned(), solutionIntent: sourceOwned(),
        solutionBoundary: sourceOwned(), customer: sourceOwned(), systemCount: sourceOwned(), owner: sharedReview(),
      }],
      safe_solution_train: ["safeSolutionTrainId", {
        title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), mission: sourceOwned(),
        solutionManager: sharedReview(), solutionArchitect: sharedReview(), trainEngineer: sharedReview(),
        cadence: sourceOwned(), capacity: sourceOwned(), unit: sourceOwned(), startDate: sourceOwned(), endDate: sourceOwned(),
      }],
      safe_capability: ["safeCapabilityId", {
        title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), type: sourceOwned(),
        acceptanceCriteria: sourceOwned(), benefitHypothesis: sharedReview(),
        storyPoints: sourceOwned(), completedPoints: sourceOwned(), wsjfScore: sourceOwned(), targetPi: sourceOwned(),
        costOfDelay: sourceOwned(), jobSize: sourceOwned(),
        nonfunctionalRequirements: sourceOwned(), solutionIntent: sourceOwned(), owner: sharedReview(),
        epicId: sourceOwned(), valueStreamId: sourceOwned(), externalSystem: sourceOwned(), externalId: sourceOwned(),
        externalUrl: sourceOwned(), lastSyncAt: sourceOwned(), syncStatus: sourceOwned(),
      }],
      safe_feature: ["safeFeatureId", {
        title: sourceOwned(), description: sourceOwned(), featureType: sourceOwned(), status: sourceOwned(true),
        projectId: sourceOwned(), acceptanceCriteria: sourceOwned(), benefitHypothesis: sharedReview(), owner: sharedReview(),
        storyPoints: sourceOwned(), completedPoints: sourceOwned(), priority: sourceOwned(), targetPi: sourceOwned(),
        wsjfScore: sourceOwned(), costOfDelay: sourceOwned(), jobSize: sourceOwned(),
        businessValue: sharedReview(), nonfunctionalRequirements: sourceOwned(), plannedStartDate: sourceOwned(), plannedEndDate: sourceOwned(),
      }],
      safe_enabler: ["safeEnablerId", {
        title: sourceOwned(), description: sourceOwned(), enablerType: sourceOwned(), status: sourceOwned(true),
        owner: sharedReview(), acceptanceCriteria: sourceOwned(), weightedShortestJobFirst: sourceOwned(),
        costOfDelay: sourceOwned(), jobSize: sourceOwned(), targetProgramIncrement: sourceOwned(),
        outcome: sourceOwned(), businessValue: sharedReview(),
      }],
      safe_nonfunctional_requirement: ["safeNonfunctionalRequirementId", {
        title: sourceOwned(), description: sourceOwned(), requirementType: sourceOwned(), statement: sourceOwned(),
        metric: sourceOwned(), targetValue: sourceOwned(), unit: sourceOwned(), priority: sourceOwned(),
        status: sourceOwned(true), verificationMethod: sourceOwned(), scope: sourceOwned(),
      }],
      safe_story: ["safeStoryId", {
        title: sourceOwned(), description: sourceOwned(), storyType: sourceOwned(), status: sourceOwned(true),
        projectId: sourceOwned(), featureId: sourceOwned(), acceptanceCriteria: sourceOwned(),
        estimate: sourceOwned(), storyPoints: sourceOwned(), sprint: sourceOwned(), assignedTeam: sourceOwned(),
        priority: sourceOwned(), assignee: sharedReview(), definitionOfReady: sourceOwned(),
        definitionOfDone: sourceOwned(), businessValue: sharedReview(), remainingWork: sourceOwned(), dueDate: sourceOwned(),
      }],
      safe_task: ["safeTaskId", {
        title: sourceOwned(), description: sourceOwned(), taskType: sourceOwned(), status: sourceOwned(true),
        projectId: sourceOwned(), featureId: sourceOwned(), storyId: sourceOwned(), estimate: sourceOwned(),
        effortHours: sourceOwned(), unit: sourceOwned(), assignee: sharedReview(), skills: sourceOwned(),
        priority: sourceOwned(), startDate: sourceOwned(),
        endDate: sourceOwned(), remainingWork: sourceOwned(), percentComplete: sourceOwned(),
      }],
      safe_art: ["safeArtId", {
        title: sourceOwned(), description: sourceOwned(), status: sourceOwned(true), mission: sourceOwned(),
        piCadence: sourceOwned(), releaseTrainEngineer: sharedReview(), productManager: sharedReview(),
        systemArchitect: sharedReview(), piLengthWeeks: sourceOwned(), teamCount: sourceOwned(),
        velocity: sourceOwned(), predictability: sourceOwned(), timezone: sourceOwned(),
        releasePolicy: sourceOwned(), trainStartDate: sourceOwned(), trainEndDate: sourceOwned(),
        valueStreamId: sourceOwned(), portfolioId: sourceOwned(), externalSystem: sourceOwned(), externalId: sourceOwned(),
        externalUrl: sourceOwned(), lastSyncAt: sourceOwned(), syncStatus: sourceOwned(),
      }],
      safe_program_increment: ["safeProgramIncrementId", {
        title: sourceOwned(), piNumber: sourceOwned(), status: sourceOwned(true), startDate: sourceOwned(),
        endDate: sourceOwned(), confidenceVote: sourceOwned(),
        predictabilityMeasure: sourceOwned(), capacity: sourceOwned(), cadence: sourceOwned(),
        piPlanningDate: sourceOwned(), inspectAndAdaptDate: sourceOwned(),
        ipIterationStart: sourceOwned(), ipIterationEnd: sourceOwned(), objectives: sourceOwned(),
        committedPoints: sourceOwned(), deliveredPoints: sourceOwned(), predictability: sourceOwned(),
        businessValue: sourceOwned(), artId: sourceOwned(), externalSystem: sourceOwned(), externalId: sourceOwned(),
        externalUrl: sourceOwned(), lastSyncAt: sourceOwned(), syncStatus: sourceOwned(),
      }],
      safe_iteration: ["safeIterationId", {
        title: sourceOwned(), iterationType: sourceOwned(), status: sourceOwned(true), startDate: sourceOwned(),
        endDate: sourceOwned(), sequence: sourceOwned(),
        plannedCapacity: sourceOwned(), velocity: sourceOwned(), workingDays: sourceOwned(),
        sprintNumber: sourceOwned(), goal: sourceOwned(), plannedPoints: sourceOwned(),
        completedPoints: sourceOwned(), programIncrementId: sourceOwned(), teamId: sourceOwned(),
        externalSystem: sourceOwned(), externalId: sourceOwned(), externalUrl: sourceOwned(),
        lastSyncAt: sourceOwned(), syncStatus: sourceOwned(),
      }],
      safe_team: ["safeTeamId", {
        title: sourceOwned(), description: sourceOwned(), teamType: sourceOwned(), status: sourceOwned(true),
        mission: sourceOwned(), productOwner: sharedReview(), scrumMaster: sharedReview(),
        teamCoach: sharedReview(), techLead: sharedReview(), capacity: sourceOwned(), velocity: sourceOwned(), unit: sourceOwned(),
        memberCount: sourceOwned(), sprintLength: sourceOwned(), skills: sourceOwned(),
        timeZone: sourceOwned(), domain: sourceOwned(), artId: sourceOwned(),
        externalSystem: sourceOwned(), externalId: sourceOwned(), externalUrl: sourceOwned(),
        lastSyncAt: sourceOwned(), syncStatus: sourceOwned(),
      }],
      safe_objective: ["safeObjectiveId", {
        title: sourceOwned(), description: sourceOwned(), objectiveType: sourceOwned(),
        businessValue: sharedReview(), commitmentStatus: sourceOwned(), confidence: sharedReview(),
        actualBusinessValue: sourceOwned(), owner: sharedReview(), status: sourceOwned(),
        acceptanceCriteria: sourceOwned(),
      }],
      safe_estimate: ["safeEstimateId", {
        title: sourceOwned(), value: sourceOwned(), unit: sourceOwned(), estimateScale: sourceOwned(),
        estimateType: sourceOwned(), confidence: sharedReview(), source: sourceOwned(), dimension: sourceOwned(),
      }],
      safe_dependency: ["safeDependencyId", {
        title: sourceOwned(), dependencyType: sourceOwned(), status: sourceOwned(), description: sourceOwned(),
        owner: sharedReview(), dueDate: sourceOwned(), blocking: sourceOwned(), sourceFeatureId: sourceOwned(),
        targetFeatureId: sourceOwned(),
      }],
      safe_risk: ["safeRiskId", {
        title: sourceOwned(), description: sourceOwned(), riskType: sourceOwned(), status: sourceOwned(true),
        probability: sourceOwned(), impact: sourceOwned(), response: sourceOwned(), owner: sharedReview(),
        dueDate: sourceOwned(), roamState: sourceOwned(), plannedResolution: sourceOwned(),
      }],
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
  // Portfolios group canonical projects and value streams without conflating SAFe portfolios.
  ...(["opportunity", "business_case", "project"] as const).map(subject => ({
    predicate: "belongs_to_portfolio",
    subject,
    object: "portfolio" as const,
    subjectToObject: optionalOne,
    objectToSubject: zeroOrMany,
    description: `${subject} may belong to one VRO portfolio.`,
  })),
  manyToMany("contains_value_stream", "portfolio", "value_stream", "A VRO portfolio may organize multiple value streams."),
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
  manyToMany("has_agent_run", "opportunity", "agent_run", "Agent runs may be associated with opportunities."),
  manyToMany("has_agent_run", "business_case", "agent_run", "Agent runs may be associated with business cases."),
  manyToMany("has_agent_run", "mna_deal", "agent_run", "M&A deal reviews retain their originating agent runs."),
  manyToMany("generated_insight", "agent_run", "insight", "An agent run may generate multiple insights."),
  manyToMany("generated_recommendation", "agent_run", "recommendation", "An agent run may generate multiple recommendations."),
  manyToMany("generated_change", "agent_run", "proposed_change", "An agent run may generate multiple unapproved proposed changes."),
  manyToMany("asks_question", "agent_run", "question", "An agent run may ask multiple review questions."),
  manyToMany("identified_duplicate_candidate", "agent_run", "duplicate_candidate", "An agent run may identify duplicate candidates that require human review."),
  manyToMany("has_duplicate_candidate", "mna_deal", "duplicate_candidate", "M&A deals may retain unconfirmed duplicate candidates."),
  manyToMany("has_scenario", "mna_deal", "scenario", "M&A deals may retain versioned valuation scenarios."),
  manyToMany("has_question", "opportunity", "question", "An opportunity may retain multiple discovery questions."),
  manyToMany("has_question", "business_case", "question", "A business case may retain multiple discovery questions."),
  manyToMany("proposes_change", "recommendation", "proposed_change", "A recommendation may propose multiple changes."),
  manyToMany("evaluates_scenario", "finance_input", "scenario", "Finance inputs may be evaluated in multiple scenarios."),
  manyToMany("has_finance_input", "scenario", "finance_input", "A scenario may contain multiple finance inputs."),
  manyToMany("has_finance_input", "business_case", "finance_input", "A business case may preserve multiple finance inputs."),
  // Native Waterfall graph; never normalized to SAFe constructs.
  manyToMany("has_charter", "project", "waterfall_project_charter", "A Waterfall project retains its authorizing charter."),
  manyToMany("has_project_plan", "project", "waterfall_project_plan", "A Waterfall project retains its project or initiation plan."),
  manyToMany("has_management_product", "project", "waterfall_management_product", "A Waterfall project retains PRINCE2 and PMI management products."),
  manyToMany("has_baseline", "project", "waterfall_baseline", "A Waterfall project retains approved scope, schedule, and cost baselines."),
  manyToMany("has_product", "project", "waterfall_product", "A Waterfall project retains planned and accepted products."),
  manyToMany("has_requirement", "project", "waterfall_requirement", "A Waterfall project retains requirements and traceability."),
  manyToMany("has_change_request", "project", "waterfall_change_request", "A Waterfall project retains controlled change requests."),
  manyToMany("has_risk", "project", "risk", "A Waterfall project retains its risk register entries."),
  manyToMany("has_issue", "project", "issue", "A Waterfall project retains its issue register entries."),
  manyToMany("has_decision", "project", "decision", "A Waterfall project retains governance decisions."),
  manyToMany("has_phase", "project", "waterfall_phase", "A Waterfall project preserves its native phases."),
  manyToMany("sets_baseline", "waterfall_project_plan", "waterfall_baseline", "A project or stage plan references its approved baselines."),
  manyToMany("contains_management_product", "waterfall_project_plan", "waterfall_management_product", "A project plan may link its controlled management products."),
  manyToMany("decomposes_into", "waterfall_wbs_element", "waterfall_wbs_element", "WBS elements retain their native hierarchy."),
  manyToMany("contains_wbs_element", "waterfall_phase", "waterfall_wbs_element", "A Waterfall phase may contain WBS elements."),
  manyToMany("contains_wbs_element", "project", "waterfall_wbs_element", "A project may retain its WBS independently of phase grouping."),
  manyToMany("contains_work_package", "waterfall_wbs_element", "waterfall_work_package", "WBS elements may contain work packages."),
  manyToMany("contains_task", "waterfall_work_package", "waterfall_task", "Work packages may contain native tasks."),
  manyToMany("produces", "waterfall_work_package", "waterfall_product", "A work package produces one or more controlled products."),
  manyToMany("satisfies", "waterfall_product", "waterfall_requirement", "A product may satisfy one or more traceable requirements."),
  manyToMany("has_milestone", "waterfall_phase", "waterfall_milestone", "Waterfall phases retain native milestones."),
  manyToMany("depends_on", "waterfall_task", "waterfall_task", "Waterfall tasks retain task dependencies."),
  manyToMany("has_dependency", "waterfall_task", "waterfall_dependency", "Waterfall tasks retain typed dependency records."),
  manyToMany("uses_calendar", "project", "waterfall_calendar", "Waterfall schedule calendars remain explicit."),
  manyToMany("assigned_resource", "waterfall_task", "waterfall_resource", "Waterfall tasks retain resource assignments."),
  manyToMany("has_cost", "waterfall_task", "waterfall_cost", "Waterfall tasks retain cost records."),
  manyToMany("contains_gate", "waterfall_phase", "waterfall_gate", "Waterfall phases retain their native governance gates."),
  manyToMany("has_evidence", "waterfall_product", "evidence", "Waterfall products may retain quality and acceptance evidence."),
  manyToMany("has_decision", "waterfall_change_request", "decision", "A change request retains its formal decision record."),
  // Native SAFe graph: portfolio, optional capabilities, ARTs, PI/iteration and team plans.
  manyToMany("contains_strategic_theme", "safe_portfolio", "safe_strategic_theme", "Portfolios are guided by explicit strategic themes."),
  manyToMany("aligns_to_okr", "safe_strategic_theme", "okr", "Strategic themes retain their linked enterprise or segment OKRs."),
  manyToMany("contains_epic", "safe_portfolio", "safe_portfolio_epic", "SAFe portfolios may contain portfolio epics."),
  manyToMany("belongs_to_portfolio", "project", "safe_portfolio", "Projects retain their existing SAFe portfolio association."),
  manyToMany("belongs_to_art", "project", "safe_art", "Projects retain their existing ART association."),
  manyToMany("assigned_to_team", "project", "safe_team", "Projects may retain their existing team association."),
  manyToMany("supports_epic", "project", "safe_portfolio_epic", "Projects preserve their existing portfolio epic link."),
  manyToMany("planned_in", "project", "safe_program_increment", "Projects may retain their target or actual Program Increment."),
  manyToMany("contains_feature", "project", "safe_feature", "Projects retain their SAFe feature records."),
  manyToMany("contains_story", "project", "safe_story", "Projects retain their SAFe story records."),
  manyToMany("contains_solution", "safe_portfolio", "safe_solution", "A SAFe portfolio may govern multiple solutions."),
  manyToMany("supports_solution", "safe_solution_train", "safe_solution", "A Solution Train contributes to a defined solution."),
  manyToMany("contains_solution_train", "safe_solution", "safe_solution_train", "Solutions may be delivered by Solution Trains."),
  manyToMany("contains_art", "safe_solution_train", "safe_art", "A Solution Train coordinates multiple ARTs."),
  manyToMany("supports_solution", "safe_capability", "safe_solution", "Capabilities are defined in a solution context."),
  manyToMany("decomposes_into", "safe_portfolio_epic", "safe_capability", "A portfolio epic may optionally decompose into capabilities."),
  manyToMany("aligns_to_value_stream", "safe_portfolio_epic", "value_stream", "Portfolio epics may be aligned to an owning value stream."),
  manyToMany("decomposes_into", "safe_capability", "safe_feature", "A capability may decompose into features."),
  manyToMany("aligns_to_value_stream", "safe_capability", "value_stream", "Capabilities may be aligned to a value stream."),
  manyToMany("decomposes_into", "safe_portfolio_epic", "safe_feature", "A portfolio epic may decompose directly into features."),
  manyToMany("has_enabler", "safe_capability", "safe_enabler", "Capabilities may be enabled by architecture, infrastructure, exploration, or compliance work."),
  manyToMany("has_enabler", "safe_feature", "safe_enabler", "Features may be enabled by explicit SAFe enabler work."),
  manyToMany("constrained_by", "safe_solution", "safe_nonfunctional_requirement", "Solution-level NFRs constrain solution design and delivery."),
  manyToMany("constrained_by", "safe_feature", "safe_nonfunctional_requirement", "Features may be constrained by explicit NFRs."),
  manyToMany("decomposes_into", "safe_feature", "safe_story", "SAFe features decompose into stories."),
  manyToMany("decomposes_into", "safe_story", "safe_task", "SAFe stories decompose into tasks."),
  manyToMany("organizes", "safe_portfolio", "value_stream", "SAFe portfolios organize value streams."),
  manyToMany("delivers", "value_stream", "safe_solution", "A value stream delivers one or more solutions."),
  manyToMany("has_art", "value_stream", "safe_art", "Value streams may organize multiple ARTs."),
  manyToMany("belongs_to_portfolio", "safe_art", "safe_portfolio", "ARTs retain their portfolio association."),
  manyToMany("plans_in", "safe_art", "safe_program_increment", "ARTs plan in program increments."),
  manyToMany("contains_team", "safe_art", "safe_team", "ARTs contain teams."),
  manyToMany("contains_iteration", "safe_program_increment", "safe_iteration", "Program increments contain iterations."),
  manyToMany("works_in", "safe_team", "safe_iteration", "SAFe teams participate in native iterations."),
  manyToMany("planned_in", "safe_story", "safe_iteration", "Stories are planned into a team iteration."),
  manyToMany("planned_in", "safe_task", "safe_iteration", "Tasks may be planned into a team iteration."),
  manyToMany("assigned_to_team", "safe_story", "safe_team", "Stories may be assigned to SAFe teams."),
  manyToMany("assigned_to_team", "safe_task", "safe_team", "Tasks may be assigned to SAFe teams."),
  manyToMany("belongs_to_project", "safe_feature", "project", "SAFe features retain the project anchor used by the existing application model."),
  manyToMany("belongs_to_project", "safe_story", "project", "SAFe stories retain their project anchor."),
  manyToMany("belongs_to_project", "safe_task", "project", "SAFe tasks retain their project anchor."),
  manyToMany("implements_feature", "safe_story", "safe_feature", "Stories are linked to their parent feature."),
  manyToMany("implements_story", "safe_task", "safe_story", "Tasks are linked to the story they implement."),
  manyToMany("supports_feature", "safe_task", "safe_feature", "Tasks may preserve the feature link used by the existing application model."),
  manyToMany("planned_in", "safe_feature", "safe_program_increment", "Features may be planned in program increments."),
  manyToMany("has_objective", "safe_art", "safe_objective", "ARTs retain their PI-level objectives."),
  manyToMany("has_objective", "safe_solution_train", "safe_objective", "Solution Trains retain solution-level objectives."),
  manyToMany("has_objective", "safe_program_increment", "safe_objective", "Program increments retain PI objectives."),
  manyToMany("has_objective", "safe_team", "safe_objective", "Teams retain their objectives."),
  manyToMany("supports_objective", "safe_feature", "safe_objective", "Features may contribute to a PI objective."),
  manyToMany("has_estimate", "safe_story", "safe_estimate", "Stories retain explicit estimates."),
  manyToMany("has_estimate", "safe_task", "safe_estimate", "Tasks retain explicit estimates when the team tracks them."),
  manyToMany("has_estimate", "safe_feature", "safe_estimate", "Features retain explicit estimates."),
  manyToMany("depends_on", "safe_feature", "safe_feature", "SAFe feature dependencies remain explicit."),
  manyToMany("has_dependency", "safe_feature", "safe_dependency", "SAFe features may reference typed dependencies."),
  manyToMany("has_dependency", "safe_story", "safe_dependency", "SAFe stories may reference typed dependencies."),
  manyToMany("has_risk", "safe_program_increment", "safe_risk", "PI planning retains ROAM and delivery risks."),
  manyToMany("has_risk", "safe_feature", "safe_risk", "Features may retain risks affecting delivery."),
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

export interface VroOntologyRelationshipField {
  field: string;
  predicate: string;
  entityType: VroOntologyEntityType;
  label: string;
  multiple: boolean;
  sourceTypes: readonly VroOntologyEntityType[];
}

/** Stable source-column aliases for every typed ontology relationship, including native plan trees. */
export function listVroOntologyRelationshipFields(sourceType: VroOntologyEntityType): VroOntologyRelationshipField[] {
  const fields = new Map<string, VroOntologyRelationshipField>();
  const importableTargets = new Set<VroOntologyEntityType>(VRO_IMPORTABLE_ENTITY_TYPES);
  for (const relation of VRO_RELATIONSHIPS.filter(item =>
    item.subject === sourceType && importableTargets.has(item.object))) {
    const field = `rel_${relation.subject}_${relation.predicate}_${relation.object}`;
    fields.set(field, {
      field,
      predicate: relation.predicate,
      entityType: relation.object,
      label: `${relation.object.replaceAll("_", " ")} · ${relation.predicate.replaceAll("_", " ")}`,
      multiple: relation.subjectToObject.max === "many",
      sourceTypes: [sourceType],
    });
  }
  return [...fields.values()].sort((a, b) => a.field.localeCompare(b.field));
}

export function findVroOntologyRelationshipField(
  sourceType: VroOntologyEntityType,
  field: string,
): VroOntologyRelationshipField | undefined {
  return listVroOntologyRelationshipFields(sourceType).find(relation => relation.field === field);
}

export type VroMethodology = "waterfall" | "safe";

export interface VroMethodologyProfile {
  label: string;
  /** Public standards references used to anchor the native vocabulary. */
  referenceUrls: readonly string[];
  /** Existing application tables that back graph entities; omitted for graph-only extensions. */
  storageBindings: Readonly<Record<string, string>>;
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
    storageBindings: {},
    referenceUrls: [
      "https://www.pmi.org/learning/library/eight-project-management-processes-9362",
      "https://www.peoplecert.org/news-and-announcements/2023/prince2-7-the-quality-practice-ready-fire-aim",
    ],
    constructs: [
      "project-charter", "project-management-plan", "management-products", "product-description",
      "requirements-traceability", "phase", "work-breakdown-structure", "work-package", "task",
      "milestone", "dependency", "schedule-baseline", "scope-baseline", "cost-baseline",
      "calendar", "resource", "cost", "risk-register", "issue-register", "change-control",
      "quality-criteria", "gate", "deliverable",
    ],
    nativeEntityTypes: [
      "waterfall_project_charter", "waterfall_project_plan", "waterfall_management_product",
      "waterfall_product", "waterfall_requirement", "waterfall_baseline", "waterfall_change_request",
      "waterfall_phase", "waterfall_wbs_element", "waterfall_work_package", "waterfall_task",
      "waterfall_milestone", "waterfall_dependency", "waterfall_calendar", "waterfall_resource",
      "waterfall_cost", "waterfall_gate",
    ],
    nativeRelationships: [
      { subject: "project", predicate: "has_charter", object: "project-charter" },
      { subject: "project", predicate: "has_project_plan", object: "project-management-plan" },
      { subject: "project", predicate: "has_management_product", object: "management-product" },
      { subject: "project", predicate: "has_baseline", object: "baseline" },
      { subject: "project", predicate: "has_requirement", object: "requirement" },
      { subject: "project", predicate: "has_phase", object: "phase" },
      { subject: "phase", predicate: "contains_wbs_element", object: "work-breakdown-structure" },
      { subject: "work-breakdown-structure", predicate: "contains_work_package", object: "work-package" },
      { subject: "work-package", predicate: "contains_task", object: "task" },
      { subject: "work-package", predicate: "produces", object: "product" },
      { subject: "product", predicate: "satisfies", object: "requirement" },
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
      "PMI process groups and PRINCE2 processes are not assumed to be lifecycle phases; retain the project's chosen lifecycle and governance products.",
      "PMI/PRINCE2 management products are optional and tailored; an absent artifact is not fabricated.",
      "A department is an organizational unit, not a universal alias for a SAFe ART.",
    ],
  },
  safe: {
    label: "SAFe",
    storageBindings: {
      project: "projects",
      safe_strategic_theme: "strategic_themes",
      safe_portfolio: "portfolios",
      value_stream: "value_streams",
      safe_art: "arts",
      safe_team: "teams",
      safe_program_increment: "program_increments",
      safe_portfolio_epic: "epics",
      safe_capability: "capabilities",
      safe_feature: "features",
      safe_story: "stories",
      safe_task: "tasks",
      safe_iteration: "sprints",
      safe_dependency: "dependencies",
      safe_risk: "risks",
    },
    referenceUrls: [
      "https://framework.scaledagile.com/features-and-capabilities",
      "https://framework.scaledagile.com/portfolio-backlog",
      "https://framework.scaledagile.com/pi-objectives",
      "https://framework.scaledagile.com/pi-planning",
    ],
    constructs: [
      "portfolio", "strategic-theme", "portfolio-epic", "solution", "solution-train", "capability", "value-stream",
      "ART", "program-increment", "team", "iteration", "PI-objective", "feature", "story",
      "task", "enabler", "nonfunctional-requirement", "estimate", "dependency", "risk", "evidence",
    ],
    nativeEntityTypes: [
      "safe_portfolio", "safe_strategic_theme", "safe_portfolio_epic", "safe_solution", "safe_solution_train",
      "safe_capability", "safe_feature", "safe_enabler", "safe_nonfunctional_requirement",
      "safe_story", "safe_task", "safe_art", "safe_program_increment", "safe_iteration", "safe_team",
      "safe_objective", "safe_estimate", "safe_dependency", "safe_risk",
    ],
    nativeRelationships: [
      { subject: "portfolio", predicate: "contains_epic", object: "portfolio-epic" },
      { subject: "portfolio", predicate: "contains_strategic_theme", object: "strategic-theme" },
      { subject: "strategic-theme", predicate: "aligns_to_okr", object: "OKR" },
      { subject: "portfolio", predicate: "contains_solution", object: "solution" },
      { subject: "solution", predicate: "contains_solution_train", object: "solution-train" },
      { subject: "solution-train", predicate: "contains_art", object: "ART" },
      { subject: "portfolio-epic", predicate: "optionally_decomposes_into", object: "capability" },
      { subject: "portfolio-epic", predicate: "decomposes_into", object: "feature" },
      { subject: "capability", predicate: "decomposes_into", object: "feature" },
      { subject: "feature", predicate: "has_enabler", object: "enabler" },
      { subject: "feature", predicate: "constrained_by", object: "nonfunctional-requirement" },
      { subject: "portfolio", predicate: "organizes", object: "value-stream" },
      { subject: "value-stream", predicate: "organizes", object: "ART" },
      { subject: "value-stream", predicate: "delivers", object: "solution" },
      { subject: "ART", predicate: "plans_in", object: "program-increment" },
      { subject: "ART", predicate: "contains", object: "team" },
      { subject: "program-increment", predicate: "contains", object: "iteration" },
      { subject: "program-increment", predicate: "has_objective", object: "PI-objective" },
      { subject: "team", predicate: "has_objective", object: "PI-objective" },
      { subject: "feature", predicate: "planned_in", object: "program-increment" },
      { subject: "feature", predicate: "decomposes_into", object: "story" },
      { subject: "story", predicate: "decomposes_into", object: "task" },
      { subject: "story", predicate: "planned_in", object: "iteration" },
      { subject: "story", predicate: "has_estimate", object: "estimate" },
      { subject: "feature", predicate: "depends_on", object: "feature" },
      { subject: "program-increment", predicate: "has_risk", object: "risk" },
      { subject: "feature", predicate: "has_evidence", object: "evidence" },
      { subject: "story", predicate: "has_evidence", object: "evidence" },
    ],
    canonicalMappings: [],
    notes: [
      "Preserve ARTs, Program Increments, teams, iterations, features, and stories as SAFe constructs.",
      "Retain portfolio epics, capabilities, and features at their native planning levels; do not flatten them into generic project tasks.",
      "Value streams may be shared canonical business entities, while their SAFe ART and solution links remain native typed relationships.",
      "Existing SAFe tables are the storage baseline; solution, Solution Train, explicit enabler, NFR, and PI-objective graph nodes are graph extensions unless a backing table is added separately.",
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
    intended_outcome: "intendedOutcome",
    business_owner: "businessOwner",
    opportunity_type: "opportunityType",
    regulatory_nature: "regulatoryNature",
    accounting_type: "accountingType",
    indicative_return_estimate: "indicativeReturnEstimate",
    value_realization_statement: "valueRealizationStatement",
    value_metric_ideas: "valueMetricIdeas",
    risks_and_mitigations: "risksAndMitigations",
    regulatory_context: "regulatoryContext",
    annual_volume: "annualVolume",
    unit_cost: "unitCost",
    expected_benefit_pct: "expectedBenefitPct",
    annual_operating_cost: "annualOperatingCost",
    cash_conversion_pct: "cashConversionPct",
    implementation_cost: "implementationCost",
    adoption_pct: "adoptionPct",
    containment_pct: "containmentPct",
    handling_reduction_pct: "handlingReductionPct",
    ai_run_cost_per_unit: "aiRunCostPerUnit",
    months_to_launch: "monthsToLaunch",
    financial_period: "financialPeriod",
  },
  project: {
    business_segment_id: "businessSegmentId",
      division_id: "divisionId",
      portfolio_id: "portfolioId",
    value_stream_id: "valueStreamId",
    business_case_id: "businessCaseId",
    project_type: "projectType",
    delivery_health: "deliveryHealth",
    progress_percent: "progressPercent",
    start_date: "startDate",
    end_date: "endDate",
      safe_stage: "safeStage",
    waterfall_phase: "waterfallPhase",
    waterfall_milestone: "waterfallMilestone",
    wbs_code: "wbsCode",
    art_id: "artId",
      team_id: "teamId",
      epic_id: "epicId",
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
  "requestedInvestment", "indicativeAnnualValue", "estimatedImplementationCost", "indicativeRoi",
  "initialStrategicScore", "targetFinancialValue", "npv", "irr",
  "paybackPeriodMonths", "progressPercent", "targetValue", "currentValue", "baseline",
  "value", "observedValue", "allocatedValue", "allocationPercent", "probability", "impact",
  "percentComplete", "estimate", "lag", "rowCount", "sequence", "level", "effort", "duration",
  "cost", "amount", "costRate", "availability", "capacity", "businessValue",
  "wsjfScore",
  "authorizedBudget", "impactScheduleDays", "impactCost", "budget", "hoursPerDay", "maxUnits",
  "plannedHours", "actualHours", "budgetCost", "totalFloat", "remainingDuration", "plannedAmount",
  "actualAmount", "forecastAmount", "contingencyAmount", "weightedShortestJobFirst", "costOfDelay",
  "jobSize", "systemCount", "piLengthWeeks", "confidenceVote", "predictabilityMeasure",
  "plannedCapacity", "velocity", "teamSize", "actualBusinessValue", "storyPoints", "remainingWork",
  "leadTime", "touchTime", "throughput", "budgetAllocation", "teamCount", "predictability",
  "committedPoints", "deliveredPoints", "plannedPoints", "completedPoints", "effortHours",
  "progress", "estimatedCost", "estimatedBenefit", "memberCount", "storyPoints", "velocity",
]);
const dateFields = new Set([
  "startDate", "endDate", "dueDate", "plannedDate", "actualDate", "baselineDate",
  "capturedAt", "observedAt", "decidedAt", "requestedAt", "startedAt", "completedAt",
  "generatedAt", "proposedAt", "decisionDate", "firstSeenAt", "lastSeenAt",
  "approvedAt", "issueDate", "reviewDate", "actualDeliveryDate", "actualStartDate", "actualEndDate",
  "plannedStartDate", "plannedEndDate", "piPlanningDate", "inspectAndAdaptDate", "trainStartDate", "trainEndDate",
  "ipIterationStart", "ipIterationEnd", "lastSyncAt",
]);
const booleanFields = new Set(["blocking"]);
const jsonFields = new Set([
  "strategicThemes", "leanBudgets", "budgetGuardrails", "leadingIndicators", "successCriteria",
  "highLevelRequirements", "assumptions", "constraints", "highLevelRisks", "tolerances", "content",
  "qualityCriteria", "nonfunctionalRequirements", "entryCriteria", "exitCriteria",
  "criteria", "workingDays", "holidays", "exceptions", "skillSet", "flowSteps", "productsServices",
  "definitionOfReady", "definitionOfDone", "linkedOkrIds", "objectives", "skills",
]);

export type VroFieldKind = "text" | "number" | "date" | "boolean" | "json";

function canonicalVroField(entity: VroOntologyEntityType, field: string): string {
  return importFieldAliases[entity]?.[field] || field;
}

/** Kind information is shared by Monday and spreadsheet column mapping. */
export function getVroFieldKind(
  entity: VroOntologyEntityType,
  field: string,
): VroFieldKind | undefined {
  const canonicalField = canonicalVroField(entity, field);
  if (!VRO_ENTITIES[entity].fields[canonicalField]) return undefined;
  if (numericFields.has(canonicalField)) return "number";
  if (dateFields.has(canonicalField)) return "date";
  if (booleanFields.has(canonicalField)) return "boolean";
  if (jsonFields.has(canonicalField)) return "json";
  return "text";
}
