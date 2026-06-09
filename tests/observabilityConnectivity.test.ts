import { test } from "node:test";
import assert from "node:assert/strict";

import { planConnectivityEdges, type ConnNode } from "../server/observabilityGenerator";

const svc = (id: string, tier: string): ConnNode => ({ id, slug: id, tier });

function degree(
  services: ConnNode[],
  edges: { upstreamId: string; downstreamId: string }[],
): Map<string, number> {
  const d = new Map<string, number>(services.map((s) => [s.id, 0]));
  for (const e of edges) {
    d.set(e.upstreamId, (d.get(e.upstreamId) ?? 0) + 1);
    d.set(e.downstreamId, (d.get(e.downstreamId) ?? 0) + 1);
  }
  return d;
}

test("connectivity: de-isolates every service (no zero-degree node remains)", () => {
  const services = [
    svc("a", "tier-0"),
    svc("b", "tier-0"),
    svc("c", "tier-1"),
    svc("d", "tier-2"),
    svc("e", "tier-3"),
  ];
  // only one pre-existing edge -> a,b,c isolated relative to d/e topology
  const existing = [{ upstreamId: "e", downstreamId: "d" }];
  const planned = planConnectivityEdges(services, existing);
  const deg = degree(services, [...existing, ...planned]);
  for (const s of services) {
    assert.ok((deg.get(s.id) ?? 0) > 0, `${s.id} should have at least one edge`);
  }
});

test("connectivity: direction is foundational(upstream) -> consumer(downstream)", () => {
  const services = [svc("ui", "tier-0"), svc("db", "tier-3")];
  const planned = planConnectivityEdges(services, []);
  assert.equal(planned.length, 1);
  // tier-3 (more foundational) must be the upstream; tier-0 the downstream
  assert.equal(planned[0].upstreamId, "db");
  assert.equal(planned[0].downstreamId, "ui");
});

test("connectivity: idempotent — re-running after applying adds nothing", () => {
  const services = [
    svc("a", "tier-0"),
    svc("b", "tier-1"),
    svc("c", "tier-2"),
    svc("d", "tier-3"),
  ];
  const first = planConnectivityEdges(services, []);
  assert.ok(first.length > 0);
  const second = planConnectivityEdges(
    services,
    first.map((e) => ({ upstreamId: e.upstreamId, downstreamId: e.downstreamId })),
  );
  assert.equal(second.length, 0);
});

test("connectivity: never emits self-loops or duplicate/reverse pairs", () => {
  const services = [
    svc("a", "tier-0"),
    svc("b", "tier-0"),
    svc("c", "tier-1"),
    svc("d", "tier-2"),
  ];
  const existing = [{ upstreamId: "c", downstreamId: "a" }];
  const planned = planConnectivityEdges(services, existing);
  const all = [...existing, ...planned];
  const seen = new Set<string>();
  for (const e of all) {
    assert.notEqual(e.upstreamId, e.downstreamId, "no self-loop");
    const key = `${e.upstreamId}->${e.downstreamId}`;
    const rev = `${e.downstreamId}->${e.upstreamId}`;
    assert.ok(!seen.has(key) && !seen.has(rev), `no duplicate/reverse pair for ${key}`);
    seen.add(key);
  }
});

test("connectivity: deterministic — identical input yields identical plan", () => {
  const services = [
    svc("svc-1", "tier-0"),
    svc("svc-2", "tier-1"),
    svc("svc-3", "tier-2"),
    svc("svc-4", "tier-2"),
    svc("svc-5", "tier-3"),
  ];
  const a = planConnectivityEdges(services, []);
  const b = planConnectivityEdges(services, []);
  assert.deepEqual(a, b);
});

test("connectivity: single tier still connects siblings", () => {
  const services = [svc("a", "tier-2"), svc("b", "tier-2"), svc("c", "tier-2")];
  const planned = planConnectivityEdges(services, []);
  const deg = degree(services, planned);
  for (const s of services) assert.ok((deg.get(s.id) ?? 0) > 0);
});

test("connectivity: no-op when graph already fully connected", () => {
  const services = [svc("a", "tier-0"), svc("b", "tier-2")];
  const existing = [{ upstreamId: "b", downstreamId: "a" }];
  assert.equal(planConnectivityEdges(services, existing).length, 0);
});

function components(
  services: ConnNode[],
  edges: { upstreamId: string; downstreamId: string }[],
): number {
  const parent = new Map<string, string>(services.map((s) => [s.id, s.id]));
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    return r;
  };
  const union = (a: string, b: string) => parent.set(find(a), find(b));
  for (const e of edges) union(e.upstreamId, e.downstreamId);
  return new Set(services.map((s) => find(s.id))).size;
}

function outdegree(
  services: ConnNode[],
  edges: { upstreamId: string; downstreamId: string }[],
): Map<string, number> {
  const d = new Map<string, number>(services.map((s) => [s.id, 0]));
  for (const e of edges) d.set(e.upstreamId, (d.get(e.upstreamId) ?? 0) + 1);
  return d;
}

function indegree(
  services: ConnNode[],
  edges: { upstreamId: string; downstreamId: string }[],
): Map<string, number> {
  const d = new Map<string, number>(services.map((s) => [s.id, 0]));
  for (const e of edges) d.set(e.downstreamId, (d.get(e.downstreamId) ?? 0) + 1);
  return d;
}

test("connectivity: densifies — each non-foundational service depends on >=2 foundational services", () => {
  const services = [
    svc("c0a", "tier-0"),
    svc("c0b", "tier-0"),
    svc("c1a", "tier-1"),
    svc("c1b", "tier-1"),
    svc("f2a", "tier-2"),
    svc("f2b", "tier-2"),
    svc("f3a", "tier-3"),
  ];
  const planned = planConnectivityEdges(services, []);
  const inDeg = indegree(services, planned);
  // Every service that has >=2 more-foundational services available should end
  // up depending on at least 2 of them (a real mesh, not a thin tree).
  for (const s of services) {
    const ti = ["tier-0", "tier-1", "tier-2", "tier-3"].indexOf(s.tier);
    const foundationalCount = services.filter(
      (c) => ["tier-0", "tier-1", "tier-2", "tier-3"].indexOf(c.tier) > ti,
    ).length;
    const expected = Math.min(2, foundationalCount);
    assert.ok(
      (inDeg.get(s.id) ?? 0) >= expected,
      `${s.id} should depend on >=${expected} foundational services`,
    );
  }
});

test("connectivity: foundational + mid-tier nodes get a non-empty blast radius (downstream dependents)", () => {
  const services = [
    svc("c0a", "tier-0"),
    svc("c0b", "tier-0"),
    svc("c1a", "tier-1"),
    svc("c1b", "tier-1"),
    svc("f2a", "tier-2"),
    svc("f2b", "tier-2"),
  ];
  const planned = planConnectivityEdges(services, []);
  const outDeg = outdegree(services, planned);
  // Anything that is NOT in the top consumer tier must have at least one
  // dependent (so clicking it scopes a real blast radius).
  for (const s of services.filter((x) => x.tier !== "tier-0")) {
    assert.ok((outDeg.get(s.id) ?? 0) > 0, `${s.id} should have >=1 downstream dependent`);
  }
});

test("connectivity: bridges isolated nodes into the existing component (no islands)", () => {
  // One pre-connected pair (a<-d) plus isolated nodes spread across tiers.
  const services = [
    svc("a", "tier-0"),
    svc("d", "tier-2"),
    svc("b", "tier-0"),
    svc("c", "tier-1"),
    svc("e", "tier-3"),
  ];
  const existing = [{ upstreamId: "d", downstreamId: "a" }];
  assert.equal(components(services, existing) > 1, true, "starts disconnected");
  const planned = planConnectivityEdges(services, existing);
  const finalComponents = components(services, [...existing, ...planned]);
  assert.equal(finalComponents, 1, "all services end in a single connected component");
});
