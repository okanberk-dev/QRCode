'use client';

import { useQuery } from '@tanstack/react-query';
import type { PublicPlan } from '@/lib/subscription-plans';
import { resolveModuleLock, type ModuleLock, type UpsellRole } from '@/lib/plan-upsell';

/** GET /api/billing/plan-context response. */
export interface PlanContext {
  role: UpsellRole;
  isTrial: boolean;
  trialEndsAt: string | null;
  plan: { id: string; name: string; moduleKeys: string[]; modulesManaged: boolean; status: string } | null;
  ownedBusinesses: number;
  plans: PublicPlan[];
  /** Add-on modules an earlier buyer still pays for (CLAUDE.md §15.2). */
  activeAddons?: string[];
}

async function fetchPlanContext(locale: 'tr' | 'en'): Promise<PlanContext> {
  const res = await fetch(`/api/billing/plan-context?locale=${locale}`, { credentials: 'include' });
  if (!res.ok) throw new Error(`plan-context ${res.status}`);
  return (await res.json()) as PlanContext;
}

/** Workspace plan context, shared by every notice on the page (one request). */
export function usePlanContext(locale: 'tr' | 'en') {
  return useQuery({
    queryKey: ['plan-context', locale],
    queryFn: () => fetchPlanContext(locale),
    staleTime: 60_000,
    retry: 1,
  });
}

export interface PlanLockState {
  /** False until the context arrived or failed. */
  ready: boolean;
  lock: ModuleLock;
}

/**
 * What to show for a module that is off. A failed request falls back to the
 * owner "contact" answer (no plan list), never to a wrong plan name.
 */
export function usePlanLock(module: string, locale: 'tr' | 'en', enabled = false): PlanLockState {
  const query = usePlanContext(locale);
  const ctx = query.data;
  const ready = !query.isPending;
  const lock = resolveModuleLock({
    module,
    enabled,
    ownerPlan: ctx?.plan ?? null,
    isTrial: ctx?.isTrial ?? false,
    plans: ctx?.plans ?? [],
    ownedBusinesses: ctx?.ownedBusinesses ?? 1,
    role: ctx?.role ?? 'owner',
    locale,
    activeAddons: ctx?.activeAddons ?? [],
  });
  return { ready, lock };
}
