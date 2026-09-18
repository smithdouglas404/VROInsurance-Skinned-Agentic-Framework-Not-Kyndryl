/** A PI is an identifier, not the project's ordinal progress through its plan. */
export function formatCurrentPi(value: unknown): string {
  if (typeof value !== "string" && typeof value !== "number") return "PI not recorded";
  const identifier = String(value).trim().replace(/^PI\s+/i, "").trim();
  return identifier && identifier.toUpperCase() !== "PI" ? `PI ${identifier}` : "PI not recorded";
}

export function parsePlannedPis(value: unknown): number | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const count = Number(value);
  return Number.isInteger(count) && count > 0 ? count : null;
}

export function formatProjectPi(current: unknown, planned: unknown): string {
  const count = parsePlannedPis(planned);
  return `${formatCurrentPi(current)} · ${count === null ? "planned PI count not recorded" : `${count} planned PI${count === 1 ? "" : "s"}`}`;
}