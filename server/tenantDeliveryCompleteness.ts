/**
 * Deterministic, tenant-scoped delivery hierarchy remediation.
 *
 * This deliberately models delivery planning data only. It does not infer
 * company facts or people, and it preserves every non-blank seeded value.
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "./db";
import { selectStablePrimaryTeam } from "@shared/tenantRepairPolicy";
import {
  whiteLabelConfigs,
  divisions,
  divisionOkrs,
  projects,
  portfolios,
  valueStreams,
  arts,
  teams,
  programIncrements,
  epics,
  capabilities,
  features,
  stories,
  tasks,
  sprints,
  dependencies,
  risks,
  projectMetrics,
  interventions,
} from "@shared/schema";
import {
  buildModeledProjectPredictabilityMetric,
  buildPendingProjectRisk,
  labelInterventionScopeGap,
  scopedDivisionDeliveryIds,
} from "./deliverySafetyModels";
import { modeledValueStatus } from "@shared/projectStatus";
import { buildModeledDivisionPlanningOkr, formatKeyResult, parseKeyResults, serializeKeyResults } from "./keyResults";
import { findProjectEpicNameUpdates } from "./projectEpicIdentity";

type Counts = Record<string, number>;

const blank = (value: unknown): boolean =>
  value == null ||
  (typeof value === "string" &&
    (value.trim() === "" || value.trim() === "[]" || value.trim() === "{}" || value.trim() === "null"));

const hash = (value: string): number => {
  let result = 2166136261;
  for (let index = 0; index < value.length; index++) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
};

const numberFor = (seed: string, min: number, max: number): number =>
  min + (hash(seed) % (max - min + 1));

const modeledDescription = (subject: string, outcome: string): string =>
  `${subject} coordinates the delivery work needed to ${outcome}. Modeled delivery-planning content; not a reported company fact.`;

const progressFor = (status: string | null | undefined, seed: string): number => {
  const normalized = (status ?? "active").toLowerCase();
  if (/complete|done/.test(normalized)) return 100;
  if (/plan|funnel|backlog/.test(normalized)) return 0;
  if (/risk|delay|block/.test(normalized)) return numberFor(`${seed}:progress`, 35, 58);
  return numberFor(`${seed}:progress`, 48, 78);
};

const asNumber = (value: unknown, fallback: number): number => {
  const parsed = Number.parseFloat(String(value ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const dateWithin = (value: Date | null, fallback: Date): Date =>
  value && !Number.isNaN(value.getTime()) ? value : fallback;

/**
 * Completes the delivery fields and hierarchy for one tenant. Stable IDs and
 * blank-only updates make repeated calls safe.
 */
export async function ensureTenantDeliveryCompleteness(configId: string): Promise<Counts> {
  if (!configId.trim()) throw new Error("Delivery completeness requires a configId");

  return db.transaction(async (tx) => {
    const result: Counts = {
      projectsUpdated: 0,
      projectEpicNamesReconciled: 0,
      epicsInserted: 0,
      epicsUpdated: 0,
      capabilitiesUpdated: 0,
      featuresUpdated: 0,
      storiesUpdated: 0,
      sprintsInserted: 0,
      sprintsUpdated: 0,
      tasksInserted: 0,
      tasksUpdated: 0,
      dependenciesRepaired: 0,
      divisionOkrsNormalized: 0,
    };

    const configRows = await tx
      .select({ id: whiteLabelConfigs.id, aiResearchData: whiteLabelConfigs.aiResearchData })
      .from(whiteLabelConfigs)
      .where(eq(whiteLabelConfigs.id, configId));
    if (configRows.length !== 1) throw new Error(`Unknown tenant config ${configId}`);
    let businessCaseNotValued = false;
    try {
      businessCaseNotValued =
        JSON.parse(configRows[0].aiResearchData || "{}").businessCaseMode === "not-valued";
    } catch {
      businessCaseNotValued = false;
    }

    // Serialize completeness passes for this tenant, including concurrent retries.
    await tx.execute(sql`select id from white_label_configs where id = ${configId} for update`);

    const [
      divisionRows,
      projectRows,
      portfolioRows,
      valueStreamRows,
      artRows,
      teamRows,
      piRows,
      epicRowsInitial,
      capabilityRows,
      featureRows,
      storyRows,
      taskRows,
      sprintRowsInitial,
      dependencyRows,
      riskRowsInitial,
    ] = await Promise.all([
      tx.select().from(divisions).where(eq(divisions.configId, configId)),
      tx.select().from(projects).where(eq(projects.configId, configId)),
      tx.select().from(portfolios).where(eq(portfolios.configId, configId)),
      tx.select().from(valueStreams).where(eq(valueStreams.configId, configId)),
      tx.select().from(arts).where(eq(arts.configId, configId)),
      tx.select().from(teams).where(eq(teams.configId, configId)),
      tx.select().from(programIncrements).where(eq(programIncrements.configId, configId)),
      tx.select().from(epics).where(eq(epics.configId, configId)),
      tx.select().from(capabilities).where(eq(capabilities.configId, configId)),
      tx.select().from(features).where(eq(features.configId, configId)),
      tx.select().from(stories).where(eq(stories.configId, configId)),
      tx.select().from(tasks).where(eq(tasks.configId, configId)),
      tx.select().from(sprints).where(eq(sprints.configId, configId)),
      tx.select().from(dependencies).where(eq(dependencies.configId, configId)),
      tx.select().from(risks).where(eq(risks.configId, configId)),
    ]);

    const divisionIds = new Set(divisionRows.map((row) => row.id));
    const portfolioIds = new Set(portfolioRows.map((row) => row.id));
    const valueStreamIds = new Set(valueStreamRows.map((row) => row.id));
    const artIds = new Set(artRows.map((row) => row.id));
    const teamIds = new Set(teamRows.map((row) => row.id));
    const piIds = new Set(piRows.map((row) => row.id));
    const projectIds = new Set(projectRows.map((row) => row.id));
    const epicIdsInitial = new Set(epicRowsInitial.map((row) => row.id));
    const featureIds = new Set(featureRows.map((row) => row.id));
    const storyIds = new Set(storyRows.map((row) => row.id));

    const rejectForeign = (table: string, rowId: string, field: string, id: string, owned: Set<string>) => {
      if (!owned.has(id)) {
        throw new Error(
          `Foreign-tenant or missing delivery reference blocked: ${table}.${field} on ${rowId} -> ${id}`,
        );
      }
    };

    // Explicit tenant ownership guards precede every write.
    for (const row of projectRows) {
      if (row.divisionId) rejectForeign("projects", row.id, "division_id", row.divisionId, divisionIds);
      if (row.portfolioId) rejectForeign("projects", row.id, "portfolio_id", row.portfolioId, portfolioIds);
      if (row.valueStreamId) rejectForeign("projects", row.id, "value_stream_id", row.valueStreamId, valueStreamIds);
      if (row.artId) rejectForeign("projects", row.id, "art_id", row.artId, artIds);
      if (row.teamId) rejectForeign("projects", row.id, "team_id", row.teamId, teamIds);
      if (row.epicId) rejectForeign("projects", row.id, "epic_id", row.epicId, epicIdsInitial);
    }
    for (const row of epicRowsInitial) {
      if (row.portfolioId) rejectForeign("epics", row.id, "portfolio_id", row.portfolioId, portfolioIds);
      if (row.valueStreamId) rejectForeign("epics", row.id, "value_stream_id", row.valueStreamId, valueStreamIds);
    }
    for (const row of capabilityRows) {
      if (row.epicId) rejectForeign("capabilities", row.id, "epic_id", row.epicId, epicIdsInitial);
      if (row.valueStreamId) rejectForeign("capabilities", row.id, "value_stream_id", row.valueStreamId, valueStreamIds);
    }
    for (const row of riskRowsInitial) {
      if (row.projectId) rejectForeign("risks", row.id, "project_id", row.projectId, projectIds);
    }
    for (const row of featureRows) rejectForeign("features", row.id, "project_id", row.projectId, projectIds);
    for (const row of storyRows) {
      rejectForeign("stories", row.id, "feature_id", row.featureId, featureIds);
      rejectForeign("stories", row.id, "project_id", row.projectId, projectIds);
    }
    for (const row of taskRows) {
      rejectForeign("tasks", row.id, "story_id", row.storyId, storyIds);
      rejectForeign("tasks", row.id, "feature_id", row.featureId, featureIds);
      rejectForeign("tasks", row.id, "project_id", row.projectId, projectIds);
    }
    for (const row of sprintRowsInitial) {
      if (row.programIncrementId) rejectForeign("sprints", row.id, "program_increment_id", row.programIncrementId, piIds);
      if (row.teamId) rejectForeign("sprints", row.id, "team_id", row.teamId, teamIds);
    }
    for (const row of dependencyRows) {
      rejectForeign("dependencies", row.id, "project_id", row.projectId, projectIds);
      if (row.targetProjectId) {
        rejectForeign("dependencies", row.id, "target_project_id", row.targetProjectId, projectIds);
      }
    }

    const portfolioById = new Map(portfolioRows.map((row) => [row.id, row]));
    const valueStreamById = new Map(valueStreamRows.map((row) => [row.id, row]));
    const artById = new Map(artRows.map((row) => [row.id, row]));
    const teamById = new Map(teamRows.map((row) => [row.id, row]));
    const piById = new Map(piRows.map((row) => [row.id, row]));
    const featureById = new Map(featureRows.map((row) => [row.id, row]));
    const projectById = new Map(projectRows.map((row) => [row.id, row]));
    const now = new Date();

    // Projects may legitimately be anchored to a parent division when the
    // source report does not identify a child segment. Keep that attribution;
    // add the exact tenant-scoped SAFe chain the validator expects instead of
    // silently moving the project into an unrelated child division.
    const projectDivisionIds = [...new Set(projectRows.map((row) => row.divisionId).filter((id): id is string => Boolean(id)))].sort();
    for (const divisionId of projectDivisionIds) {
      const ids = scopedDivisionDeliveryIds(configId, divisionId);
      const existingStream = valueStreamById.get(ids.valueStreamId);
      if (existingStream?.portfolioId && !portfolioIds.has(existingStream.portfolioId)) {
        throw new Error(`Foreign-tenant portfolio reference blocked: value_streams.portfolio_id on ${existingStream.id}`);
      }

      const division = divisionRows.find((row) => row.id === divisionId);
      const project = projectRows.find((row) => row.divisionId === divisionId);
      const portfolioId = [
        existingStream?.portfolioId,
        project?.portfolioId,
        division?.portfolioId,
        portfolioRows[0]?.id,
      ].find((id): id is string => Boolean(id && portfolioIds.has(id))) ?? null;

      const streamValues = {
        id: ids.valueStreamId,
        configId,
        portfolioId,
        name: `Modeled division delivery stream — ${division?.name ?? divisionId}`,
        description: `Tenant-scoped planning stream for projects attributed to ${division?.name ?? divisionId}. The source did not identify a separate value-stream name.`,
        type: "operational",
        owner: "Owner to confirm",
      };
      const [stream] = existingStream?.portfolioId && portfolioIds.has(existingStream.portfolioId)
        ? [existingStream]
        : existingStream
        ? await tx.update(valueStreams).set({ portfolioId, description: streamValues.description })
            .where(and(eq(valueStreams.id, ids.valueStreamId), eq(valueStreams.configId, configId))).returning()
        : await tx.insert(valueStreams).values(streamValues).onConflictDoNothing().returning();
      if (!stream || stream.configId !== configId || stream.portfolioId !== portfolioId) {
        throw new Error(`Tenant-scoped value stream could not be safely reconciled for division ${divisionId}`);
      }
      if (!valueStreamById.has(stream.id)) valueStreamRows.push(stream);
      valueStreamById.set(stream.id, stream);
      valueStreamIds.add(stream.id);

      let art = artById.get(ids.artId);
      if (art && art.configId === configId && (art.valueStreamId !== stream.id || art.portfolioId !== portfolioId)) {
        [art] = await tx.update(arts).set({ valueStreamId: stream.id, portfolioId })
          .where(and(eq(arts.id, art.id), eq(arts.configId, configId))).returning();
      }
      if (!art) {
        const [inserted] = await tx.insert(arts).values({
          id: ids.artId,
          configId,
          valueStreamId: stream.id,
          portfolioId,
          name: `Modeled delivery ART — ${division?.name ?? divisionId}`,
          description: "Planning hierarchy for projects assigned to this division; ART ownership and capacity need confirmation.",
          status: "active",
        }).onConflictDoNothing().returning();
        art = inserted ?? (await tx.select().from(arts).where(and(eq(arts.id, ids.artId), eq(arts.configId, configId))))[0];
      }
      if (!art || art.configId !== configId || art.valueStreamId !== stream.id || art.portfolioId !== portfolioId) {
        throw new Error(`Tenant-scoped ART could not be safely reconciled for division ${divisionId}`);
      }
      if (!artById.has(art.id)) artRows.push(art);
      artById.set(art.id, art);
      artIds.add(art.id);

      let team = teamById.get(ids.teamId);
      if (team && team.configId === configId && team.artId !== art.id) {
        [team] = await tx.update(teams).set({ artId: art.id })
          .where(and(eq(teams.id, team.id), eq(teams.configId, configId))).returning();
      }
      if (!team) {
        const [inserted] = await tx.insert(teams).values({
          id: ids.teamId,
          configId,
          artId: art.id,
          name: `Modeled delivery team — ${division?.name ?? divisionId}`,
          description: "Planning hierarchy link; team membership and ownership require confirmation.",
          type: "feature",
          status: "active",
        }).onConflictDoNothing().returning();
        team = inserted ?? (await tx.select().from(teams).where(and(eq(teams.id, ids.teamId), eq(teams.configId, configId))))[0];
      }
      if (!team || team.configId !== configId || team.artId !== art.id) {
        throw new Error(`Tenant-scoped team could not be safely reconciled for division ${divisionId}`);
      }
      if (!teamById.has(team.id)) teamRows.push(team);
      teamById.set(team.id, team);
      teamIds.add(team.id);
    }

    // Research can return fewer increments than trains. Give every train a
    // valid planning window before assigning its projects, teams and sprints.
    for (const art of artRows) {
      if (piRows.some(pi => pi.artId === art.id)) continue;
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(start.getTime() + 70 * 86400000);
      const [pi] = await tx.insert(programIncrements).values({
        id: `${art.id}-completion-pi`, artId: art.id,
        name: `PI ${now.getFullYear()}.${Math.floor(now.getMonth() / 3) + 1} — ${art.name}`,
        piNumber: `${now.getFullYear()}.${Math.floor(now.getMonth() / 3) + 1}`,
        description: "Modeled delivery planning increment for the train's own project outcomes.",
        startDate: start, endDate: end, status: "executing",
        ipIterationStart: new Date(end.getTime() - 10 * 86400000), ipIterationEnd: end,
        objectives: JSON.stringify(["Deliver accepted priority scope", "Validate quality and adoption outcomes"]),
        committedPoints: "240", deliveredPoints: "48", predictability: "20", businessValue: "20", configId,
      }).returning();
      piRows.push(pi);
      piById.set(pi.id, pi);
      result.programIncrementsInserted = (result.programIncrementsInserted || 0) + 1;
    }

    const piForArt = (artId: string | null | undefined) =>
      piRows
        .filter((pi) => pi.artId === artId)
        .sort((a, b) => {
          const aDistance = Math.abs(dateWithin(a.startDate, now).getTime() - now.getTime());
          const bDistance = Math.abs(dateWithin(b.startDate, now).getTime() - now.getTime());
          return aDistance - bDistance || a.id.localeCompare(b.id);
        })[0];

    const completeHierarchy = (project: (typeof projectRows)[number]) => {
      const sibling = projectRows
        .filter((candidate) =>
          candidate.id !== project.id &&
          candidate.divisionId === project.divisionId &&
          candidate.portfolioId &&
          candidate.valueStreamId &&
          candidate.artId &&
          candidate.teamId)
        .sort((a, b) => a.id.localeCompare(b.id))[0];
      const division = divisionRows.find((row) => row.id === project.divisionId);
      const scopedDivisionKey = project.divisionId?.replace(`${configId}-`, "");
      // Preserve a valid tenant-owned project-to-stream association. A modeled
      // division stream can supply the ART/team hierarchy without claiming that
      // the project itself was explicitly assigned to that stream.
      const divisionStream = valueStreamRows.find(row =>
        row.id === `${configId}-vs-${scopedDivisionKey}`);
      const directStream = valueStreamById.get(project.valueStreamId ?? "");
      const projectStream = directStream?.portfolioId ? directStream : null;
      const portfolioId =
        projectStream?.portfolioId ??
        divisionStream?.portfolioId ??
        project.portfolioId ??
        division?.portfolioId ??
        portfolioRows[0]?.id ??
        null;
      const projectValueStreamId = projectStream?.portfolioId === portfolioId ? projectStream.id : null;
      const valueStreamId =
        projectValueStreamId ??
        (valueStreamById.get(sibling?.valueStreamId ?? "")?.portfolioId === portfolioId ? sibling?.valueStreamId : null) ??
        (divisionStream?.portfolioId === portfolioId ? divisionStream.id : null) ??
        valueStreamRows.find((row) => row.portfolioId === portfolioId)?.id ??
        null;
      const artId =
        (artById.get(project.artId ?? "")?.valueStreamId === valueStreamId ? project.artId : null) ??
        (artById.get(sibling?.artId ?? "")?.valueStreamId === valueStreamId ? sibling?.artId : null) ??
        artRows.find((row) => row.valueStreamId === valueStreamId && row.portfolioId === portfolioId)?.id ??
        null;
      const teamId =
        (teamById.get(project.teamId ?? "")?.artId === artId ? project.teamId : null) ??
        (teamById.get(sibling?.teamId ?? "")?.artId === artId ? sibling?.teamId : null) ??
        (artId ? selectStablePrimaryTeam(artId, teamRows, project.teamId)?.id : null) ??
        null;
      if (!valueStreamId || !artId || !teamId) {
        throw new Error(`No exact same-division SAFe hierarchy mapping for project ${project.id}`);
      }
      if (
        valueStreamById.get(valueStreamId)?.portfolioId !== portfolioId ||
        artById.get(artId)?.valueStreamId !== valueStreamId ||
        artById.get(artId)?.portfolioId !== portfolioId ||
        teamById.get(teamId)?.artId !== artId
      ) {
        throw new Error(`Inconsistent SAFe hierarchy blocked for project ${project.id}`);
      }
      return { portfolioId, valueStreamId, projectValueStreamId, artId, teamId };
    };

    const epicRows = [...epicRowsInitial];
    const epicById = new Map(epicRows.map((row) => [row.id, row]));
    const epicNameUpdates = new Map(
      findProjectEpicNameUpdates(configId, projectRows, epicRows).map(update => [update.projectId, update]),
    );

    // One project-owned epic. Existing valid links win; stable modeled epics fill
    // only the projects lacking one.
    for (const project of [...projectRows].sort((a, b) => a.id.localeCompare(b.id))) {
      const hierarchy = completeHierarchy(project);
      let epic = project.epicId ? epicById.get(project.epicId) : undefined;
      if (!epic) {
        const stableId = `${project.id}-delivery-epic`;
        epic = epicById.get(stableId);
        if (!epic) {
          const progress = progressFor(project.status, stableId);
          const budget = businessCaseNotValued
            ? null
            : asNumber(project.budgetTotal, numberFor(`${stableId}:budget`, 8, 40));
          const roi = businessCaseNotValued
            ? null
            : asNumber(project.expectedRoi, numberFor(`${stableId}:roi`, 12, 32));
          const targetPi = piForArt(hierarchy.artId)?.name ?? project.currentPi ?? "Next planning increment";
          const inserted = {
            id: stableId,
            portfolioId: hierarchy.portfolioId,
            valueStreamId: hierarchy.projectValueStreamId,
            name: `${project.name} Delivery Epic`,
            description: modeledDescription(project.name, "deliver the project's measurable outcomes"),
            type: "business",
            status: progress >= 92 ? "done" : progress < 30 ? "analyzing" : "implementing",
            owner: "Portfolio Product Management",
            hypothesis: `If the delivery teams implement ${project.name} in validated increments, then the stated project outcomes can be tested earlier with controlled delivery risk.`,
            expectedOutcome: blank(project.keyOutcomes)
              ? `Incremental delivery of the prioritized capabilities with measurable adoption, quality, and flow outcomes.`
              : project.keyOutcomes,
            acceptanceCriteria: `The prioritized scope is demonstrably usable, quality controls pass, outcome telemetry is available, and the product owner accepts the release.`,
            estimatedSize: progress < 30 ? "XL" : "L",
            wsjfScore: String(numberFor(`${stableId}:wsjf`, 12, 28)),
            mvp: `A production-ready first release of the highest-value ${project.name} workflow with monitoring and product-owner validation.`,
            estimatedCost: budget == null ? null : String(Math.round(budget * 0.8 * 10) / 10),
            estimatedBenefit: budget == null || roi == null
              ? null
              : String(Math.round(budget * (1 + roi / 100) * 10) / 10),
            budgetUnit: project.budgetUnit ?? "$M",
            targetPi,
            actualPi: progress >= 92 ? targetPi : null,
            progress: String(progress),
            configId,
          };
          const insertedRows = await tx
            .insert(epics)
            .values(inserted)
            .onConflictDoNothing()
            .returning({ id: epics.id });
          if (!insertedRows.length) {
            const ownedCollision = await tx
              .select({ id: epics.id })
              .from(epics)
              .where(and(eq(epics.id, stableId), eq(epics.configId, configId)));
            if (!ownedCollision.length) {
              throw new Error(`Foreign-tenant stable epic id collision blocked: ${stableId}`);
            }
          }
          epic = { ...inserted, externalSystem: null, externalId: null, externalUrl: null, lastSyncAt: null, syncStatus: "none", createdAt: null, updatedAt: null };
          epicRows.push(epic);
          epicById.set(stableId, epic);
          result.epicsInserted += insertedRows.length;
        }
      }

      const progress = progressFor(project.status, project.id);
      const pi = piForArt(hierarchy.artId);
      const elapsed = project.timelineElapsed ?? Math.max(1, Math.round(progress * 1.8));
      const total = project.timelineTotal ?? Math.max(elapsed, numberFor(`${project.id}:timeline`, 150, 300));
      const projectSet: Partial<typeof projects.$inferInsert> = {};
      // Reconcile existing same-tenant mismatches too, not only empty links.
      if (project.portfolioId !== hierarchy.portfolioId) projectSet.portfolioId = hierarchy.portfolioId;
      if (project.artId !== hierarchy.artId) projectSet.artId = hierarchy.artId;
      if (project.teamId !== hierarchy.teamId) projectSet.teamId = hierarchy.teamId;
      if (project.artId !== hierarchy.artId) {
        projectSet.artName = artById.get(hierarchy.artId)?.name;
        projectSet.currentPi = pi?.name;
      }
      const put = <K extends keyof typeof projectSet>(key: K, current: unknown, value: (typeof projectSet)[K]) => {
        if (blank(current)) projectSet[key] = value;
      };
      put("businessUnitId", project.businessUnitId, project.divisionId);
      put("portfolioId", project.portfolioId, hierarchy.portfolioId);
      put("artId", project.artId, hierarchy.artId);
      put("teamId", project.teamId, hierarchy.teamId);
      put("artName", project.artName, artById.get(hierarchy.artId)?.name ?? "Delivery ART");
      put("portfolioTheme", project.portfolioTheme, portfolioById.get(hierarchy.portfolioId)?.name ?? "Delivery Portfolio");
      put("currentPi", project.currentPi, pi?.name ?? epic.targetPi ?? "Next planning increment");
      put("totalPis", project.totalPis, String(numberFor(`${project.id}:pis`, 4, 7)));
      put("epicId", project.epicId, epic.id);
       const epicNameUpdate = epicNameUpdates.get(project.id);
       if (epicNameUpdate && epicNameUpdate.epicId === project.epicId) {
         projectSet.epicName = epicNameUpdate.epicName;
         result.projectEpicNamesReconciled++;
       } else {
         put("epicName", project.epicName, epic.name);
       }
      put("epicProgress", project.epicProgress, String(progress));
      put("aiRecommendation", project.aiRecommendation, `Modeled delivery recommendation: keep ${project.name} focused on the highest-value accepted scope and review flow evidence at each increment.`);
      put("timelineElapsed", project.timelineElapsed, elapsed);
      put("timelineTotal", project.timelineTotal, total);
      put("aiSignals", project.aiSignals, JSON.stringify(["Delivery velocity is being monitored", "Scope acceptance is tracked by increment"]));
      put("proactiveActions", project.proactiveActions, JSON.stringify(["Review acceptance evidence with the product owner", "Resolve cross-team blockers during ART sync"]));
      put("trendData", project.trendData, JSON.stringify([0, 1, 2, 3, 4].map((index) => ({ period: `P${index + 1}`, value: Math.max(5, progress - (4 - index) * numberFor(`${project.id}:trend`, 5, 9)) }))));
      put("piTrend", project.piTrend, JSON.stringify([1, 2, 3].map((index) => ({ pi: `PI ${index}`, velocity: numberFor(`${project.id}:velocity:${index}`, 30, 55), predictability: numberFor(`${project.id}:predict:${index}`, 70, 92) }))));
      put("nextMilestone", project.nextMilestone, progress >= 92 ? "Benefits validation and closeout" : "Increment review and acceptance");
      put("valueStatus", project.valueStatus, modeledValueStatus(project.status, progress / 100));
      put("aiInsight", project.aiInsight, `Modeled delivery insight: ${project.name} is ${progress}% through its planned scope; validate the next increment against acceptance and outcome telemetry.`);
      put("prediction", project.prediction, progress >= 65 ? "Current flow indicates the next accepted increment is achievable within the planned cadence." : "Delivery remains achievable if dependencies and acceptance decisions are resolved within the current increment.");
      put("collaborators", project.collaborators, JSON.stringify(["Product Owner", "Release Train Engineer", "Delivery Team"]));
      put("riskMitigation", project.riskMitigation, "Use incremental acceptance, dependency reviews, automated quality controls, and scope trade-off decisions to protect the delivery window.");
      if (Object.keys(projectSet).length) {
        await tx.update(projects).set(projectSet).where(and(eq(projects.id, project.id), eq(projects.configId, configId)));
        result.projectsUpdated++;
      }
    }

    // Complete every epic, including researched epics. Role-based ownership avoids
    // inventing people, while project-derived economics remain explicitly modeled.
    const refreshedProjects = await tx.select().from(projects).where(eq(projects.configId, configId));
    const projectByEpic = new Map(refreshedProjects.filter((row) => row.epicId).map((row) => [row.epicId!, row]));
    for (const epic of epicRows) {
      const project = projectByEpic.get(epic.id);
      const progress = asNumber(epic.progress, progressFor(project?.status, epic.id));
      const set: Partial<typeof epics.$inferInsert> = {};
      if (project) {
        const hierarchy = completeHierarchy(project);
        if (epic.portfolioId !== hierarchy.portfolioId) set.portfolioId = hierarchy.portfolioId;
        if (epic.valueStreamId !== hierarchy.projectValueStreamId) set.valueStreamId = hierarchy.projectValueStreamId;
      }
      if (blank(epic.description)) set.description = modeledDescription(epic.name, "coordinate the associated portfolio outcome");
      if (blank(epic.owner)) set.owner = "Portfolio Product Management";
      if (blank(epic.hypothesis)) set.hypothesis = `If ${epic.name} is delivered in validated increments, then value can be tested sooner while limiting implementation risk.`;
      if (blank(epic.expectedOutcome)) set.expectedOutcome = project?.keyOutcomes ?? "Measurable improvement in adoption, delivery flow, service quality, and outcome attainment.";
      if (blank(epic.acceptanceCriteria)) set.acceptanceCriteria = "Prioritized scope is usable, quality controls pass, outcome telemetry is available, and the product owner accepts the increment.";
      if (blank(epic.estimatedSize)) set.estimatedSize = progress < 30 ? "XL" : "L";
      if (blank(epic.wsjfScore)) set.wsjfScore = String(numberFor(`${epic.id}:wsjf`, 12, 28));
      if (blank(epic.mvp)) set.mvp = `A production-ready release of the highest-value ${epic.name} workflow with monitoring and product-owner validation.`;
      if (!businessCaseNotValued) {
        const budget = asNumber(project?.budgetTotal ?? epic.estimatedCost, numberFor(`${epic.id}:cost`, 8, 42));
        const roi = asNumber(project?.expectedRoi, numberFor(`${epic.id}:roi`, 12, 30));
        if (blank(epic.estimatedCost)) set.estimatedCost = String(Math.round(budget * 0.8 * 10) / 10);
        if (blank(epic.estimatedBenefit)) set.estimatedBenefit = String(Math.round(budget * (1 + roi / 100) * 10) / 10);
      }
      if (blank(epic.targetPi)) set.targetPi = project?.currentPi ?? "Next planning increment";
      if (blank(epic.actualPi) && /done|complete/i.test(epic.status ?? "")) set.actualPi = epic.targetPi ?? project?.currentPi ?? "Completed increment";
      if (Object.keys(set).length) {
        await tx.update(epics).set(set).where(and(eq(epics.id, epic.id), eq(epics.configId, configId)));
        result.epicsUpdated++;
      }
    }

    const projectRiskIds = new Set(
      riskRowsInitial
        .filter((risk) =>
          !blank(risk.name) &&
          !blank(risk.probability) &&
          !blank(risk.impact) &&
          !blank(risk.status) &&
          !blank(risk.mitigation) &&
          !blank(risk.owner)
        )
        .map((risk) => risk.projectId),
    );
    const riskStatuses = new Set(["active", "at-risk", "delayed", "planning", "in-progress", "implementing"]);
    for (const project of projectRows) {
      if (!riskStatuses.has((project.status ?? "").toLowerCase()) || projectRiskIds.has(project.id)) continue;
      const pendingRisk = buildPendingProjectRisk(configId, project.id, project.name);
      const [inserted] = await tx.insert(risks).values(pendingRisk).onConflictDoNothing().returning();
      if (inserted) {
        riskRowsInitial.push(inserted);
        projectRiskIds.add(project.id);
        result.risksInserted = (result.risksInserted ?? 0) + 1;
      }
    }

    const existingProjectMetrics = await tx
      .select({ projectId: projectMetrics.projectId })
      .from(projectMetrics)
      .where(eq(projectMetrics.configId, configId));
    const metricProjectIds = new Set(existingProjectMetrics.map((row) => row.projectId));
    for (const project of projectRows) {
      if (metricProjectIds.has(project.id)) continue;
      const metric = buildModeledProjectPredictabilityMetric(
        configId,
        project.id,
        project.name,
        progressFor(project.status, `${project.id}:modeled-predictability`),
      );
      const [inserted] = await tx.insert(projectMetrics).values(metric).onConflictDoNothing().returning();
      if (inserted) {
        metricProjectIds.add(project.id);
        result.projectMetricsInserted = (result.projectMetricsInserted ?? 0) + 1;
      }
    }

    const divisionOkrRows = await tx.select().from(divisionOkrs).where(eq(divisionOkrs.configId, configId));
    const divisionNames = new Map(divisionRows.map((division) => [division.id, division.name]));
    for (const okr of divisionOkrRows) {
      const hasGeneratedPlaceholder = parseKeyResults(okr.keyResults)
        .some((item) => /\btarget\s+tbd\b/i.test(formatKeyResult(item)));
      if (!hasGeneratedPlaceholder) continue;

      const divisionName = divisionNames.get(okr.divisionId);
      if (!divisionName) {
        throw new Error(`Cannot normalize division OKR ${okr.id}: its division is outside tenant ${configId}`);
      }
      const plan = buildModeledDivisionPlanningOkr(divisionName);
      const generatedObjective = /^Accelerate .+ transformation and operational excellence$/i
        .test(okr.objective.trim());
      const genericOwner = !okr.owner || /^(division head|business unit lead|division sponsor to confirm)$/i
        .test(okr.owner.trim());
      await tx.update(divisionOkrs).set({
        objective: generatedObjective ? plan.objective : okr.objective,
        keyResults: serializeKeyResults(plan.keyResults),
        owner: genericOwner ? plan.owner : okr.owner,
        dueDate: generatedObjective ? null : okr.dueDate,
      }).where(and(eq(divisionOkrs.id, okr.id), eq(divisionOkrs.configId, configId)));
      result.divisionOkrsNormalized = (result.divisionOkrsNormalized ?? 0) + 1;
    }

    const interventionRows = await tx.select().from(interventions).where(eq(interventions.configId, configId));
    for (const intervention of interventionRows) {
      if (intervention.projectId) {
        rejectForeign("interventions", intervention.id, "project_id", intervention.projectId, projectIds);
        continue;
      }
      const description = labelInterventionScopeGap(intervention.description);
      if (description !== intervention.description) {
        await tx.update(interventions)
          .set({ description })
          .where(and(eq(interventions.id, intervention.id), eq(interventions.configId, configId)));
        result.interventionsScopeLabeled = (result.interventionsScopeLabeled ?? 0) + 1;
      }
    }

    const finalEpics = await tx.select().from(epics).where(eq(epics.configId, configId));
    const finalEpicIds = new Set(finalEpics.map((row) => row.id));
    const epicForValueStream = (valueStreamId: string | null) =>
      finalEpics.filter((row) => row.valueStreamId === valueStreamId).sort((a, b) => a.id.localeCompare(b.id))[0];
    const orderedEpics = [...finalEpics].sort((a, b) => a.id.localeCompare(b.id));

    for (const capability of capabilityRows) {
      const linkedEpic = capability.epicId
        ? finalEpics.find((row) => row.id === capability.epicId)
        : epicForValueStream(capability.valueStreamId) ??
          orderedEpics[hash(`${capability.id}:modeled-epic-link`) % orderedEpics.length];
      if (!linkedEpic || !finalEpicIds.has(linkedEpic.id)) {
        throw new Error(`No exact tenant epic mapping for capability ${capability.id}`);
      }
      const points = asNumber(capability.storyPoints, numberFor(`${capability.id}:points`, 55, 144));
      const progress = progressFor(capability.status, capability.id);
      const set: Partial<typeof capabilities.$inferInsert> = {};
      if (blank(capability.epicId)) set.epicId = linkedEpic.id;
      if (blank(capability.valueStreamId) && linkedEpic.valueStreamId) {
        set.valueStreamId = linkedEpic.valueStreamId;
      }
      if (blank(capability.description)) set.description = modeledDescription(capability.name, "enable its linked epic outcome");
      if (blank(capability.owner)) set.owner = "Solution Product Management";
      if (blank(capability.storyPoints)) set.storyPoints = String(points);
      if (blank(capability.completedPoints)) set.completedPoints = String(Math.round(points * progress / 100));
      if (blank(capability.wsjfScore)) set.wsjfScore = String(numberFor(`${capability.id}:wsjf`, 10, 25));
      if (blank(capability.targetPi)) set.targetPi = linkedEpic.targetPi ?? "Next planning increment";
      if (blank(capability.acceptanceCriteria)) set.acceptanceCriteria = "The capability is integrated, observable, quality-validated, and accepted against the linked epic outcome.";
      if (Object.keys(set).length) {
        await tx.update(capabilities).set(set).where(and(eq(capabilities.id, capability.id), eq(capabilities.configId, configId)));
        result.capabilitiesUpdated++;
      }
    }

    const finalProjectRows = await tx.select().from(projects).where(eq(projects.configId, configId));
    const finalProjectById = new Map(finalProjectRows.map((row) => [row.id, row]));
    for (const feature of featureRows) {
      const project = finalProjectById.get(feature.projectId)!;
      const totalPoints = asNumber(feature.storyPoints, numberFor(`${feature.id}:points`, 18, 55));
      const progress = progressFor(feature.status, feature.id);
      const set: Partial<typeof features.$inferInsert> = {};
      if (blank(feature.description)) set.description = modeledDescription(feature.name, `advance ${project.name}`);
      if (blank(feature.status)) set.status = "backlog";
      if (blank(feature.storyPoints)) set.storyPoints = String(totalPoints);
      if (blank(feature.completedPoints)) set.completedPoints = String(Math.round(totalPoints * progress / 100));
      if (blank(feature.priority)) set.priority = project.priority ?? "medium";
      if (blank(feature.targetPi)) set.targetPi = project.currentPi ?? "Next planning increment";
      if (blank(feature.acceptanceCriteria)) set.acceptanceCriteria = `The ${feature.name} workflow meets its functional, quality, observability, and product-owner acceptance checks.`;
      if (blank(feature.wsjfScore)) set.wsjfScore = String(numberFor(`${feature.id}:wsjf`, 8, 24));
      if (Object.keys(set).length) {
        await tx.update(features).set(set).where(and(eq(features.id, feature.id), eq(features.configId, configId)));
        result.featuresUpdated++;
      }
    }

    // At least one correctly paired sprint for every project team, then at least
    // five tenant sprints overall. Sprint dates are always bounded by the PI.
    const sprintRows = [...sprintRowsInitial];
    const requiredPairs = new Map<string, { pi: (typeof piRows)[number]; team: (typeof teamRows)[number] }>();
    for (const project of finalProjectRows) {
      const team = project.teamId ? teamById.get(project.teamId) : undefined;
      const pi = team ? piForArt(team.artId) : undefined;
      if (team && pi) requiredPairs.set(`${pi.id}:${team.id}`, { pi, team });
    }
    const allPairs = [...requiredPairs.values()];
    if (!allPairs.length && piRows.length && teamRows.length) {
      for (const pi of piRows) {
        const team = teamRows.find((candidate) => candidate.artId === pi.artId);
        if (team) allPairs.push({ pi, team });
      }
    }
    if (!allPairs.length) throw new Error(`Tenant ${configId} has no valid PI/ART/team sprint mapping`);

    const insertSprint = async (pair: (typeof allPairs)[number], slot: number) => {
      const id = `${pair.pi.id}-${pair.team.id}-modeled-sprint-${slot}`;
      if (sprintRows.some((row) => row.id === id)) return;
      const piStart = dateWithin(pair.pi.startDate, new Date(now.getFullYear(), now.getMonth() - 1, 1));
      const piEnd = dateWithin(pair.pi.endDate, new Date(piStart.getTime() + 70 * 86400000));
      const duration = Math.max(5 * 86400000, piEnd.getTime() - piStart.getTime());
      const sprintDuration = Math.max(7 * 86400000, Math.floor(duration / 5));
      const start = new Date(Math.min(piEnd.getTime(), piStart.getTime() + slot * sprintDuration));
      const end = new Date(Math.min(piEnd.getTime(), start.getTime() + sprintDuration - 86400000));
      const planned = numberFor(`${id}:planned`, 24, 48);
      const status = end < now ? "complete" : start <= now ? "active" : "planning";
      const completed = status === "complete" ? numberFor(`${id}:done`, Math.round(planned * 0.75), planned) : status === "active" ? Math.round(planned * 0.45) : 0;
      const inserted = {
        id,
        programIncrementId: pair.pi.id,
        teamId: pair.team.id,
        name: `${pair.pi.name} — Iteration ${slot + 1}`,
        sprintNumber: String(slot + 1),
        startDate: start,
        endDate: end,
        goal: `Deliver and validate the highest-priority accepted scope for ${pair.team.name}. Modeled delivery-planning goal.`,
        status,
        plannedPoints: String(planned),
        completedPoints: String(completed),
        velocity: String(completed || planned),
        configId,
      };
      const insertedRows = await tx
        .insert(sprints)
        .values(inserted)
        .onConflictDoNothing()
        .returning({ id: sprints.id });
      if (!insertedRows.length) {
        const ownedCollision = await tx
          .select({ id: sprints.id })
          .from(sprints)
          .where(and(eq(sprints.id, id), eq(sprints.configId, configId)));
        if (!ownedCollision.length) {
          throw new Error(`Foreign-tenant stable sprint id collision blocked: ${id}`);
        }
      }
      sprintRows.push({ ...inserted, externalSystem: null, externalId: null, externalUrl: null, lastSyncAt: null, syncStatus: "none", createdAt: null, updatedAt: null });
      result.sprintsInserted += insertedRows.length;
    };

    for (const pair of allPairs) {
      if (!sprintRows.some((row) => row.programIncrementId === pair.pi.id && row.teamId === pair.team.id)) {
        await insertSprint(pair, 0);
      }
    }
    let slot = 0;
    while (sprintRows.length < 5) {
      await insertSprint(allPairs[slot % allPairs.length], Math.floor(slot / allPairs.length) + 1);
      slot++;
      if (slot > 50) throw new Error("Unable to establish five stable tenant sprints");
    }

    for (const sprint of sprintRowsInitial) {
      if (!sprint.programIncrementId || !sprint.teamId) continue;
      const team = teamById.get(sprint.teamId)!;
      let pi = piById.get(sprint.programIncrementId)!;
      const set: Partial<typeof sprints.$inferInsert> = {};
      if (team.artId !== pi.artId) {
        pi = piForArt(team.artId)!;
        if (!pi) throw new Error(`No same-train increment for sprint ${sprint.id}`);
        set.programIncrementId = pi.id;
        sprint.programIncrementId = pi.id;
      }
      const piStart = dateWithin(pi.startDate, now);
      const piEnd = dateWithin(pi.endDate, new Date(piStart.getTime() + 70 * 86400000));
      if (!sprint.startDate || !sprint.endDate || sprint.startDate < piStart || sprint.endDate > piEnd || sprint.endDate <= sprint.startDate) {
        set.startDate = piStart;
        set.endDate = new Date(Math.min(piEnd.getTime(), piStart.getTime() + 13 * 86400000));
      }
      if (blank(sprint.goal)) set.goal = `Deliver and validate the highest-priority accepted scope for ${team.name}. Modeled delivery-planning goal.`;
      if (blank(sprint.sprintNumber)) set.sprintNumber = String(numberFor(`${sprint.id}:number`, 1, 5));
      if (blank(sprint.plannedPoints)) set.plannedPoints = String(numberFor(`${sprint.id}:planned`, 24, 48));
      if (blank(sprint.completedPoints)) set.completedPoints = /complete/i.test(sprint.status ?? "") ? set.plannedPoints ?? sprint.plannedPoints : "0";
      if (blank(sprint.velocity)) set.velocity = sprint.completedPoints ?? set.completedPoints ?? sprint.plannedPoints ?? set.plannedPoints;
      if (Object.keys(set).length) {
        await tx.update(sprints).set(set).where(and(eq(sprints.id, sprint.id), eq(sprints.configId, configId)));
        result.sprintsUpdated++;
      }
    }

    const sprintForProject = (projectId: string) => {
      const project = finalProjectById.get(projectId);
      return sprintRows
        .filter((sprint) => sprint.teamId === project?.teamId && piById.get(sprint.programIncrementId ?? "")?.artId === project?.artId)
        .sort((a, b) => a.id.localeCompare(b.id))[0];
    };

    for (const story of storyRows) {
      const feature = featureById.get(story.featureId)!;
      if (story.projectId !== feature.projectId) {
        await tx.update(stories).set({ projectId: feature.projectId }).where(and(eq(stories.id, story.id), eq(stories.configId, configId)));
      }
      const projectId = feature.projectId;
      const project = finalProjectById.get(projectId)!;
      const sprint = sprintForProject(projectId);
      const set: Partial<typeof stories.$inferInsert> = {};
      if (blank(story.description)) set.description = modeledDescription(story.name, `complete ${feature.name}`);
      if (blank(story.status)) set.status = "backlog";
      if (blank(story.storyPoints)) set.storyPoints = String(numberFor(`${story.id}:points`, 3, 8));
      if (blank(story.sprint) && sprint) set.sprint = sprint.name;
      if (blank(story.assignedTeam)) set.assignedTeam = teamById.get(project.teamId ?? "")?.name ?? "Delivery Team";
      if (blank(story.acceptanceCriteria)) set.acceptanceCriteria = `Given the ${feature.name} workflow, when ${story.name} is exercised, then the expected behavior is verified with quality and observability evidence.`;
      if (Object.keys(set).length) {
        await tx.update(stories).set({ ...set, projectId }).where(and(eq(stories.id, story.id), eq(stories.configId, configId)));
        result.storiesUpdated++;
      }
    }

    const roleTemplates = [
      { role: "Software Engineer", action: "Implement and unit-test", skills: ["Implementation", "Unit Testing", "Code Review"] },
      { role: "Quality Engineer", action: "Automate acceptance checks for", skills: ["Test Automation", "Acceptance Testing", "Quality Engineering"] },
    ] as const;
    const taskCountByStory = new Map<string, number>();
    for (const task of taskRows) taskCountByStory.set(task.storyId, (taskCountByStory.get(task.storyId) ?? 0) + 1);

    for (const story of storyRows) {
      const feature = featureById.get(story.featureId)!;
      let count = taskCountByStory.get(story.id) ?? 0;
      for (let index = 0; count < 2 && index < 10; index++) {
        const id = `${story.id}-delivery-task-${index}`;
        if (taskRows.some((row) => row.id === id)) continue;
        const template = roleTemplates[index % roleTemplates.length];
        const effort = numberFor(`${id}:effort`, index % 2 ? 4 : 6, index % 2 ? 12 : 16);
        const insertedRows = await tx.insert(tasks).values({
          id,
          storyId: story.id,
          featureId: story.featureId,
          projectId: feature.projectId,
          name: `${template.action} ${story.name}`,
          description: `${template.role} work derived from the story "${story.name}" to produce reviewable delivery evidence. Modeled delivery-planning task.`,
          status: /done|complete/i.test(story.status ?? "") ? "done" : /progress|active/i.test(story.status ?? "") && index === 0 ? "in-progress" : "todo",
          effortHours: String(effort),
          assignee: template.role,
          skills: JSON.stringify(template.skills),
          priority: finalProjectById.get(feature.projectId)?.priority ?? "medium",
          configId,
        }).onConflictDoNothing().returning({ id: tasks.id });
        if (!insertedRows.length) {
          const ownedCollision = await tx
            .select({ id: tasks.id })
            .from(tasks)
            .where(and(eq(tasks.id, id), eq(tasks.configId, configId)));
          if (!ownedCollision.length) {
            throw new Error(`Foreign-tenant stable task id collision blocked: ${id}`);
          }
        }
        count += insertedRows.length || 1;
        result.tasksInserted += insertedRows.length;
      }
    }

    const storyById = new Map(storyRows.map((row) => [row.id, row]));
    for (const task of taskRows) {
      const story = storyById.get(task.storyId)!;
      const feature = featureById.get(story.featureId)!;
      const set: Partial<typeof tasks.$inferInsert> = {};
      if (task.featureId !== story.featureId) set.featureId = story.featureId;
      if (task.projectId !== feature.projectId) set.projectId = feature.projectId;
      if (blank(task.name)) set.name = `Implement ${story.name}`;
      if (blank(task.description)) set.description = `Delivery work derived from the story "${story.name}" with reviewable implementation and validation evidence. Modeled delivery-planning task.`;
      if (blank(task.status)) set.status = "todo";
      if (blank(task.effortHours)) set.effortHours = String(numberFor(`${task.id}:effort`, 4, 16));
      if (blank(task.assignee)) set.assignee = "Delivery Team Member";
      if (blank(task.skills)) set.skills = JSON.stringify(["Implementation", "Validation"]);
      if (blank(task.priority)) set.priority = finalProjectById.get(feature.projectId)?.priority ?? "medium";
      if (Object.keys(set).length) {
        await tx.update(tasks).set(set).where(and(eq(tasks.id, task.id), eq(tasks.configId, configId)));
        result.tasksUpdated++;
      }
    }

    // A null target is valid for an external dependency. Repair only a unique,
    // exact tenant project-name match; never assign a random target.
    const normalizedProjects = new Map<string, string[]>();
    for (const project of finalProjectRows) {
      const key = project.name.trim().toLowerCase();
      normalizedProjects.set(key, [...(normalizedProjects.get(key) ?? []), project.id]);
    }
    for (const dependency of dependencyRows) {
      if (dependency.targetProjectId) continue;
      const normalizedName = dependency.name.replace(/^dependency:\s*/i, "").trim().toLowerCase();
      const exact = (normalizedProjects.get(normalizedName) ?? []).filter((id) => id !== dependency.projectId);
      if (exact.length === 1) {
        await tx.update(dependencies).set({ targetProjectId: exact[0] }).where(and(eq(dependencies.id, dependency.id), eq(dependencies.configId, configId)));
        result.dependenciesRepaired++;
      }
    }

    return result;
  });
}