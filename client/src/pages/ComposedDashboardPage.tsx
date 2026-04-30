import { useParams, useLocation } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { Loader2, ChevronLeft } from 'lucide-react';
import { LayoutSurface } from '@/components/agent-first/LayoutSurface';
import { DashboardShell } from '@/components/agent-first/DashboardShell';
import { Button } from '@/components/ui/button';
import type { LayoutSpec } from '@/components/agent-first/componentSpec';

interface LayoutRecord {
  id: string;
  name: string;
  pinned: boolean;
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
  const composeQuery = isNew ? new URLSearchParams(window.location.search) : null;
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
      {isNew ? (
        <LayoutSurface
          compose={{
            prompt: composePrompt ?? 'Compose an executive portfolio dashboard.',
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
        <LayoutSurface saved={{ id: layout.id, name: layout.name, pinned: layout.pinned, spec: layout.spec }} />
      ) : null}
    </DashboardShell>
  );
}
