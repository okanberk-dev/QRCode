import { getActivePlans } from '@/lib/subscription-plans';
import { getModuleAddonRows } from '@/lib/module-addons-server';
import { moduleAddonPrices } from '@/lib/module-addons';
import { catalogKeyForName, catalogLlmsPrices, type LlmsPrices } from '@/lib/seo/llms-txt';

/**
 * Plan and module prices for /llms.txt and /llms-full.txt, read from the
 * database; the code catalogue is used when it cannot be reached.
 */
export async function loadLlmsPrices(): Promise<LlmsPrices> {
  const fallback = catalogLlmsPrices();
  let plans: LlmsPrices['plans'] = fallback.plans;
  let addons: LlmsPrices['addons'] = fallback.addons;
  try {
    const [tr, en] = await Promise.all([getActivePlans('tr'), getActivePlans('en')]);
    const enById = new Map(en.map((p) => [p.id, p]));
    const fromDb = tr.flatMap((p) => {
      const monthly = p.tryPrices?.monthly ?? 0;
      // Contact-sales plans (Franchise) have no price but are listed with a meeting link; Genel is free.
      if (!(monthly > 0) && !p.contactSales && !p.freeBase) return [];
      const enPlan = enById.get(p.id);
      const nameEn = enPlan?.name ?? p.name;
      return [
        {
          key: catalogKeyForName(nameEn),
          nameTr: p.name,
          nameEn,
          descriptionEn: enPlan?.description ?? '',
          monthlyTry: monthly,
          maxBusinesses: p.maxBusinesses,
          extraTry: p.extraBusiness?.tryMonthly ?? null,
          maxExtra: p.extraBusiness?.max ?? 0,
          contactSales: p.contactSales === true,
          freeBase: p.freeBase === true,
        },
      ];
    });
    if (fromDb.length > 0) plans = fromDb;
  } catch (err) {
    console.error('[llms.txt] plan read failed, using catalogue prices', { error: (err as Error).message });
  }
  try {
    addons = moduleAddonPrices(await getModuleAddonRows()).map((a) => ({
      key: a.key,
      nameEn: a.nameEn,
      nameTr: a.nameTr,
      monthlyTry: a.monthlyTry,
    }));
  } catch (err) {
    console.error('[llms.txt] module price read failed, using catalogue prices', { error: (err as Error).message });
  }
  return { plans, addons };
}
