import { and, eq, sql } from "drizzle-orm";
import { deployGates, incidents, projects, services, whiteLabelConfigs } from "@shared/schema";
import { db } from "./db";
import { ALLIANZ_DEMO_CONFIG_ID } from "./allianzDemoReconciliation";
import { ALLIANZ_AIOPS_NOTICE, ALLIANZ_CATALOG_PROJECTS, aiopsHash, buildAllianzProjectService, buildSyntheticIncidentResolution } from "./allianzAiopsModel";

const simulated = (text: string | null) =>
  /\bsimulated\b|\bsynthetic\b/i.test(text ?? "") ? text! : `[Simulated] ${text ?? "Demo operational scenario"}`;

/** Complete the synthetic Allianz operating model without changing other tenants. */
export async function reconcileAllianzAiopsCoverage(
  configId: string,
  database: typeof db = db,
) {
  if (configId !== ALLIANZ_DEMO_CONFIG_ID) throw new Error("Allianz AIOps reconciliation requires the Allianz tenant");
  const result = await database.transaction(async tx => {
    const [config] = await tx.select({ companyName: whiteLabelConfigs.companyName })
      .from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId)).limit(1);
    if (config?.companyName?.trim().toLowerCase() !== "allianz") throw new Error("Allianz tenant identity did not match");
    await tx.execute(sql`select id from white_label_configs where id = ${configId} for update`);
    const [projectRows, originalServices, incidentRows, gateRows] = await Promise.all([
      tx.select().from(projects).where(eq(projects.configId, configId)),
      tx.select().from(services).where(eq(services.configId, configId)),
      tx.select().from(incidents).where(eq(incidents.configId, configId)),
      tx.select().from(deployGates).where(eq(deployGates.configId, configId)),
    ]);
    if (!projectRows.length) throw new Error("Allianz AIOps reconciliation found no projects");
    const counts = {
      aiopsServiceLinksAdded: 0, aiopsServicesInserted: 0, aiopsServicesLabeled: 0,
      aiopsIncidentsInserted: 0, aiopsIncidentsLabeled: 0,
      aiopsIncidentHistoriesCompleted: 0,
      aiopsGatesInserted: 0, aiopsGatesLabeled: 0, aiopsGateLinksRepaired: 0, aiopsProjectsCovered: 0,
    };
    const projectById = new Map(projectRows.map(p => [p.id, p]));
    const projectByName = new Map(projectRows.map(p => [p.name.toLowerCase(), p]));
    const serviceRows = [...originalServices];
    for (let index = 0; index < serviceRows.length; index++) {
      const service = serviceRows[index];
      const targetName = ALLIANZ_CATALOG_PROJECTS[service.slug];
      const target = targetName ? projectByName.get(targetName.toLowerCase()) : undefined;
      // A valid, unambiguous stored gate is stronger mapping evidence than a
      // newly invented primary association for the legacy synthetic catalog.
      const gateProjectIds = [...new Set(gateRows.filter(g => g.serviceId === service.id &&
        projectById.has(g.projectId)).map(g => g.projectId))];
      const recordedProjectId = targetName && gateProjectIds.length === 1 ? gateProjectIds[0] : undefined;
      const projectId = recordedProjectId ??
        (service.projectId && projectById.has(service.projectId) ? service.projectId : target?.id);
      if (!projectId) throw new Error(`Synthetic Allianz service has no project mapping: ${service.slug}`);
      const description = service.description?.includes(ALLIANZ_AIOPS_NOTICE)
        ? service.description : `${service.description ?? "Illustrative service."} ${ALLIANZ_AIOPS_NOTICE}`;
      const previousSlo = service.slo && typeof service.slo === "object" ? service.slo as Record<string, unknown>
        : { latencyMs: 300, errorRate: 0.01, availability: 0.999 };
      const slo = { ...previousSlo, source: "simulated", observed: false };
      if (projectId !== service.projectId || description !== service.description ||
          JSON.stringify(slo) !== JSON.stringify(service.slo)) {
        await tx.update(services).set({ projectId, description, slo })
          .where(and(eq(services.id, service.id), eq(services.configId, configId)));
        if (projectId !== service.projectId) counts.aiopsServiceLinksAdded++;
        counts.aiopsServicesLabeled++;
      }
      serviceRows[index] = { ...service, projectId, description, slo };
    }
    const covered = new Set(serviceRows.map(s => s.projectId));
    for (const project of projectRows) {
      if (covered.has(project.id)) continue;
      const seed = buildAllianzProjectService(configId, project);
      const [created] = await tx.insert(services).values(seed).onConflictDoNothing().returning();
      if (!created) throw new Error(`Synthetic service identity conflict for ${project.name}`);
      serviceRows.push(created);
      covered.add(project.id);
      counts.aiopsServicesInserted++;
    }
    counts.aiopsProjectsCovered = projectRows.filter(p => covered.has(p.id)).length;

    // Disclose demo origin and complete missing synthetic resolution history.
    for (const incident of incidentRows) {
      const title = simulated(incident.title);
      const resolution = incident.status === "resolved" && !incident.resolvedAt
        ? buildSyntheticIncidentResolution(incident, new Date()) : null;
      if (title === incident.title && !resolution) continue;
      await tx.update(incidents).set({ title, ...resolution })
        .where(and(eq(incidents.id, incident.id), eq(incidents.configId, configId)));
      if (title !== incident.title) counts.aiopsIncidentsLabeled++;
      if (resolution) counts.aiopsIncidentHistoriesCompleted++;
    }
    const activeIncidents = new Set(incidentRows.filter(i => i.status !== "resolved").map(i => i.serviceId));
    for (const service of serviceRows) {
      if (!/^(degraded|down)$/.test(service.status ?? "") || activeIncidents.has(service.id)) continue;
      if (projectById.get(service.projectId!)?.status === "planning") continue;
      const startedAt = new Date(Date.now() - (1 + aiopsHash(`${service.id}:age`) % 24) * 3600000);
      const down = service.status === "down";
      const symptom = down
        ? "Synthetic demo availability drop below the modeled SLO."
        : "Synthetic demo p95 latency and error-rate breach against the modeled SLO.";
      const created = await tx.insert(incidents).values({
        id: `${service.id}-demo-incident`, configId, serviceId: service.id, serviceName: service.name,
        title: `[Simulated] ${service.name} — ${down ? "availability degradation" : "latency / error-rate alert"}`,
        severity: down ? "sev1" : "sev2", status: down ? "open" : "mitigating",
        symptom, rootCause: "Illustrative scenario: dependency saturation during a modeled change rollout.",
        startedAt, assignedAgents: ["sre-on-call", "service-owner"],
        timeline: [{ ts: startedAt.toISOString(), actor: "AIOps (simulated)", action: "detected", detail: symptom }],
      }).onConflictDoNothing().returning({ id: incidents.id });
      counts.aiopsIncidentsInserted += created.length;
    }
    for (const gate of gateRows) {
      const linkedService = serviceRows.find(service => service.id === gate.serviceId);
      const projectId = projectById.has(gate.projectId) ? gate.projectId : linkedService?.projectId;
      if (!projectId) throw new Error(`Synthetic gate has no valid project or service mapping: ${gate.id}`);
      const notice = "Synthetic pre-deploy scenario; not project delivery progress or actual deployment approval.";
      const rationale = `${simulated(gate.rationale)}${gate.rationale?.includes(notice) ? "" : ` ${notice}`}`;
      if (rationale === gate.rationale && projectId === gate.projectId) continue;
      await tx.update(deployGates).set({ rationale, projectId })
        .where(and(eq(deployGates.id, gate.id), eq(deployGates.configId, configId)));
      if (rationale !== gate.rationale) counts.aiopsGatesLabeled++;
      if (projectId !== gate.projectId) counts.aiopsGateLinksRepaired++;
    }
    // A fixed cohort prevents each replay from selecting four more projects.
    const candidates = projectRows.filter(p => /^(active|at-risk|delayed)$/.test(p.status ?? ""))
      .sort((a, b) => aiopsHash(a.id) - aiopsHash(b.id)).slice(0, 4);
    const decisions = ["proceed", "hold", "block", "proceed"] as const;
    for (const [index, project] of candidates.entries()) {
      if (gateRows.some(g => g.projectId === project.id)) continue;
      const service = serviceRows.find(s => s.projectId === project.id)!;
      const decision = decisions[index];
      const riskScore = (decision === "block" ? 78 : decision === "hold" ? 48 : 8) + aiopsHash(project.id) % 18;
      const detail = decision === "proceed" ? "Modeled rollback and test checks pass."
        : decision === "hold" ? "Modeled dependency validation awaits review."
        : "Modeled regression signal requires remediation.";
      const created = await tx.insert(deployGates).values({
        id: `${service.id}-demo-gate`, configId, projectId: project.id, serviceId: service.id,
        changeRef: `DEMO-PR-${4000 + aiopsHash(project.id) % 6000}`, decision, riskScore,
        rationale: `[Simulated] ${detail} Synthetic pre-deploy scenario; not project delivery progress or actual deployment approval.`,
        evaluatedBy: "observability (simulated)",
        signals: [{ name: "Synthetic change validation", status: decision === "proceed" ? "pass" : decision === "hold" ? "warn" : "fail", detail, weight: 3, source: "simulated" }],
      }).onConflictDoNothing().returning({ id: deployGates.id });
      counts.aiopsGatesInserted += created.length;
    }
    return counts;
  });
  const { ensureServiceConnectivity } = await import("./observabilityGenerator");
  return { ...result, aiopsDependencyEdgesInserted: await ensureServiceConnectivity(configId, database) };
}
