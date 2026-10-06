// Helpers for the `key_results` column on division_okrs.
//
// CANONICAL STORAGE SHAPE (as of task #46):
//   JSON-stringified array of objects:
//     [{ result, progress, target, unit, ...optional evidence metadata }, ...]
//
//   - `result` is the human-readable KR text (string)
//   - `progress` is a number (defaults to 0)
//   - `target` and `unit` are strings (default to "")
//   - source, sourceUrl, period, kpiId, and progressReported survive normalization
//   - `id` is NOT stored; downstream readers derive it from `<okrId>-kr-<idx>`
//     so it stays stable across server restarts without a write-time id.
//
// All writers (`seedData.ts`, `seedFromSnapshot.ts`, `seedUnipol.ts`,
// `whiteLabelWizard.ts`) now go through `serializeKeyResults()` which produces
// this canonical shape. Existing rows are migrated to the canonical shape at
// startup by `normalizeAllOkrKeyResults()` (see server/index.ts).
//
// The tolerant `parseKeyResults` reader below still accepts the three legacy
// shapes (JSON string array, JSON object array, plain text) as a defensive
// belt-and-braces in case a stale row slips through — but in steady state,
// every row in the database is the canonical object array.

// NOTE: DB-dependent helpers (e.g. `normalizeAllOkrKeyResults`) lazy-import
// `./db` and `@shared/schema` at call time so this module stays test-safe —
// the unit tests in tests/keyResults.test.ts can import the pure helpers
// (`parseKeyResults`, `serializeKeyResults`, etc.) without spinning up a
// PostgreSQL pool.

export type ParsedKeyResult = string | Record<string, any>;

export function parseKeyResults(raw: unknown): ParsedKeyResult[] {
  const preserveItem = (x: unknown): ParsedKeyResult =>
    (x !== null && typeof x === 'object') ? (x as Record<string, any>) : String(x);
  if (Array.isArray(raw)) return raw.map(preserveItem);
  if (raw == null) return [];
  const s = String(raw).trim();
  if (!s) return [];
  if (s.startsWith('[') || s.startsWith('{')) {
    try {
      const parsed = JSON.parse(s);
      if (Array.isArray(parsed)) return parsed.map(preserveItem);
      if (parsed && typeof parsed === 'object') return Object.values(parsed).map(preserveItem);
    } catch {
      /* fall through to splitter */
    }
  }
  return s.split(/;\s*|\n+/).map((part) => part.trim()).filter(Boolean);
}

// Flatten a parsed KR (string OR object) into a single human-readable line.
// Used by endpoints (e.g. /api/segments) that expose KRs as plain string arrays.
export function formatKeyResult(kr: ParsedKeyResult): string {
  if (typeof kr === 'string') return kr;
  if (!kr || typeof kr !== 'object') return String(kr);
  return String(kr.result ?? kr.name ?? kr.description ?? kr.text ?? kr.title ?? JSON.stringify(kr));
}

// ---------------------------------------------------------------------------
// Canonical shape — used by all writers and by the startup normalizer.
// ---------------------------------------------------------------------------

export interface CanonicalKeyResult {
  // Optional. When a writer happens to know a stable KR id (e.g. a snapshot
  // import), it is preserved so frontend React keys stay stable across
  // requests. When absent, readers derive `<okrId>-kr-<idx>` on the fly.
  id?: string;
  result: string;
  progress: number;
  // `target` is preserved as either a number or a string — some seeds use
  // numeric targets (frontend does `kr.progress / kr.target` math) while
  // others store text targets like "Q4 2027". Defaults to '' when missing.
  target: number | string;
  unit: string;
  // Source, reporting period, explicit KPI link, and disclosure metadata must
  // survive startup/seed normalization.
  source?: string;
  sourceUrl?: string;
  period?: string;
  kpiId?: string;
  progressReported?: boolean;
  measurementBasis?: "synthetic" | "reported";
}

export function buildModeledDivisionPlanningOkr(divisionName: string) {
  const source =
    "Modeled planning control only—not a reported business outcome. Current progress is unmeasured, not zero; proposed targets require division-sponsor approval.";
  return {
    objective: `Proposed planning objective: establish evidence-backed priorities for ${divisionName} without inferring reported performance.`,
    owner: "Division sponsor to confirm",
    dueDate: null,
    keyResults: [
      {
        result: `Modeled planning measure: validate at least 3 source-backed KPIs for ${divisionName}; proposed target requires approval.`,
        progress: 0,
        progressReported: false,
        target: 3,
        unit: "KPIs",
        source,
      },
      {
        result: `Modeled planning measure: complete one documented, sponsor-reviewed risk assessment for ${divisionName}; proposed target requires approval.`,
        progress: 0,
        progressReported: false,
        target: 1,
        unit: "risk review",
        source,
      },
      {
        result: `Modeled planning measure: complete four evidence-backed quarterly strategy reviews for ${divisionName}; proposed target requires approval.`,
        progress: 0,
        progressReported: false,
        target: 4,
        unit: "reviews per year",
        source,
      },
    ],
  };
}

// Accepts any of the historical shapes (string[], object[], stringified JSON,
// plain semicolon/newline text, null/undefined) and returns canonical objects.
// Missing fields are defaulted (progress=0, target='', unit=''). This is the
// single funnel every writer should call before persisting.
export function toCanonicalKeyResults(input: unknown): CanonicalKeyResult[] {
  return parseKeyResults(input).map((kr) => {
    if (typeof kr === 'string') {
      return { result: kr, progress: 0, target: '', unit: '' };
    }
    const progressRaw = (kr as any).progress;
    const targetRaw = (kr as any).target;
    let target: number | string;
    if (targetRaw == null) target = '';
    else if (typeof targetRaw === 'number') target = targetRaw;
    else target = String(targetRaw);
    const out: CanonicalKeyResult = {
      result: formatKeyResult(kr),
      progress: typeof progressRaw === 'number' ? progressRaw : Number(progressRaw) || 0,
      target,
      unit: (kr as any).unit == null ? '' : String((kr as any).unit),
    };
    if (typeof (kr as any).id === 'string' && (kr as any).id.length > 0) {
      out.id = (kr as any).id;
    }
    if (typeof (kr as any).source === 'string') {
      out.source = (kr as any).source;
    }
    if (typeof (kr as any).sourceUrl === 'string') {
      out.sourceUrl = (kr as any).sourceUrl;
    }
    if (typeof (kr as any).period === 'string') {
      out.period = (kr as any).period;
    }
    if (typeof (kr as any).kpiId === 'string') {
      out.kpiId = (kr as any).kpiId;
    }
    if (typeof (kr as any).progressReported === 'boolean') {
      out.progressReported = (kr as any).progressReported;
    }
    if ((kr as any).measurementBasis === "synthetic" || (kr as any).measurementBasis === "reported") {
      out.measurementBasis = (kr as any).measurementBasis;
    }
    return out;
  });
}

// Serialize for storage. All writers must go through this so the column is
// guaranteed to hold the canonical JSON object array.
export function serializeKeyResults(input: unknown): string {
  return JSON.stringify(toCanonicalKeyResults(input));
}

// OKR row as it comes back from storage.getDivisionOkrs (only the fields these
// mappers touch — keeping the type narrow keeps tests easy to set up).
export interface OkrRow {
  id: string;
  objective: string;
  keyResults: unknown;
  owner?: string | null;
  dueDate?: string | Date | null;
}

export interface SegmentOkr {
  objective: string;
  keyResults: string[];
  owner: string | null | undefined;
  dueDate: string | Date | null | undefined;
}

// Shape returned by `/api/segments` (and `/api/segments/:id`) for each OKR.
// The KR list is always `string[]` regardless of the underlying shape.
export function mapOkrForSegment(o: OkrRow): SegmentOkr {
  return {
    objective: o.objective,
    keyResults: parseKeyResults(o.keyResults).map(formatKeyResult),
    owner: o.owner,
    dueDate: o.dueDate,
  };
}

export interface DashboardKeyResult {
  id: string;
  result: string;
  progress: number;
  // Numeric for KRs with quantitative targets (so the dashboard can compute
  // `progress / target`), string for descriptive targets like "Q4 2027" or
  // when no target was supplied.
  target: number | string;
  unit: string;
}

export interface DashboardOkr {
  id: string;
  objective: string;
  keyResults: DashboardKeyResult[];
}

// Shape returned by `/api/agent-dashboard-data` for each OKR. Each KR carries
// a populated `result` string AND the progress/target/unit metadata. Now that
// every row is canonical at rest, this is mostly a 1:1 projection — the
// per-row `id` is derived from the parent OKR id + index because canonical
// rows do not carry an `id` field.
export function mapOkrForDashboard(o: OkrRow): DashboardOkr {
  const canon = toCanonicalKeyResults(o.keyResults);
  return {
    id: o.id,
    objective: o.objective,
    keyResults: canon.map((kr, idx) => ({
      id: kr.id ?? `${o.id}-kr-${idx}`,
      result: kr.result,
      progress: kr.progress,
      target: kr.target,
      unit: kr.unit,
    })),
  };
}

// ---------------------------------------------------------------------------
// One-time migration — normalize any legacy rows still in the database.
// Idempotent: rows already in canonical shape are skipped.
// ---------------------------------------------------------------------------

function isAlreadyCanonical(raw: string): boolean {
  if (typeof raw !== 'string') return false;
  const s = raw.trim();
  if (!s.startsWith('[')) return false;
  let parsed: unknown;
  try { parsed = JSON.parse(s); } catch { return false; }
  if (!Array.isArray(parsed)) return false;
  // Empty arrays are trivially canonical.
  if (parsed.length === 0) return true;
  // Canonical = every element is a plain object with the four required fields
  // of the right type (numeric progress, string result/target/unit).
  return parsed.every((kr) => {
    if (kr === null || typeof kr !== 'object' || Array.isArray(kr)) return false;
    const k = kr as any;
    if (typeof k.result !== 'string') return false;
    if (typeof k.progress !== 'number') return false;
    if (typeof k.target !== 'string' && typeof k.target !== 'number') return false;
    if (typeof k.unit !== 'string') return false;
    if (k.id !== undefined && typeof k.id !== 'string') return false;
    return true;
  });
}

export async function normalizeAllOkrKeyResults(): Promise<{ scanned: number; normalized: number }> {
  // Lazy-imported so this module stays import-safe in unit tests that do not
  // have a database available.
  const [{ db }, { divisionOkrs }, { eq }] = await Promise.all([
    import('./db'),
    import('@shared/schema'),
    import('drizzle-orm'),
  ]);
  const rows = await db.select({ id: divisionOkrs.id, keyResults: divisionOkrs.keyResults }).from(divisionOkrs);
  let normalized = 0;
  for (const row of rows) {
    const raw = row.keyResults;
    if (typeof raw === 'string' && isAlreadyCanonical(raw)) continue;
    if (raw == null) continue; // leave NULL alone
    const canonical = serializeKeyResults(raw);
    await db.update(divisionOkrs).set({ keyResults: canonical }).where(eq(divisionOkrs.id, row.id));
    normalized++;
  }
  return { scanned: rows.length, normalized };
}
