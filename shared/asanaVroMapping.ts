/**
 * Resolve an eligible Allianz project only from the latest investment decision
 * recorded on a validated lifecycle. Asana tasks never create VRO projects.
 */
export function approvedVroProjectIdFromLifecycle(
  value: unknown,
  businessCaseId: string,
  configId: string,
): string | null {
  if (!value || typeof value !== "object") return null;
  const state = value as {
    caseId?: unknown;
    configId?: unknown;
    stage?: unknown;
    projectId?: unknown;
    decisions?: unknown;
  };
  if (
    state.caseId !== businessCaseId ||
    state.configId !== configId ||
    (state.stage !== "approved" && state.stage !== "converted") ||
    typeof state.projectId !== "string" ||
    !state.projectId.trim() ||
    !Array.isArray(state.decisions)
  ) return null;

  const latestInvestmentDecision = state.decisions.find((decision) =>
    !!decision &&
    typeof decision === "object" &&
    (decision as { gate?: unknown }).gate === "investment",
  ) as { decision?: unknown } | undefined;

  return latestInvestmentDecision?.decision === "approve" ? state.projectId : null;
}

export function isAsanaGid(value: unknown): value is string {
  return typeof value === "string" && /^\d{5,32}$/.test(value);
}
