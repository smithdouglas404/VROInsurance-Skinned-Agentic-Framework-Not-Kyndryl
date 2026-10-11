const absenceNoticePatterns = [
  /^no standalone .+ (?:identified|found) in reviewed public sources\.?$/i,
  /^not separately disclosed in reviewed standalone sources\.?$/i,
];

export function companyIdentityFact(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim();
  if (!normalized || absenceNoticePatterns.some((pattern) => pattern.test(normalized))) {
    return undefined;
  }
  return normalized;
}
