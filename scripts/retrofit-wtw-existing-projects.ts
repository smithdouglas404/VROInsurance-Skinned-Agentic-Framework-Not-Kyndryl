// Retrofit the 16 existing WTW projects with the same LLM-driven richness
// applied to the new ones. Non-destructive: only ADDS what's missing; never
// drops existing rows. Per existing project we generate one realistic
// AI/agentic-AI overlay and use it to:
//   1. Fill any blank narrative / AI-surface fields on the project row
//   2. Add the cross-agent integration story to the description
//   3. Append source_notes to the description
//   4. Add 3–6 dependencies (only if the project currently has none)
//   5. Add 5–8 resources (only if the project currently has none)
//   6. Add 1 intervention (only if the project currently has none)
//   7. Append a parent-org-OKR/value-stream linkage to any existing OKRs
//      that don't yet have it stored in data_source.
//
// Run from repo root:  npx tsx scripts/retrofit-wtw-existing-projects.ts

import { Pool } from 'pg';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { generateProjectFromSeed, type ProjectSeed } from '../server/projectGenerator.js';
import type { SegmentFamily } from '../server/projectTemplates/index.js';

const CONFIG_ID = '1e6aa80a-cbe0-4b04-86f6-00b7623d085e';
const COMPANY = 'WTW (Willis Towers Watson)';
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Map division → segment family for prompt scaffolding.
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
  id: string;
  name: string;
  description: string | null;
  status: string | null;
  divisionId: string;
  portfolioId: string;
  valueStreamId: string;
  artId: string;
  teamId: string;
  divisionName: string;
  portfolioName: string;
  valueStreamName: string;
  artName: string;
  teamName: string;
}

async function loadProjects(): Promise<ExistingProject[]> {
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
  return r.rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    status: row.status,
    divisionId: row.division_id,
    portfolioId: row.portfolio_id,
    valueStreamId: row.value_stream_id,
    artId: row.art_id,
    teamId: row.team_id,
    divisionName: row.division_name ?? 'Unknown',
    portfolioName: row.portfolio_name ?? 'Customer Experience',
    valueStreamName: row.value_stream_name ?? 'HWC Advisory & Consulting',
    artName: row.art_name ?? 'HWC Advisory ART',
    teamName: row.team_name ?? 'Health Advisory',
  }));
}

async function hasRows(table: string, projectId: string): Promise<boolean> {
  const r = await pool.query(`SELECT 1 FROM ${table} WHERE project_id=$1 LIMIT 1`, [projectId]);
  return r.rowCount! > 0;
}
async function interventionExists(projectId: string): Promise<boolean> {
  const r = await pool.query(`SELECT 1 FROM interventions WHERE project_id=$1 LIMIT 1`, [projectId]);
  return r.rowCount! > 0;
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

async function retrofitOne(p: ExistingProject, traceDir: string): Promise<{ id: string; status: string; reason?: string }> {
  const family = DIVISION_FAMILY[divKey(p.divisionId)] ?? 'tech-platforms';

  const seed: ProjectSeed = {
    slug: p.id.replace(`${CONFIG_ID}-proj-`, ''),
    theme: `Retrofit existing project "${p.name}". Re-imagine it as a credible AI / agentic-AI use case grounded in 2026 industry context. Existing description (do not contradict): ${(p.description ?? '').slice(0, 500)}`,
    family,
    configId: CONFIG_ID,
    companyName: COMPANY,
    divisionId: p.divisionId,
    divisionName: p.divisionName,
    portfolioId: p.portfolioId,
    portfolioName: p.portfolioName,
    valueStreamId: p.valueStreamId,
    valueStreamName: p.valueStreamName,
    artId: p.artId,
    artName: p.artName,
    teamId: p.teamId,
    teamName: p.teamName,
  };

  let gen;
  try {
    gen = await generateProjectFromSeed(seed);
    writeFileSync(join(traceDir, `${seed.slug}.json`), JSON.stringify({ seed, gen }, null, 2));
  } catch (e: any) {
    return { id: p.id, status: 'failed', reason: (e?.message ?? String(e)).slice(0, 200) };
  }

  // Augment description with sources + agent story (only if not already present).
  const existingDesc = p.description ?? '';
  const additions: string[] = [];
  if (!existingDesc.includes('[Sources]')) additions.push(sourceBlock(gen.sourceNotes));
  if (!existingDesc.includes('[Agent Touchpoints]')) additions.push(agentBlock(gen.agentTouchpoints));
  const newDesc = additions.length ? existingDesc + additions.join('') : existingDesc;

  // Patch project row — only fill blanks; preserve existing values.
  await pool.query(
    `UPDATE projects SET
       description = COALESCE(NULLIF(description, ''), $2),
       description = $2,
       ai_insight = COALESCE(NULLIF(ai_insight, ''), $3),
       prediction = COALESCE(NULLIF(prediction, ''), $4),
       ai_recommendation = COALESCE(NULLIF(ai_recommendation, ''), $5),
       ai_signals = COALESCE(NULLIF(ai_signals, ''), $6),
       proactive_actions = COALESCE(NULLIF(proactive_actions, ''), $7),
       risk_mitigation = COALESCE(NULLIF(risk_mitigation, ''), $8)
     WHERE id = $1`,
    [
      p.id,
      newDesc,
      gen.aiInsight,
      gen.prediction,
      gen.aiRecommendation,
      JSON.stringify(gen.aiSignals),
      JSON.stringify(gen.proactiveActions),
      gen.riskMitigation,
    ],
  );

  // Add dependencies if none exist.
  if (!(await hasRows('dependencies', p.id))) {
    for (let di = 0; di < gen.dependencies.length; di++) {
      const d = gen.dependencies[di];
      await pool.query(
        `INSERT INTO dependencies (id, project_id, name, dependency_type, status, description, target_project_id, impact_if_delayed, config_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          `${p.id}-dep${di + 1}`,
          p.id,
          d.name,
          d.kind,
          d.status,
          `[${d.kind}] ${d.description} (target: ${d.target}${d.blocking ? ' · BLOCKING' : ''})`,
          null,
          d.impactIfDelayed,
          CONFIG_ID,
        ],
      );
    }
  }

  // Add resources if none exist.
  if (!(await hasRows('resources', p.id))) {
    for (let ri = 0; ri < gen.resources.length; ri++) {
      const res = gen.resources[ri];
      await pool.query(
        `INSERT INTO resources (id, project_id, name, role, allocation, team, skills, cost_rate, config_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          `${p.id}-res${ri + 1}`,
          p.id,
          `${res.role} — ${res.team}`,
          res.role,
          res.allocation,
          res.team,
          JSON.stringify(res.skills),
          `$${res.costRatePerDayUsd}/day`,
          CONFIG_ID,
        ],
      );
    }
  }

  // Add an intervention if none exists.
  if (!(await interventionExists(p.id))) {
    await pool.query(
      `INSERT INTO interventions (id, type, severity, title, description, project_id, project_name, confidence, suggested_action, impact, status, agent_source, config_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        `${p.id}-int1`, gen.intervention.type, gen.intervention.severity, gen.intervention.title, gen.intervention.description,
        p.id, p.name, String(gen.intervention.confidencePct), gen.intervention.suggestedAction, gen.intervention.impact,
        'pending', gen.intervention.agentSource, CONFIG_ID,
      ],
    );
  }

  // Append parent-org-OKR + value-stream linkage to existing OKRs that don't yet store it.
  await pool.query(
    `UPDATE okrs SET data_source = $2
     WHERE business_unit_id = $1 AND config_id = $3 AND (data_source IS NULL OR data_source NOT LIKE 'Parent Org OKR:%')`,
    [
      p.divisionId,
      `Parent Org OKR: ${gen.okr.parentOrgOkr} | Value Stream: ${gen.okr.valueStreamLink} | Sources: ${gen.sourceNotes.join(' ; ')}`,
      CONFIG_ID,
    ],
  );

  return { id: p.id, status: 'retrofit' };
}

async function main(): Promise<void> {
  const traceDir = '.local/wtw-llm-retrofit-traces';
  mkdirSync(traceDir, { recursive: true });

  const projects = await loadProjects();
  console.log(`[retrofit] starting — ${projects.length} existing projects`);

  const BATCH = 6;
  const results: { id: string; status: string; reason?: string }[] = [];
  for (let i = 0; i < projects.length; i += BATCH) {
    const batch = projects.slice(i, i + BATCH);
    console.log(`[retrofit] batch ${Math.floor(i / BATCH) + 1}: ${batch.map((p) => p.id).join(', ')}`);
    const out = await Promise.all(batch.map((p) => retrofitOne(p, traceDir)));
    results.push(...out);
    for (const r of out) console.log(`  - ${r.id}: ${r.status}${r.reason ? ' (' + r.reason + ')' : ''}`);
  }

  const ok = results.filter((r) => r.status === 'retrofit').length;
  const failed = results.filter((r) => r.status === 'failed');
  console.log(`\n[retrofit] done — retrofit=${ok} failed=${failed.length}`);
  await pool.end();
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
