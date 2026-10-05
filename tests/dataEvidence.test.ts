import assert from "node:assert/strict";
import test from "node:test";
import { allianzScenario } from "../server/allianzFinancialModels";
import { allianzFinancialCards } from "../server/allianzFinancialOutcomes";
import { ALLIANZ_WORK_PACKAGES } from "../server/allianzPortfolioCatalog";
import { capacityCells, incidentEfficiency, streamEvidence, projectAdjustments, serviceRisk } from "../server/aiopsEvidence";
import { buildAiopsLineage } from "../server/aiopsLineage";
import type { Project, Service, Incident, ValueStream, DeployGate } from "../shared/schema";
const config = "allianz-test";
const project = (suffix: string, name = suffix) => ({
  id: `${config}-${suffix}`, configId: config, name, budgetTotal: null,
}) as Project;

test("all four Allianz return anchors use operating assumptions, not a copied 28% or reverse-engineered benefit", () => {
  const models = ["PROJ-AI-TRANS", "PROJ-DORA-IMPL", "PROJ-CLIMATE-ADAPT", "PROJ-INDIA-JV"]
    .map(key => allianzScenario(project(key), config)!);
  assert.equal(new Set(models.map(m => m.roiPercent)).size, 4);
  assert.ok(models.some(m => m.roiPercent < 0));
  assert.ok(models.every(m => m.roiPercent !== 28));
  for (const m of models) {
    assert.equal(m.annualGrossEuros, m.drivers.reduce((s, d) => s + d.volume * d.euroPerUnit * d.realization, 0));
    assert.equal(m.totalCostsEuros, m.investmentEuros + 5 * m.annualOperatingEuros);
    assert.equal(m.totalBenefitsEuros, m.years.reduce((s, y) => s + y.benefitsEuros, 0));
    assert.equal(m.roiPercent, (m.totalBenefitsEuros - m.totalCostsEuros) / m.totalCostsEuros * 100);
    assert.equal(m.years.at(-1)!.cumulativeEuros, m.netBenefitEuros);
    assert.ok(m.downsideRoiPercent < m.roiPercent && m.upsideRoiPercent > m.roiPercent);
  }
  const cards = allianzFinancialCards(models)!;
  for (const row of cards[0].rows) {
    assert.ok(row.href?.includes("?tab=financials")); assert.ok(row.calculation);
    assert.ok(row.children?.length); assert.notEqual(row.status, "not-set");
  }
});
test("each proposed Allianz work package has a traceable planning economic case", () => {
  for (const spec of ALLIANZ_WORK_PACKAGES) {
    const p = project(`modeled-work-${spec.slug}`, spec.name);
    const before = JSON.stringify(p);
    const m = allianzScenario(p, config);
    assert.ok(m); assert.ok(m.drivers.length); assert.equal(m.currency, "EUR");
    assert.equal(JSON.stringify(p), before, "Models must not rewrite actual budgets or records");
    assert.equal(allianzScenario({ ...p, configId: "foreign" }, config), null);
  }
  assert.equal(allianzScenario(project("owner-created-unknown"), config), null);
});
test("capacity scenarios have an explicit formula and do not change solely with an ID or tenant seed", () => {
  const s = { id: "s", configId: config, name: "Service", tier: "tier-1", status: "degraded" } as Service;
  const first = capacityCells([s]);
  assert.equal(first.find(c => c.environment === "prod")!.cpuPct, 54 + 12);
  const other = capacityCells([{ ...s, id: "different", configId: "other" }]);
  assert.deepEqual(first.map(({ serviceId, ...c }) => c), other.map(({ serviceId, ...c }) => c));
  const payload = { utilization: first, missing: null };
  const lineage = buildAiopsLineage("resource-allocation", config, payload, { services: [s] });
  assert.equal(lineage.fields.length, 25);
  assert.equal(lineage.fields.find(f => f.path === "missing")?.kind, "unavailable");
  assert.ok(lineage.fields.find(f => f.path === "utilization[0].cpuPct")?.formula);
});
test("MTTR uses only valid resolved dated records; no synthetic history, savings, baseline or zero actuals", () => {
  const now = Date.parse("2026-10-05T00:00:00Z");
  const incidents = [
    { id: "valid", status: "resolved", startedAt: new Date("2026-10-01T12:00:00Z"), resolvedAt: new Date("2026-10-01T13:30:00Z") },
    { id: "invalid", status: "resolved", startedAt: new Date("2026-10-01T13:00:00Z"), resolvedAt: new Date("2026-10-01T12:00:00Z") },
    { id: "open", status: "investigating", startedAt: new Date("2026-10-01T12:00:00Z"), resolvedAt: null },
  ] as Incident[];
  const result = incidentEfficiency(incidents, now);
  assert.deepEqual(result.mttrTrend, [{ day: "2026-10-01", mttrMinutes: 90 }]);
  assert.equal(result.operationalOverheadSavedUsd, null); assert.equal(result.mttrDeltaPct, null);
  assert.equal(incidentEfficiency([], now).currentMttrMinutes, null);
});
test("a different stream's incident or gate cannot contaminate this stream's health", () => {
  const a = { ...project("a"), valueStreamId: "a", status: "active" };
  const b = { ...project("b"), valueStreamId: "b", status: "critical" };
  const service = { id: "b-service", projectId: b.id, status: "down" } as Service;
  const incident = { id: "i", serviceId: service.id, status: "investigating", severity: "sev1" } as Incident;
  const gate = { id: "g", projectId: b.id, decision: "block" } as DeployGate;
  const stream = { id: "a", name: "A", leadTime: "8 days" } as ValueStream;
  const result = streamEvidence(stream, [a, b], [service], [incident], [gate]);
  assert.equal(result.health, "green"); assert.equal(result.leadTimeDays, 8);
  assert.equal(result.measurableBusinessValueUsd, null); assert.equal(result.throughputPerWeek, null);
  assert.equal(streamEvidence({ ...stream, id: "empty" }, [a, b], [], [], []).health, "amber");
});
test("planning work and unrelated incidents do not create fake delivery recommendations", () => {
  const p = { ...project("planning"), status: "planning" };
  assert.deepEqual(projectAdjustments([p], [], []), []);
  const risk = serviceRisk([{ id: "s", name: "S", tier: "tier-1", status: "healthy" } as Service], []);
  assert.equal(risk[0].riskScore, 20);
});