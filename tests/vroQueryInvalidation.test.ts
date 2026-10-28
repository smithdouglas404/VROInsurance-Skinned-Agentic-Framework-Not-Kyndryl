import assert from "node:assert/strict";
import test from "node:test";
import { shouldInvalidateVroQuery, isVroQueryKey } from "../client/src/lib/vroQueryInvalidation";

const configId = "allianz";

test("scopes lifecycle, review, and graph refreshes to the matching tenant", () => {
  const scope = {
    configId,
    entityId: "opportunity-1",
    entityType: "opportunity",
    targetFields: ["mondayOpportunityReview", "graphProjection"],
  };

  assert.equal(shouldInvalidateVroQuery(["/api/business-case-lifecycle", { configId }], scope), true);
  assert.equal(shouldInvalidateVroQuery(["business-case-opportunities", configId], scope), true);
  assert.equal(shouldInvalidateVroQuery(["admin", "monday-vro-opportunity-reviews", configId], scope), true);
  assert.equal(shouldInvalidateVroQuery(["admin", "vro-temporal-graph", configId], scope), true);
  assert.equal(shouldInvalidateVroQuery(["admin", "monday-vro-opportunity-reviews", "other"], scope), false);
  assert.equal(shouldInvalidateVroQuery(["/api/predictive-risk", { configId }], scope), false);
});

test("keeps broad tenant refresh only for legacy messages without record scope", () => {
  assert.equal(shouldInvalidateVroQuery(["/api/value-streams", { configId }], { configId }), true);
  assert.equal(shouldInvalidateVroQuery(["/api/value-streams", { configId: "other" }], { configId }), false);
});

test("refreshes the composed V2 workbench only for the matching tenant", () => {
  const key = ["unified-workbench", configId];
  assert.equal(
    shouldInvalidateVroQuery(key, { configId, entityId: "project-1", entityType: "project" }),
    true,
  );
  assert.equal(
    shouldInvalidateVroQuery(key, { configId, targetFields: ["graphProjection"] }),
    true,
  );
  assert.equal(
    shouldInvalidateVroQuery(["unified-workbench", "other"], {
      configId,
      entityId: "project-1",
      entityType: "project",
    }),
    false,
  );
});

test("matches project updates to project and portfolio queries rather than unrelated tenant views", () => {
  const scope = { configId, entityId: "project-1", entityType: "project", targetFields: ["deliveryHealth"] };
  assert.equal(shouldInvalidateVroQuery(["/api/projects", { configId }], scope), true);
  assert.equal(shouldInvalidateVroQuery(["admin", "vro-temporal-graph", configId], scope), true);
  assert.equal(shouldInvalidateVroQuery(["/api/predictive-risk", { configId }], scope), false);
});

test("two tenant scopes never cross — a refresh for one tenant invalidates no query of the other", () => {
  const tenantA = "allianz";
  const tenantB = "tenant-b";
  const keysA = [
    ["unified-workbench", tenantA],
    ["/api/business-case-lifecycle", { configId: tenantA }],
    ["/api/projects", { configId: tenantA }],
    ["admin", "vro-temporal-graph", tenantA],
  ];
  const keysB = [
    ["unified-workbench", tenantB],
    ["/api/business-case-lifecycle", { configId: tenantB }],
    ["/api/projects", { configId: tenantB }],
    ["admin", "vro-temporal-graph", tenantB],
  ];
  // Tenant-only scopes are the BROADEST refresh; proving even these touch zero
  // cross-tenant keys is the strongest no-crossover guarantee (scoped events are narrower).
  const eventA = { configId: tenantA };
  const eventB = { configId: tenantB };
  // Tenant A event: touches only A's keys, none of B's.
  for (const k of keysA) assert.equal(shouldInvalidateVroQuery(k, eventA), true);
  for (const k of keysB) assert.equal(shouldInvalidateVroQuery(k, eventA), false);
  // Symmetric: Tenant B event touches only B's keys, none of A's.
  for (const k of keysB) assert.equal(shouldInvalidateVroQuery(k, eventB), true);
  for (const k of keysA) assert.equal(shouldInvalidateVroQuery(k, eventB), false);
});

test("two projects: a project event in one tenant never reaches the other tenant's project widget", () => {
  const eventA = { configId: "allianz", entityId: "project-1", entityType: "project" };
  // The other tenant's project-2 widget is not invalidated by tenant A's project event.
  assert.equal(shouldInvalidateVroQuery(["/api/projects", "project-2", { configId: "tenant-b" }], eventA), false);
  // Unrelated views are never invalidated by a project event.
  assert.equal(shouldInvalidateVroQuery(["/api/predictive-risk", { configId: "allianz" }], eventA), false);
  // (Within the same tenant, project/portfolio queries DO refetch — the client
  // re-reads its own endpoint for correct data; a refresh signal never pushes a
  // payload, so no widget is overwritten with another's values.)
});

test("reconnect catch-up targets only VRO query roots, not every query", () => {
  assert.equal(isVroQueryKey(["unified-workbench", configId]), true);
  assert.equal(isVroQueryKey(["/api/business-case-lifecycle", { configId }]), true);
  assert.equal(isVroQueryKey(["/api/projects", { configId }]), true);
  assert.equal(isVroQueryKey(["/api/value-streams", { configId }]), true);
  assert.equal(isVroQueryKey(["monday-opportunity-reviews", configId]), true);
  assert.equal(isVroQueryKey(["admin", "vro-temporal-graph", configId]), true);
  // Non-VRO queries are left alone (socket connectivity is not data-sync health).
  assert.equal(isVroQueryKey(["/api/predictive-risk", { configId }]), false);
  assert.equal(isVroQueryKey(["notifications"]), false);
  assert.equal(isVroQueryKey(["connection-status"]), false);
});
