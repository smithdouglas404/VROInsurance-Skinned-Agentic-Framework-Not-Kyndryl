import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { extractSourceDocument } from "../server/sourceDocumentExtract";

test("Word extraction labels paragraphs and decodes XML entities", async () => {
  const zip = new JSZip();
  zip.file("word/document.xml", `<w:document xmlns:w="urn:test"><w:body>
    <w:p><w:r><w:t>Reduce cost &amp; improve quality.</w:t></w:r></w:p>
    <w:p><w:r><w:t>Second paragraph.</w:t></w:r></w:p>
  </w:body></w:document>`);
  const buffer = await zip.generateAsync({ type: "nodebuffer" });
  const result = await extractSourceDocument(buffer, "case.docx");
  assert.equal(result.mimeType, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  assert.match(result.extractedText, /Paragraph 1: Reduce cost & improve quality/);
  assert.match(result.extractedText, /Paragraph 2: Second paragraph/);
});

test("Excel extraction keeps worksheet and row references with cell values", async () => {
  const zip = new JSZip();
  zip.file("xl/workbook.xml", `<workbook><sheets><sheet name="Baseline" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  zip.file("xl/sharedStrings.xml", `<sst><si><t>Claims handled</t></si></sst>`);
  zip.file("xl/worksheets/sheet1.xml", `<worksheet><sheetData>
    <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>1200</v></c></row>
  </sheetData></worksheet>`);
  const buffer = await zip.generateAsync({ type: "nodebuffer" });
  const result = await extractSourceDocument(buffer, "baseline.xlsx");
  assert.equal(result.mimeType, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  assert.match(result.extractedText, /Sheet: Baseline/);
  assert.match(result.extractedText, /Row 1: Claims handled \| 1200/);
});

test("unsupported source file extensions fail explicitly", async () => {
  await assert.rejects(() => extractSourceDocument(Buffer.from("data"), "file.exe"), /not handled/);
});
