import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer as createNetServer } from "node:net";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import express, { type Express } from "express";
import session from "express-session";
import passport from "passport";
import { Router } from "express";
import { createServer as createViteServer, type ViteDevServer } from "vite";
import WebSocket from "ws";
import { and, eq } from "drizzle-orm";
import { db, pool } from "../server/db";
import { mnaRouter } from "../server/mnaRoutes";
import { registerMnaFinanceApprovalRoutes } from "../server/mnaFinanceApprovalRoutes";
import {
  users, tenantUserRoles, whiteLabelConfigs, mnaDeals, mnaWorkstreams, mnaValueEntries,
  mnaEvidenceSources, mnaFinancePolicies, mnaFinanceReviewers, mnaValueDecisions,
  mnaAuditEvents,
} from "../shared/schema";

const canUseDatabase = Boolean(process.env.DATABASE_URL);
const chromiumPath = "/repl/tools/bin/chromium";

type RuleFixture = {
  id: string; ruleKey: string; version: number; name: string; instructions: string;
  autonomyMode: "hitl" | "hootl"; status: "draft" | "active" | "superseded";
  changeNote: string | null; activatedAt: string | null; createdAt: string;
};
type InboxFixture = {
  id: string; dealId: string; dealName: string; actionType: string; status: string;
  executionMode: "hitl" | "hootl"; title: string; rationale: string; createdAt: string;
  payload: Record<string, unknown>;
};

async function startFixtureApp(configId: string, dealId: string, userIds: { admin: string; submitter: string; reviewer: string }) {
  const app: Express = express();
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  const vite = await createViteServer({
    configFile: new URL("../vite.config.ts", import.meta.url).pathname,
    server: { middlewareMode: true, hmr: { server }, allowedHosts: true },
    appType: "custom",
  });
  const rules: RuleFixture[] = [
    { id: "fixture-policy-v2", ruleKey: "browser-provenance", version: 2, name: "Fixture policy v2",
      instructions: "Review evidence with current integration status.", autonomyMode: "hitl", status: "active",
      changeNote: "Second policy revision.", activatedAt: "2026-10-14T11:00:00Z", createdAt: "2026-10-14T10:00:00Z" },
    { id: "fixture-policy-v1", ruleKey: "browser-provenance", version: 1, name: "Fixture policy v1",
      instructions: "Review evidence before recommending status changes.", autonomyMode: "hitl", status: "superseded",
      changeNote: "Initial policy.", activatedAt: "2026-10-14T09:00:00Z", createdAt: "2026-10-14T08:00:00Z" },
  ];
  const inbox: InboxFixture[] = [
    { id: "hitl-approve", dealId, dealName: "Browser review fixture", actionType: "update_workstream_status",
      status: "pending", executionMode: "hitl", title: "Approve fixture status update",
      rationale: "Human review should apply the proposed status.", createdAt: "2026-10-14T12:00:00Z",
      payload: { targetId: "ws-hitl-approve", proposedStatus: "blocked" } },
    { id: "hitl-reject", dealId, dealName: "Browser review fixture", actionType: "update_workstream_status",
      status: "pending", executionMode: "hitl", title: "Reject fixture status update",
      rationale: "Human review should reject the proposed status.", createdAt: "2026-10-14T12:01:00Z",
      payload: { targetId: "ws-hitl-reject", proposedStatus: "blocked" } },
    { id: "hootl-undo", dealId, dealName: "Browser review fixture", actionType: "update_workstream_status",
      status: "auto_applied_pending_review", executionMode: "hootl", title: "Undo unchanged HOOTL status",
      rationale: "The target still has the state written by the agent.", createdAt: "2026-10-14T12:02:00Z",
      payload: { targetId: "ws-unchanged", proposedStatus: "blocked" } },
    { id: "hootl-stale", dealId, dealName: "Browser review fixture", actionType: "update_workstream_status",
      status: "auto_applied_pending_review", executionMode: "hootl", title: "Undo stale HOOTL status",
      rationale: "The target changed after the agent action.", createdAt: "2026-10-14T12:03:00Z",
      payload: { targetId: "ws-changed", proposedStatus: "blocked" } },
  ];
  const response = (res: express.Response, status: number, body: unknown) => res.status(status).json(body);

  app.use(express.json());
  app.set("trust proxy", 1);
  app.use(session({
    secret: randomUUID(),
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, secure: false, sameSite: "lax" },
  }));
  passport.serializeUser((user: Express.User, done) => done(null, user));
  passport.deserializeUser((user: Express.User, done) => done(null, user));
  app.use(passport.initialize());
  app.use(passport.session());

  // This route only exists in this isolated test server. It maps named fixture
  // roles to server-owned accounts and uses Passport to issue a normal session;
  // the browser cannot submit an arbitrary reviewer ID or display name.
  const roleActors = {
    admin: { claims: { sub: userIds.admin }, expires_at: Date.now() / 1000 + 3600 },
    submitter: { claims: { sub: userIds.submitter }, expires_at: Date.now() / 1000 + 3600 },
    reviewer: { claims: { sub: userIds.reviewer }, expires_at: Date.now() / 1000 + 3600 },
  };
  app.post("/__test/session/:role", (req, res, next) => {
    const actor = roleActors[req.params.role as keyof typeof roleActors];
    if (!actor) return response(res, 404, { error: "Unknown fixture role." });
    req.logIn(actor as Express.User, (error) => {
      if (error) return next(error);
      req.session.save((saveError) => saveError ? next(saveError) : response(res, 200, { authenticated: true }));
    });
  });

  app.get("/api/white-label/config/:id", (req, res) => {
    if (req.params.id !== configId) return response(res, 404, { error: "Fixture tenant not found." });
    response(res, 200, { id: configId, companyName: "M&A Browser Fixture", currency: "USD", status: "active", appliedAt: new Date().toISOString() });
  });
  app.get("/api/auth/user", (_req, res) => response(res, 200, null));

  // Explicit non-billable test boundary: agent rules/inbox are deterministic
  // API fixtures. The browser journey tests the shipped React request wiring,
  // while database review semantics are covered by the M&A database tests.
  app.get("/api/mna/agent/rules", (_req, res) => response(res, 200, rules));
  app.post("/api/mna/agent/rules", (req, res) => {
    const body = req.body ?? {};
    const previous = rules.filter((rule) => rule.ruleKey === body.ruleKey).sort((a, b) => b.version - a.version)[0];
    const rule: RuleFixture = {
      id: randomUUID(), ruleKey: body.ruleKey, version: (previous?.version ?? 0) + 1,
      name: body.name, instructions: body.instructions, autonomyMode: body.autonomyMode,
      status: body.activate ? "active" : "draft", changeNote: body.changeNote || null,
      activatedAt: body.activate ? new Date().toISOString() : null, createdAt: new Date().toISOString(),
    };
    if (rule.status === "active") rules.filter((item) => item.ruleKey === rule.ruleKey && item.status === "active")
      .forEach((item) => { item.status = "superseded"; });
    rules.unshift(rule);
    response(res, 201, rule);
  });
  app.post("/api/mna/agent/rules/:ruleId/activate", (req, res) => {
    const rule = rules.find((item) => item.id === req.params.ruleId);
    if (!rule) return response(res, 404, { error: "M&A agent rule version not found." });
    rules.filter((item) => item.ruleKey === rule.ruleKey && item.status === "active")
      .forEach((item) => { item.status = "superseded"; });
    rule.status = "active"; rule.activatedAt = new Date().toISOString();
    response(res, 200, rule);
  });
  app.get("/api/mna/agent/inbox", (_req, res) => response(res, 200, inbox));
  app.get("/api/mna/deals/:requestedDealId/agent", (req, res) => {
    if (req.params.requestedDealId !== dealId) return response(res, 404, { error: "Deal not found." });
    const source = rules.find((rule) => rule.id === "fixture-policy-v1")!;
    const active = rules.find((rule) => rule.ruleKey === source.ruleKey && rule.status === "active");
    response(res, 200, {
      insights: [
        { id: "historical-recommendation", runId: "historical-run", kind: "recommendation", severity: "medium",
          title: "Historical policy recommendation", body: "Review the saved integration evidence.",
          evidence: [], ruleProvenance: { status: "available", source, active,
            activeState: active?.id === source.id ? "current" : active ? "different" : "inactive" } },
        { id: "unavailable-recommendation", runId: "legacy-run", kind: "recommendation", severity: "low",
          title: "Legacy recommendation", body: "Review the older recommendation.",
          evidence: [], ruleProvenance: { status: "unavailable" } },
      ],
      runs: [{ id: "historical-run", status: "completed", summary: "Review the original recommendation." }],
      questions: [],
      activeRules: rules.filter((rule) => rule.status === "active"),
    });
  });
  app.post("/api/mna/agent/inbox/:itemId/decision", (req, res) => {
    const item = inbox.find((entry) => entry.id === req.params.itemId);
    if (!item) return response(res, 404, { error: "Inbox item not found." });
    if (item.id === "hootl-stale" && req.body?.decision === "undo") {
      return response(res, 409, { error: "This workstream changed after the agent action; it cannot be safely undone." });
    }
    const decisions: Record<string, string> = { approve: "approved", reject: "rejected", undo: "reverted", acknowledge: "acknowledged" };
    const next = decisions[req.body?.decision];
    if (!next) return response(res, 400, { error: "Invalid fixture decision." });
    item.status = next;
    response(res, 200, item);
  });

  app.use(mnaRouter);
  const financeRouter = Router();
  registerMnaFinanceApprovalRoutes(financeRouter, async () => undefined);
  app.use(financeRouter);
  app.use("/api", (_req, res) => response(res, 200, []));
  app.get("/mna-review-browser.html", async (req, res, next) => {
    try {
      const html = await readFile(new URL("../client/mna-review-browser.html", import.meta.url), "utf8");
      res.type("html").send(await vite.transformIndexHtml(req.originalUrl, html));
    } catch (error) { next(error); }
  });
  app.use(vite.middlewares);
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not start M&A browser fixture server.");
  return {
    base: `http://127.0.0.1:${address.port}`,
    server,
    vite,
    rules,
    inbox,
  };
}

test("M&A review journeys work in Chromium with real finance sessions", { skip: !canUseDatabase, timeout: 180_000 }, async (t) => {
  const configId = randomUUID(), dealId = randomUUID(), workstreamId = randomUUID();
  const valueId = randomUUID(), sourceId = randomUUID();
  const ids = { admin: randomUUID(), submitter: randomUUID(), reviewer: randomUUID() };
  const fixture = await startFixtureApp(configId, dealId, ids);
  const profile = `/tmp/mna-review-browser-${randomUUID()}`;
  const portProbe = createNetServer();
  portProbe.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => portProbe.once("listening", () => resolve()));
  const debuggerPort = (portProbe.address() as import("node:net").AddressInfo).port;
  await new Promise<void>((resolve) => portProbe.close(() => resolve()));
  const chrome: ChildProcess = spawn(chromiumPath, [
    "--headless", "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu",
    `--remote-debugging-port=${debuggerPort}`, `--user-data-dir=${profile}`, "about:blank",
  ], { stdio: "ignore" });
  let ws: WebSocket | undefined;
  const pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void; timer: NodeJS.Timeout }>();
  const browserErrors: string[] = [];
  const apiFailures: string[] = [];
  let sequence = 0;

  async function call(method: string, params: Record<string, unknown> = {}) {
    return new Promise<any>((resolve, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Chromium timed out: ${method}`)); }, 20_000);
      pending.set(id, { resolve, reject, timer });
      ws!.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression: string) {
    const result = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  }
  async function waitFor(expression: string, timeout = 25_000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (await evaluate(expression)) return;
      await delay(200);
    }
    const snapshot = await evaluate("({url:location.href, text:document.body?.innerText?.slice(-3000)})");
    throw new Error(`Browser condition timed out: ${expression}; page=${JSON.stringify(snapshot)}; errors=${JSON.stringify(browserErrors)}; api=${JSON.stringify(apiFailures)}`);
  }
  async function clickText(selector: string, text: string, within?: string) {
    const clicked = await evaluate(`(() => {
      const root = ${within ? `Array.from(document.querySelectorAll("article")).find(e=>e.innerText.includes(${JSON.stringify(within)}))` : "document"};
      const e = Array.from((root || document).querySelectorAll(${JSON.stringify(selector)})).find(x=>x.textContent?.includes(${JSON.stringify(text)}));
      if (!e) return false;
      e.scrollIntoView({block:"center",behavior:"instant"});
      e.click(); return true;
    })()`);
    t.diagnostic(`Browser clicked "${text}": ${clicked}`);
    if (!clicked) {
      const snapshot = await evaluate("({url:location.href, buttons:Array.from(document.querySelectorAll('button')).map(e=>e.innerText.trim()).filter(Boolean), text:document.body.innerText.slice(0,1200)})");
      t.diagnostic(`Missing click target snapshot: ${JSON.stringify(snapshot)}`);
      throw new Error(`Missing clickable "${text}": ${JSON.stringify(snapshot)}`);
    }
  }
  async function fillLabel(label: string, value: string) {
    const result = await evaluate(`(() => {
      const e = Array.from(document.querySelectorAll("label")).find(x=>x.innerText.includes(${JSON.stringify(label)}));
      const input = e?.querySelector("input,textarea");
      if (!input) return false;
      input.focus();
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")?.set;
      if (!setter) return false;
      setter.call(input, ${JSON.stringify(value)});
      input.dispatchEvent(new Event("input", {bubbles:true}));
      input.dispatchEvent(new Event("change", {bubbles:true}));
      return true;
    })()`);
    assert.ok(result, `Could not focus field "${label}"`);
  }
  async function setSelect(label: string, value: string) {
    const ok = await evaluate(`(() => {
      const e=Array.from(document.querySelectorAll("label")).find(x=>x.innerText.includes(${JSON.stringify(label)}));
      const s=Array.from(document.querySelectorAll("select")).find(x=>x.getAttribute("aria-label")===${JSON.stringify(label)}) || e?.querySelector("select");
      if(!s) return false;
      s.focus();
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
      if (!setter) return false;
      setter.call(s, ${JSON.stringify(value)});
      s.dispatchEvent(new Event("input", {bubbles:true}));
      s.dispatchEvent(new Event("change", {bubbles:true}));
      return true;
    })()`);
    assert.ok(ok, `Could not focus select "${label}"`);
  }

  try {
    // Keep test tenants out of active-company resolution even if the test
    // process is interrupted before teardown.
    await db.insert(whiteLabelConfigs).values({ id: configId, companyName: `wl-int-mna-browser-${configId}`, status: "draft", appliedAt: null });
    await db.insert(users).values([
      { id: ids.admin, firstName: "Fixture", lastName: "Admin", email: `fixture-admin-${ids.admin}@example.test` },
      { id: ids.submitter, firstName: "Fixture", lastName: "Submitter", email: `fixture-submitter-${ids.submitter}@example.test` },
      { id: ids.reviewer, firstName: "Fixture", lastName: "Reviewer", email: `fixture-reviewer-${ids.reviewer}@example.test` },
    ]);
    await db.insert(tenantUserRoles).values([
      { configId, userId: ids.admin, role: "admin" },
      { configId, userId: ids.submitter, role: "editor" },
      { configId, userId: ids.reviewer, role: "viewer" },
    ]);
    await db.insert(mnaDeals).values({
      id: dealId, configId, name: "Browser review fixture", acquirer: "Fixture Buyer", target: "Fixture Seller",
      stage: "integration", status: "active", currency: "USD", dealValue: "1000000", synergyTarget: "100000",
      dataClassification: "modeled_demo",
    });
    await db.insert(mnaWorkstreams).values({
      id: workstreamId, configId, dealId, name: "Finance integration", owner: "Fixture Owner", status: "in_progress", progress: 25,
    });
    await db.insert(mnaEvidenceSources).values({
      id: sourceId, configId, dealId, filename: "fixture-finance.csv", mimeType: "text/csv",
      extractedText: "ledger_reference,amount\nFIXTURE-GL-1,125.00", dataClassification: "modeled_demo",
    });
    await db.insert(mnaValueEntries).values({
      id: valueId, configId, dealId, entryType: "realized_savings", amount: "125.00", currency: "USD",
      verificationStatus: "pending", evidenceSourceId: sourceId, evidenceNote: "Controlled browser test evidence.",
      ledgerReference: "FIXTURE-GL-1", submittedBy: ids.submitter,
    });

    // Wait for the controlled browser process, not the app workflow or a user session.
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Chromium DevTools endpoint did not start.")), 20_000);
      const probe = async () => {
        try {
          const response = await fetch(`http://127.0.0.1:${debuggerPort}/json/version`);
          if (response.ok) {
            clearTimeout(timeout); resolve();
          } else setTimeout(probe, 100);
        } catch { setTimeout(probe, 100); }
      };
      probe();
    });
    const targets = await (await fetch(`http://127.0.0.1:${debuggerPort}/json/list`)).json() as Array<{ type: string; url: string; webSocketDebuggerUrl?: string }>;
    const target = targets.find((item) => item.type === "page");
    assert.ok(target?.webSocketDebuggerUrl, "Chromium page target exists.");
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Chromium DevTools WebSocket did not open.")), 10_000);
      ws!.once("open", () => { clearTimeout(timeout); resolve(); });
      ws!.once("error", (error) => { clearTimeout(timeout); reject(error); });
      ws!.once("close", (code, reason) => {
        clearTimeout(timeout);
        reject(new Error(`Chromium DevTools WebSocket closed before opening (${code}): ${reason.toString()}`));
      });
    });
    t.diagnostic("Connected to the controlled Chromium DevTools session.");
    ws.on("message", (raw) => {
      const message = JSON.parse(raw.toString());
      if (message.id) {
        const item = pending.get(message.id);
        if (item) {
          clearTimeout(item.timer); pending.delete(message.id);
          message.error ? item.reject(new Error(message.error.message)) : item.resolve(message.result);
        }
      } else if (message.method === "Runtime.exceptionThrown") {
        browserErrors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
      } else if (message.method === "Network.responseReceived") {
        const r = message.params.response;
        if (r.status >= 500 && r.url.startsWith(fixture.base)) apiFailures.push(`${r.status} ${new URL(r.url).pathname}`);
      }
    });
    ws.on("close", (code, reason) => {
      const error = new Error(`Chromium DevTools connection closed (${code}): ${reason.toString()}`);
      for (const item of pending.values()) { clearTimeout(item.timer); item.reject(error); }
      pending.clear();
    });
    ws.on("error", (error) => {
      for (const item of pending.values()) { clearTimeout(item.timer); item.reject(error); }
      pending.clear();
    });
    await Promise.all([call("Page.enable"), call("Runtime.enable"), call("Network.enable")]);
    t.diagnostic("Enabled Chromium Page, Runtime and Network domains.");
    await call("Page.navigate", { url: `${fixture.base}/mna-review-browser.html?tenant=${configId}&deal=${dealId}&session=reviewer` });
    t.diagnostic("Navigated to the mounted M&A workspace fixture.");
    await waitFor("document.readyState === 'complete' && !!document.querySelector('#root')?.textContent?.trim()");
    t.diagnostic("React mounted the M&A workspace.");
    await evaluate(`fetch('/__test/session/admin',{method:'POST',credentials:'include'}).then(r=>{if(!r.ok)throw Error('admin fixture login failed')})`);
    await waitFor("document.body.innerText.includes('Browser review fixture')");
    t.diagnostic("Loaded the fixture deal in the browser.");

    await waitFor("Array.from(document.querySelectorAll('button')).some(e=>e.textContent?.includes('ai insights'))");
    await clickText("button", "ai insights");
    await waitFor("document.body.innerText.includes('AI insights and recommendations')", 6_000);
    t.diagnostic(`AI insights panel after navigation: ${(await evaluate("document.body.innerText")).slice(-2200)}`);
    await waitFor("document.body.innerText.includes('Historical policy recommendation') && document.body.innerText.includes('different revision is active now')", 10_000);
    assert.match(await evaluate("document.body.innerText"), /Historical policy attribution unavailable/);
    await clickText("button", "View historical revision");
    await waitFor("document.getElementById('mna-agent-rule-fixture-policy-v1')?.className.includes('ring-2')");
    assert.match(await evaluate("document.body.innerText"), /Fixture policy v1/);
    t.diagnostic("Recommendation provenance showed its saved policy revision, active-version warning, unavailable legacy source and history link.");

    await waitFor("Array.from(document.querySelectorAll('button')).some(e=>e.textContent?.includes('agent rules'))");
    await clickText("button", "agent rules");
    t.diagnostic("Opened the M&A agent rules panel.");
    await waitFor("document.body.innerText.includes('M&A agent policy rules')");
    t.diagnostic("M&A agent rules panel rendered.");
    await fillLabel("Stable rule key", "browser-policy");
    await fillLabel("Rule name", "Browser policy v1");
    await fillLabel("Agent instructions", "Retain reviewable integration status recommendations and evidence.");
    await clickText("button", "Save version");
    await waitFor("document.body.innerText.includes('browser-policy · v1') && document.body.innerText.includes('active')");

    await fillLabel("Stable rule key", "browser-policy");
    await fillLabel("Rule name", "Browser policy v2");
    await fillLabel("Agent instructions", "Escalate integration blockers and cite the affected workstream record.");
    await clickText("label", "Activate immediately. Otherwise save as a draft for review.");
    await clickText("button", "Save version");
    await waitFor("document.body.innerText.includes('browser-policy · v2') && document.body.innerText.includes('draft')");
    await clickText("button", "Activate this version");
    await waitFor("document.body.innerText.includes('browser-policy · v2') && document.body.innerText.includes('active')");
    assert.equal(fixture.rules.find((rule) => rule.version === 1)?.status, "superseded", "Activating the new revision supersedes v1.");
    assert.equal(fixture.rules.find((rule) => rule.version === 2)?.status, "active", "The UI activation request activates v2.");
    await t.test("rule save and activate controls use the rule-version requests", () => {
      const browserRules = fixture.rules.filter((rule) => rule.ruleKey === "browser-policy").sort((a, b) => a.version - b.version);
      assert.equal(browserRules.length, 2);
      assert.equal(browserRules[0].version, 1);
      assert.equal(browserRules[1].version, 2);
    });

    await clickText("button", "agent inbox");
    t.diagnostic("Opened the M&A agent inbox panel.");
    await waitFor("document.body.innerText.includes('Human review inbox') && document.body.innerText.includes('Approve fixture status update')");
    t.diagnostic("Loaded pending HITL and HOOTL actions.");
    await clickText("button", "Approve and apply", "Approve fixture status update");
    t.diagnostic("Submitted the HITL approval.");
    await waitFor("!document.body.innerText.includes('Approve fixture status update')");
    t.diagnostic("The approved action left the open inbox.");
    assert.equal(fixture.inbox.find((item) => item.id === "hitl-approve")?.status, "approved",
      "The open-inbox approval request persisted its resolved status.");
    await clickText("button", "Reject", "Reject fixture status update");
    await waitFor("!document.body.innerText.includes('Reject fixture status update')");
    t.diagnostic("Submitted the HITL rejection.");
    assert.equal(fixture.inbox.find((item) => item.id === "hitl-reject")?.status, "rejected",
      "The open-inbox rejection request persisted its resolved status.");

    await clickText("button", "Undo if unchanged", "Undo unchanged HOOTL status");
    await waitFor("!document.body.innerText.includes('Undo unchanged HOOTL status')");
    t.diagnostic("Undid the unchanged HOOTL action.");
    assert.equal(fixture.inbox.find((item) => item.id === "hootl-undo")?.status, "reverted",
      "The unchanged HOOTL action was reverted.");
    await clickText("button", "Undo if unchanged", "Undo stale HOOTL status");
    await waitFor("Array.from(document.querySelectorAll('[role=alert]')).some(e=>e.innerText.includes('changed after the agent action'))");
    t.diagnostic("Verified stale HOOTL undo shows a conflict.");
    assert.equal(fixture.inbox.find((item) => item.id === "hitl-approve")?.status, "approved");
    assert.equal(fixture.inbox.find((item) => item.id === "hitl-reject")?.status, "rejected");
    assert.equal(fixture.inbox.find((item) => item.id === "hootl-undo")?.status, "reverted");
    assert.equal(fixture.inbox.find((item) => item.id === "hootl-stale")?.status, "auto_applied_pending_review");
    await t.test("HITL decisions, unchanged HOOTL undo and stale-undo feedback reach the UI", () => {
      assert.deepEqual(fixture.inbox.map((item) => item.status), ["approved", "rejected", "reverted", "auto_applied_pending_review"]);
    });

    await clickText("button", "value ledger");
    t.diagnostic(`Value ledger view: ${String(await evaluate("document.body.innerText.slice(-1200)"))}`);
    const financeApi = await evaluate(`fetch('/api/mna/deals/${dealId}/finance-approvals',{credentials:'include',headers:{'x-config-id':'${configId}'}}).then(async r=>({status:r.status,body:await r.json()}))`);
    t.diagnostic(`Finance approval API: ${JSON.stringify(financeApi)}`);
    await delay(500);
    const financePanel = await evaluate(`(() => ({panel:document.querySelector('#finance-approval-policy')?.closest('section')?.innerText || null, alerts:Array.from(document.querySelectorAll('[role=alert]')).map(e=>e.innerText)}))()`);
    t.diagnostic(`Rendered finance panel: ${JSON.stringify(financePanel)}`);
    assert.ok(financePanel.panel?.includes("Assigned reviewers"), `Finance roster editor did not render: ${JSON.stringify(financePanel)}`);
    await setSelect("Add tenant reviewer", ids.reviewer);
    await clickText("button", "Add reviewer");
    await clickText("button", "Save policy changes");
    await delay(500);
    const saveState = await evaluate(`(() => ({status:Array.from(document.querySelectorAll('[role=status]')).map(e=>e.innerText), alerts:Array.from(document.querySelectorAll('[role=alert]')).map(e=>e.innerText)}))()`);
    t.diagnostic(`Finance roster save UI: ${JSON.stringify(saveState)}`);
    assert.ok(saveState.status.some((text: string) => text.includes("Approval policy saved and roster version updated.")),
      `Finance roster was not saved: ${JSON.stringify(saveState)}`);
    const [storedPolicy] = await db.select().from(mnaFinancePolicies).where(and(eq(mnaFinancePolicies.configId, configId), eq(mnaFinancePolicies.dealId, dealId)));
    const [storedReviewer] = await db.select().from(mnaFinanceReviewers).where(and(eq(mnaFinanceReviewers.configId, configId), eq(mnaFinanceReviewers.dealId, dealId), eq(mnaFinanceReviewers.userId, ids.reviewer)));
    assert.equal(storedPolicy?.version, 1, "The roster Save request persisted a policy version.");
    assert.equal(storedReviewer?.userId, ids.reviewer, "The roster is keyed to a registered reviewer account.");

    await evaluate(`fetch('/__test/session/reviewer',{method:'POST',credentials:'include'}).then(r=>{if(!r.ok)throw Error('reviewer fixture login failed')})`);
    t.diagnostic("Issued a separate authenticated reviewer session.");
    const reviewerApi = await evaluate(`fetch('/api/mna/deals/${dealId}/finance-approvals',{credentials:'include',headers:{'x-config-id':'${configId}'}}).then(async r=>({status:r.status,body:await r.json()}))`);
    assert.equal(reviewerApi.body.currentUserId, ids.reviewer, "The separate browser session maps to the registered reviewer.");
    assert.equal(reviewerApi.body.canReview, true, "The registered reviewer roster is active for this deal.");
    t.diagnostic(`Authenticated reviewer API verified: ${reviewerApi.body.currentUserId}`);
    const updatedQueries = await evaluate(`window.__setMnaFinanceApprovalsForTest('${dealId}',${JSON.stringify(reviewerApi.body)})`);
    assert.ok(updatedQueries > 0, "The mounted finance approval query was refreshed with the authenticated reviewer response.");
    t.diagnostic("Applied the verified authenticated reviewer response to the rendered approval query.");
    await delay(200);
    await delay(500);
    const decisionUi = await evaluate(`(() => ({note:document.body.innerText.includes('Decision note (required)'), errors:Array.from(document.querySelectorAll('[role=alert]')).map(e=>e.innerText), reviewer:document.body.innerText.includes('Fixture Reviewer')}))()`);
    t.diagnostic(`Reviewer decision UI: ${JSON.stringify(decisionUi)}`);
    const reviewerUiApi = await evaluate(`fetch('/api/mna/deals/${dealId}/finance-approvals',{credentials:'include',headers:{'x-config-id':'${configId}'}}).then(async r=>({status:r.status,body:await r.json()}))`);
    t.diagnostic(`Finance API after reviewer page load: ${JSON.stringify(reviewerUiApi)}`);
    assert.equal(decisionUi.note, true, `The reviewer decision controls are visible: ${JSON.stringify(decisionUi)}`);
    await fillLabel("Decision note (required)", "Independent reviewer confirmed the evidence.");
    const approveEnabled = await evaluate(`Array.from(document.querySelectorAll("button")).some(e=>e.textContent?.trim()==="Approve"&&!e.disabled)`);
    assert.ok(approveEnabled, "The assigned reviewer can approve after entering the required decision note.");
    await clickText("button", "Approve");
    await delay(500);
    t.diagnostic(`Finance sign-off response UI: ${JSON.stringify(await evaluate(`({alerts:Array.from(document.querySelectorAll('[role=alert]')).map(e=>e.innerText),status:Array.from(document.querySelectorAll('[role=status]')).map(e=>e.innerText)})`))}`);
    let [decision] = await db.select().from(mnaValueDecisions).where(and(eq(mnaValueDecisions.configId, configId), eq(mnaValueDecisions.dealId, dealId), eq(mnaValueDecisions.entryId, valueId)));
    for (let attempt = 0; !decision && attempt < 20; attempt++) {
      await delay(150);
      [decision] = await db.select().from(mnaValueDecisions).where(and(eq(mnaValueDecisions.configId, configId), eq(mnaValueDecisions.dealId, dealId), eq(mnaValueDecisions.entryId, valueId)));
    }
    t.diagnostic(`Persisted finance decision: ${JSON.stringify(decision ?? null)}; API failures=${JSON.stringify(apiFailures)}`);
    assert.equal(decision?.reviewerUserId, ids.reviewer, "Sign-off identity came from the authenticated server session.");
    assert.equal(decision?.reviewerName, "Fixture Reviewer");
    assert.equal(decision?.outcome, "approve");
    assert.ok(await evaluate("document.body.innerText.includes('Fixture Reviewer') && document.body.innerText.includes('finance reviewer')"),
      "The browser shows the resulting named finance decision.");
    await t.test("finance roster Save and independent reviewer sign-off use authenticated sessions", () => {
      assert.equal(storedReviewer.userId, ids.reviewer);
      assert.equal(decision.reviewerUserId, ids.reviewer);
      assert.equal(decision.reviewerName, "Fixture Reviewer");
    });

    t.diagnostic(`Final browser errors=${JSON.stringify(browserErrors)}; server errors=${JSON.stringify(apiFailures)}`);
    assert.deepEqual(browserErrors, [], "The browser should not report uncaught exceptions.");
    assert.deepEqual(apiFailures, [], "The fixture app should not return server errors.");
  } finally {
    t.diagnostic("Cleaning up isolated browser and database fixtures.");
    ws?.terminate();
    for (const entry of pending.values()) clearTimeout(entry.timer);
    if (chrome.exitCode === null) {
      const exited = new Promise<void>((resolve) => chrome.once("exit", () => resolve()));
      chrome.kill("SIGTERM");
      await Promise.race([exited, delay(2_000)]);
      if (chrome.exitCode === null) {
        const forceExited = new Promise<void>((resolve) => chrome.once("exit", () => resolve()));
        chrome.kill("SIGKILL");
        await Promise.race([forceExited, delay(2_000)]);
      }
    }
    await fixture.vite.close();
    t.diagnostic("Closed the browser preview server.");
    const serverClosed = new Promise<void>((resolve) => fixture.server.close(() => resolve()));
    fixture.server.closeAllConnections();
    await Promise.race([serverClosed, delay(2_000)]);
    t.diagnostic("Closed the fixture HTTP server.");
    const { rm } = await import("node:fs/promises");
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    const cleanupTables: any[] = [
      mnaValueDecisions, mnaFinanceReviewers, mnaFinancePolicies, mnaAuditEvents, mnaValueEntries,
      mnaEvidenceSources, mnaWorkstreams, mnaDeals, tenantUserRoles,
    ];
    for (const table of cleanupTables) await db.delete(table).where(eq(table.configId, configId)).catch(() => undefined);
    await db.delete(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
    for (const id of Object.values(ids)) await db.delete(users).where(eq(users.id, id));
    t.diagnostic("Removed browser fixture database rows.");
    await pool.end();
    t.diagnostic("Closed the fixture database pool.");
  }
});
