// Client-safe (no Prisma). Server loader: src/lib/module-addons-server.ts.
import { PLAN_MODULES, isMembershipModule, isPlanModuleKey, type PlanModuleKey } from '@/lib/plan-modules-catalog';

/**
 * Paid add-on modules (CLAUDE.md §5.2, §15.2). An owner with an active
 * card-paid package on a `modulesManaged` plan can buy a module the package
 * does not include. Monthly price per owner account (the module turns on for
 * all of the owner's businesses); yearly = 10 months, the same "2 months free"
 * rule as the plans and extra businesses. Superadmin edits prices in
 * /admin/plans (table `module_addons`); these are the defaults.
 */
export interface ModuleAddonRow {
  key: PlanModuleKey;
  /** Monthly TL price; null or 0 = not sold. */
  priceTry: number | null;
  priceUsd: number | null;
  isActive: boolean;
  sortOrder: number;
}

export interface ModuleAddonOffer {
  key: PlanModuleKey;
  nameTr: string;
  nameEn: string;
  monthlyTry: number;
  yearlyTry: number;
  monthlyUsd: number | null;
  yearlyUsd: number | null;
}

/**
 * Defaults. googleReviews is not sold: Google review management depends on
 * Google opening Business Profile access (CLAUDE.md §53). attendance is not
 * sold either: it comes with every subscription (MEMBERSHIP_MODULES).
 * Changing a price here needs a data migration (see
 * 20261209090000_module_addons) or the admin form;
 * tests/plan-catalog-migration.test.ts checks the seed.
 */
export const MODULE_ADDON_CATALOG: readonly ModuleAddonRow[] = [
  { key: 'googleReviews', priceTry: null, priceUsd: null, isActive: false, sortOrder: 10 },
  { key: 'pulseAi', priceTry: 249, priceUsd: 5, isActive: true, sortOrder: 20 },
  { key: 'aiAnalytics', priceTry: 199, priceUsd: 4, isActive: true, sortOrder: 30 },
  { key: 'menu', priceTry: 149, priceUsd: 3, isActive: true, sortOrder: 40 },
  { key: 'surveys', priceTry: 149, priceUsd: 3, isActive: true, sortOrder: 50 },
  { key: 'loyalty', priceTry: 299, priceUsd: 6, isActive: true, sortOrder: 60 },
  { key: 'externalPlatforms', priceTry: 99, priceUsd: 2, isActive: true, sortOrder: 70 },
  { key: 'attendance', priceTry: null, priceUsd: null, isActive: false, sortOrder: 80 },
];

/**
 * `module_addons` rows → one row per catalogue module (catalogue order). A key
 * missing in the table falls back to MODULE_ADDON_CATALOG; unknown keys are
 * ignored. Used by the server loader and by settlement (inside its transaction).
 */
export function mergeModuleAddonRows(
  dbRows: ReadonlyArray<{ key: string; priceTry: number | null; priceUsd: number | null; isActive: boolean; sortOrder: number }>,
): ModuleAddonRow[] {
  const byKey = new Map(dbRows.filter((r) => isPlanModuleKey(r.key)).map((r) => [r.key, r]));
  return MODULE_ADDON_CATALOG.map((def): ModuleAddonRow => {
    const row = byKey.get(def.key);
    return row
      ? { key: def.key, priceTry: row.priceTry, priceUsd: row.priceUsd, isActive: row.isActive, sortOrder: row.sortOrder }
      : { ...def };
  });
}

/** Yearly price of an add-on: 10 months. */
export function addonYearlyPrice(monthly: number): number {
  return monthly * 10;
}

function rowFor(rows: readonly ModuleAddonRow[], key: PlanModuleKey): ModuleAddonRow | undefined {
  return rows.find((r) => r.key === key);
}

function isSold(row: ModuleAddonRow | undefined): row is ModuleAddonRow & { priceTry: number } {
  // A membership module comes with any subscription: a price set by mistake must not sell it twice.
  if (!row || isMembershipModule(row.key)) return false;
  return row.isActive && typeof row.priceTry === 'number' && Number.isInteger(row.priceTry) && row.priceTry > 0;
}

function toOffer(row: ModuleAddonRow & { priceTry: number }): ModuleAddonOffer {
  const meta = PLAN_MODULES.find((m) => m.key === row.key)!;
  const usd = typeof row.priceUsd === 'number' && row.priceUsd > 0 ? row.priceUsd : null;
  return {
    key: row.key,
    nameTr: meta.tr,
    nameEn: meta.en,
    monthlyTry: row.priceTry,
    yearlyTry: addonYearlyPrice(row.priceTry),
    monthlyUsd: usd,
    yearlyUsd: usd == null ? null : addonYearlyPrice(usd),
  };
}

/**
 * Add-ons the owner of `plan` can buy: modules the plan does not include,
 * active and priced in TL. Only card-paid (`paynkolay`) plans that manage
 * modules sell add-ons (a manual plan's switches are set by the admin).
 * Catalogue order (PLAN_MODULES).
 */
export function addonOffersForPlan(
  plan: { moduleKeys: readonly string[]; modulesManaged: boolean; paymentProvider: string | null } | null,
  rows: readonly ModuleAddonRow[],
): ModuleAddonOffer[] {
  if (!plan || !plan.modulesManaged || plan.paymentProvider !== 'paynkolay') return [];
  const included = new Set(plan.moduleKeys);
  return PLAN_MODULES.flatMap((m) => {
    if (included.has(m.key)) return [];
    const row = rowFor(rows, m.key);
    return isSold(row) ? [toOffer(row)] : [];
  });
}

/** Every sold module (marketing tables), plan-independent, catalogue order. */
export function moduleAddonPrices(rows: readonly ModuleAddonRow[]): Array<ModuleAddonOffer & { isActive: boolean }> {
  return PLAN_MODULES.flatMap((m) => {
    const row = rowFor(rows, m.key);
    return isSold(row) ? [{ ...toOffer(row), isActive: row.isActive }] : [];
  });
}

/** `"pulseAi,loyalty"` or `string[]` → known keys, catalogue order, deduped. */
export function parseAddonModulesParam(value: unknown): PlanModuleKey[] {
  const parts: unknown[] =
    typeof value === 'string'
      ? value.split(',').map((s) => s.trim())
      : Array.isArray(value)
        ? value.flatMap((v) => (typeof v === 'string' ? v.split(',').map((s) => s.trim()) : []))
        : [];
  const wanted = new Set(parts.filter(isPlanModuleKey));
  return PLAN_MODULES.filter((m) => wanted.has(m.key)).map((m) => m.key);
}

/** Requested add-ons → only the offered ones (never charge a module that is not for sale on this plan). */
export function clampAddonModules(offers: readonly ModuleAddonOffer[], requested: unknown): PlanModuleKey[] {
  const offered = new Set(offers.map((o) => o.key));
  return parseAddonModulesParam(requested).filter((k) => offered.has(k));
}

/** Monthly TL total of `keys` among `offers` (unknown keys add nothing). */
export function addonModulesMonthlyTry(offers: readonly ModuleAddonOffer[], keys: readonly string[]): number {
  const wanted = new Set(keys);
  return offers.reduce((sum, o) => (wanted.has(o.key) ? sum + o.monthlyTry : sum), 0);
}

/** Same set of add-on modules, order-insensitive (null/undefined = none). */
export function sameAddonModules(a?: readonly string[] | null, b?: readonly string[] | null): boolean {
  const sa = new Set(a ?? []);
  const sb = new Set(b ?? []);
  if (sa.size !== sb.size) return false;
  for (const k of sa) if (!sb.has(k)) return false;
  return true;
}

/** "Pulse AI yanıt taslakları, Sadakat kartı" — names of add-on keys. */
export function addonModuleNames(keys: readonly string[], locale: 'tr' | 'en'): string {
  const wanted = new Set(keys);
  return PLAN_MODULES.filter((m) => wanted.has(m.key))
    .map((m) => (locale === 'tr' ? m.tr : m.en))
    .join(', ');
}
