import test from "node:test";
import assert from "node:assert/strict";
import { validateMappedColumns } from "../server/mondayWebhookAdmin";

test("Monday mapping shares ontology target validation with the Import Center", () => {
  assert.equal(
    validateMappedColumns(
      {
        item_name: { targetField: "title" },
        business_case: { targetField: "business_case_id" },
      },
      [
        { id: "item_name", title: "Name", type: "text" },
        { id: "business_case", title: "Business Case ID", type: "text" },
      ],
      "project",
    ),
    null,
  );

  assert.match(
    validateMappedColumns(
      { business_case: { targetField: "business_case_id" } },
      [{ id: "business_case", title: "Business Case ID", type: "numbers" }],
      "project",
    ) || "",
    /cannot use Monday column/,
  );

  assert.match(
    validateMappedColumns(
      { old_value: { targetField: "targetValue" } },
      [{ id: "old_value", title: "Finance-validated cash", type: "numbers" }],
      "project",
    ) || "",
    /Finance actual column/,
  );
});
