// Deterministic .pptx text extraction (no AI). A pptx is a zip archive; each
// slide is XML at ppt/slides/slideN.xml with visible text inside <a:t> runs.
// Used by the white-label document-upload path so a strategy deck (e.g. a QBR
// pptx) can be parsed per-slide and, when it is a NEW deck, drive a refresh of
// the cached grounded_facts.qbrDeck content (see server/qbrDeckRefresh.ts).

import JSZip from "jszip";

export interface PptxSlide {
  slide: number; // 1-based slide number
  text: string; // newline-separated paragraphs of visible text
}

export function isPptxFilename(filename: string): boolean {
  return /\.pptx$/i.test(filename.trim());
}

const XML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
};

export function decodeXmlEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&(amp|lt|gt|quot|apos);/g, (m) => XML_ENTITIES[m] ?? m);
}

/**
 * Extract the visible text of one slide's XML: <a:t> runs are concatenated
 * within a paragraph (<a:p>), paragraphs become separate lines. Pure — unit
 * tested without a pptx file.
 */
export function parseSlideXmlText(xml: string): string {
  const lines: string[] = [];
  for (const para of xml.split(/<\/a:p>/)) {
    const runs: string[] = [];
    const re = /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(para)) !== null) {
      runs.push(decodeXmlEntities(m[1]));
    }
    const line = runs.join("").replace(/\s+/g, " ").trim();
    if (line) lines.push(line);
  }
  return lines.join("\n");
}

/** Unzip a pptx buffer and return per-slide text, ordered by slide number. */
export async function extractPptxSlides(buffer: Buffer): Promise<PptxSlide[]> {
  const zip = await JSZip.loadAsync(buffer);
  const slideEntries = Object.keys(zip.files)
    .map((name) => {
      const m = /^ppt\/slides\/slide(\d+)\.xml$/.exec(name);
      return m ? { name, slide: parseInt(m[1], 10) } : null;
    })
    .filter((e): e is { name: string; slide: number } => e !== null)
    .sort((a, b) => a.slide - b.slide);

  const slides: PptxSlide[] = [];
  for (const entry of slideEntries) {
    const xml = await zip.files[entry.name].async("string");
    slides.push({ slide: entry.slide, text: parseSlideXmlText(xml) });
  }
  return slides;
}

/** Flatten slides into one grounding-friendly text blob ("[Slide N]" headers). */
export function slidesToDocumentText(slides: PptxSlide[]): string {
  return slides
    .map((s) => `[Slide ${s.slide}]\n${s.text}`)
    .join("\n\n");
}
