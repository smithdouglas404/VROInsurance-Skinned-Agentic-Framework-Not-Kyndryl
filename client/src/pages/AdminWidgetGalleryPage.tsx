import { useEffect, useMemo, useState } from 'react';
import { tenantFetch } from '@/lib/queryClient';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { Link } from 'wouter';
import { ArrowDown, ArrowLeft, ArrowUp, ChevronDown, Loader2, Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import type { DashboardSection, SectionLayoutResponse } from '@shared/dashboardSectionLayouts';
import { getSectionWidgets } from '@/lib/widgetRegistry';
import { useAuth } from '@/hooks/use-auth';
import {
  AgentWidgetCard,
  type AgentWidgetCardProps,
} from '@/components/agent-first/AgentWidgetCard';
import {
  AgentCommentary,
  type AgentCommentaryProps,
} from '@/components/agent-first/AgentCommentary';
import {
  ToolCallIntervention,
  type ToolCallInterventionProps,
} from '@/components/agent-first/ToolCallIntervention';
import {
  DashboardShell,
  DashboardSurface,
} from '@/components/agent-first/DashboardShell';
import { renderAgentBlock } from '@/components/agent-first/AgentSurface';
import type { ComponentBlock, LayoutSection } from '@/components/agent-first/componentSpec';
import { cn } from '@/lib/utils';
import { useCompanyConfig } from '@/lib/company-config-context';
import {
  STATIC_PRIMITIVE_INVENTORY,
  buildGallerySections,
  fixtureContextFromConfig,
  type GalleryEntry,
  type GallerySection,
} from '@/lib/widget-gallery-fixtures';

const NEW_COMPONENT_SAMPLES: ComponentBlock[] = [
  {
    component: 'DataTable',
    title: 'Top initiatives by NPV',
    columns: ['Project', 'NPV', 'Phase', 'Status'],
    rows: [
      ['Vie épargne digitale', '€12.4M', 'Build', 'On-track'],
      ['Pricing IARD AI', '€8.9M', 'Pilot', 'At-risk'],
      ['Salesforce CRM', '€6.1M', 'Rollout', 'On-track'],
    ],
  },
  {
    component: 'Timeline',
    title: 'Quarterly milestones',
    items: [
      { date: '2026-Q2', title: 'Pricing pilot live', status: 'in-progress' },
      { date: '2026-Q3', title: 'Salesforce rollout EU', status: 'planned' },
      { date: '2026-Q4', title: 'Risk model v3', status: 'planned' },
    ],
  },
  {
    component: 'ComparisonGrid',
    title: 'Plan vs actual',
    leftLabel: 'Plan',
    rightLabel: 'Actual',
    rows: [
      { left: '€18.0M', right: '€19.8M', category: 'Spend YTD' },
      { left: '€7.2M', right: '€8.5M', category: 'Benefits YTD' },
      { left: '42', right: '46', category: 'Active projects' },
    ],
  },
  {
    component: 'FunnelChart',
    title: 'Pipeline progression',
    stages: [
      { label: 'Identified', value: 120 },
      { label: 'Approved', value: 86 },
      { label: 'In delivery', value: 52 },
      { label: 'Realised', value: 31 },
    ],
  },
  {
    component: 'ProjectCard',
    name: 'Vie épargne digitale',
    status: 'on-track',
    owner: 'C. Martin',
    budget: '€5.4M',
    spent: '€5.12M',
    progressPct: 64,
    okrPct: 72,
    highlight: 'UAT sign-off scheduled 2026-06-15',
  },
];

const SAMPLE_COMPOSED_LAYOUT: LayoutSection[] = [
  {
    id: 'overview',
    title: 'Portfolio overview',
    width: 'full',
    blocks: [
      {
        component: 'KpiTile',
        label: 'Spend YTD',
        value: '€19.8M',
        delta: '+10% vs plan',
        direction: 'up',
        tone: 'negative',
      },
      {
        component: 'KpiTile',
        label: 'Benefits YTD',
        value: '€8.5M',
        delta: '+18% vs plan',
        direction: 'up',
        tone: 'positive',
      },
      {
        component: 'KpiTile',
        label: 'Active projects',
        value: '46',
        delta: '+4',
        direction: 'up',
        tone: 'neutral',
      },
    ],
  },
  {
    id: 'top-projects',
    title: 'Top projects',
    width: 'half',
    blocks: [NEW_COMPONENT_SAMPLES[0]],
  },
  {
    id: 'milestones',
    title: 'Milestones',
    width: 'half',
    blocks: [NEW_COMPONENT_SAMPLES[1]],
  },
];

interface WhiteLabelConfigSummary {
  id: string;
  companyName: string;
  appliedAt?: string | null;
}

export function CompanySectionPolicy({
  section,
  configId,
  canAdmin,
}: {
  section: DashboardSection;
  configId: string;
  canAdmin: boolean;
}) {
  const queryClient = useQueryClient();
  const definitions = getSectionWidgets(section);
  const queryKey = ['/api/layouts/sections', section, 'company-policy', configId] as const;
  const policyQuery = useQuery<SectionLayoutResponse>({
    queryKey,
    queryFn: async () => {
      const response = await tenantFetch(`/api/layouts/sections/${section}`, {
        credentials: 'include',
        headers: { 'x-config-id': configId },
      });
      if (response.status === 401 || response.status === 403) {
        throw new Error('Company policy management is unavailable in this public demo.');
      }
      if (!response.ok) throw new Error(`Failed to load company policy (${response.status})`);
      return response.json();
    },
    enabled: canAdmin,
  });
  const [available, setAvailable] = useState<Set<string>>(new Set());
  const [defaultOrder, setDefaultOrder] = useState<string[]>([]);

  useEffect(() => {
    if (!policyQuery.data) return;
    setAvailable(new Set(policyQuery.data.availableWidgets));
    setDefaultOrder(policyQuery.data.defaultWidgets);
  }, [policyQuery.data, configId]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const availableWidgets = definitions
        .map((widget) => widget.id)
        .filter((id) => available.has(id));
      const defaultWidgets = defaultOrder.filter((id) => available.has(id));
      const response = await tenantFetch(`/api/layouts/sections/${section}/company`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-config-id': configId,
        },
        body: JSON.stringify({ availableWidgets, defaultWidgets }),
      });
      if (response.status === 401 || response.status === 403) {
        const body = await response.json().catch(() => null) as { error?: string; message?: string } | null;
        throw new Error(body?.error || body?.message || 'Company policy management is unavailable in this public demo.');
      }
      if (!response.ok) {
        const body = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(body?.error || `Failed to save company policy (${response.status})`);
      }
      return response.json() as Promise<SectionLayoutResponse>;
    },
    onSuccess: (response) => {
      queryClient.setQueryData(queryKey, response);
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey;
          return key[0] === '/api/layouts/sections'
            && key[1] === section
            && key[2] === configId;
        },
      });
    },
  });

  const toggleDefault = (id: string, checked: boolean) => {
    setDefaultOrder((current) => checked
      ? (current.includes(id) ? current : [...current, id])
      : current.filter((item) => item !== id));
  };
  const moveDefault = (id: string, direction: -1 | 1) => {
    setDefaultOrder((current) => {
      const index = current.indexOf(id);
      const destination = index + direction;
      if (index < 0 || destination < 0 || destination >= current.length) return current;
      const next = [...current];
      [next[index], next[destination]] = [next[destination], next[index]];
      return next;
    });
  };
  const unavailableDefaults = defaultOrder.filter((id) => !available.has(id));
  const blocked = !canAdmin || policyQuery.isError || policyQuery.isLoading || saveMutation.isPending;
  const displayedDefinitions = [
    ...defaultOrder
      .map((id) => definitions.find((widget) => widget.id === id))
      .filter((widget): widget is (typeof definitions)[number] => !!widget),
    ...definitions.filter((widget) => !defaultOrder.includes(widget.id)),
  ];

  return (
    <Card data-testid={`card-section-policy-${section}`}>
      <CardContent className="pt-6 space-y-4">
        <div>
          <h3 className="font-semibold text-gray-900">
            {section === 'delivery' ? 'Delivery' : 'Value streams'}
          </h3>
          <p className="text-xs text-gray-500">
            Approve available cards, then choose the company default visibility and order.
            Nothing changes until Save company default is selected.
          </p>
        </div>
        {policyQuery.isLoading && (
          <p className="text-sm text-gray-500"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Loading policy…</p>
        )}
        {!canAdmin && (
          <p role="alert" className="text-sm text-red-600">
            Company policy management is unavailable in this public demo.
          </p>
        )}
        {displayedDefinitions.map((widget) => {
          const approved = available.has(widget.id);
          const isDefault = defaultOrder.includes(widget.id);
          const position = defaultOrder.indexOf(widget.id);
          return (
            <div key={widget.id} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 rounded-md border p-3">
              <div>
                <div className="text-sm font-medium">{widget.name}</div>
                <div className="text-xs text-gray-500">{widget.description}</div>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <Checkbox
                  checked={approved}
                  disabled={blocked}
                  onCheckedChange={(checked) => setAvailable((current) => {
                    const next = new Set(current);
                    if (checked === true) {
                      next.add(widget.id);
                    } else {
                      next.delete(widget.id);
                      setDefaultOrder((order) => order.filter((id) => id !== widget.id));
                    }
                    return next;
                  })}
                  aria-label={`Approve ${widget.name}`}
                />
                Approved
              </label>
              <div className="flex items-center gap-1">
                <label className="flex items-center gap-2 text-xs">
                  <Checkbox
                    checked={isDefault}
                    disabled={blocked || !approved}
                    onCheckedChange={(checked) => toggleDefault(widget.id, checked === true)}
                    aria-label={`Show ${widget.name} by default`}
                  />
                  Default
                </label>
                <Button size="icon" variant="ghost" className="h-7 w-7" disabled={blocked || !approved || !isDefault || position <= 0} onClick={() => moveDefault(widget.id, -1)} aria-label={`Move ${widget.name} up`}>
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button size="icon" variant="ghost" className="h-7 w-7" disabled={blocked || !approved || !isDefault || position >= defaultOrder.length - 1} onClick={() => moveDefault(widget.id, 1)} aria-label={`Move ${widget.name} down`}>
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          );
        })}
        {unavailableDefaults.length > 0 && (
          <p role="alert" className="text-sm text-red-600">
            Every default card must also be approved. Re-approve it or remove it from the default.
          </p>
        )}
        {(policyQuery.error || saveMutation.error) && (
          <p role="alert" className="text-sm text-red-600">
            {((saveMutation.error ?? policyQuery.error) as Error).message}
          </p>
        )}
        <div className="flex justify-end">
          <Button
            disabled={blocked || unavailableDefaults.length > 0}
            onClick={() => saveMutation.mutate()}
          >
            {saveMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save company default
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function GalleryHeader({
  configs,
  activeId,
  onSwitch,
  switching,
  canSwitchTenant,
  darkSurface,
  onToggleDarkSurface,
}: {
  configs: WhiteLabelConfigSummary[] | undefined;
  activeId: string | undefined;
  onSwitch: (id: string) => void;
  switching: boolean;
  canSwitchTenant: boolean;
  darkSurface: boolean;
  onToggleDarkSurface: (next: boolean) => void;
}) {
  const company = useCompanyConfig();
  return (
    <header className="bg-white border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-6 py-4 flex flex-wrap items-center gap-4 justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/home"
            className="text-gray-500 hover:text-gray-900 inline-flex items-center gap-1 text-sm"
            data-testid="link-back-home"
          >
            <ArrowLeft className="h-4 w-4" />
            Home
          </Link>
          <span className="text-gray-300">/</span>
          <h1 className="text-lg font-semibold text-gray-900 truncate" data-testid="text-gallery-title">
            Static Widget Preview Gallery
          </h1>
          <Badge variant="outline" className="text-[10px] uppercase tracking-wide">
            Admin only
          </Badge>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-gray-500">Tenant:</span>
            <div
              className="inline-flex h-3 w-3 rounded-full border border-gray-300"
              style={{ background: company.primaryColor }}
              aria-hidden="true"
            />
            <span className="font-medium text-gray-900" data-testid="text-active-tenant">
              {company.companyName}
            </span>
            <span className="text-gray-400">·</span>
            <span className="text-gray-500" data-testid="text-active-currency">{company.currency}</span>
          </div>

          <div className="relative">
            <select
              className="appearance-none border rounded-md pl-3 pr-8 py-1.5 text-sm bg-white hover:bg-gray-50 disabled:opacity-50"
              value={activeId ?? ''}
              disabled={!canSwitchTenant || !configs || switching}
              onChange={(e) => e.target.value && onSwitch(e.target.value)}
              data-testid="select-tenant"
              aria-label="Switch active tenant"
            >
              <option value="" disabled>
                Switch tenant…
              </option>
              {(configs ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
            {switching ? (
              <Loader2 className="h-4 w-4 animate-spin absolute right-2 top-1/2 -translate-y-1/2 text-gray-500" />
            ) : (
              <ChevronDown className="h-4 w-4 absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            )}
          </div>

          <Button
            size="sm"
            variant="outline"
            onClick={() => onToggleDarkSurface(!darkSurface)}
            data-testid="button-toggle-dark-surface"
          >
            {darkSurface ? (
              <>
                <Sun className="h-4 w-4 mr-1.5" /> Light surface
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 mr-1.5" /> Dark surface
              </>
            )}
          </Button>
        </div>
      </div>
    </header>
  );
}

function StateLabel({ entry }: { entry: GalleryEntry<unknown> }) {
  return (
    <div className="mb-2">
      <div className="text-xs font-semibold uppercase tracking-wider text-gray-700">
        {entry.label}
      </div>
      {entry.note && <p className="text-[11px] text-gray-500 mt-0.5">{entry.note}</p>}
    </div>
  );
}

function PreviewSurface({
  background,
  forceDark,
  children,
}: {
  background?: 'light' | 'dark';
  forceDark: boolean;
  children: React.ReactNode;
}) {
  const isDark = background === 'dark' || forceDark;
  return (
    <div
      className="rounded-lg p-4 border"
      style={{
        background: isDark ? '#0F172A' : '#F8FAFC',
        borderColor: isDark ? '#1E293B' : '#E2E8F0',
      }}
    >
      {children}
    </div>
  );
}

function SectionHeader({ section }: { section: GallerySection<unknown> }) {
  return (
    <div className="mb-4">
      <div className="flex items-baseline gap-3 flex-wrap">
        <h2 className="text-xl font-semibold text-gray-900" data-testid={`section-title-${section.id}`}>
          {section.name}
        </h2>
        <code className="text-xs px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 font-mono">
          &lt;{section.componentName} /&gt;
        </code>
      </div>
      <p className="text-sm text-gray-600 mt-1">{section.description}</p>
      <p className="text-[11px] text-gray-500 mt-1">
        Source: <code className="font-mono">{section.sourceFile}</code> · {section.dashboard}
      </p>
    </div>
  );
}

function ShellPreview({
  variant,
}: {
  variant: 'shell-full' | 'shell-no-sidecar' | 'shell-empty';
}) {
  const heroBlock = (
    <DashboardSurface compact>
      <div className="text-sm text-gray-700">
        <span className="font-semibold">Hero strip</span> — typically the streaming executive insight.
      </div>
    </DashboardSurface>
  );
  const placeholder = (label: string) => (
    <DashboardSurface>
      <div className="h-24 flex items-center justify-center text-gray-500 text-sm">{label}</div>
    </DashboardSurface>
  );
  const sidecarBlock = (
    <DashboardSurface compact>
      <div className="text-sm font-semibold text-gray-700 mb-1">Sidecar</div>
      <p className="text-xs text-gray-500">Chat, agent activity, or tool-call queue lives here.</p>
    </DashboardSurface>
  );

  if (variant === 'shell-empty') {
    return (
      <DashboardShell title="Empty dashboard" subtitle="Awaiting agent output">
        <div className="rounded-md border border-dashed border-gray-300 bg-gray-50 p-12 text-center">
          <p className="text-sm text-gray-500">No widgets composed yet.</p>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell
      title={variant === 'shell-full' ? 'FinOps' : 'OKR cascade'}
      subtitle="Trailing 30 days"
      actions={<Button size="sm" variant="outline">Refresh</Button>}
      hero={heroBlock}
      sidecar={variant === 'shell-full' ? sidecarBlock : undefined}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {placeholder('Widget A')}
        {placeholder('Widget B')}
      </div>
    </DashboardShell>
  );
}

function SurfacePreview({
  variant,
}: {
  variant: 'default' | 'compact' | 'interactive';
}) {
  return (
    <DashboardSurface compact={variant === 'compact'} interactive={variant === 'interactive'}>
      <div className="space-y-1">
        <div className="text-sm font-semibold text-gray-900">Surface ({variant})</div>
        <p className="text-xs text-gray-500">
          Border, radius, shadow and padding come from <code className="font-mono">widgetTokens</code>.
        </p>
      </div>
    </DashboardSurface>
  );
}

function GallerySectionGrid<T>({
  section,
  forceDark,
  renderEntry,
  columns = 3,
}: {
  section: GallerySection<T>;
  forceDark: boolean;
  renderEntry: (entry: GalleryEntry<T>) => React.ReactNode;
  columns?: 1 | 2 | 3;
}) {
  const colClass =
    columns === 1
      ? 'grid-cols-1'
      : columns === 2
      ? 'grid-cols-1 md:grid-cols-2'
      : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3';
  return (
    <section className="mb-12" data-testid={`gallery-section-${section.id}`}>
      <SectionHeader section={section as GallerySection<unknown>} />
      <div className={`grid ${colClass} gap-4`}>
        {section.entries.map((entry) => (
          <div key={entry.id} data-testid={`gallery-entry-${section.id}-${entry.id}`}>
            <StateLabel entry={entry as GalleryEntry<unknown>} />
            <PreviewSurface background={entry.background} forceDark={forceDark}>
              {renderEntry(entry)}
            </PreviewSurface>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function AdminWidgetGalleryPage() {
  const queryClient = useQueryClient();
  const [forceDark, setForceDark] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [accessChecked, setAccessChecked] = useState(false);
  const { canAdmin, canManagePlatform } = useAuth();

  const accessQuery = useQuery({
    queryKey: ['/api/admin/widget-gallery/access'],
    queryFn: async () => {
      const res = await tenantFetch('/api/admin/widget-gallery/access');
      if (res.status === 401 || res.status === 403) {
        throw new Error('You must be signed in as an admin to view the widget gallery.');
      }
      if (!res.ok) {
        throw new Error(`Access check failed (${res.status})`);
      }
      return (await res.json()) as { allowed: boolean };
    },
    retry: false,
  });

  useEffect(() => {
    if (accessQuery.isError) {
      setAccessError(
        (accessQuery.error as Error)?.message ?? 'You do not have access to this page.',
      );
      setAccessChecked(true);
    } else if (accessQuery.data?.allowed) {
      setAccessError(null);
      setAccessChecked(true);
    }
  }, [accessQuery.data, accessQuery.isError, accessQuery.error]);

  const configsQuery = useQuery<WhiteLabelConfigSummary[]>({
    queryKey: ['/api/white-label/configs'],
    queryFn: async () => {
      const res = await tenantFetch('/api/white-label/configs');
      if (!res.ok) throw new Error('Failed to load tenants');
      return res.json();
    },
    enabled: !!accessQuery.data?.allowed,
  });

  const activeQuery = useQuery<{ id?: string } | null>({
    queryKey: ['/api/white-label/active'],
    queryFn: async () => {
      const res = await tenantFetch('/api/white-label/active');
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!accessQuery.data?.allowed,
  });

  const switchMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await tenantFetch(`/api/white-label/switch/${id}`, { method: 'POST' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Failed to switch tenant' }));
        throw new Error(err.error || 'Failed to switch tenant');
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/white-label/active'] });
      queryClient.invalidateQueries({ queryKey: ['/api/white-label/configs'] });
    },
  });

  const sortedConfigs = useMemo(() => {
    if (!configsQuery.data) return undefined;
    return [...configsQuery.data].sort((a, b) =>
      a.companyName.localeCompare(b.companyName),
    );
  }, [configsQuery.data]);

  const company = useCompanyConfig();
  const gallerySections = useMemo(
    () => buildGallerySections(fixtureContextFromConfig(company)),
    [company],
  );

  if (!accessChecked && accessQuery.isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center text-gray-500">
          <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
          Checking admin access…
        </div>
      </div>
    );
  }

  if (accessError) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <Card className="max-w-md w-full" data-testid="card-access-denied">
          <CardContent className="pt-6 space-y-3 text-center">
            <h2 className="text-lg font-semibold text-gray-900">Access denied</h2>
            <p className="text-sm text-gray-600">{accessError}</p>
            <Link href="/home">
              <Button variant="outline" size="sm" data-testid="link-back-home-denied">
                Return home
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50" data-testid="page-widget-gallery">
      <GalleryHeader
        configs={sortedConfigs}
        activeId={activeQuery.data?.id}
        onSwitch={(id) => switchMutation.mutate(id)}
        switching={switchMutation.isPending}
        canSwitchTenant={canManagePlatform}
        darkSurface={forceDark}
        onToggleDarkSurface={setForceDark}
      />

      <main className="max-w-7xl mx-auto px-6 py-8 space-y-2">
        <Card className="mb-8" data-testid="card-gallery-summary">
          <CardContent className="pt-6 space-y-2">
            <p className="text-sm text-gray-700">
              This is a developer/admin surface that mounts every static widget primitive against
              fixture data so visual issues across tenants are obvious. The company policy editor
              above is the only server-backed area. Switching tenant re-renders previews under that
              tenant&apos;s branding and currency.
            </p>
            <ul className="text-xs text-gray-500 list-disc list-inside space-y-0.5">
              <li>Generative widgets compose themselves dynamically and are deliberately excluded.</li>
              <li>All data is fixture data — no DB queries, no AI calls, no agent runs.</li>
              <li>To add a widget to the gallery, edit <code className="font-mono">client/src/lib/widget-gallery-fixtures.tsx</code> and add a section in this page.</li>
            </ul>

            <div
              className="mt-4 pt-4 border-t border-gray-100 space-y-2"
              data-testid="region-primitive-inventory"
            >
              <div className="text-xs font-semibold uppercase tracking-wider text-gray-700">
                Static primitive inventory
              </div>
              {STATIC_PRIMITIVE_INVENTORY.map((group) => (
                <div key={group.dashboard} className="text-xs text-gray-600">
                  <div className="font-medium text-gray-800">{group.dashboard}</div>
                  <ul className="list-disc list-inside ml-2 mt-1 space-y-0.5">
                    {group.primitives.map((p) => (
                      <li key={p.component}>
                        <code className="font-mono">{p.component}</code>{' '}
                        <span className="text-gray-400">— {p.sourceFile}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <section className="mb-10 space-y-4" data-testid="gallery-section-company-layout-policy">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">Company section defaults</h2>
            <p className="mt-1 text-sm text-gray-600">
              Configure the approved gallery and initial card order for the active tenant.
              Untouched demo rendering remains unchanged. Reset views adopt the latest default,
              and unapproved cards are hidden from existing custom views.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <CompanySectionPolicy key={`${company.id}:${canAdmin}:delivery`} section="delivery" configId={company.id} canAdmin={canAdmin} />
            <CompanySectionPolicy key={`${company.id}:${canAdmin}:value-streams`} section="value-streams" configId={company.id} canAdmin={canAdmin} />
          </div>
        </section>

        <GallerySectionGrid
          section={gallerySections.dashboardShell}
          forceDark={forceDark}
          columns={1}
          renderEntry={(entry) => <ShellPreview variant={entry.props.__preview} />}
        />

        <GallerySectionGrid
          section={gallerySections.dashboardSurface}
          forceDark={forceDark}
          columns={2}
          renderEntry={(entry) => <SurfacePreview variant={entry.props.__preview} />}
        />

        <GallerySectionGrid
          section={gallerySections.agentWidgetCard}
          forceDark={forceDark}
          renderEntry={(entry) => <AgentWidgetCard {...(entry.props as AgentWidgetCardProps)} />}
        />

        <GallerySectionGrid
          section={gallerySections.agentCommentary}
          forceDark={forceDark}
          renderEntry={(entry) => {
            const props = entry.props as AgentCommentaryProps;
            const hasContent =
              props.commentary || props.reasoning || (props.sources && props.sources.length > 0) || props.streaming;
            if (!hasContent) {
              return (
                <div className="text-xs text-gray-500 italic">
                  Renders <code className="font-mono">null</code> with no content. (Verified.)
                </div>
              );
            }
            return <AgentCommentary {...props} />;
          }}
        />

        <GallerySectionGrid
          section={gallerySections.toolCallIntervention}
          forceDark={forceDark}
          renderEntry={(entry) => <ToolCallIntervention {...(entry.props as ToolCallInterventionProps)} />}
        />

        <section className="mb-12" data-testid="gallery-section-extended-components">
          <div className="mb-3">
            <h2 className="text-lg font-semibold text-gray-900">Extended agent components</h2>
            <p className="text-xs text-gray-500">
              DataTable, Timeline, ComparisonGrid, FunnelChart, ProjectCard — used by{' '}
              <code className="font-mono">/api/agent/component</code> and the new layout endpoint.
              Brand color follows the active tenant.
            </p>
          </div>
          <div
            className={cn(
              'rounded-lg border border-gray-200 p-4 grid grid-cols-1 md:grid-cols-2 gap-4',
              forceDark ? 'bg-gray-900' : 'bg-white',
            )}
            data-testid="grid-extended-components"
          >
            {NEW_COMPONENT_SAMPLES.map((block, i) => (
              <div
                key={block.component}
                className="rounded-md border border-gray-100 bg-white/60 p-3"
                data-testid={`gallery-extended-${block.component.toLowerCase()}`}
              >
                {renderAgentBlock(block, i)}
              </div>
            ))}
          </div>
        </section>

        <section className="mb-12" data-testid="gallery-section-composed-layout">
          <div className="mb-3">
            <h2 className="text-lg font-semibold text-gray-900">Sample composed layout</h2>
            <p className="text-xs text-gray-500">
              Static fixture of a multi-section <code className="font-mono">LayoutSpec</code> as
              produced by <code className="font-mono">/api/agent/layout</code>.
            </p>
          </div>
          <div
            className={cn(
              'rounded-lg border border-gray-200 p-4 space-y-4',
              forceDark ? 'bg-gray-900' : 'bg-white',
            )}
            data-testid="region-sample-composed-layout"
          >
            {SAMPLE_COMPOSED_LAYOUT.map((section) => (
              <div
                key={section.id}
                className={cn(
                  'rounded-md border border-gray-100 p-3',
                  section.width === 'half' ? 'md:w-1/2 md:inline-block md:align-top' : 'w-full',
                )}
                data-testid={`gallery-layout-section-${section.id}`}
              >
                <div className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
                  {section.title}
                </div>
                <div className={cn('grid gap-3', section.id === 'overview' ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1')}>
                  {section.blocks.map((b, i) => (
                    <div key={i}>{renderAgentBlock(b, i)}</div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {accessQuery.isFetching && (
          <div className="text-xs text-gray-400 mt-8">
            <Skeleton className="h-3 w-32" />
          </div>
        )}
      </main>
    </div>
  );
}
