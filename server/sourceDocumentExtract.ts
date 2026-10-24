import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import JSZip from "jszip";

function decodeXml(value: string) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_match, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(parseInt(code, 10)))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

function xmlText(value: string) {
  return decodeXml(value.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

async function extractDocx(buffer: Buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const documentXml = await zip.file("word/document.xml")?.async("text");
  if (!documentXml) throw new Error("The Word file does not contain a readable document body.");
  const paragraphs = documentXml.split(/<\/w:p>/).map(paragraph => xmlText(paragraph)).filter(Boolean);
  return paragraphs.map((paragraph, index) => `Paragraph ${index + 1}: ${paragraph}`).join("\n");
}

function attribute(attributes: string, name: string) {
  return attributes.match(new RegExp(`\\b${name}=["']([^"']*)["']`, "i"))?.[1] || "";
}

async function extractXlsx(buffer: Buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const sharedXml = await zip.file("xl/sharedStrings.xml")?.async("text") || "";
  const sharedStrings = [...sharedXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(match => xmlText(match[1]));
  const workbookXml = await zip.file("xl/workbook.xml")?.async("text") || "";
  const sheetNames = [...workbookXml.matchAll(/<sheet\b([^>]*)\/?>/g)].map(match => decodeXml(attribute(match[1], "name")));
  const worksheetFiles = Object.keys(zip.files)
    .filter(name => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))
    .sort((a, b) => Number(a.match(/sheet(\d+)/)?.[1] || 0) - Number(b.match(/sheet(\d+)/)?.[1] || 0));
  if (!worksheetFiles.length) throw new Error("The Excel file does not contain a readable worksheet.");

  const output: string[] = [];
  for (const [sheetIndex, filename] of worksheetFiles.entries()) {
    const xml = await zip.file(filename)!.async("text");
    const rows = [...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)];
    output.push(`Sheet: ${sheetNames[sheetIndex] || `Sheet ${sheetIndex + 1}`}`);
    for (const [rowIndex, row] of rows.entries()) {
      const cells = [...row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map(cell => {
        const type = attribute(cell[1], "t");
        const content = cell[2] || "";
        const value = content.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1];
        if (type === "s" && value != null) return sharedStrings[Number(value)] || "";
        if (type === "inlineStr") return xmlText(content.match(/<is\b[^>]*>([\s\S]*?)<\/is>/)?.[1] || content);
        if (value != null) return decodeXml(value);
        return "";
      });
      if (cells.some(Boolean)) output.push(`Row ${rowIndex + 1}: ${cells.join(" | ")}`);
    }
  }
  return output.join("\n");
}

async function extractImageText(buffer: Buffer, extension: string) {
  const directory = await mkdtemp(join(tmpdir(), "vro-source-"));
  const imagePath = join(directory, `source.${extension}`);
  try {
    await writeFile(imagePath, buffer);
    return execFileSync("tesseract", [imagePath, "stdout", "--psm", "6"], {
      encoding: "utf8", timeout: 45_000, maxBuffer: 2_000_000,
    }).trim();
  } catch {
    throw new Error("Could not read text from this image. Try a clearer image or attach a text-based document.");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export async function extractSourceDocument(buffer: Buffer, originalName: string) {
  const extension = originalName.toLowerCase().split(".").pop() || "";
  if (extension === "docx") return { mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pageCount: null, extractedText: await extractDocx(buffer) };
  if (extension === "xlsx") return { mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pageCount: null, extractedText: await extractXlsx(buffer) };
  if (extension === "jpg" || extension === "jpeg" || extension === "png") {
    const mimeType = extension === "png" ? "image/png" : "image/jpeg";
    return { mimeType, pageCount: 1, extractedText: `Image: ${originalName}\n${await extractImageText(buffer, extension)}` };
  }
  throw new Error("This file type is not handled by the Office/image extractor.");
}
