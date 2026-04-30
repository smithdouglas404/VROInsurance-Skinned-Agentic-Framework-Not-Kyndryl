import { useParams, useLocation, useSearch } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Loader2, ChevronLeft, Sparkles } from 'lucide-react';
import { LayoutSurface } from '@/components/agent-first/LayoutSurface';
import { DashboardShell } from '@/components/agent-first/DashboardShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { LayoutSpec } from '@/components/agent-first/componentSpec';

const EXAMPLE_PROMPTS = [
  'Quarterly value-realisation review for the L&S portfolio',
  'Show me a risk overview for AXA XL with timeline, projects, and a funnel chart',
  'Executive dashboard: top initiatives, OKR progress, and at-risk programs',
  'PMO health check across all divisions with stage breakdown',
];

interface LayoutRecord {
  id: string;
  name: string;
  pinned: boolean;
  isDefaultTemplate?: boolean;
  spec: LayoutSpec;
  updatedAt: string;
}

/**
 * `/dashboard/composed/:layoutId` — renders a saved agent-composed dashboard
 * by id. Owns the data fetch (via React Query) and hands the spec to
 * `<LayoutSurface saved={...} />` which handles all editing/pin/delete UX.
 *
 * `:layoutId === "new"` short-circuits to compose mode using `?prompt=…`
 * from the query string, so the same route handles both "look at this
 * saved one" and "agent, compose me a fresh one".
 */
export default function ComposedDashboardPage() {
  const params = useParams<{ layoutId: string }>();
  const [, navigate] = useLocation();
  const layoutId = params.layoutId;

  const isNew = layoutId === 'new';
  const searchString = useSearch();
  const composeQuery = isNew ? new URLSearchParams(searchString) : null;
  const composePrompt = composeQuery?.get('prompt') ?? undefined;
  const composeMode = (composeQuery?.get('mode') as 'vro' | 'pmo' | null) ?? undefined;
  const composeTemplateId = composeQuery?.get('templateId') ?? undefined;

  const query = useQuery<{ layout: LayoutRecord }>({
    queryKey: ['/api/layouts', layoutId],
    queryFn: async () => {
      const res = await fetch(`/api/layouts/${layoutId}`, { credentials: 'include' });
      if (!res.ok) throw new Error(`Failed to load layout (${res.status})`);
      return await res.json();
    },
    enabled: !isNew,
  });

  const layout = query.data?.layout;

  return (
    <DashboardShell
      title={isNew ? 'Compose a dashboard' : layout?.name ?? 'Dashboard'}
      subtitle={
        isNew
          ? 'The agent will assemble a saveable dashboard from your prompt.'
          : layout?.spec?.intent ?? undefined
      }
      actions={
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/command-center')}
          data-testid="button-back-command-center"
        >
          <ChevronLeft className="h-4 w-4 mr-1" />
          Back to Command Center
        </Button>
      }
      testId="composed-dashboard-page"
    >
      {isNew && !composePrompt ? (
        <ComposePromptForm
          onSubmit={(prompt) => {
            const params = new URLSearchParams();
            params.set('prompt', prompt);
            if (composeMode) params.set('mode', composeMode);
            if (composeTemplateId) params.set('templateId', composeTemplateId);
            navigate(`/dashboard/composed/new?${params.toString()}`);
          }}
        />
      ) : isNew ? (
        <LayoutSurface
          compose={{
            prompt: composePrompt!,
            context: composeMode ? { mode: composeMode } : undefined,
            templateId: composeTemplateId,
          }}
        />
      ) : query.isLoading ? (
        <div className="flex items-center gap-2 text-sm text-slate-500" data-testid="composed-dashboard-loading">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading dashboard…
        </div>
      ) : query.isError ? (
        <div
          className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
          data-testid="composed-dashboard-error"
        >
          {(query.error as Error)?.message ?? 'Failed to load dashboard.'}
        </div>
      ) : layout ? (
        <LayoutSurface
          saved={{
            id: layout.id,
            name: layout.name,
            pinned: layout.pinned,
            isDefaultTemplate: layout.isDefaultTemplate ?? false,
            spec: layout.spec,
          }}
        />
      ) : null}
    </DashboardShell>
  );
}

function ComposePromptForm({ onSubmit }: { onSubmit: (prompt: string) => void }) {
  const [prompt, setPrompt] = useState('');
  const submit = () => {
    const trimmed = prompt.trim();
    if (trimmed) onSubmit(trimmed);
  };
  return (
    <div className="max-w-2xl mx-auto py-8 space-y-6" data-testid="compose-prompt-form">
      <div className="text-center space-y-2">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[var(--color-brand-primary,#6366F1)]/10 text-[var(--color-brand-primary,#6366F1)]">
          <Sparkles className="h-6 w-6" />
        </div>
        <h2 className="text-xl font-semibold text-slate-900">What dashboard would you like?</h2>
        <p className="text-sm text-slate-500">
          Describe what you want to see. The agent will assemble a multi-section dashboard from your portfolio data — you can then save and pin it.
        </p>
      </div>

      <div className="flex gap-2">
        <Input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="e.g. Quarterly value-realisation review for the L&S portfolio"
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit();
          }}
          data-testid="input-compose-prompt"
          autoFocus
        />
        <Button
          onClick={submit}
          disabled={!prompt.trim()}
          data-testid="button-submit-compose-prompt"
          className="bg-[var(--color-brand-primary,#6366F1)] hover:bg-[var(--color-brand-primary,#6366F1)]/90"
        >
          Compose
        </Button>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">Try one of these</p>
        <div className="flex flex-wrap gap-2">
          {EXAMPLE_PROMPTS.map((example, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onSubmit(example)}
              className="text-xs text-left px-3 py-2 rounded-md border border-slate-200 bg-white hover:border-[var(--color-brand-primary,#6366F1)] hover:bg-[var(--color-brand-primary,#6366F1)]/5 text-slate-700 transition-colors"
              data-testid={`button-example-prompt-${i}`}
            >
              {example}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
