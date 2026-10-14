import { normalizeMnaVendorName } from "./mnaMetrics";
import type { MnaCandidateReference } from "./schema";

export type CandidateSource = { id: string; filename: string; sourceKind: string; sourceMetadata: unknown; extractedText: string };
export type CandidateVendor = { id: string; evidenceSourceId: string; sourceSide: string; sourceRow: number; vendorName: string; category: string | null; annualSpend: string | null; currency: string };
export type ExtractedCandidate = { candidateKey: string; kind: string; title: string; description: string; vendorNames: string[]; references: MnaCandidateReference[] };

export function mapMnaCsvRecords(rows: string[][]) {
  const records: { row: number; text: string }[] = [];
  let remaining = 1_000_000;
  for (let i = 1; i < rows.length; i++) {
    const text = rows[0].map((header, column) => `${header}: ${rows[i][column] || ""}`).join("\n");
    if (text.length > remaining) return { records, truncated: true };
    records.push({ row: i + 1, text });
    remaining -= text.length;
  }
  return { records, truncated: false };
}

export function vendorSimilarity(a: string, b: string): number {
  const x = normalizeMnaVendorName(a), y = normalizeMnaVendorName(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (Math.max(x.length, y.length) > 180) return 0;
  let previous = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) {
    const next = [i];
    for (let j = 1; j <= y.length; j++) next[j] = Math.min(next[j - 1] + 1, previous[j] + 1, previous[j - 1] + Number(x[i - 1] !== y[j - 1]));
    previous = next;
  }
  return 1 - previous[y.length] / Math.max(x.length, y.length);
}

/** Deterministic evidence discovery, not legal interpretation or an approved savings estimate. */
export function extractMnaCandidates(sources: CandidateSource[], vendors: CandidateVendor[]) {
  const candidates: ExtractedCandidate[] = [], warnings: string[] = [];
  let clauseLimitReached = false;
  const sourceMap = new Map(sources.map(s => [s.id, s]));
  const segments = new Map<string, { page?: number; row?: number; text: string }[]>();
  for (const source of sources) {
    const metadata = (source.sourceMetadata || {}) as { pages?: { page: number; text: string }[]; records?: { row: number; text: string }[]; truncated?: boolean };
    if (metadata.truncated) warnings.push(`${source.filename}: source extraction was truncated; findings cover retained text only.`);
    const parts: { page?: number; row?: number; text: string }[] = source.sourceKind === "pdf_document"
      ? (metadata.pages || []).filter(p => Number.isInteger(p.page) && p.page > 0).map(p => ({ page: p.page, text: p.text }))
      : (metadata.records || []).filter(p => Number.isInteger(p.row) && p.row >= 2).map(p => ({ row: p.row, text: p.text }));
    segments.set(source.id, parts);
    if (!parts.length) warnings.push(`${source.filename}: no page/row-mapped text; re-upload to enable cited clause extraction. Scanned image PDFs require OCR before upload.`);
    for (const part of parts) {
      const lines = part.text.split(/(?<=[.;])\s+(?=[A-Z])|\n+/).filter(s => s.trim());
      for (const [index, text] of lines.entries()) {
        const rules = [
          ["renewal", /\b(renew(?:al|s|ed|ing)?|auto[- ]?renew(?:al)?|expir(?:ation|es|y)|notice period)\b/i],
          ["termination", /\b(terminat(?:e|ion|ing)|cancell?ation|early exit|break clause)\b/i],
          ["price_terms", /\b(pric(?:e|ing)|fees?|rates?|annual[_ ]spend|minimum commitment|escalat(?:ion|or))\b/i],
        ] as const;
        for (const [kind, regex] of rules) if (regex.test(text.replaceAll("_", " "))) {
          if (candidates.length >= 300) { clauseLimitReached = true; break; }
          const names = vendors.filter(v => v.evidenceSourceId === source.id && (part.row ? v.sourceRow === part.row : part.text.toLowerCase().includes(v.vendorName.toLowerCase()))).map(v => v.vendorName);
          candidates.push({
            candidateKey: `${source.id}:${part.page ? `p${part.page}` : `r${part.row}`}:${index}:${kind}`,
            kind, title: `${kind.replaceAll("_", " ")} — ${source.filename}`,
            description: "Source-text flag for human review. Verify dates, notice requirements, price basis and applicability in the cited excerpt; no legal conclusion or savings amount is inferred.",
            vendorNames: [...new Set(names)].slice(0, 20),
            references: [{ sourceId: source.id, filename: source.filename, ...(part.page ? { page: part.page } : { row: part.row }), quote: text.slice(0, 1500) }],
          });
        }
      }
    }
  }
  if (clauseLimitReached) warnings.push("Clause candidate limit reached (300); findings are partial. Vendor comparisons have a separate remaining allowance.");
  function citation(v: CandidateVendor): MnaCandidateReference | null {
    const source = sourceMap.get(v.evidenceSourceId);
    const record = segments.get(v.evidenceSourceId)?.find(r => r.row === v.sourceRow);
    if (!source || !record) return null;
    return { sourceId: source.id, filename: source.filename, row: v.sourceRow, quote: record.text.slice(0, 1500) };
  }
  let comparisons = 0;
  outer: for (let i = 0; i < vendors.length; i++) for (let j = i + 1; j < vendors.length; j++) {
    const a = vendors[i], b = vendors[j];
    if (a.sourceSide === b.sourceSide || !["acquirer", "target"].includes(a.sourceSide) || !["acquirer", "target"].includes(b.sourceSide)) continue;
    if (++comparisons > 100_000 || candidates.length >= 500) { warnings.push("Comparison limit reached; not all vendor pairs were examined."); break outer; }
    const score = vendorSimilarity(a.vendorName, b.vendorName);
    const service = !!a.category && a.category.trim().length > 3 && !/^(other|services|general)$/i.test(a.category.trim()) && a.category.trim().toLowerCase() === b.category?.trim().toLowerCase();
    if (score < 0.82 && !service) continue;
    const refs = [citation(a), citation(b)];
    if (!refs[0] || !refs[1]) continue;
    const kind = score >= 0.82 ? "vendor_overlap" : "duplicate_service";
    candidates.push({
      candidateKey: `${[a.id, b.id].sort().join(":")}:${kind}`, kind,
      title: `${kind === "vendor_overlap" ? "Possible vendor overlap" : "Potential duplicate service"}: ${a.vendorName} / ${b.vendorName}`,
      description: `${kind === "vendor_overlap" ? `Name similarity ${Math.round(score * 100)}%; this does not confirm legal identity.` : `Both records describe "${a.category}"; separate vendors may provide distinct, necessary services.`} Review contract coverage, currency, spend period and termination constraints. No savings percentage or amount has been inferred.`,
      vendorNames: [a.vendorName, b.vendorName], references: refs as MnaCandidateReference[],
    });
  }
  return { candidates, warnings };
}
