import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { eq } from "drizzle-orm";
import { auditTrail, interventions } from "../shared/schema";
import { db } from "../server/db";
import { storage } from "../server/storage";

test("incident resolution serializes service health and closes only matching fanout", async (t) => {
  const configId = `test-observability-mutation-${randomUUID()}`;
  const scoped = storage.scoped(configId);
  t.after(async () => {
    // Every destructive statement is constrained to this test-only fixture.
    await db.delete(interventions).where(eq(interventions.configId, configId));
    await db.delete(auditTrail).where(eq(auditTrail.configId, configId));
    await storage.clearObservabilityData(configId);
  });

  const service = await scoped.createService({
    name: "fixture service",
    slug: `fixture-service-${randomUUID()}`,
    tier: "tier-0",
    status: "down",
  });

  const simulate = (title: string, code: string) => storage.simulateIncidentAtomic({
    configId,
    incident: {
      serviceId: service.id,
      serviceName: service.name,
      title,
      severity: "sev1",
      status: "open",
      blastRadius: {},
      timeline: [],
      assignedAgents: ["observability"],
    },
    messages: [],
    interventions: [{
      type: "dependency",
      severity: "critical",
      title: `${title} fanout`,
      description: "fixture",
      projectId: null,
      projectName: null,
      suggestedAction: "fixture",
      impact: "fixture",
      status: "pending",
      agentSource: "observability",
      isAutonomous: "true",
      triggerSource: "agent_detection",
    }],
    auditTrail: {
      confirmationCode: code,
      actionType: "incident_declared",
      actionStatus: "completed",
      entityType: "incident",
      entityId: "pending",
      entityTitle: title,
      agentSource: "observability",
      projectId: null,
      componentSource: "fixture",
      metadata: "{}",
    },
  });

  const first = await simulate("fixture incident one", "FXTURE000001");
  const second = await simulate("fixture incident two", "FXTURE000002");

  await scoped.resolveIncidentAtomic(first.incident.id, "fixture resolution");
  const afterFirst = await db.select().from(interventions)
    .where(eq(interventions.configId, configId));
  assert.equal(
    afterFirst.find((item) => item.escalatedFromAgentId === first.incident.id)?.status,
    "dismissed",
  );
  assert.equal(
    afterFirst.find((item) => item.escalatedFromAgentId === second.incident.id)?.status,
    "pending",
  );
  assert.equal((await storage.getService(service.id, configId))?.status, "down");

  // Resolving incidents sharing a service concurrently must not leave health
  // based on either transaction's stale view of the other incident.
  const third = await simulate("fixture incident three", "FXTURE000003");
  await Promise.all([
    scoped.resolveIncidentAtomic(second.incident.id, "fixture resolution"),
    scoped.resolveIncidentAtomic(third.incident.id, "fixture resolution"),
  ]);
  assert.equal((await storage.getService(service.id, configId))?.status, "healthy");
});