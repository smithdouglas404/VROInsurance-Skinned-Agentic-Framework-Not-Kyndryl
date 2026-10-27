import test from "node:test";
import assert from "node:assert/strict";
import { validateMondayOpportunityReviewSnapshot } from "../server/mondayVroReviewDecision";

test("explicit Not sure yet values satisfy required opportunity review fields", () => {
  assert.deepEqual(validateMondayOpportunityReviewSnapshot({
    entityType: "opportunity",
    values: [
      { targetField: "title", value: "Synthetic test" },
      { targetField: "description", value: "Test only; not a real opportunity." },
      { targetField: "businessSegment", value: "Not sure yet" },
      { targetField: "opportunityType", value: "Not sure yet" },
    ],
  }), []);
});

test("opportunity review approval rejects absent required values and wrong entity types", () => {
  const errors = validateMondayOpportunityReviewSnapshot({
    entityType: "business_case",
    values: [
      { targetField: "title", value: "Synthetic test" },
      { targetField: "description", value: "Test only." },
      { targetField: "businessSegment", value: "Not sure yet" },
    ],
  });
  assert.match(errors.join(" "), /Only a mapped Opportunity/);
  assert.match(errors.join(" "), /Opportunity Type is required/);
});
