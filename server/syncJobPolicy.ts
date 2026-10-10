const SCHEDULABLE_SYNC_TYPES = new Set([
  "jira",
  "servicenow",
  "azure_devops",
  "planview",
  "msproject",
  "smartsheet",
  "rally",
  "monday",
  "asana",
  "openproject",
]);

export function scheduledSyncJobError(syncType: string, mcpAdapterId?: string | null): string | null {
  if (!SCHEDULABLE_SYNC_TYPES.has(syncType)) {
    return `Unsupported scheduled sync type "${syncType}"`;
  }
  if (!mcpAdapterId) {
    return `Scheduled sync type "${syncType}" requires a configured MCP adapter`;
  }
  return null;
}
