import assert from "node:assert/strict";
import { test } from "node:test";
import { scheduledSyncJobError } from "../server/syncJobPolicy";

test("scheduled sync jobs must use a supported provider and a configured adapter", () => {
  assert.equal(scheduledSyncJobError("azure_devops", "adapter-1"), null);
  assert.match(scheduledSyncJobError("incremental", "adapter-1") ?? "", /Unsupported scheduled sync type/);
  assert.match(scheduledSyncJobError("jira") ?? "", /requires a configured MCP adapter/);
});
