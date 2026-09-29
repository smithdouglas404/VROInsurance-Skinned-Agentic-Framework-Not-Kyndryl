const LEGAL_ENTITY_SUFFIXES = new Set([
  "inc",
  "incorporated",
  "corp",
  "corporation",
  "ltd",
  "limited",
  "llc",
  "plc",
]);

export function normalizeResearchCompanyName(name: string): string {
  const tokens = name.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  while (tokens.length > 0 && LEGAL_ENTITY_SUFFIXES.has(tokens[tokens.length - 1])) {
    tokens.pop();
  }
  return tokens.join(" ");
}

export function researchCompanyNamesMatch(left: string, right: string): boolean {
  const normalizedLeft = normalizeResearchCompanyName(left);
  return normalizedLeft.length > 0 && normalizedLeft === normalizeResearchCompanyName(right);
}