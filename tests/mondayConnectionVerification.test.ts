import test from "node:test";
import assert from "node:assert/strict";
import { summarizeVerifiedMondayAccount } from "../server/mondayWebhookAdmin";

test("VRO account verification returns only the authenticated user and account identity", () => {
  const result = summarizeVerifiedMondayAccount({
    userId: "user-42",
    userName: "VRO Administrator",
    email: "admin@example.test",
    isAdmin: true,
    account: { id: "account-7", name: "Allianz workspace", slug: "allianz" },
  });

  assert.deepEqual(result, {
    verified: true,
    userId: "user-42",
    userName: "VRO Administrator",
    accountId: "account-7",
    accountName: "Allianz workspace",
  });
  assert.equal("email" in result, false, "email is not returned to the browser");
});

test("VRO account verification fails closed when Monday returns no account ID", () => {
  assert.throws(() => summarizeVerifiedMondayAccount({
    userId: "user-42",
    userName: "VRO Administrator",
    email: null,
    isAdmin: true,
    account: null,
  }), /did not return an account identity/);
});
