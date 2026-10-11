import { test } from "node:test";
import assert from "node:assert/strict";
import {
  resolveGroundedFactsForApplication,
  type GroundedFacts,
} from "../server/documentGrounding.ts";

function rawGroupExtraction(): GroundedFacts {
  return {
    source: "Bupa Group 2025 annual report",
    extractedAt: "2026-10-10T00:00:00.000Z",
    documents: ["Bupa Group 2025 annual report"],
    executives: [{ title: "Group CEO", name: "Group Executive" }],
    companyFacts: { revenue: "£18.2bn", employees: 106514, currency: "GBP" },
    financialKpis: [{ name: "Group revenue", value2024: "£18.2bn", unit: "GBP" }],
    climateMetrics: [{ category: "climate", name: "Group emissions reduction", value: 62, unit: "%" }],
    policies: [{ name: "Group policy" }],
    capabilities: [{ name: "Group capability" }],
    challenges: [{ title: "Group issue", problem: "Group issue", solution: "Group response" }],
    externalInfluences: [{ type: "market", name: "Group market", description: "Group context" }],
    enterpriseRisks: [{ category: "strategic", name: "Group risk", description: "Group context" }],
    executiveQuotes: [{ speaker: "Group Executive", role: "Group CEO", quote: "Group quote" }],
    businessSegments: [{ name: "Bupa Global, India and UK", revenue: "£5.756bn" }],
    strategicObjectives: [{ objective: "Group objective" }],
    initiatives: [{ name: "Group initiative" }],
    reviewedExtraction: {
      applicationReady: true,
      reviewedFacts: {
        companyFacts: { currency: "GBP" },
        externalInfluences: [],
      },
    },
  };
}

test("application-ready review excludes raw group facts unless explicitly approved", () => {
  const resolved = resolveGroundedFactsForApplication(rawGroupExtraction());

  assert.deepEqual(resolved.companyFacts, { currency: "GBP" });
  assert.deepEqual(resolved.executives, []);
  assert.deepEqual(resolved.financialKpis, []);
  assert.deepEqual(resolved.reviewedFinancialKpis, []);
  assert.deepEqual(resolved.climateMetrics, []);
  assert.deepEqual(resolved.policies, []);
  assert.deepEqual(resolved.capabilities, []);
  assert.deepEqual(resolved.challenges, []);
  assert.deepEqual(resolved.externalInfluences, []);
  assert.deepEqual(resolved.enterpriseRisks, []);
  assert.deepEqual(resolved.executiveQuotes, []);
  assert.deepEqual(resolved.businessSegments, []);
  assert.deepEqual(resolved.reviewedBusinessSegments, []);
  assert.deepEqual(resolved.strategicObjectives, []);
  assert.deepEqual(resolved.initiatives, []);

  // The saved object remains an audit trail; resolving it for application does
  // not mutate or erase the original extraction.
  assert.equal(rawGroupExtraction().companyFacts.revenue, "£18.2bn");
  assert.equal(rawGroupExtraction().businessSegments?.[0].revenue, "£5.756bn");
});

test("review not marked application-ready preserves the legacy extraction", () => {
  const raw = rawGroupExtraction();
  raw.reviewedExtraction!.applicationReady = false;

  const resolved = resolveGroundedFactsForApplication(raw);

  assert.equal(resolved.companyFacts.revenue, "£18.2bn");
  assert.equal(resolved.executives[0].name, "Group Executive");
  assert.equal(resolved.businessSegments?.[0].revenue, "£5.756bn");
});
