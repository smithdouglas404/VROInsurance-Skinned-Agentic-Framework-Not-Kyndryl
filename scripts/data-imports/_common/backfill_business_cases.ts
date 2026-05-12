import { Pool } from 'pg';
import Anthropic from '@anthropic-ai/sdk';

const TENANT = process.env.TENANT_ID;
const COMPANY = process.env.COMPANY_NAME;
const REGULATORY_REGION = process.env.REGULATORY_REGION || 'the company\'s primary operating geography';
if (!TENANT || !COMPANY) {
  console.error('TENANT_ID and COMPANY_NAME env vars required');
  process.exit(2);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const anthropic = new Anthropic({
  apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
});

interface BC {
  id: string; name: string; description: string; category: string;
  division_name: string; status: string; risk_level: string;
  investment: string; expected_roi: string; npv: string; irr: string;
  payback_period: string; sponsor: string; ai_score: number;
}

const SYSTEM = `You are a transformation portfolio analyst. For the given business case, produce a single JSON object with the following 6 fields. Output ONLY the JSON object, no prose, no fences.

Fields and shapes:
- benefit_categories: array of {type: "revenue"|"cost-savings"|"risk-reduction"|"capability", label: string, value: number(USD)}; 4 entries totaling roughly 0.7-1.5x the investment*expected_roi.
- investment_breakdown: array of {category: string, capex: number, opex: number, year1: number, year2: number, year3: number}; 3-4 entries summing to ~investment.
- pipeline_schedule: array of {phase: string, plannedStart: "YYYY-MM-DD", plannedEnd: "YYYY-MM-DD", confidence: 0-100, dependencies: string[], riskFactors: string[], resourceConflicts: string[]}; 4 phases (Discovery, Design, Build, Rollout) spanning the payback period starting 2026-01-01.
- ai_recommendations: array of {type: "improvement"|"risk"|"opportunity", text: string, impact: string}; exactly 3 entries.
- linked_projects: array of strings; 1-3 related project names from this division.
- regulatory_impact: string (1-2 sentences specific to ${REGULATORY_REGION}).

All content MUST be specific to ${COMPANY}, the named business case, and its division. No placeholders, no generic verbiage.`;

async function gen(bc: BC): Promise<any> {
  const userPrompt = `Business case:
Name: ${bc.name}
Description: ${bc.description}
Category: ${bc.category}
Division: ${bc.division_name}
Status: ${bc.status} | Risk: ${bc.risk_level}
Investment: ${bc.investment} | Expected ROI: ${bc.expected_roi} | NPV: ${bc.npv} | IRR: ${bc.irr} | Payback: ${bc.payback_period}
Sponsor: ${bc.sponsor}
AI score: ${bc.ai_score}`;

  const resp = await anthropic.messages.create({
    model: 'claude-haiku-4-5',
    max_tokens: 4096,
    system: SYSTEM,
    messages: [
      { role: 'user', content: userPrompt },
      { role: 'assistant', content: '{' },
    ],
  });
  const text = resp.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map(b => b.text).join('').trim();
  let raw = '{' + text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  try { return JSON.parse(raw); } catch {
    const last = raw.lastIndexOf('}');
    if (last > 0) { try { return JSON.parse(raw.slice(0, last + 1)); } catch {} }
    throw new Error(`unparseable JSON (${raw.length} chars)`);
  }
}

async function applyOne(bc: BC) {
  const j = await gen(bc);
  const required = ['benefit_categories','investment_breakdown','pipeline_schedule','ai_recommendations','linked_projects','regulatory_impact'];
  for (const k of required) if (!(k in j)) throw new Error(`missing field ${k}`);
  await pool.query(
    `UPDATE business_cases SET
        benefit_categories = $1::jsonb,
        investment_breakdown = $2::jsonb,
        pipeline_schedule = $3::jsonb,
        ai_recommendations = $4::jsonb,
        linked_projects = $5,
        regulatory_impact = $6
      WHERE id = $7 AND config_id = $8`,
    [
      JSON.stringify(j.benefit_categories),
      JSON.stringify(j.investment_breakdown),
      JSON.stringify(j.pipeline_schedule),
      JSON.stringify(j.ai_recommendations),
      j.linked_projects,
      j.regulatory_impact,
      bc.id,
      TENANT,
    ]
  );
}

async function main() {
  const { rows } = await pool.query<BC>(
    `SELECT id, name, description, category, division_name, status, risk_level,
            investment::text, expected_roi::text, npv::text, irr::text, payback_period::text,
            sponsor, ai_score
       FROM business_cases
      WHERE config_id = $1
        AND (benefit_categories IS NULL OR benefit_categories::text IN ('','[]','{}','null')
          OR investment_breakdown IS NULL OR investment_breakdown::text IN ('','[]','{}','null')
          OR pipeline_schedule IS NULL OR pipeline_schedule::text IN ('','[]','{}','null')
          OR ai_recommendations IS NULL OR ai_recommendations::text IN ('','[]','{}','null')
          OR regulatory_impact IS NULL OR regulatory_impact = '')
      ORDER BY name`,
    [TENANT]
  );
  console.log(`[${COMPANY}] ${rows.length} business cases need backfill`);

  // Run with concurrency=4 (small batches, 5–10 BCs typical)
  const CONC = 4;
  let i = 0; let ok = 0; let fail = 0;
  async function worker() {
    while (i < rows.length) {
      const idx = i++; const bc = rows[idx];
      const t0 = Date.now();
      try {
        await applyOne(bc);
        console.log(`  [${idx + 1}/${rows.length}] OK ${((Date.now() - t0)/1000).toFixed(1)}s ${bc.name.slice(0, 60)}`);
        ok++;
      } catch (e: any) {
        console.log(`  [${idx + 1}/${rows.length}] FAIL ${bc.name.slice(0, 60)} — ${e.message}`);
        fail++;
      }
    }
  }
  await Promise.all(Array.from({ length: CONC }, worker));
  console.log(`Done: ${ok} OK, ${fail} FAIL`);

  const after = await pool.query(
    `SELECT count(*) total,
            count(*) FILTER (WHERE benefit_categories IS NOT NULL AND benefit_categories::text NOT IN ('[]','{}','null')) AS benefits,
            count(*) FILTER (WHERE regulatory_impact IS NOT NULL AND regulatory_impact <> '') AS reg_impact
       FROM business_cases WHERE config_id = $1`,
    [TENANT]
  );
  console.log('AFTER:', after.rows[0]);
  await pool.end();
}

main().catch(e => { console.error(e); process.exit(1); });
