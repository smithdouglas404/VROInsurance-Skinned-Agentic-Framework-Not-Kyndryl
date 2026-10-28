import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ALLIANZ_VRO_CONFIG_ID, VroConflictError } from "../shared/vroAgent";
import { createVroPortfolio, parseVroPortfolio } from "../shared/vroPortfolio";
import { appendOpportunityGatekeeperRun } from "../server/vroPortfolioStore";
import { OPPORTUNITY_GATEKEEPER_OUTPUT_VERSION, opportunityGatekeeperRunSchema } from "../shared/opportunityGatekeeper";

const validOutput = () => ({
  schemaVersion: OPPORTUNITY_GATEKEEPER_OUTPUT_VERSION,
  authority: "advisory-only" as const,
  summary: "Pre-validation complete for the synthetic test opportunity.",
  requiredFieldStates: [
    { field: "opportunityTitle", state: "present", evidence: ["item:13402890028/title"] },
    { field: "basicDescription", state: "present", evidence: ["item:13402890028/desc"] },
    { field: "businessSegment", state: "unknown", evidence: ["item:13402890028/seg=Not sure yet"] },
    { field: "opportunityType", state: "present", evidence: ["item:13402890028/type"] },
  ],
  uncertainties: [],
  followUpQuestions: [],
  duplicateCandidates: [],
  strategicFit: { score: null, evidence: [], rationale: "Insufficient evidence to score strategic fit." },
});

const makeRecord = (id: string) => ({
  id,
  opportunityId: "13402890028",
  at: new Date().toISOString(),
  actor: "Editor",
  status: "completed" as const,
  schemaVersion: OPPORTUNITY_GATEKEEPER_OUTPUT_VERSION,
  output: validOutput(),
});

test("the run-record schema validates a well-formed advisory run", () => {
  assert.equal(opportunityGatekeeperRunSchema.safeParse(makeRecord(randomUUID())).success, true);
});

test("append records the run, bumps version, and logs an advisory event", () => {
  const base = createVroPortfolio();
  const rec = makeRecord(randomUUID());
  const s1 = appendOpportunityGatekeeperRun(base, base.version, rec, "Editor");
  assert.equal(s1.opportunityGatekeeperRuns.length, 1);
  assert.equal(s1.version, base.version + 1);
  assert.equal(s1.events[0].type, "opportunity_gatekeeper_run");
});

test("append is idempotent by record id — a replay writes nothing new", () => {
  const base = createVroPortfolio();
  const rec = makeRecord(randomUUID());
  const s1 = appendOpportunityGatekeeperRun(base, base.version, rec, "Editor");
  const s2 = appendOpportunityGatekeeperRun(s1, s1.version, rec, "Editor");
  assert.equal(s2.opportunityGatekeeperRuns.length, 1);
  assert.equal(s2.version, s1.version); // no second increment
});

test("a stale expectedVersion is rejected (no overwrite of newer edits)", () => {
  const base = createVroPortfolio();
  assert.throws(
    () => appendOpportunityGatekeeperRun(base, base.version + 5, makeRecord(randomUUID()), "Editor"),
    VroConflictError,
  );
});

test("existing workspaces without the gatekeeper-runs key still parse and default to []", () => {
  const state = createVroPortfolio() as Record<string, unknown>;
  delete state.opportunityGatekeeperRuns; // simulate a pre-existing persisted blob
  const parsed = parseVroPortfolio(state, ALLIANZ_VRO_CONFIG_ID);
  assert.deepEqual(parsed.opportunityGatekeeperRuns, []);
});

test("BOUNDARY: a record whose embedded output carries an approval field is rejected", () => {
  const rec = { ...makeRecord(randomUUID()), output: { ...validOutput(), decision: "approved" } };
  assert.equal(opportunityGatekeeperRunSchema.safeParse(rec).success, false);
});
