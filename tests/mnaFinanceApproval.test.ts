import test from "node:test";
import assert from "node:assert/strict";
import { financeApprovalIssue } from "../shared/mnaFinanceApproval";
const policy = { version: 1, requireSeparation: true, leadThreshold: "1000.00", currency: "USD" };
const entry = { amount: "100.00", currency: "USD", submittedBy: "submitter", verificationStatus: "pending" };
const reviewer = { userId: "reviewer", role: "finance_reviewer", maxApprovalAmount: "500.00" };
const check = (patch: Partial<Parameters<typeof financeApprovalIssue>[0]> = {}) => financeApprovalIssue({ actorId: "reviewer", reviewer, policy, entry, submitterVerified: true, ...patch });
test("finance approval requires an assigned real identity, not a demo role", () => {
  assert.match(check({ actorId: null })!, /Sign in/);
  assert.match(check({ reviewer: undefined })!, /assign/);
  assert.equal(check(), null);
  assert.match(check({ entry: { ...entry, currency: "EUR" } })!, /currency/);
});
test("segregation blocks self-approval and unknown historical submitters without fabricating identity", () => {
  assert.match(check({ actorId: "submitter", reviewer: { ...reviewer, userId: "submitter" } })!, /own value entry/);
  assert.match(check({ submitterVerified: false })!, /named submitter/);
  assert.match(check({ entry: { ...entry, submittedBy: null } })!, /named submitter/);
  assert.equal(check({ actorId: "submitter", reviewer: { ...reviewer, userId: "submitter" }, policy: { ...policy, requireSeparation: false } }), null);
});
test("authority uses absolute exact money, personal limits and inclusive lead thresholds", () => {
  assert.match(check({ entry: { ...entry, amount: "750" } })!, /approval limit/);
  assert.match(check({ entry: { ...entry, amount: "1000" } })!, /finance lead/);
  assert.match(check({ entry: { ...entry, amount: "-1000" } })!, /finance lead/);
  assert.equal(check({ entry: { ...entry, amount: "1000" }, reviewer: { ...reviewer, role: "finance_lead", maxApprovalAmount: null } }), null);
  assert.match(check({ entry: { ...entry, verificationStatus: "approved" } })!, /already/);
});
