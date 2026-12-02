'use client';

import { useQuery } from '@tanstack/react-query';
import type { ModuleOverview } from '@/lib/module-overview';

/** Shape check: an older server or an error body must not reach the UI. */
function readOverview(value: unknown): ModuleOverview | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const v = value as Partial<ModuleOverview>;
  if (!Array.isArray(v.rows)) return undefined;
  if (v.role !== 'owner' && v.role !== 'team' && v.role !== 'viewer') return undefined;
  return v as ModuleOverview;
}

async function fetchModuleOverview(locale: 'tr' | 'en'): Promise<ModuleOverview> {
  const res = await fetch(`/api/billing/modules?locale=${locale}`, { credentials: 'include' });
  if (!res.ok) throw new Error(`billing-modules ${res.status}`);
  const data = readOverview(await res.json());
  if (!data) throw new Error('billing-modules: unexpected body');
  return data;
}

/**
 * Module overview of the workspace (GET /api/billing/modules): statuses,
 * add-on prices and the next step per module. `data` is undefined while
 * loading and on any error. `initialData` lets a server-rendered page skip the
 * first request (CLAUDE.md §40.10).
 */
export function useModuleOverview(
  locale: 'tr' | 'en',
  initialData?: ModuleOverview,
): { data: ModuleOverview | undefined; isLoading: boolean; isError: boolean; refetch: () => void } {
  const query = useQuery({
    queryKey: ['billing-modules', locale],
    queryFn: () => fetchModuleOverview(locale),
    staleTime: 60_000,
    retry: 1,
    initialData,
  });
  return {
    data: query.isError ? undefined : query.data,
    isLoading: query.isPending,
    isError: query.isError,
    refetch: () => {
      void query.refetch();
    },
  };
}
