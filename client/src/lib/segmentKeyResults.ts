export interface ParsedKeyResult {
  result: string;
  progress: number | null;
  target: number | null;
  unit: string;
  source: string | null;
  sourceUrl?: string | null;
  kpiId?: string | null;
  period?: string | null;
}

export function parseSegmentKeyResults(keyResults: string | null): ParsedKeyResult[] {
  if (!keyResults) return [];

  try {
    const parsed = JSON.parse(keyResults);
    if (!Array.isArray(parsed)) return [];

    return parsed.map((item: unknown): ParsedKeyResult => {
      if (typeof item === 'string') {
        return { result: item, progress: null, target: null, unit: '', source: null };
      }
      if (!item || typeof item !== 'object') {
        return { result: String(item ?? ''), progress: null, target: null, unit: '', source: null };
      }

      const value = item as Record<string, unknown>;
      const result = String(value.result ?? value.description ?? value.name ?? '');
      const rawProgress = typeof value.progress === 'number'
        ? value.progress
        : Number.parseFloat(String(value.progress ?? ''));
      const hasNumericProgress = Number.isFinite(rawProgress);
      // Legacy writers use zero when no measurement is available. Only an
      // explicit disclosure flag makes zero a reported value.
      const progressReported = value.progressReported === true ||
        (value.progressReported !== false && hasNumericProgress && rawProgress > 0);
      const progress = progressReported && hasNumericProgress ? rawProgress : null;

      const unit = typeof value.unit === 'string' ? value.unit.trim() : '';
      const targetText = String(value.target ?? '').trim();
      const rawTarget = typeof value.target === 'number'
        ? value.target
        : targetText && unit ? Number(targetText) : Number.NaN;
      const target = Number.isFinite(rawTarget)
        ? rawTarget
        : progress !== null && /^(%|percent)$/i.test(unit) ? 100 : null;

      return {
        result,
        progress,
        target,
        unit,
        source: typeof value.source === 'string' ? value.source : null,
        sourceUrl: typeof value.sourceUrl === 'string' ? value.sourceUrl : null,
        kpiId: typeof value.kpiId === 'string' ? value.kpiId : null,
        period: typeof value.period === 'string' ? value.period : null,
      };
    });
  } catch {
    return [];
  }
}