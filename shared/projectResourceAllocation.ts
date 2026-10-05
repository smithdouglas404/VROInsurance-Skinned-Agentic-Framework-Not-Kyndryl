export function parseResourceAllocation(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
  }

  if (typeof value !== "string" || value.trim() === "") return null;

  const match = value.trim().match(/^(\d+(?:\.\d+)?)\s*%?$/);
  if (!match) return null;

  const allocation = Number(match[1]);
  return Number.isFinite(allocation) && allocation >= 0 && allocation <= 100
    ? allocation
    : null;
}

export function summarizeResourceAllocations(
  resources: readonly { allocation: number | null }[],
): { assignedFte: number; unspecifiedCount: number } {
  const assignedFte = resources.reduce(
    (total, resource) => total + (resource.allocation ?? 0) / 100,
    0,
  );

  return {
    assignedFte: Math.round((assignedFte + Number.EPSILON) * 100) / 100,
    unspecifiedCount: resources.filter((resource) => resource.allocation === null).length,
  };
}
