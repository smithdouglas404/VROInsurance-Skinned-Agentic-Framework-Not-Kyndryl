/** Actual project ownership, not an inference from a stream's thematic name. */
export function valueStreamDivisionLabel(projects: Array<{ divisionName?: string | null }>): string | null {
  const names = [...new Set(projects.map(project => project.divisionName?.trim()).filter((name): name is string => Boolean(name)))];
  if (!names.length) return null;
  names.sort((a, b) => a.localeCompare(b));
  return `${names.length === 1 ? "Division" : "Divisions"}: ${names.join(" · ")}`;
}