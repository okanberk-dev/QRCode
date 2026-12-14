import { prisma } from '@/lib/prisma';
import { paynkolayAdvertised } from '@/lib/payment/paynkolay';
import { extraBusinessYearlyPrice, isFreeBasePlanRow } from '@/lib/plan-catalog';
import { addonYearlyPrice } from '@/lib/module-addons';

/** Public-shaped subscription plan — locale projection applied. */
export interface PublicPlan {
  id: string;
  name: string;
  description: string;
  /** Aylık liste fiyatı (indirimsiz). */
  priceMonthly: number;
  /**
   * Aylık-eşdeğer fiyat YILLIK plan altında (gösterim için).
   * `Math.round(priceYearlyTotal / 12)` — rounding-clean değildir, sadece
   * "₺X/ay" kart başlığı için kullanılır. Toplam yıllık tutar gerektiğinde
   * her zaman `priceYearlyTotal` kullanın (çarpma rounding bug'ı önlemek için).
   */
  priceYearly: number;
  /**
   * Yıllık TOPLAM tutar (kanonik). `BillingSubscription.amount` hesaplaması
   * + marketing kartı altında "X TRY/yıl" satırı buradan beslenir. Admin
   * override (SubscriptionPlan.priceYearlyTry/Usd) → bu değer; yoksa formula
   * `discountedMonthly × 12 × 0.8` (≈%20 yıllık indirim).
   */
  priceYearlyTotal: number;
  period: string;
  features: string[];
  buttonText: string;
  buttonHref: string;
  isFeatured: boolean;
  sortOrder: number;
  discount: {
    active: boolean;
    type: 'percent' | 'fixed' | null;
    value: number | null;
    label: string;
    discountedMonthly: number;
  };
  /**
   * Card payment (CLAUDE.md §44): 'paynkolay' plans can be paid by the owner
   * on the PayNKolay page. `checkout` holds the TRY amounts that will be
   * charged (after discount); null = no card checkout for this plan.
   */
  paymentProvider: 'manual' | 'paynkolay';
  /** Business cap shown on the card ("3 işletmeye kadar"); null = no cap. */
  maxBusinesses: number | null;
  /** Plan modules (comparison table on /pricing). Empty when not managed. */
  moduleKeys: string[];
  /** The plan decides the owner's module switches (and may sell add-on modules). */
  modulesManaged?: boolean;
  /**
   * The free base plan (Genel, CLAUDE.md §15.2): no own price; the card
   * payment covers only the add-on modules and extra businesses picked, so
   * `checkout` holds 0 and a payment needs at least one of them.
   */
  freeBase?: boolean;
  /**
   * TRY prices for the Turkish page (what PayNKolay charges, discount
   * applied). Null on the English page or when the plan has no TRY price.
   */
  tryPrices: { monthly: number; listMonthly: number; yearlyTotal: number; yearlyMonthly: number } | null;
  checkout: { monthlyTry: number | null; yearlyTry: number | null } | null;
  /**
   * Extra businesses on top of `maxBusinesses` (CLAUDE.md §15.2): monthly price
   * of one extra business in TL and USD (yearly = 10 months) and how many may
   * be added. Null = the plan has no add-on.
   */
  extraBusiness?: ExtraBusinessOffer | null;
  /**
   * Contact-sales plan (Franchise, CLAUDE.md §15.2): no price is shown, the
   * card asks for a meeting and there is no card checkout.
   */
  contactSales?: boolean;
}

export interface ExtraBusinessOffer {
  max: number;
  tryMonthly: number | null;
  usdMonthly: number | null;
}

export interface AdminPlanRow {
  id: string;
  nameTr: string;
  nameEn: string;
  descriptionTr: string;
  descriptionEn: string;
  priceTry: number;
  priceUsd: number | null;
  /** Yıllık fiyat — admin elle override edilebilir (CLAUDE.md §15.2). Null
   *  ise public sayfa formula fallback uygular (aylık × 12 × 0.8). */
  priceYearlyTry: number | null;
  priceYearlyUsd: number | null;
  period: string;
  featuresTr: string[];
  featuresEn: string[];
  buttonTextTr: string;
  buttonTextEn: string;
  buttonHref: string;
  isActive: boolean;
  isFeatured: boolean;
  sortOrder: number;
  discountActive: boolean;
  discountType: 'percent' | 'fixed' | null;
  discountValue: number | null;
  discountLabelTr: string | null;
  discountLabelEn: string | null;
  /** Payment provider — 'manual' | 'paynkolay' (CLAUDE.md §44). */
  paymentProvider: string;
  /** Package modules applied to the owner's businesses (§5.2). */
  moduleKeys: string[];
  modulesManaged: boolean;
  /** Business cap for the plan (src/lib/plan-limits.ts); null = no cap. */
  maxBusinesses: number | null;
  /** Extra-business add-on (CLAUDE.md §15.2); null = none. */
  extraBusinessPriceTry?: number | null;
  extraBusinessPriceUsd?: number | null;
  maxExtraBusinesses?: number | null;
  /** Contact-sales plan (Franchise): no public price, no card checkout. */
  contactSales?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter((v) => v.length > 0);
}

function positiveIntOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : null;
}

function discountTypeOrNull(v: unknown): 'percent' | 'fixed' | null {
  return v === 'percent' || v === 'fixed' ? v : null;
}

function applyDiscount(
  base: number,
  active: boolean,
  type: 'percent' | 'fixed' | null,
  value: number | null,
): number {
  if (!active || !type || value == null || value <= 0 || base <= 0) return base;
  if (type === 'percent') {
    const pct = Math.min(100, Math.max(0, value));
    return Math.max(0, Math.round(base * (1 - pct / 100)));
  }
  return Math.max(0, base - value);
}

export function toAdminRow(row: {
  id: string;
  nameTr: string;
  nameEn: string;
  descriptionTr: string;
  descriptionEn: string;
  priceTry: number;
  priceUsd: number | null;
  priceYearlyTry?: number | null;
  priceYearlyUsd?: number | null;
  period: string;
  featuresTr: unknown;
  featuresEn: unknown;
  buttonTextTr: string;
  buttonTextEn: string;
  buttonHref: string;
  isActive: boolean;
  isFeatured: boolean;
  sortOrder: number;
  discountActive: boolean;
  discountType: string | null;
  discountValue: number | null;
  discountLabelTr: string | null;
  discountLabelEn: string | null;
  paymentProvider?: string;
  moduleKeys?: string[] | null;
  modulesManaged?: boolean | null;
  maxBusinesses?: number | null;
  extraBusinessPriceTry?: number | null;
  extraBusinessPriceUsd?: number | null;
  maxExtraBusinesses?: number | null;
  contactSales?: boolean | null;
  createdAt: Date;
  updatedAt: Date;
}): AdminPlanRow {
  return {
    id: row.id,
    nameTr: row.nameTr,
    nameEn: row.nameEn,
    descriptionTr: row.descriptionTr,
    descriptionEn: row.descriptionEn,
    priceTry: row.priceTry,
    priceUsd: row.priceUsd,
    priceYearlyTry: row.priceYearlyTry ?? null,
    priceYearlyUsd: row.priceYearlyUsd ?? null,
    period: row.period,
    featuresTr: asStringArray(row.featuresTr),
    featuresEn: asStringArray(row.featuresEn),
    buttonTextTr: row.buttonTextTr,
    buttonTextEn: row.buttonTextEn,
    buttonHref: row.buttonHref,
    isActive: row.isActive,
    isFeatured: row.isFeatured,
    sortOrder: row.sortOrder,
    discountActive: row.discountActive,
    discountType: discountTypeOrNull(row.discountType),
    discountValue: row.discountValue,
    discountLabelTr: row.discountLabelTr,
    discountLabelEn: row.discountLabelEn,
    paymentProvider: row.paymentProvider === 'paynkolay' ? 'paynkolay' : 'manual',
    moduleKeys: Array.isArray(row.moduleKeys) ? row.moduleKeys : [],
    modulesManaged: row.modulesManaged === true,
    maxBusinesses: typeof row.maxBusinesses === 'number' && row.maxBusinesses > 0 ? row.maxBusinesses : null,
    extraBusinessPriceTry: positiveIntOrNull(row.extraBusinessPriceTry),
    extraBusinessPriceUsd: positiveIntOrNull(row.extraBusinessPriceUsd),
    maxExtraBusinesses: positiveIntOrNull(row.maxExtraBusinesses),
    contactSales: row.contactSales === true,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toPublicPlan(
  row: AdminPlanRow,
  locale: 'tr' | 'en',
  opts: { checkoutEnabled?: boolean } = {},
): PublicPlan {
  const isTr = locale === 'tr';
  // §38.225 Stage 145 — USD-only fiyatlandırma. Locale (tr/en) sadece tier
  // name + description + features dilini belirler; fiyat her iki locale'de de
  // USD. `priceTry` schema'da backwards-compat için kalır ama UI'da gösterilmez.
  const baseMonthly = row.priceUsd ?? 0;
  const discountedMonthly = applyDiscount(
    baseMonthly,
    row.discountActive,
    row.discountType,
    row.discountValue,
  );
  // Yıllık fiyat öncelik (CLAUDE.md §15.2):
  //   1. Admin override (priceYearlyUsd dolu, > 0) → DB değeri kanonik YILLIK TOPLAM
  //   2. Formula fallback → `discountedMonthly × 12 × 0.8` (≈%20 yıllık indirim)
  //
  // Rounding disiplini: `priceYearlyTotal` her zaman authoritative; aylık-eşdeğer
  // `priceYearly = round(total / 12)` SADECE kart başlığı gösterimi için
  // (`$X/mo`). "$Y/year" satırı veya billing summary tutarı her zaman
  // `priceYearlyTotal`'dan beslenir — yoksa `Math.round(total / 12) × 12 ≠ total`
  // rounding error'ı marketing × 12 ≠ admin'in yazdığı değer bug'ına yol açar.
  const adminYearly = row.priceYearlyUsd;
  const priceYearlyTotal =
    adminYearly != null && adminYearly > 0
      ? adminYearly
      : Math.round(discountedMonthly * 12 * 0.8);
  const yearlyMonthly = Math.round(priceYearlyTotal / 12);

  return {
    id: row.id,
    name: isTr ? row.nameTr : row.nameEn,
    description: isTr ? row.descriptionTr : row.descriptionEn,
    priceMonthly: baseMonthly,
    priceYearly: yearlyMonthly,
    priceYearlyTotal,
    period: row.period,
    features: isTr ? row.featuresTr : row.featuresEn,
    buttonText: isTr ? row.buttonTextTr : row.buttonTextEn,
    buttonHref: row.buttonHref,
    isFeatured: row.isFeatured,
    sortOrder: row.sortOrder,
    discount: {
      active: row.discountActive,
      type: row.discountType,
      value: row.discountValue,
      label: (isTr ? row.discountLabelTr : row.discountLabelEn) || '',
      discountedMonthly,
    },
    paymentProvider: row.paymentProvider === 'paynkolay' ? 'paynkolay' : 'manual',
    maxBusinesses: row.maxBusinesses,
    moduleKeys: row.modulesManaged ? row.moduleKeys : [],
    modulesManaged: row.modulesManaged,
    freeBase: isFreeBasePlanRow(row),
    tryPrices: isTr ? tryPricesFor(row) : null,
    // Buttons only appear once PayNKolay credentials are configured.
    checkout:
      opts.checkoutEnabled === false || row.contactSales
        ? null
        : isFreeBasePlanRow(row)
          ? { monthlyTry: 0, yearlyTry: 0 }
          : paynkolayCheckoutAmounts(row),
    extraBusiness: row.contactSales ? null : extraBusinessOffer(row),
    contactSales: row.contactSales === true,
  };
}

/** The plan's extra-business add-on, or null (needs a max and at least one price). */
export function extraBusinessOffer(
  row: Pick<AdminPlanRow, 'maxExtraBusinesses' | 'extraBusinessPriceTry' | 'extraBusinessPriceUsd' | 'maxBusinesses'>,
): ExtraBusinessOffer | null {
  const max = row.maxExtraBusinesses ?? 0;
  // An add-on only makes sense on top of a business cap.
  if (!(max > 0) || row.maxBusinesses == null) return null;
  const tryMonthly = row.extraBusinessPriceTry ?? null;
  const usdMonthly = row.extraBusinessPriceUsd ?? null;
  if (tryMonthly == null && usdMonthly == null) return null;
  return { max, tryMonthly, usdMonthly };
}

/** Requested extra businesses → 0..max for this plan (anything invalid → 0). */
export function clampExtraBusinesses(
  row: Pick<AdminPlanRow, 'maxExtraBusinesses' | 'extraBusinessPriceTry' | 'extraBusinessPriceUsd' | 'maxBusinesses'>,
  requested: unknown,
): number {
  const offer = extraBusinessOffer(row);
  const n = typeof requested === 'string' ? Number(requested) : typeof requested === 'number' ? requested : 0;
  if (!offer || !Number.isInteger(n) || n <= 0) return 0;
  return Math.min(n, offer.max);
}

/** Price of `extras` extra businesses for one period (TL or USD). */
export function extraBusinessesAmount(
  offer: ExtraBusinessOffer | null,
  extras: number,
  cycle: 'monthly' | 'yearly',
  currency: 'TRY' | 'USD',
): number {
  if (!offer || !(extras > 0)) return 0;
  const monthly = currency === 'TRY' ? offer.tryMonthly : offer.usdMonthly;
  if (monthly == null) return 0;
  return extras * (cycle === 'yearly' ? extraBusinessYearlyPrice(monthly) : monthly);
}

/**
 * Canonical billing amount resolver — `BillingSubscription` ile marketing
 * pricing arasında **tek source of truth**.
 *
 * Mevcut paterndeki sorun: admin "Pro · Yıllık" demek için iki ayrı kavram
 * vardı (plan="yearly" ile tier'ı kaybetmek vs amount'u el ile yazmak).
 * Yeni model: `subscriptionPlanId` tier'ı taşır, `billingCycle` cycle'ı
 * taşır, amount otomatik resolve edilir; admin "amount" alanı sadece manuel
 * override için (örn. promosyon, sezonluk).
 *
 * @param plan - SubscriptionPlan satırı (admin row formatında); `null` ise
 *   legacy/trial owner → null sonuç (UI fallback PLAN_LABELS davranışına döner)
 * @param billingCycle - 'monthly' | 'yearly' | null; null ise plan.period
 *   tahmin edilir (legacy davranış)
 * @param currency - 'TRY' | 'USD' (varsayılan USD); §38.225 Stage 145 sonrası
 *   tüm yeni billing USD; TRY parametre legacy admin override için kalır
 * @returns canonical amount + meta (label, formula vs override flag)
 */
/**
 * TRY amounts the owner pays on the PayNKolay page (CLAUDE.md §44). PayNKolay
 * settles in TRY only, so a plan needs `priceTry` (monthly) and optionally
 * `priceYearlyTry`. Null when the plan is not a card-checkout plan.
 */
function tryPricesFor(row: AdminPlanRow): PublicPlan['tryPrices'] {
  // The free base plan (Genel) shows "Ücretsiz" in lira on the Turkish page.
  if (isFreeBasePlanRow(row)) return { monthly: 0, listMonthly: 0, yearlyTotal: 0, yearlyMonthly: 0 };
  if (!(row.priceTry > 0)) return null;
  const monthly = resolveBillingAmount(row, 'monthly', 'TRY');
  const yearly = resolveBillingAmount(row, 'yearly', 'TRY');
  if (monthly.amount == null || yearly.amountYearlyTotal == null) return null;
  return {
    monthly: monthly.amount,
    listMonthly: row.priceTry,
    yearlyTotal: yearly.amountYearlyTotal,
    yearlyMonthly: Math.round(yearly.amountYearlyTotal / 12),
  };
}

/**
 * `addonMonthlyTry`: monthly TL sum of the add-on modules being bought
 * (src/lib/module-addons.ts `addonModulesMonthlyTry`, from the DB rows, never
 * the request); the yearly charge is 10 months of it.
 */
export function paynkolayCheckoutAmounts(
  plan: AdminPlanRow,
  extraBusinesses = 0,
  addonMonthlyTry = 0,
): { monthlyTry: number | null; yearlyTry: number | null } | null {
  // A contact-sales plan (Franchise) is billed by an admin, never by card.
  if (plan.contactSales || plan.paymentProvider !== 'paynkolay') return null;
  const freeBase = isFreeBasePlanRow(plan);
  if (!freeBase && !(plan.priceTry > 0)) return null;
  const addons = Number.isInteger(addonMonthlyTry) && addonMonthlyTry > 0 ? addonMonthlyTry : 0;
  const offer = extraBusinessOffer(plan);
  // Extra businesses need a TL price; without one the checkout is refused, never undercharged.
  if (extraBusinesses > 0 && (offer?.tryMonthly == null || extraBusinesses > offer.max)) return null;
  if (freeBase) {
    // Genel: only the picked add-on modules and extra businesses are charged; nothing picked = nothing to pay.
    const monthly = extraBusinessesAmount(offer, extraBusinesses, 'monthly', 'TRY') + addons;
    const yearly = extraBusinessesAmount(offer, extraBusinesses, 'yearly', 'TRY') + addonYearlyPrice(addons);
    return { monthlyTry: monthly > 0 ? monthly : null, yearlyTry: yearly > 0 ? yearly : null };
  }
  const monthly = resolveBillingAmount(plan, 'monthly', 'TRY').amount;
  const yearly = resolveBillingAmount(plan, 'yearly', 'TRY').amount;
  return {
    monthlyTry:
      monthly != null && monthly > 0 ? monthly + extraBusinessesAmount(offer, extraBusinesses, 'monthly', 'TRY') + addons : null,
    yearlyTry:
      yearly != null && yearly > 0
        ? yearly + extraBusinessesAmount(offer, extraBusinesses, 'yearly', 'TRY') + addonYearlyPrice(addons)
        : null,
  };
}

export function resolveBillingAmount(
  plan: AdminPlanRow | null,
  billingCycle: 'monthly' | 'yearly' | null | undefined,
  currency: 'TRY' | 'USD' = 'USD',
): {
  amount: number | null;
  amountYearlyTotal: number | null;
  amountMonthly: number | null;
  source: 'override' | 'formula' | 'none';
  tierName: string | null;
  cycle: 'monthly' | 'yearly' | null;
} {
  if (!plan) {
    return {
      amount: null,
      amountYearlyTotal: null,
      amountMonthly: null,
      source: 'none',
      tierName: null,
      cycle: billingCycle ?? null,
    };
  }
  const cycle: 'monthly' | 'yearly' =
    billingCycle === 'yearly' || billingCycle === 'monthly'
      ? billingCycle
      : plan.period === 'year'
        ? 'yearly'
        : 'monthly';
  const baseMonthly =
    currency === 'USD'
      ? (plan.priceUsd ?? Math.round(plan.priceTry / 30))
      : plan.priceTry;
  const discountedMonthly = applyDiscount(
    baseMonthly,
    plan.discountActive,
    plan.discountType,
    plan.discountValue,
  );
  const adminYearly = currency === 'USD' ? plan.priceYearlyUsd : plan.priceYearlyTry;
  const yearlyTotal =
    adminYearly != null && adminYearly > 0
      ? adminYearly
      : Math.round(discountedMonthly * 12 * 0.8);
  const yearlyMonthly = Math.round(yearlyTotal / 12);
  const source: 'override' | 'formula' =
    adminYearly != null && adminYearly > 0 ? 'override' : 'formula';
  // Aylık döngüsünde owner faturası ayda `discountedMonthly` kadar; yıllık
  // döngüsünde yıllık toplam `yearlyTotal` kadar (12 ayda bir tahsil edilir).
  const amount = cycle === 'yearly' ? yearlyTotal : discountedMonthly;
  return {
    amount,
    amountYearlyTotal: yearlyTotal,
    amountMonthly: cycle === 'yearly' ? yearlyMonthly : discountedMonthly,
    source,
    tierName: plan.nameTr || plan.nameEn || null,
    cycle,
  };
}

export async function getActivePlans(locale: 'tr' | 'en'): Promise<PublicPlan[]> {
  const rows = await prisma.subscriptionPlan.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });
  // Non-secret check only: prerendered pricing pages never need the
  // runtime-only PayNKolay secrets (the checkout route still does).
  const checkoutEnabled = paynkolayAdvertised();
  return rows.map((r) => toPublicPlan(toAdminRow(r), locale, { checkoutEnabled }));
}

export async function getAllPlansForAdmin(): Promise<AdminPlanRow[]> {
  const rows = await prisma.subscriptionPlan.findMany({
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });
  return rows.map(toAdminRow);
}
