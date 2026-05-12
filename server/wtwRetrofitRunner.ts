// In-process WTW retrofit runner. Mirrors scripts/retrofit-wtw-existing-projects.ts
// but exposes start/getState so the long-lived server can drive it (avoids
// short-lived shell budgets killing multi-minute Anthropic calls).

import { Pool } from 'pg';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { generateProjectFromSeed, type ProjectSeed } from './projectGenerator.js';
import type { SegmentFamily } from './projectTemplates/index.js';

const CONFIG_ID = '1e6aa80a-cbe0-4b04-86f6-00b7623d085e';
const COMPANY = 'WTW (Willis Towers Watson)';

const DIVISION_FAMILY: Record<string, SegmentFamily> = {
  'div-0': 'health-benefits',
  'div-1': 'retirement',
  'div-2': 'hr-consulting',
  'div-3': 'insurance-broking',
  'div-4': 'tech-platforms',
  'div-5': 'tech-platforms',
  'div-6': 'data-analytics-ai',
  'div-7': 'tech-platforms',
  'div-8': 'regulatory-compliance',
  'div-9': 'data-analytics-ai',
  'div-10': 'cyber-security',
  'div-11': 'data-analytics-ai',
};

interface ExistingProject {
  id: string; name: string; description: string | null; status: string | null;
  divisionId: string; portfolioId: string; valueStreamId: string; artId: string; teamId: string;
  divisionName: string; portfolioName: string; valueStreamName: string; artName: string; teamName: string;
}

function divKey(divisionId: string): string {
  const m = divisionId.match(/-div-(\d+)$/);
  return m ? `div-${m[1]}` : 'div-0';
}
function sourceBlock(notes: string[]): string {
  return `\n\n[Sources]\n- ${notes.join('\n- ')}`;
}
function agentBlock(t: { observability: string; finops: string; governance: string; ocm: string; risk: string }): string {
  return `\n\n[Agent Touchpoints]\n- Observability/AIOps: ${t.observability}\n- FinOps: ${t.finops}\n- Governance (Policy-as-Code): ${t.governance}\n- OCM: ${t.ocm}\n- Risk: ${t.risk}`;
}

async function loadProjects(pool: Pool, only?: string[]): Promise<ExistingProject[]> {
  const r = await pool.query(
    `SELECT p.id, p.name, p.description, p.status, p.division_id, p.portfolio_id, p.value_stream_id, p.art_id, p.team_id,
            d.name AS division_name, pf.name AS portfolio_name, vs.name AS value_stream_name, a.name AS art_name, t.name AS team_name
     FROM projects p
     LEFT JOIN divisions d ON d.id = p.division_id
     LEFT JOIN portfolios pf ON pf.id = p.portfolio_id
     LEFT JOIN value_streams vs ON vs.id = p.value_stream_id
     LEFT JOIN arts a ON a.id = p.art_id
     LEFT JOIN teams t ON t.id = p.team_id
     WHERE p.config_id = $1
     ORDER BY p.id`,
    [CONFIG_ID],
  );
  let rows = r.rows.map((row) => ({
    id: row.id, name: row.name, description: row.description, status: row.status,
    divisionId: row.division_id, portfolioId: row.portfolio_id, valueStreamId: row.value_stream_id,
    artId: row.art_id, teamId: row.team_id,
    divisionName: row.division_name ?? 'Unknown',
    portfolioName: row.portfolio_name ?? 'Customer Experience',
    valueStreamName: row.value_stream_name ?? 'HWC Advisory & Consulting',
    artName: row.art_name ?? 'HWC Advisory ART',
    teamName: row.team_name ?? 'Health Advisory',
  }));
  if (only && only.length) {
    const set = new Set(only);
    rows = rows.filter((p) => set.has(p.id));
  }
  // Skip the new LLM-generated ones (they already have rich data).
  rows = rows.filter((p) => !p.id.match(/-proj-(h-care-navigator|h-rx-finops-agent|r-prt-engine|r-lifesight-copilot|r-derisking-telemetry|t-skills-inference|t-pay-equity-agent|b-submission-triage|b-renewal-retention|ict-radar-genai|bda-member-service-agent|re-funded-re-compliance|re-climate-cat-pricing|gss-ops-telemetry|gss-vendor-risk|lc-policy-as-code|lc-reg-horizon-scanner|lc-clm-genai|d-agentic-platform|d-data-quality-self-heal|c-blast-radius-agent|c-zero-trust-identity|f-finops-agent|f-esg-disclosure)$/));
  return rows;
}

async function hasRows(pool: Pool, table: string, projectId: string): Promise<boolean> {
  const r = await pool.query(`SELECT 1 FROM ${table} WHERE project_id=$1 LIMIT 1`, [projectId]);
  return (r.rowCount ?? 0) > 0;
}
async function interventionExists(pool: Pool, projectId: string): Promise<boolean> {
  const r = await pool.query(`SELECT 1 FROM interventions WHERE project_id=$1 LIMIT 1`, [projectId]);
  return (r.rowCount ?? 0) > 0;
}

async function retrofitOne(pool: Pool, p: ExistingProject, traceDir: string): Promise<{ id: string; status: string; reason?: string }> {
  const [hasDeps, hasRes, hasInt] = await Promise.all([
    hasRows(pool, 'dependencies', p.id),
    hasRows(pool, 'resources', p.id),
    interventionExists(pool, p.id),
  ]);
  if (hasDeps && hasRes && hasInt) {
    return { id: p.id, status: 'skipped', reason: 'already retrofitted' };
  }
  const family = DIVISION_FAMILY[divKey(p.divisionId)] ?? 'tech-platforms';
  const seed: ProjectSeed = {
    slug: p.id.replace(`${CONFIG_ID}-proj-`, ''),
    theme: `Retrofit existing project "${p.name}". Re-imagine it as a credible AI / agentic-AI use case grounded in 2026 industry context. Existing description (do not contradict): ${(p.description ?? '').slice(0, 500)}`,
    family,
    configId: CONFIG_ID, companyName: COMPANY,
    divisionId: p.divisionId, divisionName: p.divisionName,
    portfolioId: p.portfolioId, portfolioName: p.portfolioName,
    valueStreamId: p.valueStreamId, valueStreamName: p.valueStreamName,
    artId: p.artId, artName: p.artName,
    teamId: p.teamId, teamName: p.teamName,
  };
  let gen;
  try {
    gen = await generateProjectFromSeed(seed);
    try { writeFileSync(join(traceDir, `${seed.slug}.json`), JSON.stringify({ seed, gen }, null, 2)); } catch {}
  } catch (e: any) {
    return { id: p.id, status: 'failed', reason: (e?.message ?? String(e)).slice(0, 200) };
  }

  const existingDesc = p.description ?? '';
  const additions: string[] = [];
  if (!existingDesc.includes('[Sources]') && gen.sourceNotes.length) additions.push(sourceBlock(gen.sourceNotes));
  if (!existingDesc.includes('[Agent Touchpoints]')) additions.push(agentBlock(gen.agentTouchpoints));
  const newDesc = additions.length ? existingDesc + additions.join('') : existingDesc;

  await pool.query(
    `UPDATE projects SET
       description = $2,
       ai_insight = COALESCE(NULLIF(ai_insight, ''), $3),
       prediction = COALESCE(NULLIF(prediction, ''), $4),
       ai_recommendation = COALESCE(NULLIF(ai_recommendation, ''), $5),
       ai_signals = COALESCE(NULLIF(ai_signals, ''), $6),
       proactive_actions = COALESCE(NULLIF(proactive_actions, ''), $7),
       risk_mitigation = COALESCE(NULLIF(risk_mitigation, ''), $8)
     WHERE id = $1`,
    [p.id, newDesc, gen.aiInsight, gen.prediction, gen.aiRecommendation,
     JSON.stringify(gen.aiSignals), JSON.stringify(gen.proactiveActions), gen.riskMitigation],
  );

  if (!(await hasRows(pool, 'dependencies', p.id))) {
    for (let di = 0; di < gen.dependencies.length; di++) {
      const d = gen.dependencies[di];
      await pool.query(
        `INSERT INTO dependencies (id, project_id, name, dependency_type, status, description, target_project_id, impact_if_delayed, config_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [`${p.id}-dep${di + 1}`, p.id, d.name, d.kind, d.status, `[${d.kind}] ${d.description} (target: ${d.target}${d.blocking ? ' · BLOCKING' : ''})`, null, d.impactIfDelayed, CONFIG_ID],
      );
    }
  }

  if (!(await hasRows(pool, 'resources', p.id))) {
    for (let ri = 0; ri < gen.resources.length; ri++) {
      const res = gen.resources[ri];
      await pool.query(
        `INSERT INTO resources (id, project_id, name, role, allocation, team, skills, cost_rate, config_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [`${p.id}-res${ri + 1}`, p.id, `${res.role} — ${res.team}`, res.role, res.allocation, res.team, JSON.stringify(res.skills), `$${res.costRatePerDayUsd}/day`, CONFIG_ID],
      );
    }
  }

  if (!(await interventionExists(pool, p.id))) {
    await pool.query(
      `INSERT INTO interventions (id, type, severity, title, description, project_id, project_name, confidence, suggested_action, impact, status, agent_source, config_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [`${p.id}-int1`, gen.intervention.type, gen.intervention.severity, gen.intervention.title, gen.intervention.description,
       p.id, p.name, String(gen.intervention.confidencePct), gen.intervention.suggestedAction, gen.intervention.impact,
       'pending', gen.intervention.agentSource, CONFIG_ID],
    );
  }

  return { id: p.id, status: 'retrofit' };
}

export interface RetrofitJobState {
  status: 'idle' | 'running' | 'done' | 'error';
  startedAt?: number; finishedAt?: number;
  total: number; processed: number;
  results: { id: string; status: string; reason?: string }[];
  currentBatch?: string[]; error?: string;
}
let state: RetrofitJobState = { status: 'idle', total: 0, processed: 0, results: [] };
export function getRetrofitJobState(): RetrofitJobState { return state; }

export async function runWtwRetrofit(opts?: { batchSize?: number; only?: string[] }): Promise<void> {
  if (state.status === 'running') throw new Error('retrofit already running');
  const batchSize = opts?.batchSize ?? 4;
  const traceDir = '.local/wtw-llm-retrofit-traces';
  try { mkdirSync(traceDir, { recursive: true }); } catch {}
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const projects = await loadProjects(pool, opts?.only);
    state = { status: 'running', startedAt: Date.now(), total: projects.length, processed: 0, results: [] };
    for (let i = 0; i < projects.length; i += batchSize) {
      const batch = projects.slice(i, i + batchSize);
      state.currentBatch = batch.map((p) => p.id);
      console.log(`[wtw-retrofit] batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(projects.length / batchSize)}: ${state.currentBatch.join(', ')}`);
      const out = await Promise.all(batch.map((p) => retrofitOne(pool, p, traceDir)));
      state.results.push(...out);
      state.processed += out.length;
      for (const r of out) console.log(`[wtw-retrofit]   ${r.id}: ${r.status}${r.reason ? ' (' + r.reason + ')' : ''}`);
    }
    state.status = 'done'; state.finishedAt = Date.now(); state.currentBatch = undefined;
    const ok = state.results.filter((r) => r.status === 'retrofit').length;
    const failed = state.results.filter((r) => r.status === 'failed').length;
    console.log(`[wtw-retrofit] done — retrofit=${ok} failed=${failed}`);
  } catch (e: any) {
    state.status = 'error'; state.finishedAt = Date.now(); state.error = e?.message ?? String(e);
    console.error('[wtw-retrofit] aborted:', state.error);
  } finally {
    try { await pool.end(); } catch {}
  }
}
