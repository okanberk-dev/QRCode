import { prisma } from '@/lib/prisma';
import { isPlanModuleKey } from '@/lib/plan-modules-catalog';
import { MODULE_ADDON_CATALOG, type ModuleAddonRow } from '@/lib/module-addons';

const TTL_MS = 60_000;
let cache: { at: number; rows: ModuleAddonRow[] } | null = null;

/**
 * Add-on module prices from `module_addons` (CLAUDE.md §5.2). A key missing in
 * the table (or a DB error) falls back to MODULE_ADDON_CATALOG, so a fresh or
 * half-migrated database still sells the default add-ons. 60 s in-process cache;
 * the admin PUT calls `invalidateModuleAddonRows()`.
 */
export async function getModuleAddonRows(): Promise<ModuleAddonRow[]> {
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) return cache.rows;
  let dbRows: Array<{ key: string; priceTry: number | null; priceUsd: number | null; isActive: boolean; sortOrder: number }> = [];
  try {
    dbRows = await prisma.moduleAddon.findMany({
      select: { key: true, priceTry: true, priceUsd: true, isActive: true, sortOrder: true },
    });
  } catch (err) {
    console.error('[module-addons] read failed, using defaults', { error: (err as Error).message });
    // Do not cache a failure: the next request tries the database again.
    return MODULE_ADDON_CATALOG.map((r) => ({ ...r }));
  }
  const byKey = new Map(dbRows.filter((r) => isPlanModuleKey(r.key)).map((r) => [r.key, r]));
  const rows = MODULE_ADDON_CATALOG.map((def): ModuleAddonRow => {
    const row = byKey.get(def.key);
    return row
      ? { key: def.key, priceTry: row.priceTry, priceUsd: row.priceUsd, isActive: row.isActive, sortOrder: row.sortOrder }
      : { ...def };
  });
  cache = { at: now, rows };
  return rows;
}

export function invalidateModuleAddonRows(): void {
  cache = null;
}

/**
 * Insert catalogue rows that are missing; never overwrites an edited price.
 * Used by the admin "Önerilen yapıyı uygula" seed route.
 */
export async function seedMissingModuleAddons(): Promise<number> {
  const existing = await prisma.moduleAddon.findMany({ select: { key: true } });
  const have = new Set(existing.map((r) => r.key));
  const missing = MODULE_ADDON_CATALOG.filter((r) => !have.has(r.key));
  if (missing.length === 0) return 0;
  const res = await prisma.moduleAddon.createMany({
    data: missing.map((r) => ({ key: r.key, priceTry: r.priceTry, priceUsd: r.priceUsd, isActive: r.isActive, sortOrder: r.sortOrder })),
    skipDuplicates: true,
  });
  invalidateModuleAddonRows();
  return res.count;
}
