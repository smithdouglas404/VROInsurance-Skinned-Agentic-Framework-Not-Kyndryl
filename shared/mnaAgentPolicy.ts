export type MnaAgentActionType = "update_workstream_status" | "update_milestone_status" | "none";
export type MnaAgentStatus = "not_started" | "in_progress" | "blocked" | "complete";

export function isValidMnaRuleKey(value: string): boolean {
  return /^[a-z][a-z0-9-]{1,47}$/.test(value);
}

/**
 * HOOTL automation is deliberately narrow: it may flag or resume execution,
 * but it cannot mark work complete or approve financial/transaction decisions.
 */
export function canAutoExecuteMnaAction(input: {
  mode: string;
  actionType: string;
  proposedStatus: string;
  currentStatus: string;
}): boolean {
  return input.mode === "hootl"
    && (input.actionType === "update_workstream_status" || input.actionType === "update_milestone_status")
    && (input.proposedStatus === "blocked" || input.proposedStatus === "in_progress")
    && input.currentStatus !== input.proposedStatus
    && input.currentStatus !== "complete";
}
