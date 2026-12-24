import { PLAN_CATALOG, catalogPlanData, type CatalogPlan } from '../../src/lib/plan-catalog';
import { toPublicPlan, type AdminPlanRow, type PublicPlan } from '../../src/lib/subscription-plans';

/** The plans on sale (src/lib/plan-catalog.ts) and the retired Genel row, as the database holds them. */

const AT = new Date('2026-12-24T00:00:00Z');
const EMPTY = {
  discountType: null,
  discountValue: null,
  discountLabelTr: null,
  discountLabelEn: null,
  createdAt: AT,
  updatedAt: AT,
};

export function planRow(key: CatalogPlan['key']): AdminPlanRow {
  return { id: key, ...EMPTY, ...catalogPlanData(PLAN_CATALOG.find((p) => p.key === key)!) } as AdminPlanRow;
}

/** Genel, off sale since 2026-12-24: no own price, its subscribers pay for modules and extra businesses. */
export const GENEL_ROW: AdminPlanRow = {
  ...planRow('standard'),
  id: 'genel',
  nameTr: 'Genel',
  nameEn: 'General',
  priceTry: 0,
  priceYearlyTry: 0,
  priceUsd: 0,
  priceYearlyUsd: 0,
  extraBusinessPriceTry: 499,
  moduleKeys: [],
  isActive: false,
};

/** getActivePlans(locale) for the catalogue lineup, card payment on. */
export function salePlans(locale: 'tr' | 'en'): PublicPlan[] {
  return PLAN_CATALOG.map((p) => toPublicPlan(planRow(p.key), locale, { checkoutEnabled: true }));
}
