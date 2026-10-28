export type VroRefreshScope = {
  configId: string;
  entityId?: string;
  entityType?: string;
  targetFields?: string[];
};

function keyBelongsToConfig(queryKey: readonly unknown[], configId: string): boolean {
  return queryKey.some(part => {
    if (part === configId) return true;
    return Boolean(
      part &&
      typeof part === "object" &&
      "configId" in part &&
      (part as { configId?: unknown }).configId === configId,
    );
  });
}

/**
 * Query roots that make up the VRO experience. Used for reconnect catch-up: after
 * a socket gap we may have missed tenant-scoped refreshes, so we refetch ONLY
 * these VRO queries (not every query — "invalidate the relevant queries"). Each
 * refetch is tenant-scoped by its own key and auth, so this never crosses tenants
 * or pushes another tenant's payload.
 */
export function isVroQueryKey(queryKey: readonly unknown[]): boolean {
  const first = typeof queryKey[0] === "string" ? (queryKey[0] as string) : "";
  const second = typeof queryKey[1] === "string" ? (queryKey[1] as string) : "";
  if ([
    "unified-workbench",
    "business-case-opportunities",
    "monday-opportunity-reviews",
    "/api/business-case-lifecycle",
    "/api/business-case-lifecycle/opportunities",
    "/api/value-streams",
    "/api/projects",
    "vro-portfolio",
  ].includes(first)) return true;
  if (first === "admin" && ["vro-temporal-graph", "monday-vro-opportunity-reviews", "monday-vro-decision-syncs"].includes(second)) return true;
  return false;
}

export function shouldInvalidateVroQuery(queryKey: readonly unknown[], scope: VroRefreshScope): boolean {
  if (!keyBelongsToConfig(queryKey, scope.configId)) return false;

  const entityId = scope.entityId;
  const entityType = (scope.entityType || "").toLowerCase();
  const targetFields = scope.targetFields || [];
  const hasScope = Boolean(entityId || entityType || targetFields.length);
  if (!hasScope) return true;
  if (entityId && queryKey.includes(entityId)) return true;

  const stringParts = queryKey.filter((part): part is string => typeof part === "string");
  const first = stringParts[0] || "";
  const second = stringParts[1] || "";
  const path = stringParts.join(" ").toLowerCase();
  const isUnifiedWorkbenchQuery = first === "unified-workbench";
  // The approved workbench composes opportunities, cases, projects, streams, KPIs,
  // lifecycles and skills into one tenant-scoped response. Any VRO refresh for that
  // tenant can change its rendered journeys, so invalidate the composed response too.
  if (isUnifiedWorkbenchQuery) return true;
  const isGraphQuery = first === "admin" && second === "vro-temporal-graph";
  if (isGraphQuery) return true;

  const isLifecycleQuery =
    first === "/api/business-case-lifecycle" ||
    first === "/api/business-case-lifecycle/opportunities" ||
    first === "business-case-opportunities";
  const isReviewQuery =
    first === "monday-opportunity-reviews" ||
    (first === "admin" &&
      (second === "monday-vro-opportunity-reviews" || second === "monday-vro-decision-syncs"));
  const needsReviewRefresh =
    targetFields.includes("mondayOpportunityReview") ||
    targetFields.includes("graphProjection") ||
    entityType === "opportunity";

  if ((entityType === "opportunity" || entityType === "business_case") && isLifecycleQuery) return true;
  if (needsReviewRefresh && isReviewQuery) return true;

  if (entityType === "project") {
    return /project|portfolio|value.?stream/.test(path);
  }
  if (["epic", "feature", "story", "task", "iteration", "sprint", "value_stream"].includes(entityType)) {
    return /agile|safe|epic|feature|story|task|iteration|sprint|project|portfolio|value.?stream/.test(path);
  }

  return false;
}
