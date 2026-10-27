import assert from "node:assert/strict";
import test from "node:test";
import {
  buildApprovedMondayOpportunityProjection,
  mondayReviewSourceRevisionMatches,
  resolveMondayVroReviewDecisionColumns,
} from "../server/mondayVroReviewDecision";

test("resolves only the dedicated human decision mirror columns", () => {
  const resolved = resolveMondayVroReviewDecisionColumns([
    { id: "ai_status", title: "Pre-validation Status", type: "status" },
    { id: "ai_findings", title: "Agent Findings / Evidence", type: "long_text" },
    { id: "decision", title: "VRO Human Review Outcome", type: "text" },
    { id: "note", title: "VRO Human Review Note", type: "long_text" },
  ]);

  assert.deepEqual(resolved, { outcomeColumnId: "decision", noteColumnId: "note" });
});

test("rejects missing, duplicate, or incompatible human decision columns", () => {
  assert.throws(
    () => resolveMondayVroReviewDecisionColumns([]),
    /exactly one text column named "VRO Human Review Outcome"/,
  );
  assert.throws(
    () => resolveMondayVroReviewDecisionColumns([
      { id: "one", title: "VRO Human Review Outcome", type: "text" },
      { id: "two", title: "VRO Human Review Outcome", type: "text" },
      { id: "note", title: "VRO Human Review Note", type: "long_text" },
    ]),
    /exactly one text column named "VRO Human Review Outcome"/,
  );
  assert.throws(
    () => resolveMondayVroReviewDecisionColumns([
      { id: "outcome", title: "VRO Human Review Outcome", type: "status" },
      { id: "note", title: "VRO Human Review Note", type: "long_text" },
    ]),
    /exactly one text column named "VRO Human Review Outcome"/,
  );
});

test("builds the approved Opportunity graph projection from the reviewed source snapshot", () => {
  const projection = buildApprovedMondayOpportunityProjection({
    configId: "allianz",
    reviewId: "review-1",
    boardId: "board-1",
    itemId: "item-1",
    itemName: "Claims document automation",
    sourceEventId: "event-1",
    sourceRevision: "2026-10-27T12:00:00.000Z",
    mappingVersion: "v2",
    ontologyVersion: "1.0.0",
    approvedEntityId: "vro-opportunity-1",
    candidateSnapshot: {
      values: [{
        targetField: "agentFindings",
        sourceColumnId: "findings",
        sourceColumnTitle: "Agent Findings / Evidence",
        value: "Needs human validation.",
        factType: "agent_output",
      }],
      relationships: [{
        predicate: "in_segment",
        entityType: "business_segment",
        entityId: "segment-1",
        displayName: "Claims",
        referenceOnly: true,
      }],
      evidence: { sourceUpdatedAt: "2026-10-27T12:00:00.000Z" },
    },
  });

  assert.equal(projection.mappedEntityType, "opportunity");
  assert.equal(projection.mappedEntityId, "vro-opportunity-1");
  assert.equal(projection.sourceRecordKey, "monday:board-1:item-1");
  assert.equal(projection.sourceSystem, "monday");
  assert.equal(projection.values[0].factType, "agent_output");
  assert.equal(projection.relationships?.[0].entityId, "segment-1");
  assert.equal(projection.sourceUpdatedAt?.toISOString(), "2026-10-27T12:00:00.000Z");
});

test("only mirrors a decision onto its reviewed source revision, except for idempotent retries", () => {
  const reviewedAt = "2026-10-27T12:00:00.000Z";
  assert.equal(mondayReviewSourceRevisionMatches(reviewedAt, reviewedAt, false), true);
  assert.equal(mondayReviewSourceRevisionMatches(reviewedAt, "2026-10-27T12:01:00.000Z", false), false);
  assert.equal(mondayReviewSourceRevisionMatches(undefined, reviewedAt, false), false);
  assert.equal(mondayReviewSourceRevisionMatches(reviewedAt, "2026-10-27T12:01:00.000Z", true), true);
});
