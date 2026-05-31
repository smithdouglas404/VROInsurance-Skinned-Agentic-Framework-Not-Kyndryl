// Tenant-wide LLM project regenerator. For every existing project in a tenant
// it (a) pulls existing context (name, division, portfolio, value stream, ART,
// team, current dep state), (b) builds a ProjectSeed with tenant-specific
// cultural framing, (c) calls Anthropic via generateProjectFromSeed, (d) deletes
// all denormalized child rows for that project, (e) re-inserts them from the
// LLM output.
//
// Idempotent for a single project: re-running on the same project produces a
// fresh narrative and replaces the prior children. Background-job-shaped so
// long Anthropic chains aren't reaped by the request lifecycle.

import { Pool } from 'pg';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { generateProjectFromSeed, type ProjectSeed, type GeneratedProject } from './projectGenerator.js';
import type { SegmentFamily } from './projectTemplates/index.js';
import { normalizeKpiCategory } from './wtwLlmSeeder.js';

interface ExistingProjectContext {
  projectId: string;
  configId: string;
  name: string;
  divisionId: string | null;
  divisionName: string;
  businessUnitId: string | null;
  portfolioId: string | null;
  portfolioName: string;
  valueStreamId: string | null;
  valueStreamName: string;
  artId: string | null;
  artName: string;
  teamId: string | null;
  status: string;
  redDeps: number;
  warnDeps: number;
}

interface TenantPlan {
  slug: string;
  configId: string;
  companyName: string;
  culturalFraming: string;       // prepended to every theme so the LLM honors local style
  defaults: {                    // fallbacks when an existing project has nulls
    portfolioId: string;
    portfolioName: string;
    valueStreamId: string;
    valueStreamName: string;
    artId: string;
    artName: string;
    teamId: string;
  };
  defaultFamily: SegmentFamily;
}

const TENANT_PLANS: Record<string, TenantPlan> = {
  tokio: {
    slug: 'tokio',
    configId: '46a7ab82-d8f9-4efa-9cfa-ae043321960c',
    companyName: 'Tokio Marine Holdings',
    culturalFraming:
      'Japanese enterprise context — apply Tokio Marine cultural conventions: nemawashi-style stakeholder build-up, monozukuri quality discipline, kaizen iteration, FSA / JFSA disclosure rigor, Solvency II / IFRS-17 alignment, three-line-of-defense risk governance. Where applicable, use Japanese-language project framing (TMNL, TMNF, IFFCO-Tokio, TMR Re, Kiln, PHLY, HCC, DFG subsidiary names) and reference the Mid-Term Plan 2026 / MTP2026 strategic agenda.',
    defaults: {
      portfolioId: '46a7ab82-d8f9-4efa-9cfa-ae043321960c-operational-excellence',
      portfolioName: 'Operational Excellence',
      valueStreamId: '46a7ab82-d8f9-4efa-9cfa-ae043321960c-vs-seg-international',
      valueStreamName: 'International Insurance',
      artId: '46a7ab82-d8f9-4efa-9cfa-ae043321960c-art-default',
      artName: 'Tokio Marine Transformation ART',
      teamId: '46a7ab82-d8f9-4efa-9cfa-ae043321960c-team-default',
    },
    defaultFamily: 'tech-platforms',
  },
  liverpool: {
    slug: 'liverpool',
    configId: 'cac6422f-be22-4214-af1a-78b3ca679286',
    companyName: 'Liverpool Victoria Financial Services Limited',
    culturalFraming:
      'UK life & pensions mutual context — apply LV= cultural conventions: PRA / FCA Consumer Duty rigor, IFRS-17 + Solvency II UK alignment, with-profits fund governance, member-owned mutual stewardship, ICOBS / CASS retail-conduct framing, GIRO actuarial discipline. Reference real LV= product lines (Pensions, Annuities, Life, Income Protection) and recent Bain Capital ownership context.',
    defaults: {
      portfolioId: '6cc01646-ef13-4532-995d-696a49dbef51',
      portfolioName: 'LV= Group Strategic Portfolio FY26',
      valueStreamId: 'faf75148-e30b-42c7-997d-bb43b2729b22',
      valueStreamName: 'Net-Zero Operations',
      artId: 'cac6422f-be22-4214-af1a-78b3ca679286-art-default',
      artName: 'LV= Transformation ART',
      teamId: 'cac6422f-be22-4214-af1a-78b3ca679286-team-default',
    },
    defaultFamily: 'retirement',
  },
  burns: {
    slug: 'burns',
    configId: '07b2d006-615e-48d8-a1e0-1a00951b2159',
    companyName: 'Burns & McDonnell, Inc',
    culturalFraming:
      'US engineering / construction / 100% employee-owned ESOP context — apply Burns & McDonnell cultural conventions: integrated EPC delivery (engineer-procure-construct), safety-first OSHA discipline, owner-operator stewardship, NERC / FERC compliance for power, AWWA for water, IEEE for electrical, MISO/PJM/CAISO grid integration, civil + structural quality gates, EPA NEPA permitting realism. Reference real practices (Transmission & Distribution, Power Generation, Process & Industrial, Aviation, Environmental, Federal, Construction Services) and recent megaprojects.',
    defaults: {
      portfolioId: '07b2d006-615e-48d8-a1e0-1a00951b2159-operational-excellence',
      portfolioName: 'Operational Excellence',
      valueStreamId: '07b2d006-615e-48d8-a1e0-1a00951b2159-vs-default',
      valueStreamName: 'B&Mc Project Delivery',
      artId: '07b2d006-615e-48d8-a1e0-1a00951b2159-art-default',
      artName: 'Burns & McDonnell Delivery ART',
      teamId: '07b2d006-615e-48d8-a1e0-1a00951b2159-team-default',
    },
    defaultFamily: 'tech-platforms',
  },
  wtw: {
    slug: 'wtw',
    configId: '1e6aa80a-cbe0-4b04-86f6-00b7623d085e',
    companyName: 'WTW (Willis Towers Watson)',
    culturalFraming:
      'Global broker-consulting context — apply WTW cultural conventions: HWC + R&B segment discipline, Lifesight / Cushon / Newfront platform plays, Radar / ResQ analytics rigor, Bermuda BSCR / UK PRA disclosure, Investment Solutions OCIO governance, GST global service hubs.',
    defaults: {
      portfolioId: '1e6aa80a-cbe0-4b04-86f6-00b7623d085e-operational-excellence',
      portfolioName: 'Operational Excellence',
      valueStreamId: '1e6aa80a-cbe0-4b04-86f6-00b7623d085e-vs-enterprise-ops',
      valueStreamName: 'Enterprise Operations & Transformation',
      artId: '1e6aa80a-cbe0-4b04-86f6-00b7623d085e-art-transform',
      artName: 'Transformation ART',
      teamId: '1e6aa80a-cbe0-4b04-86f6-00b7623d085e-team-gst-ops',
    },
    defaultFamily: 'tech-platforms',
  },
  chubb: {
    slug: 'chubb',
    configId: '7336d2ca-cc42-459b-9182-f64d79375e29',
    companyName: 'Chubb Limited',
    culturalFraming:
      'Global P&C + reinsurance underwriter context (NYSE: CB) — apply Chubb cultural conventions: disciplined underwriting and cycle-management rigor, "craftsmanship of underwriting" culture under Evan Greenberg, conservative reserve and capital stewardship. Span North America Commercial P&C, North America Personal P&C, North America Agricultural (Rain & Hail / crop), Overseas General (Asia-Pacific, Latin America, Europe), Global Reinsurance, and Life. Honor real regulatory frameworks: US NAIC RBC + state DOIs, NYDFS, Bermuda Monetary Authority (BSCR), Swiss FINMA, IFRS-17, Solvency II, Lloyd\'s market discipline. Reference real peers (AIG, Travelers, Zurich, AXA XL, The Hartford), real platforms (Chubb Studio embedded insurance, Chubb Business Services), and current 2026 industry events (climate-cat severity, social inflation, casualty reserving, GenAI underwriting).',
    defaults: {
      portfolioId: '7336d2ca-cc42-459b-9182-f64d79375e29-operational-excellence',
      portfolioName: 'Operational Excellence',
      valueStreamId: '7336d2ca-cc42-459b-9182-f64d79375e29-vs-na-commercial-pc',
      valueStreamName: 'North America Commercial P&C Insurance',
      artId: '7336d2ca-cc42-459b-9182-f64d79375e29-art-na-commercial-pc-tech',
      artName: 'North America Commercial P&C Insurance Technology ART',
      teamId: '7336d2ca-cc42-459b-9182-f64d79375e29-team-na-commercial-pc-0-1',
    },
    defaultFamily: 'tech-platforms',
  },
};

// Heuristic to pick a SegmentFamily template based on project name keywords.
function inferFamily(name: string): SegmentFamily {
  const n = name.toLowerCase();
  if (/health|benefit|wellness|medical|pharma/.test(n)) return 'health-benefits';
  if (/pension|retirement|annuity|life insurance|prt|de-risk|lifesight/.test(n)) return 'retirement';
  if (/talent|skills|comp|reward|hr|payroll|workforce/.test(n)) return 'hr-consulting';
  if (/broking|placement|submission|carrier|commercial risk|risk transfer/.test(n)) return 'insurance-broking';
  if (/cyber|zero.?trust|threat|vuln|csirt|sec ops|siem/.test(n)) return 'cyber-security';
  if (/regulat|compliance|govern|audit|disclosure|policy.?as.?code|consumer duty|ifrs|solvency|fsa|sec |basel|dora/.test(n)) return 'regulatory-compliance';
  if (/data|analytic|model|ml |ai |genai|copilot|llm|aiops|observ/.test(n)) return 'data-analytics-ai';
  return 'tech-platforms';
}

const sourceBlock = (notes: string[]) => `\n\n[Sources]\n- ${notes.join('\n- ')}`;
const j = (v: unknown) => JSON.stringify(v);

// ----- DELETE all child rows for a project so we can re-insert clean -----
async function purgeChildren(pool: Pool, projectId: string): Promise<void> {
  // Order matters where there are FKs (tasks->stories->features).
  await pool.query('DELETE FROM tasks         WHERE project_id=$1', [projectId]);
  await pool.query('DELETE FROM stories       WHERE project_id=$1', [projectId]);
  await pool.query('DELETE FROM features      WHERE project_id=$1', [projectId]);
  await pool.query('DELETE FROM milestones    WHERE project_id=$1', [projectId]);
  await pool.query('DELETE FROM risks         WHERE project_id=$1', [projectId]);
  await pool.query('DELETE FROM dependencies  WHERE project_id=$1', [projectId]);
  await pool.query('DELETE FROM resources     WHERE project_id=$1', [projectId]);
  await pool.query('DELETE FROM kpis          WHERE project_id=$1', [projectId]);
  await pool.query('DELETE FROM key_results   WHERE okr_id IN (SELECT id FROM okrs WHERE id LIKE $1)', [`${projectId}-okr%`]);
  await pool.query('DELETE FROM okrs          WHERE id LIKE $1', [`${projectId}-okr%`]);
  await pool.query('DELETE FROM interventions WHERE project_id=$1', [projectId]);
  await pool.query('DELETE FROM project_financials WHERE project_id=$1', [projectId]);
  await pool.query('DELETE FROM epics         WHERE id=$1', [`${projectId.replace(/-proj-/, '-epic-')}`]);
  await pool.query('DELETE FROM epics         WHERE id LIKE $1', [`${projectId}-epic%`]);
}

// ----- UPDATE the project + INSERT all children from LLM output -----
async function applyGenerated(
  pool: Pool,
  ctx: ExistingProjectContext,
  seed: ProjectSeed,
  gen: GeneratedProject,
): Promise<void> {
  const projectId = ctx.projectId;
  const epicId = `${projectId}-epic`;
  // Validate FK targets actually exist; null them out otherwise so the epic
  // insert doesn't throw FK violation on a stale seed default.
  const safePortfolioId = await (async () => {
    const r = await pool.query('SELECT 1 FROM portfolios WHERE id=$1 LIMIT 1', [seed.portfolioId]);
    return r.rowCount ? seed.portfolioId : null;
  })();
  const safeValueStreamId = await (async () => {
    const r = await pool.query('SELECT 1 FROM value_streams WHERE id=$1 LIMIT 1', [seed.valueStreamId]);
    return r.rowCount ? seed.valueStreamId : null;
  })();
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
  // Defensive: LLM occasionally returns empty keyResults; synthesize one so all
  // downstream INSERTs (okrs, key_results, project.okr_*) still get populated.
  if (!gen.okr.keyResults?.length) {
    gen.okr.keyResults = [{
      description: `Achieve ${gen.epic?.name ?? gen.name} target outcomes`,
      metricName: 'Outcome attainment',
      currentValue: '0', targetValue: '100', baselineValue: '0', unit: '%',
      progressPct: gen.okr.overallProgressPct ?? 0, trend: 'stable',
      dataSource: gen.sourceNotes?.[0] ?? `${seed.companyName} program telemetry`,
    } as any];
  }
  const keyOutcomes = j(
    gen.okr.keyResults.map((kr) => ({ outcome: kr.description, progress: kr.progressPct, target: 100, unit: kr.unit })),
  );
  const agentStory = `\n\n[Agent Touchpoints]\n- Observability/AIOps: ${gen.agentTouchpoints.observability}\n- FinOps: ${gen.agentTouchpoints.finops}\n- Governance (Policy-as-Code): ${gen.agentTouchpoints.governance}\n- OCM: ${gen.agentTouchpoints.ocm}\n- Risk: ${gen.agentTouchpoints.risk}`;
  const fullDescription = description + agentStory;
  const overallProgress = Math.round((doneSp / Math.max(1, totalSp)) * 100);
  const safeStage =
    overallProgress >= 90 ? 'releasing' : overallProgress >= 25 ? 'implementing' : overallProgress >= 5 ? 'planning' : 'funnel';
  const elapsed = Math.max(1, Math.round((Date.now() - new Date(gen.startDateIso).getTime()) / (1000 * 60 * 60 * 24 * 30)));
  const total = Math.max(elapsed + 1, Math.round((new Date(gen.endDateIso).getTime() - new Date(gen.startDateIso).getTime()) / (1000 * 60 * 60 * 24 * 30)));

  // Map LLM enum to canonical project status used by the dashboard.
  const canonStatus =
    ctx.status === 'completed' ? 'completed' :
    gen.status === 'red'   ? 'critical' :
    gen.status === 'amber' ? 'at-risk'  :
    'active';

  await pool.query(
    `UPDATE projects SET
        name=$2, description=$3, status=$4, start_date=$5, end_date=$6, priority=$7,
        expected_roi=$8, roi_value=$9, art_name=$10, portfolio_theme='Grow', safe_stage=$11,
        current_pi=$12, total_pis=$13, velocity=$14, predictability=$15, flow_efficiency=$16,
        epic_id=$17, epic_name=$18, epic_progress=$19,
        budget_spent=$20, budget_total=$21, budget_unit='$M',
        okr_objective=$22, okr_key_result=$23, okr_progress=$24, ai_recommendation=$25,
        timeline_elapsed=$26, timeline_total=$27, ai_signals=$28, proactive_actions=$29, trend_data=$30, pi_trend=$31,
        deliverables_done=$32, deliverables_total=$33, next_milestone=$34,
        value_status=$35, strategic_alignment=$36, ai_insight=$37, prediction=$38, key_outcomes=$39, collaborators=$40, risk_mitigation=$41,
        scope_delivered=$42, scope_total=$43, scope_unit='story_points'
       WHERE id=$1`,
    [
      projectId, gen.name, fullDescription, canonStatus, gen.startDateIso, gen.endDateIso, gen.priority,
      `${gen.expectedRoiPct}%`, gen.expectedRoiValueM.toFixed(1), seed.artName, safeStage,
      gen.currentPi, String(gen.totalPis), String(gen.velocity), `${gen.predictabilityPct}%`, `${gen.flowEfficiencyPct}%`,
      epicId, gen.epic.name, String(gen.epic.progressPct),
      gen.budgetSpentM.toFixed(1), gen.budgetTotalM.toFixed(1),
      gen.okr.objective, gen.okr.keyResults[0].description, gen.okr.overallProgressPct, gen.aiRecommendation,
      elapsed, total, aiSignals, proactive, trendData, piTrend,
      doneSp, totalSp, gen.milestones.find((m) => m.status !== 'done')?.name ?? gen.milestones[0]?.name ?? `${gen.epic.name} — kickoff`,
      canonStatus === 'critical' ? 'off-track' : canonStatus === 'at-risk' ? 'at-risk' : 'on-track',
      gen.strategicAlignment, gen.aiInsight, gen.prediction, keyOutcomes, collaborators, gen.riskMitigation,
      doneSp, totalSp,
    ],
  );

  await pool.query(
    `INSERT INTO epics (id, portfolio_id, value_stream_id, name, description, type, status, owner, hypothesis, expected_outcome, acceptance_criteria, estimated_size, wsjf_score, mvp, estimated_cost, estimated_benefit, budget_unit, target_pi, progress, config_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
    [
      epicId, safePortfolioId, safeValueStreamId, gen.epic.name, gen.epic.hypothesis + sourceBlock(gen.sourceNotes), gen.epic.type,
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
    [okrId, gen.okr.objective, ctx.divisionId, 'Grow / Simplify / Transform', seed.companyName + ' Division Lead', String(gen.okr.overallProgressPct), gen.status === 'red' ? 'at-risk' : 'on-track', `Parent Org OKR: ${gen.okr.parentOrgOkr} | Value Stream: ${gen.okr.valueStreamLink} | Sources: ${gen.sourceNotes.join(' ; ')}`, gen.okr.fiscalYear, seed.configId],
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
      [`${projectId}-kpi${pi + 1}`, projectId, ctx.divisionId, k.name, k.description, normalizeKpiCategory(k.category), k.currentValue, k.targetValue, k.baselineValue, k.unit, k.trend, '1.0', k.dataSource, k.measurementFrequency, seed.configId],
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

async function loadProjects(pool: Pool, plan: TenantPlan, skipAlreadyRewritten: boolean): Promise<ExistingProjectContext[]> {
  const r = await pool.query(
    `SELECT
        p.id, p.name, p.division_id, COALESCE(d.name,'') AS division_name,
        p.business_unit_id, p.portfolio_id, COALESCE(po.name,'') AS portfolio_name,
        p.value_stream_id, COALESCE(vs.name,'') AS vs_name,
        p.art_id, COALESCE(p.art_name,'') AS art_name, p.team_id, p.status,
        COALESCE(SUM(CASE WHEN dep.status IN ('red','blocked')      THEN 1 ELSE 0 END), 0) AS red_deps,
        COALESCE(SUM(CASE WHEN dep.status IN ('yellow','amber','at-risk') THEN 1 ELSE 0 END), 0) AS warn_deps
       FROM projects p
       LEFT JOIN divisions     d  ON d.id = p.division_id
       LEFT JOIN portfolios    po ON po.id = p.portfolio_id
       LEFT JOIN value_streams vs ON vs.id = p.value_stream_id
       LEFT JOIN dependencies  dep ON dep.project_id = p.id
       WHERE p.config_id = $1
       ${skipAlreadyRewritten ? `AND (p.description IS NULL OR p.description NOT ILIKE '%[Agent Touchpoints]%')` : ''}
       GROUP BY p.id, d.name, po.name, vs.name
       ORDER BY p.name`,
    [plan.configId],
  );
  return r.rows.map((row: any) => ({
    projectId: row.id,
    configId: plan.configId,
    name: row.name,
    divisionId: row.division_id,
    divisionName: row.division_name || row.business_unit_id || 'Enterprise',
    businessUnitId: row.business_unit_id,
    portfolioId: row.portfolio_id,
    portfolioName: row.portfolio_name || plan.defaults.portfolioName,
    valueStreamId: row.value_stream_id,
    valueStreamName: row.vs_name || plan.defaults.valueStreamName,
    artId: row.art_id,
    artName: row.art_name || plan.defaults.artName,
    teamId: row.team_id,
    status: row.status,
    redDeps: parseInt(row.red_deps, 10) || 0,
    warnDeps: parseInt(row.warn_deps, 10) || 0,
  }));
}

function ctxToSeed(plan: TenantPlan, ctx: ExistingProjectContext): ProjectSeed {
  const family = inferFamily(ctx.name);
  const desiredStatus =
    ctx.redDeps >= 2 ? 'red' :
    ctx.redDeps >= 1 || ctx.warnDeps >= 3 ? 'amber' :
    'green';
  // Theme: existing project name + cultural framing + agent-narrative requirement.
  const theme = `${plan.culturalFraming}\n\nProject: "${ctx.name}" (Division: ${ctx.divisionName}).\n\nProduce a realistic, current-events-grounded transformation case for this exact project. Cite real peer companies, regulators, frameworks, and recent industry events. Weave through every artefact (epic, features, risks, dependencies, KPIs, OKR) the five agent touchpoints: Observability/AIOps (telemetry & blast-radius), FinOps (cost governance & unit economics), Governance / Policy-as-Code (SOP & regulatory enforcement), OCM (adoption + change), and Risk (continuous risk posture). The agent integration must be *intrinsic* to the project narrative — not bolted on.`;
  return {
    slug: ctx.projectId,
    theme,
    family,
    configId: plan.configId,
    companyName: plan.companyName,
    divisionId: ctx.divisionId ?? plan.defaults.portfolioId,
    divisionName: ctx.divisionName,
    portfolioId: ctx.portfolioId ?? plan.defaults.portfolioId,
    portfolioName: ctx.portfolioName,
    valueStreamId: ctx.valueStreamId ?? plan.defaults.valueStreamId,
    valueStreamName: ctx.valueStreamName,
    artId: ctx.artId ?? plan.defaults.artId,
    artName: ctx.artName,
    teamId: ctx.teamId ?? plan.defaults.teamId,
    teamName: ctx.artName ? `${ctx.artName} Team` : 'Transformation Team',
    desiredStatus,
  };
}

async function processOne(pool: Pool, plan: TenantPlan, ctx: ExistingProjectContext, traceDir: string):
  Promise<{ id: string; status: 'rewritten' | 'failed'; reason?: string }> {
  const seed = ctxToSeed(plan, ctx);
  try {
    const gen = await generateProjectFromSeed(seed);
    try { writeFileSync(join(traceDir, `${ctx.projectId.slice(-40)}.json`), JSON.stringify({ ctx, seed, gen }, null, 2)); } catch {}
    await purgeChildren(pool, ctx.projectId);
    await applyGenerated(pool, ctx, seed, gen);
    return { id: ctx.projectId, status: 'rewritten' };
  } catch (e: any) {
    const msg = e?.message ?? String(e);
    console.error(`[regen:${plan.slug}:${ctx.projectId.slice(-40)}] FAILED: ${msg}`);
    return { id: ctx.projectId, status: 'failed', reason: msg.slice(0, 250) };
  }
}

// ---- Job state -----------------------------------------------------------

export interface RegenJobState {
  status: 'idle' | 'running' | 'done' | 'error';
  startedAt?: number;
  finishedAt?: number;
  currentTenant?: string;
  tenantsRemaining: string[];
  total: number;
  processed: number;
  succeeded: number;
  failed: number;
  results: { id: string; status: string; reason?: string }[];
  error?: string;
}

let jobState: RegenJobState = {
  status: 'idle',
  tenantsRemaining: [],
  total: 0,
  processed: 0,
  succeeded: 0,
  failed: 0,
  results: [],
};

export function getRegenJobState(): RegenJobState {
  // Return only a tail of results to keep status payload small.
  return { ...jobState, results: jobState.results.slice(-25) };
}

export async function runProjectRegen(opts?: { tenants?: string[]; batchSize?: number; limit?: number; skipAlreadyRewritten?: boolean }): Promise<void> {
  if (jobState.status === 'running') throw new Error('regen already running');
  const tenantOrder = opts?.tenants?.length ? opts.tenants : ['tokio', 'liverpool', 'wtw', 'burns'];
  const validTenants = tenantOrder.filter((t) => TENANT_PLANS[t]);
  const batchSize = opts?.batchSize ?? 4;
  const skipAlreadyRewritten = opts?.skipAlreadyRewritten !== false;

  jobState = {
    status: 'running', startedAt: Date.now(), tenantsRemaining: [...validTenants],
    total: 0, processed: 0, succeeded: 0, failed: 0, results: [],
  };

  const traceDir = '.local/regen-traces';
  try { mkdirSync(traceDir, { recursive: true }); } catch {}
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  try {
    for (const tslug of validTenants) {
      const plan = TENANT_PLANS[tslug];
      jobState.currentTenant = tslug;
      let projects = await loadProjects(pool, plan, skipAlreadyRewritten);
      if (opts?.limit) projects = projects.slice(0, opts.limit);
      jobState.total += projects.length;
      console.log(`[regen] tenant=${tslug} projects=${projects.length} batchSize=${batchSize}`);

      for (let i = 0; i < projects.length; i += batchSize) {
        const batch = projects.slice(i, i + batchSize);
        console.log(`[regen:${tslug}] batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(projects.length / batchSize)} — ${batch.map((p) => p.name).join(' | ').slice(0, 200)}`);
        const out = await Promise.all(batch.map((c) => processOne(pool, plan, c, traceDir)));
        jobState.results.push(...out);
        jobState.processed += out.length;
        jobState.succeeded += out.filter((r) => r.status === 'rewritten').length;
        jobState.failed    += out.filter((r) => r.status === 'failed').length;
      }
      jobState.tenantsRemaining.shift();
      console.log(`[regen] tenant=${tslug} done — succeeded=${jobState.succeeded} failed=${jobState.failed}`);
    }
    jobState.status = 'done';
    jobState.finishedAt = Date.now();
    jobState.currentTenant = undefined;
    console.log(`[regen] all done — total=${jobState.total} succeeded=${jobState.succeeded} failed=${jobState.failed}`);
  } catch (e: any) {
    jobState.status = 'error';
    jobState.finishedAt = Date.now();
    jobState.error = e?.message ?? String(e);
    console.error('[regen] aborted:', jobState.error);
  } finally {
    try { await pool.end(); } catch {}
  }
}
