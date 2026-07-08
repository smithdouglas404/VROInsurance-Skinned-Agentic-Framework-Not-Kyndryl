import { storage } from "./storage";
import { createOpenProjectClientFromAdapter, type OpenProjectWorkPackage, type CreateWorkPackageInput } from "./openProjectClient";
import type { Project } from "@shared/schema";

/**
 * Outbound push: dashboard projects → OpenProject work packages.
 *
 * Each dashboard project becomes one work package in the target OpenProject
 * project. Existing work packages are matched by (normalized) subject so the
 * push is idempotent — re-running it creates nothing twice, it only creates
 * the missing ones. All content is taken verbatim from the project row
 * (no fabricated data).
 */

// ---------- Pure helpers (unit-tested) ----------

export function normalizeSubject(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

function toIsoDate(d: Date | string | null | undefined): string | undefined {
  if (!d) return undefined;
  const date = typeof d === "string" ? new Date(d) : d;
  if (isNaN(date.getTime())) return undefined;
  return date.toISOString().slice(0, 10);
}

export function projectProgressPercent(p: Project): number | undefined {
  const parsed = Number.parseInt(String(p.epicProgress ?? "").replace("%", ""), 10);
  if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) return parsed;
  if (p.timelineElapsed != null && p.timelineTotal != null && p.timelineTotal > 0) {
    const pct = Math.round((p.timelineElapsed / p.timelineTotal) * 100);
    return Math.max(0, Math.min(100, pct));
  }
  return undefined;
}

export function projectToWorkPackageInput(p: Project): CreateWorkPackageInput {
  const descLines: string[] = [];
  if (p.description) descLines.push(p.description, "");
  descLines.push(`_Pushed from Transformation Dashboard (project ${p.id})._`);
  const facts: string[] = [];
  if (p.status) facts.push(`Status: ${p.status}`);
  if (p.priority) facts.push(`Priority: ${p.priority}`);
  if (p.artName) facts.push(`ART: ${p.artName}`);
  if (p.portfolioTheme) facts.push(`Portfolio theme: ${p.portfolioTheme}`);
  if (p.budgetTotal) facts.push(`Budget: ${p.budgetSpent || "?"} / ${p.budgetTotal} ${p.budgetUnit || ""}`.trim());
  if (facts.length > 0) descLines.push("", facts.map(f => `- ${f}`).join("\n"));

  return {
    subject: p.name,
    description: descLines.join("\n"),
    startDate: toIsoDate(p.startDate),
    dueDate: toIsoDate(p.endDate),
    percentageDone: projectProgressPercent(p),
  };
}

export function planPush(projects: Project[], existing: OpenProjectWorkPackage[]): { toCreate: Project[]; skipped: Project[] } {
  const existingSubjects = new Set(existing.map(wp => normalizeSubject(wp.subject || "")));
  const toCreate: Project[] = [];
  const skipped: Project[] = [];
  for (const p of projects) {
    if (!p.name || existingSubjects.has(normalizeSubject(p.name))) {
      skipped.push(p);
    } else {
      toCreate.push(p);
      existingSubjects.add(normalizeSubject(p.name)); // dedupe within the batch too
    }
  }
  return { toCreate, skipped };
}

// ---------- Runner ----------

export interface PushResult {
  success: boolean;
  totalProjects: number;
  created: number;
  skippedExisting: number;
  errors: string[];
}

export async function pushProjectsToOpenProject(adapterId: string, openProjectProjectId: string, configId: string): Promise<PushResult> {
  const result: PushResult = { success: false, totalProjects: 0, created: 0, skippedExisting: 0, errors: [] };

  const client = await createOpenProjectClientFromAdapter(adapterId);
  if (!client) {
    result.errors.push("OpenProject adapter not found or misconfigured");
    return result;
  }

  const projects = await storage.getProjects(configId);
  result.totalProjects = projects.length;
  if (projects.length === 0) {
    result.errors.push(`No projects found for tenant config ${configId}`);
    return result;
  }

  const existing = await client.getWorkPackages(openProjectProjectId);
  const { toCreate, skipped } = planPush(projects, existing);
  result.skippedExisting = skipped.length;

  for (const p of toCreate) {
    try {
      await client.createWorkPackage(openProjectProjectId, projectToWorkPackageInput(p));
      result.created++;
    } catch (error: any) {
      result.errors.push(`"${p.name}": ${error.message}`);
    }
  }

  if (result.created > 0) {
    try {
      await storage.createNotification({
        type: "success",
        title: "Projects pushed to OpenProject",
        message: `Created ${result.created} work package(s) in OpenProject project "${openProjectProjectId}" (${result.skippedExisting} already existed).`,
        severity: "info",
        source: "openproject_push",
        sourceId: openProjectProjectId,
      }); // scoped-exempt
    } catch (e: any) {
      result.errors.push(`Notification failed: ${e.message}`);
    }
  }

  result.success = result.errors.length === 0;
  return result;
}
