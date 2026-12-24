import type { AdminPlanRow } from './subscription-plans';
import { normalizeModuleKeys } from './plan-modules-catalog';

/**
 * The plan form of /admin/plans (CLAUDE.md §15.2): what the fields hold and
 * what the API takes. The card is charged in lira; dollar prices are only what
 * the English page shows.
 */

/** How a plan is paid. */
export type PlanSale =
  /** The owner pays by card (PayNKolay, lira). */
  | 'card'
  /** The price is shown; the invoice is made in the member's billing window. */
  | 'manual'
  /** No price: the button asks for a meeting (Franchise). */
  | 'meeting';

export interface PlanFormState {
  nameTr: string;
  nameEn: string;
  descriptionTr: string;
  descriptionEn: string;
  sale: PlanSale;
  priceTry: string;
  priceYearlyTry: string;
  priceUsd: string;
  priceYearlyUsd: string;
  maxBusinesses: string;
  extraBusinessPriceTry: string;
  extraBusinessPriceUsd: string;
  maxExtraBusinesses: string;
  modulesManaged: boolean;
  moduleKeys: string[];
  featuresTr: string;
  featuresEn: string;
  buttonTextTr: string;
  buttonTextEn: string;
  buttonHref: string;
  isActive: boolean;
  isFeatured: boolean;
  discountActive: boolean;
  /** Always a percentage: a fixed amount would come off lira and dollars alike. */
  discountPercent: string;
  discountLabelTr: string;
  discountLabelEn: string;
}

export const EMPTY_PLAN_FORM: PlanFormState = {
  nameTr: '',
  nameEn: '',
  descriptionTr: '',
  descriptionEn: '',
  sale: 'card',
  priceTry: '',
  priceYearlyTry: '',
  priceUsd: '',
  priceYearlyUsd: '',
  maxBusinesses: '1',
  extraBusinessPriceTry: '',
  extraBusinessPriceUsd: '',
  maxExtraBusinesses: '',
  modulesManaged: true,
  moduleKeys: [],
  featuresTr: '',
  featuresEn: '',
  buttonTextTr: 'Ücretsiz deneyin',
  buttonTextEn: 'Start free trial',
  buttonHref: '/auth/register',
  isActive: true,
  isFeatured: false,
  discountActive: false,
  discountPercent: '',
  discountLabelTr: '',
  discountLabelEn: '',
};

const text = (n: number | null | undefined) => (n != null && n > 0 ? String(n) : '');

/** A whole number above zero, or null. */
function whole(value: string): number | null {
  const v = value.trim();
  if (!/^\d+$/.test(v)) return null;
  const n = Number(v);
  return n > 0 ? n : null;
}

export function planToForm(p: AdminPlanRow): PlanFormState {
  return {
    nameTr: p.nameTr,
    nameEn: p.nameEn,
    descriptionTr: p.descriptionTr,
    descriptionEn: p.descriptionEn,
    sale: p.contactSales ? 'meeting' : p.paymentProvider === 'paynkolay' ? 'card' : 'manual',
    priceTry: text(p.priceTry),
    priceYearlyTry: text(p.priceYearlyTry),
    priceUsd: text(p.priceUsd),
    priceYearlyUsd: text(p.priceYearlyUsd),
    maxBusinesses: text(p.maxBusinesses),
    extraBusinessPriceTry: text(p.extraBusinessPriceTry),
    extraBusinessPriceUsd: text(p.extraBusinessPriceUsd),
    maxExtraBusinesses: text(p.maxExtraBusinesses),
    modulesManaged: p.modulesManaged,
    moduleKeys: normalizeModuleKeys(p.moduleKeys),
    featuresTr: p.featuresTr.join('\n'),
    featuresEn: p.featuresEn.join('\n'),
    buttonTextTr: p.buttonTextTr,
    buttonTextEn: p.buttonTextEn,
    buttonHref: p.buttonHref,
    isActive: p.isActive,
    isFeatured: p.isFeatured,
    discountActive: p.discountActive,
    discountPercent: p.discountType === 'fixed' ? '' : text(p.discountValue),
    discountLabelTr: p.discountLabelTr ?? '',
    discountLabelEn: p.discountLabelEn ?? '',
  };
}

/** What a year costs: ten months ("2 ay ücretsiz"). '' while the month has no price. */
export function yearOfTen(monthly: string): string {
  const n = whole(monthly);
  return n === null ? '' : String(n * 10);
}

/** Nobody set the year apart from the month: a new monthly price moves it too. */
export function yearFollowsMonth(monthly: string, yearly: string): boolean {
  return yearly.trim() === '' || yearly.trim() === yearOfTen(monthly);
}

/** First thing that keeps the form from being saved, or null. */
export function planFormProblem(f: PlanFormState): string | null {
  if (!f.nameTr.trim() || !f.nameEn.trim()) return 'Paketin Türkçe ve İngilizce adını yazın.';
  if (!f.descriptionTr.trim() || !f.descriptionEn.trim()) return 'Türkçe ve İngilizce açıklama yazın.';
  if (f.sale !== 'meeting') {
    if (whole(f.priceTry) === null) return 'Aylık TL fiyatını yazın.';
    if (whole(f.priceUsd) === null) return 'İngilizce sayfada görünecek dolar fiyatını yazın.';
    for (const [value, name] of [
      [f.priceYearlyTry, 'Yıllık TL fiyatı'],
      [f.priceYearlyUsd, 'Yıllık dolar fiyatı'],
      [f.extraBusinessPriceTry, 'Ek işletmenin TL fiyatı'],
      [f.extraBusinessPriceUsd, 'Ek işletmenin dolar fiyatı'],
      [f.maxExtraBusinesses, 'En çok ek işletme'],
      [f.maxBusinesses, 'İşletme sayısı'],
    ] as const) {
      if (value.trim() !== '' && whole(value) === null) return `${name} tam sayı olmalı.`;
    }
  }
  if (f.discountActive) {
    const percent = whole(f.discountPercent);
    if (percent === null) return 'İndirim yüzdesini yazın.';
    if (percent >= 100) return 'İndirim yüzde 100’den az olmalı.';
  }
  return null;
}

/**
 * The body for `POST /api/admin/plans` and `PATCH /api/admin/plans/[id]`. A
 * plan sold by meeting keeps no price and no limit to charge for.
 */
export function planFormBody(f: PlanFormState): Record<string, unknown> {
  const meeting = f.sale === 'meeting';
  const lines = (value: string) => value.split('\n').map((s) => s.trim()).filter(Boolean);
  return {
    nameTr: f.nameTr.trim(),
    nameEn: f.nameEn.trim(),
    descriptionTr: f.descriptionTr.trim(),
    descriptionEn: f.descriptionEn.trim(),
    paymentProvider: f.sale === 'card' ? 'paynkolay' : 'manual',
    contactSales: meeting,
    priceTry: meeting ? 0 : whole(f.priceTry) ?? 0,
    priceYearlyTry: meeting ? 0 : whole(f.priceYearlyTry),
    priceUsd: meeting ? 0 : whole(f.priceUsd),
    priceYearlyUsd: meeting ? 0 : whole(f.priceYearlyUsd),
    period: 'month',
    maxBusinesses: whole(f.maxBusinesses),
    extraBusinessPriceTry: meeting ? null : whole(f.extraBusinessPriceTry),
    extraBusinessPriceUsd: meeting ? null : whole(f.extraBusinessPriceUsd),
    maxExtraBusinesses: meeting ? null : whole(f.maxExtraBusinesses),
    modulesManaged: f.modulesManaged,
    moduleKeys: f.moduleKeys,
    featuresTr: lines(f.featuresTr),
    featuresEn: lines(f.featuresEn),
    buttonTextTr: f.buttonTextTr.trim(),
    buttonTextEn: f.buttonTextEn.trim(),
    buttonHref: f.buttonHref.trim(),
    isActive: f.isActive,
    isFeatured: f.isFeatured,
    discountActive: f.discountActive,
    discountType: f.discountActive ? 'percent' : null,
    discountValue: f.discountActive ? whole(f.discountPercent) : null,
    discountLabelTr: f.discountActive ? f.discountLabelTr.trim() || null : null,
    discountLabelEn: f.discountActive ? f.discountLabelEn.trim() || null : null,
  };
}

type Placed = Pick<AdminPlanRow, 'id' | 'sortOrder' | 'isActive'> & { createdAt: Date | string };

/**
 * On sale in the order of the pricing page, and the ones taken off sale (their
 * subscribers keep renewing them). Sorted by time, not by its text: a server
 * and a browser in other time zones wrote the same day differently, and the
 * page was drawn twice.
 */
export function plansBySale<T extends Placed>(plans: readonly T[]): { onSale: T[]; offSale: T[] } {
  const sorted = [...plans].sort(
    (a, b) => a.sortOrder - b.sortOrder || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  return { onSale: sorted.filter((p) => p.isActive), offSale: sorted.filter((p) => !p.isActive) };
}

/** Moves one plan a place up or down: the rows whose order number has to be written. */
export function movedPlan<T extends Placed>(onSale: readonly T[], id: string, step: -1 | 1): { id: string; sortOrder: number }[] {
  const from = onSale.findIndex((p) => p.id === id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= onSale.length) return [];
  const next = [...onSale];
  [next[from], next[to]] = [next[to], next[from]];
  return next.map((p, i) => ({ id: p.id, sortOrder: (i + 1) * 10, was: p.sortOrder })).filter((p) => p.sortOrder !== p.was).map(({ id: pid, sortOrder }) => ({ id: pid, sortOrder }));
}
