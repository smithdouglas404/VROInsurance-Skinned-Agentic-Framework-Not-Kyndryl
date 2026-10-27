import test from "node:test";
import assert from "node:assert/strict";
import XLSX from "xlsx";
import { parseWorkbook, sourceCellEvidence, validateFieldMapping, validateMappedMeasureContext } from "../server/vroImportCenter";

function workbookBuffer() {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["ignore me"]]), "Cover");
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet([
      ["Quarterly extract"],
      ["Source ID", "Project", "Amount"],
      ["p-1", "First project", 100],
      [],
      ["p-2", "Second project", 200],
    ]),
    "Data",
  );
  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

test("workbook parser honors selected sheet, header row, and physical data range", () => {
  const parsed = parseWorkbook(workbookBuffer(), "portfolio.xlsx", {
    sheetName: "Data",
    headerRow: 2,
    dataStartRow: 3,
    dataEndRow: 5,
  });

  assert.equal(parsed.sheetName, "Data");
  assert.equal(parsed.headerRow, 2);
  assert.equal(parsed.startColumn, 0);
  assert.deepEqual(parsed.headers, ["Source ID", "Project", "Amount"]);
  assert.deepEqual(parsed.rows, [
    { "Source ID": "p-1", Project: "First project", Amount: 100, __sourceRowNumber: 3 },
    { "Source ID": "p-2", Project: "Second project", Amount: 200, __sourceRowNumber: 5 },
  ]);
});

test("workbook parser rejects missing worksheets and duplicate headers", () => {
  assert.throws(
    () => parseWorkbook(workbookBuffer(), "portfolio.xlsx", { sheetName: "Missing" }),
    /was not found/,
  );
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["ID", "ID"], ["1", "2"]]), "Data");
  const duplicateHeaderBuffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
  assert.throws(() => parseWorkbook(duplicateHeaderBuffer, "duplicate.xlsx"), /headers must be unique/);
});

test("mapping validation requires a title and a valid methodology-specific relationship", () => {
  const base = {
    batchId: "345e563e-344b-49d7-8544-9d827d4be8fe",
    name: "Project export",
    entityType: "project" as const,
    sourceKeyColumn: "Source ID",
    displayNameColumn: "Project",
    fields: [
      { sourceColumn: "Project", targetField: "title" },
      { sourceColumn: "Business case ID", targetField: "business_case_id" },
      { sourceColumn: "ART", targetField: "art_id" },
    ],
    methodology: "safe" as const,
  };
  assert.deepEqual(validateFieldMapping(base, ["Source ID", "Project", "Business case ID", "ART"]), []);
  assert.ok(validateFieldMapping({ ...base, methodology: undefined }, ["Source ID", "Project", "Business case ID", "ART"])
    .some(error => /methodology explicitly/i.test(error)));
  assert.ok(validateFieldMapping({
    ...base,
    entityType: "opportunity",
    methodology: undefined,
  }, ["Source ID", "Project", "Business case ID", "ART"]).some(error => /not a valid relationship/i.test(error)));
  assert.ok(validateFieldMapping({
    ...base,
    fields: [{ sourceColumn: "Source ID", targetField: "description" }],
  }, ["Source ID", "Project", "Business case ID", "ART"]).some(error => /Map a source column to Title/i.test(error)));

  const safeFeatureMapping = {
    batchId: "345e563e-344b-49d7-8544-9d827d4be8fe",
    name: "SAFe feature export",
    entityType: "safe_feature" as const,
    methodology: "safe" as const,
    sourceKeyColumn: "Feature ID",
    displayNameColumn: "Feature",
    fields: [
      { sourceColumn: "Feature", targetField: "title" },
      { sourceColumn: "Story IDs", targetField: "rel_safe_feature_decomposes_into_safe_story" },
    ],
  };
  assert.deepEqual(
    validateFieldMapping(safeFeatureMapping, ["Feature ID", "Feature", "Story IDs"]),
    [],
    "Native SAFe entities and their typed hierarchy links can be mapped from a workbook.",
  );

  const portfolioMapping = {
    ...safeFeatureMapping,
    name: "Portfolio export",
    entityType: "portfolio" as const,
    methodology: undefined,
    sourceKeyColumn: "Portfolio ID",
    displayNameColumn: "Portfolio",
    fields: [
      { sourceColumn: "Portfolio", targetField: "title" },
      { sourceColumn: "Value Streams", targetField: "rel_portfolio_contains_value_stream_value_stream" },
    ],
  };
  assert.deepEqual(
    validateFieldMapping(portfolioMapping, ["Portfolio ID", "Portfolio", "Value Streams"]),
    [],
    "The VRO portfolio destination remains distinct from a SAFe portfolio and links to value streams.",
  );
});

test("financial mapping never assumes a currency, and measures retain unit and period requirements", () => {
  const mapping = {
    fields: [
      { sourceColumn: "Amount", targetField: "target_financial_value" },
      { sourceColumn: "Baseline", targetField: "baseline_value" },
    ],
  } as Parameters<typeof validateMappedMeasureContext>[1];
  assert.ok(validateMappedMeasureContext({ target_financial_value: 500 }, mapping)
    .some(error => /No currency is assumed/i.test(error)));
  assert.ok(validateMappedMeasureContext({
    target_financial_value: 500, currency: "EUR", baseline_value: 0,
  }, mapping).some(error => /value unit/i.test(error)));
  assert.ok(validateMappedMeasureContext({
    target_financial_value: 500, currency: "EUR", baseline_value: 0,
    unit: "claims", reporting_period: "FY2025",
  }, mapping).length === 0);
});

test("source evidence records worksheet row and exact workbook cell references", () => {
  const mapping = {
    fields: [{ sourceColumn: "Amount", targetField: "target_financial_value" }],
  } as Parameters<typeof sourceCellEvidence>[1];
  const evidence = sourceCellEvidence(
    ["Source ID", "Amount"],
    mapping,
    { Amount: 500 },
    7,
    "portfolio.xlsx",
    "abc123",
    "Data",
    2,
  );
  assert.equal(evidence.sheetName, "Data");
  assert.equal(evidence.rowNumber, 7);
  assert.deepEqual(evidence.cells, [{ sourceColumn: "Amount", cellAddress: "D7", value: 500 }]);
});
