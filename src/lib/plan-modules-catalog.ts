// Client-safe plan module catalogue (no Prisma). Server helpers: plan-modules.ts.

/**
 * Package modules (CLAUDE.md §5.2). A plan with `modulesManaged = true`
 * decides each feature switch of every business its owner has; the admin
 * per-business switches (`/admin/restaurants/[id]` → Paket Özellikleri) stay
 * available as an override until the plan is applied again.
 */
export const PLAN_MODULES = [
  { key: 'googleReviews', field: 'googleReviewManagementEnabled', tr: 'Google yorum yönetimi', en: 'Google review management' },
  { key: 'pulseAi', field: 'pulseAiEnabled', tr: 'Pulse AI yanıt taslakları', en: 'Pulse AI reply drafts' },
  { key: 'aiAnalytics', field: 'aiAnalyticsEnabled', tr: 'AI analitik', en: 'AI analytics' },
  { key: 'menu', field: 'menuEnabled', tr: 'Dijital menü', en: 'Digital menu' },
  { key: 'surveys', field: 'surveysEnabled', tr: 'Anketler', en: 'Surveys' },
  { key: 'loyalty', field: 'loyaltyEnabled', tr: 'Sadakat kartı', en: 'Loyalty card' },
  { key: 'externalPlatforms', field: 'externalPlatformsEnabled', tr: 'Google dışı platformlar', en: 'Non-Google platforms' },
  { key: 'attendance', field: 'attendanceEnabled', tr: 'Mesai takibi', en: 'Staff hours' },
] as const;

export type PlanModuleKey = (typeof PLAN_MODULES)[number]['key'];
export type PlanModuleField = (typeof PLAN_MODULES)[number]['field'];

const KEYS = new Set<string>(PLAN_MODULES.map((m) => m.key));

export function isPlanModuleKey(value: unknown): value is PlanModuleKey {
  return typeof value === 'string' && KEYS.has(value);
}

/**
 * Modules that come with every active subscription, whatever was bought (one
 * add-on, one extra business, a contract). Never sold alone and never listed
 * in a plan; open in the trial, closed only on the free plan (user decision,
 * 2026-12-22: staff hours belong to the cheapest paid membership too).
 */
export const MEMBERSHIP_MODULES: readonly PlanModuleKey[] = ['attendance'];

export function isMembershipModule(key: string): boolean {
  return (MEMBERSHIP_MODULES as readonly string[]).includes(key);
}

/** Known keys only, de-duplicated, catalogue order. */
export function normalizeModuleKeys(values: unknown): PlanModuleKey[] {
  const wanted = new Set(Array.isArray(values) ? values.filter(isPlanModuleKey) : []);
  return PLAN_MODULES.filter((m) => wanted.has(m.key)).map((m) => m.key);
}

/** Restaurant switch values for a module list. */
export function moduleSwitches(keys: readonly string[]): Record<PlanModuleField, boolean> {
  const on = new Set(keys);
  const out = {} as Record<PlanModuleField, boolean>;
  for (const m of PLAN_MODULES) out[m.field] = on.has(m.key);
  return out;
}


/** Prisma select for a business's module switches (whether each module is on right now). */
export const MODULE_SWITCH_SELECT = Object.fromEntries(PLAN_MODULES.map((m) => [m.field, true])) as Record<
  PlanModuleField,
  true
>;

/**
 * The businesses whose switches count as "in use": the active ones, or all of
 * them when none is active (a paused business keeps its old switches).
 */
export function businessesInUse<T extends { isActive?: boolean | null }>(list: readonly T[]): T[] {
  const active = list.filter((b) => b.isActive === true);
  return active.length > 0 ? active : [...list];
}

/** Per module, in how many of these businesses its switch is on (absent = none). */
export function moduleSwitchCounts(
  list: readonly Partial<Record<PlanModuleField, boolean | null>>[],
): Partial<Record<PlanModuleKey, number>> {
  const out: Partial<Record<PlanModuleKey, number>> = {};
  for (const m of PLAN_MODULES) {
    const on = list.filter((b) => b[m.field] === true).length;
    if (on > 0) out[m.key] = on;
  }
  return out;
}

/** Modules switched on in at least one of the businesses in use, catalogue order. */
export function modulesOnInUse(
  list: readonly (Partial<Record<PlanModuleField, boolean | null>> & { isActive?: boolean | null })[],
): PlanModuleKey[] {
  const counts = moduleSwitchCounts(businessesInUse(list));
  return PLAN_MODULES.filter((m) => (counts[m.key] ?? 0) > 0).map((m) => m.key);
}
