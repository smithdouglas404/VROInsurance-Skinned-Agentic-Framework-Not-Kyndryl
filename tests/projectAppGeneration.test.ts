import test from "node:test";
import assert from "node:assert/strict";
import { createV0AppClient, V0AppError } from "../server/v0AppClient";
import { activeProjectAppRun, projectAppBrief, projectAppEligibility, type ProjectAppGeneration } from "../shared/projectAppGeneration";
import type { BusinessCaseLifecycle } from "../shared/businessCaseLifecycle";
import { prepareProjectAppGeneration, projectAppHash, type GenerationStart } from "../server/projectAppGenerationPolicy";

function state(): BusinessCaseLifecycle {
  return {
    stage: "converted", revision: 3, version: 7, projectId: "project-1",
    intake: { name: "Service automation", problem: "Long service queues", intendedOutcome: "Reduce waiting",
      scope: "Routine service requests", documents: [{ url: "https://source.example/private", title: "Do not transmit" }],
      sponsor: "Do not transmit sponsor", investment: 123456789,
      measures: [{ kpi: "Service time", baseline: 10, target: 5, unit: "hours", period: "monthly",
        objective: "Better service", keyResult: "Reduce waiting" }] },
    projectApproval: { status: "draft", projectType: "use-case", bmadDraft: null },
  } as unknown as BusinessCaseLifecycle;
}
function client(responder: (url: string, init: RequestInit) => Response | Promise<Response>) {
  return createV0AppClient(() => "test-secret", ((url: string | URL | Request, init: RequestInit) =>
    responder(String(url), init)) as typeof fetch);
}
const json = (payload: unknown, status = 200) => new Response(JSON.stringify(payload), { status });

test("generation requires a converted use-case project and current saved requirements", () => {
  const current = state();
  assert.equal(projectAppEligibility(current), null);
  current.stage = "approved";
  assert.match(projectAppEligibility(current)!, /accepted Business Case/);
  current.stage = "converted";
  current.projectApproval!.projectType = "traditional";
  assert.match(projectAppEligibility(current)!, /Use Case/);
  current.projectApproval!.projectType = "use-case";
  current.projectApproval!.status = "rejected";
  assert.match(projectAppEligibility(current)!, /rejected/);
  current.projectApproval!.status = "draft";
  current.projectApproval!.bmadDraft = { sourceVersion: 2 } as any;
  assert.match(projectAppEligibility(current)!, /stale/);
});

test("brief includes saved requirements but excludes source attachments, financials and sponsor identity", () => {
  const current = state();
  const brief = projectAppBrief(current);
  assert.match(brief, /Service automation/);
  assert.match(brief, /baseline 10, target 5 hours/);
  assert.doesNotMatch(brief, /source\.example|123456789|Do not transmit/);
  assert.match(brief, /Do not.*publish\/deploy/);
  current.projectApproval!.bmadDraft = {
    brd: "Saved business requirements", trd: "Saved technical requirements", questionAnswers: [],
    assumptions: ["Capacity is unconfirmed"],
  } as any;
  const withBmad = projectAppBrief(current);
  assert.match(withBmad, /Saved business requirements/);
  assert.match(withBmad, /Saved technical requirements/);
  assert.match(withBmad, /Unapproved assumptions/);
});

test("v0 creates a private async generation with integrations and inherited credentials disabled", async () => {
  const api = client((url, init) => {
    assert.equal(url, "https://api.v0.dev/v2/chats/async");
    assert.equal(init.method, "POST");
    const body = JSON.parse(String(init.body));
    assert.equal(body.message, "Saved brief");
    assert.equal(body.privacy, "private");
    assert.deepEqual(body.metadata, { vroRequestId: "run-1" });
    assert.deepEqual(body.mcpServerIds, []);
    assert.deepEqual(body.credentialAccess, { sharedNpm: false, vercel: false, github: false });
    assert.equal("attachments" in body, false);
    return json({ chatId: "chat-1", messageId: "message-1" });
  });
  assert.deepEqual(await api.create("Saved brief", { vroRequestId: "run-1" }, "Use case"),
    { chatId: "chat-1", messageId: "message-1" });
});

test("subsequent generation updates the same v0 workspace", async () => {
  const api = client((url, init) => {
    assert.equal(url, "https://api.v0.dev/v2/chats/chat-1/messages/async");
    assert.equal(JSON.parse(String(init.body)).message, "Revised saved brief");
    return json({ messageId: "message-2" });
  });
  assert.deepEqual(await api.update("chat-1", "Revised saved brief"), { chatId: "chat-1", messageId: "message-2" });
});

for (const status of [401, 402, 403, 422, 429, 500]) {
  test(`v0 HTTP ${status} is explicit, sanitized and never automatically retried`, async () => {
    let calls = 0;
    const api = client(() => { calls++; return json({ error: "private-secret-provider-response" }, status); });
    await assert.rejects(() => api.create("brief", {}, "Use case"), (error: unknown) => {
      assert.ok(error instanceof V0AppError);
      assert.equal(error.status, status);
      assert.equal(error.uncertain, status >= 500);
      assert.doesNotMatch(error.message, /private-secret/);
      return true;
    });
    assert.equal(calls, 1);
  });
}

test("unconfirmed network writes require reconciliation rather than silent paid replay", async () => {
  const api = client(() => { throw new Error("network private token"); });
  await assert.rejects(() => api.create("brief", {}, "Use case"), (error: unknown) =>
    error instanceof V0AppError && error.uncertain && !error.message.includes("private token"));
});

test("missing key fails before any provider call", async () => {
  let calls = 0;
  const api = createV0AppClient(() => undefined, (async () => { calls++; return json({}); }) as typeof fetch);
  assert.equal(api.configured(), false);
  await assert.rejects(() => api.create("brief", {}, "Use case"), /API key/);
  assert.equal(calls, 0);
});

test("successful write without valid receipt is uncertain, not fabricated success", async () => {
  const api = client(() => json({ message: "created" }));
  await assert.rejects(() => api.create("brief", {}, "Use case"), (error: unknown) =>
    error instanceof V0AppError && error.uncertain);
});

test("status calls validate the returned chat and message identities", async () => {
  const api = client(() => json({ id: "wrong-message", chatId: "other-chat", finishReason: "stop" }));
  await assert.rejects(() => api.status("chat-1", "message-1"), /different generation/);
});

test("preview can be pending; credentials and non-HTTPS preview URLs are rejected", async () => {
  assert.equal(await client(() => json(null)).preview("chat-1"), null);
  assert.equal(await client(() => json({ error: "Preview not started" }, 404)).preview("chat-1"), null);
  for (const url of ["http://preview.example", "https://user:password@preview.example", "https://preview.example:8080"]) {
    await assert.rejects(() => client(() => json({ url, token: "server-only", expiresAt: "2026-10-30T00:00:00Z" })).preview("chat-1"), /unsafe preview/);
  }
});

test("terminal status is not treated as active generation", () => {
  for (const status of ["ready", "failed", "needs-review"] as const)
    assert.equal(activeProjectAppRun({ status } as ProjectAppGeneration), false);
  assert.equal(activeProjectAppRun({ status: "generating" } as ProjectAppGeneration), true);
});

function startBody(current: BusinessCaseLifecycle): GenerationStart {
  return { requestId: "new-request", expectedVersion: current.version,
    requirementsHash: projectAppHash(projectAppBrief(current)), sharingConfirmed: true };
}
test("claim preserves an immutable disclosure snapshot and reuses the same project workspace", () => {
  const current = state(), body = startBody(current);
  const earlier = { id: "old-request", status: "ready", chatId: "existing-chat" } as ProjectAppGeneration;
  const prepared = prepareProjectAppGeneration(current, [earlier], body, "owner", "2026-10-26T00:00:00Z");
  assert.equal(prepared.duplicate, false);
  assert.equal(prepared.run.projectId, "project-1");
  assert.equal(prepared.title, current.intake.name);
  assert.equal(prepared.previousChatId, "existing-chat");
  assert.equal(prepared.run.chatId, "existing-chat");
  assert.equal(prepared.run.requirementsSnapshot, projectAppBrief(current));
  assert.equal(prepared.run.actorId, "owner");
  assert.equal(prepared.run.requirementsHash, body.requirementsHash);
  assert.equal(current.version, 7, "generation must not advance approval gates");
});

test("same request ID returns the existing receipt without starting another generation", () => {
  const current = state(), body = startBody(current);
  const earlier = { id: body.requestId, status: "generating", chatId: "existing-chat" } as ProjectAppGeneration;
  const prepared = prepareProjectAppGeneration(current, [earlier], body, "owner", "later");
  assert.equal(prepared.duplicate, true);
  assert.equal(prepared.run, earlier);
});

test("material edits and stale disclosure hashes require new human confirmation", () => {
  const current = state(), body = startBody(current);
  assert.throws(() => prepareProjectAppGeneration(current, [], { ...body, expectedVersion: 6 }, "owner", "now"), /project changed/);
  current.intake.scope = "Changed approved scope";
  assert.throws(() => prepareProjectAppGeneration(current, [], body, "owner", "now"), /requirements changed/);
});

for (const status of ["queued", "generating", "needs-review"] as const) {
  test(`another ${status} request prevents a second paid generation`, () => {
    const current = state();
    assert.throws(() => prepareProjectAppGeneration(current,
      [{ id: "earlier", status } as ProjectAppGeneration], startBody(current), "owner", "now"), /earlier request/);
  });
}
