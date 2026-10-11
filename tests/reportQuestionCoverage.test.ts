import { test } from "node:test";
import assert from "node:assert/strict";
import {
  filterQuestionsAnsweredByReport,
} from "../server/whiteLabelWizard.ts";
import type { GroundedFacts } from "../server/documentGrounding.ts";

const facts: GroundedFacts = {
  source: "Company Annual Report",
  extractedAt: "2026-10-10T00:00:00.000Z",
  documents: ["annual-report.pdf"],
  executives: [{ title: "CEO", name: "A. Leader" }],
  companyFacts: { revenue: "£18.2bn" },
  financialKpis: [{ name: "Revenue", value2025: "£18.2bn", unit: "GBP" }],
  climateMetrics: [{ category: "emissions", name: "Scope 1", value: 12, unit: "ktCO2e" }],
  policies: [],
  capabilities: [],
  challenges: [],
  externalInfluences: [],
  enterpriseRisks: [],
  executiveQuotes: [{ speaker: "A. Leader", role: "CEO", quote: "Report-backed statement." }],
  businessSegments: [{ name: "International", revenue: "£5.7bn" }],
};

test("document analysis does not ask users to repeat report-backed facts", () => {
  const questions = [
    { id: "finance", question: "What financial results and revenue did the report disclose?", category: "financial" },
    { id: "segments", question: "Which reportable business segments does the company have?", category: "structure" },
    { id: "leadership", question: "Who is the CEO and what did they say?", category: "leadership" },
    { id: "climate", question: "Which climate and emissions metrics were reported?", category: "sustainability" },
    { id: "scope", question: "Are these figures Group-wide or for a standalone subsidiary?", category: "financial" },
    { id: "budget", question: "What project budget should the owner plan?", category: "planning" },
  ];

  assert.deepEqual(
    filterQuestionsAnsweredByReport(questions, facts).map(item => item.id),
    ["scope", "budget"],
  );
});

test("document analysis may ask about report categories that have no extracted facts", () => {
  const withoutClimate = { ...facts, climateMetrics: [], sustainabilityReporting: undefined };
  const questions = [
    { id: "climate", question: "Which climate metrics were reported?", category: "sustainability" },
    { id: "finance", question: "What revenue did the report disclose?", category: "financial" },
  ];

  assert.deepEqual(
    filterQuestionsAnsweredByReport(questions, withoutClimate).map(item => item.id),
    ["climate"],
  );
});

test("a report containing Scope 1 does not suppress a question about missing Scope 3", () => {
  const questions = [
    { id: "scope-1", question: "What Scope 1 emissions were reported?", category: "sustainability" },
    { id: "scope-3", question: "What Scope 3 emissions were reported?", category: "sustainability" },
  ];

  assert.deepEqual(
    filterQuestionsAnsweredByReport(questions, facts).map(item => item.id),
    ["scope-3"],
  );
});
