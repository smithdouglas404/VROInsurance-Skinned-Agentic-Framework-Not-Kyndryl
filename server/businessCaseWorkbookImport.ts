import { createHash } from "crypto";
import * as XLSX from "xlsx";
import { businessCaseWorkbookMappingSchema } from "@shared/businessCaseWorkbook";

type WorkbookImportFileCheck = {
  sourceFileName: string;
  fileSha256: string;
  sheetName: string;
  headerRow: number;
  rowNumber: number;
  mappings: Array<{
    sourceColumn: string;
    targetField: string;
    cellAddress: string;
    value?: unknown;
  }>;
};

export function verifyWorkbookImportFile(
  request: WorkbookImportFileCheck,
  filename: string,
  buffer: Buffer,
) {
  if (filename !== request.sourceFileName)
    throw new Error("The workbook name changed after mapping. Upload and map the file again.");
  const digest = createHash("sha256").update(buffer).digest("hex");
  if (digest !== request.fileSha256)
    throw new Error("The workbook contents changed after mapping. Upload and map it again.");
  if (!/\.(xlsx|xls|xlsm|csv)$/i.test(filename))
    throw new Error("Only an Excel or CSV workbook can be mapped into Business Case fields.");
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true, raw: true });
  const sheet = workbook.Sheets[request.sheetName];
  if (!sheet) throw new Error("The mapped worksheet is not present in the uploaded workbook.");
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "", raw: true, blankrows: true });
  if (request.headerRow >= request.rowNumber || request.rowNumber > rows.length)
    throw new Error("Choose a data row below the workbook header.");
  const headers = rows[request.headerRow - 1] || [];
  const headerCounts = new Map<string, number>();
  const uniqueHeaders = new Set<string>();
  headers.forEach((header, index) => {
    const label = String(header ?? "").trim() || `Column ${index + 1}`;
    const count = (headerCounts.get(label) || 0) + 1;
    headerCounts.set(label, count);
    const uniqueLabel = count === 1 ? label : `${label} (${count})`;
    uniqueHeaders.add(uniqueLabel);
    const mapping = request.mappings.find(item => item.sourceColumn === uniqueLabel);
    if (!mapping) return;
    try {
      if (mapping.value === undefined)
        throw new Error(`No source value was retained for ${mapping.cellAddress}. Re-map the workbook row.`);
      const address = XLSX.utils.decode_cell(mapping.cellAddress);
      const expected = rows[request.rowNumber - 1]?.[index] ?? null;
      const actualCell = sheet[mapping.cellAddress] as XLSX.CellObject | undefined;
      if (address.r !== request.rowNumber - 1 || address.c !== index)
        throw new Error(`The cell locator for "${uniqueLabel}" does not match the selected source row.`);
      if (actualCell?.f) throw new Error(`${mapping.cellAddress}: formulas must be pasted as values before import.`);
      const equivalent = JSON.stringify(expected) === JSON.stringify(mapping.value) ||
        String(expected ?? "").trim() === String(mapping.value ?? "").trim();
      if (!equivalent) throw new Error(`The value in ${mapping.cellAddress} changed after mapping. Upload the workbook again.`);
    } catch (error) {
      throw new Error(error instanceof Error ? error.message : `Invalid workbook cell locator for "${uniqueLabel}".`);
    }
  });
  for (const mapping of request.mappings) {
    if (!uniqueHeaders.has(mapping.sourceColumn))
      throw new Error(`Workbook column "${mapping.sourceColumn}" is not in the selected header row.`);
  }
  const parsedMappings = request.mappings.map(mapping => businessCaseWorkbookMappingSchema.parse(mapping));
  if (new Set(parsedMappings.map(mapping => mapping.targetField)).size !== parsedMappings.length)
    throw new Error("A Business Case field can be mapped only once per workbook row.");
  return request;
}
