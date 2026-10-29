import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "crypto";
import * as XLSX from "xlsx";
import { verifyWorkbookImportFile } from "../server/businessCaseWorkbookImport";

function workbookBuffer(sheetData: unknown[][], formulas?: Record<string, XLSX.CellObject>) {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet(sheetData);
  Object.assign(sheet, formulas || {});
  XLSX.utils.book_append_sheet(workbook, sheet, "Intake");
  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

function request(buffer: Buffer, mappings: Array<{
  sourceColumn: string; targetField: string; cellAddress: string; value: unknown;
}>) {
  return {
    sourceDocumentUploadId: "d9077d1e-2d82-4a9e-a134-745fe922d18d",
    sourceFileName: "business-case.xlsx",
    fileSha256: createHash("sha256").update(buffer).digest("hex"),
    sheetName: "Intake",
    headerRow: 1,
    rowNumber: 2,
    mappings,
  };
}

test("Business Case workbook verification confirms the exact sheet, row, cell and file hash", () => {
  const buffer = workbookBuffer([
    ["Name", "Name", "Investment"],
    ["Customer service", "Reduce handling time", 125000],
  ]);
  const file = request(buffer, [
    { sourceColumn: "Name", targetField: "name", cellAddress: "A2", value: "Customer service" },
    { sourceColumn: "Name (2)", targetField: "problem", cellAddress: "B2", value: "Reduce handling time" },
    { sourceColumn: "Investment", targetField: "investment", cellAddress: "C2", value: 125000 },
  ]);
  assert.equal(verifyWorkbookImportFile(file, "business-case.xlsx", buffer), file);
});

test("Business Case workbook verification rejects changed data, incorrect locators and formulas", () => {
  const buffer = workbookBuffer([
    ["Name", "Investment"],
    ["Customer service", 125000],
  ]);
  const file = request(buffer, [
    { sourceColumn: "Name", targetField: "name", cellAddress: "A2", value: "Customer service" },
  ]);
  assert.throws(() => verifyWorkbookImportFile({ ...file, fileSha256: "a".repeat(64) }, "business-case.xlsx", buffer), /contents changed/i);
  assert.throws(() => verifyWorkbookImportFile({
    ...file, mappings: [{ ...file.mappings[0], cellAddress: "A3" }],
  }, "business-case.xlsx", buffer), /locator/i);

  const formulaBuffer = workbookBuffer(
    [["Name"], [0]],
    { A2: { t: "n", f: "1+1", v: 2 } },
  );
  const formulaRequest = request(formulaBuffer, [
    { sourceColumn: "Name", targetField: "name", cellAddress: "A2", value: 2 },
  ]);
  assert.throws(() => verifyWorkbookImportFile(formulaRequest, "business-case.xlsx", formulaBuffer), /formulas must be pasted as values/i);
});
