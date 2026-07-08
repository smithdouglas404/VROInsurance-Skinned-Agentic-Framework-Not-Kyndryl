// Refresh grounded_facts.qbrDeck when a NEW QBR-style deck is uploaded.
//
// The original GuideWell QBR content in server/qbrDeckSeeder.ts was extracted
// once (deterministically) from the Apr 2026 deck and cached in grounded_facts
// (run-once-then-replay). Without this module, uploading a NEWER QBR deck via
// the white-label docs step would replay the OLD cached facts forever.
//
// Flow (wired into the /api/white-label/upload-documents route):
//  1. A pptx upload is parsed per-slide (server/pptxExtract.ts, no AI).
//  2. isQbrStyleDeck() decides whether the file looks like a QBR/strategy deck.
//  3. deckFingerprint() hashes the normalized slide text; if it matches the
//     cached qbrDeck (same deck re-uploaded), NOTHING happens — the existing
//     run-once-then-replay behavior is preserved with zero AI spend.
//  4. A genuinely new deck triggers ONE AI extraction (Anthropic, structured
//     output) into the same QbrDeckFacts shape, which is cached BEFORE the OKR
//     tables are touched (interrupted persists never lose paid AI output) and
//     then replayed via ensureQbrDeckContent().
//  5. If extraction fails, the old facts are kept but FLAGGED STALE
//     (qbrDeckStale + reason) so the dashboard state is honest and the next
//     upload of the same deck retries (failure does NOT update the fingerprint).

import { createHash } from "node:crypto";
import { z } from "zod";
import { generateObject } from "ai";
import type { PptxSlide } from "./pptxExtract";
import type { QbrDeckFacts, QbrOcmJourney } from "./qbrDeckSeeder";

// ---------------------------------------------------------------------------
// Pure helpers (unit-tested without a database or AI)
// ---------------------------------------------------------------------------

/** Stable content hash of a deck's visible text (whitespace/case-insensitive). */
export function deckFingerprint(slides: Array<{ text: string }>): string {
  const norm = slides
    .map((s) => s.text)
    .join("\n")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  return createHash("sha256").update(norm).digest("hex");
}

/**
 * Heuristic: does this uploaded file look like a QBR-style strategy deck?
 * Only pptx files qualify; matched by filename ("QBR") or slide text
 * ("quarterly business review" / standalone "QBR" alongside strategy language).
 */
export function isQbrStyleDeck(filename: string, fullText: string): boolean {
  if (!/\.pptx$/i.test(filename.trim())) return false;
  if (/(^|[^a-z])qbr([^a-z]|$)/i.test(filename)) return true;
  const t = (fullText || "").toLowerCase();
  if (t.includes("quarterly business review")) return true;
  return /(^|[^a-z])qbr([^a-z]|$)/.test(t) && /(strateg|okr|objective)/.test(t);
}

/**
 * Decide whether a newly uploaded deck should trigger re-extraction.
 * - No cached deck → extract.
 * - Cached deck with a fingerprint → extract only when content changed.
 * - Legacy cached deck (no fingerprint, e.g. the hand-extracted GuideWell
 *   facts) → extract only when the SOURCE names a different file, so
 *   re-uploading the original deck keeps replaying with zero AI spend.
 */
export function shouldRefreshQbrDeck(
  cached: { fingerprint?: string; source?: string } | undefined | null,
  fingerprint: string,
  filename: string,
): boolean {
  if (!cached) return true;
  if (cached.fingerprint) return cached.fingerprint !== fingerprint;
  const source = (cached.source || "").toLowerCase();
  return !source.includes(filename.trim().toLowerCase());
}

// ---------------------------------------------------------------------------
// AI extraction schema — mirrors QbrDeckFacts. Fields are REQUIRED (the
// AI-integrations gateway rejects schemas with many optional fields); empty
// arrays/strings are reconciled downstream.
// ---------------------------------------------------------------------------

const KrSchema = z.object({
  description: z.string(),
  metricName: z.string(),
  currentValue: z.number(),
  targetValue: z.number(),
  unit: z.string(),
});

const DeckExtractionSchema = z.object({
  corporateOkrs: z.array(
    z.object({
      slug: z.string().describe("kebab-case id derived from the theme"),
      objective: z.string(),
      theme: z.string().describe("the deck's own label for this goal"),
      priority: z.enum(["critical", "high", "medium"]),
      keyResults: z.array(KrSchema),
    }),
  ),
  divisionOkrs: z.array(
    z.object({
      slug: z.string().describe("kebab-case id derived from the objective"),
      divisionSlug: z.string().describe("MUST be one of the provided division slugs"),
      objective: z.string(),
      deckLabel: z.string().describe("the slide label/pain point this objective remediates"),
      owner: z.string(),
      dueDate: z.string().describe('e.g. "Q4 2026"'),
      keyResults: z.array(KrSchema),
      projectKeywords: z
        .array(z.string())
        .describe("2-3 lowercase keywords matching likely project names; empty array if none"),
    }),
  ),
  ocmJourney: z.object({
    title: z.string(),
    vision: z.string(),
    persona: z.object({
      name: z.string(),
      age: z.number(),
      profile: z.array(z.string()),
    }),
    stages: z.array(
      z.object({ step: z.number(), name: z.string(), detail: z.string() }),
    ),
    outcomes: z.array(z.string()),
  }),
});

const EXTRACT_SYSTEM = `You extract structured OKR and change-journey content from a corporate quarterly business review (QBR) strategy deck.

RULES:
1. Ground EVERYTHING in the slide text provided. Never invent goals, pain points, personas or metrics that the deck does not state.
2. Corporate OKRs: one per strategic goal / North-Star ambition stated in the deck. Key-result current/target values may be plausible numbers grounded in the deck's own language (e.g. "from <$1M" → currentValue 0.9), but metric NAMES must come from the deck.
3. Division OKRs: turn each stated pain point / remediation / IT-foundation into an objective, and assign each to the MOST RELEVANT division using ONLY the provided division slugs. Distribute so no division is left empty when the deck's content plausibly spans the enterprise.
4. ocmJourney: only fill it from a member/customer-journey or persona slide. If the deck has NO such slide, return it with empty stages, empty outcomes, empty strings and age 0 — do NOT fabricate a persona.
5. Slugs are lowercase kebab-case, unique within their array.`;

// ---------------------------------------------------------------------------
// Refresh entry point
// ---------------------------------------------------------------------------

export interface QbrRefreshResult {
  refreshed: boolean;
  reason: string;
  corporateOkrs?: number;
  divisionOkrs?: number;
  flaggedStale?: boolean;
}

/**
 * Re-extract grounded_facts.qbrDeck from a newly uploaded QBR-style deck and
 * replay it onto the tenant's OKR tables. No-op (zero AI spend) when the deck
 * content matches the cached facts. On extraction failure the cached facts are
 * kept but flagged stale.
 */
export async function refreshQbrDeckFacts(
  configId: string,
  filename: string,
  slides: PptxSlide[],
  companyName: string,
): Promise<QbrRefreshResult> {
  if (process.env.SKIP_QBR_REFRESH === "1" || process.env.NODE_ENV === "test") {
    return { refreshed: false, reason: "skipped (SKIP_QBR_REFRESH/test)" };
  }

  const { getGroundedFacts, saveGroundedFacts } = await import("./documentGrounding");
  const facts: any = (await getGroundedFacts(configId)) ?? {};
  const cached: (QbrDeckFacts & { fingerprint?: string }) | undefined = facts.qbrDeck;

  const fingerprint = deckFingerprint(slides);
  if (!shouldRefreshQbrDeck(cached, fingerprint, filename)) {
    console.log(`[QBR-refresh] ${filename}: deck unchanged for ${configId} — replaying cached facts`);
    return { refreshed: false, reason: "unchanged — cached qbrDeck facts still apply" };
  }

  // Tenant division slugs so the AI can only assign to REAL divisions.
  const [{ db }, schema, { eq }] = await Promise.all([
    import("./db"),
    import("@shared/schema"),
    import("drizzle-orm"),
  ]);
  const divisions = await db
    .select({ id: schema.divisions.id, name: schema.divisions.name })
    .from(schema.divisions)
    .where(eq(schema.divisions.configId, configId));
  const divisionList = divisions
    .map((d) => {
      const slug = d.id.startsWith(`${configId}-`) ? d.id.slice(configId.length + 1) : d.id;
      return `- ${slug} (${d.name})`;
    })
    .join("\n");

  const deckText = slides.map((s) => `[Slide ${s.slide}]\n${s.text}`).join("\n\n").slice(0, 150000);
  const prompt = `COMPANY: ${companyName}

DIVISIONS (use ONLY these slugs for divisionOkrs.divisionSlug):
${divisionList || "- (none seeded yet — still extract; use your best kebab-case slug of the division named in the deck)"}

DECK: ${filename}
${deckText}

Extract the deck's strategic goals as corporateOkrs, its pain points / IT foundations as divisionOkrs, and any member/customer journey slide as ocmJourney.`;

  try {
    const { anthropic } = await import("./documentGrounding");
    let extracted: z.infer<typeof DeckExtractionSchema> | null = null;
    let lastErr: any = null;
    for (const modelId of ["claude-sonnet-4-5", "claude-haiku-4-5"]) {
      try {
        const res = await generateObject({
          model: anthropic(modelId),
          schema: DeckExtractionSchema,
          system: EXTRACT_SYSTEM,
          prompt,
          maxOutputTokens: 16000,
          maxRetries: 1,
          providerOptions: { anthropic: { structuredOutputMode: "jsonTool" } },
        });
        extracted = res.object;
        break;
      } catch (err: any) {
        lastErr = err;
        console.warn(`[QBR-refresh] extraction with ${modelId} failed: ${err.message}`);
      }
    }
    if (!extracted) throw lastErr ?? new Error("extraction returned nothing");
    if (!extracted.corporateOkrs.length) {
      throw new Error("extraction produced zero corporate OKRs — refusing to wipe cached deck facts");
    }

    // Keep the previous OCM journey when the new deck has no journey slide.
    const hasJourney = extracted.ocmJourney.stages.length > 0;
    const source = `${companyName} QBR deck — ${filename}`;
    const ocmJourney: QbrOcmJourney = hasJourney
      ? { ...extracted.ocmJourney, source: `${source} (journey slide)` }
      : cached?.ocmJourney ?? { ...extracted.ocmJourney, source };

    const newDeck: QbrDeckFacts & { fingerprint: string } = {
      source,
      extractedAt: new Date().toISOString(),
      corporateOkrs: extracted.corporateOkrs,
      divisionOkrs: extracted.divisionOkrs.map((d) => ({
        ...d,
        projectKeywords: d.projectKeywords.length ? d.projectKeywords : undefined,
      })),
      ocmJourney,
      fingerprint,
    };

    // Cache BEFORE persisting to OKR tables (run-once-then-replay: an
    // interrupted replay never loses the paid extraction).
    facts.qbrDeck = newDeck;
    delete facts.qbrDeckStale;
    delete facts.qbrDeckStaleReason;
    await saveGroundedFacts(configId, facts);

    const { ensureQbrDeckContent } = await import("./qbrDeckSeeder");
    const applied = await ensureQbrDeckContent(configId);
    console.log(
      `[QBR-refresh] ${filename}: refreshed qbrDeck for ${configId} — ${applied.corporateOkrs} corporate OKRs, ${applied.divisionOkrs} division OKRs`,
    );
    return {
      refreshed: true,
      reason: `re-extracted from ${filename}`,
      corporateOkrs: applied.corporateOkrs,
      divisionOkrs: applied.divisionOkrs,
    };
  } catch (err: any) {
    // Extraction failed: keep replaying the old facts but flag them stale so
    // the state is honest, and DON'T record the new fingerprint (next upload
    // of this deck retries).
    facts.qbrDeckStale = true;
    facts.qbrDeckStaleReason = `Newer deck "${filename}" uploaded but extraction failed: ${err.message}`;
    try {
      await saveGroundedFacts(configId, facts);
    } catch {}
    console.error(`[QBR-refresh] ${filename}: extraction failed for ${configId} — flagged stale: ${err.message}`);
    return { refreshed: false, reason: `extraction failed — cached facts flagged stale: ${err.message}`, flaggedStale: true };
  }
}
