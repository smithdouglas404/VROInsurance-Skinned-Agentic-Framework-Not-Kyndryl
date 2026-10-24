import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ALLIANZ_VRO_CONFIG_ID, calculateVroValue } from "../shared/vroAgent";
import { approvedVroBaseline, applyVroPortfolio, createVroPortfolio, vroPortfolioTotals, vroRecommendations } from "../shared/vroPortfolio";
import { createValueOperations } from "../shared/valueOperations";
import { publishValueFinanceReviews } from "../shared/valueFinanceReviews";
import type { BusinessCaseLifecycle } from "../shared/businessCaseLifecycle";

test("action edits retain the actual approved baseline without fabricating a new review; Finance sign-off remains version-specific", () => {
  let state = createVroPortfolio();
  const command = (command: any) => { state = applyVroPortfolio(state, { id: randomUUID(), expectedVersion: state.version, command }, "reviewer"); };
  command({ type: "adopt_benefit", benefitId: "policy-amendment", projectId: "project-1" });
  command({ type: "review", benefitId: "policy-amendment", kind: "baseline", decision: "approve", amount: 0, notes: "Approved the input snapshot." });
  const original = structuredClone(state.reviews[0]);
  for (const action of [...state.actions]) command({ type: "save_action", action: { ...action, status: "done", evidence: "Fixture result with supporting record." } });
  const b = state.benefits[0];
  assert.ok(b.version > original.benefitVersion);
  assert.equal(approvedVroBaseline(state, b)?.id, original.id);
  assert.deepEqual(state.reviews, [original], "Do not fabricate another human baseline approval.");
  state.reviews[0].snapshot.inputs = Object.fromEntries(Object.entries(original.snapshot.inputs).reverse()) as typeof b.inputs;
  assert.equal(approvedVroBaseline(state, b)?.id, original.id, "JSONB key ordering cannot change approval identity.");
  const beforeFinance = vroPortfolioTotals(state);
  assert.ok(beforeFinance.forecast > 0);
  assert.equal(beforeFinance.delivered, 0, "Adoption and an approved baseline do not make forecast cash Finance-validated.");
  assert.equal(beforeFinance.adoptedBenefits, 1);
  const amount = Math.max(0, calculateVroValue(b.inputs).annualCashValue / 2);
  assert.throws(() => applyVroPortfolio(state, { id: randomUUID(), expectedVersion: state.version,
    command: { type: "review", benefitId: b.id, kind: "finance", decision: "approve",
      amount: calculateVroValue(b.inputs).annualCashValue + 1, notes: "Attempt to approve beyond validated cash." } }, "reviewer"),
    /current annual cash model/);
  assert.equal(vroPortfolioTotals(state).delivered, 0, "Invalid Finance approval leaves adopted forecast separate.");
  command({ type: "review", benefitId: b.id, kind: "finance", decision: "approve", amount, notes: "Reviewed the conversion records." });
  const approvedTotals = vroPortfolioTotals(state);
  assert.equal(approvedTotals.delivered, amount);
  assert.equal(approvedTotals.forecast, beforeFinance.forecast);
  command({ type: "save_action", action: { ...state.actions.find(a => a.cadence !== "quarterly")!, status: "in_progress" } });
  assert.equal(vroPortfolioTotals(state).delivered, 0, "Reopened work invalidates the former Finance sign-off.");
  assert.ok(approvedVroBaseline(state, state.benefits[0]));
  const changed = { ...state.benefits[0], inputs: { ...state.benefits[0].inputs, implementationCost: state.benefits[0].inputs.implementationCost + 1 } };
  assert.equal(approvedVroBaseline(state, changed), undefined, "A changed financial baseline cannot inherit approval.");
});

test("a saved Finance return publishes one scoped receipt and one analysis event without claiming cash or replaying work", () => {
  let portfolio = createVroPortfolio();
  const b = portfolio.benefits[0];
  b.id = "business-case:case-1"; b.projectId = "project-1"; b.adopted = true;
  portfolio = applyVroPortfolio(portfolio, { id: randomUUID(), expectedVersion: portfolio.version,
    command: { type: "review", benefitId: b.id, kind: "finance", decision: "return", amount: 999999, notes: "Provide the cash-conversion records." } }, "finance");
  assert.equal(portfolio.reviews[0].amount, 0);
  const beforeFinanceReplay = structuredClone(portfolio);
  assert.throws(() => applyVroPortfolio(portfolio, { id: randomUUID(), expectedVersion: portfolio.version,
    command: { type: "review", benefitId: b.id, kind: "finance", decision: "approve", amount: 1, notes: "Approve cash after review." } }, "finance"),
    /Finance returned this benefit version/);
  assert.throws(() => applyVroPortfolio(portfolio, { id: randomUUID(), expectedVersion: portfolio.version,
    command: { type: "review", benefitId: b.id, kind: "finance", decision: "return", amount: 0, notes: "Return this version again." } }, "finance"),
    /Finance returned this benefit version/);
  assert.deepEqual(portfolio, beforeFinanceReplay, "A returned version cannot be re-reviewed or approved without a revised baseline.");
  assert.ok(vroRecommendations(portfolio).some(r => r.id.endsWith(":finance-return")));
  const state = createValueOperations(ALLIANZ_VRO_CONFIG_ID), skill = state.skills[0];
  const record = { configId: ALLIANZ_VRO_CONFIG_ID, caseId: "case-1", projectId: "project-1", ownerActorId: "owner",
    intake: { name: "Case one", skillBundle: [] } } as unknown as BusinessCaseLifecycle;
  state.attachments[record.caseId] = [skill.id];
  assert.equal(publishValueFinanceReviews(state, portfolio, [record]), true);
  assert.equal(state.notifications.length, 1);
  assert.equal(state.notifications[0].recipient, "owner"); assert.equal(state.notifications[0].sender, "finance");
  assert.equal(state.notifications[0].reviewId, null, "A ledger receipt must not link to a nonexistent inbox packet.");
  assert.equal(state.events.length, 1); assert.equal(state.events[0].aiStatus, "queued");
  assert.equal(publishValueFinanceReviews(state, portfolio, [record]), false);
  state.events[0].aiStatus = "failed";
  assert.equal(publishValueFinanceReviews(state, portfolio, [record]), false, "Refreshing must not retry failed paid analysis.");
  assert.equal(publishValueFinanceReviews(createValueOperations(ALLIANZ_VRO_CONFIG_ID), portfolio,
    [{ ...record, configId: "other-company" }]), false);
  assert.deepEqual(portfolio.reviews[0].snapshot.inputs, b.inputs);
});
