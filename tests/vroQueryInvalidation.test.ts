import assert from "node:assert/strict";
import test from "node:test";
import { shouldInvalidateVroQuery } from "../client/src/lib/vroQueryInvalidation";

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
