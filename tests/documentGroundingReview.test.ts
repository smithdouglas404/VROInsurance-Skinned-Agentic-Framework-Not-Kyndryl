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

test("application-ready review does not erase source facts with empty review lists", () => {
  const resolved = resolveGroundedFactsForApplication(rawGroupExtraction());

  assert.deepEqual(resolved.companyFacts, {
    revenue: "£18.2bn",
    employees: 106514,
    currency: "GBP",
  });
  assert.equal(resolved.executives.length, 1);
  assert.equal(resolved.financialKpis.length, 1);
  assert.deepEqual(resolved.reviewedFinancialKpis, resolved.financialKpis);
  assert.equal(resolved.climateMetrics.length, 1);
  assert.equal(resolved.policies.length, 1);
  assert.equal(resolved.capabilities.length, 1);
  assert.equal(resolved.challenges.length, 1);
  assert.equal(resolved.externalInfluences.length, 1);
  assert.equal(resolved.enterpriseRisks.length, 1);
  assert.equal(resolved.executiveQuotes.length, 1);
  assert.equal(resolved.businessSegments?.length, 1);
  assert.deepEqual(resolved.reviewedBusinessSegments, resolved.businessSegments);
  assert.equal(resolved.strategicObjectives?.length, 1);
  assert.equal(resolved.initiatives?.length, 1);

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

test("review corrections override matching source facts but retain other extracted facts", () => {
  const raw = rawGroupExtraction();
  raw.financialKpis.push({ name: "Underlying profit", value2024: "£1.0bn", unit: "GBP" });
  raw.reviewedExtraction!.reviewedFacts = {
    companyFacts: { revenue: "£18.154bn" },
    financialKpis: [{ name: "Group revenue", value2024: "£18.154bn", unit: "GBP" }],
    businessSegments: [{
      name: "Bupa Global, India and UK",
      revenue: "£5,756m",
      description: "Composite reportable Group market unit",
    }],
  };

  const resolved = resolveGroundedFactsForApplication(raw);

  assert.deepEqual(resolved.companyFacts, {
    revenue: "£18.154bn",
    employees: 106514,
    currency: "GBP",
  });
  assert.equal(resolved.financialKpis.length, 2);
  assert.equal(resolved.financialKpis.find(kpi => kpi.name === "Group revenue")?.value2024, "£18.154bn");
  assert.equal(resolved.financialKpis.find(kpi => kpi.name === "Underlying profit")?.value2024, "£1.0bn");
  assert.equal(resolved.businessSegments?.length, 1);
  assert.equal(resolved.businessSegments?.[0].revenue, "£5,756m");
});

test("a deliberate category exclusion must be explicit", () => {
  const raw = rawGroupExtraction();
  raw.reviewedExtraction!.excludedFields = ["financialKpis", "businessSegments", "climateMetrics"];
  raw.reviewedExtraction!.reviewedFacts = {
    financialKpis: [],
    businessSegments: [],
    climateMetrics: [],
  };

  const resolved = resolveGroundedFactsForApplication(raw);

  assert.deepEqual(resolved.financialKpis, []);
  assert.deepEqual(resolved.reviewedFinancialKpis, []);
  assert.deepEqual(resolved.businessSegments, []);
  assert.deepEqual(resolved.reviewedBusinessSegments, []);
  assert.deepEqual(resolved.climateMetrics, []);
  assert.equal(resolved.executiveQuotes.length, 1);
});
