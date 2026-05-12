import { Pool } from 'pg';
import Anthropic from '@anthropic-ai/sdk';
import { randomUUID } from 'crypto';

const TOKIO = '46a7ab82-d8f9-4efa-9cfa-ae043321960c';
const CONCURRENCY = parseInt(process.env.CONCURRENCY || '8', 10);
const ONLY = process.env.ONLY?.split(',');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const anthropic = new Anthropic({
  apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
});

interface Proj {
  id: string; name: string; description: string; status: string;
  division_id: string; division_name: string | null;
  start_date: Date | null; end_date: Date | null;
  budget_total: string | null; budget_unit: string | null;
  okr_objective: string | null;
}

const SYSTEM = `You are a senior transformation strategist at Tokio Marine Holdings. You re-cast existing portfolio projects as flagship AI/Agentic use cases that knock the socks off a Tokio Marine infrastructure executive visiting from Japan. Every project must connect Observability, FinOps, Governance (Policy-as-Code/SOPs), OCM, and Service Management agents — showing relationships, blast-radius, and incident-routing.

Use REAL Tokio Marine context: TMR Re strategic equity unwinding, FY27 cross-shareholding reduction, ESR transition, Satoru Komiya (Group CEO), MTP2026 plan, segments (TMNF Domestic Non-Life, TMNL Domestic Life, International Insurance subdivided into North America (PHLY/TMHCC/DFG), Europe & Lloyd's (Kiln/TMHCC EU), Asia & Middle East, South & Central America, Reinsurance (TMR Re), and Financial & Other Businesses).

Return ONLY a single JSON object (no fences, no prose) with these fields:
{
  "description": "string — 2-3 sentences, AI/Agentic angle specific to the project",
  "ai_recommendation": "string — 1-2 sentences, the agentic move the system recommends",
  "ai_insight": "string — 1 sentence pattern observation",
  "ai_signals": "string — comma-separated 3-5 telemetry signals (e.g., 'cost-drift +12%, blast-radius score 0.34, SOP-compliance 96%')",
  "key_outcomes": "string — semicolon-separated 3 measurable outcomes",
  "risk_mitigation": "string — 1-2 sentences, agent-collaboration angle",
  "narrative": "string — 4-6 sentences of executive-facing project narrative weaving in agentic AI capability and inter-agent collaboration",
  "risks": [
    {"name": "string ending with ' [Agent: <one of: observability|finops|governance|ocm|security|service-management>]'", "probability": "low|medium|high", "impact": "low|medium|high", "status": "open|mitigating|monitoring|closed", "mitigation": "string — concrete countermeasure invoking the named agent", "owner": "string — role title"},
    "... 3 entries total, MUST cover at least 3 different agents"
  ],
  "dependencies": [
    {"name": "string", "dependency_type": "technical|governance|ocm|finops|security|business", "status": "on-track|at-risk|blocked", "description": "string — 1-2 sentences", "impact_if_delayed": "string", "target_kind": "cross-project|governance|ocm|finops|observability"},
    "... 2 entries total, at least one must be governance OR ocm OR finops"
  ]
}

Be SPECIFIC. No filler. Every risk and dependency must reference Tokio Marine business context, not generic IT terms.`;

async function gen(p: Proj): Promise<any> {
  const userPrompt = `Existing project to recast as an AI/Agentic flagship use case:
Name: ${p.name}
Current description: ${p.description || '(none)'}
Status: ${p.status}
Division: ${p.division_name || p.division_id}
Timeline: ${p.start_date?.toISOString().slice(0,10) || '?'} → ${p.end_date?.toISOString().slice(0,10) || '?'}
Budget: ${p.budget_total ?? '?'} ${p.budget_unit ?? ''}
OKR objective (if any): ${p.okr_objective || '(none)'}

Recast this so an Infrastructure executive from Tokyo would say "wow." Show how Observability + FinOps + Governance + OCM agents collaborate around this project. Include blast-radius reasoning where relevant.`;

  const resp = await anthropic.messages.create({
    model: 'claude-haiku-4-5',
    max_tokens: 4096,
    system: SYSTEM,
    messages: [
      { role: 'user', content: userPrompt },
      { role: 'assistant', content: '{' },  // prefill to force JSON-only output
    ],
  });
  const text = resp.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map(b => b.text).join('').trim();
  let raw = '{' + text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  try {
    return JSON.parse(raw);
  } catch (_e) {
    // Salvage: trim at last well-balanced }
    const lastBrace = raw.lastIndexOf('}');
    if (lastBrace > 0) {
      try { return JSON.parse(raw.slice(0, lastBrace + 1)); } catch {}
    }
    // Last-resort: progressively trim trailing chars until parse succeeds
    for (let cut = raw.length - 1; cut > raw.length - 500 && cut > 0; cut--) {
      const candidate = raw.slice(0, cut).replace(/,\s*$/, '') + (raw[0] === '[' ? ']' : '}');
      try { return JSON.parse(candidate); } catch {}
    }
    throw new Error(`unparseable JSON (${raw.length} chars)`);
  }
}

async function applyOne(p: Proj): Promise<{ ok: boolean; msg: string }> {
  try {
    const j = await gen(p);
    if (!Array.isArray(j.risks) || j.risks.length < 3) throw new Error('risks <3');
    if (!Array.isArray(j.dependencies) || j.dependencies.length < 2) throw new Error('deps <2');

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // 1. Update project
      await client.query(
        `UPDATE projects SET
            description       = $1,
            ai_recommendation = $2,
            ai_insight        = $3,
            ai_signals        = $4,
            key_outcomes      = $5,
            risk_mitigation   = $6
          WHERE id = $7 AND config_id = $8`,
        [j.description, j.ai_recommendation, j.ai_insight, j.ai_signals,
         j.key_outcomes, j.risk_mitigation, p.id, TOKIO]
      );

      // 2. Stash narrative on portfolio_theme if empty (no narrative column)
      await client.query(
        `UPDATE projects SET portfolio_theme = COALESCE(NULLIF(portfolio_theme,''), $1)
          WHERE id=$2 AND config_id=$3`,
        [j.narrative.slice(0, 500), p.id, TOKIO]
      );

      // 3. Insert agent-tagged risks (idempotent on (project_id, name))
      for (const r of j.risks.slice(0, 3)) {
        await client.query(
          `INSERT INTO risks (id, project_id, name, probability, impact, status, mitigation, owner, config_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT DO NOTHING`,
          [randomUUID(), p.id, r.name, r.probability, r.impact, r.status, r.mitigation, r.owner, TOKIO]
        );
      }

      // 4. Insert cross-project / governance / ocm dependencies
      for (const d of j.dependencies.slice(0, 2)) {
        // Map target_kind to a target_project_id within Tokio's portfolio if cross-project,
        // otherwise leave NULL (governance/ocm/finops/observability are non-project deps).
        let target_project_id: string | null = null;
        if (d.target_kind === 'cross-project') {
          // pick another Tokio project at random (deterministic by hashing name)
          const r = await client.query<{ id: string }>(
            `SELECT id FROM projects WHERE config_id=$1 AND id<>$2 ORDER BY md5(id||$3) LIMIT 1`,
            [TOKIO, p.id, d.name]
          );
          target_project_id = r.rows[0]?.id ?? null;
        }
        await client.query(
          `INSERT INTO dependencies (id, project_id, name, dependency_type, status, description, target_project_id, impact_if_delayed, config_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT DO NOTHING`,
          [randomUUID(), p.id, d.name, d.dependency_type, d.status, d.description, target_project_id, d.impact_if_delayed, TOKIO]
        );
      }

      await client.query('COMMIT');
      return { ok: true, msg: `risks=${j.risks.length} deps=${j.dependencies.length}` };
    } catch (e: any) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  } catch (e: any) {
    return { ok: false, msg: e.message };
  }
}

async function main() {
  const where = ONLY ? `AND p.id = ANY($2::text[])` : '';
  const params: any[] = [TOKIO];
  if (ONLY) params.push(ONLY);
  const { rows } = await pool.query<Proj>(
    `SELECT p.id, p.name, p.description, p.status, p.division_id,
            d.name AS division_name, p.start_date, p.end_date,
            p.budget_total, p.budget_unit, p.okr_objective
       FROM projects p
       LEFT JOIN divisions d ON d.id = p.division_id
      WHERE p.config_id = $1 ${where}
      ORDER BY p.name`,
    params
  );
  console.log(`Enriching ${rows.length} Tokio projects (concurrency=${CONCURRENCY})`);

  let ok = 0, fail = 0, idx = 0;
  async function worker() {
    while (true) {
      const my = idx++;
      if (my >= rows.length) return;
      const p = rows[my];
      const t0 = Date.now();
      const res = await applyOne(p);
      const dt = ((Date.now() - t0) / 1000).toFixed(1);
      const tag = res.ok ? 'OK' : 'FAIL';
      if (res.ok) ok++; else fail++;
      console.log(`  [${my+1}/${rows.length}] ${tag} ${dt}s ${p.name.slice(0,50)} — ${res.msg}`);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  const after = await pool.query(
    `SELECT
       (SELECT count(*) FROM projects WHERE config_id=$1 AND ai_recommendation IS NOT NULL AND length(ai_recommendation)>20) enriched_projects,
       (SELECT count(*) FROM risks WHERE config_id=$1) total_risks,
       (SELECT count(*) FROM risks WHERE config_id=$1 AND name LIKE '%[Agent:%') agent_tagged_risks,
       (SELECT count(*) FROM dependencies WHERE config_id=$1) total_deps,
       (SELECT count(*) FROM dependencies WHERE config_id=$1 AND dependency_type IN ('governance','ocm','finops','security')) agent_deps`,
    [TOKIO]
  );
  console.log(`\nDone: ${ok} OK, ${fail} FAIL`);
  console.log('After:', after.rows[0]);
  await pool.end();
}

main().catch(e => { console.error(e); process.exit(1); });
