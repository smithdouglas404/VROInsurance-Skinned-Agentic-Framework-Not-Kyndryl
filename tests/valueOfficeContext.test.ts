import assert from "node:assert/strict";
import { test } from "node:test";
import { valueOfficeContext } from "../client/src/lib/valueOfficeContext";

test("intelligence follows dashboard query tabs, not only the pathname", () => {
  assert.equal(valueOfficeContext("/dashboard", "?tab=opportunities").name, "Opportunities");
  assert.equal(valueOfficeContext("/dashboard", "?tab=business-cases").name, "Investment Cases");
  assert.equal(valueOfficeContext("/dashboard", "?tab=kpi-tracking").name, "KPIs & Outcomes");
  assert.equal(valueOfficeContext("/dashboard/pmo").name, "PMO");
});
test("governance, human decisions, evidence and scenarios use distinct contexts", () => {
  for (const tab of ["inbox", "monitoring", "skills", "attribution", "reviews", "simulation"]) {
    const context = valueOfficeContext("/value-operations", `?tab=${tab}`);
    assert.equal(context.questions.length, 3);
    assert.ok(context.focus.length > 20);
  }
  assert.equal(valueOfficeContext("/value-operations", "?tab=inbox").name, "Human Decisions");
  assert.equal(valueOfficeContext("/product-management").name, "Projects");
  assert.equal(valueOfficeContext("/project/one").name, "Projects");
  assert.equal(valueOfficeContext("/dashboard", "?tab=unknown").name, "Portfolio");
  for (const [tab, name] of [
    ["portfolio", "Business Segments"], ["investments", "Investment Cases"], ["outcomes", "KPIs & Outcomes"],
    ["benefits", "Benefits"], ["evidence", "Evidence"], ["decisions", "Human Decisions"], ["governance", "Agent Oversight"],
  ]) assert.equal(valueOfficeContext("/value-office", `?tab=${tab}`).name, name);
});
