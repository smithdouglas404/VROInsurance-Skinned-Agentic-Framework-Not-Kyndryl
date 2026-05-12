// One-shot admin endpoints for triggering long-running WTW LLM seed jobs from
// inside the long-lived dev server (so multi-minute Anthropic chains aren't
// killed by short-lived shell budgets). Guarded by ADMIN_SEED_TOKEN.

import type { Express, Request, Response } from 'express';
import { runWtwLlmSeed, getSeedJobState } from './wtwLlmSeeder.js';
import { runWtwRetrofit, getRetrofitJobState } from './wtwRetrofitRunner.js';
import { runTokioLlmSeed, getTokioSeedJobState } from './tokioLlmSeeder.js';

function authed(req: Request): boolean {
  // Dev-only by design: this endpoint runs multi-minute Anthropic chains for
  // tenant seeding. In production it is hard-disabled regardless of token.
  if (process.env.NODE_ENV === 'production') return false;
  const expected = process.env.ADMIN_SEED_TOKEN;
  if (expected) {
    const got = req.header('x-admin-token');
    return !!got && got === expected;
  }
  return true;
}

export function registerAdminSeedRoutes(app: Express): void {
  app.post('/api/admin/wtw/seed-llm-projects', (req: Request, res: Response) => {
    if (!authed(req)) return res.status(403).json({ error: 'forbidden' });
    const state = getSeedJobState();
    if (state.status === 'running') {
      return res.status(409).json({ error: 'already running', state });
    }
    const only = Array.isArray(req.body?.only) ? req.body.only as string[] : undefined;
    const batchSize = typeof req.body?.batchSize === 'number' ? req.body.batchSize : undefined;
    runWtwLlmSeed({ only, batchSize }).catch((e) => console.error('[admin-seed] background error', e));
    res.status(202).json({ accepted: true, state: getSeedJobState() });
  });

  app.get('/api/admin/wtw/seed-llm-projects/status', (req: Request, res: Response) => {
    if (!authed(req)) return res.status(403).json({ error: 'forbidden' });
    res.json(getSeedJobState());
  });

  app.post('/api/admin/wtw/retrofit-existing', (req: Request, res: Response) => {
    if (!authed(req)) return res.status(403).json({ error: 'forbidden' });
    const state = getRetrofitJobState();
    if (state.status === 'running') {
      return res.status(409).json({ error: 'already running', state });
    }
    const only = Array.isArray(req.body?.only) ? req.body.only as string[] : undefined;
    const batchSize = typeof req.body?.batchSize === 'number' ? req.body.batchSize : undefined;
    runWtwRetrofit({ only, batchSize }).catch((e) => console.error('[admin-retrofit] background error', e));
    res.status(202).json({ accepted: true, state: getRetrofitJobState() });
  });

  app.get('/api/admin/wtw/retrofit-existing/status', (req: Request, res: Response) => {
    if (!authed(req)) return res.status(403).json({ error: 'forbidden' });
    res.json(getRetrofitJobState());
  });

  app.post('/api/admin/tokio/seed-llm-projects', (req: Request, res: Response) => {
    if (!authed(req)) return res.status(403).json({ error: 'forbidden' });
    const state = getTokioSeedJobState();
    if (state.status === 'running') {
      return res.status(409).json({ error: 'already running', state });
    }
    const only = Array.isArray(req.body?.only) ? req.body.only as string[] : undefined;
    const batchSize = typeof req.body?.batchSize === 'number' ? req.body.batchSize : undefined;
    runTokioLlmSeed({ only, batchSize }).catch((e) => console.error('[admin-tokio-seed] background error', e));
    res.status(202).json({ accepted: true, state: getTokioSeedJobState() });
  });

  app.get('/api/admin/tokio/seed-llm-projects/status', (req: Request, res: Response) => {
    if (!authed(req)) return res.status(403).json({ error: 'forbidden' });
    res.json(getTokioSeedJobState());
  });
}
