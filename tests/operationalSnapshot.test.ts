import assert from "node:assert/strict";
import test from "node:test";
import type {
  DeployGate,
  Incident,
  Project,
  Service,
  ServiceDependency,
} from "../shared/schema";
import {
  buildOperationalSnapshot,
  isActiveIncident,
  OperationalSnapshotNotFoundError,
  OperationalSnapshotServiceNotFoundError,
} from "../server/operationalSnapshot";
import { computeBlastRadius } from "../server/observabilityAgent";

const project = (id: string, configId = "tenant"): Project => ({
  id, configId, name: id, divisionId: null, status: "active",
} as Project);
const service = (
  id: string,
  projectId: string | null,
  status = "healthy",
  configId = "tenant",
): Service => ({
  id, configId, projectId, status, name: id, slug: id, tier: "tier-1",
} as Service);
const dependency = (
  id: string,
  upstreamId: string,
  downstreamId: string,
  configId = "tenant",
): ServiceDependency => ({
  id, configId, upstreamId, downstreamId, criticality: "high",
} as ServiceDependency);
const incident = (
  id: string,
  serviceId: string | null,
  severity = "sev2",
  status = "open",
  resolvedAt: Date | null = null,
  configId = "tenant",
): Incident => ({
  id, configId, serviceId, severity, status, resolvedAt, title: id,
} as Incident);
const gate = (
  id: string,
  projectId: string,
  serviceId: string | null,
  configId = "tenant",
): DeployGate => ({
  id, configId, projectId, serviceId, decision: "proceed", riskScore: 1,
} as DeployGate);

const fixture = () => ({
  configId: "tenant",
  projects: [project("project-a"), project("project-b"), project("foreign-project", "other")],
  services: [
    service("a", "project-a", "degraded"),
    service("b", "project-b", "down"),
    service("unmapped", null),
    service("bad-link", "foreign-project"),
    service("foreign-service", "project-a", "healthy", "other"),
  ],
  dependencies: [
    dependency("b-to-a", "b", "a"),
    dependency("unmapped-to-b", "unmapped", "b"),
    dependency("cycle", "a", "b"),
    dependency("bad-endpoint", "missing", "a"),
    dependency("foreign-dep", "foreign-service", "a", "other"),
  ],
  incidents: [
    incident("a-open", "a", "SEV1"),
    incident("a-resolved-status", "a", "sev1", "RESOLVED"),
    incident("a-resolved-at", "a", "sev1", "open", new Date()),
    incident("b-open", "b"),
    incident("unmapped-open", "unmapped"),
    incident("orphan", "missing"),
    incident("foreign-incident", "a", "sev1", "open", null, "other"),
  ],
  deployGates: [
    gate("a-gate", "project-a", "a"),
    gate("wrong-project", "project-b", "a"),
    gate("bad-service", "project-a", "missing"),
    gate("project-gate", "project-a", null),
  ],
});

test("synthetic telemetry provenance is visible without relabeling other tenant records", () => {
  const data = fixture();
  const existing = buildOperationalSnapshot(data);
  assert.match(existing.sourceNotice, /recorded operational state/);
  data.services[0].slo = { source: "simulated", observed: false };
  assert.match(buildOperationalSnapshot(data).sourceNotice, /Synthetic demo/);
  assert.match(buildOperationalSnapshot(data).sourceNotice, /not observed production data/);
});

test("active incidents consistently exclude resolved status and resolvedAt", () => {
  assert.equal(isActiveIncident(incident("open", "a")), true);
  assert.equal(isActiveIncident(incident("status", "a", "sev1", "ReSoLvEd")), false);
  assert.equal(isActiveIncident(incident("timestamp", "a", "sev1", "open", new Date())), false);
});

test("project scope includes incidents and health from its full upstream graph context", () => {
  const snapshot = buildOperationalSnapshot({ ...fixture(), projectId: "project-a" });

  assert.deepEqual(snapshot.directServiceIds, ["a"]);
  assert.deepEqual(snapshot.contextServiceIds, ["b", "unmapped"]);
  assert.deepEqual(snapshot.services.map((item) => item.id), ["a", "b", "unmapped"]);
  assert.deepEqual(snapshot.dependencies.map((item) => item.id), [
    "b-to-a", "unmapped-to-b", "cycle",
  ]);
  assert.equal(snapshot.counts.services, 3);
  assert.equal(snapshot.counts.degraded, 1);
  assert.equal(snapshot.counts.down, 1);
  assert.equal(snapshot.counts.openIncidents, 3);
  assert.equal(snapshot.counts.sev1, 1);
  assert.equal(snapshot.counts.sev2, 2);
  assert.equal(snapshot.counts.resolvedIncidents, 2);
  assert.deepEqual(snapshot.incidents.map((item) => item.id), [
    "a-open", "a-resolved-status", "a-resolved-at", "b-open", "unmapped-open",
  ]);
  assert.deepEqual(snapshot.deployGates.map((item) => item.id), ["a-gate", "project-gate"]);
  assert.match(snapshot.sourceNotice, /dependency priorities are modeled/i);
  assert.match(snapshot.sourceNotice, /users and revenue impact are not measured/i);
});

test("all, unmapped, and reset scopes retain the intended records", () => {
  const data = fixture();
  const all = buildOperationalSnapshot(data);
  const reset = buildOperationalSnapshot({ ...data, projectId: null });
  assert.deepEqual(reset.directServiceIds, all.directServiceIds);
  assert.ok(all.incidents.some((item) => item.id === "orphan"));
  assert.ok(all.topologyWarnings.some((warning) => warning.includes("no valid service mapping")));
  assert.equal(all.counts.services, 4);
  assert.equal(all.counts.openIncidents, 4);

  const unmapped = buildOperationalSnapshot({ ...data, projectId: "unmapped" });
  assert.deepEqual(unmapped.directServiceIds, ["unmapped", "bad-link"]);
  assert.equal(unmapped.counts.unmappedServices, 2);
  assert.deepEqual(unmapped.incidents.map((item) => item.id), ["unmapped-open"]);
  assert.equal(unmapped.services.find((item) => item.id === "bad-link")?.projectId, null);
  assert.equal(data.services.find((item) => item.id === "bad-link")?.projectId, "foreign-project");
  assert.deepEqual(unmapped.mappingIssues.map((item) => item.serviceId), ["bad-link"]);
});

test("project summaries expose all related incidents and classify direct incidents", () => {
  const snapshot = buildOperationalSnapshot(fixture());
  const a = snapshot.projectSummaries.find((summary) => summary.projectId === "project-a")!;
  const b = snapshot.projectSummaries.find((summary) => summary.projectId === "project-b")!;

  assert.deepEqual(a.directServiceIds, ["a"]);
  assert.deepEqual(a.directOpenIncidentIds, ["a-open"]);
  assert.deepEqual(a.openIncidentIds, ["a-open", "b-open", "unmapped-open"]);
  assert.deepEqual(a.sev1IncidentIds, ["a-open"]);
  assert.deepEqual(a.dependencyIncidentIds, ["b-open", "unmapped-open"]);
  assert.deepEqual(b.directOpenIncidentIds, ["b-open"]);
  assert.deepEqual(b.openIncidentIds, ["a-open", "b-open", "unmapped-open"]);
  assert.deepEqual(b.dependencyIncidentIds, ["a-open", "unmapped-open"]);
  assert.deepEqual(snapshot.projects.map((item) => item.id), ["project-a", "project-b"]);
});

test("unknown and cross-tenant requested projects are not found", () => {
  for (const projectId of ["unknown", "foreign-project"]) {
    assert.throws(
      () => buildOperationalSnapshot({ ...fixture(), projectId }),
      OperationalSnapshotNotFoundError,
    );
  }
});

test("mapping changes are reflected from input without inferred ownership", () => {
  const data = fixture();
  const linked = {
    ...data,
    services: data.services.map((item) =>
      item.id === "unmapped" ? { ...item, projectId: "project-a" } : item),
  };
  assert.ok(buildOperationalSnapshot({ ...data, projectId: "unmapped" }).directServiceIds.includes("unmapped"));
  assert.ok(!buildOperationalSnapshot({ ...linked, projectId: "unmapped" }).directServiceIds.includes("unmapped"));
  assert.ok(buildOperationalSnapshot({ ...linked, projectId: "project-a" }).directServiceIds.includes("unmapped"));
});

test("service scope narrows records to the selected root and upstream closure without shrinking its graph", () => {
  const data = {
    configId: "tenant",
    projects: [project("project-a"), project("project-b")],
    services: [
      service("a", "project-a", "degraded"),
      service("shared-2", null, "down"),
      service("shared-1", null),
      service("shared-0", null),
      service("unrelated", "project-b"),
    ],
    dependencies: [
      dependency("s0-s1", "shared-0", "shared-1"),
      dependency("s1-s2", "shared-1", "shared-2"),
      dependency("s2-a", "shared-2", "a"),
    ],
    incidents: [
      incident("on-a", "a", "sev1"),
      incident("on-s2", "shared-2", "sev1"),
      incident("on-s1", "shared-1", "sev2"),
      incident("on-s0", "shared-0", "sev3"),
      incident("unrelated", "unrelated", "sev1"),
    ],
    deployGates: [],
  };

  const snapshot = buildOperationalSnapshot({
    ...data,
    projectId: "project-a",
    serviceId: "shared-1",
  });
  assert.deepEqual(snapshot.directServiceIds, ["shared-1"]);
  assert.deepEqual(snapshot.contextServiceIds, ["shared-0"]);
  assert.deepEqual(
    snapshot.services.map((item) => item.id),
    ["a", "shared-2", "shared-1", "shared-0"],
  );
  assert.deepEqual(
    snapshot.dependencies.map((item) => item.id),
    ["s0-s1", "s1-s2", "s2-a"],
  );
  assert.deepEqual(snapshot.incidents.map((item) => item.id), ["on-s1", "on-s0"]);
  assert.equal(snapshot.counts.services, 2);
  assert.equal(snapshot.counts.openIncidents, 2);
  assert.equal(snapshot.counts.sev1, 0);
  assert.equal(snapshot.counts.sev2, 1);
  assert.equal(snapshot.counts.sev3, 1);
  assert.deepEqual(snapshot.scope, {
    projectId: "project-a",
    serviceId: "shared-1",
    label: "project-a · shared-1",
  });
  assert.deepEqual(
    snapshot.projectSummaries.find((item) => item.projectId === "project-a")?.openIncidentIds,
    ["on-a", "on-s2", "on-s1", "on-s0"],
  );

  const tenantNode = buildOperationalSnapshot({ ...data, serviceId: "shared-1" });
  assert.equal(tenantNode.services.length, data.services.length);
  assert.deepEqual(tenantNode.directServiceIds, ["shared-1"]);
  assert.deepEqual(tenantNode.contextServiceIds, ["shared-0"]);

  for (const serviceId of ["unrelated", "missing"]) {
    assert.throws(
      () => buildOperationalSnapshot({ ...data, projectId: "project-a", serviceId }),
      OperationalSnapshotServiceNotFoundError,
    );
  }
});

test("transitive shared dependencies drive project incidents, counts, and gates without double counting", () => {
  const projects = [project("project-a"), project("project-b"), project("unrelated")];
  const services = [
    service("a", "project-a", "degraded"),
    service("b", "project-b"),
    service("unrelated-root", "unrelated"),
    service("shared-0", null),
    service("shared-1", null),
    service("shared-2", null),
    service("shared-3", null),
    service("shared-4", null),
    service("shared-5", null, "down"),
  ];
  const dependencies = [
    dependency("s0-s1", "shared-0", "shared-1"),
    dependency("s1-s2", "shared-1", "shared-2"),
    dependency("s2-s3", "shared-2", "shared-3"),
    dependency("s3-s4", "shared-3", "shared-4"),
    dependency("s4-s5", "shared-4", "shared-5"),
    dependency("s5-a", "shared-5", "a"),
    dependency("s5-b", "shared-5", "b"),
    // The upstream traversal must terminate and must not duplicate a root.
    dependency("cycle", "shared-4", "shared-2"),
    dependency("root-cycle", "a", "shared-3"),
  ];
  const incidents = [
    incident("a-sev1", "a", "sev1"),
    incident("shared-sev2", "shared-3", "SEV2"),
    incident("shared-sev3", "shared-0", "sev3"),
    incident("shared-resolved", "shared-2", "sev1", "resolved"),
    incident("unrelated-sev1", "unrelated-root", "sev1"),
  ];
  const data = {
    configId: "tenant",
    projects,
    services,
    dependencies,
    incidents,
    deployGates: [
      gate("shared-gate", "project-a", "shared-0"),
      gate("unrelated-gate", "project-a", "unrelated-root"),
    ],
  };

  const scoped = buildOperationalSnapshot({ ...data, projectId: "project-a" });
  assert.deepEqual(scoped.directServiceIds, ["a"]);
  assert.deepEqual(
    [...scoped.contextServiceIds].sort(),
    ["shared-0", "shared-1", "shared-2", "shared-3", "shared-4", "shared-5"],
  );
  assert.equal(new Set(scoped.services.map((item) => item.id)).size, scoped.services.length);
  assert.equal(scoped.services.filter((item) => item.id === "a").length, 1);
  assert.deepEqual(
    scoped.incidents.map((item) => item.id),
    ["a-sev1", "shared-sev2", "shared-sev3", "shared-resolved"],
  );
  assert.deepEqual(scoped.counts, {
    services: 7,
    healthy: 5,
    degraded: 1,
    down: 1,
    openIncidents: 3,
    sev1: 1,
    sev2: 1,
    sev3: 1,
    resolvedIncidents: 1,
    unmappedServices: 6,
  });
  assert.deepEqual(scoped.deployGates.map((item) => item.id), ["shared-gate"]);
  assert.ok(scoped.topologyWarnings.some((warning) => warning.includes("Dependency cycle")));

  const summaryA = scoped.projectSummaries.find((item) => item.projectId === "project-a")!;
  const summaryB = scoped.projectSummaries.find((item) => item.projectId === "project-b")!;
  const unrelated = scoped.projectSummaries.find((item) => item.projectId === "unrelated")!;
  assert.deepEqual(summaryA.directOpenIncidentIds, ["a-sev1"]);
  assert.deepEqual(summaryA.openIncidentIds, ["a-sev1", "shared-sev2", "shared-sev3"]);
  assert.deepEqual(summaryA.dependencyIncidentIds, ["shared-sev2", "shared-sev3"]);
  assert.deepEqual(summaryB.openIncidentIds, ["a-sev1", "shared-sev2", "shared-sev3"]);
  assert.deepEqual(unrelated.openIncidentIds, ["unrelated-sev1"]);

  const all = buildOperationalSnapshot(data);
  assert.equal(all.counts.openIncidents, 4);
  assert.equal(all.counts.sev1, 2);
  assert.equal(all.counts.sev2, 1);
  assert.equal(all.counts.sev3, 1);
  assert.equal(all.counts.resolvedIncidents, 1);
});

test("blast radius excludes cycle root and endpoints outside supplied services", () => {
  const services = [service("a", null), service("b", null)];
  const blast = computeBlastRadius("a", services, [
    dependency("a-b", "a", "b"),
    dependency("b-a", "b", "a"),
    dependency("b-missing", "b", "missing"),
  ]);
  assert.deepEqual(blast.affected.map((item) => item.id), ["b"]);
  assert.equal(blast.totals.services, 1);
  assert.deepEqual(blast.propagationEdges, [{ upstreamId: "a", downstreamId: "b" }]);
});

test("blast radius chooses deterministic BFS first-reach propagation edges", () => {
  const services = ["a", "b", "c", "d"].map((id) => service(id, null));
  const edges = [
    dependency("c-d", "c", "d"),
    dependency("a-c", "a", "c"),
    dependency("b-d", "b", "d"),
    dependency("a-b", "a", "b"),
  ];
  const first = computeBlastRadius("a", services, edges);
  const second = computeBlastRadius("a", services, [...edges].reverse());
  assert.deepEqual(first.propagationEdges, second.propagationEdges);
  assert.deepEqual(first.propagationEdges, [
    { upstreamId: "a", downstreamId: "b" },
    { upstreamId: "a", downstreamId: "c" },
    { upstreamId: "b", downstreamId: "d" },
  ]);
});