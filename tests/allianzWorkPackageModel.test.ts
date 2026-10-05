import test from "node:test";
import assert from "node:assert/strict";
import { ALLIANZ_WORK_PACKAGES } from "../server/allianzPortfolioCatalog";
import { buildAllianzWorkPackageScenario } from "../server/allianzWorkPackageModel";

const now = new Date("2026-10-05T12:00:00Z");
test("all 22 synthetic packages have varied delivery and governance readiness", () => {
  const models = ALLIANZ_WORK_PACKAGES.map(p => buildAllianzWorkPackageScenario(p.slug, now));
  assert.equal(models.length, 22);
  const counts = Object.fromEntries(["planning", "active", "at-risk", "delayed", "completed"].map(status => [status, models.filter(m => m.status === status).length]));
  assert.deepEqual(counts, { planning: 3, active: 10, "at-risk": 4, delayed: 2, completed: 3 });
  assert.equal(models.filter(m => m.done === 0).length, 3);
  assert.ok(new Set(models.map(m => `${m.done}/${m.total}`)).size > 12);
  assert.deepEqual([...new Set(models.map(m => m.readiness))].sort(), [0, 1, 2, 3]);
});
test("synthetic status, progress, dates and service signals agree", () => {
  for (const spec of ALLIANZ_WORK_PACKAGES) {
    const m = buildAllianzWorkPackageScenario(spec.slug, now);
    assert.ok(m.done >= 0 && m.done <= m.total);
    assert.ok(m.startDate < m.endDate);
    assert.ok(m.milestoneDates.every(date => date >= m.startDate && date <= m.endDate));
    if (m.status === "completed") {
      assert.equal(m.done, m.total);
      assert.equal(m.scopeDelivered, 9);
      assert.equal(m.milestoneDone, 4);
      assert.ok(m.endDate < now);
      for (const dep of spec.dependsOn) assert.equal(buildAllianzWorkPackageScenario(dep, now).status, "completed");
    } else assert.ok(m.endDate > now);
    if (m.status === "planning") assert.equal(m.current, null);
    if (m.status === "at-risk" || m.status === "delayed") assert.notEqual(m.serviceStatus, "healthy");
    assert.deepEqual(m, buildAllianzWorkPackageScenario(spec.slug, now));
  }
});
