type SavedAnalysis = {
  id: string;
  eventId: string;
  at: string;
  text: string;
  error: string | null;
};

export function latestSavedVroAnalysis(analyses: SavedAnalysis[] = []) {
  return [...analyses].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
}

/** Advisory presentation flag only; it never changes a case, review or approval. */
export function hasVroAgentReviewFlag(analysis?: SavedAnalysis | null) {
  return Boolean(analysis && !analysis.error && /\bcritical\b|\brequires?\b/i.test(analysis.text));
}

export function previewSavedVroAnalysis(text: string, maxLength = 640) {
  const readable = text.replace(/\*\*/g, "").replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*]\s+/gm, "• ").replace(/\n{3,}/g, "\n\n").trim();
  return readable.length > maxLength ? `${readable.slice(0, maxLength).trimEnd()}…` : readable;
}
