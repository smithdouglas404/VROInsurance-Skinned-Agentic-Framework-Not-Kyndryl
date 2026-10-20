import { z } from "zod";

const url = z.string().trim().url().max(2000).refine(v => /^https?:\/\//i.test(v), "Use an HTTP(S) source URL.");
const numeric = z.number().finite().min(-1e12).max(1e12).nullable();
export const reportUpdateDraftSchema = z.object({
  sourceKeyResultId: z.string().min(1).max(250),
  year: z.number().int().min(2020).max(2100),
  quarter: z.number().int().min(1).max(4).nullable(),
  kind: z.enum(["actual", "guidance"]),
  current: numeric, target: numeric, baseline: numeric,
  baselinePeriod: z.string().trim().max(40),
  asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sourceUrls: z.array(url).min(1).max(5),
  notes: z.string().trim().min(5).max(3000),
}).strict().superRefine((d, ctx) => {
  const invalid = (message: string) => ctx.addIssue({ code: "custom", message });
  if (d.target !== null && d.target <= 0) invalid("Use a positive directional target, or leave the target empty for an observation-only result.");
  if (d.kind === "guidance" && (d.current !== null || d.target === null)) invalid("Guidance needs a target and cannot contain an actual result.");
  if (d.kind === "actual" && d.current === null) invalid("An actual disclosure needs a measured result.");
  const date = new Date(d.asOfDate + "T00:00:00.000Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== d.asOfDate) invalid("Use a valid disclosure date.");
  if (d.kind === "actual" && (date.getUTCFullYear() !== d.year || (d.quarter !== null && Math.floor(date.getUTCMonth() / 3) + 1 !== d.quarter)))
    invalid("The measurement date must fall inside the selected reporting period.");
  if (d.baseline !== null) {
    const period = /^FY(\d{4})(?: Q([1-4]))?$/.exec(d.baselinePeriod);
    if (!period || Number(period[1]) > d.year || (period[2] ? Number(period[2]) : null) !== d.quarter)
      invalid("Use a comparable baseline period, such as FY2025 Q1 for a Q1 result, or FY2025 for a full-year result.");
  } else if (d.baselinePeriod) invalid("Enter a baseline value with its period, or leave both empty.");
});
export type ReportUpdateDraft = z.infer<typeof reportUpdateDraftSchema>;
export const reportPeriod = (draft: Pick<ReportUpdateDraft, "year" | "quarter">) => `FY${draft.year}${draft.quarter ? ` Q${draft.quarter}` : ""}`;
export type ReportMetricSnapshot = {
  id: string; okrId: string; configId: string | null; description: string; metricName: string | null;
  currentValue: string | null; targetValue: string | null; baselineValue: string | null; unit: string | null;
  progress: string | null; dataSource: string | null; dataSourceUrl: string | null; lastMeasuredDate: string | null;
};
export type ReportObjectiveSnapshot = {
  id: string; configId: string | null; objective: string; fiscalYear: string | null; businessUnitId: string | null;
};
export type ReportUpdatePreview = {
  hash: string; draft: ReportUpdateDraft; period: string; direction: "higher" | "lower";
  source: ReportMetricSnapshot; sourceObjective: ReportObjectiveSnapshot;
  before: ReportMetricSnapshot | null; next: ReportMetricSnapshot; objective: ReportObjectiveSnapshot;
};
export type ReportUpdateRecord = {
  id: string; configId: string; status: "pending" | "approved" | "rejected";
  submittedBy: string; submittedAt: string; preview: ReportUpdatePreview;
  decision: { actor: string; at: string; notes: string } | null;
};
export type ReportUpdateReply = {
  configId: string; canEdit: boolean; records: ReportUpdateRecord[];
  sources: { id: string; objective: string; metric: string; unit: string | null }[];
};
