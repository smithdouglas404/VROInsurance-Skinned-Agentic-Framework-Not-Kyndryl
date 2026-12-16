import { and, eq, sql } from "drizzle-orm";
import { db } from "./db";
import {
  whiteLabelConfigs, divisions, portfolios, valueStreams, arts, teams, projects,
  epics, features, stories, tasks, resources, milestones, dependencies, risks,
  projectFinancials, kpis, businessCases,
} from "../shared/schema";
import {
  ALLIANZ_STREAMS, ALLIANZ_WORK_PACKAGES, modeledAllianzStream, type AllianzStream,
} from "./allianzPortfolioCatalog";

const writableTables = [
  "projects", "epics", "features", "stories", "tasks", "resources", "milestones",
  "dependencies", "risks", "project_financials", "kpis", "business_cases", "arts", "teams",
] as const;
const linkFields = new Set(["valueStreamId", "portfolioId", "artId", "artName", "teamId"]);
export const protectedProjectContent = (project: Record<string, unknown>) =>
  JSON.stringify(Object.fromEntries(Object.entries(project).filter(([key]) => !linkFields.has(key))));

function addDays(date: Date, days: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

/**
 * Explicit development-only, additive enrichment. No startup hook, no reapply,
 * no AI request, no deletion and no reassignment of owner-created projects.
 */
export async function expandAllianzPortfolio(
  configId: string,
  now = new Date(),
  database: typeof db = db,
) {
  if (process.env.REPLIT_DEPLOYMENT === "1" || process.env.NODE_ENV === "production") {
    throw new Error("This portfolio expansion is development-only; production promotion is a separate operation.");
  }
  const result = await database.transaction(async tx => {
    const [config] = await tx.select().from(whiteLabelConfigs)
      .where(eq(whiteLabelConfigs.id, configId)).for("update");
    if (!config || config.companyName.trim().toLowerCase() !== "allianz") {
      throw new Error("Explicit Allianz tenant required; active-company selection is not sufficient.");
    }
    const facts = typeof config.groundedFacts === "string"
      ? JSON.parse(config.groundedFacts) : config.groundedFacts;
    if (!facts?.documentSnapshotHash) throw new Error("Allianz report grounding is required.");
    const anchors = JSON.stringify({
      objectives: facts.strategicObjectives, capabilities: facts.capabilities, initiatives: facts.initiatives,
    }).toLowerCase();
    for (const spec of ALLIANZ_WORK_PACKAGES) {
      if (!anchors.includes(spec.anchor.toLowerCase())) throw new Error(`Missing report rationale: ${spec.anchor}`);
    }

    const snapshotOtherTenants = async () => {
      const result: Record<string, unknown> = {};
      for (const table of writableTables) {
        const rows = await tx.execute(sql`
          SELECT COUNT(*)::int AS count,
            md5(COALESCE(string_agg(md5(to_jsonb(t)::text), '' ORDER BY id), '')) AS digest
          FROM ${sql.identifier(table)} t WHERE config_id IS DISTINCT FROM ${configId}
        `);
        result[table] = rows.rows[0];
      }
      return JSON.stringify(result);
    };
    const otherTenantsBefore = await snapshotOtherTenants();
    const original = await tx.select().from(projects).where(eq(projects.configId, configId));
    const originalContent = new Map(original.map(p => [p.id, protectedProjectContent(p)]));
    const tenantDivisions = await tx.select().from(divisions).where(eq(divisions.configId, configId));
    const tenantPortfolios = await tx.select().from(portfolios).where(eq(portfolios.configId, configId));
    const streams = await tx.select().from(valueStreams).where(eq(valueStreams.configId, configId));
    const portfolioIds = new Set(tenantPortfolios.map(p => p.id));
    const scopes = new Map<AllianzStream, {
      streamId: string; portfolioId: string; artId: string; artName: string; teamId: string; teamName: string;
    }>();
    // Resolve all required references before any write. Never borrow a foreign tenant's hierarchy.
    for (const [key, name] of Object.entries(ALLIANZ_STREAMS)) {
      const matches = streams.filter(s => s.name === name);
      if (matches.length !== 1 || !matches[0].portfolioId || !portfolioIds.has(matches[0].portfolioId)) {
        throw new Error(`Expected one tenant-local stream and portfolio for ${name}`);
      }
      scopes.set(key as AllianzStream, {
        streamId: matches[0].id, portfolioId: matches[0].portfolioId,
        artId: `${configId}-modeled-flow-art-${key}`, artName: `${name} cross-division delivery ART`,
        teamId: `${configId}-modeled-flow-team-${key}`, teamName: `${name} delivery team`,
      });
    }
    const resolved = ALLIANZ_WORK_PACKAGES.map(spec => {
      const matches = tenantDivisions.filter(d => d.id.endsWith(`-${spec.division}`));
      if (matches.length !== 1) throw new Error(`Expected one Allianz division for ${spec.division}`);
      return { spec, division: matches[0], scope: scopes.get(spec.stream)! };
    });
    const priorAssignments = { ...(facts.allianzPortfolioExpansion?.priorAssignments ?? {}) };
    const plannedIds = new Set(ALLIANZ_WORK_PACKAGES.map(s => s.slug));
    for (const spec of ALLIANZ_WORK_PACKAGES) {
      for (const dep of spec.dependsOn) if (!plannedIds.has(dep)) throw new Error(`Unknown proposed dependency: ${dep}`);
      const id = `${configId}-modeled-work-${spec.slug}`;
      if (original.some(p => p.name === spec.name && p.id !== id)) {
        throw new Error(`Existing project with different identity: ${spec.name}; reconcile explicitly.`);
      }
    }
    for (const scope of scopes.values()) {
      await tx.insert(arts).values({
        id: scope.artId, configId, valueStreamId: scope.streamId, portfolioId: scope.portfolioId,
        name: scope.artName, description: "Proposed cross-division delivery coordination. Modeled organizational assignment, not a disclosed Allianz ART.",
      }).onConflictDoNothing();
      await tx.insert(teams).values({
        id: scope.teamId, configId, artId: scope.artId, name: scope.teamName, type: "shared-services",
        description: "Proposed delivery role pool; staffing, capacity and named owners are not confirmed.",
      }).onConflictDoNothing();
    }
    let reassigned = 0;
    for (const project of original) {
      // Preserve owner edits on subsequent runs, including edits to modeled rows.
      if (priorAssignments[project.id]) continue;
      const target = modeledAllianzStream(project)
        ?? (project.id.endsWith("-PROJ-DORA-IMPL") ? "risk"
          : project.id.endsWith("-PROJ-CLIMATE-ADAPT") ? "climate" : null);
      if (!target) continue;
      const scope = scopes.get(target)!;
      if (project.valueStreamId === scope.streamId) continue;
      priorAssignments[project.id] = Object.fromEntries(
        Object.entries(project).filter(([key]) => linkFields.has(key)),
      );
      await tx.update(projects).set({
        valueStreamId: scope.streamId, portfolioId: scope.portfolioId,
        artId: scope.artId, artName: scope.artName, teamId: scope.teamId,
      }).where(and(eq(projects.id, project.id), eq(projects.configId, configId)));
      if (project.epicId) {
        await tx.update(epics).set({ valueStreamId: scope.streamId, portfolioId: scope.portfolioId })
          .where(and(eq(epics.id, project.epicId), eq(epics.configId, configId)));
      }
      reassigned++;
    }

    let inserted = 0;
    for (const { spec, division, scope } of resolved) {
      const id = `${configId}-modeled-work-${spec.slug}`;
      const existing = original.find(p => p.id === id);
      // Idempotent: never overwrite a project's owner edits or reset its children.
      if (existing) continue;
      const evidence = `Proposed planning assumption, not a company-reported initiative. Strategic rationale: Allianz Annual Report 2025, extracted "${spec.anchor}". The report supports the rationale, not this work package, its stream assignment, dates, staffing or targets.`;
      const start = addDays(now, 14);
      const finish = addDays(start, spec.stream === "risk" || spec.stream === "operations" ? 270 : 210);
      const epicId = `${id}-epic`;
      await tx.insert(projects).values({
        id, configId, name: spec.name, description: `${spec.purpose}\n\n${evidence}`,
        divisionId: division.id, businessUnitId: division.id, portfolioId: scope.portfolioId,
        valueStreamId: scope.streamId, artId: scope.artId, artName: scope.artName, teamId: scope.teamId,
        status: "planning", priority: spec.stream === "risk" || spec.stream === "climate" ? "high" : "medium",
        startDate: start, endDate: finish, safeStage: "funnel", epicId, epicName: spec.name,
        budgetUnit: "€M", budgetTotal: null, budgetSpent: null,
        expectedRoi: null, predictability: null, velocity: null, flowEfficiency: null,
        okrObjective: spec.anchor, okrKeyResult: `Define and approve a baseline and target for ${spec.measure.toLowerCase()}.`,
        scopeTotal: 9, scopeUnit: "planned_stories", deliverablesTotal: 3,
        nextMilestone: "Scope, sponsor and baseline review",
        aiInsight: "Modeled portfolio initiative. Proposed scope and schedule only; delivery actuals, budget, sponsor approval and outcome targets are not established.",
        riskMitigation: "Require sponsor approval, data-access review and measured baselines before implementation.",
      });
      await tx.insert(epics).values({
        id: epicId, configId, portfolioId: scope.portfolioId, valueStreamId: scope.streamId,
        name: spec.name, description: `${spec.purpose} ${evidence}`, type: "business", status: "funnel",
        hypothesis: spec.purpose, expectedOutcome: `Measure ${spec.measure.toLowerCase()} against an approved baseline; no result claimed.`,
        acceptanceCriteria: "Sponsor-approved scope, validated controls and an independently measured outcome baseline.",
      });
      for (const [fi, name] of spec.features.entries()) {
        const featureId = `${id}-feature-${fi}`;
        await tx.insert(features).values({
          id: featureId, configId, projectId: id, name, status: "backlog",
          description: `Proposed work package: ${name}. ${spec.purpose}`,
          acceptanceCriteria: `Demonstrate ${name.toLowerCase()} with approved business examples and retained review evidence.`,
        });
        for (const [si, phase] of ["Business rules and evidence", "Workflow and control implementation", "Acceptance and outcome instrumentation"].entries()) {
          const storyId = `${featureId}-story-${si}`;
          await tx.insert(stories).values({
            id: storyId, configId, featureId, projectId: id, name: `${name}: ${phase}`,
            description: `Proposed ${phase.toLowerCase()} for ${name.toLowerCase()}; validate with the ${division.name} business owner.`,
            status: "backlog", assignedTeam: scope.teamName,
            acceptanceCriteria: "Business owner reviews representative cases, exceptions and evidence; no release until approval is recorded.",
          });
          for (const [ti, task] of ["Prepare business cases and control evidence", "Review exceptions and record acceptance"].entries()) {
            await tx.insert(tasks).values({
              id: `${storyId}-task-${ti}`, configId, storyId, featureId, projectId: id,
              name: `${task}: ${name}`, description: `Proposed task supporting ${phase.toLowerCase()}.`,
              status: "todo", assignee: null, effortHours: null,
            });
          }
        }
      }
      for (const [i, role] of ["Business owner", "Insurance / investment analyst", "Solution architect", "Data engineer", "Control and privacy reviewer", "Acceptance test lead"].entries()) {
        await tx.insert(resources).values({
          id: `${id}-role-${i}`, configId, projectId: id, name: `Proposed ${role} role`,
          role, team: scope.teamName, allocation: null, costRate: null,
        });
      }
      for (const [i, name] of ["Scope, sponsor and baseline review", "Control and workflow design review", "Pilot acceptance and measurement readiness", "Release approval and handover"].entries()) {
        await tx.insert(milestones).values({
          id: `${id}-milestone-${i}`, configId, projectId: id, name, status: "pending",
          targetDate: addDays(start, Math.round((finish.getTime() - start.getTime()) / 86400000 * (i + 1) / 4)),
          deliverables: `Proposed milestone; dates require owner confirmation. ${spec.features.join("; ")}.`,
        });
      }
      for (const dep of spec.dependsOn) {
        await tx.insert(dependencies).values({
          id: `${id}-depends-${dep}`, configId, projectId: id,
          targetProjectId: `${configId}-modeled-work-${dep}`, name: `Proposed prerequisite: ${ALLIANZ_WORK_PACKAGES.find(s => s.slug === dep)!.name}`,
          dependencyType: "prerequisite", status: "pending",
          description: "Modeled sequencing assumption. Confirm interface, ownership and acceptance before committing the delivery plan.",
        });
      }
      await tx.insert(risks).values({
        id: `${id}-risk`, configId, projectId: id, name: "Scope, evidence and sponsor approval not yet established",
        probability: "medium", impact: "high",
        mitigation: "Planning work package has no confirmed budget, approved targets or recorded delivery actuals. Review the strategic rationale and proposed scope with the business owner before funding or execution.",
      });
      await tx.insert(projectFinancials).values({ id: `${id}-financials`, projectId: id, configId });
      await tx.insert(kpis).values({
        id: `${id}-kpi`, configId, projectId: id, businessUnitId: division.id, name: spec.measure,
        description: "Proposed outcome measure. Baseline, actual and approved target are not yet established.",
        currentValue: null, targetValue: null, baselineValue: null, unit: spec.unit,
        dataSource: `Proposed planning assumption; measurement design requires owner approval. ${spec.anchor} is strategic rationale, not KPI evidence.`,
      });
      await tx.insert(businessCases).values({
        id: `${id}-case`, configId, name: spec.name, description: spec.purpose, status: "draft",
        divisionId: division.id, divisionName: division.name, linkedProjects: [id],
        source: evidence, governanceStage: "funnel", riskLevel: "medium",
        goNoGoScore: "0/3", goNoGoCriteria: [
          { id: "sponsor", name: "Sponsor-approved scope", met: false },
          { id: "budget", name: "Validated investment and funding", met: false },
          { id: "baseline", name: "Measured baseline and approved outcome target", met: false },
        ],
      });
      inserted++;
    }
    const after = await tx.select().from(projects).where(eq(projects.configId, configId));
    for (const project of original) {
      const current = after.find(p => p.id === project.id);
      if (!current || protectedProjectContent(current) !== originalContent.get(project.id)) {
        throw new Error(`Original project content changed unexpectedly: ${project.id}`);
      }
    }
    const themeMap = Object.fromEntries(after.filter(p => p.valueStreamId).map(p => [p.id, p.valueStreamId]));
    await tx.update(whiteLabelConfigs).set({
      groundedFacts: JSON.stringify({
        ...facts, valueStreamThemeMap: themeMap, valueStreamThemesAt: now.toISOString(),
        allianzPortfolioExpansion: {
          ...facts.allianzPortfolioExpansion, priorAssignments,
          documentSnapshotHash: facts.documentSnapshotHash,
          rationale: "Explicit proposed work packages and capability-based cross-division delivery assignments; no per-division project quota.",
          projects: ALLIANZ_WORK_PACKAGES, appliedAt: now.toISOString(),
        },
      }),
    }).where(eq(whiteLabelConfigs.id, configId));
    if (otherTenantsBefore !== await snapshotOtherTenants()) throw new Error("Other-tenant content changed; transaction rolled back.");
    return {
      before: original.length, after: after.length, inserted, reassigned,
      streams: streams.map(s => ({ name: s.name, projects: after.filter(p => p.valueStreamId === s.id).length }))
        .sort((a, b) => b.projects - a.projects),
      preservedOriginalProjects: original.length, otherTenantContentUnchanged: true,
    };
  });
  const { reconcileAllianzWorkPackageVariation } = await import("./allianzWorkPackageVariation");
  return { ...result, ...await reconcileAllianzWorkPackageVariation(configId, now, database) };
}