// Server-hosted WTW LLM project seeder. Runs inside the long-lived dev process
// (out-of-band from request lifecycle) so multi-minute Anthropic chains aren't
// reaped by short-lived shell budgets. Idempotent — projects with an existing
// id are skipped. Non-destructive — never deletes existing rows.

import { Pool } from 'pg';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { generateProjectFromSeed, type ProjectSeed, type GeneratedProject } from './projectGenerator.js';
import type { SegmentFamily } from './projectTemplates/index.js';

const CONFIG_ID = '1e6aa80a-cbe0-4b04-86f6-00b7623d085e';
const COMPANY = 'WTW (Willis Towers Watson)';

const PFLO = {
  digitalTransformation: `${CONFIG_ID}-digital-transformation`,
  customerExperience: `${CONFIG_ID}-customer-experience`,
  riskCompliance: `${CONFIG_ID}-risk-compliance`,
  operationalExcellence: `${CONFIG_ID}-operational-excellence`,
};
const VS = {
  hwcAdvisory: `${CONFIG_ID}-vs-hwc-advisory`,
  hwcPlatforms: `${CONFIG_ID}-vs-hwc-platforms`,
  rbBroking: `${CONFIG_ID}-vs-rb-broking`,
  rbAnalytics: `${CONFIG_ID}-vs-rb-analytics`,
  enterpriseOps: `${CONFIG_ID}-vs-enterprise-ops`,
  enterpriseData: `${CONFIG_ID}-vs-enterprise-data`,
};
const ART = {
  benefits: `${CONFIG_ID}-art-benefits`,
  advisory: `${CONFIG_ID}-art-advisory`,
  broking: `${CONFIG_ID}-art-broking`,
  radar: `${CONFIG_ID}-art-radar`,
  transform: `${CONFIG_ID}-art-transform`,
  dataai: `${CONFIG_ID}-art-dataai`,
};
const TEAM = {
  lifesight: `${CONFIG_ID}-team-lifesight`,
  cushon: `${CONFIG_ID}-team-cushon`,
  benefitsEng: `${CONFIG_ID}-team-benefits-eng`,
  rewards: `${CONFIG_ID}-team-rewards`,
  healthAdv: `${CONFIG_ID}-team-health-adv`,
  newfront: `${CONFIG_ID}-team-newfront`,
  placement: `${CONFIG_ID}-team-placement`,
  radarCore: `${CONFIG_ID}-team-radar-core`,
  radarAi: `${CONFIG_ID}-team-radar-ai`,
  gstOps: `${CONFIG_ID}-team-gst-ops`,
  dataEng: `${CONFIG_ID}-team-data-eng`,
  cybersec: `${CONFIG_ID}-team-cybersec`,
};
const DIV = (n: number) => `${CONFIG_ID}-div-${n}`;

type SeedSpec = Omit<ProjectSeed, 'configId' | 'companyName'>;

export const WTW_SEEDS: SeedSpec[] = [
  { slug: 'h-care-navigator', theme: 'AI member-care navigator that guides employees to the highest-value benefit, integrating with carrier APIs and a guidance LLM trained on plan documents', family: 'health-benefits', divisionId: DIV(0), divisionName: 'Health & Benefits', portfolioId: PFLO.customerExperience, portfolioName: 'Customer Experience', valueStreamId: VS.hwcAdvisory, valueStreamName: 'HWC Advisory & Consulting', artId: ART.advisory, artName: 'HWC Advisory ART', teamId: TEAM.healthAdv, teamName: 'Health Advisory', desiredStatus: 'amber' },
  { slug: 'h-rx-finops-agent', theme: 'Specialty Rx FinOps agent that watches PMPM trend, flags formulary leakage, and proposes plan-design changes — uses real-time pharmacy claims telemetry', family: 'health-benefits', divisionId: DIV(0), divisionName: 'Health & Benefits', portfolioId: PFLO.customerExperience, portfolioName: 'Customer Experience', valueStreamId: VS.hwcAdvisory, valueStreamName: 'HWC Advisory & Consulting', artId: ART.advisory, artName: 'HWC Advisory ART', teamId: TEAM.healthAdv, teamName: 'Health Advisory', desiredStatus: 'green' },
  { slug: 'r-prt-engine', theme: 'Global Pension Risk Transfer (PRT) origination engine — AI-assisted member-data cleanse, longevity assumption service, insurer-panel quote orchestration; UK + US + Canada', family: 'retirement', divisionId: DIV(1), divisionName: 'Retirement', portfolioId: PFLO.customerExperience, portfolioName: 'Customer Experience', valueStreamId: VS.hwcPlatforms, valueStreamName: 'HWC Digital Platforms', artId: ART.advisory, artName: 'HWC Advisory ART', teamId: TEAM.lifesight, teamName: 'LifeSight Platform', desiredStatus: 'amber' },
  { slug: 'r-lifesight-copilot', theme: 'LifeSight member-experience GenAI copilot — multilingual retirement guidance grounded on scheme rules, with safety guardrails and Policy-as-Code answer constraints', family: 'retirement', divisionId: DIV(1), divisionName: 'Retirement', portfolioId: PFLO.digitalTransformation, portfolioName: 'Digital Transformation', valueStreamId: VS.hwcPlatforms, valueStreamName: 'HWC Digital Platforms', artId: ART.benefits, artName: 'Benefits Platform ART', teamId: TEAM.lifesight, teamName: 'LifeSight Platform', desiredStatus: 'green' },
  { slug: 'r-derisking-telemetry', theme: 'Pension de-risking observability platform — telemetry across 200+ live BPA / longevity-swap deals; AIOps agent surfaces deal-cycle anomalies and alerts the responsible advisory teams', family: 'retirement', divisionId: DIV(1), divisionName: 'Retirement', portfolioId: PFLO.operationalExcellence, portfolioName: 'Operational Excellence', valueStreamId: VS.enterpriseOps, valueStreamName: 'Enterprise Operations & Transformation', artId: ART.transform, artName: 'Transformation ART', teamId: TEAM.gstOps, teamName: 'GST Operations', desiredStatus: 'amber' },
  { slug: 't-skills-inference', theme: 'Skills-inference agent for job architecture — ingests JDs, performance notes, and survey data; produces skills graph and pay-band recommendations', family: 'hr-consulting', divisionId: DIV(2), divisionName: 'Talent & Rewards', portfolioId: PFLO.customerExperience, portfolioName: 'Customer Experience', valueStreamId: VS.hwcAdvisory, valueStreamName: 'HWC Advisory & Consulting', artId: ART.advisory, artName: 'HWC Advisory ART', teamId: TEAM.rewards, teamName: 'Total Rewards', desiredStatus: 'green' },
  { slug: 't-pay-equity-agent', theme: 'Pay-equity continuous-audit agent — monitors EU Pay Transparency Directive readiness, surfaces remediation actions, integrates with client HRIS', family: 'hr-consulting', divisionId: DIV(2), divisionName: 'Talent & Rewards', portfolioId: PFLO.riskCompliance, portfolioName: 'Risk & Compliance', valueStreamId: VS.hwcAdvisory, valueStreamName: 'HWC Advisory & Consulting', artId: ART.advisory, artName: 'HWC Advisory ART', teamId: TEAM.rewards, teamName: 'Total Rewards', desiredStatus: 'amber' },
  { slug: 'b-submission-triage', theme: 'AI submission-triage for complex commercial risks — extracts risk facts from broker submissions, scores carrier appetite, drafts the placement strategy', family: 'insurance-broking', divisionId: DIV(3), divisionName: 'Corporate Risk & Broking', portfolioId: PFLO.customerExperience, portfolioName: 'Customer Experience', valueStreamId: VS.rbBroking, valueStreamName: 'Risk & Broking Placement', artId: ART.broking, artName: 'Risk Broking ART', teamId: TEAM.placement, teamName: 'Placement Platform', desiredStatus: 'amber' },
  { slug: 'b-renewal-retention', theme: 'Renewal-retention predictive agent — scores books for churn risk 90 days out, recommends broker actions, integrates with Salesforce Financial Services Cloud', family: 'insurance-broking', divisionId: DIV(3), divisionName: 'Corporate Risk & Broking', portfolioId: PFLO.customerExperience, portfolioName: 'Customer Experience', valueStreamId: VS.rbBroking, valueStreamName: 'Risk & Broking Placement', artId: ART.broking, artName: 'Risk Broking ART', teamId: TEAM.newfront, teamName: 'Newfront Integration', desiredStatus: 'green' },
  { slug: 'ict-radar-genai', theme: 'Radar+ generative loss-modeling copilot — natural-language scenario authoring on top of WTW Radar, with audit trail of every model run for regulator review', family: 'tech-platforms', divisionId: DIV(4), divisionName: 'Insurance Consulting & Technology', portfolioId: PFLO.digitalTransformation, portfolioName: 'Digital Transformation', valueStreamId: VS.rbAnalytics, valueStreamName: 'Insurance Analytics & Technology', artId: ART.radar, artName: 'Radar Analytics ART', teamId: TEAM.radarAi, teamName: 'Radar AI/GenAI', desiredStatus: 'green' },
  { slug: 'bda-member-service-agent', theme: 'Member service voice + chat agent for benefits admin — handles ~60% of T1 tickets with full audit trail; AIOps agent watches CSAT and call abandonment in real time', family: 'tech-platforms', divisionId: DIV(5), divisionName: 'Benefits Delivery & Administration', portfolioId: PFLO.operationalExcellence, portfolioName: 'Operational Excellence', valueStreamId: VS.enterpriseOps, valueStreamName: 'Enterprise Operations & Transformation', artId: ART.transform, artName: 'Transformation ART', teamId: TEAM.benefitsEng, teamName: 'Benefits Engineering', desiredStatus: 'amber' },
  { slug: 're-funded-re-compliance', theme: 'Funded-reinsurance disclosure compliance agent — automates Bank of England DP3/24 expectations, generates board-pack disclosures from deal telemetry', family: 'regulatory-compliance', divisionId: DIV(6), divisionName: 'Reinsurance', portfolioId: PFLO.riskCompliance, portfolioName: 'Risk & Compliance', valueStreamId: VS.rbAnalytics, valueStreamName: 'Insurance Analytics & Technology', artId: ART.radar, artName: 'Radar Analytics ART', teamId: TEAM.radarCore, teamName: 'Radar Core', desiredStatus: 'amber' },
  { slug: 're-climate-cat-pricing', theme: 'Climate-Cat reinsurance pricing AI — climate-conditioned hurricane, wildfire, and flood loss models with live observability of model drift and FinOps cost-per-quote', family: 'data-analytics-ai', divisionId: DIV(6), divisionName: 'Reinsurance', portfolioId: PFLO.digitalTransformation, portfolioName: 'Digital Transformation', valueStreamId: VS.rbAnalytics, valueStreamName: 'Insurance Analytics & Technology', artId: ART.radar, artName: 'Radar Analytics ART', teamId: TEAM.radarAi, teamName: 'Radar AI/GenAI', desiredStatus: 'green' },
  { slug: 'gss-ops-telemetry', theme: 'Global ops telemetry & SRE agent platform — unified observability across GST hubs (India, Manila, Mexico, Romania); blast-radius reasoning routes incidents to the right team within minutes', family: 'tech-platforms', divisionId: DIV(7), divisionName: 'Global Services & Solutions', portfolioId: PFLO.operationalExcellence, portfolioName: 'Operational Excellence', valueStreamId: VS.enterpriseOps, valueStreamName: 'Enterprise Operations & Transformation', artId: ART.transform, artName: 'Transformation ART', teamId: TEAM.gstOps, teamName: 'GST Operations', desiredStatus: 'amber' },
  { slug: 'gss-vendor-risk', theme: 'Vendor risk continuous monitoring agent — ingests SOC2 / ISO / news signals on 800+ vendors, flags concentration risk, integrates with Procurement and Cyber', family: 'cyber-security', divisionId: DIV(7), divisionName: 'Global Services & Solutions', portfolioId: PFLO.riskCompliance, portfolioName: 'Risk & Compliance', valueStreamId: VS.enterpriseData, valueStreamName: 'Enterprise Data & Cyber', artId: ART.dataai, artName: 'Data & Cyber ART', teamId: TEAM.cybersec, teamName: 'Cybersecurity', desiredStatus: 'amber' },
  { slug: 'lc-policy-as-code', theme: 'Enterprise Policy-as-Code Governance Agent — encodes 400+ internal SOPs and external regs (DORA, EU AI Act, NYDFS) as executable policies; pre-flights every deploy and AI prompt', family: 'regulatory-compliance', divisionId: DIV(8), divisionName: 'Legal & Compliance', portfolioId: PFLO.riskCompliance, portfolioName: 'Risk & Compliance', valueStreamId: VS.enterpriseData, valueStreamName: 'Enterprise Data & Cyber', artId: ART.dataai, artName: 'Data & Cyber ART', teamId: TEAM.dataEng, teamName: 'Data Engineering', desiredStatus: 'green' },
  { slug: 'lc-reg-horizon-scanner', theme: 'Cross-border regulatory horizon-scanning agent — Perplexity + Anthropic pipeline tracking 60+ regulators, drafts impact briefs for the GC and routes to affected divisions', family: 'regulatory-compliance', divisionId: DIV(8), divisionName: 'Legal & Compliance', portfolioId: PFLO.riskCompliance, portfolioName: 'Risk & Compliance', valueStreamId: VS.enterpriseData, valueStreamName: 'Enterprise Data & Cyber', artId: ART.dataai, artName: 'Data & Cyber ART', teamId: TEAM.dataEng, teamName: 'Data Engineering', desiredStatus: 'amber' },
  { slug: 'lc-clm-genai', theme: 'Contract-lifecycle GenAI reviewer — clause extraction, risk-flag heatmap, redline drafting on 12k contracts/yr; observability tracks reviewer-time-saved and FinOps watches per-contract LLM spend', family: 'regulatory-compliance', divisionId: DIV(8), divisionName: 'Legal & Compliance', portfolioId: PFLO.operationalExcellence, portfolioName: 'Operational Excellence', valueStreamId: VS.enterpriseOps, valueStreamName: 'Enterprise Operations & Transformation', artId: ART.transform, artName: 'Transformation ART', teamId: TEAM.gstOps, teamName: 'GST Operations', desiredStatus: 'amber' },
  { slug: 'd-agentic-platform', theme: 'Enterprise Agentic AI Platform foundation — multi-agent runtime (Anthropic + xAI + Gemini), governance hooks, agent-to-agent message bus, full Observability + FinOps + Policy-as-Code wiring', family: 'data-analytics-ai', divisionId: DIV(9), divisionName: 'Data & Analytics', portfolioId: PFLO.digitalTransformation, portfolioName: 'Digital Transformation', valueStreamId: VS.enterpriseData, valueStreamName: 'Enterprise Data & Cyber', artId: ART.dataai, artName: 'Data & Cyber ART', teamId: TEAM.dataEng, teamName: 'Data Engineering', desiredStatus: 'green' },
  { slug: 'd-data-quality-self-heal', theme: 'Data-quality self-healing agent — runs continuous lineage checks across 30+ source systems; auto-remediates ~70% of issues; escalates the rest to data stewards with diagnosis', family: 'data-analytics-ai', divisionId: DIV(9), divisionName: 'Data & Analytics', portfolioId: PFLO.operationalExcellence, portfolioName: 'Operational Excellence', valueStreamId: VS.enterpriseData, valueStreamName: 'Enterprise Data & Cyber', artId: ART.dataai, artName: 'Data & Cyber ART', teamId: TEAM.dataEng, teamName: 'Data Engineering', desiredStatus: 'amber' },
  { slug: 'c-blast-radius-agent', theme: 'Cyber blast-radius observability agent — unifies CSPM + EDR + identity telemetry; for any new CVE or live incident, calculates which projects, services, and divisions are exposed, and routes notifications to project teams within 60s', family: 'cyber-security', divisionId: DIV(10), divisionName: 'Cybersecurity & Risk Engineering', portfolioId: PFLO.riskCompliance, portfolioName: 'Risk & Compliance', valueStreamId: VS.enterpriseData, valueStreamName: 'Enterprise Data & Cyber', artId: ART.dataai, artName: 'Data & Cyber ART', teamId: TEAM.cybersec, teamName: 'Cybersecurity', desiredStatus: 'red' },
  { slug: 'c-zero-trust-identity', theme: 'Zero-trust identity modernization — Entra ID + Okta consolidation, just-in-time access, device-posture gating, integrated with the Governance Agent for Policy-as-Code', family: 'cyber-security', divisionId: DIV(10), divisionName: 'Cybersecurity & Risk Engineering', portfolioId: PFLO.riskCompliance, portfolioName: 'Risk & Compliance', valueStreamId: VS.enterpriseData, valueStreamName: 'Enterprise Data & Cyber', artId: ART.dataai, artName: 'Data & Cyber ART', teamId: TEAM.cybersec, teamName: 'Cybersecurity', desiredStatus: 'amber' },
  { slug: 'f-finops-agent', theme: 'FinOps agent for multi-cloud + LLM cost governance — unit economics per service, anomaly detection, automated rightsizing recommendations; talks to Observability and Governance agents on every deploy', family: 'data-analytics-ai', divisionId: DIV(11), divisionName: 'Finance & Corporate', portfolioId: PFLO.operationalExcellence, portfolioName: 'Operational Excellence', valueStreamId: VS.enterpriseOps, valueStreamName: 'Enterprise Operations & Transformation', artId: ART.transform, artName: 'Transformation ART', teamId: TEAM.gstOps, teamName: 'GST Operations', desiredStatus: 'green' },
  { slug: 'f-esg-disclosure', theme: 'ESG / climate disclosure automation — ISSB, CSRD, SEC climate rule packs auto-generated from internal data with full lineage; Governance Agent enforces wording rules', family: 'regulatory-compliance', divisionId: DIV(11), divisionName: 'Finance & Corporate', portfolioId: PFLO.riskCompliance, portfolioName: 'Risk & Compliance', valueStreamId: VS.enterpriseData, valueStreamName: 'Enterprise Data & Cyber', artId: ART.dataai, artName: 'Data & Cyber ART', teamId: TEAM.dataEng, teamName: 'Data Engineering', desiredStatus: 'amber' },
];

const sourceBlock = (notes: string[]) => `\n\n[Sources]\n- ${notes.join('\n- ')}`;
const j = (v: unknown) => JSON.stringify(v);

export function normalizeKpiCategory(raw: string | null | undefined): string {
  const c = String(raw ?? '').toLowerCase();
  if (!c.trim()) return 'Strategic';
  if (/esg|climate|sustainab/.test(c)) return 'ESG';
  if (/finops|cost|financial|revenue|spend|budget/.test(c)) return 'Financial / FinOps';
  if (/observ|aiops|telemetry|sre|slo|reliab|availab|incident|notification|uptime/.test(c)) return 'Observability / Reliability';
  if (/security|cyber|zero.?trust|threat|posture|vuln|cve/.test(c)) return 'Security';
  if (/risk/.test(c)) return 'Risk';
  if (/complian|govern|polic|audit|regulat/.test(c)) return 'Governance / Compliance';
  if (/ocm|adopt|change.?mgmt|change management|user adopt|product adopt|developer/.test(c)) return 'OCM / Adoption';
  if (/data|model|\bml\b|ai\/ml|ai-ml|accuracy|freshness|drift/.test(c)) return 'Data / AI Quality';
  if (/qualit|defect|bug/.test(c)) return 'Quality';
  if (/velocity|delivery|throughput|cycle|lead.?time/.test(c)) return 'Delivery';
  if (/customer|csat|nps|service/.test(c)) return 'Customer';
  if (/people|talent|skills|organiz/.test(c)) return 'People';
  if (/efficien|operat|scale|capacity|excellence/.test(c)) return 'Operational';
  if (/business|outcome|impact|value/.test(c)) return 'Business Outcome';
  return 'Strategic';
}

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
    console.error(`[wtw-seed:${seed.slug}] FAILED: ${msg}`);
    return { slug: seed.slug, status: 'failed', reason: msg.slice(0, 250) };
  }
}

// ---- Job state ----------------------------------------------------------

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

export function getSeedJobState(): SeedJobState {
  return jobState;
}

export async function runWtwLlmSeed(opts?: { batchSize?: number; only?: string[] }): Promise<void> {
  if (jobState.status === 'running') {
    throw new Error('wtw seed already running');
  }
  const batchSize = opts?.batchSize ?? 6;
  const seeds = opts?.only?.length
    ? WTW_SEEDS.filter((s) => opts!.only!.includes(s.slug))
    : WTW_SEEDS;

  jobState = { status: 'running', startedAt: Date.now(), total: seeds.length, processed: 0, results: [] };
  const traceDir = '.local/wtw-llm-traces';
  try { mkdirSync(traceDir, { recursive: true }); } catch {}

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    for (let i = 0; i < seeds.length; i += batchSize) {
      const batch = seeds.slice(i, i + batchSize);
      jobState.currentBatch = batch.map((s) => s.slug);
      console.log(`[wtw-seed] batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(seeds.length / batchSize)}: ${jobState.currentBatch.join(', ')}`);
      const out = await Promise.all(batch.map((s) => processSeed(pool, s, traceDir)));
      jobState.results.push(...out);
      jobState.processed += out.length;
      for (const r of out) console.log(`[wtw-seed]   ${r.slug}: ${r.status}${r.reason ? ' (' + r.reason + ')' : ''}`);
    }
    jobState.status = 'done';
    jobState.finishedAt = Date.now();
    jobState.currentBatch = undefined;
    const created = jobState.results.filter((r) => r.status === 'created').length;
    const skipped = jobState.results.filter((r) => r.status === 'skipped').length;
    const failed = jobState.results.filter((r) => r.status === 'failed').length;
    console.log(`[wtw-seed] done — created=${created} skipped=${skipped} failed=${failed}`);
  } catch (e: any) {
    jobState.status = 'error';
    jobState.finishedAt = Date.now();
    jobState.error = e?.message ?? String(e);
    console.error('[wtw-seed] aborted:', jobState.error);
  } finally {
    try { await pool.end(); } catch {}
  }
}
