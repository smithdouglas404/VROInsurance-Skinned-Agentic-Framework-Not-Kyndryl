import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { extractSourceDocument, validateSourceDocumentContent } from "../server/sourceDocumentExtract";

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
  await assert.rejects(() => extractSourceDocument(Buffer.from("data"), "file.exe"), /Upload a PDF/);
});

test("supported upload types require matching file signatures and valid Office packages", async () => {
  const jpeg = Buffer.alloc(23);
  jpeg.set([0xff, 0xd8, 0xff, 0xc0]);
  jpeg.writeUInt16BE(17, 4);
  jpeg[6] = 8;
  jpeg.writeUInt16BE(1, 7);
  jpeg.writeUInt16BE(1, 9);
  jpeg.set([0xff, 0xd9], 21);
  const png = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png);
  png.writeUInt32BE(13, 8);
  png.write("IHDR", 12, "ascii");
  png.writeUInt32BE(1, 16);
  png.writeUInt32BE(1, 20);
  const pdf = Buffer.from("%PDF-1.7\n");
  assert.equal((await validateSourceDocumentContent(jpeg, "photo.jpeg")).mimeType, "image/jpeg");
  assert.equal((await validateSourceDocumentContent(png, "photo.png")).mimeType, "image/png");
  assert.equal((await validateSourceDocumentContent(pdf, "brief.pdf")).mimeType, "application/pdf");
  assert.equal((await validateSourceDocumentContent(Buffer.from("plain UTF-8 text"), "notes.txt")).mimeType, "text/plain");
  assert.equal((await validateSourceDocumentContent(Buffer.from("a,b\n1,2"), "data.csv")).mimeType, "text/csv");

  for (const [name, bytes] of [["photo.jpg", png], ["brief.pdf", jpeg], ["notes.txt", Buffer.from([0xff, 0xfe])]] as const) {
    await assert.rejects(() => validateSourceDocumentContent(bytes, name), /contents do not match|valid UTF-8/);
  }
  const oversizedImageDimensions = Buffer.from(png);
  oversizedImageDimensions.writeUInt32BE(10_000, 16);
  oversizedImageDimensions.writeUInt32BE(10_000, 20);
  await assert.rejects(() => validateSourceDocumentContent(oversizedImageDimensions, "large.png"), /25 megapixels/);

  const mismatchedOffice = await new JSZip().file("word/document.xml", "<document/>").generateAsync({ type: "nodebuffer" });
  await assert.rejects(() => validateSourceDocumentContent(mismatchedOffice, "workbook.xlsx"), /contents do not match/);
  const validPresentation = await new JSZip().file("ppt/presentation.xml", "<presentation/>").generateAsync({ type: "nodebuffer" });
  assert.equal((await validateSourceDocumentContent(validPresentation, "slides.pptx")).mimeType,
    "application/vnd.openxmlformats-officedocument.presentationml.presentation");
});

test("upload byte limit and invalid Office archives are rejected before extraction", async () => {
  await assert.rejects(() => validateSourceDocumentContent(Buffer.alloc(10 * 1024 * 1024 + 1), "too-large.pdf"), /10 MB/);
  await assert.rejects(() => validateSourceDocumentContent(Buffer.from("PK-not-a-zip"), "broken.docx"), /valid document archive/);
});
