// Shaping tests for the GuideWell QBR deck → OKR/OCM mapping.
// Pure — imports only the deck constants and pure helpers (no DB).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  QBR_CORPORATE_OKRS,
  QBR_DIVISION_OKRS,
  QBR_OCM_JOURNEY,
  buildQbrDeckFacts,
  krProgressPct,
  okrOverallProgress,
  matchProjectsToOkr,
  resolveDivisionId,
} from "../server/qbrDeckSeeder";

const GUIDEWELL_DIVISION_SLUGS = [
  "florida-blue",
  "guidewellhealth",
  "gw-it-services",
  "gwsource",
  "lucet",
  "triple-s",
  "webtpa",
];

test("corporate OKRs cover the 6 slide-5 strategic goals plus the slide-8 North Star", () => {
  assert.equal(QBR_CORPORATE_OKRS.length, 7);
  const themes = QBR_CORPORATE_OKRS.map((o) => o.theme);
  for (const t of [
    "Commercial & Individual",
    "Government",
    "Engagement",
    "Operations",
    "Health Services",
    "Shared Services",
    "North Star",
  ]) {
    assert.ok(themes.includes(t), `missing theme ${t}`);
  }
  // Slide-8 North Star carries the four "operating model allows for…" benefits as KRs.
  const northStar = QBR_CORPORATE_OKRS.find((o) => o.theme === "North Star")!;
  assert.equal(northStar.keyResults.length, 4);
});

test("every corporate OKR has 2-4 measurable key results with sane values", () => {
  for (const okr of QBR_CORPORATE_OKRS) {
    assert.ok(okr.slug.length > 0);
    assert.ok(okr.objective.length > 10);
    assert.ok(okr.keyResults.length >= 2 && okr.keyResults.length <= 4, okr.slug);
    for (const kr of okr.keyResults) {
      assert.ok(kr.targetValue > 0, `${okr.slug}: target must be positive`);
      assert.ok(kr.currentValue >= 0 && kr.currentValue <= kr.targetValue * 1.2, `${okr.slug}: current plausible`);
      assert.ok(kr.unit.length > 0);
      assert.ok(kr.metricName.length > 0);
    }
  }
  // Deterministic slugs are unique (they become primary keys).
  const slugs = QBR_CORPORATE_OKRS.map((o) => o.slug);
  assert.equal(new Set(slugs).size, slugs.length);
});

test("division OKRs cover all 12 slide-4 pain points + 4 IT Foundations, no empty division", () => {
  assert.equal(QBR_DIVISION_OKRS.length, 16);
  const foundations = QBR_DIVISION_OKRS.filter((o) => o.deckLabel.startsWith("IT Foundations"));
  assert.equal(foundations.length, 4);
  // Every GuideWell division gets at least 2 OKR cards.
  for (const slug of GUIDEWELL_DIVISION_SLUGS) {
    const count = QBR_DIVISION_OKRS.filter((o) => o.divisionSlug === slug).length;
    assert.ok(count >= 2, `division ${slug} has only ${count} OKRs`);
  }
  // No unknown division slugs.
  for (const o of QBR_DIVISION_OKRS) {
    assert.ok(GUIDEWELL_DIVISION_SLUGS.includes(o.divisionSlug), o.divisionSlug);
    assert.ok(o.keyResults.length >= 2, o.slug);
  }
  const slugs = QBR_DIVISION_OKRS.map((o) => o.slug);
  assert.equal(new Set(slugs).size, slugs.length);
});

test("every slide-4 remediation OKR carries project keywords for traceability", () => {
  const remediation = QBR_DIVISION_OKRS.filter((o) => !o.deckLabel.startsWith("IT Foundations"));
  assert.equal(remediation.length, 12);
  for (const o of remediation) {
    assert.ok((o.projectKeywords ?? []).length > 0, `${o.slug} has no project keywords`);
  }
});

test("OCM journey mirrors slide 7: 4 stages + 5 outcomes + Clementine persona", () => {
  assert.equal(QBR_OCM_JOURNEY.stages.length, 4);
  assert.deepEqual(
    QBR_OCM_JOURNEY.stages.map((s) => s.step),
    [1, 2, 3, 4],
  );
  assert.equal(QBR_OCM_JOURNEY.stages[0].name, "Personalization engine");
  assert.equal(QBR_OCM_JOURNEY.stages[3].name, "Closed-loop care & adherence");
  assert.equal(QBR_OCM_JOURNEY.outcomes.length, 5);
  assert.equal(QBR_OCM_JOURNEY.persona.name, "Clementine");
  assert.equal(QBR_OCM_JOURNEY.persona.age, 70);
  assert.ok(QBR_OCM_JOURNEY.source.includes("slide 7"));
});

test("progress helpers are clamped and averaged", () => {
  assert.equal(krProgressPct({ description: "", metricName: "", currentValue: 5, targetValue: 10, unit: "%" }), 50);
  assert.equal(krProgressPct({ description: "", metricName: "", currentValue: 20, targetValue: 10, unit: "%" }), 100);
  assert.equal(krProgressPct({ description: "", metricName: "", currentValue: 5, targetValue: 0, unit: "%" }), 0);
  assert.equal(
    okrOverallProgress([
      { description: "", metricName: "", currentValue: 5, targetValue: 10, unit: "%" },
      { description: "", metricName: "", currentValue: 0, targetValue: 10, unit: "%" },
    ]),
    25,
  );
  assert.equal(okrOverallProgress([]), 0);
});

test("matchProjectsToOkr links by keyword, best score first, none without a hit", () => {
  const projects = [
    { id: "p1", name: "Florida Blue Prior Authorization Automation via Olive AI" },
    { id: "p2", name: "GuideWell Cross-Divisional Care Coordination Platform" },
    { id: "p3", name: "Lumina — Mainframe" },
  ];
  assert.deepEqual(matchProjectsToOkr(["prior authorization", "automation"], projects), ["p1"]);
  assert.deepEqual(matchProjectsToOkr(["mainframe"], projects), ["p3"]);
  assert.deepEqual(matchProjectsToOkr(["nonexistent"], projects), []);
  assert.deepEqual(matchProjectsToOkr(undefined, projects), []);
});

test("resolveDivisionId prefers deterministic id, falls back to fuzzy name", () => {
  const cfg = "cfg-1";
  const divisions = [
    { id: "cfg-1-florida-blue", name: "Florida Blue" },
    { id: "some-other-id", name: "Triple-S Management" },
  ];
  assert.equal(resolveDivisionId(cfg, "florida-blue", divisions), "cfg-1-florida-blue");
  assert.equal(resolveDivisionId(cfg, "triple-s", divisions), "some-other-id");
  assert.equal(resolveDivisionId(cfg, "webtpa", divisions), null);
});

test("buildQbrDeckFacts bundles the deck content with a source + timestamp", () => {
  const facts = buildQbrDeckFacts();
  assert.ok(facts.source.includes("QBR"));
  assert.ok(!Number.isNaN(Date.parse(facts.extractedAt)));
  assert.equal(facts.corporateOkrs.length, 7);
  assert.equal(facts.divisionOkrs.length, 16);
  assert.equal(facts.ocmJourney.stages.length, 4);
});
