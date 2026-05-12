// Tokio Marine LLM project seeder. Adds projects to thin segments so each
// segment page meets the ≥3-projects floor. Mirrors `wtwLlmSeeder` but
// targets Tokio's SAFe wiring. Idempotent — projects with an existing id
// are skipped.

import { Pool } from 'pg';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { generateProjectFromSeed, type ProjectSeed, type GeneratedProject } from './projectGenerator.js';
import type { SegmentFamily } from './projectTemplates/index.js';
import { normalizeKpiCategory } from './wtwLlmSeeder.js';

const CONFIG_ID = '46a7ab82-d8f9-4efa-9cfa-ae043321960c';
const COMPANY = 'Tokio Marine Holdings';

type SeedSpec = Omit<ProjectSeed, 'configId' | 'companyName'>;

const PORTFOLIO = {
  digital: `${CONFIG_ID}-digital-transformation`,
  customer: `${CONFIG_ID}-customer-experience`,
  risk: `${CONFIG_ID}-risk-compliance`,
  ops: `${CONFIG_ID}-operational-excellence`,
};

const VS = {
  domesticLife: `${CONFIG_ID}-vs-seg-domestic-life`,
  international: `${CONFIG_ID}-vs-seg-international`,
};

// Domestic Life — division + ART + team already wired by existing projects
const DOMESTIC_LIFE_DIV = `${CONFIG_ID}-seg-domestic-life`;
const DOMESTIC_LIFE_ART = `${CONFIG_ID}-art-seg-domestic-life`;
const DOMESTIC_LIFE_TEAM = `${CONFIG_ID}-team-seg-international-0-4`;

// Reinsurance — mint new ART/team ids (none exist yet for this segment)
const REINS_DIV = `${CONFIG_ID}-subseg-intl-reinsurance`;
const REINS_ART = `${CONFIG_ID}-art-subseg-intl-reinsurance`;
const REINS_TEAM = `${CONFIG_ID}-team-subseg-intl-reinsurance-0-1`;

export const TOKIO_SEEDS: SeedSpec[] = [
  // --- Domestic Life: needs +1 to reach 3+ ---
  {
    slug: 'tmnl-genai-claims-life',
    theme:
      'Tokio Marine & Nichido Life (TMNL) GenAI claims-adjudication copilot for life & A&H — automates death/disability claim triage with multilingual JP/EN doc extraction, integrates with FSA disclosure pipeline, with Policy-as-Code guardrails and FinOps watching per-claim LLM spend',
    family: 'tech-platforms',
    divisionId: DOMESTIC_LIFE_DIV,
    divisionName: 'Domestic Life Insurance',
    portfolioId: PORTFOLIO.ops,
    portfolioName: 'Operational Excellence',
    valueStreamId: VS.domesticLife,
    valueStreamName: 'Domestic Life Insurance',
    artId: DOMESTIC_LIFE_ART,
    artName: 'Domestic Life Insurance ART',
    teamId: DOMESTIC_LIFE_TEAM,
    teamName: 'Domestic Life Engineering',
    desiredStatus: 'amber',
  },

  // --- Reinsurance: needs +2 to reach 3+ ---
  {
    slug: 'tmr-cyber-cat-pricing',
    theme:
      'TMR Re Cyber & Cat-Bond climate-conditioned pricing AI — couples GPU MLOps, real-time hurricane / wildfire / flood loss models, and Bermuda BMA capital-adequacy reporting; integrates Observability/AIOps for model-drift alerts and FinOps for per-quote inference cost',
    family: 'data-analytics-ai',
    divisionId: REINS_DIV,
    divisionName: 'International — Reinsurance',
    portfolioId: PORTFOLIO.digital,
    portfolioName: 'Digital Transformation',
    valueStreamId: VS.international,
    valueStreamName: 'International Insurance',
    artId: REINS_ART,
    artName: 'International Reinsurance ART',
    teamId: REINS_TEAM,
    teamName: 'Reinsurance Analytics',
    desiredStatus: 'green',
  },
  {
    slug: 'tmr-funded-re-disclosure',
    theme:
      'Funded reinsurance disclosure & Solvency II / Bermuda BSCR automation — board-pack disclosure agent grounded on deal telemetry; Policy-as-Code enforces Bank of England DP3/24 wording; the agent surfaces cross-project blockers when the underlying ledger or Solvency II model is delayed',
    family: 'regulatory-compliance',
    divisionId: REINS_DIV,
    divisionName: 'International — Reinsurance',
    portfolioId: PORTFOLIO.risk,
    portfolioName: 'Risk & Compliance',
    valueStreamId: VS.international,
    valueStreamName: 'International Insurance',
    artId: REINS_ART,
    artName: 'International Reinsurance ART',
    teamId: REINS_TEAM,
    teamName: 'Reinsurance Compliance',
    desiredStatus: 'red',
  },
];

const sourceBlock = (notes: string[]) => `\n\n[Sources]\n- ${notes.join('\n- ')}`;
const j = (v: unknown) => JSON.stringify(v);

async function projectExists(pool: Pool, id: string): Promise<boolean> {
  const r = await pool.query('SELECT 1 FROM projects WHERE id=$1 LIMIT 1', [id]);
  return r.rowCount! > 0;
}

async function insertProject(pool: Pool, seed: ProjectSeed, gen: GeneratedProject): Promise<void> {
  const projectId = `${seed.configId}-proj-${seed.slug}`;
  const epicId = `${seed.configId}-epic-${seed.slug}`;
  const totalSp = gen.features.reduce((s, f) => s + f.storyPointsTotal, 0);
  const doneSp = gen.features.reduce((s, f) => s + f.storyPointsDone, 0);
  const description = gen.description + sourceBlock(gen.sourceNotes);
  const collaborators = j(gen.collaborators);
  const aiSignals = j(gen.aiSignals);
  const proactive = j(gen.proactiveActions);
  const trendData = j(
    Array.from({ length: 5 }, (_, i) => ({
      month: ['Jan', 'Feb', 'Mar', 'Apr', 'May'][i],
      value: Math.max(0, Math.round((doneSp / Math.max(1, totalSp)) * 100 * (0.4 + i * 0.15))),
    })),
  );
  const piTrend = j([
    { pi: 'PI 2026.1', velocity: Math.max(20, gen.velocity - 6), predictability: Math.max(50, gen.predictabilityPct - 7) },
    { pi: gen.currentPi, velocity: gen.velocity, predictability: gen.predictabilityPct },
  ]);
  const keyOutcomes = j(
    gen.okr.keyResults.map((kr) => ({
      outcome: kr.description,
      progress: kr.progressPct,
      target: 100,
      unit: kr.unit,
    })),
  );

  const agentStory = `

[Agent Touchpoints]
- Observability/AIOps: ${gen.agentTouchpoints.observability}
- FinOps: ${gen.agentTouchpoints.finops}
- Governance (Policy-as-Code): ${gen.agentTouchpoints.governance}
- OCM: ${gen.agentTouchpoints.ocm}
- Risk: ${gen.agentTouchpoints.risk}`;

  const fullDescription = description + agentStory;
  const overallProgress = Math.round((doneSp / Math.max(1, totalSp)) * 100);
  const safeStage =
    overallProgress >= 90 ? 'releasing' : overallProgress >= 25 ? 'implementing' : overallProgress >= 5 ? 'planning' : 'funnel';

  const elapsed = Math.max(1, Math.round((Date.now() - new Date(gen.startDateIso).getTime()) / (1000 * 60 * 60 * 24 * 30)));
  const total = Math.max(elapsed + 1, Math.round((new Date(gen.endDateIso).getTime() - new Date(gen.startDateIso).getTime()) / (1000 * 60 * 60 * 24 * 30)));

  await pool.query(
    `INSERT INTO projects (
      id, name, description, status, division_id, business_unit_id, portfolio_id, value_stream_id, art_id, team_id,
      start_date, end_date, priority,
      expected_roi, roi_value, art_name, portfolio_theme, safe_stage, current_pi, total_pis,
      velocity, predictability, flow_efficiency, epic_id, epic_name, epic_progress,
      budget_spent, budget_total, budget_unit,
      okr_objective, okr_key_result, okr_progress, ai_recommendation,
      timeline_elapsed, timeline_total, ai_signals, proactive_actions, trend_data, pi_trend,
      deliverables_done, deliverables_total, next_milestone,
      value_status, strategic_alignment, ai_insight, prediction, key_outcomes, collaborators, risk_mitigation,
      scope_delivered, scope_total, scope_unit, config_id
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
      $11,$12,$13,
      $14,$15,$16,$17,$18,$19,$20,
      $21,$22,$23,$24,$25,$26,
      $27,$28,$29,
      $30,$31,$32,$33,
      $34,$35,$36,$37,$38,$39,
      $40,$41,$42,
      $43,$44,$45,$46,$47,$48,$49,
      $50,$51,$52,$53
    )`,
    [
      projectId, gen.name, fullDescription, gen.status, seed.divisionId, seed.divisionId, seed.portfolioId, seed.valueStreamId, seed.artId, seed.teamId,
      gen.startDateIso, gen.endDateIso, gen.priority,
      `${gen.expectedRoiPct}%`, gen.expectedRoiValueM.toFixed(1), seed.artName, 'Grow', safeStage, gen.currentPi, String(gen.totalPis),
      String(gen.velocity), `${gen.predictabilityPct}%`, `${gen.flowEfficiencyPct}%`, epicId, gen.epic.name, String(gen.epic.progressPct),
      gen.budgetSpentM.toFixed(1), gen.budgetTotalM.toFixed(1), '$M',
      gen.okr.objective, gen.okr.keyResults[0].description, gen.okr.overallProgressPct, gen.aiRecommendation,
      elapsed, total, aiSignals, proactive, trendData, piTrend,
      doneSp, totalSp, gen.milestones.find((m) => m.status !== 'done')?.name ?? gen.milestones[0]?.name ?? `${gen.epic.name} — kickoff`,
      gen.status === 'green' ? 'on-track' : gen.status === 'amber' ? 'at-risk' : 'off-track', gen.strategicAlignment, gen.aiInsight, gen.prediction, keyOutcomes, collaborators, gen.riskMitigation,
      doneSp, totalSp, 'story_points', seed.configId,
    ],
  );

  await pool.query(
    `INSERT INTO epics (id, portfolio_id, value_stream_id, name, description, type, status, owner, hypothesis, expected_outcome, acceptance_criteria, estimated_size, wsjf_score, mvp, estimated_cost, estimated_benefit, budget_unit, target_pi, progress, config_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
    [
      epicId, seed.portfolioId, seed.valueStreamId, gen.epic.name, gen.epic.hypothesis + sourceBlock(gen.sourceNotes), gen.epic.type,
      safeStage, seed.companyName + ' Portfolio Owner', gen.epic.hypothesis, gen.epic.expectedOutcome, gen.epic.acceptanceCriteria,
      gen.epic.estimatedSize, gen.epic.wsjf.toFixed(1), gen.milestones[0]?.name ?? `${gen.epic.name} — kickoff`, gen.budgetTotalM.toFixed(1), gen.expectedRoiValueM.toFixed(1), '$M',
      gen.epic.targetPi, String(gen.epic.progressPct), seed.configId,
    ],
  );

  for (let fi = 0; fi < gen.features.length; fi++) {
    const f = gen.features[fi];
    const featureId = `${projectId}-f${fi + 1}`;
    await pool.query(
      `INSERT INTO features (id, project_id, name, description, status, story_points, completed_points, priority, target_pi, acceptance_criteria, wsjf_score, config_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [featureId, projectId, f.name, f.description, f.status, String(f.storyPointsTotal), String(f.storyPointsDone), gen.priority, f.targetPi, f.acceptanceCriteria, f.wsjf.toFixed(1), seed.configId],
    );
    for (let si = 0; si < f.stories.length; si++) {
      const s = f.stories[si];
      const storyId = `${featureId}-s${si + 1}`;
      await pool.query(
        `INSERT INTO stories (id, feature_id, project_id, name, description, status, story_points, sprint, assigned_team, acceptance_criteria, config_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [storyId, featureId, projectId, s.name, s.description, s.status, String(s.storyPoints), s.sprint, seed.teamName, s.acceptanceCriteria, seed.configId],
      );
      for (let ti = 0; ti < s.tasks.length; ti++) {
        const t = s.tasks[ti];
        const taskId = `${storyId}-t${ti + 1}`;
        await pool.query(
          `INSERT INTO tasks (id, story_id, feature_id, project_id, name, description, status, effort_hours, assignee, skills, priority, config_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [taskId, storyId, featureId, projectId, t.name, t.description, t.status, String(t.effortHours), seed.teamName, t.skills, gen.priority, seed.configId],
        );
      }
    }
  }

  for (let mi = 0; mi < gen.milestones.length; mi++) {
    const m = gen.milestones[mi];
    await pool.query(
      `INSERT INTO milestones (id, project_id, name, target_date, status, deliverables, pi_number, config_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [`${projectId}-m${mi + 1}`, projectId, m.name, m.targetDateIso, m.status, m.deliverables, m.pi, seed.configId],
    );
  }

  for (let ri = 0; ri < gen.risks.length; ri++) {
    const r = gen.risks[ri];
    await pool.query(
      `INSERT INTO risks (id, project_id, name, probability, impact, status, mitigation, owner, config_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [`${projectId}-r${ri + 1}`, projectId, `${r.name} [Agent: ${r.agentOwner}]` + sourceBlock(r.sourceNotes), r.probability, r.impact, r.status, r.mitigation, r.owner, seed.configId],
    );
  }

  for (let di = 0; di < gen.dependencies.length; di++) {
    const d = gen.dependencies[di];
    await pool.query(
      `INSERT INTO dependencies (id, project_id, name, dependency_type, status, description, target_project_id, impact_if_delayed, config_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [`${projectId}-dep${di + 1}`, projectId, d.name, d.kind, d.status, `[${d.kind}] ${d.description} (target: ${d.target}${d.blocking ? ' · BLOCKING' : ''})`, null, d.impactIfDelayed, seed.configId],
    );
  }

  for (let ri = 0; ri < gen.resources.length; ri++) {
    const res = gen.resources[ri];
    await pool.query(
      `INSERT INTO resources (id, project_id, name, role, allocation, team, skills, cost_rate, config_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [`${projectId}-res${ri + 1}`, projectId, `${res.role} — ${res.team}`, res.role, res.allocation, res.team, JSON.stringify(res.skills), `$${res.costRatePerDayUsd}/day`, seed.configId],
    );
  }

  const okrId = `${projectId}-okr`;
  await pool.query(
    `INSERT INTO okrs (id, objective, business_unit_id, strategic_priority, owner, overall_progress, status, data_source, fiscal_year, config_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [okrId, gen.okr.objective, seed.divisionId, 'Grow / Simplify / Transform', seed.companyName + ' Division Lead', String(gen.okr.overallProgressPct), gen.status === 'red' ? 'at-risk' : 'on-track', `Parent Org OKR: ${gen.okr.parentOrgOkr} | Value Stream: ${gen.okr.valueStreamLink} | Sources: ${gen.sourceNotes.join(' ; ')}`, gen.okr.fiscalYear, seed.configId],
  );
  for (let ki = 0; ki < gen.okr.keyResults.length; ki++) {
    const kr = gen.okr.keyResults[ki];
    await pool.query(
      `INSERT INTO key_results (id, okr_id, description, metric_name, current_value, target_value, baseline_value, unit, progress, trend, data_source, config_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [`${okrId}-kr${ki + 1}`, okrId, kr.description, kr.metricName, kr.currentValue, kr.targetValue, kr.baselineValue, kr.unit, String(kr.progressPct), kr.trend, kr.dataSource, seed.configId],
    );
  }

  for (let pi = 0; pi < gen.kpis.length; pi++) {
    const k = gen.kpis[pi];
    await pool.query(
      `INSERT INTO kpis (id, project_id, business_unit_id, name, description, category, current_value, target_value, baseline_value, unit, trend, weight, data_source, measurement_frequency, config_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [`${projectId}-kpi${pi + 1}`, projectId, seed.divisionId, k.name, k.description, normalizeKpiCategory(k.category), k.currentValue, k.targetValue, k.baselineValue, k.unit, k.trend, '1.0', k.dataSource, k.measurementFrequency, seed.configId],
    );
  }

  await pool.query(
    `INSERT INTO interventions (id, type, severity, title, description, project_id, project_name, confidence, suggested_action, impact, status, agent_source, config_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [`${projectId}-int1`, gen.intervention.type, gen.intervention.severity, gen.intervention.title, gen.intervention.description, projectId, gen.name, String(gen.intervention.confidencePct), gen.intervention.suggestedAction, gen.intervention.impact, 'pending', gen.intervention.agentSource, seed.configId],
  );

  await pool.query(
    `INSERT INTO project_financials (id, project_id, capitalex, opex, contingency, npv, irr, payback_months, config_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [`${projectId}-fin`, projectId, gen.financials.capitalExM.toFixed(1), gen.financials.opexM.toFixed(1), gen.financials.contingencyM.toFixed(1), gen.financials.npvM.toFixed(1), `${gen.financials.irrPct}%`, gen.financials.paybackMonths, seed.configId],
  );
}

async function processSeed(pool: Pool, spec: SeedSpec, traceDir: string): Promise<{ slug: string; status: 'created' | 'skipped' | 'failed'; reason?: string }> {
  const seed: ProjectSeed = { ...spec, configId: CONFIG_ID, companyName: COMPANY };
  const projectId = `${CONFIG_ID}-proj-${seed.slug}`;
  if (await projectExists(pool, projectId)) {
    return { slug: seed.slug, status: 'skipped', reason: 'already exists' };
  }
  try {
    const gen = await generateProjectFromSeed(seed);
    try { writeFileSync(join(traceDir, `${seed.slug}.json`), JSON.stringify({ seed, gen }, null, 2)); } catch {}
    await insertProject(pool, seed, gen);
    return { slug: seed.slug, status: 'created' };
  } catch (e: any) {
    const msg = e?.message ?? String(e);
    console.error(`[tokio-seed:${seed.slug}] FAILED: ${msg}`);
    return { slug: seed.slug, status: 'failed', reason: msg.slice(0, 250) };
  }
}

export interface SeedJobState {
  status: 'idle' | 'running' | 'done' | 'error';
  startedAt?: number;
  finishedAt?: number;
  total: number;
  processed: number;
  results: { slug: string; status: string; reason?: string }[];
  currentBatch?: string[];
  error?: string;
}

let jobState: SeedJobState = { status: 'idle', total: 0, processed: 0, results: [] };

export function getTokioSeedJobState(): SeedJobState {
  return jobState;
}

export async function runTokioLlmSeed(opts?: { batchSize?: number; only?: string[] }): Promise<void> {
  if (jobState.status === 'running') {
    throw new Error('tokio seed already running');
  }
  const batchSize = opts?.batchSize ?? 3;
  const seeds = opts?.only?.length
    ? TOKIO_SEEDS.filter((s) => opts!.only!.includes(s.slug))
    : TOKIO_SEEDS;

  jobState = { status: 'running', startedAt: Date.now(), total: seeds.length, processed: 0, results: [] };
  const traceDir = '.local/tokio-llm-traces';
  try { mkdirSync(traceDir, { recursive: true }); } catch {}

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    for (let i = 0; i < seeds.length; i += batchSize) {
      const batch = seeds.slice(i, i + batchSize);
      jobState.currentBatch = batch.map((s) => s.slug);
      console.log(`[tokio-seed] batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(seeds.length / batchSize)}: ${jobState.currentBatch.join(', ')}`);
      const out = await Promise.all(batch.map((s) => processSeed(pool, s, traceDir)));
      jobState.results.push(...out);
      jobState.processed += out.length;
      for (const r of out) console.log(`[tokio-seed]   ${r.slug}: ${r.status}${r.reason ? ' (' + r.reason + ')' : ''}`);
    }
    jobState.status = 'done';
    jobState.finishedAt = Date.now();
    jobState.currentBatch = undefined;
    const created = jobState.results.filter((r) => r.status === 'created').length;
    const skipped = jobState.results.filter((r) => r.status === 'skipped').length;
    const failed = jobState.results.filter((r) => r.status === 'failed').length;
    console.log(`[tokio-seed] done — created=${created} skipped=${skipped} failed=${failed}`);
  } catch (e: any) {
    jobState.status = 'error';
    jobState.finishedAt = Date.now();
    jobState.error = e?.message ?? String(e);
    console.error('[tokio-seed] aborted:', jobState.error);
  } finally {
    try { await pool.end(); } catch {}
  }
}
