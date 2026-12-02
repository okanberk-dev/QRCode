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

/** A failed request with its HTTP status (0 for a bad body or a network error). */
class ModuleOverviewError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`billing-modules ${status}`);
    this.name = 'ModuleOverviewError';
    this.status = status;
  }
}

/** 401 / 403: no session, or a session without a workspace (admin). Retrying cannot help. */
function isPermissionError(err: unknown): boolean {
  return err instanceof ModuleOverviewError && (err.status === 401 || err.status === 403);
}

async function fetchModuleOverview(locale: 'tr' | 'en'): Promise<ModuleOverview> {
  const res = await fetch(`/api/billing/modules?locale=${locale}`, { credentials: 'include' });
  if (!res.ok) throw new ModuleOverviewError(res.status);
  const data = readOverview(await res.json());
  if (!data) throw new ModuleOverviewError(0);
  return data;
}

/**
 * Module overview of the workspace (GET /api/billing/modules): statuses,
 * add-on prices and the next step per module. `data` is undefined while
 * loading and on any error; `isForbidden` marks a 401 / 403 (not retried).
 * `initialData` lets a server-rendered page skip the first request
 * (CLAUDE.md §40.10).
 */
export function useModuleOverview(
  locale: 'tr' | 'en',
  initialData?: ModuleOverview,
): {
  data: ModuleOverview | undefined;
  isLoading: boolean;
  isError: boolean;
  isForbidden: boolean;
  refetch: () => void;
} {
  const query = useQuery({
    queryKey: ['billing-modules', locale],
    queryFn: () => fetchModuleOverview(locale),
    staleTime: 60_000,
    retry: (count, err) => !isPermissionError(err) && count < 1,
    initialData,
  });
  return {
    data: query.isError ? undefined : query.data,
    isLoading: query.isPending,
    isError: query.isError,
    isForbidden: query.isError && isPermissionError(query.error),
    refetch: () => {
      void query.refetch();
    },
  };
}
