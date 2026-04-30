import { type ReactNode } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  DollarSign,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { type AgentCommentaryProps } from '@/components/agent-first/AgentCommentary';
import { type AgentWidgetCardProps } from '@/components/agent-first/AgentWidgetCard';
import {
  type ToolCallInterventionProps,
  type ToolCallStatus,
} from '@/components/agent-first/ToolCallIntervention';
import { type CompanyConfig } from '@/lib/company-config-context';

export type GallerySectionId =
  | 'dashboard-shell'
  | 'dashboard-surface'
  | 'agent-widget-card'
  | 'agent-commentary'
  | 'tool-call-intervention';

export interface GalleryEntry<TProps> {
  id: string;
  label: string;
  note?: string;
  props: TProps;
  background?: 'light' | 'dark';
}

export interface GallerySection<TProps> {
  id: GallerySectionId;
  name: string;
  componentName: string;
  sourceFile: string;
  dashboard: string;
  description: string;
  entries: GalleryEntry<TProps>[];
}

export interface GallerySectionsBundle {
  dashboardShell: GallerySection<{
    __preview: 'shell-full' | 'shell-no-sidecar' | 'shell-empty';
  }>;
  dashboardSurface: GallerySection<{
    __preview: 'default' | 'compact' | 'interactive';
  }>;
  agentWidgetCard: GallerySection<AgentWidgetCardProps>;
  agentCommentary: GallerySection<AgentCommentaryProps>;
  toolCallIntervention: GallerySection<ToolCallInterventionProps>;
}

export interface GalleryFixtureContext {
  companyName: string;
  currency: string;
  currencySymbol: string;
  cfo?: string;
  cro?: string;
  ceo?: string;
}

export function fixtureContextFromConfig(
  config: CompanyConfig & { currencySymbol: string },
): GalleryFixtureContext {
  return {
    companyName: config.companyName,
    currency: config.currency,
    currencySymbol: config.currencySymbol,
    cfo: config.cfo,
    cro: config.cro,
    ceo: config.ceo,
  };
}

const LONG_LABEL =
  'Stichting Pensioenfonds voor de Gezondheid, Geestelijke en Maatschappelijke Belangen';
const LONG_PARAGRAPH =
  'A fully agent-first widget can carry a long, multi-clause narrative explanation that explores the trade-offs between cost, risk, and benefit; we deliberately keep the prose dense to verify the card still renders cleanly when the executive summary spills past five or six lines without producing horizontal scroll or breaking the grid.';

const SAMPLE_SOURCES = [
  { label: 'Q3 2025 Board pack', caption: 'page 4, "Combined ratio"' },
  { label: 'FinOps cost ledger', href: '#', caption: 'tenant configId' },
  { label: 'Strategic plan 2025-2027', caption: 'pillar 2' },
];

function MiniMetric({ value, label, color }: { value: ReactNode; label: ReactNode; color?: string }) {
  return (
    <div className="space-y-1">
      <div className="text-3xl font-semibold text-gray-900" style={color ? { color } : undefined}>
        {value}
      </div>
      <div className="text-xs uppercase tracking-wider text-gray-500">{label}</div>
    </div>
  );
}

function MiniBars() {
  const heights = [40, 60, 35, 80, 55, 70, 90, 65, 50, 75, 85, 95];
  return (
    <div className="flex items-end gap-1.5 h-24" aria-hidden="true">
      {heights.map((h, i) => (
        <div
          key={i}
          className="flex-1 rounded-t-sm"
          style={{
            height: `${h}%`,
            background: 'var(--color-brand-primary)',
            opacity: 0.35 + (i / heights.length) * 0.65,
          }}
        />
      ))}
    </div>
  );
}

function ErrorBlock({ message }: { message: string }) {
  return (
    <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
      <div className="flex items-center gap-2 font-semibold mb-1">
        <AlertTriangle className="h-4 w-4" />
        Failed to load
      </div>
      <p className="text-xs text-red-600/80">{message}</p>
    </div>
  );
}

function LoadingBlock() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-8 w-1/3" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-3 w-2/3" />
    </div>
  );
}

function EmptyBlock({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-md border border-dashed border-gray-300 bg-gray-50 p-6 text-center">
      <p className="text-sm text-gray-500">{children}</p>
    </div>
  );
}

function MissingExecRoles({ ceo }: { ceo?: string }) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <span className="text-sm text-gray-600">Group CFO</span>
        <span className="text-sm font-medium text-amber-700">Not configured</span>
      </div>
      <div className="flex items-baseline justify-between">
        <span className="text-sm text-gray-600">Group CRO</span>
        <span className="text-sm font-medium text-amber-700">Not configured</span>
      </div>
      <div className="flex items-baseline justify-between">
        <span className="text-sm text-gray-600">Group CEO</span>
        <span className="text-sm font-medium text-gray-900">{ceo || 'Not configured'}</span>
      </div>
    </div>
  );
}

const dashboardShellEntries: GalleryEntry<{
  __preview: 'shell-full' | 'shell-no-sidecar' | 'shell-empty';
}>[] = [
  {
    id: 'shell-full',
    label: 'Full layout (hero + grid + sidecar)',
    note: 'Hero strip, two-widget grid and a sidecar lane.',
    props: { __preview: 'shell-full' },
  },
  {
    id: 'shell-no-sidecar',
    label: 'No sidecar (full-width grid)',
    note: 'Used by dashboards without a chat lane.',
    props: { __preview: 'shell-no-sidecar' },
  },
  {
    id: 'shell-empty',
    label: 'Empty grid (waiting for agents)',
    note: 'Used when the agent has not produced any widgets yet.',
    props: { __preview: 'shell-empty' },
  },
];

const dashboardSurfaceEntries: GalleryEntry<{
  __preview: 'default' | 'compact' | 'interactive';
}>[] = [
  { id: 'surface-default', label: 'Default surface', props: { __preview: 'default' } },
  { id: 'surface-compact', label: 'Compact padding', props: { __preview: 'compact' } },
  { id: 'surface-interactive', label: 'Interactive (hover shadow)', props: { __preview: 'interactive' } },
];

function buildAgentWidgetCardEntries(
  ctx: GalleryFixtureContext,
): GalleryEntry<AgentWidgetCardProps>[] {
  const cur = ctx.currencySymbol;
  return [
    {
      id: 'card-full',
      label: 'Full data',
      props: {
        title: 'Portfolio ROI',
        subtitle: 'Trailing 12 months',
        icon: <TrendingUp className="h-4 w-4" />,
        badges: <Badge variant="outline" className="text-[10px]">LIVE</Badge>,
        actions: (
          <Button size="sm" variant="ghost" className="h-7 text-xs">
            Drill down
          </Button>
        ),
        footer: <span className="text-[11px] text-gray-500">Source: FinOps ledger · refreshed 2m ago</span>,
        children: (
          <div className="space-y-4">
            <MiniMetric value="+18.4%" label="vs. last quarter" color="var(--color-semantic-success)" />
            <MiniBars />
          </div>
        ),
        testId: 'gallery-card-full',
      },
    },
    {
      id: 'card-with-commentary',
      label: 'With agent commentary',
      note: 'The canonical pairing: chart + inline reasoning.',
      props: {
        title: 'Combined Ratio',
        subtitle: 'Industrial profitability pillar',
        icon: <BarChart3 className="h-4 w-4" />,
        badges: (
          <Badge variant="outline" className="text-[10px] border-0 bg-emerald-50 text-emerald-700">
            On track
          </Badge>
        ),
        children: (
          <div className="space-y-3">
            <MiniMetric value="94.2%" label="Target ≤ 96%" />
            <MiniBars />
          </div>
        ),
        commentary: {
          commentary: `Combined ratio is improving on the back of the auto-portfolio re-pricing executed in Q2 at ${ctx.companyName}.`,
          reasoning: 'Q2 auto-portfolio re-pricing (+1.8 pts on average premium) plus a 6.4% drop in attritional claims frequency in motor.',
          sources: SAMPLE_SOURCES,
          confidence: 0.82,
          agentName: 'Industrial Profitability Agent',
        },
        testId: 'gallery-card-commentary',
      },
    },
    {
      id: 'card-loading',
      label: 'Loading',
      props: {
        title: 'Cycle Time',
        subtitle: 'Intake → approval',
        icon: <Activity className="h-4 w-4" />,
        children: <LoadingBlock />,
        testId: 'gallery-card-loading',
      },
    },
    {
      id: 'card-empty',
      label: 'Empty',
      props: {
        title: 'Active interventions',
        subtitle: 'Awaiting approval',
        icon: <Sparkles className="h-4 w-4" />,
        children: (
          <EmptyBlock>
            No interventions have been proposed for {ctx.companyName} yet.
          </EmptyBlock>
        ),
        testId: 'gallery-card-empty',
      },
    },
    {
      id: 'card-error',
      label: 'Error',
      props: {
        title: 'Risk distribution',
        subtitle: 'By initiative',
        icon: <AlertTriangle className="h-4 w-4" />,
        badges: <Badge variant="destructive" className="text-[10px]">DEGRADED</Badge>,
        children: <ErrorBlock message="Risk Engine returned 503 — using last-known snapshot from 12 minutes ago." />,
        testId: 'gallery-card-error',
      },
    },
    {
      id: 'card-missing-exec-roles',
      label: 'Edge — missing CFO/CRO',
      note: 'How a leadership widget renders for under-configured tenants.',
      props: {
        title: 'Executive sponsors',
        subtitle: 'Group leadership',
        icon: <Building2 className="h-4 w-4" />,
        badges: (
          <Badge variant="outline" className="text-[10px] border-amber-300 bg-amber-50 text-amber-800">
            INCOMPLETE
          </Badge>
        ),
        children: <MissingExecRoles ceo={ctx.ceo} />,
        footer: <span className="text-[11px] text-amber-700">Update missing roles in tenant settings to unlock CFO and CRO commentary.</span>,
        testId: 'gallery-card-exec-roles',
      },
    },
    {
      id: 'card-long-name',
      label: 'Edge — very long company name',
      props: {
        title: LONG_LABEL,
        subtitle: 'Annualised premium reserves',
        icon: <Building2 className="h-4 w-4" />,
        children: (
          <div className="space-y-3">
            <MiniMetric value={`${cur} 4.21bn`} label="Solvency II margin" />
            <MiniBars />
          </div>
        ),
        testId: 'gallery-card-long-name',
      },
    },
    {
      id: 'card-currency',
      label: `Edge — tenant currency in body (${ctx.currency})`,
      note: 'Body uses the active tenant currency symbol — switch tenants to see the value re-skin.',
      props: {
        title: 'Forecasted benefits',
        subtitle: 'Next 4 quarters',
        icon: <DollarSign className="h-4 w-4" />,
        children: (
          <div className="space-y-3">
            <MiniMetric value={`${cur} 312.8m`} label="Realised vs forecast" />
            <p className="text-xs text-gray-500">
              Tenant currency drives the unit prefix; this widget renders <strong>{ctx.currency}</strong> via the
              active company config and holds no currency assumptions of its own.
            </p>
          </div>
        ),
        testId: 'gallery-card-currency',
      },
    },
    {
      id: 'card-compact',
      label: 'Compact variant',
      props: {
        title: 'Approval velocity',
        subtitle: 'This week',
        icon: <Target className="h-4 w-4" />,
        compact: true,
        children: <MiniMetric value="3.8d" label="Avg. cycle" />,
        testId: 'gallery-card-compact',
      },
    },
    {
      id: 'card-generative',
      label: 'Generative-styled (border + badge)',
      note: 'Static card rendered with the agent surface tint to match generative widgets.',
      props: {
        title: 'Scenario projection',
        subtitle: 'Composed by the Planning agent',
        icon: <Sparkles className="h-4 w-4" />,
        generative: true,
        children: (
          <div className="space-y-3">
            <MiniMetric value="68%" label="On-track scenarios" color="var(--color-brand-primary)" />
            <MiniBars />
          </div>
        ),
        testId: 'gallery-card-generative',
      },
    },
    {
      id: 'card-on-dark',
      label: 'Dark surround (contrast check)',
      props: {
        title: 'Cost runway',
        subtitle: 'Q4 close',
        icon: <DollarSign className="h-4 w-4" />,
        children: (
          <div className="space-y-3">
            <MiniMetric value={`${cur} 12.4m`} label="Burn / month" />
            <MiniBars />
          </div>
        ),
        testId: 'gallery-card-dark',
      },
      background: 'dark',
    },
  ];
}

function buildAgentCommentaryEntries(
  ctx: GalleryFixtureContext,
): GalleryEntry<AgentCommentaryProps>[] {
  return [
    {
      id: 'commentary-full',
      label: 'Full — text + reasoning + sources',
      props: {
        commentary: `Combined ratio improvement is durable for ${ctx.companyName}: it traces to structural re-pricing rather than to one-off catastrophic recoveries.`,
        reasoning: 'Auto-portfolio re-pricing in Q2 lifted the average premium by 1.8 pts; attritional claims frequency fell 6.4% in motor; cat losses are within plan.',
        sources: SAMPLE_SOURCES,
        confidence: 0.82,
        agentName: 'Industrial Profitability Agent',
      },
    },
    {
      id: 'commentary-streaming',
      label: 'Streaming',
      props: {
        commentary: 'Drafting the Q3 narrative — pulling KPI deltas from the FinOps ledger…',
        streaming: true,
        agentName: 'FinOps Agent',
      },
    },
    {
      id: 'commentary-low-confidence',
      label: 'Low confidence',
      props: {
        commentary: 'Sample size is small; the trend may not hold beyond next month.',
        confidence: 0.32,
        sources: [SAMPLE_SOURCES[0]],
        agentName: 'OKR Agent',
      },
    },
    {
      id: 'commentary-medium-confidence',
      label: 'Medium confidence',
      props: {
        commentary: 'Forecast assumes the renewals pipeline closes as currently weighted.',
        confidence: 0.61,
        sources: SAMPLE_SOURCES.slice(0, 2),
        agentName: 'Planning Agent',
      },
    },
    {
      id: 'commentary-sources-only',
      label: 'Sources only — no commentary',
      props: {
        sources: SAMPLE_SOURCES,
        agentName: 'Governance Guardian',
      },
    },
    {
      id: 'commentary-compact',
      label: 'Compact (tight under metric)',
      props: {
        commentary: 'Year-on-year delta consistent with prior quarter.',
        confidence: 0.78,
        compact: true,
        agentName: 'OKR Agent',
      },
    },
    {
      id: 'commentary-long',
      label: 'Edge — very long narrative',
      props: {
        commentary: LONG_PARAGRAPH,
        reasoning: LONG_PARAGRAPH,
        sources: SAMPLE_SOURCES,
        confidence: 0.71,
        agentName: 'TMO Agent',
      },
    },
    {
      id: 'commentary-empty',
      label: 'Empty (renders nothing)',
      note: 'Returns `null` if no content is provided — used when the agent has not commented.',
      props: {},
    },
  ];
}

const interventionStatuses: ToolCallStatus[] = [
  'pending',
  'approved',
  'executing',
  'dismissed',
  'failed',
];

function buildBaseInterventionProps(
  ctx: GalleryFixtureContext,
): Omit<ToolCallInterventionProps, 'status'> {
  return {
    toolName: 'proposeIntervention',
    headline: `Re-baseline Q4 forecast for the AutoClaims modernization initiative at ${ctx.companyName}`,
    description:
      'The initiative is trending 18 days behind the latest plan; re-baselining now keeps downstream PMO milestones aligned.',
    input: {
      initiativeId: 'init_auto_claims_2025',
      delta: { days: 18, direction: 'late' },
      cascade: ['pmo.q4.gate', 'finops.q4.runway'],
      tenantCurrency: ctx.currency,
    },
    severity: 'high',
    confidence: 0.78,
    projectName: 'AutoClaims Modernization',
    agentSource: 'Planning Agent',
    onApprove: () => {},
    onDismiss: () => {},
  };
}

function buildToolCallInterventionEntries(
  ctx: GalleryFixtureContext,
): GalleryEntry<ToolCallInterventionProps>[] {
  const base = buildBaseInterventionProps(ctx);
  const cur = ctx.currencySymbol;

  const statusEntries: GalleryEntry<ToolCallInterventionProps>[] = interventionStatuses.map(
    (status) => ({
      id: `intervention-${status}`,
      label: `Status — ${status}`,
      props: {
        ...base,
        status,
        testId: `gallery-intervention-${status}`,
      },
    }),
  );

  const edgeEntries: GalleryEntry<ToolCallInterventionProps>[] = [
    {
      id: 'intervention-critical',
      label: 'Severity — critical',
      props: {
        ...base,
        severity: 'critical',
        headline: 'Pause vendor onboarding pending Solvency II review',
        status: 'pending',
        confidence: 0.94,
      },
    },
    {
      id: 'intervention-low',
      label: 'Severity — low (no project)',
      props: {
        ...base,
        severity: 'low',
        headline: 'Re-tag intake ticket category',
        projectName: undefined,
        confidence: 0.46,
        status: 'pending',
      },
    },
    {
      id: 'intervention-output',
      label: 'With execution result',
      props: {
        ...base,
        status: 'approved',
        output: `Updated 12 PMO gate dependencies. Forecast variance reduced from 18d to 4d. Estimated savings: ${cur} 1.2m.`,
      },
    },
    {
      id: 'intervention-long',
      label: 'Edge — long headline + description',
      props: {
        ...base,
        status: 'pending',
        headline:
          'Re-evaluate the Industrial Profitability vs. Distribution Network rebalancing plan after the Q3 reserve release reshapes capital headroom',
        description: LONG_PARAGRAPH,
      },
    },
    {
      id: 'intervention-no-confidence',
      label: 'Edge — no confidence chip, no severity',
      props: {
        ...base,
        status: 'pending',
        severity: undefined,
        confidence: undefined,
        projectName: undefined,
        agentSource: undefined,
        headline: 'Schedule a follow-up review',
      },
    },
  ];

  return [...statusEntries, ...edgeEntries];
}

export function buildGallerySections(ctx: GalleryFixtureContext): GallerySectionsBundle {
  return {
    dashboardShell: {
      id: 'dashboard-shell',
      name: 'Dashboard Shell',
      componentName: 'DashboardShell',
      sourceFile: 'client/src/components/agent-first/DashboardShell.tsx',
      dashboard: 'Foundation — Command Center (rolling out to all redesigned dashboards)',
      description:
        'Page-level layout shell with hero, grid and sidecar slots. Renders the same way regardless of which agent fills the slots.',
      entries: dashboardShellEntries,
    },
    dashboardSurface: {
      id: 'dashboard-surface',
      name: 'Dashboard Surface',
      componentName: 'DashboardSurface',
      sourceFile: 'client/src/components/agent-first/DashboardShell.tsx',
      dashboard: 'Foundation — wraps hero/sidecar content',
      description:
        'Lightweight card wrapper that applies the agent-first surface tokens (radius, border, shadow). Used when AgentWidgetCard is too opinionated.',
      entries: dashboardSurfaceEntries,
    },
    agentWidgetCard: {
      id: 'agent-widget-card',
      name: 'Agent Widget Card',
      componentName: 'AgentWidgetCard',
      sourceFile: 'client/src/components/agent-first/AgentWidgetCard.tsx',
      dashboard: 'Foundation — Command Center; will be reused by every redesigned dashboard',
      description:
        'Canonical anatomy for an agent-first widget: header (title + badges + actions), body, optional inline AgentCommentary, optional footer.',
      entries: buildAgentWidgetCardEntries(ctx),
    },
    agentCommentary: {
      id: 'agent-commentary',
      name: 'Agent Commentary',
      componentName: 'AgentCommentary',
      sourceFile: 'client/src/components/agent-first/AgentCommentary.tsx',
      dashboard: 'Foundation — attaches to any AgentWidgetCard',
      description:
        'Inline reasoning + sources + confidence block attached to a widget. Used wherever an agent should annotate static or live content.',
      entries: buildAgentCommentaryEntries(ctx),
    },
    toolCallIntervention: {
      id: 'tool-call-intervention',
      name: 'Tool Call Intervention',
      componentName: 'ToolCallIntervention',
      sourceFile: 'client/src/components/agent-first/ToolCallIntervention.tsx',
      dashboard: 'Foundation — surfaces tool() invocations from any agent',
      description:
        'Renders an agent tool call as an interactive card. Covers the full lifecycle: pending, approved, executing, dismissed, failed.',
      entries: buildToolCallInterventionEntries(ctx),
    },
  };
}

/**
 * Inventory of every static widget primitive shipped by the agent-first foundation.
 * Grouped by which dashboard mounts them in production. Keep this list in sync with
 * `buildGallerySections` above so reviewers can audit coverage at a glance.
 */
export const STATIC_PRIMITIVE_INVENTORY: Array<{
  dashboard: string;
  primitives: { component: string; sourceFile: string }[];
}> = [
  {
    dashboard: 'Foundation (Command Center / dashboard) — `/dashboard`',
    primitives: [
      {
        component: 'DashboardShell',
        sourceFile: 'client/src/components/agent-first/DashboardShell.tsx',
      },
      {
        component: 'DashboardSurface',
        sourceFile: 'client/src/components/agent-first/DashboardShell.tsx',
      },
      {
        component: 'AgentWidgetCard',
        sourceFile: 'client/src/components/agent-first/AgentWidgetCard.tsx',
      },
      {
        component: 'AgentCommentary',
        sourceFile: 'client/src/components/agent-first/AgentCommentary.tsx',
      },
      {
        component: 'ToolCallIntervention',
        sourceFile: 'client/src/components/agent-first/ToolCallIntervention.tsx',
      },
    ],
  },
];
