import { z } from "zod";

export const outcomeKinds = ["benefits", "customer", "roi", "goal"] as const;
export type OutcomeKind = typeof outcomeKinds[number];

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a calendar date").refine(
  (value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, "Invalid calendar date",
);
const value = z.number().finite().min(-1e15).max(1e15).nullable();
export const outcomeRecordInputSchema = z.object({
  kind: z.enum(outcomeKinds),
  subjectId: z.string().trim().min(1).max(200),
  periodStart: date,
  periodEnd: date,
  baseline: value,
  target: value,
  actual: value,
  targetApproved: z.boolean().optional(),
  targetApprovalReference: z.string().trim().max(2000).nullable().optional(),
  unit: z.string().trim().min(1).max(40),
  direction: z.enum(["higher", "lower"]),
  evidence: z.string().trim().min(1, "Evidence or assumption reference is required").max(2000),
  evidenceUrl: z.string().url().refine((url) => /^https?:\/\//i.test(url), "Use an HTTP or HTTPS URL").nullable(),
}).strict().superRefine((record, ctx) => {
  if (record.periodStart > record.periodEnd) ctx.addIssue({ code: "custom", path: ["periodEnd"], message: "End date must follow start date" });
  if (record.baseline === null && record.target === null && record.actual === null) ctx.addIssue({ code: "custom", path: ["actual"], message: "Record at least one baseline, target, or actual value" });
  const expected = record.kind === "benefits" ? "USD" : record.kind === "customer" ? "interactions" : record.kind === "roi" ? "%" : null;
  if (expected && record.unit !== expected) ctx.addIssue({ code: "custom", path: ["unit"], message: `Use ${expected} for this outcome` });
  if (record.kind !== "goal" && record.direction !== "higher") ctx.addIssue({ code: "custom", path: ["direction"], message: "This outcome uses higher-is-better comparisons" });
  if (record.kind === "roi" && record.targetApproved) {
    if (record.target === null) ctx.addIssue({ code: "custom", path: ["target"], message: "An approved ROI hurdle requires a target" });
    if (record.target === 0) ctx.addIssue({ code: "custom", path: ["target"], message: "Break-even is not an approved required return" });
    if (!record.targetApprovalReference) ctx.addIssue({ code: "custom", path: ["targetApprovalReference"], message: "Provide an approval reference for the required return" });
  } else if (record.targetApprovalReference) {
    ctx.addIssue({ code: "custom", path: ["targetApprovalReference"], message: "Approval reference requires an explicitly approved ROI target" });
  }
  if (record.kind === "customer" && [record.baseline, record.target, record.actual].some((v) => v !== null && (v < 0 || !Number.isInteger(v)))) ctx.addIssue({ code: "custom", path: ["actual"], message: "Interaction counts must be non-negative whole numbers" });
});
export type OutcomeRecordInput = z.infer<typeof outcomeRecordInputSchema>;
export interface OutcomeRecord extends OutcomeRecordInput {
  id: string;
  configId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  subjectName?: string;
}
export interface OutcomeSubject {
  kind: OutcomeKind;
  id: string;
  name: string;
  unit: string;
  direction: "higher" | "lower";
}
export interface OutcomeRecordsResponse {
  configId: string;
  canEdit: boolean;
  subjects: OutcomeSubject[];
  records: OutcomeRecord[];
}
export interface OutcomePeriod { periodStart: string; periodEnd: string }

export const outcomePeriodKey = (record: OutcomePeriod) => `${record.periodStart}/${record.periodEnd}`;
export const outcomeRecordKey = (record: Pick<OutcomeRecordInput, "kind" | "subjectId" | "periodStart" | "periodEnd">) =>
  `${record.kind}:${record.subjectId}:${outcomePeriodKey(record)}`;