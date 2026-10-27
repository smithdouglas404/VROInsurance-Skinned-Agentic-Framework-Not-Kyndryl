import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  DashboardSection,
  SectionLayoutResponse,
} from '@shared/dashboardSectionLayouts';
import { useAuth } from '@/hooks/use-auth';
import { useCompanyConfig, useCompanyConfigResolved } from '@/lib/company-config-context';

async function readError(response: Response, fallback: string): Promise<Error> {
  const body = await response.json().catch(() => null) as { error?: string; message?: string } | null;
  return new Error(body?.error || body?.message || `${fallback} (${response.status})`);
}

export function useSectionLayout(section: DashboardSection) {
  const queryClient = useQueryClient();
  const company = useCompanyConfig();
  const companyResolved = useCompanyConfigResolved();
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const userId = typeof user?.id === 'string' ? user.id : null;
  const hasPersonalIdentity = isAuthenticated
    && !!userId
    && userId !== 'anonymous'
    && !userId.startsWith('anon_');
  const userIdentity = userId ?? 'signed-out';
  const tenantIdentity = company.id;
  const queryKey = [
    '/api/layouts/sections',
    section,
    tenantIdentity,
    userIdentity,
  ] as const;
  type ScopedMutation = {
    section: DashboardSection;
    tenantIdentity: string;
    queryKey: typeof queryKey;
    featuredProjectIds?: string[];
    selectedMeasureIds?: string[];
  };

  const query = useQuery<SectionLayoutResponse>({
    queryKey,
    enabled: companyResolved && !isAuthLoading && hasPersonalIdentity && !!tenantIdentity,
    queryFn: async () => {
      const response = await fetch(`/api/layouts/sections/${section}`, {
        credentials: 'include',
        headers: { 'x-config-id': tenantIdentity },
      });
      if (!response.ok) throw await readError(response, 'Failed to load section layout');
      return response.json();
    },
  });

  const saveMutation = useMutation({
    mutationFn: async ({
      widgets,
      section: requestSection,
      tenantIdentity: requestTenant,
      queryKey: requestKey,
      featuredProjectIds,
      selectedMeasureIds,
    }: ScopedMutation & { widgets: string[] }) => {
      const response = await fetch(`/api/layouts/sections/${requestSection}`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-config-id': requestTenant,
        },
        body: JSON.stringify({ widgets, featuredProjectIds, selectedMeasureIds }),
      });
      if (!response.ok) throw await readError(response, 'Failed to save section layout');
      return {
        response: await response.json() as SectionLayoutResponse,
        queryKey: requestKey,
      };
    },
    onSuccess: ({ response, queryKey: requestKey }) =>
      queryClient.setQueryData(requestKey, response),
  });

  const resetMutation = useMutation({
    mutationFn: async ({
      section: requestSection,
      tenantIdentity: requestTenant,
      queryKey: requestKey,
    }: ScopedMutation) => {
      const response = await fetch(`/api/layouts/sections/${requestSection}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'x-config-id': requestTenant },
      });
      if (!response.ok) throw await readError(response, 'Failed to reset section layout');
      return {
        response: await response.json() as SectionLayoutResponse,
        queryKey: requestKey,
      };
    },
    onSuccess: ({ response, queryKey: requestKey }) =>
      queryClient.setQueryData(requestKey, response),
  });

  return {
    widgets: query.data?.effectiveWidgets ?? null,
    availableWidgets: query.data?.availableWidgets ?? [],
    defaultWidgets: query.data?.defaultWidgets ?? [],
    customized: query.data?.customized ?? false,
    data: query.data,
    isAuthenticated: hasPersonalIdentity,
    isAuthLoading,
    isLoading: !companyResolved || query.isLoading,
    isError: query.isError,
    error: query.error,
    save: (
      widgets: string[],
      preferences: { featuredProjectIds?: string[]; selectedMeasureIds?: string[] } = {},
    ) => saveMutation.mutateAsync({
      widgets,
      section,
      tenantIdentity,
      queryKey,
      ...preferences,
    }).then(({ response }) => response),
    reset: () => resetMutation.mutateAsync({
      section,
      tenantIdentity,
      queryKey,
    }).then(({ response }) => response),
    isSaving: saveMutation.isPending || resetMutation.isPending,
    saveError: saveMutation.error ?? resetMutation.error,
    scopeKey: `${tenantIdentity}:${userIdentity}:${section}`,
  };
}