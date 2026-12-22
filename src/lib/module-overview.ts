/**
 * "Modüller" — every plan module with its status, price and the next step
 * (CLAUDE.md §5.2, §15.2). Pure and client-safe (no Prisma); the server
 * loader is src/lib/module-overview-server.ts, the panel reads it through
 * GET /api/billing/modules (useModuleOverview). Every decision lives here
 * (tests/module-overview.test.ts):
 *
 * - Trial: every module is on except Google review replies; each row says
 *   which plans keep it after the trial and, when cheaper or the only way,
 *   the cheapest "package + this module" price. The button opens the card
 *   checkout of the cheaper of the two (plan with the module / plan + module).
 * - Free plan, ended trial or ended period: the same, status `locked`.
 * - Active card-paid package: in the package → `included`; paid add-on →
 *   `addon` (button removes it); sold as an add-on → `available` (button adds
 *   it); otherwise `not_sold` (a bigger plan has it, or write to us).
 * - Active manual (admin-billed) package: `included`, or `not_sold` + write to us.
 * - Package paid during the trial (User.trialEndsAt still ahead): the package
 *   starts at the trial end, so `isTrial` stays true and the modules outside
 *   the package and add-ons are `trial` ("on until the trial ends; then …"),
 *   with the same add-on / plan / write-to-us button.
 * - A membership module (MEMBERSHIP_MODULES: staff hours) comes with every
 *   active subscription: `included` there; in the trial and on the free plan
 *   the note says that any module opens it, and the button opens the list.
 * - Google review management is never sold alone: `access_gated` unless the
 *   package includes it; when only the contact-sales plan (Franchise) has it,
 *   the button books a meeting (no price, CLAUDE.md §15.2).
 * - A module switched on in the owner's businesses although nothing above
 *   opens it (an admin turned it on by hand, a business kept it, …): `active`
 *   ("Kullanılıyor"). On in every active business → no buy button; on in some
 *   → the button stays, so the owner can turn it on for the rest. With an
 *   active package that manages modules the switch is temporary (the package
 *   is applied again at the next payment or new business): the note says so
 *   and the button stays.
 * - The opposite: the package, a paid add-on or the trial opens the module but
 *   its switch is off in every active business (an admin turned it off):
 *   `switched_off` ("Kapalı"), with `offFrom` and a write-to-us button.
 * - Add-ons are card-only: an admin-billed (manual) subscription never shows
 *   `addon` (src/lib/plan-modules.ts gives it the plan's modules only).
 * - Team members and viewers see the same statuses without buttons.
 * - `basket` (src/lib/module-basket.ts): what an owner can pick on the page
 *   and pay for in one go; null when nothing can be bought by card. The row
 *   buttons stay for the notices on module pages.
 */
import {
  MEMBERSHIP_MODULES,
  PLAN_MODULES,
  isMembershipModule,
  normalizeModuleKeys,
  type PlanModuleKey,
} from '@/lib/plan-modules-catalog';
import { moduleAddonPrices, type ModuleAddonRow } from '@/lib/module-addons';
import { buildAddonsPayload } from '@/lib/billing/addon-offers';
import { buildModuleBasket, type ModuleBasket } from '@/lib/module-basket';
import { paynkolayCheckoutHref } from '@/lib/billing/checkout-href';
import {
  addonPriceOn,
  cheapestAddonRoute,
  cheapestPlanFor,
  extrasNeeded,
  formatAddonPrice,
  formatMoney,
  formatPlanPrice,
  inEveryPlan,
  joinPlanNames,
  monthlyPriceFor,
  plansFor,
  type AddonPlan,
  type AddonPrice,
} from '@/lib/plan-offer';
import type { PublicPlan } from '@/lib/subscription-plans';
import { SUPPORT_EMAIL } from '@/lib/company-constants';
import { FREE_PLAN, FREE_TIER } from '@/lib/free-tier';
import { FRANCHISE_CONTACT_PATH } from '@/lib/plan-catalog';

export type ModuleRowStatus =
  | 'included'
  | 'addon'
  | 'trial'
  | 'active'
  | 'switched_off'
  | 'available'
  | 'locked'
  | 'not_sold'
  | 'access_gated';

export interface ModuleOverviewCta {
  label: string;
  href: string;
  kind: 'buy' | 'plans' | 'contact' | 'manage';
}

export interface ModuleOverviewRow {
  key: PlanModuleKey;
  name: string;
  description: string;
  pageHref: string | null;
  status: ModuleRowStatus;
  /** Add-on price; null when the module is not sold alone. */
  monthlyTry: number | null;
  yearlyTry: number | null;
  monthlyUsd: number | null;
  /** "₺299/ay" / "$6/mo" (formatAddonPrice); null when not sold. */
  priceLabel: string | null;
  /** Names of the active plans that include the module (tier order). */
  includedIn: string[];
  /** Every active plan includes it: no add-on is ever needed (menu, other platforms). */
  everyPlan?: boolean;
  /** Comes with every paid membership, never sold alone (MEMBERSHIP_MODULES). */
  membership?: boolean;
  /** One short sentence (what happens after the trial, how to get it, …). */
  note: string | null;
  /** `active` rows: in how many of the owner's active businesses the module is on. */
  activeIn?: { on: number; total: number };
  /** `switched_off` rows: what opens the module although its switch is off everywhere. */
  offFrom?: 'included' | 'addon' | 'trial';
  /** Null for team members and viewers. */
  cta: ModuleOverviewCta | null;
}

export type ModuleOverviewRole = 'owner' | 'team' | 'viewer';

export interface ModuleOverview {
  role: ModuleOverviewRole;
  isTrial: boolean;
  /**
   * An active package manages the modules: every switch is set again at the
   * next payment, plan change or new business (applyPlanModulesForOwner), so a
   * switch set by hand does not last.
   */
  planManagesModules?: boolean;
  trialDaysLeft: number | null;
  planName: string | null;
  rows: ModuleOverviewRow[];
  /** What the owner can pick and pay for in one payment; null when nothing is sold by card here. */
  basket?: ModuleBasket | null;
}

/** An active plan as the panel sees it (PublicPlan fields the decisions need). */
export type OverviewPlan = AddonPlan & Pick<PublicPlan, 'checkout'> & { priceYearlyTotal?: number };

export interface ModuleOverviewInput {
  locale: 'tr' | 'en';
  role: ModuleOverviewRole;
  /** The workspace owner's user row. */
  user: { plan: string | null; trialEndsAt: Date | string | null } | null;
  subscription: {
    /** Lifecycle bucket ('trial' | 'monthly' | 'yearly' | …). */
    plan: string | null;
    status: string;
    source: string | null;
    subscriptionPlanId: string | null;
    billingCycle: string | null;
    extraBusinesses: number | null;
    addonModules: readonly string[] | null;
    trialEndsAt?: Date | string | null;
  } | null;
  /** The subscription's plan, name in the page language. */
  currentPlan: {
    id: string;
    name: string;
    moduleKeys: readonly string[];
    modulesManaged: boolean;
    paymentProvider: string | null;
    isActive?: boolean;
  } | null;
  /** Active plans for the page language (getActivePlans). */
  plans: readonly OverviewPlan[];
  /** module_addons rows (getModuleAddonRows). */
  addonRows: readonly ModuleAddonRow[];
  /** All businesses of the owner (the plan must cover them). */
  ownedBusinesses: number;
  /**
   * Modules switched on in at least one of the owner's businesses. Decides
   * "included" only for a package that does not manage modules (its switches
   * are set by hand).
   */
  enabledModules?: readonly string[];
  /**
   * The owner's active businesses (paused ones left out; all of them when none
   * is active) and, per module, in how many of them its switch is on. A switch
   * that is on although no plan, add-on or trial explains it shows `active`.
   */
  switchCoverage?: {
    total: number;
    on: Partial<Record<PlanModuleKey, number>>;
    /** Of those, pinned on by an admin (a plan applied later keeps them, src/lib/module-overrides.ts). */
    pinnedOn?: Partial<Record<PlanModuleKey, number>>;
  };
  /** Google review replies work for this workspace (tenant allowed, CLAUDE.md §53). */
  googleRepliesReady?: boolean;
  /** Card-storage flag on: checkout links go to the review page. */
  review: boolean;
  now?: Date;
}

type Locale = 'tr' | 'en';
type AccountKind = 'trial' | 'card' | 'manual' | 'none';

const DAY_MS = 24 * 60 * 60 * 1000;

const COPY: Record<PlanModuleKey, { tr: { name: string; description: string }; en: { name: string; description: string } }> = {
  googleReviews: {
    tr: { name: 'Google yorum yönetimi', description: 'Google yorumlarına panelden yanıt verin.' },
    en: { name: 'Google review management', description: 'Reply to your Google reviews from the panel.' },
  },
  pulseAi: {
    tr: { name: 'Pulse AI yanıt taslakları', description: 'Yorumlara yapay zekâyla yanıt taslağı hazırlar; siz onaylarsınız.' },
    en: { name: 'Pulse AI reply drafts', description: 'Drafts replies to reviews with AI; you approve them.' },
  },
  aiAnalytics: {
    tr: { name: 'AI analitik', description: 'Yorumlardaki konuları ve haftalık içgörüyü yapay zekâyla çıkarır.' },
    en: { name: 'AI analytics', description: 'Finds review themes and a weekly insight with AI.' },
  },
  menu: {
    tr: { name: 'Dijital menü', description: 'QR ile açılan menü; hazır tasarım ve ürün analitiği.' },
    en: { name: 'Digital menu', description: 'A menu opened by QR code, with a ready-made design and item analytics.' },
  },
  surveys: {
    tr: { name: 'Anketler', description: 'Müşterilerinize kısa anketler açın, sonuçları panelde görün.' },
    en: { name: 'Surveys', description: 'Run short customer surveys and see the results in the panel.' },
  },
  loyalty: {
    tr: { name: 'Sadakat kartı', description: 'Damga ya da puan kartı; kasa ekranı ve NFC.' },
    en: { name: 'Loyalty card', description: 'A stamp or points card with a counter screen and NFC.' },
  },
  externalPlatforms: {
    tr: { name: 'Google dışı platformlar', description: 'Yemeksepeti, Tripadvisor, Booking gibi 9 platforma yönlendirme.' },
    en: { name: 'Non-Google platforms', description: 'Send customers to 9 more platforms such as Yemeksepeti, Tripadvisor and Booking.' },
  },
  attendance: {
    tr: { name: 'Mesai takibi', description: 'Personel kapıdaki QR kodu okutarak girer ve çıkar; geç kalanlar haftalık raporda.' },
    en: { name: 'Staff hours', description: 'Staff scan the QR code at the door in and out; the weekly report shows who was late.' },
  },
};

const PAGE_PATH: Record<PlanModuleKey, string> = {
  googleReviews: 'google-profile',
  pulseAi: 'feedbacks',
  aiAnalytics: 'analytics',
  menu: 'menu',
  surveys: 'surveys',
  loyalty: 'loyalty',
  externalPlatforms: 'platforms',
  attendance: 'attendance',
};

/** Short TR/EN name and one-sentence description of a module. */
export function moduleCopy(key: PlanModuleKey, locale: Locale): { name: string; description: string } {
  return COPY[key][locale];
}

function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Same precedence as /api/billing/summary and /api/billing/plan-context. */
function accountKind(input: ModuleOverviewInput, now: Date): { kind: AccountKind; trialEnd: Date | null; isFree: boolean } {
  const sub = input.subscription;
  const userPlan = input.user?.plan ?? null;
  const isFree = userPlan === FREE_PLAN && sub?.status !== 'active';
  const planKey = isFree ? FREE_PLAN : sub?.plan ?? userPlan ?? 'trial';
  const trialEnd = toDate(sub?.trialEndsAt ?? input.user?.trialEndsAt ?? null);
  if (planKey === 'trial') {
    // No end date stored: still the onboarding trial (the panel keeps it open).
    return { kind: !trialEnd || trialEnd.getTime() > now.getTime() ? 'trial' : 'none', trialEnd, isFree };
  }
  if (!isFree && sub && (sub.status === 'active' || sub.status === 'past_due')) {
    return { kind: sub.source === 'paynkolay' ? 'card' : 'manual', trialEnd: null, isFree };
  }
  return { kind: 'none', trialEnd: null, isFree };
}

/** A plan the owner can pay by card right now (Genel, the free base plan, sells its modules by card). */
function cardBuyable(p: OverviewPlan): boolean {
  if (p.paymentProvider !== 'paynkolay' || !p.checkout || typeof p.checkout.monthlyTry !== 'number') return false;
  return p.checkout.monthlyTry > 0 || p.freeBase === true;
}

function perMonth(locale: Locale): string {
  return locale === 'tr' ? '/ay' : '/mo';
}

/** "paketinde" / "paketlerinde" after one or more plan names. */
function trPlanWord(count: number): string {
  return count > 1 ? 'paketlerinde' : 'paketinde';
}

/** "the Growth and Franchise plans" / "the Franchise plan". */
function enPlans(names: readonly string[]): string {
  return `the ${joinPlanNames(names, 'en')} plan${names.length > 1 ? 's' : ''}`;
}

/** Add-on amount in the plan's currency (TL on the Turkish page), or null. */
function addonAmountFor(plan: OverviewPlan, addon: AddonPrice): number | null {
  if (plan.tryPrices) return addon.monthlyTry;
  return addon.monthlyUsd != null && addon.monthlyUsd > 0 ? addon.monthlyUsd : null;
}

interface PaidRoute {
  /** The cheapest card plan that includes the module. */
  plan: { plan: OverviewPlan; total: number } | null;
  /** The cheapest card plan that can add the module, with the add-on. */
  addon: { plan: OverviewPlan; addon: AddonPrice; total: number | null } | null;
  /** True when buying "plan + module" is cheaper than a plan with the module (or the only way). */
  addonWins: boolean;
}

function paidRoute(key: PlanModuleKey, input: ModuleOverviewInput, prices: readonly AddonPrice[]): PaidRoute {
  const owned = Math.max(1, input.ownedBusinesses);
  const cardPlans = input.plans.filter(cardBuyable);
  const withModule = cheapestPlanFor(cardPlans, { module: key, minBusinesses: owned });
  const route = cheapestAddonRoute(cardPlans, key, prices, owned);
  const plan = withModule ? { plan: withModule, total: monthlyPriceFor(withModule, owned) } : null;
  let addon: PaidRoute['addon'] = null;
  if (route) {
    const amount = addonAmountFor(route.plan, route.addon);
    addon = { plan: route.plan, addon: route.addon, total: amount == null ? null : monthlyPriceFor(route.plan, owned) + amount };
  }
  const addonWins = !!addon && (!plan || (addon.total != null && addon.total < plan.total));
  return { plan, addon, addonWins };
}

/** The module as an add-on on Genel (the free base plan), when Genel is on sale and sells it. */
function freeBaseRoute(
  key: PlanModuleKey,
  input: ModuleOverviewInput,
  prices: readonly AddonPrice[],
): { plan: OverviewPlan; addon: AddonPrice } | null {
  const base = input.plans.find((p) => p.freeBase === true && cardBuyable(p));
  if (!base) return null;
  const addon = addonPriceOn(base, key, prices);
  return addon ? { plan: base, addon } : null;
}

function buyCta(
  key: PlanModuleKey,
  name: string,
  route: PaidRoute,
  input: ModuleOverviewInput,
): ModuleOverviewCta {
  const { locale } = input;
  const owned = Math.max(1, input.ownedBusinesses);
  const per = perMonth(locale);
  if (route.addonWins && route.addon) {
    const { plan, addon, total } = route.addon;
    const price =
      total != null
        ? `${formatMoney(total, plan.tryPrices ? 'TRY' : 'USD', locale)}${per}`
        : `${formatPlanPrice(plan, locale, owned)} + ${formatAddonPrice(addon, locale)}${per}`;
    // Genel (free base): the module is the purchase; the plan name adds nothing.
    const label = plan.freeBase ? `${locale === 'tr' ? 'Ekleyin' : 'Add'} · ${price}` : `${plan.name} + ${name} · ${price}`;
    return {
      kind: 'buy',
      label,
      href: paynkolayCheckoutHref({
        planId: plan.id,
        cycle: 'monthly',
        locale,
        extra: extrasNeeded(plan, owned) ?? 0,
        modules: [key],
        review: input.review,
      }),
    };
  }
  if (route.plan) {
    const { plan } = route.plan;
    const price = `${formatPlanPrice(plan, locale, owned)}${per}`;
    return {
      kind: 'buy',
      label: locale === 'tr' ? `${plan.name} paketini seçin · ${price}` : `Choose ${plan.name} · ${price}`,
      href: paynkolayCheckoutHref({
        planId: plan.id,
        cycle: 'monthly',
        locale,
        extra: extrasNeeded(plan, owned) ?? 0,
        review: input.review,
      }),
    };
  }
  return { kind: 'plans', label: locale === 'tr' ? 'Paketleri görün' : 'See plans', href: `/${locale}/pricing` };
}

/** What keeps the module on after the trial / opens it on the free plan. */
function wayToGetIt(
  key: PlanModuleKey,
  includedIn: readonly string[],
  route: PaidRoute,
  input: ModuleOverviewInput,
): { every: boolean; plans: string[]; addon: { plan: string; price: string; freeBase: boolean } | null } {
  const every = inEveryPlan(input.plans, { module: key });
  const addon = route.addonWins && route.addon
    ? {
        plan: route.addon.plan.name,
        price: formatAddonPrice(route.addon.addon, input.locale),
        freeBase: route.addon.plan.freeBase === true,
      }
    : null;
  // With a module price on Genel, the contact-sales plan (Franchise) is not "the way" to get it.
  const contactNames = new Set(input.plans.filter((p) => p.contactSales).map((p) => p.name));
  const plans = addon?.freeBase ? includedIn.filter((n) => !contactNames.has(n)) : [...includedIn];
  return { every, plans, addon };
}

function trialNote(way: ReturnType<typeof wayToGetIt>, locale: Locale): string {
  const { every, plans, addon } = way;
  if (locale === 'tr') {
    if (every) return 'Deneme bitince tüm ücretli paketlerde açık kalır.';
    if (addon?.freeBase && plans.length === 0) return `Deneme bitince aylık ${addon.price} ile eklersiniz; eklemezseniz kapanır.`;
    const inPlans = plans.length > 0 ? `${joinPlanNames(plans, 'tr')} ${trPlanWord(plans.length)}` : null;
    const added = addon ? `${addon.plan} paketine aylık ${addon.price} ile eklenerek` : null;
    if (inPlans && added) return `Deneme bitince ${inPlans} ya da ${added} kullanılır.`;
    if (inPlans) return `Deneme bitince ${inPlans} kullanılır.`;
    if (added) return `Deneme bitince ${added} kullanılır.`;
    return 'Deneme bitince kapanır.';
  }
  if (every) return 'After the trial it stays on in every paid plan.';
  if (addon?.freeBase && plans.length === 0) return `After the trial you add it for ${addon.price}/mo; otherwise it turns off.`;
  const inPlans = plans.length > 0 ? `included in ${enPlans(plans)}` : null;
  const added = addon ? `added to the ${addon.plan} plan for ${addon.price}/mo` : null;
  if (inPlans && added) return `After the trial it is ${inPlans}, or can be ${added}.`;
  if (inPlans) return `After the trial it is ${inPlans}.`;
  if (added) return `After the trial it can be ${added}.`;
  return 'It turns off when the trial ends.';
}

/**
 * How the module opens for an owner without a package. Only the "every paid
 * plan" case says "choose a plan": otherwise a plan without the module (e.g.
 * Başlangıç for the loyalty card) would not open it.
 */
function lockedNote(way: ReturnType<typeof wayToGetIt>, locale: Locale): string {
  const { every, plans, addon } = way;
  if (locale === 'tr') {
    if (every) return 'Ücretli bir paket seçtiğinizde açılır; tüm ücretli paketlerde var.';
    if (addon?.freeBase && plans.length === 0) return `Aylık ${addon.price} ile ekleyin; tüm işletmelerinizde açılır.`;
    const inPlans = plans.length > 0 ? `${joinPlanNames(plans, 'tr')} ${trPlanWord(plans.length)} var` : null;
    const added = addon ? `${addon.plan} paketine aylık ${addon.price} ile eklenebilir` : null;
    if (inPlans && added) return `${inPlans}; ${added}.`;
    if (inPlans) return `${inPlans}.`;
    if (added) return `${added.charAt(0).toLocaleUpperCase('tr-TR')}${added.slice(1)}.`;
    return 'Paket seçtiğinizde açılır.';
  }
  if (every) return 'Opens with any paid plan.';
  if (addon?.freeBase && plans.length === 0) return `Add it for ${addon.price}/mo; it turns on for all your businesses.`;
  const inPlans = plans.length > 0 ? `Included in ${enPlans(plans)}` : null;
  const added = addon ? `add it to the ${addon.plan} plan for ${addon.price}/mo` : null;
  if (inPlans && added) return `${inPlans}, or ${added}.`;
  if (inPlans) return `${inPlans}.`;
  if (added) return `${added.charAt(0).toUpperCase()}${added.slice(1)}.`;
  return 'Opens when you choose a plan.';
}

/**
 * A module that comes with every paid membership: any add-on opens it. Names
 * the cheapest one that is on sale on the plan the owner would pay for.
 */
function membershipNote(kind: 'trial' | 'locked', input: ModuleOverviewInput, prices: readonly AddonPrice[]): string {
  const { locale } = input;
  const route = PLAN_MODULES.flatMap((m) => {
    const r = freeBaseRoute(m.key, input, prices);
    return r ? [{ key: m.key, addon: r.addon }] : [];
  }).sort((a, b) => a.addon.monthlyTry - b.addon.monthlyTry)[0];
  const cheapest = route ? { name: moduleCopy(route.key, locale).name, price: formatAddonPrice(route.addon, locale) } : null;
  if (locale === 'tr') {
    const how = cheapest
      ? `Herhangi bir modül eklemeniz yeter; en uygunu ${cheapest.name}, aylık ${cheapest.price}.`
      : 'Herhangi bir modül eklemeniz yeter.';
    return kind === 'trial' ? `Deneme bitince ücretli her üyelikte dahildir. ${how}` : `Ücretli her üyelikte dahildir. ${how}`;
  }
  const how = cheapest
    ? `Adding any module is enough; the cheapest is ${cheapest.name}, ${cheapest.price}/mo.`
    : 'Adding any module is enough.';
  return kind === 'trial' ? `After the trial it comes with every paid membership. ${how}` : `It comes with every paid membership. ${how}`;
}

function gatedNote(includedIn: readonly string[], locale: Locale): string {
  if (locale === 'tr') {
    return includedIn.length > 0
      ? `${joinPlanNames(includedIn, 'tr')} ${trPlanWord(includedIn.length)}, Google erişimi açıldığında.`
      : 'Google erişimi açıldığında.';
  }
  return includedIn.length > 0 ? `In ${enPlans(includedIn)}, once Google opens access.` : 'Once Google opens access.';
}

/** The contact-sales plan (Franchise) has no price: a meeting instead. */
function meetingCta(locale: Locale): ModuleOverviewCta {
  return {
    kind: 'contact',
    label: locale === 'tr' ? 'Görüşme planla' : 'Book a meeting',
    href: `/${locale}${FRANCHISE_CONTACT_PATH}`,
  };
}

/**
 * True when only a contact-sales plan (Franchise) gives the owner the module:
 * one includes it, and no plan with a price covers the module for the owner's
 * businesses (per-business plans stop at SELF_SERVE_MAX_BUSINESSES).
 */
function inContactPlan(key: PlanModuleKey, input: ModuleOverviewInput): boolean {
  const owned = Math.max(1, input.ownedBusinesses);
  const matching = plansFor(input.plans, { module: key });
  if (!matching.some((p) => p.contactSales && p.id !== input.currentPlan?.id)) return false;
  return !plansFor(input.plans, { module: key, minBusinesses: owned }).some((p) => !p.contactSales);
}

function contactCta(name: string, locale: Locale): ModuleOverviewCta {
  const subject = encodeURIComponent(locale === 'tr' ? `Modül talebi: ${name}` : `Module request: ${name}`);
  return {
    kind: 'contact',
    label: locale === 'tr' ? 'Bize yazın' : 'Write to us',
    href: `mailto:${SUPPORT_EMAIL}?subject=${subject}`,
  };
}

/**
 * A module outside the package of an owner who paid during the trial: on until
 * the trial ends, then the add-on price, the plans that have it, or write to us.
 */
function paidTrialNote(way: { addonPrice?: string; plans?: readonly string[] }, locale: Locale): string {
  const plans = way.plans ?? [];
  if (locale === 'tr') {
    if (way.addonPrice) return `Deneme sonuna kadar açık; sonra aylık ${way.addonPrice} ile ekleyebilirsiniz.`;
    if (plans.length > 0) return `Deneme sonuna kadar açık; sonra ${joinPlanNames(plans, 'tr')} ${trPlanWord(plans.length)} var.`;
    return 'Deneme sonuna kadar açık; sonra paketinize eklemek için bize yazın.';
  }
  if (way.addonPrice) return `On until the trial ends; then you can add it for ${way.addonPrice}/mo.`;
  if (plans.length > 0) return `On until the trial ends; after that it is included in ${enPlans(plans)}.`;
  return 'On until the trial ends; after that, write to us to add it to your plan.';
}

/** Statuses a switch that is already on overrides: nothing here opens the module. */
const SWITCH_OVERRIDES = new Set<ModuleRowStatus>(['locked', 'available', 'not_sold', 'access_gated']);

/**
 * The module is switched on in the owner's businesses although nothing in the
 * plan opens it: `active` ("Kullanılıyor"). In every active business there is
 * nothing to buy; in some of them the button stays for the rest.
 */
function asActive(row: ModuleOverviewRow, input: ModuleOverviewInput, temporary: boolean): ModuleOverviewRow {
  const coverage = input.switchCoverage;
  const total = coverage?.total ?? 0;
  const on = Math.min(coverage?.on[row.key] ?? 0, total);
  if (on <= 0 || !SWITCH_OVERRIDES.has(row.status)) return row;
  const all = on >= total;
  // A managed package rewrites the switches at the next payment, except pinned ones.
  if (temporary && (coverage?.pinnedOn?.[row.key] ?? 0) >= on) temporary = false;
  // Keep the way to make it permanent while it is not.
  const cta = all && !temporary ? null : row.cta;
  const isTr = input.locale === 'tr';
  const parts: string[] = [];
  if (row.key === 'googleReviews' && !input.googleRepliesReady) {
    parts.push(
      isTr ? "Google'dan yanıt, Google erişimi açıldığında çalışır." : 'Replying on Google works once Google opens access.',
    );
  }
  if (temporary) {
    parts.push(
      isTr
        ? 'Paketinizde olmadığı için bir sonraki ödemede ya da yeni işletme eklediğinizde kapanır.'
        : 'It is not in your plan, so it turns off at your next payment or when you add a business.',
    );
  }
  if (!all && cta?.kind === 'buy') {
    parts.push(isTr ? 'Ekleyince tüm işletmelerinizde açılır.' : 'Adding it turns it on for all your businesses.');
  }
  return { ...row, status: 'active', activeIn: { on, total }, note: parts.length > 0 ? parts.join(' ') : null, cta };
}

/** Rows that open the module; a switch that is off in every active business contradicts them. */
const OPENING = new Set<ModuleRowStatus>(['included', 'addon', 'trial']);

/**
 * The package, a paid add-on or the trial opens the module, but an admin
 * turned its switch off in every active business: say "Kapalı" and how to get
 * it back, instead of "Paketinizde" next to a page that says it is off.
 */
function asSwitchedOff(row: ModuleOverviewRow, input: ModuleOverviewInput): ModuleOverviewRow {
  const coverage = input.switchCoverage;
  if (!coverage || coverage.total <= 0 || (coverage.on[row.key] ?? 0) > 0) return row;
  if (!OPENING.has(row.status)) return row;
  const offFrom = row.status as 'included' | 'addon' | 'trial';
  const isTr = input.locale === 'tr';
  const why =
    offFrom === 'included'
      ? isTr
        ? 'Paketinizde var'
        : 'It is in your plan'
      : offFrom === 'addon'
        ? isTr
          ? 'Ek modül olarak ödüyorsunuz'
          : 'You pay for it as an add-on'
        : isTr
          ? 'Deneme süresince açık olmalı'
          : 'It should be on during the trial';
  const note = isTr
    ? `${why}, ama şu an işletmenizde kapalı. ${SWITCHED_OFF_ASK.tr}`
    : `${why}, but it is off for your business right now. ${SWITCHED_OFF_ASK.en}`;
  return { ...row, status: 'switched_off', offFrom, note, cta: contactCta(row.name, input.locale) };
}

const SWITCHED_OFF_ASK: Record<Locale, string> = {
  tr: 'Açtırmak için bize yazın.',
  en: 'Write to us to turn it back on.',
};

const OWNER_CAN_ASK: Record<Locale, string> = {
  tr: 'İşletme sahibi açtırabilir.',
  en: 'The business owner can have it turned back on.',
};

const OWNER_CAN_ADD: Record<Locale, string> = {
  tr: 'İşletme sahibi ekleyebilir.',
  en: 'The business owner can add it.',
};

export function buildModuleOverview(input: ModuleOverviewInput): ModuleOverview {
  const { locale } = input;
  const now = input.now ?? new Date();
  const { kind, trialEnd, isFree } = accountKind(input, now);
  const per = perMonth(locale);
  const sold = moduleAddonPrices(input.addonRows);
  const prices: AddonPrice[] = sold.map((s) => ({ key: s.key, monthlyTry: s.monthlyTry, monthlyUsd: s.monthlyUsd }));
  const isOwner = input.role === 'owner';

  // Paid package: what it includes and which add-ons it holds / sells.
  const current = input.currentPlan;
  // Paid during the trial: the package starts at the trial end; until then
  // every trial module stays on (src/lib/plan-modules.ts trialStillRunning).
  const paidTrialEnd = toDate(input.user?.trialEndsAt ?? null);
  const paidTrial =
    (kind === 'card' || kind === 'manual') &&
    input.subscription?.status === 'active' &&
    !!current?.modulesManaged &&
    !!paidTrialEnd &&
    paidTrialEnd.getTime() > now.getTime();
  const included = new Set<string>(
    kind === 'card' || kind === 'manual'
      ? [
          ...(current?.modulesManaged
            ? normalizeModuleKeys([...current.moduleKeys])
            : normalizeModuleKeys([...(input.enabledModules ?? [])])),
          ...MEMBERSHIP_MODULES,
        ]
      : [],
  );
  const addons =
    kind === 'card' || kind === 'manual'
      ? buildAddonsPayload({
          sub: input.subscription,
          plan: current,
          rows: input.addonRows,
          // Statuses are the same for everyone; buttons are dropped below for non-owners.
          viewerIsOwner: true,
          review: input.review,
          locale,
        })
      : null;

  // An active package that manages modules rewrites every switch at the next
  // payment / new business (applyPlanModulesForOwner): a hand-set switch is temporary.
  const temporarySwitch =
    (kind === 'card' || kind === 'manual') &&
    input.subscription?.status === 'active' &&
    !!current?.modulesManaged &&
    !paidTrial;

  const rows = PLAN_MODULES.map((m): ModuleOverviewRow => {
    const key = m.key;
    const { name, description } = moduleCopy(key, locale);
    const price = sold.find((s) => s.key === key) ?? null;
    const includedIn = plansFor(input.plans, { module: key }).map((p) => p.name);
    const base: ModuleOverviewRow = {
      key,
      name,
      description,
      pageHref: `/${locale}/dashboard/${PAGE_PATH[key]}`,
      status: 'locked',
      monthlyTry: price?.monthlyTry ?? null,
      yearlyTry: price?.yearlyTry ?? null,
      monthlyUsd: price?.monthlyUsd ?? null,
      priceLabel: price ? `${formatAddonPrice(price, locale)}${per}` : null,
      includedIn,
      everyPlan: inEveryPlan(input.plans, { module: key }),
      ...(isMembershipModule(key) ? { membership: true } : {}),
      note: null,
      cta: null,
    };

    let row: ModuleOverviewRow;
    if (kind === 'trial' || kind === 'none') {
      if (key === 'googleReviews') {
        row = {
          ...base,
          status: 'access_gated',
          note: gatedNote(includedIn, locale),
          cta: inContactPlan(key, input) ? meetingCta(locale) : null,
        };
      } else if (isMembershipModule(key)) {
        row = {
          ...base,
          status: kind === 'trial' ? 'trial' : 'locked',
          note: membershipNote(kind === 'trial' ? 'trial' : 'locked', input, prices),
          cta: {
            kind: 'plans',
            label: locale === 'tr' ? 'Modülleri gör' : 'See modules',
            href: `/${locale}/dashboard/modules`,
          },
        };
      } else {
        const route = paidRoute(key, input, prices);
        const way = wayToGetIt(key, includedIn, route, input);
        const cta = buyCta(key, name, route, input);
        row = {
          ...base,
          status: kind === 'trial' ? 'trial' : 'locked',
          note: kind === 'trial' ? trialNote(way, locale) : lockedNote(way, locale),
          // No card route and only Franchise has it: a meeting, not the plan list.
          cta: cta.kind === 'plans' && inContactPlan(key, input) ? meetingCta(locale) : cta,
        };
      }
    } else if (included.has(key)) {
      row = {
        ...base,
        status: 'included',
        note:
          key === 'googleReviews'
            ? locale === 'tr'
              ? "Google'dan yanıt, Google erişimi açıldığında çalışır."
              : 'Replying on Google works once Google opens access.'
            : null,
      };
    } else if (kind === 'card' && addons?.active.includes(key)) {
      const removeHref = kind === 'card' ? addons.removeHrefs[key] : undefined;
      row = {
        ...base,
        status: 'addon',
        note:
          kind === 'card'
            ? locale === 'tr'
              ? 'Kaldırmak yeni bir ödemeyle yeni dönem başlatır; kalan günlerinizin değeri yeni döneme eklenir.'
              : 'Removing it starts a new period with a new payment; the value of your remaining days carries over.'
            : null,
        cta: removeHref
          ? { kind: 'manage', label: locale === 'tr' ? 'Ek modülü kaldırın' : 'Remove add-on', href: removeHref }
          : null,
      };
    } else if (key === 'googleReviews') {
      row = {
        ...base,
        status: 'access_gated',
        note: gatedNote(includedIn, locale),
        cta: inContactPlan(key, input) ? meetingCta(locale) : null,
      };
    } else {
      const offer = kind === 'card' ? addons?.offers.find((o) => o.key === key) : undefined;
      if (offer) {
        const offerPrice = `${formatAddonPrice(offer, locale)}${per}`;
        row = {
          ...base,
          status: paidTrial ? 'trial' : 'available',
          note: paidTrial
            ? paidTrialNote({ addonPrice: formatAddonPrice(offer, locale) }, locale)
            : locale === 'tr'
              ? 'Tüm işletmelerinizde açılır; ödemede paketiniz bu modülle yeni dönem başlatır, kalan günlerinizin değeri yeni döneme eklenir.'
              : 'It turns on for all your businesses; the payment starts a new period of your plan with this module, and the value of your remaining days carries over.',
          cta: { kind: 'buy', label: locale === 'tr' ? `Ekleyin · ${offerPrice}` : `Add · ${offerPrice}`, href: offer.href },
        };
      } else if (kind === 'card' && current?.isActive === false && freeBaseRoute(key, input, prices)) {
        // A plan taken off sale (Başlangıç / Büyüme): its add-ons are not sold any more; Genel sells every module.
        const via = freeBaseRoute(key, input, prices)!;
        const offerPrice = formatAddonPrice(via.addon, locale);
        row = {
          ...base,
          status: paidTrial ? 'trial' : 'not_sold',
          note: paidTrial
            ? paidTrialNote({ addonPrice: offerPrice }, locale)
            : locale === 'tr'
              ? `Paketiniz artık satılmıyor; ${via.plan.name} pakete geçip bu modülü aylık ${offerPrice} ile ekleyebilirsiniz.`
              : `Your plan is no longer sold; switch to ${via.plan.name} and add this module for ${offerPrice}/mo.`,
          cta: {
            kind: 'plans',
            label: locale === 'tr' ? `${via.plan.name} pakete geçin` : `Switch to ${via.plan.name}`,
            href: `/${locale}/pricing`,
          },
        };
      } else {
        // A card owner can move to another plan that has it; a manual package goes through us.
        const biggerPlans =
          kind === 'card' ? plansFor(input.plans, { module: key }).filter((p) => p.id !== current?.id) : [];
        const bigger = biggerPlans.map((p) => p.name);
        // Only Franchise has it: no price to switch to, a meeting instead.
        const meetingOnly = biggerPlans.length > 0 && biggerPlans.every((p) => p.contactSales);
        if (bigger.length > 0) {
          row = {
            ...base,
            status: paidTrial ? 'trial' : 'not_sold',
            note: paidTrial
              ? paidTrialNote({ plans: bigger }, locale)
              : locale === 'tr'
                ? `${joinPlanNames(bigger, 'tr')} ${trPlanWord(bigger.length)} var.`
                : `Included in ${enPlans(bigger)}.`,
            cta: meetingOnly
              ? meetingCta(locale)
              : {
                  kind: 'plans',
                  label: locale === 'tr' ? 'Paketinizi değiştirin' : 'Change plan',
                  href: `/${locale}/dashboard/account?section=billing`,
                },
          };
        } else {
          row = {
            ...base,
            status: paidTrial ? 'trial' : 'not_sold',
            note: paidTrial
              ? paidTrialNote({}, locale)
              : locale === 'tr'
                ? 'Paketinize eklemek için bize yazın.'
                : 'Write to us to add it to your plan.',
            cta: contactCta(name, locale),
          };
        }
      }
    }

    row = asSwitchedOff(asActive(row, input, temporarySwitch), input);

    if (!isOwner) {
      const ownerAdds =
        row.status === 'trial' ||
        row.status === 'locked' ||
        row.status === 'available' ||
        row.status === 'not_sold' ||
        (row.status === 'active' && row.cta != null);
      const note =
        row.status === 'switched_off' && row.note
          ? row.note.replace(SWITCHED_OFF_ASK[locale], OWNER_CAN_ASK[locale])
          : ownerAdds
            ? [row.note, OWNER_CAN_ADD[locale]].filter(Boolean).join(' ')
            : row.note;
      row = { ...row, cta: null, note };
    }
    return row;
  });

  const isTrial = kind === 'trial' || paidTrial;
  const shownTrialEnd = paidTrial ? paidTrialEnd : trialEnd;
  const trialDaysLeft =
    isTrial && shownTrialEnd ? Math.max(0, Math.ceil((shownTrialEnd.getTime() - now.getTime()) / DAY_MS)) : null;
  const planName =
    kind === 'card' || kind === 'manual'
      ? current?.name ?? null
      : isFree
        ? locale === 'tr'
          ? FREE_TIER.nameTr
          : FREE_TIER.nameEn
        : null;

  return {
    role: input.role,
    isTrial,
    trialDaysLeft,
    planName,
    planManagesModules: temporarySwitch,
    rows,
    basket: isOwner ? onlyPickable(overviewBasket(input, kind, (kind === 'trial' && !!trialEnd) || paidTrial), rows) : null,
  };
}

/**
 * Leaves out what a payment would not change: a module already on in every
 * business that nothing will turn off (asActive dropped its button), and one
 * an admin switched off (it has to be turned back on by us, §5.2). A module
 * the owner pays for stays, so it can be dropped.
 */
function onlyPickable(basket: ModuleBasket | null, rows: readonly ModuleOverviewRow[]): ModuleBasket | null {
  if (!basket) return null;
  const items = basket.items.filter((item) => {
    if (basket.held.includes(item.key)) return true;
    const row = rows.find((r) => r.key === item.key);
    return row?.status !== 'switched_off' && !(row?.status === 'active' && !row.cta);
  });
  return items.length > 0 ? { ...basket, items } : null;
}

/**
 * The basket behind the page: Genel for an owner without a package, the
 * owner's own plan while it runs (its add-ons already picked). A manual
 * package, a plan taken off sale or a payment in its grace period has none.
 */
function overviewBasket(input: ModuleOverviewInput, kind: AccountKind, afterTrial: boolean): ModuleBasket | null {
  const shared = {
    rows: input.addonRows,
    ownedBusinesses: input.ownedBusinesses,
    afterTrial,
    review: input.review,
    locale: input.locale,
  };
  if (kind === 'trial' || kind === 'none') {
    const base = input.plans.find((p) => p.freeBase === true && cardBuyable(p));
    return base ? buildModuleBasket({ ...shared, plan: base, running: false }) : null;
  }
  const sub = input.subscription;
  if (kind !== 'card' || sub?.status !== 'active' || input.currentPlan?.isActive === false) return null;
  const plan = input.plans.find((p) => p.id === sub.subscriptionPlanId && cardBuyable(p));
  if (!plan) return null;
  return buildModuleBasket({
    ...shared,
    plan,
    paidExtras: Math.max(0, sub.extraBusinesses ?? 0),
    held: sub.addonModules ?? [],
    cycle: sub.billingCycle === 'yearly' ? 'yearly' : 'monthly',
    running: true,
  });
}

/**
 * What opens a module for the owner, whatever its switch says (admin view):
 * the package, a paid add-on, the trial, or nothing (a switch that is on then
 * was set by hand).
 */
export type ModuleSource = 'plan' | 'addon' | 'trial' | 'none';

export function moduleSource(row: Pick<ModuleOverviewRow, 'status' | 'offFrom'>): ModuleSource {
  const status = row.status === 'switched_off' ? row.offFrom ?? null : row.status;
  if (status === 'included') return 'plan';
  if (status === 'addon') return 'addon';
  if (status === 'trial') return 'trial';
  return 'none';
}
