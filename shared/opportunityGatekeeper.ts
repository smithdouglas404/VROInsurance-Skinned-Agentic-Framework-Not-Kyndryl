import { z } from "zod";

/**
 * Corrected, advisory-only Opportunity Gatekeeper output contract.
 *
 * This is the versioned output schema for the `opportunity-gatekeeper` VRO skill
 * (registered in the existing versioned skills system — see `skillIds` in
 * ./vroPortfolio, and the prompt in server/vro-skills/opportunity-gatekeeper/SKILL.md).
 *
 * The gatekeeper only pre-validates and advises. The schema is the structural
 * guardrail for that: there is deliberately NO field that could reject, merge,
 * approve, advance a stage, or change funding/project/graph/source-record state —
 * and `.strict()` rejects any such field if a model tries to emit one. A person
 * makes those decisions in the VRO Action Inbox.
 *
 * Field names mirror the existing ontology (`agent_run`, `duplicate_candidate`)
 * in ./vroOntology so later projection work (F03/MAI16) can map them without
 * renaming. This module intentionally does NOT perform any projection itself.
 */

export const OPPORTUNITY_GATEKEEPER_SKILL_ID = "opportunity-gatekeeper" as const;

/** Bump when the output contract changes; pinned into every output as `schemaVersion`. */
export const OPPORTUNITY_GATEKEEPER_OUTPUT_VERSION = 1 as const;

/** The four fields an opportunity intake must answer (title, description, segment, type). */
export const opportunityRequiredField = z.enum([
  "opportunityTitle",
  "basicDescription",
  "businessSegment",
  "opportunityType",
]);

/**
 * present — a concrete value was supplied.
 * missing — left blank / not provided (a follow-up, never an automatic blocker).
 * unknown — the submitter explicitly answered "Not sure yet" (an answer, not a blank).
 */
export const requiredFieldState = z.enum(["present", "missing", "unknown"]);

// ---------------------------------------------------------------------------
// Transport (model) schema — loose. The managed structured-output endpoint
// rejects JSON Schema maxItems, so keep transport bounds simple and enforce the
// real limits in the acceptance schema below.
// ---------------------------------------------------------------------------

const requiredFieldStatusModel = z.object({
  field: opportunityRequiredField,
  state: requiredFieldState,
  evidence: z.array(z.string()),
}).strict();

const duplicateCandidateModel = z.object({
  duplicateCandidateId: z.string(),
  title: z.string(),
  rationale: z.string(),
  coverageLimit: z.string(),
  // Advisory only: the gatekeeper flags candidates for a human. It can never
  // mark them rejected/merged/confirmed.
  reviewState: z.literal("needs_human_review"),
  sourceReferences: z.array(z.string()),
}).strict();

const followUpQuestionModel = z.object({
  question: z.string(),
  required: z.boolean(),
}).strict();

const strategicFitModel = z.object({
  score: z.number().nullable(),
  evidence: z.array(z.string()),
  rationale: z.string(),
}).strict();

export const opportunityGatekeeperModelSchema = z.object({
  schemaVersion: z.literal(OPPORTUNITY_GATEKEEPER_OUTPUT_VERSION),
  authority: z.literal("advisory-only"),
  summary: z.string(),
  requiredFieldStates: z.array(requiredFieldStatusModel),
  uncertainties: z.array(z.string()),
  followUpQuestions: z.array(followUpQuestionModel),
  duplicateCandidates: z.array(duplicateCandidateModel),
  strategicFit: strategicFitModel,
}).strict();

// ---------------------------------------------------------------------------
// Acceptance (output) schema — strict + bounded + refined. This is what a saved
// gatekeeper result must satisfy.
// ---------------------------------------------------------------------------

const sourceReferenceOutput = z.string().trim().min(1).max(300);

const requiredFieldStatusOutput = z.object({
  field: opportunityRequiredField,
  state: requiredFieldState,
  evidence: z.array(sourceReferenceOutput).max(8),
}).strict();

const duplicateCandidateOutput = z.object({
  // A human-reviewable candidate must carry a stable ID to open the record.
  duplicateCandidateId: z.string().trim().min(1).max(100),
  title: z.string().trim().min(1).max(300),
  rationale: z.string().trim().min(8).max(1000),
  // The coverage/limits of the dedup search, so a reviewer knows what was and
  // was not compared.
  coverageLimit: z.string().trim().min(8).max(600),
  reviewState: z.literal("needs_human_review"),
  sourceReferences: z.array(sourceReferenceOutput).max(8),
}).strict();

const followUpQuestionOutput = z.object({
  question: z.string().trim().min(8).max(500),
  required: z.boolean(),
}).strict();

const strategicFitOutput = z.object({
  // 1–5 when evidence supports a score; null when evidence is insufficient.
  score: z.number().int().min(1).max(5).nullable(),
  evidence: z.array(sourceReferenceOutput).max(8),
  rationale: z.string().trim().min(8).max(1000),
}).strict().superRefine((fit, ctx) => {
  if (fit.score !== null && fit.evidence.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["evidence"],
      message: "A 1–5 strategic-fit score requires at least one source-linked evidence reference; otherwise return a null score.",
    });
  }
});

export const opportunityGatekeeperOutputSchema = z.object({
  schemaVersion: z.literal(OPPORTUNITY_GATEKEEPER_OUTPUT_VERSION),
  authority: z.literal("advisory-only"),
  summary: z.string().trim().min(8).max(2000),
  requiredFieldStates: z.array(requiredFieldStatusOutput).max(4),
  uncertainties: z.array(z.string().trim().min(8).max(600)).max(12),
  followUpQuestions: z.array(followUpQuestionOutput).max(12),
  duplicateCandidates: z.array(duplicateCandidateOutput).max(25),
  strategicFit: strategicFitOutput,
}).strict().superRefine((output, ctx) => {
  // Every core field must have one unambiguous state; otherwise the
  // pre-validation result cannot establish intake completeness.
  const seen = new Set<string>();
  for (const status of output.requiredFieldStates) {
    if (seen.has(status.field)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["requiredFieldStates"],
        message: `Duplicate required-field state for "${status.field}".`,
      });
    }
    seen.add(status.field);
    if (status.state !== "missing" && status.evidence.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["requiredFieldStates"],
        message: `The "${status.field}" state requires a source reference.`,
      });
    }
  }
  for (const field of opportunityRequiredField.options) {
    if (!seen.has(field)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["requiredFieldStates"],
        message: `A state is required for "${field}".`,
      });
    }
  }
});

export type OpportunityGatekeeperOutput = z.infer<typeof opportunityGatekeeperOutputSchema>;

/**
 * Advisory record wrapping one validated gatekeeper result for persistence. It
 * carries provenance (opportunity id, actor, time) and the full validated output.
 * It has no field that could approve/reject/advance an opportunity — recording a
 * result is not a lifecycle decision.
 */
export const opportunityGatekeeperRunSchema = z.object({
  id: z.string().uuid(),
  opportunityId: z.string().trim().min(1).max(100),
  at: z.string().datetime({ offset: true }),
  actor: z.string().trim().min(1).max(200),
  status: z.enum(["completed", "failed"]),
  schemaVersion: z.literal(OPPORTUNITY_GATEKEEPER_OUTPUT_VERSION),
  output: opportunityGatekeeperOutputSchema,
  error: z.string().trim().max(2000).optional(),
}).strict();

export type OpportunityGatekeeperRun = z.infer<typeof opportunityGatekeeperRunSchema>;

const gatekeeperCaptureSourceSchema = {
  executionVerified: z.literal(false),
  sourceColumnId: z.string().trim().min(1).max(200),
  sourceColumnTitle: z.string().trim().min(1).max(300),
  sourceEventId: z.string().trim().min(1).max(200),
  sourceRevision: z.string().trim().min(1).max(500),
  mappingVersion: z.string().trim().min(1).max(200),
  capturedAt: z.string().datetime({ offset: true }),
};

/**
 * A typed output observed in a Monday column is not proof that the native agent
 * executed. Keep the source and this uncertainty attached to every capture.
 */
export const opportunityGatekeeperCaptureSchema = z.discriminatedUnion("status", [
  z.object({
    ...gatekeeperCaptureSourceSchema,
    status: z.literal("validated"),
    output: opportunityGatekeeperOutputSchema,
    rawOutput: z.string().max(6000),
  }).strict(),
  z.object({
    ...gatekeeperCaptureSourceSchema,
    status: z.literal("invalid"),
    errors: z.array(z.string().trim().min(1).max(500)).min(1).max(20),
    rawOutput: z.string().max(6000),
  }).strict(),
]);
export type OpportunityGatekeeperCapture = z.infer<typeof opportunityGatekeeperCaptureSchema>;

export function captureOpportunityGatekeeperOutput(
  raw: unknown,
  source: Omit<OpportunityGatekeeperCapture, "status" | "output" | "errors" | "rawOutput">,
): OpportunityGatekeeperCapture | null {
  if (raw === null || raw === undefined || raw === "") return null;
  let parsed: unknown = raw;
  let rawOutput: string;
  if (typeof raw === "string") {
    rawOutput = raw.slice(0, 6000);
    try {
      parsed = JSON.parse(raw);
    } catch {
      return opportunityGatekeeperCaptureSchema.parse({
        ...source,
        status: "invalid",
        rawOutput,
        errors: ["Agent output is not valid JSON."],
      });
    }
  } else {
    try {
      rawOutput = JSON.stringify(raw).slice(0, 6000);
    } catch {
      rawOutput = String(raw).slice(0, 6000);
    }
  }

  const result = opportunityGatekeeperOutputSchema.safeParse(parsed);
  if (!result.success) {
    return opportunityGatekeeperCaptureSchema.parse({
      ...source,
      status: "invalid",
      rawOutput,
      errors: result.error.issues.slice(0, 20).map(issue =>
        `${issue.path.length ? issue.path.join(".") + ": " : ""}${issue.message}`.slice(0, 500)),
    });
  }
  return opportunityGatekeeperCaptureSchema.parse({
    ...source,
    status: "validated",
    output: result.data,
    rawOutput,
  });
}
