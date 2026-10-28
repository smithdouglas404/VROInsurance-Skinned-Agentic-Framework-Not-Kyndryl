import { z } from "zod";
import { ALLIANZ_VRO_CONFIG_ID, calculateVroValue, getVroArea, vroInputsSchema, VroConflictError, VroInputError, type VroInputs } from "./vroAgent";
import { VRO_ONTOLOGY_VERSION } from "./vroOntology";
import { opportunityGatekeeperRunSchema, type OpportunityGatekeeperRun } from "./opportunityGatekeeper";

export const vroPhases = ["Define", "Baseline", "Plan", "Track", "Realize and validate"] as const;
export const skillIds = ["policy-review", "benefit-assurance", "opportunity-gatekeeper", "business-case-evaluator"] as const;
export type VroSkillId = typeof skillIds[number];
const text = z.string().trim().min(1).max(300);
const note = z.string().trim().max(6000);
export interface VroProjectSummary {
  id: string; name: string; status: string; divisionId: string | null; divisionName: string;
  valueStreamId: string | null; owner: string; description: string;
  portfolioId?: string | null; portfolioName?: string; theme?: string;
}
export type PortfolioHealthState = "red" | "amber" | "green" | "loading" | "unknown";
export interface PortfolioHealth {
  state: PortfolioHealthState;
  label: string;
  drivers: Pick<VroProjectSummary, "id" | "name" | "status">[];
  projectCount: number;
}
/** Conservative rollup of source project statuses; missing or unfamiliar values
 * never produce a green portfolio signal.
 */
export function portfolioProjectHealth(
  projects: Pick<VroProjectSummary, "id" | "name" | "status">[] | undefined,
  loading = false,
): PortfolioHealth {
  if (loading) return { state: "loading", label: "Loading", drivers: [], projectCount: 0 };
  if (!projects?.length) return { state: "unknown", label: "Unknown", drivers: [], projectCount: 0 };
  const classify = (status: unknown): "red" | "amber" | "green" | "unknown" => {
    const normalized = (typeof status === "string" ? status : "").trim().toLowerCase().replaceAll("_", " ").replaceAll("-", " ");
    if (/\b(critical|blocked)\b/.test(normalized)) return "red";
    if (/\b(at risk|delayed|amber|red)\b/.test(normalized)) return "amber";
    if (/\b(on track|green)\b/.test(normalized)) return "green";
    return "unknown";
  };
  const statuses = projects.map(project => ({ ...project, band: classify(project.status || "") }));
  const state: PortfolioHealthState = statuses.some(item => item.band === "red")
    ? "red"
    : statuses.some(item => item.band === "amber" || item.band === "unknown")
      ? "amber"
      : "green";
  return {
    state,
    label: state === "red" ? "Critical" : state === "amber" ? "At risk" : "On track",
    drivers: statuses.filter(item => item.band !== "green").map(({ id, name, status }) => ({ id, name, status: status || "Status unavailable" })),
    projectCount: projects.length,
  };
}
export interface VroBenefit {
  id: string; name: string; projectId: string | null; owner: string; route: string; phase: number;
  baselinePeriod: string; version: number; inputs: VroInputs; adopted: boolean;
  metric: string; baseline: number; target: number; current: number; unit: string; baselineReference: string;
}
export interface VroAction {
  id: string; benefitId: string; title: string; owner: string; dueDate: string;
  status: "open" | "in_progress" | "done"; evidence: string; cause: string;
  cadence: "once" | "weekly" | "monthly" | "quarterly";
}
export interface VroSkillVersion {
  id: string; skill: VroSkillId; version: number; instructions: string;
  requirement: string; controlId: string; threshold: number; active: boolean;
  createdAt: string; actor: string;
}
export interface VroSkillRun {
  id: string; skillVersionId: string; benefitId: string; at: string; status: "completed" | "failed";
  runtime: "application-validation" | "claude-native"; input: Record<string, unknown>;
  findings: { controlId: string; requirement: string; passed: boolean; message: string }[];
  output: string; error?: string; providerSkillId?: string; providerVersionId?: string; modelId?: string;
  freshness?: { status: "fresh" | "stale" | "unknown"; reasons: string[] };
  /** Immutable execution evidence; absent on legacy runs whose history cannot be reconstructed. */
  snapshot?: {
    configId: string; actorId: string; agentId: string; skillVersionId: string;
    skillFingerprint: string; inputFingerprint: string; dependenciesFingerprint: string;
    sourceRevision: { portfolioVersion: number; benefitVersion: number; graphFingerprint?: string; mappingVersions?: string[] };
    effectiveAsOf: string | null; recordedAsOf?: string | null; recordedAt: string;
    ontologyVersion: string | null; mappingVersion: string | null;
    skill: VroSkillVersion; input: Record<string, unknown>;
    result: { authority: "advisory-only"; status: "completed" | "failed"; runtime: "application-validation" | "claude-native";
      findings: VroSkillRun["findings"]; recommendations: VroRecommendation[]; output: string; error?: string;
      providerSkillId?: string; providerVersionId?: string; modelId?: string };
  };
}
export interface VroPortfolioState {
  schemaVersion: 1; configId: string; version: number;
  benefits: VroBenefit[]; actions: VroAction[]; skills: VroSkillVersion[]; skillRuns: VroSkillRun[];
  reviews: { id: string; benefitId: string; benefitVersion: number; kind: "baseline" | "finance";
    decision: "approve" | "return"; amount: number; notes: string; actor: string; at: string; snapshot: VroBenefit }[];
  gates: { id: string; benefitId: string; decision: "invest" | "scale" | "adjust" | "stop"; notes: string; actor: string; at: string }[];
  recommendationReviews: { id: string; status: "accepted" | "dismissed"; actor: string; at: string }[];
  events: { id: string; command: string; type: string; actor: string; at: string; summary: string }[];
  opportunityGatekeeperRuns: OpportunityGatekeeperRun[];
}
const canonicalJson = (value: unknown) => JSON.stringify((function normalize(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(normalize);
  if (v && typeof v === "object") return Object.fromEntries(
    Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, normalize(item)]),
  );
  return v;
})(value));
/** Conversion-action edits invalidate Finance sign-off, not an unchanged approved baseline. */
export function approvedVroBaseline(state: VroPortfolioState, benefit: VroBenefit) {
  const key = (b: VroBenefit) => canonicalJson({
    projectId: b.projectId, owner: b.owner, baselinePeriod: b.baselinePeriod,
    inputs: b.inputs, metric: b.metric, baseline: b.baseline, target: b.target,
    unit: b.unit, baselineReference: b.baselineReference,
  });
  const review = state.reviews.find(r => r.benefitId === benefit.id && r.kind === "baseline" && key(r.snapshot) === key(benefit));
  return review?.decision === "approve" ? review : undefined;
}
export const portfolioCommandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("save_benefit"), benefit: z.object({
    id: text, name: text, projectId: z.string().nullable(), owner: text, route: text,
    phase: z.number().int().min(0).max(4), baselinePeriod: text, inputs: vroInputsSchema,
    metric: text, baseline: z.number().finite(), target: z.number().finite(), current: z.number().finite(), unit: text,
    baselineReference: z.string().trim().min(1).max(1000),
  }).strict() }).strict(),
  z.object({ type: z.literal("adopt_benefit"), benefitId: text, projectId: text }).strict(),
  z.object({ type: z.literal("save_action"), action: z.object({
    id: text, benefitId: text, title: text, owner: text, dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    status: z.enum(["open", "in_progress", "done"]), evidence: note, cause: text,
    cadence: z.enum(["once", "weekly", "monthly", "quarterly"]),
  }).strict() }).strict(),
  z.object({ type: z.literal("review"), benefitId: text, kind: z.enum(["baseline", "finance"]),
    decision: z.enum(["approve", "return"]), amount: z.number().finite().min(0), notes: z.string().trim().min(5).max(3000) }).strict(),
  z.object({ type: z.literal("gate"), benefitId: text, decision: z.enum(["invest", "scale", "adjust", "stop"]), notes: z.string().trim().min(5).max(3000) }).strict(),
  z.object({ type: z.literal("recommendation"), recommendationId: text, status: z.enum(["accepted", "dismissed"]) }).strict(),
  z.object({ type: z.literal("draft_skill"), skill: z.enum(skillIds), instructions: z.string().trim().min(20).max(12000),
    requirement: text, controlId: text, threshold: z.number().finite().min(0).max(1_000_000_000) }).strict(),
  z.object({ type: z.literal("activate_skill"), versionId: text }).strict(),
]);
export type VroPortfolioCommand = z.infer<typeof portfolioCommandSchema>;
export const portfolioEnvelopeSchema = z.object({
  id: z.string().uuid(), expectedVersion: z.number().int().positive(), command: portfolioCommandSchema,
}).strict();
export type VroPortfolioEnvelope = z.infer<typeof portfolioEnvelopeSchema>;
const dateAfter = (now: string, days: number) => new Date(Date.parse(now) + days * 86400000).toISOString().slice(0, 10);
const benefitSchema = z.object({
  id: text, name: text, projectId: z.string().nullable(), owner: text, route: text,
  phase: z.number().int().min(0).max(4), baselinePeriod: text, version: z.number().int().positive(),
  inputs: vroInputsSchema, adopted: z.boolean(), metric: text,
  baseline: z.number().finite(), target: z.number().finite(), current: z.number().finite(), unit: text,
  baselineReference: z.string().trim().min(1).max(1000),
});
const findingSchema = z.object({ controlId: text, requirement: text, passed: z.boolean(), message: z.string().max(6000) });
const stateSchema = z.object({
  schemaVersion: z.literal(1), configId: z.literal(ALLIANZ_VRO_CONFIG_ID), version: z.number().int().positive(),
  benefits: z.array(benefitSchema).max(1000),
  actions: z.array(z.object({ id: text, benefitId: text, title: text, owner: text, dueDate: text,
    status: z.enum(["open", "in_progress", "done"]), evidence: note, cause: text, cadence: z.enum(["once", "weekly", "monthly", "quarterly"]) })).max(5000),
  skills: z.array(z.object({ id: text, skill: z.enum(skillIds), version: z.number().int().positive(),
    instructions: z.string().min(20).max(12000), requirement: text, controlId: text,
    threshold: z.number().finite().min(0).max(1e9), active: z.boolean(), createdAt: text, actor: text })).max(1000),
  skillRuns: z.array(z.object({ id: text, skillVersionId: text, benefitId: text, at: text,
    status: z.enum(["completed", "failed"]), runtime: z.enum(["application-validation", "claude-native"]),
    input: z.record(z.unknown()), findings: z.array(findingSchema), output: z.string().max(50000),
    error: z.string().optional(), providerSkillId: z.string().optional(), providerVersionId: z.string().optional(),
    modelId: z.string().optional(),
    freshness: z.object({ status: z.enum(["fresh", "stale", "unknown"]), reasons: z.array(text).max(20) }).strict().optional(),
    snapshot: z.object({ configId: text, actorId: text, agentId: text, skillVersionId: text,
      skillFingerprint: z.string().regex(/^[a-f0-9]{64}$/), inputFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
      dependenciesFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
       sourceRevision: z.object({ portfolioVersion: z.number().int().positive(), benefitVersion: z.number().int().positive(),
         graphFingerprint: z.string().regex(/^[a-f0-9]{64}$/).optional(),
         mappingVersions: z.array(z.string().max(200)).max(100).optional() }).strict(),
      effectiveAsOf: z.string().datetime({ offset: true }).nullable(), recordedAt: text,
       recordedAsOf: z.string().datetime({ offset: true }).nullable().optional(),
      ontologyVersion: z.string().nullable(), mappingVersion: z.string().nullable(),
      skill: z.object({ id: text, skill: z.enum(skillIds), version: z.number().int().positive(), instructions: z.string().min(20).max(12000),
        requirement: text, controlId: text, threshold: z.number().finite().min(0).max(1e9), active: z.boolean(), createdAt: text, actor: text }).strict(),
      input: z.record(z.unknown()),
      result: z.object({ authority: z.literal("advisory-only"), status: z.enum(["completed", "failed"]), runtime: z.enum(["application-validation", "claude-native"]),
        findings: z.array(findingSchema), recommendations: z.array(z.object({ id: z.string().min(1).max(1000), benefitId: text, title: text,
          reason: z.string().max(12000), action: z.string().max(6000), priority: z.enum(["high", "medium"]),
          projectId: z.string().nullable() }).strict()), output: z.string().max(50000), error: z.string().optional(),
        providerSkillId: z.string().optional(), providerVersionId: z.string().optional(), modelId: z.string().optional() }).strict(),
    }).strict().optional() })).max(5000),
  reviews: z.array(z.object({ id: text, benefitId: text, benefitVersion: z.number().int().positive(),
    kind: z.enum(["baseline", "finance"]), decision: z.enum(["approve", "return"]), amount: z.number().finite().min(0),
    notes: note, actor: text, at: text, snapshot: benefitSchema })).max(5000),
  gates: z.array(z.object({ id: text, benefitId: text, decision: z.enum(["invest", "scale", "adjust", "stop"]), notes: note, actor: text, at: text })).max(5000),
  recommendationReviews: z.array(z.object({ id: text, status: z.enum(["accepted", "dismissed"]), actor: text, at: text })).max(5000),
  events: z.array(z.object({ id: text, command: z.string().max(25000), type: text, actor: text, at: text, summary: text })).max(10000),
  // Advisory gatekeeper results. Optional on parse (default []) so existing saved
  // workspaces without this key remain valid; not added to the presence guard.
  opportunityGatekeeperRuns: z.array(opportunityGatekeeperRunSchema).max(5000).default([]),
});

export function createVroPortfolio(now = new Date().toISOString()): VroPortfolioState {
  const benefit: VroBenefit = {
    id: "policy-amendment", name: "Policy Amendment Automation", projectId: null,
    owner: "Head of Policy Servicing", route: "Vendor seat reduction, attrition and hiring freeze",
    phase: 3, baselinePeriod: "Annual", version: 1, inputs: { ...getVroArea("retail").defaults, implementationCost: 890_000 },
    adopted: false, metric: "Self-service containment", baseline: 0, target: 15, current: 12, unit: "%",
    baselineReference: "research/allianz-policy-amendment-baseline.md",
  };
  return {
    schemaVersion: 1, configId: ALLIANZ_VRO_CONFIG_ID, version: 1, benefits: [benefit],
    actions: [
      { id: "wfm-reset", benefitId: benefit.id, title: "Reset workforce roster to the new handling time", owner: "Workforce Management Lead", dueDate: dateAfter(now, 7), status: "in_progress", evidence: "", cause: "Rosters still use the previous handling time", cadence: "weekly" },
      { id: "vendor-seats", benefitId: benefit.id, title: "Renegotiate vendor seat band", owner: "Procurement Lead", dueDate: dateAfter(now, 14), status: "open", evidence: "", cause: "Vendor minimum seat commitments delay cash conversion", cadence: "monthly" },
      { id: "consultation", benefitId: benefit.id, title: "Complete workforce consultation", owner: "HR Lead", dueDate: dateAfter(now, 21), status: "open", evidence: "", cause: "Workforce consultation must precede changes to staffing", cadence: "once" },
      { id: "portfolio-review", benefitId: benefit.id, title: "Review scale, adjust or stop decision", owner: "AI Portfolio Lead", dueDate: dateAfter(now, 30), status: "open", evidence: "", cause: "Quarterly investment review", cadence: "quarterly" },
    ],
    skills: [
      { id: "policy-review:1", skill: "policy-review", version: 1, active: true, threshold: 0,
        instructions: "Review the insurance amendment against BRD-POL-01. Identify changes to insured exposure, coverage or location. Require human underwriting review for increased exposure. Quote the applicable control and explain missing supporting evidence. Never issue a policy or approve an exception.",
        requirement: "BRD-POL-01: Coverage increases require underwriting review before issue.", controlId: "POL-EXPOSURE-01", createdAt: now, actor: "VRO playbook" },
      { id: "benefit-assurance:1", skill: "benefit-assurance", version: 1, active: true, threshold: 60,
        instructions: "Validate the VRO baseline and annual financial bridge with deterministic calculations. Check conversion dependencies, named ownership and evidence. Distinguish capacity from cash. Recommend dated owner actions for leakage. Prepare a Finance review brief without claiming Finance approval.",
        requirement: "BRD-VAL-01: Cash benefit must reconcile to an approved baseline and evidenced conversion actions.", controlId: "VAL-CONVERSION-01", createdAt: now, actor: "VRO playbook" },
    ],
    skillRuns: [], reviews: [], gates: [], recommendationReviews: [], events: [],
    opportunityGatekeeperRuns: [],
  };
}

export function parseVroPortfolio(raw: unknown, configId: string): VroPortfolioState {
  const state = raw as VroPortfolioState;
  if (!state || state.schemaVersion !== 1 || state.configId !== configId || configId !== ALLIANZ_VRO_CONFIG_ID ||
      !Number.isInteger(state.version) || state.version < 1 ||
      !["benefits", "actions", "skills", "skillRuns", "reviews", "gates", "recommendationReviews", "events"].every(k => Array.isArray((state as any)[k])))
    throw new VroInputError("Invalid or foreign VRO portfolio workspace.");
  const parsed = stateSchema.parse(state);
  if (parsed.skillRuns.some(run => run.snapshot && (run.snapshot.configId !== configId ||
      run.snapshot.skillVersionId !== run.skillVersionId)))
    throw new VroInputError("The VRO run snapshot does not belong to this workspace.");
  return parsed;
}
export function applyVroPortfolio(raw: VroPortfolioState, rawEnvelope: VroPortfolioEnvelope, actor: string, now = new Date().toISOString()): VroPortfolioState {
  const state = structuredClone(parseVroPortfolio(raw, ALLIANZ_VRO_CONFIG_ID));
  const envelope = portfolioEnvelopeSchema.parse(rawEnvelope);
  const prior = state.events.find(e => e.id === envelope.id);
  const signature = JSON.stringify(envelope.command);
  if (prior) {
    if (prior.command !== signature) throw new VroConflictError("Command ID already used with different inputs.");
    return state;
  }
  if (state.version !== envelope.expectedVersion) throw new VroConflictError("The workspace changed. Refresh before saving.");
  const c = envelope.command;
  const benefitFor = (id: string) => {
    const found = state.benefits.find(b => b.id === id);
    if (!found) throw new VroInputError("Benefit not found in this workspace.");
    return found;
  };
  if (c.type === "save_benefit") {
    const old = state.benefits.find(b => b.id === c.benefit.id);
    if (old) {
      const { version: _version, adopted: _adopted, ...editable } = old;
      if (canonicalJson(editable) === canonicalJson(c.benefit))
        throw new VroInputError("Record a change to the value, ownership, target or source before saving a new benefit version.");
    }
    const next = { ...c.benefit,
      version: (old?.version || 0) + 1, adopted: old?.adopted || false };
    state.benefits = [next, ...state.benefits.filter(b => b.id !== next.id)];
  } else if (c.type === "adopt_benefit") {
    const b = benefitFor(c.benefitId);
    b.projectId = c.projectId; b.adopted = true; b.version++;
  } else if (c.type === "save_action") {
    benefitFor(c.action.benefitId);
    if (!Number.isFinite(Date.parse(`${c.action.dueDate}T00:00:00Z`)) || new Date(`${c.action.dueDate}T00:00:00Z`).toISOString().slice(0, 10) !== c.action.dueDate)
      throw new VroInputError("A valid due date is required.");
    if (c.action.status === "done" && c.action.evidence.trim().length < 10) throw new VroInputError("Record the supporting result before completing an action.");
    const old = state.actions.find(a => a.id === c.action.id);
    if (old && canonicalJson(old) === canonicalJson(c.action))
      throw new VroInputError("Record a change or new supporting evidence before saving this action.");
    state.actions = [c.action, ...state.actions.filter(a => a.id !== c.action.id)];
    benefitFor(c.action.benefitId).version++;
  } else if (c.type === "review") {
    const b = benefitFor(c.benefitId);
    const latestFinance = state.reviews.find(r => r.benefitId === b.id && r.benefitVersion === b.version && r.kind === "finance");
    if (c.kind === "finance" && latestFinance?.decision === "return")
      throw new VroInputError("Finance returned this benefit version. Record a material value or conversion-action change before requesting Finance again.");
    if (c.kind === "finance" && c.decision === "approve") {
      if (!approvedVroBaseline(state, b))
        throw new VroInputError("Approve the current baseline before Finance sign-off.");
      if (state.actions.some(a => a.benefitId === b.id && a.status !== "done" && a.cadence !== "quarterly"))
        throw new VroInputError("Resolve the conversion actions before Finance sign-off.");
      if (c.amount > Math.max(0, calculateVroValue(b.inputs).annualCashValue))
        throw new VroInputError("The signed benefit exceeds the current annual cash model.");
    }
    state.reviews.unshift({ id: envelope.id, benefitId: b.id, benefitVersion: b.version, kind: c.kind,
      decision: c.decision, amount: c.kind === "finance" && c.decision === "approve" ? c.amount : 0, notes: c.notes, actor, at: now, snapshot: structuredClone(b) });
  } else if (c.type === "gate") {
    benefitFor(c.benefitId);
    state.gates.unshift({ id: envelope.id, benefitId: c.benefitId, decision: c.decision, notes: c.notes, actor, at: now });
  } else if (c.type === "recommendation") {
    state.recommendationReviews = [{ id: c.recommendationId, status: c.status, actor, at: now }, ...state.recommendationReviews.filter(r => r.id !== c.recommendationId)];
  } else if (c.type === "draft_skill") {
    const version = Math.max(0, ...state.skills.filter(s => s.skill === c.skill).map(s => s.version)) + 1;
    state.skills.unshift({ id: `${c.skill}:${version}`, skill: c.skill, version, active: false, threshold: c.threshold,
      instructions: c.instructions, requirement: c.requirement, controlId: c.controlId, createdAt: now, actor });
  } else if (c.type === "activate_skill") {
    const skill = state.skills.find(s => s.id === c.versionId);
    if (!skill) throw new VroInputError("Skill version not found.");
    if (!state.skillRuns.some(r => r.skillVersionId === skill.id && r.status === "completed"))
      throw new VroInputError("Test this skill version against a saved example before activation.");
    state.skills.forEach(s => { if (s.skill === skill.skill) s.active = s.id === skill.id; });
  }
  const adoptedKeys = new Set<string>();
  for (const b of state.benefits.filter(b => b.adopted && b.projectId)) {
    const key = `${b.projectId}:${b.baselinePeriod.toLowerCase()}`;
    if (adoptedKeys.has(key)) throw new VroInputError("This project already has a VRO benefit for that baseline period. Update its value bridge instead of counting another copy.");
    adoptedKeys.add(key);
  }
  state.version++;
  state.events.unshift({ id: envelope.id, command: signature, type: c.type, actor, at: now, summary: c.type.replaceAll("_", " ") });
  return state;
}
export function vroPortfolioTotals(state: VroPortfolioState) {
  const linked = state.benefits.filter(b => b.adopted && b.projectId);
  // Annualized totals must never add benefits from different baseline periods.
  const period = linked.find(b => b.baselinePeriod.toLowerCase() === "annual")?.baselinePeriod || linked[0]?.baselinePeriod || "Annual";
  const seen = new Set<string>();
  const adopted = state.benefits.filter(b => {
    const key = `${b.projectId}:${b.baselinePeriod.toLowerCase()}`;
    if (!b.adopted || !b.projectId || b.baselinePeriod.toLowerCase() !== period.toLowerCase() || seen.has(key)) return false;
    seen.add(key); return true;
  });
  let forecast = 0, delivered = 0, atRisk = 0;
  for (const b of adopted) {
    const cash = calculateVroValue(b.inputs).annualCashValue;
    forecast += cash;
    const lastReview = state.reviews.find(r => r.benefitId === b.id && r.benefitVersion === b.version && r.kind === "finance");
    if (lastReview?.decision === "approve") delivered += lastReview.amount;
    else if (state.actions.some(a => a.benefitId === b.id && a.status !== "done" && a.cadence !== "quarterly")) atRisk += Math.max(0, cash);
  }
  return { forecast, delivered, atRisk, adoptedBenefits: adopted.length, openActions: state.actions.filter(a => a.status !== "done").length, period };
}
export interface VroRecommendation { id: string; benefitId: string; title: string; reason: string; action: string; priority: "high" | "medium"; projectId: string | null;
  stale?: boolean; staleReasons?: string[] }
export function vroSkillRunRecommendations(benefit: VroBenefit, skill: VroSkillVersion,
  findings: VroSkillRun["findings"]): VroRecommendation[] {
  return findings.filter(finding => !finding.passed).map(finding => ({
    id: `${benefit.id}:skill:${skill.id}:${finding.controlId}`, benefitId: benefit.id, projectId: benefit.projectId,
    title: `Resolve control ${finding.controlId}`,
    reason: `${skill.skill} v${skill.version} · ${finding.requirement}: ${finding.message}`,
    action: skill.skill === "policy-review" ? "Review the request and route the exposure change to the authorized underwriter." :
      "Resolve the conversion finding and explicitly revalidate this benefit.", priority: "high",
  }));
}
export function vroSkillRuleFingerprint(skill: VroSkillVersion): string {
  return canonicalJson({ id: skill.id, skill: skill.skill, version: skill.version, instructions: skill.instructions,
    requirement: skill.requirement, controlId: skill.controlId, threshold: skill.threshold });
}
export function vroSkillRunFreshness(
  state: VroPortfolioState,
  run: VroSkillRun,
  currentGraphFingerprint?: string,
): { status: "fresh" | "stale" | "unknown"; reasons: string[] } {
  const snapshot = run.snapshot;
  if (!snapshot) return { status: "unknown", reasons: [] };
  const reasons: string[] = [];
  if (snapshot.ontologyVersion && snapshot.ontologyVersion !== VRO_ONTOLOGY_VERSION)
    reasons.push("ontology-version-changed");
  const currentSkill = state.skills.find(skill => skill.id === snapshot.skillVersionId);
  if (!currentSkill || vroSkillRuleFingerprint(currentSkill) !== vroSkillRuleFingerprint(snapshot.skill))
    reasons.push("skill-rule-changed");
  else if (state.skills.find(skill => skill.skill === currentSkill.skill && skill.active)?.id !== currentSkill.id)
    reasons.push("active-skill-version-changed");
  const benefit = state.benefits.find(item => item.id === run.benefitId);
  if (!benefit) reasons.push("source-input-unavailable");
  else {
    const pinnedSkill = currentSkill ? { ...currentSkill, active: snapshot.skill.active } : snapshot.skill;
    const currentInput = buildVroSkillInput(state, pinnedSkill, benefit.id,
      snapshot.input.sample as VroPolicySample | undefined);
    const savedInput = { ...snapshot.input };
    delete (savedInput as Record<string, unknown>).fingerprint;
    delete (savedInput as Record<string, unknown>).sourceGraphSnapshot;
    if (canonicalJson(currentInput) !== canonicalJson(savedInput)) reasons.push("source-input-changed");
  }
  if (currentGraphFingerprint && snapshot.sourceRevision.graphFingerprint &&
      currentGraphFingerprint !== snapshot.sourceRevision.graphFingerprint) {
    reasons.push("source-graph-changed");
  }
  return { status: reasons.length ? "stale" : "fresh", reasons };
}

export function vroRecommendations(state: VroPortfolioState, now = new Date().toISOString(), projects: VroProjectSummary[] = []): VroRecommendation[] {
  const recommendations: VroRecommendation[] = [];
  for (const b of state.benefits) {
    const add = (key: string, title: string, reason: string, action: string, priority: "high" | "medium" = "medium") =>
      recommendations.push({ id: `${b.id}:${key}`, benefitId: b.id, projectId: b.projectId, title, reason, action, priority });
    if (b.current < b.target) add("kpi", "Close the operational target gap", `${b.metric}: ${b.current}${b.unit} against ${b.target}${b.unit}.`, "Review containment and adoption with the servicing owner.");
    const blocked = state.actions.filter(a => a.benefitId === b.id && a.status !== "done" && a.cadence !== "quarterly");
    const financeReview = state.reviews.find(r => r.benefitId === b.id && r.benefitVersion === b.version && r.kind === "finance");
    if (financeReview?.decision === "return")
      add("finance-return", "Address Finance review comments", financeReview.notes, "Provide the requested conversion records and resubmit the benefit for Finance review.", "high");
    if (blocked.length) add("conversion", "Convert released capacity into cash", `${blocked.length} conversion actions remain open; capacity is not yet an evidenced cash benefit.`, "Resolve vendor, workforce and consultation dependencies.", "high");
    for (const a of state.actions.filter(a => a.benefitId === b.id && a.status !== "done" && a.dueDate < now.slice(0, 10)))
      add(`overdue:${a.id}`, `Overdue: ${a.title}`, `${a.owner} was due on ${a.dueDate}.`, "Confirm a recovery date and accountable owner.", "high");
    if (!approvedVroBaseline(state, b))
      add("baseline", "Review the current baseline", `Baseline version ${b.version} needs review before benefit sign-off.`, "Open the baseline snapshot and record the review.");
    const project = projects.find(p => p.id === b.projectId);
    if (project && /risk|delay|blocked/i.test(project.status))
      add("delivery", "Protect value from delivery slippage", `${project.name}: ${project.status}.`, "Review delivery dependencies and the benefit start date with the project owner.", "high");
    for (const skill of state.skills.filter(s => s.active)) {
      const run = state.skillRuns.find(r => {
        const snapshot = r.input.benefit as Partial<VroBenefit> | undefined;
        return r.benefitId === b.id && r.skillVersionId === skill.id && r.status === "completed" &&
          snapshot?.id === b.id && snapshot.version === b.version;
      });
      if (!run) continue;
      recommendations.push(...vroSkillRunRecommendations(b, skill, run.findings));
    }
    for (const run of state.skillRuns.filter(item => item.benefitId === b.id && item.status === "completed")) {
      const freshness = run.freshness || vroSkillRunFreshness(state, run);
      if (freshness.status !== "stale") continue;
      for (const finding of run.findings.filter(item => !item.passed)) {
        const id = `${b.id}:stale-run:${run.id}:${finding.controlId}`;
        recommendations.push({ id, benefitId: b.id, projectId: b.projectId, stale: true, staleReasons: freshness.reasons,
          title: `Revalidate stale control ${finding.controlId}`,
          reason: `Prior ${run.skillVersionId} recommendation used a changed dependency (${freshness.reasons.join(", ")}): ${finding.message}`,
          action: "Run the current skill against the latest saved evidence before acting on this recommendation.", priority: "high" });
      }
    }
  }
  return recommendations.filter(r => state.recommendationReviews.find(v => v.id === r.id)?.status !== "dismissed");
}

export function vroActionHistory(state: Pick<VroPortfolioState, "events">, actionId: string) {
  return state.events.flatMap(event => {
    if (event.type !== "save_action") return [];
    try {
      const command = portfolioCommandSchema.parse(JSON.parse(event.command));
      return command.type === "save_action" && command.action.id === actionId
        ? [{ id: event.id, actor: event.actor, at: event.at, action: command.action }] : [];
    } catch {
      // Legacy audit records remain intact; never reconstruct an unknown action.
      return [];
    }
  });
}
export interface VroPolicySample { policy: string; location: string; requestedCover: string; currentSumInsured: number; requestedSumInsured: number; effectiveDate: string; reason: string }
export const defaultPropertySample: VroPolicySample = { policy: "AZ-PROP-60218", location: "Munich distribution centre", requestedCover: "Property and business interruption",
  currentSumInsured: 5_000_000, requestedSumInsured: 7_500_000, effectiveDate: "2026-11-01", reason: "Additional warehouse equipment and increased stock" };
export function buildVroSkillInput(state: VroPortfolioState, version: VroSkillVersion, benefitId: string,
  sample: VroPolicySample = defaultPropertySample): Record<string, unknown> {
  const benefit = state.benefits.find(item => item.id === benefitId);
  if (!benefit) throw new VroInputError("Select a benefit in this company.");
  const findings = validateVroSkill(state, version, benefit.id, sample);
  return { benefit, skill: version, sample,
    actions: state.actions.filter(action => action.benefitId === benefit.id), findings,
    reviews: state.reviews.filter(review => review.benefitId === benefit.id),
    calculations: calculateVroValue(benefit.inputs) };
}
export function validateVroSkill(state: VroPortfolioState, version: VroSkillVersion, benefitId: string, sample: VroPolicySample = defaultPropertySample): VroSkillRun["findings"] {
  const b = state.benefits.find(b => b.id === benefitId);
  if (!b) throw new VroInputError("Select a benefit in this company.");
  if (version.skill === "policy-review") {
    const increase = sample.requestedSumInsured - sample.currentSumInsured;
    return [{ controlId: version.controlId, requirement: version.requirement, passed: increase <= version.threshold,
      message: increase > version.threshold ? "Insured exposure increases beyond the configured limit. Underwriting review is required before issue." : "Requested exposure is within the configured straight-through limit." },
    { controlId: "POL-FIELDS-01", requirement: "BRD-POL-02: Request, insured location, effective date and reason must be supplied.",
      passed: !!(sample.policy && sample.location && sample.requestedCover && sample.reason && /^\d{4}-\d{2}-\d{2}$/.test(sample.effectiveDate)), message: "Check the request fields and supporting risk information." }];
  }
  const cash = calculateVroValue(b.inputs);
  const pending = state.actions.filter(a => a.benefitId === b.id && a.cadence !== "quarterly" && a.status !== "done");
  return [
    { controlId: "VAL-MATH-01", requirement: "BRD-VAL-02: Avoid duplicate value levers; calculate annual cash from net capacity.", passed: Number.isFinite(cash.annualCashValue), message: `Annual net capacity ${cash.netCapacity}; cash ${cash.annualCashValue}; conversion ${b.inputs.cashConversionPct}%.` },
    { controlId: version.controlId, requirement: version.requirement, passed: pending.length === 0 && b.inputs.cashConversionPct >= version.threshold,
      message: `${pending.length} conversion actions open. Conversion target for this skill version: ${version.threshold}%.` },
    { controlId: "VAL-OWNER-01", requirement: "BRD-VAL-03: Each benefit needs a named owner and a conversion route.", passed: !!b.owner && !!b.route, message: `${b.owner}: ${b.route}` },
  ];
}
