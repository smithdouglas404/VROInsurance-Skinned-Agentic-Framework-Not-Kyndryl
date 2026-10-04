import { storage } from "./storage";
import { createOpenProjectClientFromAdapter, type OpenProjectWorkPackage, type CreateWorkPackageInput } from "./openProjectClient";
import type { Project, Feature, Story, Milestone, Dependency, Resource, Risk, Epic, ValueStream, DivisionKpi } from "@shared/schema";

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

export interface ProjectExtras {
  risks?: Risk[];
  dependencies?: Dependency[];
  resources?: Resource[];
  epic?: Epic;
  valueStreamName?: string;
}

export function projectToWorkPackageInput(p: Project, extras?: ProjectExtras): CreateWorkPackageInput {
  const descLines: string[] = [];
  if (p.description) descLines.push(p.description, "");
  descLines.push(`_Pushed from Transformation Dashboard (project ${p.id})._`);
  const facts: string[] = [];
  if (p.status) facts.push(`Status: ${p.status}`);
  if (p.priority) facts.push(`Priority: ${p.priority}`);
  if (p.artName) facts.push(`ART: ${p.artName}`);
  if (p.portfolioTheme) facts.push(`Portfolio theme: ${p.portfolioTheme}`);
  if (p.budgetTotal) facts.push(`Budget: ${p.budgetSpent || "?"} / ${p.budgetTotal} ${p.budgetUnit || ""}`.trim());
  if (extras?.valueStreamName) facts.push(`Value stream: ${extras.valueStreamName}`);
  if (facts.length > 0) descLines.push("", facts.map(f => `- ${f}`).join("\n"));

  // Portfolio epic (from the dashboard ontology) — shown verbatim.
  const epic = extras?.epic;
  if (epic) {
    descLines.push("", "## Portfolio epic");
    descLines.push(`- ${epic.name}`);
    if (epic.status) descLines.push(`- Status: ${epic.status}`);
    if (epic.progress != null && epic.progress !== "") descLines.push(`- Progress: ${epic.progress}%`);
    if (epic.wsjfScore) descLines.push(`- WSJF score: ${epic.wsjfScore}`);
  }

  // OKR alignment (stored on the project row) — OpenProject has no native OKR
  // concept, so it goes in the description verbatim.
  if (p.okrObjective || p.okrKeyResult) {
    descLines.push("", "## OKR alignment");
    if (p.okrObjective) descLines.push(`- Objective: ${p.okrObjective}`);
    if (p.okrKeyResult) descLines.push(`- Key result: ${p.okrKeyResult}`);
    if (p.okrProgress != null) descLines.push(`- Progress: ${p.okrProgress}%`);
  }

  const risks = extras?.risks || [];
  if (risks.length > 0) {
    descLines.push("", "## Risks");
    for (const r of risks) {
      const bits = [`probability: ${r.probability || "?"}`, `impact: ${r.impact || "?"}`, `status: ${r.status || "?"}`];
      if (r.owner) bits.push(`owner: ${r.owner}`);
      descLines.push(`- **${r.name}** (${bits.join(", ")})${r.mitigation ? ` — mitigation: ${r.mitigation}` : ""}`);
    }
  }

  const deps = extras?.dependencies || [];
  if (deps.length > 0) {
    descLines.push("", "## Dependencies");
    for (const d of deps) {
      descLines.push(`- **${d.name}** (${d.dependencyType || "related"}, status: ${d.status || "?"})${d.impactIfDelayed ? ` — if delayed: ${d.impactIfDelayed}` : ""}`);
    }
  }

  const resources = extras?.resources || [];
  if (resources.length > 0) {
    descLines.push("", "## Team / resources");
    for (const r of resources) {
      const bits: string[] = [r.role];
      if (r.allocation) bits.push(`${r.allocation} allocation`);
      if (r.team) bits.push(`team: ${r.team}`);
      descLines.push(`- ${r.name} — ${bits.join(", ")}`);
    }
  }

  return {
    subject: p.name,
    description: descLines.join("\n"),
    startDate: toIsoDate(p.startDate),
    dueDate: toIsoDate(p.endDate),
    percentageDone: projectProgressPercent(p),
  };
}

export function valueStreamToWorkPackageInput(vs: ValueStream, kpis: DivisionKpi[]): CreateWorkPackageInput {
  const lines: string[] = [];
  if (vs.description) lines.push(vs.description, "");
  lines.push(`_Pushed from Transformation Dashboard (value stream ${vs.id})._`);
  const facts: string[] = [];
  if (vs.type) facts.push(`Type: ${vs.type} value stream`);
  if (vs.owner) facts.push(`Owner: ${vs.owner}`);
  if (vs.leadTime) facts.push(`Lead time: ${vs.leadTime}`);
  if (vs.throughput) facts.push(`Throughput: ${vs.throughput}`);
  if (vs.customerSegment) facts.push(`Customer segment: ${vs.customerSegment}`);
  if (facts.length > 0) lines.push("", facts.map(f => `- ${f}`).join("\n"));
  if (kpis.length > 0) {
    lines.push("", "## KPIs (from linked divisions)");
    for (const k of kpis) {
      const bits: string[] = [];
      if (k.value2024 != null && k.value2024 !== "") bits.push(`2024: ${k.value2024}${k.unit || ""}`);
      else if (k.value2023 != null && k.value2023 !== "") bits.push(`2023: ${k.value2023}${k.unit || ""}`);
      if (k.target2025 != null && k.target2025 !== "") bits.push(`2025 target: ${k.target2025}${k.unit || ""}`);
      if (k.trend) bits.push(`trend: ${k.trend}`);
      lines.push(`- **${k.name}**${bits.length ? ` (${bits.join(", ")})` : ""}`);
    }
  }
  return { subject: vs.name, description: lines.join("\n") };
}

export function featurePercentDone(f: Feature): number | undefined {
  const total = Number.parseFloat(String(f.storyPoints ?? ""));
  const done = Number.parseFloat(String(f.completedPoints ?? ""));
  if (Number.isFinite(total) && total > 0 && Number.isFinite(done) && done >= 0) {
    return Math.max(0, Math.min(100, Math.round((done / total) * 100)));
  }
  return undefined;
}

export function featureToWorkPackageInput(f: Feature, parentId: number, typeId?: number): CreateWorkPackageInput {
  const lines: string[] = [];
  if (f.description) lines.push(f.description, "");
  const facts: string[] = [];
  if (f.status) facts.push(`Status: ${f.status}`);
  if (f.priority) facts.push(`Priority: ${f.priority}`);
  if (f.targetPi) facts.push(`Target PI: ${f.targetPi}`);
  if (f.storyPoints) facts.push(`Story points: ${f.completedPoints || "0"} / ${f.storyPoints}`);
  if (f.wsjfScore) facts.push(`WSJF: ${f.wsjfScore}`);
  if (facts.length > 0) lines.push(facts.map(x => `- ${x}`).join("\n"));
  if (f.acceptanceCriteria) lines.push("", `**Acceptance criteria:** ${f.acceptanceCriteria}`);
  return {
    subject: f.name,
    description: lines.join("\n") || undefined,
    parentId,
    type: typeId != null ? String(typeId) : undefined,
    percentageDone: featurePercentDone(f),
  };
}

export function storyToWorkPackageInput(s: Story, parentId: number, typeId?: number): CreateWorkPackageInput {
  const lines: string[] = [];
  if (s.description) lines.push(s.description, "");
  const facts: string[] = [];
  if (s.status) facts.push(`Status: ${s.status}`);
  if (s.storyPoints) facts.push(`Story points: ${s.storyPoints}`);
  if (s.sprint) facts.push(`Sprint: ${s.sprint}`);
  if (s.assignedTeam) facts.push(`Team: ${s.assignedTeam}`);
  if (facts.length > 0) lines.push(facts.map(x => `- ${x}`).join("\n"));
  if (s.acceptanceCriteria) lines.push("", `**Acceptance criteria:** ${s.acceptanceCriteria}`);
  return {
    subject: s.name,
    description: lines.join("\n") || undefined,
    parentId,
    type: typeId != null ? String(typeId) : undefined,
  };
}

export function milestoneToWorkPackageInput(m: Milestone, parentId: number, typeId?: number): CreateWorkPackageInput {
  const lines: string[] = [];
  const facts: string[] = [];
  if (m.status) facts.push(`Status: ${m.status}`);
  if (m.piNumber) facts.push(`PI: ${m.piNumber}`);
  if (facts.length > 0) lines.push(facts.map(x => `- ${x}`).join("\n"));
  if (m.deliverables) lines.push("", `**Deliverables:** ${m.deliverables}`);
  const iso = toIsoDate(m.targetDate);
  const isMilestoneType = typeId != null;
  return {
    subject: m.name,
    description: lines.join("\n") || undefined,
    parentId,
    type: typeId != null ? String(typeId) : undefined,
    // OpenProject milestone type uses a single `date`; other types use dueDate.
    date: isMilestoneType ? iso : undefined,
    dueDate: isMilestoneType ? undefined : iso,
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
  createdFeatures: number;
  createdStories: number;
  createdMilestones: number;
  createdValueStreams: number;
  updatedProjects: number;
  errors: string[];
}

/** Key existing work packages by (parent, normalized subject) for idempotent matching. */
export function existingKey(parentId: number | undefined | null, subject: string): string {
  return `${parentId ?? 0}|${normalizeSubject(subject || "")}`;
}

export async function pushProjectsToOpenProject(adapterId: string, openProjectProjectId: string, configId: string): Promise<PushResult> {
  const result: PushResult = {
    success: false, totalProjects: 0, created: 0, skippedExisting: 0,
    createdFeatures: 0, createdStories: 0, createdMilestones: 0, createdValueStreams: 0, updatedProjects: 0,
    errors: [],
  };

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

  // Resolve work-package type ids from THIS OpenProject instance (never hardcoded).
  let epicTypeId: number | undefined;
  let featureTypeId: number | undefined;
  let storyTypeId: number | undefined;
  let storyTypeName = "user story";
  let milestoneTypeId: number | undefined;
  let summaryTypeId: number | undefined;
  try {
    // Only types ENABLED for this OpenProject project are usable — anything
    // else is rejected with a 422. Fall back to the default type when a
    // matching type isn't enabled.
    const types = await client.getProjectTypes(openProjectProjectId);
    epicTypeId = types.find(t => t.name.toLowerCase() === "epic")?.id;
    featureTypeId = types.find(t => t.name.toLowerCase() === "feature")?.id;
    const storyType = types.find(t => t.name.toLowerCase() === "user story")
      ?? types.find(t => t.name.toLowerCase() === "task");
    storyTypeId = storyType?.id;
    if (storyType) storyTypeName = storyType.name.toLowerCase();
    milestoneTypeId = types.find(t => t.name.toLowerCase() === "milestone")?.id;
    summaryTypeId = types.find(t => t.name.toLowerCase() === "summary task")?.id;
  } catch (e: any) {
    result.errors.push(`Could not load work package types (children will use the default type): ${e.message}`);
  }

  const existing = await client.getAllWorkPackages(openProjectProjectId);
  const byKey = new Map<string, OpenProjectWorkPackage>();
  for (const wp of existing) byKey.set(existingKey(wp.parentId, wp.subject), wp);

  // When the work package already exists but its type doesn't match the
  // desired one (e.g. it was created as "Task" before Epic/Feature/User story
  // were enabled on the OpenProject project), retype it in place.
  const ensure = async (
    key: string,
    create: () => Promise<OpenProjectWorkPackage>,
    desired?: { typeId?: number; typeName: string },
  ): Promise<{ wp: OpenProjectWorkPackage; wasCreated: boolean }> => {
    const found = byKey.get(key);
    if (found) {
      if (
        desired?.typeId != null &&
        found.type &&
        found.type.toLowerCase() !== desired.typeName.toLowerCase()
      ) {
        try {
          const retyped = await client.updateWorkPackage(found.id, { type: String(desired.typeId) });
          byKey.set(key, retyped);
          return { wp: retyped, wasCreated: false };
        } catch (e: any) {
          result.errors.push(`Retype "${found.subject}" → ${desired.typeName}: ${e.message}`);
        }
      }
      return { wp: found, wasCreated: false };
    }
    const wp = await create();
    byKey.set(key, wp);
    return { wp, wasCreated: true };
  };

  // ---------- Value-stream layer (top-level parents of project Epics) ----------
  const valueStreams = await storage.getValueStreams(undefined, configId);
  const epics = await storage.getEpics(undefined, undefined, configId);
  const epicById = new Map<string, Epic>(epics.map(e => [e.id, e]));
  const vsById = new Map<string, ValueStream>(valueStreams.map(v => [v.id, v]));
  const allKpis = await storage.getDivisionKpisByConfig(configId).catch(() => [] as DivisionKpi[]);
  const kpisByDivision = new Map<string, DivisionKpi[]>();
  for (const k of allKpis) {
    if (!k.divisionId) continue;
    const arr = kpisByDivision.get(k.divisionId) ?? [];
    arr.push(k);
    kpisByDivision.set(k.divisionId, arr);
  }
  // KPIs shown on a value stream = KPIs of the divisions its projects belong to.
  const divisionsByStream = new Map<string, Set<string>>();
  for (const p of projects) {
    if (!p.valueStreamId || !p.divisionId) continue;
    const set = divisionsByStream.get(p.valueStreamId) ?? new Set<string>();
    set.add(p.divisionId);
    divisionsByStream.set(p.valueStreamId, set);
  }

  const vsWpByStreamId = new Map<string, OpenProjectWorkPackage>();
  for (const vs of valueStreams) {
    if (!vs.name) continue;
    const kpis: DivisionKpi[] = [];
    for (const divId of divisionsByStream.get(vs.id) ?? []) kpis.push(...(kpisByDivision.get(divId) ?? []));
    const input = valueStreamToWorkPackageInput(vs, kpis);
    try {
      const key = existingKey(undefined, vs.name);
      const found = byKey.get(key);
      if (found) {
        try {
          const updated = await client.updateWorkPackage(found.id, {
            description: input.description,
            type: summaryTypeId != null && found.type?.toLowerCase() !== "summary task" ? String(summaryTypeId) : undefined,
          });
          byKey.set(key, updated);
          vsWpByStreamId.set(vs.id, updated);
        } catch (e: any) {
          vsWpByStreamId.set(vs.id, found);
          result.errors.push(`Update value stream "${vs.name}": ${e.message}`);
        }
      } else {
        const wp = await client.createWorkPackage(openProjectProjectId, {
          ...input,
          type: summaryTypeId != null ? String(summaryTypeId) : undefined,
        });
        byKey.set(key, wp);
        vsWpByStreamId.set(vs.id, wp);
        result.createdValueStreams++;
      }
    } catch (e: any) {
      result.errors.push(`Value stream "${vs.name}": ${e.message}`);
    }
  }

  for (const p of projects) {
    if (!p.name) continue;
    console.log(`[OpenProjectPush] ${p.name} — created so far: ${result.created + result.createdFeatures + result.createdStories + result.createdMilestones}, errors: ${result.errors.length}`);
    try {
      const [features, milestones, deps, resources, risks] = await Promise.all([
        storage.getFeatures(p.id),
        storage.getMilestones(p.id),
        storage.getDependencies(p.id, p.configId ?? undefined),
        storage.getResources(p.id),
        storage.getRisks(p.id),
      ]);
      const vsWp = p.valueStreamId ? vsWpByStreamId.get(p.valueStreamId) : undefined;
      const input = projectToWorkPackageInput(p, {
        risks, dependencies: deps, resources,
        epic: p.epicId ? epicById.get(p.epicId) : undefined,
        valueStreamName: p.valueStreamId ? vsById.get(p.valueStreamId)?.name : undefined,
      });

      // Match the project WP whether it is top-level (legacy pushes) or
      // already parented under its value stream.
      const projectKey = existingKey(undefined, p.name);
      const parentedKey = vsWp ? existingKey(vsWp.id, p.name) : projectKey;
      const existingProjectWp = byKey.get(parentedKey) ?? byKey.get(projectKey);
      let projectWp: OpenProjectWorkPackage;
      if (existingProjectWp) {
        result.skippedExisting++;
        // Refresh the description (OKRs/risks/dependencies/resources), promote
        // the type to Epic, and parent it under its value stream.
        try {
          projectWp = await client.updateWorkPackage(existingProjectWp.id, {
            description: input.description,
            type: epicTypeId != null && existingProjectWp.type?.toLowerCase() !== "epic" ? String(epicTypeId) : undefined,
            parentId: vsWp && existingProjectWp.parentId !== vsWp.id ? vsWp.id : undefined,
          });
          byKey.set(existingKey(projectWp.parentId, p.name), projectWp);
          result.updatedProjects++;
        } catch (e: any) {
          projectWp = existingProjectWp;
          result.errors.push(`Update "${p.name}": ${e.message}`);
        }
      } else {
        projectWp = await client.createWorkPackage(openProjectProjectId, {
          ...input,
          type: epicTypeId != null ? String(epicTypeId) : undefined,
          parentId: vsWp?.id,
        });
        byKey.set(existingKey(projectWp.parentId, p.name), projectWp);
        result.created++;
      }

      for (const f of features) {
        if (!f.name) continue;
        try {
          const { wp: featureWp, wasCreated } = await ensure(
            existingKey(projectWp.id, f.name),
            () => client.createWorkPackage(openProjectProjectId, featureToWorkPackageInput(f, projectWp.id, featureTypeId)),
            featureTypeId != null ? { typeId: featureTypeId, typeName: "feature" } : undefined,
          );
          if (wasCreated) result.createdFeatures++;

          const stories = await storage.getStories(f.id);
          for (const s of stories) {
            if (!s.name) continue;
            try {
              const { wasCreated: storyCreated } = await ensure(
                existingKey(featureWp.id, s.name),
                () => client.createWorkPackage(openProjectProjectId, storyToWorkPackageInput(s, featureWp.id, storyTypeId)),
                storyTypeId != null ? { typeId: storyTypeId, typeName: storyTypeName } : undefined,
              );
              if (storyCreated) result.createdStories++;
            } catch (e: any) {
              result.errors.push(`Story "${s.name}": ${e.message}`);
            }
          }
        } catch (e: any) {
          result.errors.push(`Feature "${f.name}": ${e.message}`);
        }
      }

      for (const m of milestones) {
        if (!m.name) continue;
        try {
          const { wasCreated } = await ensure(
            existingKey(projectWp.id, m.name),
            () => client.createWorkPackage(openProjectProjectId, milestoneToWorkPackageInput(m, projectWp.id, milestoneTypeId)),
            milestoneTypeId != null ? { typeId: milestoneTypeId, typeName: "milestone" } : undefined,
          );
          if (wasCreated) result.createdMilestones++;
        } catch (e: any) {
          result.errors.push(`Milestone "${m.name}": ${e.message}`);
        }
      }
    } catch (error: any) {
      result.errors.push(`"${p.name}": ${error.message}`);
    }
  }

  const totalCreated = result.created + result.createdFeatures + result.createdStories + result.createdMilestones;
  if (totalCreated > 0) {
    try {
      await storage.createNotification({
        type: "success",
        title: "Projects pushed to OpenProject",
        message: `OpenProject project "${openProjectProjectId}": ${result.created} project(s), ${result.createdFeatures} feature(s), ${result.createdStories} story(ies), ${result.createdMilestones} milestone(s) created; ${result.skippedExisting} project(s) already existed.`,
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
