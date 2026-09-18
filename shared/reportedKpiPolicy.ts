/**
 * A missing reported observation is not a forecast. Preserve the supplied
 * quantity (including currency and magnitude); never derive history/targets
 * from the current observation.
 */
export function reportedKpiValue(raw: unknown): string {
  if (raw == null) return "Not disclosed";
  const text = String(raw).trim();
  if (!text || /^(not (found|available|disclosed|reported|specified)(.*)?|t\.?b\.?d\.?|n\.?\/?a\.?|unknown|pending|null|none|placeholder|undisclosed|tbc|to be (determined|confirmed)|prior year value|current(\s+year)?\s+value|target value|xxx|[-—–]+|\.+)$/i.test(text)) {
    return "Not disclosed";
  }
  return text;
}