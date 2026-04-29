// Helpers for tolerantly parsing the `key_results` column on division_okrs and
// formatting it for the two dashboard endpoints. Extracted from routes.ts so
// the contract used by `/api/segments` and `/api/agent-dashboard-data` can be
// asserted with focused unit tests (see tests/keyResults.test.ts).
//
// The DB stores THREE shapes across different seeds:
//   1. JSON arrays of strings:  ["KR1 text", "KR2 text"]
//   2. JSON arrays of objects:  [{id, result, progress, target, unit}, ...]
//   3. Plain text:              "KR1: ...; KR2: ..."
//
// `parseKeyResults` returns the raw mixed array (string | object) without
// coercing objects to "[object Object]". Callers either flatten to display
// strings (`formatKeyResult` / `mapOkrForSegment`) or keep the full object
// shape with progress/target metadata (`mapOkrForDashboard`).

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
// The KR list is always `string[]` regardless of whether the underlying row
// stored plain text or a JSON object array.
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
  target: string;
  unit: string;
}

export interface DashboardOkr {
  id: string;
  objective: string;
  keyResults: DashboardKeyResult[];
}

// Shape returned by `/api/agent-dashboard-data` for each OKR. Each KR carries
// a populated `result` string AND the progress/target/unit metadata needed by
// downstream dashboards. Plain-text rows fall back to zero progress.
export function mapOkrForDashboard(o: OkrRow): DashboardOkr {
  const parsed = parseKeyResults(o.keyResults);
  const keyResults: DashboardKeyResult[] = parsed.map((kr, idx) => {
    if (typeof kr === 'string') {
      return {
        id: `${o.id}-kr-${idx}`,
        result: kr,
        progress: 0,
        target: '',
        unit: '',
      };
    }
    return {
      id: kr.id ?? `${o.id}-kr-${idx}`,
      result: formatKeyResult(kr),
      progress: typeof kr.progress === 'number' ? kr.progress : 0,
      target: kr.target ?? '',
      unit: kr.unit ?? '',
    };
  });
  return {
    id: o.id,
    objective: o.objective,
    keyResults,
  };
}
