import { generateObject } from "ai";
import { z } from "zod";
import { getAnthropic } from "./aiModels";
import { db } from "./db";
import { openprojectSnapshots } from "@shared/schema";
import { eq } from "drizzle-orm";
import { storage } from "./storage";
import { OpenProjectClient, type OpenProjectWorkPackage, createOpenProjectClientFromAdapter } from "./openProjectClient";

/**
 * OpenProject Review Agent
 *
 * When a work package changes in OpenProject (detected by diffing the current
 * state against the last stored snapshot), an AI agent reviews the change and
 * produces an insight, a recommendation, and methodology recommendation(s).
 * The review is pushed back to the OpenProject record as a comment immediately
 * ("ASAP") within the same sync cycle.
 *
 * Grounding rule: the review is derived ONLY from the actual field changes and
 * the work package's own data — the prompt forbids invented figures.
 */

// ---------- Pure helpers (unit-tested) ----------

/** Fields we track for change detection. */
export interface TrackedFields {
  subject: string;
  status: string;
  percentageDone: number;
  dueDate: string;
  startDate: string;
  priority: string;
  assignee: string;
}

export interface FieldChange {
  field: keyof TrackedFields;
  from: string | number;
  to: string | number;
}

export interface ChangedWorkPackage {
  workPackage: OpenProjectWorkPackage;
  isNew: boolean;
  changes: FieldChange[];
}

export function toTrackedFields(wp: OpenProjectWorkPackage): TrackedFields {
  return {
    subject: wp.subject || "",
    status: wp.status || "",
    percentageDone: wp.percentageDone ?? 0,
    dueDate: wp.dueDate || "",
    startDate: wp.startDate || "",
    priority: wp.priority || "",
    assignee: wp.assignee || "",
  };
}

export type Snapshot = Record<string, TrackedFields>;

/**
 * Diff the current work packages against the previous snapshot.
 * Returns only work packages that are new or have at least one tracked-field change.
 */
export function diffWorkPackages(prev: Snapshot, current: OpenProjectWorkPackage[]): ChangedWorkPackage[] {
  const changed: ChangedWorkPackage[] = [];
  for (const wp of current) {
    const key = String(wp.id);
    const now = toTrackedFields(wp);
    const before = prev[key];
    if (!before) {
      changed.push({ workPackage: wp, isNew: true, changes: [] });
      continue;
    }
    const changes: FieldChange[] = [];
    for (const field of Object.keys(now) as (keyof TrackedFields)[]) {
      if (now[field] !== before[field]) {
        changes.push({ field, from: before[field], to: now[field] });
      }
    }
    if (changes.length > 0) {
      changed.push({ workPackage: wp, isNew: false, changes });
    }
  }
  return changed;
}

export function buildSnapshot(current: OpenProjectWorkPackage[]): Snapshot {
  const snap: Snapshot = {};
  for (const wp of current) {
    snap[String(wp.id)] = toTrackedFields(wp);
  }
  return snap;
}

export interface WorkPackageReview {
  insight: string;
  recommendation: string;
  methodologyRecommendations: string[];
}

/** Format the AI review as a markdown comment for OpenProject. */
export function formatReviewComment(review: WorkPackageReview, changes: FieldChange[], isNew: boolean): string {
  const lines: string[] = [];
  lines.push("**Transformation Dashboard — AI Delivery Review**");
  lines.push("");
  if (isNew) {
    lines.push("_Trigger: new work package detected during sync._");
  } else if (changes.length > 0) {
    lines.push("_Trigger: changes detected during sync:_");
    for (const c of changes) {
      lines.push(`- ${c.field}: ${c.from === "" ? "(empty)" : c.from} → ${c.to === "" ? "(empty)" : c.to}`);
    }
  }
  lines.push("");
  lines.push(`**Insight:** ${review.insight}`);
  lines.push("");
  lines.push(`**Recommendation:** ${review.recommendation}`);
  if (review.methodologyRecommendations.length > 0) {
    lines.push("");
    lines.push("**Methodology recommendations:**");
    for (const m of review.methodologyRecommendations) {
      lines.push(`- ${m}`);
    }
  }
  return lines.join("\n");
}

// ---------- AI review ----------

// All fields required — the AI-integrations gateway rejects schemas with many optional fields.
const ReviewSchema = z.object({
  insight: z.string().describe("One concise insight about what this change means for delivery, grounded ONLY in the given data"),
  recommendation: z.string().describe("One concrete, actionable recommendation for the team, grounded ONLY in the given data"),
  methodologyRecommendations: z.array(z.string()).describe("1-3 SAFe/agile methodology recommendations relevant to this change (e.g. flow, WIP, PI planning practices)"),
});

export async function generateWorkPackageReview(changed: ChangedWorkPackage): Promise<WorkPackageReview> {
  const anthropic = getAnthropic();
  const wp = changed.workPackage;

  const changeText = changed.isNew
    ? "This work package is NEW (first seen in this sync)."
    : changed.changes.map(c => `- ${c.field} changed from "${c.from}" to "${c.to}"`).join("\n");

  const context = [
    `Work package #${wp.id}: ${wp.subject}`,
    `Type: ${wp.type} | Status: ${wp.status} | Priority: ${wp.priority || "n/a"}`,
    `Progress: ${wp.percentageDone}% | Start: ${wp.startDate || "n/a"} | Due: ${wp.dueDate || "n/a"}`,
    wp.assignee ? `Assignee: ${wp.assignee}` : "Assignee: unassigned",
    "",
    "Detected change:",
    changeText,
  ].join("\n");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);
  try {
    const { object } = await generateObject({
      model: anthropic("claude-3-5-haiku-latest"),
      schema: ReviewSchema,
      system: `You are a SAFe delivery review agent embedded in an enterprise transformation dashboard.
You review a single work package change from OpenProject and produce:
1. one insight, 2. one recommendation, 3. 1-3 methodology recommendations.
STRICT GROUNDING: every fact and figure you mention must come from the provided context. Never invent dates, percentages, names, or metrics. If the data is thin, keep the review short and qualitative. Keep each item to 1-2 sentences.`,
      prompt: context,
      maxOutputTokens: 800,
      abortSignal: controller.signal,
      providerOptions: { anthropic: { structuredOutputMode: "jsonTool" } },
    });
    return object;
  } finally {
    clearTimeout(timeout);
  }
}

// ---------- Snapshot persistence ----------

async function loadSnapshot(adapterId: string, projectId: string): Promise<Snapshot> {
  const id = `${adapterId}:${projectId}`;
  const rows = await db.select().from(openprojectSnapshots).where(eq(openprojectSnapshots.id, id));
  if (rows.length === 0) return {};
  try {
    return JSON.parse(rows[0].snapshot) as Snapshot;
  } catch {
    return {};
  }
}

async function saveSnapshot(adapterId: string, projectId: string, snapshot: Snapshot): Promise<void> {
  const id = `${adapterId}:${projectId}`;
  const snapshotJson = JSON.stringify(snapshot);
  await db
    .insert(openprojectSnapshots)
    .values({ id, mcpAdapterId: adapterId, projectId, snapshot: snapshotJson, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: openprojectSnapshots.id,
      set: { snapshot: snapshotJson, updatedAt: new Date() },
    });
}

// ---------- Cycle runner (called by the scheduler and manual trigger) ----------

export interface ReviewCycleResult {
  success: boolean;
  workPackagesSeen: number;
  changesDetected: number;
  reviewsPosted: number;
  firstRunBaseline: boolean;
  errors: string[];
}

/** Cap AI reviews per cycle to bound cost/latency; remaining changes are picked up next run. */
const MAX_REVIEWS_PER_CYCLE = 5;

/** In-process lock so a scheduled run and a manual "review now" can't overlap and double-post comments. */
const activeCycles = new Set<string>();

export async function runOpenProjectReviewCycle(adapterId: string, projectId: string): Promise<ReviewCycleResult> {
  const lockKey = `${adapterId}:${projectId}`;
  if (activeCycles.has(lockKey)) {
    return {
      success: false,
      workPackagesSeen: 0,
      changesDetected: 0,
      reviewsPosted: 0,
      firstRunBaseline: false,
      errors: ["A review cycle for this project is already running — try again in a moment"],
    };
  }
  activeCycles.add(lockKey);
  try {
    return await runCycleInner(adapterId, projectId);
  } finally {
    activeCycles.delete(lockKey);
  }
}

async function runCycleInner(adapterId: string, projectId: string): Promise<ReviewCycleResult> {
  const result: ReviewCycleResult = {
    success: false,
    workPackagesSeen: 0,
    changesDetected: 0,
    reviewsPosted: 0,
    firstRunBaseline: false,
    errors: [],
  };

  const client = await createOpenProjectClientFromAdapter(adapterId);
  if (!client) {
    result.errors.push("OpenProject adapter not found or misconfigured");
    return result;
  }

  const current = await client.getWorkPackages(projectId);
  result.workPackagesSeen = current.length;

  const prev = await loadSnapshot(adapterId, projectId);
  const isFirstRun = Object.keys(prev).length === 0;

  if (isFirstRun) {
    // First run establishes the baseline — no reviews, otherwise every existing
    // work package would get an AI comment at once.
    result.firstRunBaseline = true;
    await saveSnapshot(adapterId, projectId, buildSnapshot(current));
    result.success = true;
    return result;
  }

  const changed = diffWorkPackages(prev, current);
  result.changesDetected = changed.length;

  const reviewed: Snapshot = { ...prev };
  for (const item of changed.slice(0, MAX_REVIEWS_PER_CYCLE)) {
    try {
      const review = await generateWorkPackageReview(item);
      const comment = formatReviewComment(review, item.changes, item.isNew);
      // Push back to OpenProject ASAP — same cycle as detection.
      await client.addComment(item.workPackage.id, comment);
      result.reviewsPosted++;
      // Only mark this WP as processed once its review is posted.
      reviewed[String(item.workPackage.id)] = toTrackedFields(item.workPackage);
    } catch (error: any) {
      result.errors.push(`WP #${item.workPackage.id}: ${error.message}`);
    }
  }

  // Note: changed WPs beyond the cap (or whose review failed) keep their OLD
  // snapshot entry, so they are re-detected and reviewed on the next run.
  // Unchanged WPs are identical to their previous entry, so no update needed.
  await saveSnapshot(adapterId, projectId, reviewed);

  if (result.reviewsPosted > 0) {
    try {
      await storage.createNotification({
        type: "success",
        title: "OpenProject AI Review Posted",
        message: `Reviewed ${result.reviewsPosted} changed work package(s) in project "${projectId}" and posted insights back to OpenProject.`,
        severity: "info",
        source: "openproject_review_agent",
        sourceId: projectId,
      }); // scoped-exempt
    } catch (e: any) {
      result.errors.push(`Notification failed: ${e.message}`);
    }
  }

  result.success = result.errors.length === 0;
  return result;
}
