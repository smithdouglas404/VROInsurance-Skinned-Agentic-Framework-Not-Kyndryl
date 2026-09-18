// One-shot admin endpoints for triggering long-running WTW LLM seed jobs from
// inside the long-lived dev server (so multi-minute Anthropic chains aren't
// killed by short-lived shell budgets). Guarded by ADMIN_SEED_TOKEN.

import type { Express, Request, Response } from 'express';
import { runWtwLlmSeed, getSeedJobState } from './wtwLlmSeeder.js';
import { runWtwRetrofit, getRetrofitJobState } from './wtwRetrofitRunner.js';
import { runTokioLlmSeed, getTokioSeedJobState } from './tokioLlmSeeder.js';
import { runProjectRegen, getRegenJobState } from './projectRegenerator.js';
import { runObservabilityBackfill, getObservabilityBackfillState } from './observabilityBackfillRunner.js';
import { runGroundingRescan, getGroundingRescanState } from './groundingRescanRunner.js';
import { runSavedDocumentOnboarding, getSavedDocumentOnboardingState } from './savedDocumentOnboardingRunner.js';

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
  app.post('/api/admin/onboarding/saved-report', (req: Request, res: Response) => {
    if (!authed(req)) return res.status(403).json({ error: 'forbidden' });
    if (getSavedDocumentOnboardingState().status === 'running') return res.status(409).json({ error: 'already running' });
    const { configId, expectedCompany } = req.body || {};
    if (typeof configId !== 'string' || typeof expectedCompany !== 'string' || !expectedCompany.trim()) {
      return res.status(400).json({ error: 'configId and expectedCompany required' });
    }
    void runSavedDocumentOnboarding(configId, expectedCompany, req.body.repairPopulation === true, req.body.completeFieldsOnly === true);
    res.status(202).json(getSavedDocumentOnboardingState());
  });
  app.get('/api/admin/onboarding/saved-report/status', (req: Request, res: Response) => {
    if (!authed(req)) return res.status(403).json({ error: 'forbidden' });
    res.json(getSavedDocumentOnboardingState());
  });
  // Backfill value-stream rollups + observability catalogs for existing tenants.
  app.post('/api/admin/observability/backfill', (req: Request, res: Response) => {
    if (!authed(req)) return res.status(403).json({ error: 'forbidden' });
    const st = getObservabilityBackfillState();
    if (st.status === 'running') return res.status(409).json({ error: 'already running', state: st });
    const only = Array.isArray(req.body?.only) ? (req.body.only as string[]) : undefined;
    runObservabilityBackfill({ only }).catch((e) => console.error('[obs-backfill] background error', e));
    res.status(202).json({ accepted: true, state: getObservabilityBackfillState() });
  });

  app.get('/api/admin/observability/backfill/status', (req: Request, res: Response) => {
    if (!authed(req)) return res.status(403).json({ error: 'forbidden' });
    res.json(getObservabilityBackfillState());
  });

  // Re-scan a tenant's full SEC annual report for grounded facts (deep KPIs,
  // segments, governance, execs) and apply them to the dashboard. The scan is
  // the only paid step and is cached before apply, so re-applies replay free.
  app.post('/api/admin/grounding/rescan', (req: Request, res: Response) => {
    if (!authed(req)) return res.status(403).json({ error: 'forbidden' });
    const st = getGroundingRescanState();
    if (st.status === 'running') return res.status(409).json({ error: 'already running', state: st });
    const configId = typeof req.body?.configId === 'string' ? req.body.configId : undefined;
    if (!configId) return res.status(400).json({ error: 'configId required' });
    // Guardrail: the caller MUST name the company it intends to scan. The runner
    // refuses to spend any AI credits unless this matches the config it resolves,
    // so a stale/wrong configId can never silently scan the wrong tenant.
    const expectedCompany = typeof req.body?.expectedCompany === 'string' ? req.body.expectedCompany.trim() : '';
    if (!expectedCompany) return res.status(400).json({ error: 'expectedCompany required (name the tenant you intend to scan, to prevent scanning the wrong company)' });
    const force = req.body?.force === true;
    runGroundingRescan(configId, force, expectedCompany).catch((e) => console.error('[grounding-rescan] background error', e));
    res.status(202).json({ accepted: true, state: getGroundingRescanState() });
  });

  app.get('/api/admin/grounding/rescan/status', (req: Request, res: Response) => {
    if (!authed(req)) return res.status(403).json({ error: 'forbidden' });
    res.json(getGroundingRescanState());
  });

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

  app.post('/api/admin/regen/projects', (req: Request, res: Response) => {
    if (!authed(req)) return res.status(403).json({ error: 'forbidden' });
    const state = getRegenJobState();
    if (state.status === 'running') {
      return res.status(409).json({ error: 'already running', state });
    }
    const tenants = Array.isArray(req.body?.tenants) ? req.body.tenants as string[] : undefined;
    const batchSize = typeof req.body?.batchSize === 'number' ? req.body.batchSize : undefined;
    const limit = typeof req.body?.limit === 'number' ? req.body.limit : undefined;
    const skipAlreadyRewritten = req.body?.skipAlreadyRewritten !== false;
    runProjectRegen({ tenants, batchSize, limit, skipAlreadyRewritten }).catch((e) => console.error('[admin-regen] background error', e));
    res.status(202).json({ accepted: true, state: getRegenJobState() });
  });

  app.get('/api/admin/regen/projects/status', (req: Request, res: Response) => {
    if (!authed(req)) return res.status(403).json({ error: 'forbidden' });
    res.json(getRegenJobState());
  });
}
