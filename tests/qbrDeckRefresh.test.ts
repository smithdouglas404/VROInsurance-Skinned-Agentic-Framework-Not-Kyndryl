// Unit tests for the QBR deck refresh path (Task: refresh QBR OKRs when a new
// GuideWell deck is uploaded). Pure helpers only — no DB, no AI.
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  deckFingerprint,
  isQbrStyleDeck,
  shouldRefreshQbrDeck,
} from "../server/qbrDeckRefresh";
import {
  parseSlideXmlText,
  decodeXmlEntities,
  isPptxFilename,
  slidesToDocumentText,
} from "../server/pptxExtract";
import { carryOverDeckFacts } from "../server/documentGrounding";

// ---------------------------------------------------------------------------
// pptx text extraction
// ---------------------------------------------------------------------------

test("parseSlideXmlText joins <a:t> runs per paragraph and splits paragraphs", () => {
  const xml =
    `<p:sld><a:p><a:r><a:t>Quarterly </a:t></a:r><a:r><a:t>Business Review</a:t></a:r></a:p>` +
    `<a:p><a:r><a:t>Strategic goals</a:t></a:r></a:p></p:sld>`;
  assert.equal(parseSlideXmlText(xml), "Quarterly Business Review\nStrategic goals");
});

test("parseSlideXmlText handles attributes on <a:t> and entities", () => {
  const xml = `<a:p><a:t xml:space="preserve">R&amp;D &lt;2026&gt;</a:t></a:p>`;
  assert.equal(parseSlideXmlText(xml), "R&D <2026>");
});

test("parseSlideXmlText skips empty paragraphs", () => {
  const xml = `<a:p><a:t>  </a:t></a:p><a:p><a:t>North Star</a:t></a:p>`;
  assert.equal(parseSlideXmlText(xml), "North Star");
});

test("decodeXmlEntities decodes numeric and named entities", () => {
  assert.equal(decodeXmlEntities("&#x2019;s &amp; &#8212;"), "\u2019s & \u2014");
});

test("isPptxFilename only matches .pptx", () => {
  assert.equal(isPptxFilename("deck.pptx"), true);
  assert.equal(isPptxFilename("DECK.PPTX"), true);
  assert.equal(isPptxFilename("report.pdf"), false);
  assert.equal(isPptxFilename("deck.pptx.pdf"), false);
});

test("slidesToDocumentText labels slides", () => {
  const text = slidesToDocumentText([
    { slide: 1, text: "Title" },
    { slide: 2, text: "Goals" },
  ]);
  assert.equal(text, "[Slide 1]\nTitle\n\n[Slide 2]\nGoals");
});

// ---------------------------------------------------------------------------
// QBR deck detection
// ---------------------------------------------------------------------------

test("isQbrStyleDeck matches QBR in filename (pptx only)", () => {
  assert.equal(isQbrStyleDeck("20260715_QBR_IT_Strategy.pptx", ""), true);
  assert.equal(isQbrStyleDeck("qbr-deck.pptx", ""), true);
  assert.equal(isQbrStyleDeck("20260715_QBR_IT_Strategy.pdf", "qbr"), false);
});

test("isQbrStyleDeck matches quarterly business review in slide text", () => {
  assert.equal(isQbrStyleDeck("strategy.pptx", "IT Quarterly Business Review — July 2026"), true);
  assert.equal(isQbrStyleDeck("strategy.pptx", "Our QBR covers strategic goals"), true);
  assert.equal(isQbrStyleDeck("strategy.pptx", "Annual sustainability summary"), false);
});

test("isQbrStyleDeck does not false-positive on substrings", () => {
  assert.equal(isQbrStyleDeck("aqbrx.pptx", "no relevant text"), false);
});

// ---------------------------------------------------------------------------
// fingerprint + refresh decision
// ---------------------------------------------------------------------------

test("deckFingerprint is whitespace/case-insensitive and content-sensitive", () => {
  const a = deckFingerprint([{ text: "Strategic  Goals" }, { text: "North Star" }]);
  const b = deckFingerprint([{ text: "strategic goals" }, { text: "north   star" }]);
  const c = deckFingerprint([{ text: "strategic goals v2" }, { text: "north star" }]);
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test("shouldRefreshQbrDeck: no cached deck → refresh", () => {
  assert.equal(shouldRefreshQbrDeck(undefined, "fp1", "deck.pptx"), true);
  assert.equal(shouldRefreshQbrDeck(null, "fp1", "deck.pptx"), true);
});

test("shouldRefreshQbrDeck: fingerprinted cache refreshes only on change", () => {
  assert.equal(shouldRefreshQbrDeck({ fingerprint: "fp1" }, "fp1", "deck.pptx"), false);
  assert.equal(shouldRefreshQbrDeck({ fingerprint: "fp1" }, "fp2", "deck.pptx"), true);
});

test("shouldRefreshQbrDeck: legacy cache (no fingerprint) keys off source filename", () => {
  const legacy = {
    source:
      "GuideWell IT Strategy QBR (Apr 2026) — 20260415_QBR_IT_Strategy_vDraft_-_Scrubbed_-_6112026_1783449824462.pptx",
  };
  // Re-uploading the SAME original deck → replay, zero AI spend.
  assert.equal(
    shouldRefreshQbrDeck(legacy, "fpX", "20260415_QBR_IT_Strategy_vDraft_-_Scrubbed_-_6112026_1783449824462.pptx"),
    false,
  );
  // A NEW deck file → refresh.
  assert.equal(shouldRefreshQbrDeck(legacy, "fpX", "20260715_QBR_IT_Strategy_Q3.pptx"), true);
});

// ---------------------------------------------------------------------------
// carry-over on re-grounding
// ---------------------------------------------------------------------------

test("carryOverDeckFacts preserves qbrDeck + markers across a grounding rebuild", () => {
  const prev: any = {
    qbrDeck: { source: "old deck", corporateOkrs: [{ slug: "x" }] },
    qbrAppliedAt: "2026-06-01T00:00:00Z",
    qbrDeckStale: true,
    qbrDeckStaleReason: "newer deck failed to extract",
  };
  const next: any = { source: "10-K", executives: [] };
  carryOverDeckFacts(prev, next);
  assert.deepEqual(next.qbrDeck, prev.qbrDeck);
  assert.equal(next.qbrAppliedAt, prev.qbrAppliedAt);
  assert.equal(next.qbrDeckStale, true);
  assert.equal(next.qbrDeckStaleReason, prev.qbrDeckStaleReason);
});

test("carryOverDeckFacts is a no-op without previous facts and never overwrites fresh deck facts", () => {
  const next: any = { source: "10-K" };
  carryOverDeckFacts(null, next);
  assert.equal(next.qbrDeck, undefined);

  const fresh: any = { qbrDeck: { source: "new deck" } };
  carryOverDeckFacts({ qbrDeck: { source: "old deck" } } as any, fresh);
  assert.equal(fresh.qbrDeck.source, "new deck");
});

test("carryOverDeckFacts keeps tenant caches and curated context but not stale extraction or reviews", () => {
  const prev: any = {
    financialKpis: [{ name: "old" }], reviewedFinancialKpis: [{ name: "old reviewed" }],
    observability: { services: [] }, observabilityGeneratedAt: "2026-01-01",
    valueStreamNames: { a: "b" }, acquisitions: [{ name: "PineBridge" }],
  };
  const next: any = { financialKpis: [{ name: "new" }] };
  carryOverDeckFacts(prev, next);
  assert.deepEqual(next.financialKpis, [{ name: "new" }]);
  assert.equal(next.reviewedFinancialKpis, undefined);
  assert.equal(next.observabilityGeneratedAt, "2026-01-01");
  assert.deepEqual(next.valueStreamNames, { a: "b" });
  assert.deepEqual(next.acquisitions, [{ name: "PineBridge" }]);
});
