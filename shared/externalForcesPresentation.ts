/** An unavailable scan must never acquire a fictional update timestamp. */
export function formatExternalForcesUpdate(
  generatedAt: string | null | undefined,
  mode: "live" | "saved-research" | "unavailable" | undefined,
  cached: boolean,
  now = Date.now(),
): string {
  if (mode === "unavailable") return "No successful live scan";
  const timestamp = generatedAt ? Date.parse(generatedAt) : NaN;
  if (!Number.isFinite(timestamp) || timestamp > now)
    return mode === "saved-research" ? "Source review time unavailable" : "Update time unavailable";
  const minutes = Math.floor((now - timestamp) / 60000);
  const age = minutes < 1 ? "just now" : minutes < 60 ? `${minutes}m ago`
    : minutes < 1440 ? `${Math.floor(minutes / 60)}h ago` : `${Math.floor(minutes / 1440)}d ago`;
  return `${mode === "saved-research" ? "Source context reviewed" : "Updated"} ${age}${cached ? " (cached)" : ""}`;
}