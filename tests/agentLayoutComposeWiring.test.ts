// Integration test: prove that POST /api/agent/layout actually feeds the
// caller's pinned layouts (via buildUserLayoutPreferencesContext) into the
// system prompt, honours `excludeId` for the active templateId, and still
// wires the chosen template into the dedicated <user_template> block.
//
// Closes the wiring gap left by tests/agentToolsLayoutPrompt.test.ts (which
// only covers the prompt helpers in isolation).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { createServer, type Server as HttpServer } from 'http';
import type { AddressInfo } from 'net';
import { inArray } from 'drizzle-orm';

import { db } from '../server/db.ts';
import { getActiveConfigId } from '../server/storage.ts';
import { dashboardLayouts } from '../shared/schema.ts';
import {
  layoutComposeRunner,
  type LayoutComposeRunInput,
  type LayoutComposeRunResult,
} from '../server/layoutCompose.ts';
import { registerRoutes } from '../server/routes.ts';

const dbAvailable = Boolean(process.env.DATABASE_URL);

const tag = `wire-${randomUUID()}`;
const callerUserId = `caller-${tag}`;
const seededUserIds = [callerUserId];

const SIBLING_NAME = `Sibling-Pinned-${tag}`;
const SIBLING_INTENT = `SIBLING-INTENT-MARKER-${tag}`;
const SIBLING_SECTION_TITLE = `SIBLING-SECTION-${tag}`;
const TEMPLATE_NAME = `Template-Layout-${tag}`;
const TEMPLATE_INTENT = `TEMPLATE-INTENT-MARKER-${tag}`;
const TEMPLATE_SECTION_TITLE = `TEMPLATE-SECTION-${tag}`;

let templateId = '';
let httpServer: HttpServer | undefined;
let baseUrl = '';
const originalRunnerRun = layoutComposeRunner.run;

function makeSpec(intent: string, sectionTitle: string) {
  return {
    title: intent,
    intent,
    sections: [
      {
        id: 'sec-0',
        title: sectionTitle,
        width: 'full' as const,
        blocks: [{ component: 'KpiTile', label: sectionTitle, value: '1' }],
      },
    ],
  };
}

before(async () => {
  if (!dbAvailable) return;

  const cfgId = await getActiveConfigId();

  const inserted = await db
    .insert(dashboardLayouts)
    .values([
      {
        configId: cfgId,
        userId: callerUserId,
        name: SIBLING_NAME,
        spec: makeSpec(SIBLING_INTENT, SIBLING_SECTION_TITLE),
        pinned: true,
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-01T00:00:00Z'),
      },
      {
        configId: cfgId,
        userId: callerUserId,
        name: TEMPLATE_NAME,
        spec: makeSpec(TEMPLATE_INTENT, TEMPLATE_SECTION_TITLE),
        pinned: true,
        createdAt: new Date('2026-01-02T00:00:00Z'),
        updatedAt: new Date('2026-01-02T00:00:00Z'),
      },
    ])
    .returning({ id: dashboardLayouts.id, name: dashboardLayouts.name });

  templateId = inserted.find((r) => r.name === TEMPLATE_NAME)!.id;

  const app = express();
  app.use(express.json());
  const server = createServer(app);
  await registerRoutes(server, app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
  httpServer = server;
});

after(async () => {
  layoutComposeRunner.run = originalRunnerRun;

  if (httpServer) {
    await new Promise<void>((resolve) => httpServer!.close(() => resolve()));
    httpServer = undefined;
  }

  if (!dbAvailable) return;
  // Scope cleanup to just the synthetic users this file seeded.
  await db
    .delete(dashboardLayouts)
    .where(inArray(dashboardLayouts.userId, seededUserIds));
});

test('POST /api/agent/layout wires user pinned layouts (and excludes the active template) into the system prompt', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set; skipping live compose-wiring test');
    return;
  }

  const captured: { system: string; prompt: string }[] = [];
  layoutComposeRunner.run = (input: LayoutComposeRunInput): LayoutComposeRunResult => {
    captured.push({ system: input.system, prompt: input.prompt });
    return {
      pipeTextStreamToResponse: (res) => {
        res.statusCode = 200;
        res.end('');
      },
    };
  };

  try {
    const res = await fetch(`${baseUrl}/api/agent/layout`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        // chat_uid cookie is the anonymous-user fallback inside getRequestUserId.
        cookie: `chat_uid=${encodeURIComponent(callerUserId)}`,
      },
      body: JSON.stringify({
        prompt: 'Compose a board pack inspired by my pinned layouts',
        templateId,
      }),
    });
    assert.equal(res.status, 200, `expected 200 from /api/agent/layout, got ${res.status}`);
    await res.text();
  } finally {
    layoutComposeRunner.run = originalRunnerRun;
  }

  assert.equal(captured.length, 1, 'layoutComposeRunner.run should have been called exactly once');
  const { system, prompt } = captured[0];
  assert.equal(prompt, 'Compose a board pack inspired by my pinned layouts');

  // Preferences envelope is present.
  assert.match(system, /USER DASHBOARD PREFERENCES/);
  assert.match(system, /<user_pinned_layouts>/);
  assert.match(system, /<\/user_pinned_layouts>/);

  // Anchor on the bare-line tags — the description line above the block also
  // mentions "<user_pinned_layouts>…</user_pinned_layouts>".
  const openIdx = system.indexOf('\n<user_pinned_layouts>\n');
  const closeIdx = system.indexOf('\n</user_pinned_layouts>');
  assert.ok(openIdx >= 0 && closeIdx > openIdx, 'preferences delimiters not in expected order');
  const prefsBlock = system.slice(openIdx, closeIdx);

  assert.ok(prefsBlock.includes(SIBLING_NAME));
  assert.ok(prefsBlock.includes(SIBLING_INTENT));
  assert.ok(prefsBlock.includes(SIBLING_SECTION_TITLE));

  assert.ok(!prefsBlock.includes(TEMPLATE_NAME), 'template name leaked into preferences block');
  assert.ok(!prefsBlock.includes(TEMPLATE_INTENT), 'template intent leaked into preferences block');
  assert.ok(!prefsBlock.includes(TEMPLATE_SECTION_TITLE), 'template section title leaked into preferences block');

  // Template still wired into its own <user_template> arm.
  assert.match(system, /<user_template>/);
  assert.match(system, /<\/user_template>/);
  const tplOpenIdx = system.indexOf('\n<user_template>\n');
  const tplCloseIdx = system.indexOf('\n</user_template>');
  assert.ok(tplOpenIdx >= 0 && tplCloseIdx > tplOpenIdx, 'template delimiters not in expected order');
  const tplBlock = system.slice(tplOpenIdx, tplCloseIdx);
  assert.ok(tplBlock.includes(TEMPLATE_NAME));
  assert.ok(tplBlock.includes(TEMPLATE_INTENT));
});
