/** Average the saved project percentages, preserving a meaningful decimal. */
export function averageProjectPredictability(projects: ReadonlyArray<{ predictability?: unknown }>): number | null {
  const values = projects.flatMap(project => {
    const raw = project.predictability;
    if (typeof raw !== "string" && typeof raw !== "number") return [];
    const text = String(raw).trim();
    if (!/^\d+(?:\.\d+)?\s*%?$/.test(text)) return [];
    const value = Number(text.replace("%", "").trim());
    return Number.isFinite(value) && value >= 0 && value <= 100 ? [value] : [];
  });
  if (!values.length) return null;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length * 10) / 10;
}