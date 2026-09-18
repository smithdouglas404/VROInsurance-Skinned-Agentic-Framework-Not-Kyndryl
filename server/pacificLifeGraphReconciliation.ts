import { and, eq } from "drizzle-orm";
import {
  arts,
  divisions,
  epics,
  interventions,
  portfolios,
  projectMetrics,
  projects,
  teams,
  valueStreams,
  whiteLabelConfigs,
} from "@shared/schema";
import { db } from "./db";

export const PACIFIC_LIFE_GRAPH_CONFIG_ID = "915234c6-c6d5-475c-99b1-59d117a28e42";
export const PACIFIC_LIFE_GRAPH_COMPANY = "Pacific Life";

const C = PACIFIC_LIFE_GRAPH_CONFIG_ID;
const knownProjectIds = ["CM", "INST", "RE", "WB", "INV", "CORP"].flatMap((division) => [
  `${C}-PROJ-${division}-001`,
  `${C}-PROJ-${division}-002`,
  `${C}-PROJ-${division}-003`,
  `${C}-DIV-${division}-segproj-1`,
  `${C}-DIV-${division}-segproj-2`,
]);

export const PACIFIC_LIFE_KNOWN_PROJECT_IDS: ReadonlySet<string> = new Set(knownProjectIds);

const normalizedSlug = (value: string) => value
  .toLowerCase()
  .replace(/&/g, "and")
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "");

const COMPANY_SCOPE = "[scope:company]";
const PORTFOLIO_SCOPE = "[scope:portfolio]";
const UNASSIGNED_SCOPE = "[scope:unassigned; reason:insufficient-context]";

export function selectStablePrimaryTeam<T extends { id: string; artId: string | null }>(
  artId: string,
  candidates: readonly T[],
  currentTeamId?: string | null,
): T | undefined {
  const onArt = candidates.filter((team) => team.artId === artId);
  const current = onArt.find((team) => team.id === currentTeamId);
  if (current) return current;
  const canonicalId = `${artId.replace("-art-", "-team-")}-0-1`;
  return onArt.find((team) => team.id === canonicalId) ??
    [...onArt].sort((a, b) => a.id.localeCompare(b.id))[0];
}

export function explicitInterventionScope(
  row: { title: string; description: string; projectName?: string | null },
  projectNames: readonly { id: string; name: string }[],
): { projectId: string; projectName: string } | { scope: "company" } | null {
  const text = `${row.title} ${row.description} ${row.projectName ?? ""}`.toLowerCase();
  const matches = projectNames.filter((project) =>
    text.includes(project.name.toLowerCase()) || text.includes(normalizedSlug(project.name).replaceAll("-", " ")));
  if (matches.length === 1) return { projectId: matches[0].id, projectName: matches[0].name };
  if (matches.length > 1) return null;
  if (/\b(enterprise|company[- ]wide|corporate|all divisions|pacific life overall)\b/.test(text)) {
    return { scope: "company" };
  }
  return null;
}

const counts = () => ({
  hierarchy: 0,
  epicsInserted: 0,
  epicsUpdated: 0,
  interventions: 0,
  interventionScopes: 0,
  metrics: 0,
  projectsRenamed: 0,
  valueStreamsRenamed: 0,
});

export async function reconcilePacificLifeGraph(configId: string): Promise<Record<string, number>> {
  const empty = counts();
  if (configId !== PACIFIC_LIFE_GRAPH_CONFIG_ID) return empty;

  return db.transaction(async (tx) => {
    const result = counts();
    const [config] = await tx.select({ id: whiteLabelConfigs.id, companyName: whiteLabelConfigs.companyName })
      .from(whiteLabelConfigs)
      .where(and(eq(whiteLabelConfigs.id, configId), eq(whiteLabelConfigs.companyName, PACIFIC_LIFE_GRAPH_COMPANY)))
      .for("update")
      .limit(1);
    if (!config) return result;

    const [divisionRows, portfolioRows, streamRows, artRows, teamRows, projectRows, epicRows] = await Promise.all([
      tx.select().from(divisions).where(eq(divisions.configId, configId)),
      tx.select().from(portfolios).where(eq(portfolios.configId, configId)),
      tx.select().from(valueStreams).where(eq(valueStreams.configId, configId)),
      tx.select().from(arts).where(eq(arts.configId, configId)),
      tx.select().from(teams).where(eq(teams.configId, configId)),
      tx.select().from(projects).where(eq(projects.configId, configId)),
      tx.select().from(epics).where(eq(epics.configId, configId)),
    ]);
    const ownedProjects = projectRows;
    const portfolioIds = new Set(portfolioRows.map((row) => row.id));
    const streamById = new Map(streamRows.map((row) => [row.id, row]));
    const artById = new Map(artRows.map((row) => [row.id, row]));
    const teamById = new Map(teamRows.map((row) => [row.id, row]));
    const epicById = new Map(epicRows.map((row) => [row.id, row]));

    const hierarchyFor = (divisionId: string, project?: (typeof projectRows)[number]) => {
      const streamId = `${configId}-vs-${divisionId.replace(`${configId}-`, "")}`;
      const stream = streamById.get(streamId);
      if (!stream?.portfolioId || !portfolioIds.has(stream.portfolioId)) {
        throw new Error(`Pacific Life graph repair: missing canonical value stream ${streamId}`);
      }
      const candidateArts = artRows.filter((row) =>
        row.valueStreamId === stream.id && row.portfolioId === stream.portfolioId);
      const needle = divisionId.endsWith("DIV-INV")
        ? "investment"
        : divisionId.endsWith("DIV-RE") ? "reinsurance" : null;
      const namedArts = needle
        ? candidateArts.filter((row) => row.name.toLowerCase().includes(needle))
        : [];
      const art = candidateArts.find((row) => row.id === project?.artId) ??
        (namedArts.length === 1 ? namedArts[0] : candidateArts.length === 1 ? candidateArts[0] : undefined);
      if (!art) throw new Error(`Pacific Life graph repair: ambiguous ART for ${stream.id}`);
      const candidateTeams = teamRows.filter((row) => row.artId === art.id);
      const team = selectStablePrimaryTeam(art.id, candidateTeams, project?.teamId);
      if (!team) throw new Error(`Pacific Life graph repair: no team on correct ART ${art.id}`);
      return { portfolioId: stream.portfolioId, valueStreamId: stream.id, artId: art.id, teamId: team.id };
    };

    const invDivisionId = `${configId}-DIV-INV`;
    const invHierarchy = hierarchyFor(invDivisionId);
    const invDivision = divisionRows.find((row) => row.id === invDivisionId);
    if (!invDivision) throw new Error("Pacific Life graph repair: Investments division missing");
    if (invDivision.portfolioId !== invHierarchy.portfolioId) {
      await tx.update(divisions).set({ portfolioId: invHierarchy.portfolioId })
        .where(and(eq(divisions.id, invDivisionId), eq(divisions.configId, configId)));
      result.hierarchy++;
    }

    const investmentPlans = new Map([
      [`${configId}-DIV-INV-segproj-1`, {
        name: "Investment Portfolio Monitoring & Risk Controls",
        description: "Modeled investment-domain plan to strengthen portfolio exposure monitoring, risk-control evidence, and investment governance; not a company-reported initiative.",
      }],
      [`${configId}-DIV-INV-segproj-2`, {
        name: "Investment Asset Data & Lineage Modernization",
        description: "Modeled investment-domain plan to improve asset data quality, lineage, valuation inputs, and monitoring readiness; not a company-reported initiative.",
      }],
    ]);
    for (const project of ownedProjects) {
      if (!project.divisionId) throw new Error(`Pacific Life graph repair: project ${project.id} has no division`);
      const hierarchy = hierarchyFor(project.divisionId, project);
      const set: Partial<typeof projects.$inferInsert> = {};
      if (project.portfolioId !== hierarchy.portfolioId) set.portfolioId = hierarchy.portfolioId;
      if (project.valueStreamId !== hierarchy.valueStreamId) set.valueStreamId = hierarchy.valueStreamId;
      if (project.artId !== hierarchy.artId) set.artId = hierarchy.artId;
      if (project.teamId !== hierarchy.teamId) set.teamId = hierarchy.teamId;
      if (project.artName !== artById.get(hierarchy.artId)?.name) set.artName = artById.get(hierarchy.artId)?.name;
      const replacement = investmentPlans.get(project.id);
      if (replacement && project.name !== replacement.name) {
        set.name = replacement.name;
        set.description = replacement.description;
        result.projectsRenamed++;
      }

      let epic = project.epicId ? epicById.get(project.epicId) : undefined;
      const sharedAcrossChains = epic
        ? projectRows.some((other) => other.id !== project.id && other.epicId === epic!.id &&
          (other.portfolioId !== hierarchy.portfolioId || other.valueStreamId !== hierarchy.valueStreamId))
        : false;
      if (!epic || sharedAcrossChains) {
        const stableId = `${project.id}-graph-epic`;
        epic = epicById.get(stableId);
        if (!epic) {
          const [inserted] = await tx.insert(epics).values({
            id: stableId,
            configId,
            portfolioId: hierarchy.portfolioId,
            valueStreamId: hierarchy.valueStreamId,
            name: `${replacement?.name ?? project.name} Delivery Epic`,
            description: `Dedicated modeled delivery epic for ${replacement?.name ?? project.name}.`,
            type: "business",
            status: "implementing",
            owner: "Portfolio Product Management",
            progress: project.epicProgress ?? "0",
          }).returning();
          epic = inserted;
          epicById.set(epic.id, epic);
          result.epicsInserted++;
        }
        set.epicId = epic.id;
        set.epicName = epic.name;
      } else if (epic.portfolioId !== hierarchy.portfolioId || epic.valueStreamId !== hierarchy.valueStreamId) {
        await tx.update(epics).set({
          portfolioId: hierarchy.portfolioId,
          valueStreamId: hierarchy.valueStreamId,
        }).where(and(eq(epics.id, epic.id), eq(epics.configId, configId)));
        epic.portfolioId = hierarchy.portfolioId;
        epic.valueStreamId = hierarchy.valueStreamId;
        result.epicsUpdated++;
      }
      if (replacement && !projectRows.some((other) => other.id !== project.id && other.epicId === epic!.id)) {
        const epicName = `${replacement.name} Delivery Epic`;
        const epicDescription = `Dedicated modeled delivery epic for ${replacement.name}.`;
        if (epic.name !== epicName || epic.description !== epicDescription) {
          await tx.update(epics).set({ name: epicName, description: epicDescription })
            .where(and(eq(epics.id, epic.id), eq(epics.configId, configId)));
          result.epicsUpdated++;
        }
        set.epicName = epicName;
      }
      if (Object.keys(set).length) {
        await tx.update(projects).set(set)
          .where(and(eq(projects.id, project.id), eq(projects.configId, configId)));
        result.hierarchy++;
      }
    }

    const reStreamId = `${configId}-vs-DIV-RE`;
    const reStream = streamById.get(reStreamId);
    if (!reStream) throw new Error(`Pacific Life graph repair: missing ${reStreamId}`);
    if (reStream.name !== "Reinsurance Risk-to-Treaty Value Flow") {
      await tx.update(valueStreams).set({
        name: "Reinsurance Risk-to-Treaty Value Flow",
        description: "Flow from cedant risk intake and assessment through treaty placement, administration, claims cooperation, and ongoing treaty monitoring.",
      }).where(and(eq(valueStreams.id, reStreamId), eq(valueStreams.configId, configId)));
      result.valueStreamsRenamed++;
    }

    const refreshedProjects = await tx.select({ id: projects.id, name: projects.name })
      .from(projects).where(eq(projects.configId, configId));
    const projectById = new Map(refreshedProjects.map((row) => [row.id, row]));
    const staleToTarget = new Map<string, { id: string; name: string }>();
    // Current and pre-rename names are both derived from this transaction's
    // tenant-owned rows, not a manually enumerated subset of business units.
    for (const old of projectRows) {
      const project = projectById.get(old.id);
      if (!project) continue;
      for (const name of [old.name, project.name]) {
        for (const slug of [normalizedSlug(name), name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name.toLowerCase().replace(/\s+/g, "-").replaceAll("&", "and")]) {
          const alias = `proj-${slug}`;
          const matches = projectRows.filter(p => normalizedSlug(p.name) === normalizedSlug(name));
          if (matches.length <= 1) staleToTarget.set(alias, project);
        }
      }
    }
    // Explicit historical aliases retained because project IDs are stable across semantic renames.
    const addHistorical = (staleId: string, targetId: string) => {
      const target = projectById.get(targetId);
      if (target) staleToTarget.set(staleId, target);
    };
    addHistorical("proj-investments-claims-intake-and-triage-transformation", `${configId}-DIV-INV-segproj-1`);
    addHistorical("proj-investments-policy-servicing-automation", `${configId}-DIV-INV-segproj-2`);
    addHistorical("proj-reinsurance-customer-self-service-and-retention", `${configId}-DIV-RE-segproj-2`);
    staleToTarget.delete("");

    const interventionRows = await tx.select().from(interventions).where(eq(interventions.configId, configId));
    for (const row of interventionRows) {
      if (row.projectId && projectById.has(row.projectId)) {
        const project = projectById.get(row.projectId)!;
        if (row.projectName !== project.name) {
          await tx.update(interventions).set({ projectName: project.name })
            .where(and(eq(interventions.id, row.id), eq(interventions.configId, configId)));
          result.interventions++;
        }
        continue;
      }
      const mapped = row.projectId ? staleToTarget.get(row.projectId.replaceAll("&", "and")) : undefined;
      if (mapped) {
        const provenSimulation = /agentselfapproved/i.test(row.agentSource) || row.triggerSource === "metric_breach";
        const description = provenSimulation && !row.description.startsWith("[Simulation]")
          ? `[Simulation] ${row.description}`
          : row.description;
        await tx.update(interventions).set({ projectId: mapped.id, projectName: mapped.name, description })
          .where(and(eq(interventions.id, row.id), eq(interventions.configId, configId)));
        result.interventions++;
        continue;
      }
      if (row.projectId) {
        // Some old demo templates name projects that never belonged to this
        // customer. Keep the history, but never invent a customer association.
        await tx.update(interventions).set({
          projectId: null,
          projectName: null,
          description: `${UNASSIGNED_SCOPE} Unresolved legacy project reference: ${row.projectId} (${row.projectName ?? "unnamed"}). ${row.description}`,
        }).where(and(eq(interventions.id, row.id), eq(interventions.configId, configId)));
        result.interventionScopes++;
        continue;
      }
      const scope = explicitInterventionScope(row, refreshedProjects);
      if (scope && "projectId" in scope) {
        await tx.update(interventions).set(scope)
          .where(and(eq(interventions.id, row.id), eq(interventions.configId, configId)));
        result.interventions++;
      } else if (!row.description.includes(COMPANY_SCOPE) &&
          !row.description.includes(PORTFOLIO_SCOPE) &&
          !row.description.includes(UNASSIGNED_SCOPE)) {
        const marker = scope?.scope === "company" ? COMPANY_SCOPE : UNASSIGNED_SCOPE;
        await tx.update(interventions).set({ description: `${marker} ${row.description}` })
          .where(and(eq(interventions.id, row.id), eq(interventions.configId, configId)));
        result.interventionScopes++;
      }
    }

    const metricRows = await tx.select().from(projectMetrics).where(eq(projectMetrics.configId, configId));
    for (const metric of metricRows) {
      const project = projectById.get(metric.projectId);
      if (!project) throw new Error(`Pacific Life graph repair: metric ${metric.id} has invalid project ${metric.projectId}`);
      if (metric.projectName !== project.name) {
        await tx.update(projectMetrics).set({ projectName: project.name, lastUpdated: new Date() })
          .where(and(eq(projectMetrics.id, metric.id), eq(projectMetrics.configId, configId)));
        result.metrics++;
      }
    }

    return result;
  });
}