import {
  PLAN_MODULES,
  businessesInUse,
  isPlanModuleKey,
  type PlanModuleField,
  type PlanModuleKey,
} from '@/lib/plan-modules-catalog';

/**
 * Module switches an admin pinned by hand (`restaurants.module_overrides`,
 * CLAUDE.md §15.2). A plan, the free plan move or the end of a paid trial sets
 * every switch to the plan's modules, except pinned ones: an admin who gives a
 * business the menu for free, or turns the loyalty card off after abuse, does
 * not see it undone at the owner's next payment. "Pakete döndür" removes the
 * pin. Pure and client-safe (tests/module-overrides.test.ts).
 */

export type ModuleOverrides = Partial<Record<PlanModuleKey, boolean>>;

/** Known module keys with a boolean value only; anything else is dropped. */
export function readModuleOverrides(value: unknown): ModuleOverrides {
  const out: ModuleOverrides = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    if (isPlanModuleKey(key) && typeof v === 'boolean') out[key] = v;
  }
  return out;
}

/** The overrides after pinning (`value` boolean) or unpinning (`null`) modules; null when none is left. */
export function withModuleOverrides(
  current: unknown,
  changes: Partial<Record<PlanModuleKey, boolean | null>>,
): ModuleOverrides | null {
  const next = readModuleOverrides(current);
  for (const [key, v] of Object.entries(changes) as [PlanModuleKey, boolean | null][]) {
    if (v === null) delete next[key];
    else next[key] = v;
  }
  return Object.keys(next).length > 0 ? next : null;
}

/** Switch values for a business: the plan's modules, pinned switches kept. */
export function switchesWithOverrides(
  keys: readonly string[],
  overrides: ModuleOverrides,
): Record<PlanModuleField, boolean> {
  const on = new Set(keys);
  const out = {} as Record<PlanModuleField, boolean>;
  for (const m of PLAN_MODULES) out[m.field] = overrides[m.key] ?? on.has(m.key);
  return out;
}

type BusinessSwitches = Partial<Record<PlanModuleField, boolean | null>> & {
  isActive?: boolean | null;
  moduleOverrides?: unknown;
};

/**
 * Modules that stay on whatever plan is applied: on in at least one business
 * in use, and pinned on in every business in use where they are on.
 */
export function modulesPinnedOn(list: readonly BusinessSwitches[]): PlanModuleKey[] {
  const inUse = businessesInUse(list);
  return PLAN_MODULES.filter((m) => {
    const on = inUse.filter((b) => b[m.field] === true);
    return on.length > 0 && on.every((b) => readModuleOverrides(b.moduleOverrides)[m.key] === true);
  }).map((m) => m.key);
}

/** Per module, in how many businesses in use it is pinned on. */
export function pinnedOnCounts(list: readonly BusinessSwitches[]): Partial<Record<PlanModuleKey, number>> {
  const out: Partial<Record<PlanModuleKey, number>> = {};
  for (const b of businessesInUse(list)) {
    const o = readModuleOverrides(b.moduleOverrides);
    for (const m of PLAN_MODULES) {
      if (b[m.field] === true && o[m.key] === true) out[m.key] = (out[m.key] ?? 0) + 1;
    }
  }
  return out;
}

/**
 * Modules on now that turn off when `keep` is applied (the free plan at the
 * trial / period end: keep = []; a smaller plan: its modules and the kept
 * add-ons). Pinned switches stay.
 */
export function modulesClosingOn(
  list: readonly BusinessSwitches[],
  keep: readonly string[],
): PlanModuleKey[] {
  const inUse = businessesInUse(list);
  const kept = new Set(keep);
  return PLAN_MODULES.filter(
    (m) =>
      !kept.has(m.key) &&
      inUse.some((b) => b[m.field] === true && readModuleOverrides(b.moduleOverrides)[m.key] !== true),
  ).map((m) => m.key);
}
