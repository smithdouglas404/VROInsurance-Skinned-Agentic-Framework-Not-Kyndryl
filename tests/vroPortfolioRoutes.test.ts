import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { createAccessPolicy } from "../server/accessPolicy";
import { registerVroPortfolioRoutes } from "../server/vroPortfolioRoutes";
import { appendVroSkillRun } from "../server/vroPortfolioStore";
import { ALLIANZ_VRO_CONFIG_ID as tenant } from "../shared/vroAgent";
import { VRO_ONTOLOGY_VERSION } from "../shared/vroOntology";
import { applyVroPortfolio, createVroPortfolio, vroRecommendations } from "../shared/vroPortfolio";

test("VRO portfolio API protects shared state, validates links, scopes AI and records versioned executions", async t => {
  let state = createVroPortfolio(), reads = 0, writes = 0, calls = 0, context = "", failAsk = false, failNative = false;
  let currentGraphFingerprint = "a".repeat(64);
  const resolveTenant = async (req: express.Request) => {
    const id = req.get("x-config-id");
    if (!id) throw new Error("A valid x-config-id tenant header is required");
    return id;
  };
  const policy = createAccessPolicy({ resolveTenant, platformRole: async () => null,
    tenantRole: async (id, cfg) => cfg === tenant && id === "editor" ? "editor" : cfg === tenant && id === "viewer" ? "viewer" : null });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const id = req.get("x-test-user");
    if (id) { (req as any).user = { claims: { sub: id }, expires_at: Date.now() / 1000 + 3600 }; (req as any).isAuthenticated = () => true; }
    next();
  });
  registerVroPortfolioRoutes(app, {
    resolveTenant, companyAllowed: async id => id === tenant, capabilities: req => policy.capabilities(req), writeGuard: policy.requireRoles("admin", "editor"),
    projects: async () => [{ id: "allianz-project", name: "Claims AI", status: "active", divisionId: null, divisionName: "Allianz P&C", valueStreamId: "stream", owner: "Claims owner", description: "Claims service automation" }],
    store: {
      load: async () => { reads++; return structuredClone(state); },
      command: async (_id, envelope, actor) => { writes++; state = applyVroPortfolio(state, envelope, actor); return structuredClone(state); },
      recordRun: async (_id, version, run, actor) => { writes++; state = appendVroSkillRun(state, version, run, actor); return structuredClone(state); },
    },
    nativeSkill: async () => { calls++; if (failNative) throw new Error("HTTP 405: native Skills execution is not supported"); return { output: "Skill read and validator invoked.", providerSkillId: "skill-test", providerVersionId: "pinned-v1" }; },
    skillGraphSnapshot: async () => ({
      fingerprint: currentGraphFingerprint,
      sourceGraph: { rootEntityId: "project-graph-root", entities: [], facts: [], relationships: [], truncated: false },
      ontologyVersions: ["2.0.0"],
      mappingVersions: ["monday-map-v4"],
    }),
    ask: async (input, question) => { if (failAsk) throw new Error("provider unavailable"); context = input; return `Answer for: ${question}`; },
  });
  const server = createServer(app);
  await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
  t.after(() => new Promise<void>((r, j) => server.close(e => e ? j(e) : r())));
  const base = `http://127.0.0.1:${(server.address() as import("node:net").AddressInfo).port}/api/vro-portfolio`;
  const headers = (user?: string, id = tenant) => ({ "Content-Type": "application/json", "x-config-id": id, ...(user ? { "x-test-user": user } : {}) });
  const post = (path: string, body: unknown, user?: string, id = tenant) => fetch(base + path, { method: "POST", headers: headers(user, id), body: JSON.stringify(body) });
  const getRuns = (query = "", user = "editor", id = tenant) => fetch(`${base}/skills/runs${query}`, { headers: headers(user, id) });
  const envelope = () => ({ id: randomUUID(), expectedVersion: state.version, command: { type: "adopt_benefit", benefitId: "policy-amendment", projectId: "allianz-project" } });
  await t.test("missing and foreign scopes are rejected before storage access", async () => {
    assert.equal((await fetch(base)).status, 400);
    assert.equal((await fetch(base, { headers: headers(undefined, "nextera") })).status, 403);
    assert.equal(reads, 0);
  });
  await t.test("public demo reads and writes never disclose or mutate shared data", async () => {
    const response = await (await fetch(base, { headers: headers() })).json();
    assert.equal(response.canPersist, false); assert.equal(reads, 0);
    for (const [user, expected] of [[undefined, 401], ["viewer", 403], ["outsider", 403]] as const)
      assert.equal((await post("/commands", envelope(), user)).status, expected);
    assert.equal(writes, 0);
  });
  await t.test("foreign project links cannot be adopted; valid writes persist with actor and immutable snapshots", async () => {
    const foreign = envelope(); foreign.command.projectId = "nextera-project";
    assert.equal((await post("/commands", foreign, "editor")).status, 403);
    const response = await post("/commands", envelope(), "editor");
    assert.equal(response.status, 200);
    assert.equal((await response.json()).state.events[0].actor, "editor");
    const viewer = await (await fetch(base, { headers: headers("viewer") })).json();
    assert.equal(viewer.state.benefits[0].adopted, true); assert.equal(viewer.canPersist, false);
    const visitor = await (await fetch(base, { headers: headers() })).json();
    assert.equal(visitor.state.benefits[0].adopted, false);
  });
  await t.test("application validators do not claim native Claude execution; native pinned results replay without a second provider call", async () => {
    const runBody = () => ({ id: randomUUID(), expectedVersion: state.version, versionId: "policy-review:1", benefitId: "policy-amendment", mode: "validate" });
    const validated = await post("/skills/run", runBody(), "editor");
    assert.equal(validated.status, 200);
    const validatedState = (await validated.json()).state;
    assert.equal(validatedState.skillRuns[0].runtime, "application-validation");
    const savedRun = validatedState.skillRuns[0];
    assert.equal(savedRun.snapshot.configId, tenant);
    assert.equal(savedRun.snapshot.actorId, "editor");
    assert.equal(savedRun.snapshot.agentId, "allianz-vro-agent");
    assert.equal(savedRun.snapshot.skillVersionId, savedRun.skillVersionId);
    assert.equal(savedRun.snapshot.inputFingerprint, savedRun.input.fingerprint);
    assert.equal(savedRun.snapshot.input.fingerprint, savedRun.snapshot.inputFingerprint);
    assert.deepEqual(savedRun.snapshot.result.findings, savedRun.findings);
    assert.equal(savedRun.snapshot.result.recommendations[0].benefitId, savedRun.benefitId);
    assert.equal(savedRun.snapshot.ontologyVersion, VRO_ONTOLOGY_VERSION);
    assert.equal(savedRun.snapshot.mappingVersion, "monday-map-v4");
    assert.ok(savedRun.snapshot.effectiveAsOf);
    assert.ok(savedRun.snapshot.recordedAsOf);
    assert.equal(savedRun.snapshot.sourceRevision.graphFingerprint, currentGraphFingerprint);
    assert.deepEqual(savedRun.snapshot.sourceRevision.mappingVersions, ["monday-map-v4"]);
    assert.equal(savedRun.snapshot.input.sourceGraphSnapshot.sourceGraph.rootEntityId, "project-graph-root");
    assert.equal(savedRun.snapshot.result.authority, "advisory-only");
    assert.equal((await getRuns("?recordedAsOf=2000-01-01T00%3A00%3A00Z")).status, 200);
    assert.equal((await (await getRuns("?recordedAsOf=2000-01-01T00%3A00%3A00Z")).json()).runs.length, 0);
    const asOf = await (await getRuns(`?recordedAsOf=${encodeURIComponent(savedRun.snapshot.recordedAt)}`)).json();
    assert.ok(asOf.runs.some((run: any) => run.id === savedRun.id));
    assert.equal(asOf.runs.find((run: any) => run.id === savedRun.id).freshness.status, "fresh");
    assert.equal((await getRuns("", "editor", "nextera")).status, 403, "Run snapshots are tenant-scoped.");
    assert.equal(calls, 0);
    for (let i = 0; i < 2; i++) {
      const native = await post("/skills/run", { ...runBody(), mode: "claude" }, "editor");
      assert.equal(native.status, 200);
      const nativeRun = (await native.json()).state.skillRuns[0];
      assert.equal(nativeRun.providerVersionId, "pinned-v1");
      assert.equal(nativeRun.snapshot.result.modelId, "claude-sonnet-4-5");
      assert.equal(nativeRun.snapshot.result.providerVersionId, "pinned-v1");
    }
    assert.equal(calls, 1);
    const stale = await post("/skills/run", { ...runBody(), expectedVersion: 1 }, "editor");
    assert.equal(stale.status, 409);
    failNative = true;
    const failedBody = { ...runBody(), mode: "claude", sample: { policy: "AZ-PROP-60218", location: "Berlin", requestedCover: "Property",
      currentSumInsured: 5_000_000, requestedSumInsured: 8_000_000, effectiveDate: "2026-11-01", reason: "Verify the unsupported provider result" } };
    const providerFailure = await post("/skills/run", failedBody, "editor");
    failNative = false;
    assert.equal(providerFailure.status, 200);
    const failureRun = (await providerFailure.json()).state.skillRuns.find((run: any) => run.id === failedBody.id);
    assert.equal(failureRun.runtime, "claude-native");
    assert.equal(failureRun.status, "failed");
    assert.match(failureRun.error, /HTTP 405/);
    assert.equal((await fetch(base, { headers: headers("editor") })).status, 200, "A blocked native run must not disable ordinary VRO reads.");

    const immutableSnapshot = structuredClone(state.skillRuns.find(run => run.id === savedRun.id)!.snapshot);
    const sourceChange = await post("/commands", { id: randomUUID(), expectedVersion: state.version, command: {
      type: "save_action", action: { ...state.actions.find(action => action.id === "wfm-reset")!, status: "done",
        evidence: "Source correction confirms the roster reset was completed.", cause: "Late source correction" },
    } }, "editor");
    assert.equal(sourceChange.status, 200);
    const afterCorrection = await (await getRuns()).json();
    const correctedRun = afterCorrection.runs.find((run: any) => run.id === savedRun.id);
    assert.equal(correctedRun.freshness.status, "stale");
    assert.ok(correctedRun.freshness.reasons.includes("source-input-changed"));
    currentGraphFingerprint = "b".repeat(64);
    const graphCorrected = await (await getRuns()).json();
    const graphStaleRun = graphCorrected.runs.find((run: any) => run.id === savedRun.id);
    assert.equal(graphStaleRun.freshness.status, "stale");
    assert.ok(graphStaleRun.freshness.reasons.includes("source-graph-changed"));
    const dashboardStateResponse = await fetch(base, { headers: headers("editor") });
    const dashboardState = await dashboardStateResponse.json();
    const staleGraphRecommendation = vroRecommendations(dashboardState.state).find(item =>
      item.stale && item.staleReasons?.includes("source-graph-changed"));
    assert.ok(staleGraphRecommendation, "Dashboard state marks graph-dependent skill results stale before they can be accepted.");
    assert.ok(vroRecommendations(state).some(recommendation => recommendation.stale === true &&
      recommendation.id.includes(savedRun.id)), "Changed inputs surface prior findings as explicitly stale recommendations.");
    assert.deepEqual(state.skillRuns.find(run => run.id === savedRun.id)!.snapshot, immutableSnapshot,
      "Late source corrections append evidence and never rewrite the prior run snapshot.");
    const historicalRun = await (await getRuns(`?recordedAsOf=${encodeURIComponent(savedRun.snapshot.recordedAt)}`)).json();
    assert.deepEqual(historicalRun.runs.find((run: any) => run.id === savedRun.id).snapshot, immutableSnapshot);

    const draftSkill = await post("/commands", { id: randomUUID(), expectedVersion: state.version, command: {
      type: "draft_skill", skill: "policy-review",
      instructions: "Review policy exposure changes using the saved request and require underwriting where configured.",
      requirement: "BRD-POL-01: Coverage increases require underwriting review before issue.",
      controlId: "POL-EXPOSURE-01", threshold: 4_000_000,
    } }, "editor");
    assert.equal(draftSkill.status, 200);
    const revision = state.skills.find(skill => skill.id === "policy-review:2")!;
    const revisedRunBody = { id: randomUUID(), expectedVersion: state.version, versionId: revision.id,
      benefitId: "policy-amendment", mode: "validate" };
    assert.equal((await post("/skills/run", revisedRunBody, "editor")).status, 200);
    assert.equal((await post("/commands", { id: randomUUID(), expectedVersion: state.version, command: {
      type: "activate_skill", versionId: revision.id,
    } }, "editor")).status, 200);
    const gatekeeperDraft = await post("/commands", { id: randomUUID(), expectedVersion: state.version, command: {
      type: "draft_skill", skill: "opportunity-gatekeeper",
      instructions: "Assess submitted opportunity fields using only source evidence and keep all decisions with a human.",
      requirement: "INN-403: Opportunity pre-validation remains advisory.",
      controlId: "OPPORTUNITY-PREVALIDATION-01", threshold: 0,
    } }, "editor");
    assert.equal(gatekeeperDraft.status, 200);
    const gatekeeper = state.skills.find(skill => skill.skill === "opportunity-gatekeeper")!;
    const invalidBenefitRun = await post("/skills/run", { id: randomUUID(), expectedVersion: state.version,
      versionId: gatekeeper.id, benefitId: "policy-amendment", mode: "validate" }, "editor");
    assert.equal(invalidBenefitRun.status, 400);
    assert.match((await invalidBenefitRun.json()).error, /cannot run against a benefit record/i);
    const afterSkillChange = await (await getRuns()).json();
    const staleByRule = afterSkillChange.runs.find((run: any) => run.id === savedRun.id);
    assert.ok(staleByRule.freshness.reasons.includes("active-skill-version-changed"));
    assert.deepEqual(state.skillRuns.find(run => run.id === savedRun.id)!.snapshot, immutableSnapshot);
  });
  await t.test("anonymous validator tests remain device-local and foreign snapshot IDs are rejected", async () => {
    const before = writes, local = createVroPortfolio();
    const body = { id: randomUUID(), expectedVersion: 1, versionId: "benefit-assurance:1", benefitId: "policy-amendment", mode: "validate", state: local };
    const response = await post("/skills/run", body);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).state.skillRuns[0].runtime, "application-validation");
    assert.equal(writes, before);
    assert.equal((await post("/skills/run", { ...body, state: { ...local, configId: "nextera" } })).status, 400);
  });
  await t.test("Ask VRO is scoped to the selected projects and rejects foreign project scope", async () => {
    assert.equal((await post("/ask", { question: "What actions matter?", projectIds: ["foreign"] })).status, 403);
    const response = await post("/ask", { question: "What actions matter?", projectIds: ["allianz-project"] }, "editor");
    assert.equal(response.status, 200);
    const answer = await response.json();
    assert.ok(answer.answer.includes("What actions"));
    assert.ok(answer.references.some((r: any) => r.href === "/project/allianz-project"));
    const data = JSON.parse(context);
    assert.equal(data.projects[0].id, "allianz-project");
    assert.equal(data.benefits[0].projectId, "allianz-project");
    assert.equal(data.totals, undefined);
    failAsk = true;
    const failed = await post("/ask", { question: "What actions matter?", projectIds: ["allianz-project"] }, "editor");
    failAsk = false;
    assert.equal(failed.status, 502);
    assert.match((await failed.json()).error, /configured Claude provider could not answer/i);
  });
  await t.test("scenario AI receives material event context without writing operating records", async () => {
    const beforeWrites = writes;
    const simulation = { seed: 2026, eventId: "event-1", projectId: "allianz-project",
      metric: "Outcome achievement", unit: "%", before: 75, after: 62, current: 62, decision: "pending",
      inputs: { automationRatePct: 82, cashConversionRatePct: 70, scenarioContributionEuros: 240000 } };
    const body = { question: "Explain this scenario change", projectIds: ["allianz-project"], simulation };
    assert.equal((await post("/ask", body)).status, 200);
    const supplied = JSON.parse(context).isolatedScenario;
    assert.equal(supplied.before, 75); assert.equal(supplied.after, 62);
    assert.equal(supplied.inputs.automationRatePct, 82);
    assert.equal(supplied.inputs.cashConversionRatePct, 70);
    assert.equal(supplied.inputs.scenarioContributionEuros, 240000);
    assert.match(supplied.scope, /Isolated what-if/);
    assert.equal(writes, beforeWrites);
    assert.equal((await post("/ask", { ...body, simulation: { ...simulation, projectId: "foreign" } })).status, 403);
    assert.equal((await post("/ask", { ...body, simulation: { ...simulation, after: 74 } })).status, 400);
    assert.equal(writes, beforeWrites);
  });
});
