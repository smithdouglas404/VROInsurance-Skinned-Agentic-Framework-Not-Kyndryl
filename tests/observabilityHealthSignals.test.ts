import { test } from "node:test";
import assert from "node:assert/strict";
import { planHealthSignals, shouldSeedHealthSignals } from "../server/observabilityHealthSignals";
import type { Service, ServiceDependency, Project } from "../shared/schema";

function svc(slug: string, tier: string, projectId?: string): Service {
  return {
    id: `id-${slug}`, configId: "cfg", name: slug.replace(/-/g, " "), slug, tier,
    domain: null, owner: null, region: null, projectId: projectId ?? null,
    status: "healthy", slo: null, description: null, createdAt: new Date(),
  } as Service;
}
function dep(up: string, down: string, crit = "high"): ServiceDependency {
  return { id: `${up}-${down}`, configId: "cfg", upstreamId: `id-${up}`, downstreamId: `id-${down}`, callType: "sync", criticality: crit, createdAt: new Date() } as ServiceDependency;
}
function proj(id: string): Project {
  return { id, name: id } as Project;
}

function fixture() {
  const services: Service[] = [
    svc("alpha-portal", "tier-0", "p1"),
    svc("beta-portal", "tier-0", "p2"),
    svc("gamma-quote", "tier-0"),
    svc("core-pricing", "tier-1", "p1"),
    svc("core-claims", "tier-1", "p2"),
    svc("shared-iam", "tier-1"),
    svc("data-lake", "tier-2"),
    svc("mlops", "tier-2"),
    svc("ci-cd", "tier-3"),
    svc("audit-portal", "tier-3"),
  ];
  const deps: ServiceDependency[] = [
    dep("shared-iam", "alpha-portal", "critical"),
    dep("shared-iam", "beta-portal", "critical"),
    dep("core-pricing", "alpha-portal"),
    dep("core-pricing", "gamma-quote"),
    dep("core-claims", "beta-portal"),
    dep("data-lake", "core-pricing"),
  ];
  const projects = [proj("p1"), proj("p2")];
  return { services, deps, projects };
}

test("planHealthSignals produces non-empty, grounded, in-range signals", () => {
  const { services, deps, projects } = fixture();
  const plan = planHealthSignals("cfg-chubb", services, deps, projects);

  const unhealthy = Object.keys(plan.statusBySlug);
  assert.ok(unhealthy.length >= 2, "marks at least 2 services unhealthy");
  // exactly one down once catalog is large enough
  assert.equal(Object.values(plan.statusBySlug).filter((s) => s === "down").length, 1);
  // every unhealthy slug is a real service
  const validSlugs = new Set(services.map((s) => s.slug));
  for (const slug of unhealthy) assert.ok(validSlugs.has(slug));

  // incidents reference real services and at least one is OPEN
  assert.ok(plan.incidents.length >= unhealthy.length);
  for (const i of plan.incidents) assert.ok(validSlugs.has(i.serviceSlug));
  assert.ok(plan.incidents.some((i) => i.status === "open"), "has an open incident");

  // gates reference real services and risk is in range; decisions vary
  assert.ok(plan.gates.length >= 1);
  for (const g of plan.gates) {
    assert.ok(validSlugs.has(g.serviceSlug));
    assert.ok(g.riskScore >= 0 && g.riskScore <= 100);
  }
});

test("planHealthSignals is deterministic per configId and differs across tenants", () => {
  const { services, deps, projects } = fixture();
  const a1 = planHealthSignals("cfg-a", services, deps, projects);
  const a2 = planHealthSignals("cfg-a", services, deps, projects);
  const b = planHealthSignals("cfg-b", services, deps, projects);
  assert.deepEqual(a1, a2, "same config → identical plan");
  // a different tenant seed yields a different plan (RNG-driven gates/incidents)
  assert.notDeepEqual(a1, b);
});

test("planHealthSignals returns empty for an empty catalog", () => {
  const plan = planHealthSignals("cfg", [], [], []);
  assert.deepEqual(plan, { statusBySlug: {}, incidents: [], gates: [] });
});

test("shouldSeedHealthSignals gates on the fully-applied marker", () => {
  assert.equal(shouldSeedHealthSignals(null), true);
  assert.equal(shouldSeedHealthSignals({}), true);
  assert.equal(shouldSeedHealthSignals({ healthSignalsSeededAt: new Date().toISOString() }), false);
});
