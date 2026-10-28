import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import {
  buildVroSkillInput,
  createVroPortfolio,
  defaultPropertySample,
  validateVroSkill,
  vroSkillRuleFingerprint,
  vroSkillRunFreshness,
  vroSkillRunRecommendations,
  type VroPortfolioState,
  type VroSkillRun,
} from "../shared/vroPortfolio";
import { ALLIANZ_VRO_CONFIG_ID } from "../shared/vroAgent";
import { VRO_ONTOLOGY_VERSION } from "../shared/vroOntology";

// Build a completed skill-run with a full version-pinned snapshot, mirroring the
// real record path. Pure — no DB. `graphFingerprint`/`ontologyVersion` are the
// pinned source versions; vary them to simulate a later source change.
function completedRun(
  state: VroPortfolioState,
  opts: { graphFingerprint?: string; ontologyVersion?: string | null } = {},
): VroSkillRun {
  const skill = state.skills.find(s => s.skill === "benefit-assurance")!;
  const input = buildVroSkillInput(state, skill, "policy-amendment", defaultPropertySample);
  const inputFingerprint = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const skillFingerprint = createHash("sha256").update(vroSkillRuleFingerprint(skill)).digest("hex");
  const findings = validateVroSkill(state, skill, "policy-amendment");
  const at = new Date().toISOString();
  const savedInput = { ...input, fingerprint: inputFingerprint };
  return {
    id: randomUUID(), skillVersionId: skill.id, benefitId: "policy-amendment", at,
    status: "completed", runtime: "application-validation", input: savedInput, findings,
    output: "Versioned validator completed.",
    snapshot: {
      configId: ALLIANZ_VRO_CONFIG_ID, actorId: "reviewer", agentId: "allianz-vro-agent", skillVersionId: skill.id,
      skillFingerprint, inputFingerprint,
      dependenciesFingerprint: createHash("sha256").update(JSON.stringify({ skillFingerprint, inputFingerprint })).digest("hex"),
      sourceRevision: {
        portfolioVersion: state.version, benefitVersion: state.benefits[0].version,
        ...(opts.graphFingerprint ? { graphFingerprint: opts.graphFingerprint } : {}),
      },
      effectiveAsOf: null, recordedAt: at,
      ontologyVersion: opts.ontologyVersion === undefined ? VRO_ONTOLOGY_VERSION : opts.ontologyVersion,
      mappingVersion: null,
      skill: structuredClone(skill), input: savedInput,
      result: {
        authority: "advisory-only", status: "completed", runtime: "application-validation", findings,
        recommendations: vroSkillRunRecommendations(state.benefits[0], skill, findings),
        output: "Versioned validator completed.",
      },
    },
  };
}

test("a run with no execution snapshot is unknown, not silently fresh", () => {
  const state = createVroPortfolio();
  const run = { ...completedRun(state), snapshot: undefined } as VroSkillRun;
  assert.deepEqual(vroSkillRunFreshness(state, run), { status: "unknown", reasons: [] });
});

test("an unchanged pinned run reads fresh", () => {
  const state = createVroPortfolio();
  const run = completedRun(state, { graphFingerprint: "graph-v1" });
  assert.deepEqual(vroSkillRunFreshness(state, run, "graph-v1"), { status: "fresh", reasons: [] });
});

test("a later source-graph change flags the recommendation stale", () => {
  const state = createVroPortfolio();
  const run = completedRun(state, { graphFingerprint: "graph-v1" });
  const result = vroSkillRunFreshness(state, run, "graph-v2");
  assert.equal(result.status, "stale");
  assert.ok(result.reasons.includes("source-graph-changed"));
});

test("an ontology-version change flags the recommendation stale", () => {
  const state = createVroPortfolio();
  const run = completedRun(state, { ontologyVersion: "ontology-v0" });
  const result = vroSkillRunFreshness(state, run);
  assert.equal(result.status, "stale");
  assert.ok(result.reasons.includes("ontology-version-changed"));
});

test("a changed source input flags the recommendation stale", () => {
  const state = createVroPortfolio();
  const run = completedRun(state);
  const changed = structuredClone(state);
  changed.benefits[0].inputs = { ...changed.benefits[0].inputs, implementationCost: 1_250_000 };
  const result = vroSkillRunFreshness(changed, run);
  assert.equal(result.status, "stale");
  assert.ok(result.reasons.includes("source-input-changed"));
});

test("flagging stale does not rewrite the evidence the earlier recommendation used", () => {
  const state = createVroPortfolio();
  const run = completedRun(state, { graphFingerprint: "graph-v1" });
  const recordedRecommendations = structuredClone(run.snapshot!.result.recommendations);
  const recordedFindings = structuredClone(run.snapshot!.result.findings);
  vroSkillRunFreshness(state, run, "graph-v2"); // compute staleness
  // The recorded snapshot is immutable: freshness is a read-time overlay.
  assert.deepEqual(run.snapshot!.result.recommendations, recordedRecommendations);
  assert.deepEqual(run.snapshot!.result.findings, recordedFindings);
});
