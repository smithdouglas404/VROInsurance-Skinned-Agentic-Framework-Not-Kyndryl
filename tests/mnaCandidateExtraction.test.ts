import test from "node:test";
import assert from "node:assert/strict";
import { extractMnaCandidates, mapMnaCsvRecords, vendorSimilarity } from "../shared/mnaCandidateExtraction";

test("contract findings retain exact PDF page and source wording without inferred money", () => {
  const text = "This agreement renews on January 1, 2027.\nTermination requires 90 days notice.\nThe annual fee is $120,000.";
  const result = extractMnaCandidates([{ id: "contract", filename: "contract.pdf", sourceKind: "pdf_document", sourceMetadata: { pages: [{ page: 7, text }] }, extractedText: text }], []);
  assert.deepEqual(result.candidates.map(c => c.kind), ["renewal", "termination", "price_terms"]);
  for (const c of result.candidates) {
    assert.equal(c.references[0].page, 7);
    assert.equal(c.references[0].sourceId, "contract");
    assert.ok(text.includes(c.references[0].quote));
    assert.equal("proposedAnnualSavings" in c, false);
  }
});
test("CSV record rows include headers and preserve renewal/termination fields", () => {
  const mapped = mapMnaCsvRecords([["vendor", "renewal_date", "termination_clause"], ["Acme", "2027-04-01", "60 days notice"]]);
  const result = extractMnaCandidates([{ id: "csv", filename: "spend.csv", sourceKind: "vendor_csv", sourceMetadata: mapped, extractedText: "" }], []);
  assert.equal(mapped.records[0].row, 2);
  assert.ok(result.candidates.some(c => c.kind === "renewal" && c.references[0].quote.includes("2027-04-01")));
  assert.ok(result.candidates.some(c => c.kind === "termination" && c.references[0].row === 2));
});
test("fuzzy identities and distinct-vendor duplicate services are suggestions, not confirmations", () => {
  const makeSource = (id: string, name: string) => ({ id, filename: `${id}.csv`, sourceKind: "vendor_csv", extractedText: "", sourceMetadata: mapMnaCsvRecords([["vendor", "category"], [name, "cloud hosting"]]) });
  const sources = [makeSource("a", "Acme Systems"), makeSource("b", "Acme System"), makeSource("c", "Unrelated Hosting")];
  const vendors = sources.map((s, i) => ({ id: `row${i}`, evidenceSourceId: s.id, sourceSide: i === 0 ? "acquirer" : "target", sourceRow: 2, vendorName: ["Acme Systems", "Acme System", "Unrelated Hosting"][i], category: "cloud hosting", annualSpend: "100", currency: "USD" }));
  const result = extractMnaCandidates(sources, vendors);
  assert.ok(vendorSimilarity("Acme Systems, Inc.", "Acme System LLC") > .82);
  assert.ok(result.candidates.some(c => c.kind === "vendor_overlap"));
  assert.ok(result.candidates.some(c => c.kind === "duplicate_service"));
  for (const c of result.candidates) assert.equal(c.references.length, 2);
  assert.deepEqual(extractMnaCandidates(sources, vendors), result);
});
test("legacy flattened PDFs do not receive invented page citations and limits are disclosed", () => {
  const result = extractMnaCandidates([{ id: "old", filename: "old.pdf", sourceKind: "pdf_document", sourceMetadata: {}, extractedText: "Renewal is tomorrow." }], []);
  assert.equal(result.candidates.length, 0);
  assert.ok(result.warnings[0].includes("re-upload"));
  const mapped = mapMnaCsvRecords([["vendor"], ["x".repeat(1_000_001)]]);
  assert.equal(mapped.truncated, true);
  assert.equal(mapped.records.length, 0);
});
