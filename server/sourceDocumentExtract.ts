import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import JSZip from "jszip";

export const MAX_SOURCE_DOCUMENT_BYTES = 10 * 1024 * 1024;
const MAX_OFFICE_ARCHIVE_ENTRIES = 2000;
const MAX_OFFICE_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 25_000_000;
const SOURCE_MIME_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
};

export class SourceDocumentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SourceDocumentError";
  }
}

function extensionFor(originalName: string) {
  return originalName.toLowerCase().split(".").pop() || "";
}

async function validateOfficeArchive(buffer: Buffer, extension: string) {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new SourceDocumentError("The uploaded Office file is not a valid document archive.");
  }
  const entries = Object.values(zip.files).filter(file => !file.dir);
  if (!entries.length || entries.length > MAX_OFFICE_ARCHIVE_ENTRIES) {
    throw new SourceDocumentError("The Office document archive has an unsupported number of entries.");
  }
  const entrySizes = entries.map(file => (file as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize);
  if (entrySizes.some(size => !Number.isInteger(size) || size! < 0)) {
    throw new SourceDocumentError("The Office document archive contains an unreadable entry.");
  }
  const uncompressedBytes = entrySizes.reduce<number>((total, size) => total + (size ?? 0), 0);
  if (uncompressedBytes > MAX_OFFICE_UNCOMPRESSED_BYTES) {
    throw new SourceDocumentError("The Office document expands beyond the 50 MB safety limit.");
  }
  const requiredEntry = extension === "docx" ? "word/document.xml"
    : extension === "xlsx" ? "xl/workbook.xml"
      : "ppt/presentation.xml";
  if (!zip.file(requiredEntry)) {
    throw new SourceDocumentError("The file contents do not match the selected Office document type.");
  }
}

function validateImageDimensions(buffer: Buffer, extension: string) {
  let width = 0;
  let height = 0;
  if (extension === "png") {
    if (buffer.length < 24 || buffer.toString("ascii", 12, 16) !== "IHDR") {
      throw new SourceDocumentError("The PNG image header is incomplete.");
    }
    width = buffer.readUInt32BE(16);
    height = buffer.readUInt32BE(20);
  } else {
    const frameMarkers = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
    let offset = 2;
    while (offset < buffer.length) {
      if (buffer[offset] !== 0xff) { offset++; continue; }
      while (buffer[offset] === 0xff) offset++;
      const marker = buffer[offset++];
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > buffer.length) break;
      const segmentLength = buffer.readUInt16BE(offset);
      if (segmentLength < 2 || offset + segmentLength > buffer.length) break;
      if (frameMarkers.has(marker)) {
        if (segmentLength < 7) break;
        height = buffer.readUInt16BE(offset + 3);
        width = buffer.readUInt16BE(offset + 5);
        break;
      }
      offset += segmentLength;
    }
    if (!width || !height) throw new SourceDocumentError("The JPEG image does not have a readable frame header.");
  }
  if (!width || !height || width * height > MAX_IMAGE_PIXELS) {
    throw new SourceDocumentError("Images must have readable dimensions and contain no more than 25 megapixels.");
  }
}

/** Validate actual bytes before parsing; filenames and browser MIME values are untrusted. */
export async function validateSourceDocumentContent(buffer: Buffer, originalName: string) {
  const extension = extensionFor(originalName);
  const mimeType = SOURCE_MIME_TYPES[extension];
  if (!mimeType) {
    throw new SourceDocumentError("Upload a PDF, PowerPoint, Excel, Word, JPEG/PNG image, Markdown, CSV, or text file.");
  }
  if (!buffer.length || buffer.length > MAX_SOURCE_DOCUMENT_BYTES) {
    throw new SourceDocumentError("Source documents must be between 1 byte and 10 MB.");
  }

  if (extension === "pdf" && buffer.subarray(0, 1024).indexOf(Buffer.from("%PDF-")) < 0) {
    throw new SourceDocumentError("The file contents do not match the selected PDF type.");
  }
  if ((extension === "jpg" || extension === "jpeg") &&
      !(buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)) {
    throw new SourceDocumentError("The file contents do not match the selected JPEG image type.");
  }
  if (extension === "png" &&
      !buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    throw new SourceDocumentError("The file contents do not match the selected PNG image type.");
  }
  if (extension === "jpg" || extension === "jpeg" || extension === "png") validateImageDimensions(buffer, extension);
  if (["docx", "xlsx", "pptx"].includes(extension)) {
    if (buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      throw new SourceDocumentError("The file contents do not match the selected Office document type.");
    }
    await validateOfficeArchive(buffer, extension);
  }
  if (["txt", "md", "csv"].includes(extension)) {
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
      if (text.includes("\0")) throw new Error("NUL byte");
    } catch {
      throw new SourceDocumentError("Text, Markdown, and CSV uploads must contain valid UTF-8 text.");
    }
  }
  return { extension, mimeType };
}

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
  const { extension } = await validateSourceDocumentContent(buffer, originalName);
  if (extension === "docx") return { mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pageCount: null, extractedText: await extractDocx(buffer) };
  if (extension === "xlsx") return { mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pageCount: null, extractedText: await extractXlsx(buffer) };
  if (extension === "jpg" || extension === "jpeg" || extension === "png") {
    const mimeType = extension === "png" ? "image/png" : "image/jpeg";
    return { mimeType, pageCount: 1, extractedText: `Image: ${originalName}\n${await extractImageText(buffer, extension)}` };
  }
  throw new Error("This file type is not handled by the Office/image extractor.");
}
