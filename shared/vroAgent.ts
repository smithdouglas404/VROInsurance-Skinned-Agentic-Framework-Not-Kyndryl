import { z } from "zod";

export const ALLIANZ_VRO_CONFIG_ID = "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de";
export const areaIdSchema = z.enum(["retail", "commercial", "health", "life"]);
export type VroAreaId = z.infer<typeof areaIdSchema>;
export const conversionActionLabels = [
  "FTE Natural Attrition Plan Assigned",
  "Vendor BPO Seat Reduction Executed",
  "Hiring Freeze Enforced",
] as const;

const percent = z.number().finite().min(0).max(100);
export const vroInputsSchema = z.object({
  volume: z.number().int().min(0).max(1_000_000_000),
  baselineCost: z.number().finite().min(0).max(100_000),
  adoptionPct: percent.default(100),
  expectedBenefitPct: percent.default(100),
  containmentPct: percent,
  ahtCutPct: percent,
  afterCallReductionPct: percent,
  qualityAvoidancePct: percent,
  aiRunCost: z.number().finite().min(0).max(100_000),
  annualOperatingCost: z.number().finite().min(0).max(1_000_000_000_000).default(0),
  cashConversionPct: percent,
  implementationCost: z.number().finite().min(0).max(1_000_000_000_000),
}).strict();
export type VroInputs = z.infer<typeof vroInputsSchema>;
export function businessCaseVroInputs(financials: {
  volume: number; unitCost: number; expectedBenefitPct: number; operatingCost: number;
  cashConversionPct: number; implementationCost: number; adoptionPct?: number; containmentPct?: number;
  handlingReductionPct?: number; aiRunCostPerUnit?: number;
}): VroInputs {
  return vroInputsSchema.parse({
    volume: Math.floor(financials.volume), baselineCost: financials.unitCost,
    adoptionPct: financials.adoptionPct ?? 100, expectedBenefitPct: financials.expectedBenefitPct,
    containmentPct: financials.containmentPct ?? 0, ahtCutPct: financials.handlingReductionPct ?? 100,
    afterCallReductionPct: 0, qualityAvoidancePct: 0, aiRunCost: financials.aiRunCostPerUnit ?? 0,
    annualOperatingCost: financials.operatingCost, cashConversionPct: financials.cashConversionPct,
    implementationCost: financials.implementationCost,
  });
}
export interface VroAreaDefinition {
  id: VroAreaId;
  label: string;
  shortLabel: string;
  scenarios: { low: string; high: string };
  fields: { key: string; label: string; defaultValue: string }[];
  steps: string[];
  guardrail: string;
  defaults: VroInputs;
}
const defaults = (volume: number, baselineCost: number, containmentPct: number, ahtCutPct: number, aiRunCost: number): VroInputs => ({
  volume, baselineCost, adoptionPct: 100, expectedBenefitPct: 100, containmentPct, ahtCutPct, aiRunCost,
  annualOperatingCost: 0,
  cashConversionPct: 60, afterCallReductionPct: 0, qualityAvoidancePct: 0, implementationCost: 0,
});
const fields = (...pairs: [string, string, string][]) => pairs.map(([key, label, defaultValue]) => ({ key, label, defaultValue }));
export const vroAreas: VroAreaDefinition[] = [
  {
    id: "retail", label: "Retail Motor & P&C", shortLabel: "Retail Motor",
    scenarios: { low: "Add Secondary Vehicle", high: "Add High-Performance Vehicle + Young Driver" },
    fields: fields(["policy", "Policy #", "AZ-MOTOR-10482"], ["vehicle", "Vehicle Make/Model", "Volkswagen Golf"],
      ["license", "Driver License #", "DL-482917"], ["zip", "Garaging Zip Code", "80331"]),
    steps: ["Ingestion & OCR", "MVR & VIN Verification", "Underwriting Guardrails", "Dynamic Rating Engine", "ABS Record Update"],
    guardrail: "A high-performance vehicle with a young driver exceeds the straight-through risk limit. Underwriter review and an explicit pricing decision are required.",
    defaults: defaults(2_000_000, 6, 15, 15, 1.2),
  },
  {
    id: "commercial", label: "Allianz Commercial & Specialty", shortLabel: "Commercial",
    scenarios: { low: "Add Service Delivery Van", high: "Add Heavy Hazardous Fleet Truck" },
    fields: fields(["policy", "Policy #", "AZ-COM-20841"], ["business", "Business Name", "Central Logistics"],
      ["gvwr", "GVWR Rating", "3,500 kg"], ["radius", "Radius of Operation", "100 km"], ["cargo", "Cargo Type", "General goods"]),
    steps: ["Request Parsing", "Bureau Form Compliance Check (ISO/NCCI)", "Loss Ratio Guardrail", "Pro-Rata Premium Recalculation", "Policy Endorsement Issue"],
    guardrail: "Hazardous cargo and heavy fleet exposure require specialist review before rating and endorsement issuance.",
    defaults: defaults(450_000, 24, 10, 20, 3.5),
  },
  {
    id: "health", label: "Allianz Health & Benefits", shortLabel: "Health",
    scenarios: { low: "Add Newborn Dependent", high: "Add Out-of-Country Medical Rider" },
    fields: fields(["policy", "Policy #", "AZ-HEALTH-30952"], ["insured", "Insured Name", "Alex Morgan"],
      ["dependent", "Dependent DOB / Rider Type", "Newborn dependent"], ["benefit", "Benefit Level", "Family Plus"]),
    steps: ["Document Extraction", "Eligibility Check", "Underwriting Guardrails", "Cost-Sharing Adjustment", "ABS Master Record Sync"],
    guardrail: "Cross-border medical coverage requires an eligibility and coverage decision by an underwriter before benefit adjustments.",
    defaults: defaults(1_200_000, 8.5, 18, 12, 1.5),
  },
  {
    id: "life", label: "Allianz Life & Annuities", shortLabel: "Life",
    scenarios: { low: "Update Primary Beneficiary", high: "Increase Death Benefit Amount" },
    fields: fields(["policy", "Policy #", "AZ-LIFE-40583"], ["annuitant", "Annuitant Name", "Jordan Lee"],
      ["limit", "Target Benefit Limit", "250000"], ["effective", "Change Effective Date", "2026-11-01"]),
    steps: ["Identity & Fraud Validation", "AML/Sanctions Check", "Insurability Limit Guardrail", "Premium Allocation Calculation", "Policy Endorsement Issue"],
    guardrail: "Increasing the death benefit changes the insured exposure. Insurability and supporting evidence must be reviewed before issuance.",
    defaults: defaults(600_000, 14, 12, 18, 2.2),
  },
];
export type VroProfile = "fleet" | "property";
export const getVroArea = (area: VroAreaId, profile?: VroProfile): VroAreaDefinition => {
  const base = vroAreas.find(a => a.id === area)!;
  if (area !== "commercial" || profile !== "property") return base;
  return { ...base, label: "Commercial Property & Business Interruption",
    scenarios: { low: "Correct Administrative Contact", high: "Increase Property and Business Interruption Cover" },
    fields: fields(["policy", "Policy #", "AZ-PROP-60218"], ["business", "Business Name", "Central Distribution"],
      ["location", "Insured Location", "Munich distribution centre"],
      ["currentSumInsured", "Current Sum Insured", "5000000"], ["requestedSumInsured", "Requested Sum Insured", "5000000"],
      ["effectiveDate", "Effective Date", "2026-11-01"], ["reason", "Business Reason", "Correct administrative contact"]),
    steps: ["Request and Policy Intake", "Location and Cover Check", "Exposure and Underwriting Review", "Pro-Rata Rating", "Endorsement Record Update"],
    guardrail: "Increased insured exposure requires an underwriter's explicit decision before the in-app endorsement can proceed." };
};

export function defaultVroRequestFields(area: VroAreaId, risk: "low" | "high", profile?: VroProfile): Record<string, string> {
  const values = Object.fromEntries(getVroArea(area, profile).fields.map(f => [f.key, f.defaultValue]));
  if (risk === "high") {
    if (area === "retail") Object.assign(values, { vehicle: "Porsche 911 Turbo — young driver", license: "DL-YOUNG-20817" });
    if (area === "commercial") {
      if (profile === "property") Object.assign(values, { requestedSumInsured: "7500000", reason: "Additional warehouse equipment and increased stock" });
      else Object.assign(values, { gvwr: "26000 kg", radius: "750 km", cargo: "Hazardous chemicals" });
    }
    if (area === "health") Object.assign(values, { dependent: "Out-of-country medical rider", benefit: "Worldwide medical cover" });
    if (area === "life") Object.assign(values, { limit: "1000000" });
  }
  return values;
}
/** In-app exposure checks supplement the chosen request scenario. */
export function evaluateVroRisk(area: VroAreaId, requested: "low" | "high", values: Record<string, string>, propertyThreshold = 0): "low" | "high" {
  if (requested === "high") return "high";
  const exposure = Object.values(values).join(" ").toLowerCase();
  if (area === "retail" && /young|high.performance|porsche|ferrari|lamborghini/.test(exposure)) return "high";
  if (area === "commercial" && (/hazard|flammable|chemical/.test(exposure) ||
      Number((values.gvwr || "").replace(/[^0-9.]/g, "")) > 7500)) return "high";
  if (area === "commercial" && values.requestedSumInsured &&
      Number(values.requestedSumInsured.replace(/[^0-9.]/g, "")) - Number((values.currentSumInsured || "").replace(/[^0-9.]/g, "")) > propertyThreshold) return "high";
  if (area === "health" && /out.of.country|cross.border|worldwide|international.*rider/.test(exposure)) return "high";
  if (area === "life" && Number((values.limit || "").replace(/[^0-9.]/g, "")) > 250_000) return "high";
  return "low";
}

/** Each extra lever uses only the residual human-handling cost pool. */
export function calculateVroValue(raw: VroInputs) {
  const i = vroInputsSchema.parse(raw);
  const adoptedVolume = i.volume * i.adoptionPct / 100;
  const benefitRate = i.expectedBenefitPct / 100;
  const containedVolume = adoptedVolume * i.containmentPct / 100;
  const selfService = containedVolume * i.baselineCost * benefitRate;
  const remainingCost = (adoptedVolume - containedVolume) * i.baselineCost * benefitRate;
  const agentAssist = remainingCost * i.ahtCutPct / 100;
  const afterCall = (remainingCost - agentAssist) * i.afterCallReductionPct / 100;
  const quality = (remainingCost - agentAssist - afterCall) * i.qualityAvoidancePct / 100;
  const grossCapacity = selfService + agentAssist + afterCall + quality;
  const aiRunCosts = containedVolume * i.aiRunCost;
  const netCapacity = grossCapacity - i.annualOperatingCost - aiRunCosts;
  const annualCashValue = netCapacity * i.cashConversionPct / 100;
  return {
    adoptedVolume, containedVolume, selfService, agentAssist, afterCall, quality, grossCapacity,
    aiRunCosts, annualOperatingCost: i.annualOperatingCost, netCapacity, annualCashValue,
    yearOneNetValue: annualCashValue - i.implementationCost,
    paybackMonths: annualCashValue > 0 && i.implementationCost > 0
      ? i.implementationCost / (annualCashValue / 12) : null,
    yearOneRoiPct: i.implementationCost > 0
      ? (annualCashValue - i.implementationCost) / i.implementationCost * 100 : null,
  };
}

export interface VroScenario {
  inputs: VroInputs;
  actions: boolean[];
  version: number;
  updatedAt: string | null;
  updatedBy: string | null;
}
export type VroRunStatus = "completed" | "awaiting_review" | "awaiting_data" | "declined";
export interface VroRun {
  id: string;
  area: VroAreaId;
  risk: "low" | "high";
  requestedRisk?: "low" | "high";
  profile?: VroProfile;
  ruleVersionId?: string;
  scenario: string;
  fields: Record<string, string>;
  status: VroRunStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
  memo: string;
  steps: { label: string; status: "completed" | "paused" | "queued" | "cancelled"; detail: string }[];
  events: { id: string; action: string; actor: string; at: string; notes: string; surchargePct?: number }[];
  scenarioSnapshot: VroInputs;
}
export interface VroWorkspace {
  schemaVersion: 1;
  configId: string;
  scenarios: Record<VroAreaId, VroScenario>;
  runs: VroRun[];
}
const actionSchema = z.enum(["approve", "request_data", "decline", "submit_data"]);
export type VroDecisionAction = z.infer<typeof actionSchema>;
export const vroCommandSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("save_scenario"), area: areaIdSchema, inputs: vroInputsSchema,
    actions: z.array(z.boolean()).length(3), expectedVersion: z.number().int().min(1),
  }).strict(),
  z.object({
    type: z.literal("create_run"), area: areaIdSchema, risk: z.enum(["low", "high"]),
    profile: z.enum(["fleet", "property"]).optional(),
    fields: z.record(z.string().max(80), z.string().trim().max(300)),
    id: z.string().min(8).max(100),
  }).strict(),
  z.object({
    type: z.literal("decide"), runId: z.string().min(1).max(100),
    decisionId: z.string().min(8).max(100), expectedVersion: z.number().int().min(1),
    action: actionSchema, notes: z.string().trim().max(3000).default(""),
    surchargePct: z.number().finite().positive().max(1000).optional(),
  }).strict(),
]);
export type VroCommand = z.infer<typeof vroCommandSchema>;
export class VroConflictError extends Error {}
export class VroInputError extends Error {}

function makeRun(state: VroWorkspace, area: VroAreaId, risk: "low" | "high", id: string,
  supplied: Record<string, string>, actor: string, now: string, profile?: VroProfile, rule?: { id: string; threshold: number }): VroRun {
  if (profile && area !== "commercial") throw new VroInputError("Request profiles apply only to Commercial.");
  const definition = getVroArea(area, profile);
  const values: Record<string, string> = {};
  for (const field of definition.fields) {
    if (!supplied[field.key]?.trim()) throw new VroInputError(`${field.label} is required`);
    values[field.key] = supplied[field.key].trim();
  }
  const requestedRisk = risk;
  if (profile === "property") {
    for (const field of ["currentSumInsured", "requestedSumInsured"]) {
      if (!/^\d+(\.\d+)?$/.test(values[field]) || !Number.isFinite(Number(values[field])) || Number(values[field]) > 1e12)
        throw new VroInputError("Sum insured must be a valid non-negative monetary amount.");
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(values.effectiveDate) || !Number.isFinite(Date.parse(values.effectiveDate)))
      throw new VroInputError("A valid effective date is required.");
  }
  risk = evaluateVroRisk(area, risk, values, rule?.threshold);
  return {
    id, area, risk, requestedRisk, ...(profile ? { profile } : {}), scenario: definition.scenarios[requestedRisk], fields: values,
    ...(profile === "property" ? { ruleVersionId: rule?.id || "policy-review:1" } : {}),
    status: risk === "high" ? "awaiting_review" : "completed", version: 1,
    createdAt: now, updatedAt: now,
    memo: risk === "high" ? definition.guardrail
      : "The selected request is within the straight-through rule. The in-app workflow completed without an underwriting exception.",
    steps: definition.steps.map((label, index) => ({
      label, status: risk === "low" || index < 2 ? "completed" : index === 2 ? "paused" : "queued",
      detail: risk === "high" && index >= 2
        ? index === 2 ? "Paused for an underwriter decision." : "Waiting for underwriting clearance."
        : `In-app ${label.toLowerCase()} step completed using this request's supplied inputs.`,
    })),
    events: [{ id: `${id}:created`, action: "created", actor, at: now,
      notes: risk === "high" ? "Risk rule triggered; human review requested." : "Straight-through workflow completed." }],
    scenarioSnapshot: { ...state.scenarios[area].inputs },
  };
}

export function createVroWorkspace(configId = ALLIANZ_VRO_CONFIG_ID, now = new Date().toISOString()): VroWorkspace {
  const state: VroWorkspace = {
    schemaVersion: 1, configId,
    scenarios: Object.fromEntries(vroAreas.map(a => [a.id, {
      inputs: { ...a.defaults }, actions: [false, false, false], version: 1,
      updatedAt: null, updatedBy: null,
    }])) as VroWorkspace["scenarios"],
    runs: [],
  };
  for (const area of vroAreas) {
    for (const risk of ["low", "high"] as const) {
      state.runs.push(makeRun(state, area.id, risk, `starter-${area.id}-${risk}`, defaultVroRequestFields(area.id, risk), "Workflow engine", now));
    }
  }
  return state;
}

/** One shared state machine for the authenticated team workspace and personal sandbox. */
export function applyVroCommand(original: VroWorkspace, raw: VroCommand, actor: string,
  now = new Date().toISOString(), policyRule?: { id: string; threshold: number }): VroWorkspace {
  const command = vroCommandSchema.parse(raw);
  const state = structuredClone(original);
  if (command.type === "save_scenario") {
    const scenario = state.scenarios[command.area];
    if (scenario.version !== command.expectedVersion) throw new VroConflictError("This scenario changed. Refresh before saving.");
    state.scenarios[command.area] = {
      inputs: command.inputs, actions: command.actions, version: scenario.version + 1,
      updatedAt: now, updatedBy: actor,
    };
    return state;
  }
  if (command.type === "create_run") {
    const existing = state.runs.find(r => r.id === command.id);
    if (existing) {
      const normalized = Object.fromEntries(getVroArea(command.area, command.profile).fields.map(f => [f.key, command.fields[f.key]?.trim()]));
      if (existing.area !== command.area || (existing.requestedRisk ?? existing.risk) !== command.risk ||
          existing.profile !== command.profile || JSON.stringify(existing.fields) !== JSON.stringify(normalized))
        throw new VroConflictError("This request ID has already been used for a different request.");
      return state;
    }
    state.runs.unshift(makeRun(state, command.area, command.risk, command.id, command.fields, actor, now, command.profile, policyRule));
    return state;
  }
  const run = state.runs.find(r => r.id === command.runId);
  if (!run) throw new VroInputError("The workflow run was not found in this workspace.");
  const previous = state.runs.flatMap(r => r.events).find(e => e.id === command.decisionId);
  if (previous) {
    if (!run.events.includes(previous) || previous.action !== command.action ||
        previous.notes !== command.notes || previous.surchargePct !== command.surchargePct)
      throw new VroConflictError("This decision ID has already been used for a different action.");
    return state;
  }
  if (run.version !== command.expectedVersion) throw new VroConflictError("This request changed. Refresh before deciding.");
  if (run.status === "completed" || run.status === "declined") throw new VroConflictError("This request is already closed.");
  if (command.action === "submit_data") {
    if (run.status !== "awaiting_data") throw new VroConflictError("Supporting data has not been requested.");
    if (command.notes.length < 10) throw new VroInputError("Provide at least 10 characters of supporting information.");
    run.status = "awaiting_review";
    run.steps[2].detail = "Supporting information received; awaiting underwriter review.";
  } else if (command.action === "request_data") {
    if (run.status !== "awaiting_review") throw new VroConflictError("This request is already awaiting supporting data.");
    if (command.notes.length < 5) throw new VroInputError("Describe the supporting information needed.");
    run.status = "awaiting_data";
    run.steps[2].detail = command.notes;
  } else if (command.action === "approve") {
    if (run.status !== "awaiting_review") throw new VroConflictError("Supporting information must be submitted before approval.");
    if (!command.surchargePct) throw new VroInputError("Enter the surcharge percentage to approve.");
    run.status = "completed";
    run.steps.slice(2).forEach(step => {
      step.status = "completed";
      step.detail = `In-app workflow cleared by the recorded underwriter decision (${command.surchargePct}% surcharge).`;
    });
  } else {
    run.status = "declined";
    run.steps.slice(2).forEach(step => { step.status = "cancelled"; step.detail = "Endorsement declined; no policy update performed."; });
  }
  run.events.push({ id: command.decisionId, action: command.action, actor, at: now,
    notes: command.notes, ...(command.surchargePct !== undefined ? { surchargePct: command.surchargePct } : {}) });
  run.version++;
  run.updatedAt = now;
  return state;
}

export function parseVroWorkspace(raw: unknown, configId: string): VroWorkspace {
  const state = raw as VroWorkspace;
  if (!state || state.schemaVersion !== 1 || state.configId !== configId || !Array.isArray(state.runs))
    throw new VroInputError("Saved workspace format is invalid.");
  for (const area of vroAreas) {
    const scenario = state.scenarios?.[area.id];
    if (!scenario || !Number.isInteger(scenario.version) || scenario.version < 1 ||
        !Array.isArray(scenario.actions) || scenario.actions.length !== 3 ||
        !scenario.actions.every(a => typeof a === "boolean"))
      throw new VroInputError("Saved scenario format is invalid.");
    vroInputsSchema.parse(scenario.inputs);
  }
  const runSchema = z.object({
    id: z.string(), area: areaIdSchema, risk: z.enum(["low", "high"]),
    scenario: z.string(), fields: z.record(z.string()),
    status: z.enum(["completed", "awaiting_review", "awaiting_data", "declined"]),
    version: z.number().int().positive(), createdAt: z.string(), updatedAt: z.string(), memo: z.string(),
    steps: z.array(z.object({
      label: z.string(), status: z.enum(["completed", "paused", "queued", "cancelled"]), detail: z.string(),
    })).length(5),
    events: z.array(z.object({
      id: z.string(), action: z.string(), actor: z.string(), at: z.string(), notes: z.string(),
      surchargePct: z.number().optional(),
    })).min(1),
    scenarioSnapshot: vroInputsSchema,
  });
  state.runs.forEach(run => runSchema.parse(run));
  if (new Set(state.runs.map(r => r.id)).size !== state.runs.length)
    throw new VroInputError("Saved workspace contains duplicate request IDs.");
  return state;
}
