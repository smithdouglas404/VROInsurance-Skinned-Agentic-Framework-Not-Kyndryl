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
