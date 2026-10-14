import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { externalForcesCacheKey, getSavedExternalContext, SOURCE_REVIEWED_AT } from "../server/externalForcesContext";
const config = "915234c6-c6d5-475c-99b1-59d117a28e42";

test("saved context requires the exact customer and owned project", () => {
  assert.equal(getSavedExternalContext("other", "other-project", "Underwriting", "Pacific Life"), null);
  assert.equal(getSavedExternalContext(config, "other-project", "Underwriting", "Pacific Life"), null);
  assert.equal(getSavedExternalContext(config, `${config}-PROJ-RE-001`, "Underwriting", "Other company"), null);
});
test("saved context is dated research, not a successful live scan", () => {
  const result = getSavedExternalContext(config, `${config}-PROJ-RE-001`, "UnderwriteMe AI Engine", "Pacific Life")!;
  assert.equal(result.mode, "saved-research");
  assert.equal(result.generatedAt, SOURCE_REVIEWED_AT);
  assert.match(result.summary, /not a live current-events scan/i);
  assert.ok(result.forces.some(f => f.summary.includes("first client")));
  assert.ok(result.forces.some(f => f.summary.includes("103 senior")));
  assert.ok(result.forces.every(f => /not|assessment|assumption/i.test(f.impact)));
  assert.ok(result.citations.every(url => new URL(url).protocol === "https:"));
});
test("Japan project retains dated transaction context, not a current risk assertion", () => {
  const result = getSavedExternalContext(config, `${config}-re-japan-alm`, "Japan ALM", "Pacific Life")!;
  assert.ok(result.forces.some(f => f.horizon.includes("2026-06-09")));
  assert.ok(result.forces.some(f => f.horizon.includes("2026-08-19")));
  assert.ok(!result.forces.some(f => ["high", "critical"].includes(f.severity)));
});
test("persistent scan cache keys cannot collide across companies", () => {
  assert.notEqual(externalForcesCacheKey("one", "project"), externalForcesCacheKey("two", "project"));
});
test("scan route fails fast without configuration and bounds provider work", () => {
  const route = readFileSync("server/routes.ts", "utf8").split('app.get("/api/projects/:id/external-forces"')[1].split('app.get("/api/white-label/favicon"')[0];
  assert.ok(route.indexOf("if (!hasManagedWebSearch())") < route.indexOf("await searchWithManagedWebSearch"));
  assert.match(route, /searchWithManagedWebSearch\(userQuery, sysPrompt\)/);
  assert.match(route, /externalForcesInFlight\.get\(cacheKey\)/);
  assert.match(route, /setCached\(cacheKey, payload, Math\.max\(ttl \/ 3600_000, 30 \* 24\)\)/);
  assert.match(route, /storage\.getCompanyOverview\(cfgId\)/);
  assert.match(route, /tenantConfig\?\.industry/);
  assert.match(route, /tenantConfig\?\.headquarters/);
  assert.doesNotMatch(route, /\|\| "insurance \/ financial services"/);
});