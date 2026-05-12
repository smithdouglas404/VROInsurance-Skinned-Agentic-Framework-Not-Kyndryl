// LLM-driven project generator.
//
// Given a seed (segment family, business division context, theme), this calls
// Anthropic Claude to produce a fully-grounded project case in one shot:
// project header, epic, 4 features, 12 stories, 24 tasks, 4 milestones,
// 4 risks, 1 OKR + 3 key results, 2 KPIs, 1 intervention.
//
// Every generated case is required to spell out cross-agent integration
// touchpoints (AIOps / Observability, FinOps, Governance / Policy-as-Code,
// OCM, Risk) and to cite real peer companies, regulations, or current events
// in `source_notes`.
//
// Designed to be tenant-agnostic: callers provide tenant context (company
// name, division, SAFe wiring) so the same generator can power WTW, Tokio,
// Pacifico, Unipol, etc.

import { generateObject } from 'ai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { z } from 'zod';
import { SEGMENT_TEMPLATES, type SegmentFamily } from './projectTemplates/index.js';

const aiSdkAnthropic = createAnthropic({
  apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
});

const MODEL = 'claude-haiku-4-5';

// ---------- Tenant-side wiring the caller provides ----------

export interface ProjectSeed {
  // Stable slug used to compose deterministic ids (so reruns are idempotent).
  slug: string;
  // What we want this project to be about, at a high level. The LLM expands.
  theme: string;
  // Family the project belongs to (drives template defaults).
  family: SegmentFamily;
  // Tenant SAFe wiring — caller passes pre-resolved ids.
  configId: string;
  companyName: string;
  divisionId: string;
  divisionName: string;
  portfolioId: string;
  portfolioName: string;
  valueStreamId: string;
  valueStreamName: string;
  artId: string;
  artName: string;
  teamId: string;
  teamName: string;
  // Optional hint nudging the model toward a particular RAG status mix.
  desiredStatus?: 'green' | 'amber' | 'red';
}

// ---------- LLM output schema (kept compact so Claude obeys it reliably) ----------

function coerceStringArray(v: unknown): unknown {
  if (Array.isArray(v)) return v;
  if (typeof v !== 'string') return v;
  try {
    const parsed = JSON.parse(v);
    if (Array.isArray(parsed)) return parsed;
  } catch {}
  return v.split(/\n+|; +/).map((s) => s.replace(/^[-*•\d.\s]+/, '').trim()).filter(Boolean);
}

function coerceJsonArray(v: unknown): unknown {
  if (Array.isArray(v)) return v;
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch {}
  const start = v.indexOf('[');
  const end = v.lastIndexOf(']');
  if (start >= 0 && end > start) {
    try { return JSON.parse(v.slice(start, end + 1)); } catch {}
  }
  return v;
}

const Source = z
  .string()
  .describe('A single source attribution. Must follow `kind: text` shape: e.g. `grounded_doc: WTW UK De-risking Report 2024 (£49bn UK BPA)`, `peer_benchmark: Aon Insights Platform 2024 launch`, `current_event: BoE DP3/24 funded reinsurance dialogue Q4 2024`, `assumption: AI member-match precision modeled from LCP GMP-equalisation toolset disclosures`, `cross_project: shares LifeSight infra with proj-lifesight`.');

const FeatureSchema = z.object({
  name: z.string(),
  description: z.string().optional().default(''),
  status: z.enum(['done', 'in-progress', 'backlog']).catch('in-progress').optional().default('in-progress'),
  storyPointsTotal: z.number().int().min(0).max(120).optional().default(13),
  storyPointsDone: z.number().int().min(0).max(120).optional().default(5),
  targetPi: z.string().optional().default('PI-26.3'),
  acceptanceCriteria: z.string().optional().default(''),
  wsjf: z.number().optional().default(20),
  stories: z
    .preprocess(coerceJsonArray,
      z.array(
        z.object({
          name: z.string(),
          description: z.string().optional().default(''),
          status: z.enum(['done', 'in-progress', 'backlog']).catch('in-progress').optional().default('in-progress'),
          storyPoints: z.number().int().min(0).max(34).optional().default(5),
          sprint: z.string().optional().default(''),
          acceptanceCriteria: z.string().optional().default(''),
          tasks: z
            .preprocess(coerceJsonArray,
              z.array(
                z.object({
                  name: z.string(),
                  description: z.string().optional().default(''),
                  status: z.string().optional().default('todo').transform((v) => {
                    const s = String(v).toLowerCase();
                    if (s.includes('done') || s.includes('complete')) return 'done' as const;
                    if (s.includes('progress') || s.includes('doing')) return 'in-progress' as const;
                    return 'todo' as const;
                  }),
                  effortHours: z.number().int().min(1).max(120).optional().default(8),
                  skills: z.string().optional().default(''),
                }),
              )
              .min(0).max(8))
            .optional().default([]),
        }),
      )
      .min(1).max(8))
    .optional().default([]),
});

const RiskSchema = z.object({
  name: z.string(),
  probability: z.enum(['low', 'medium', 'high', 'critical']).transform((v) => (v === 'critical' ? 'high' : v)).pipe(z.enum(['low', 'medium', 'high'])).optional().default('medium'),
  impact: z.enum(['low', 'medium', 'high', 'critical']).transform((v) => (v === 'critical' ? 'high' : v)).pipe(z.enum(['low', 'medium', 'high'])).optional().default('medium'),
  status: z.enum(['open', 'mitigating', 'closed']).optional().default('mitigating'),
  mitigation: z.string().optional().default(''),
  owner: z.string().optional().default(''),
  agentOwner: z.enum(['planning', 'finops', 'risk', 'ocm', 'observability', 'governance', 'aiops', 'security']).optional().default('risk'),
  sourceNotes: z.preprocess(coerceStringArray, z.array(Source).max(5)).optional().default([]),
});

const DependencySchema = z.object({
  kind: z.enum(['cross_project', 'governance', 'ocm', 'vendor', 'cyber', 'data', 'regulatory']).optional().default('cross_project'),
  name: z.string(),
  target: z.string().optional().default(''),
  blocking: z.boolean().optional().default(false),
  status: z.enum(['active', 'at-risk', 'blocked', 'resolved', 'mitigating', 'open', 'pending']).transform((v) => (v === 'mitigating' || v === 'open' || v === 'pending' ? 'active' : v)).pipe(z.enum(['active', 'at-risk', 'blocked', 'resolved'])).optional().default('active'),
  impactIfDelayed: z.string().optional().default(''),
  description: z.string().optional().default(''),
});

const ResourceSchema = z.object({
  role: z.string(),
  allocation: z.string().optional().default('100%'),
  team: z.string().optional().default(''),
  skills: z.preprocess(coerceStringArray, z.array(z.string()).max(10)).optional().default([]),
  costRatePerDayUsd: z.number().int().min(100).max(5000).optional().default(1200),
});

const MilestoneSchema = z.object({
  name: z.string(),
  targetDateIso: z.string().optional().default('2026-12-31'),
  status: z.enum(['done', 'in-progress', 'planned']).catch('planned').optional().default('planned'),
  pi: z.string().optional().default(''),
  deliverables: z.string().optional().default(''),
});

const KeyResultSchema = z.object({
  description: z.string(),
  metricName: z.string().optional().default(''),
  baselineValue: z.string().optional().default(''),
  currentValue: z.string().optional().default(''),
  targetValue: z.string().optional().default(''),
  unit: z.string().optional().default(''),
  progressPct: z.number().int().min(0).max(100).optional().default(40),
  trend: z.enum(['up', 'flat', 'down']).catch('up').optional().default('up'),
  dataSource: z.string().optional().default(''),
});

const KpiSchema = z.object({
  name: z.string(),
  description: z.string().optional().default(''),
  category: z.string().optional().default(''),
  baselineValue: z.string().optional().default(''),
  currentValue: z.string().optional().default(''),
  targetValue: z.string().optional().default(''),
  unit: z.string().optional().default(''),
  trend: z.enum(['up', 'flat', 'down']).catch('flat').optional().default('flat'),
  measurementFrequency: z.string().optional().default('monthly').transform((v) => {
    const s = String(v).toLowerCase();
    if (s.includes('quarter')) return 'quarterly' as const;
    if (s.includes('week') || s.includes('daily') || s.includes('continuous') || s.includes('real')) return 'weekly' as const;
    return 'monthly' as const;
  }),
  dataSource: z.string().optional().default(''),
});

const InterventionSchema = z.object({
  type: z.enum(['risk', 'opportunity', 'dependency', 'compliance', 'velocity']).optional().default('risk'),
  severity: z.enum(['low', 'medium', 'high', 'critical']).transform((v) => (v === 'critical' ? 'high' : v)).pipe(z.enum(['low', 'medium', 'high'])).optional().default('medium'),
  title: z.string(),
  description: z.string().optional().default(''),
  suggestedAction: z.string().optional().default(''),
  impact: z.string().optional().default(''),
  agentSource: z.enum(['planning', 'finops', 'risk', 'ocm', 'observability', 'governance', 'aiops']).optional().default('risk'),
  confidencePct: z.number().int().min(0).max(100).optional().default(75),
});

const GeneratedProjectSchema = z.object({
  // Project header
  name: z.string(),
  description: z
    .string()
    .describe('A 5-8 sentence narrative grounded in real industry context. Must reference current events, peer activity, and the AI/agentic angle. Do NOT invent fictional companies or fake statistics.'),
  status: z.enum(['green', 'amber', 'red']).optional().default('amber'),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional().default('high'),
  startDateIso: z.string().optional().default('2026-01-01'),
  endDateIso: z.string().optional().default('2027-12-31'),
  budgetSpentM: z.number().optional().default(0),
  budgetTotalM: z.number().optional().default(5),
  expectedRoiPct: z.number().optional().default(15),
  expectedRoiValueM: z.number().optional().default(2),
  currentPi: z.string().optional().default('PI 2026.2'),
  totalPis: z.number().int().min(2).max(20).optional().default(6),
  velocity: z.number().int().min(5).max(200).optional().default(35),
  predictabilityPct: z.number().int().min(0).max(100).optional().default(75),
  flowEfficiencyPct: z.number().int().min(0).max(100).optional().default(55),
  strategicAlignment: z.number().int().min(0).max(100).optional().default(80),
  // AI surfaces (optional with sensible defaults so partial outputs still validate)
  aiInsight: z.string().optional().default(''),
  prediction: z.string().optional().default(''),
  aiSignals: z.preprocess(coerceStringArray, z.array(z.string()).max(30)).optional().default([]),
  proactiveActions: z.preprocess(coerceStringArray, z.array(z.string()).max(30)).optional().default([]),
  aiRecommendation: z.string().optional().default(''),
  collaborators: z.preprocess(coerceStringArray, z.array(z.string()).max(15)).optional().default([]),
  riskMitigation: z.string().optional().default(''),
  // Cross-agent integration touchpoints
  agentTouchpoints: z.union([
    z.object({
      observability: z.string(),
      finops: z.string(),
      governance: z.string(),
      ocm: z.string(),
      risk: z.string(),
    }),
    z.string().transform((s) => ({
      observability: s,
      finops: s,
      governance: s,
      ocm: s,
      risk: s,
    })),
  ]).optional().default({
    observability: 'See risks and intervention',
    finops: 'See financials',
    governance: 'See dependencies',
    ocm: 'See dependencies',
    risk: 'See risks',
  }),
  // Source attribution at the project level
  sourceNotes: z.preprocess(coerceStringArray, z.array(Source).max(12)).optional().default([]),
  // Epic
  epic: z.object({
    name: z.string(),
    type: z.enum(['business', 'enabler']).optional().default('business'),
    hypothesis: z.string().optional().default(''),
    expectedOutcome: z.string().optional().default(''),
    acceptanceCriteria: z.string().optional().default(''),
    estimatedSize: z.enum(['S', 'M', 'L', 'XL']).optional().default('L'),
    wsjf: z.number().optional().default(25),
    targetPi: z.string().optional().default('PI-26.3'),
    progressPct: z.number().int().min(0).max(100).optional().default(40),
  }),
  // SAFe scaffolding (totals reconciled across these)
  features: z.preprocess(coerceJsonArray, z.array(FeatureSchema).min(2).max(10)),
  milestones: z.preprocess(coerceJsonArray, z.array(MilestoneSchema).max(10)).optional().default([]),
  risks: z.preprocess(coerceJsonArray, z.array(RiskSchema).min(1).max(10)),
  // Outcomes
  okr: z.object({
    objective: z.string(),
    fiscalYear: z.string().optional().default('FY26'),
    overallProgressPct: z.number().int().min(0).max(100).optional().default(40),
    parentOrgOkr: z.string().optional().default(''),
    valueStreamLink: z.string().optional().default(''),
    keyResults: z.array(KeyResultSchema).min(1).max(6),
  }),
  kpis: z.array(KpiSchema).max(10).optional().default([]),
  intervention: InterventionSchema,
  // Cross-project AND non-project dependencies (governance, OCM, vendor, regulator, data).
  dependencies: z.preprocess(coerceJsonArray, z.array(DependencySchema).min(1).max(10)),
  // Resource plan (FTEs by role with cost rates).
  resources: z.preprocess(coerceJsonArray, z.array(ResourceSchema).min(1).max(12)),
  // Financials
  financials: z.object({
    capitalExM: z.number().optional().default(2),
    opexM: z.number().optional().default(2),
    contingencyM: z.number().optional().default(0.5),
    npvM: z.number().optional().default(3),
    irrPct: z.number().optional().default(18),
    paybackMonths: z.number().int().min(1).max(120).optional().default(24),
  }).optional().default({ capitalExM: 2, opexM: 2, contingencyM: 0.5, npvM: 3, irrPct: 18, paybackMonths: 24 }),
  // Outcome reconciliation hint
  reconciliationNote: z
    .string()
    .optional()
    .describe('Optional: one sentence confirming you reconciled scope.'),
});

export type GeneratedProject = z.infer<typeof GeneratedProjectSchema>;
export { GeneratedProjectSchema };

// ---------- Prompt construction ----------

function buildSystemPrompt(): string {
  return `You are a senior portfolio strategist producing realistic, current-events-grounded
SAFe project cases for an enterprise transformation dashboard. Your output drives an
executive demo, so:

1. Every project must be a credible AI / agentic-AI use case the named company
   could plausibly be running TODAY (2026). Reference REAL current events,
   regulatory actions, and named peer companies. Never invent statistics — if
   you cite a number, attribute it in sourceNotes with the kind tag.
2. Every project must explicitly describe how five cross-cutting agents touch
   it: Observability/AIOps, FinOps, Governance (Policy-as-Code), OCM, Risk.
   That is the demo's core narrative; missing this is a hard fail.
3. Time, cost, duration, team size must reflect best-in-class benchmarks for
   the segment family. Do not under- or over-spec.
4. Reconcile counts: feature.storyPointsTotal must sum to a value that matches
   the project's overall scope; feature.storyPointsDone sum must match the
   "done" portion. Stories' storyPoints sum to their parent feature's total.
5. Cite peer companies that ACTUALLY operate in this segment.
6. KPIs and KRs must be measurable, with realistic baselines, current values,
   and targets in plausible units.
7. RAG status: if the seed asks for green/amber/red, honor it. If unspecified,
   choose realistically (most projects amber, some green, a few red).
8. Risks must include at least one that ties to cyber blast-radius,
   regulatory change, or insurer/vendor capacity — these are the demo themes.
9. Intervention is a single live agent suggestion (not yet approved) — it
   should be one of: Observability flagged a degradation; FinOps flagged
   over-spend; Governance flagged a Policy-as-Code conflict; OCM flagged
   change saturation; Risk flagged a dependency.
10. Dependencies: produce 3–6 dependencies. At LEAST one must be a
    cross_project dependency on another project in the same portfolio. AT
    LEAST one must be a non-project dependency: governance (an SOP / Policy-
    as-Code rule the project must conform to), OCM (a change-saturation
    constraint with a named affected population), vendor (a named SaaS or
    insurer-panel partner), or regulatory (a named regulator).
11. Risks: every risk must set agentOwner — the agent in our system that owns
    monitoring it. OCM-style adoption risks → "ocm". Cyber blast-radius →
    "security" or "observability". Cost overrun → "finops". Regulatory →
    "governance". Schedule slip → "planning". Model drift / SRE → "aiops".
12. OKR: parentOrgOkr must roll the project KR up to a credible company-level
    objective. valueStreamLink must reference the named value stream.
13. Resources: produce 5–8 named roles with realistic allocations and day
    rates calibrated to the named geography (UK / US / India GST hub etc.).
14. Output strictly valid JSON matching the schema. No prose outside the JSON.`;
}

function buildUserPrompt(seed: ProjectSeed): string {
  const tpl = SEGMENT_TEMPLATES[seed.family];
  return `Generate ONE project case with these inputs.

COMPANY: ${seed.companyName}
DIVISION: ${seed.divisionName} (id ${seed.divisionId})
PORTFOLIO: ${seed.portfolioName}
VALUE STREAM: ${seed.valueStreamName}
ART: ${seed.artName}
TEAM: ${seed.teamName}
SEGMENT FAMILY: ${seed.family}
THEME: ${seed.theme}
DESIRED RAG STATUS: ${seed.desiredStatus ?? 'choose realistically'}

SEGMENT BENCHMARKS (use as guardrails — pick a value INSIDE these bands):
- Budget total ($M): ${tpl.budgetBandM[0]} – ${tpl.budgetBandM[1]}
- Duration (months): ${tpl.durationMonths[0]} – ${tpl.durationMonths[1]}
- Team size (FTE): ${tpl.teamSize[0]} – ${tpl.teamSize[1]}
- Expected ROI (%): ${tpl.expectedRoiPctRange[0]} – ${tpl.expectedRoiPctRange[1]}
- Typical features: ${tpl.commonFeatureShapes.join(' | ')}
- Peer companies to cite from: ${tpl.benchmarkCompanies.join(', ')}
- Common KR/KPI archetypes: ${tpl.successMetrics.join(', ')}

REQUIRED:
- Today is May 2026. Project end date can extend up to 2028.
- Mention at least one named regulator, peer initiative, or named industry
  event from 2024-2026 in sourceNotes.
- Spell out the cross-agent integration story (Observability, FinOps,
  Governance, OCM, Risk) — this is mandatory.
- Reconcile scope counts as described in the system prompt.

Return strictly the JSON.`;
}

// ---------- Public API ----------

export async function generateProjectFromSeed(seed: ProjectSeed): Promise<GeneratedProject> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      return await callOnce(seed, attempt);
    } catch (e) {
      lastErr = e;
      console.warn(`[projectGenerator] ${seed.slug}: attempt ${attempt} failed, ${attempt < 2 ? 'retrying' : 'giving up'}`);
    }
  }
  throw lastErr;
}

async function callOnce(seed: ProjectSeed, attempt: number): Promise<GeneratedProject> {
  const t0 = Date.now();
  console.log(`[projectGenerator] ${seed.slug}: starting Anthropic call (model=${MODEL}, attempt=${attempt})`);
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 300_000);
  try {
    const { object, usage } = await generateObject({
      model: aiSdkAnthropic(MODEL),
      schema: GeneratedProjectSchema,
      system: buildSystemPrompt(),
      prompt: buildUserPrompt(seed),
      maxOutputTokens: 16384,
      abortSignal: ac.signal,
      providerOptions: {
        anthropic: { structuredOutputMode: 'jsonTool' },
      },
    });
    console.log(`[projectGenerator] ${seed.slug}: ok in ${Date.now() - t0}ms, tokens in=${usage?.inputTokens ?? '?'} out=${usage?.outputTokens ?? '?'}`);
    return object;
  } catch (e: any) {
    const cause = e?.cause;
    const text = e?.text;
    const issues = cause?.issues ?? cause?.cause?.issues;
    console.error(`[projectGenerator] ${seed.slug}: FAILED in ${Date.now() - t0}ms: ${e?.name ?? ''} ${e?.message ?? e}`);
    if (issues) {
      console.error(`[projectGenerator] ${seed.slug}: zod issues:`, JSON.stringify(issues, null, 2).slice(0, 4000));
    } else if (cause) {
      console.error(`[projectGenerator] ${seed.slug}: cause:`, String(cause).slice(0, 1500));
    }
    if (text) {
      try {
        const fs = await import('node:fs');
        const path = `.local/wtw-llm-traces/${seed.slug}-failed-${Date.now()}.json`;
        fs.mkdirSync('.local/wtw-llm-traces', { recursive: true });
        fs.writeFileSync(path, typeof text === 'string' ? text : JSON.stringify(text));
        console.error(`[projectGenerator] ${seed.slug}: raw response written to ${path} (len=${typeof text === 'string' ? text.length : '?'})`);
      } catch {}
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
