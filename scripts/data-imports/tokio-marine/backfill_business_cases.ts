import { Pool } from 'pg';
import Anthropic from '@anthropic-ai/sdk';

const TOKIO = '46a7ab82-d8f9-4efa-9cfa-ae043321960c';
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
- regulatory_impact: string (1-2 sentences specific to insurance/financial regulation in the relevant geography).

All content MUST be specific to Tokio Marine, the named business case, and its division. No placeholders.`;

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
    max_tokens: 3000,
    system: SYSTEM,
    messages: [{ role: 'user', content: userPrompt }],
  });
  const text = resp.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map(b => b.text).join('').trim();
  // strip optional fences
  const stripped = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  return JSON.parse(stripped);
}

async function main() {
  const { rows } = await pool.query<BC>(
    `SELECT id, name, description, category, division_name, status, risk_level,
            investment::text, expected_roi::text, npv::text, irr::text, payback_period::text,
            sponsor, ai_score
       FROM business_cases
      WHERE config_id = $1 AND benefit_categories IS NULL
      ORDER BY name`,
    [TOKIO]
  );
  console.log(`Found ${rows.length} Tokio business cases needing backfill`);

  for (const bc of rows) {
    process.stdout.write(`  ${bc.name.slice(0, 60)} ... `);
    try {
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
          TOKIO,
        ]
      );
      console.log('OK');
    } catch (e: any) {
      console.log(`FAIL: ${e.message}`);
    }
  }

  const after = await pool.query(
    `SELECT count(*) total,
            count(benefit_categories) bc, count(investment_breakdown) ib,
            count(pipeline_schedule) ps, count(ai_recommendations) air,
            count(linked_projects) lp, count(regulatory_impact) ri
       FROM business_cases WHERE config_id = $1`,
    [TOKIO]
  );
  console.log('AFTER:', after.rows[0]);
  await pool.end();
}

main().catch(e => { console.error(e); process.exit(1); });
