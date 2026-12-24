/**
 * "Modüller" — every plan module with its status, price and the next step
 * (CLAUDE.md §5.2, §15.2). Pure and client-safe (no Prisma); the server
 * loader is src/lib/module-overview-server.ts, the panel reads it through
 * GET /api/billing/modules (useModuleOverview). Every decision lives here
 * (tests/module-overview.test.ts):
 *
 * - Trial: every module is on except Google review replies; each row says
 *   which plans keep it after the trial.
 * - Free use, ended trial or ended period: the same, status `locked`.
 * - Single modules are not sold (CLAUDE.md §15.2): a row has a price only when
 *   the owner still pays for that module on an older plan (`addon`, the button
 *   removes it). Everything else names the plan that opens it; plans are
 *   chosen and paid for in `basket`, never from a row.
 * - Active card-paid package: in the package → `included`; otherwise
 *   `not_sold`.
 * - Active manual (admin-billed) package: `included`, or `not_sold` + write to us.
 * - Package paid during the trial (User.trialEndsAt still ahead): the package
 *   starts at the trial end, so `isTrial` stays true and the modules outside
 *   it are `trial` ("on until the trial ends; then …").
 * - A membership module (MEMBERSHIP_MODULES: staff hours) comes with every
 *   plan, so it reads like a module all of them include.
 * - Google review management: `access_gated` unless the package includes it;
 *   when only the contact-sales plan (Franchise) has it, the button books a
 *   meeting (no price, CLAUDE.md §15.2).
 * - A module switched on in the owner's businesses although nothing above
 *   opens it (an admin turned it on by hand, a business kept it, …): `active`
 *   ("Kullanılıyor"). On in some of them → the note says a plan turns it on
 *   for the rest. With an active package that manages modules the switch is
 *   temporary (the package is applied again at the next payment or new
 *   business): the note says so.
 * - The opposite: the package, a held add-on or the trial opens the module but
 *   its switch is off in every active business (an admin turned it off):
 *   `switched_off` ("Kapalı"), with `offFrom` and a write-to-us button.
 * - Add-ons are card-only: an admin-billed (manual) subscription never shows
 *   `addon` (src/lib/plan-modules.ts gives it the plan's modules only).
 * - Team members and viewers see the same statuses without buttons.
 * - `basket` (src/lib/module-basket.ts): the plans an owner can pay for by
 *   card here, with the one that fits marked; null when there is none.
 */
import {
  MEMBERSHIP_MODULES,
  PLAN_MODULES,
  normalizeModuleKeys,
  type PlanModuleKey,
} from '@/lib/plan-modules-catalog';
import { addonOffersForPlan, type ModuleAddonRow } from '@/lib/module-addons';
import { buildAddonsPayload } from '@/lib/billing/addon-offers';
import { buildModuleBasket, type BasketPlan, type ModuleBasket } from '@/lib/module-basket';
import { contactSalesPlan, formatMonthlyPrice, inEveryPlan, joinPlanNames, plansByPrice, plansFor } from '@/lib/plan-offer';
import { SUPPORT_EMAIL } from '@/lib/company-constants';
import { FREE_PLAN, FREE_TIER } from '@/lib/free-tier';
import { FRANCHISE_CONTACT_PATH } from '@/lib/plan-catalog';

export type ModuleRowStatus =
  | 'included'
  | 'addon'
  | 'trial'
  | 'active'
  | 'switched_off'
  | 'locked'
  | 'not_sold'
  | 'access_gated';

export interface ModuleOverviewCta {
  label: string;
  href: string;
  kind: 'contact' | 'manage';
}

export interface ModuleOverviewRow {
  key: PlanModuleKey;
  name: string;
  description: string;
  pageHref: string | null;
  status: ModuleRowStatus;
  /** "₺299/ay" / "$6/mo" for a module the owner pays for on its own (`addon`); null everywhere else. */
  priceLabel: string | null;
  /** Plans that open the module (tier order); Franchise only when no priced plan has it. */
  includedIn: string[];
  /** Every plan on sale includes it (menu, surveys, staff hours). */
  everyPlan?: boolean;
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

/**
 * Where the account stands: on the trial, on free use, paying by card, a card
 * payment that failed (grace period), billed by us, or with nothing running.
 */
export type ModuleOverviewAccount = 'trial' | 'free' | 'card' | 'past_due' | 'contract' | 'none';

export interface ModuleOverview {
  role: ModuleOverviewRole;
  account: ModuleOverviewAccount;
  /** The trial still runs, also when a package is already paid for. */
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
  /** The plans the owner can choose and pay for here; null when nothing is sold by card. */
  basket?: ModuleBasket | null;
  /** No plan with a price covers the owner's businesses: the Franchise meeting. */
  needsMeeting?: boolean;
}

/** An active plan as the panel sees it (PublicPlan fields the decisions need). */
export type OverviewPlan = BasketPlan;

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
    priceTry: number;
    moduleKeys: readonly string[];
    modulesManaged: boolean;
    paymentProvider: string | null;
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
  /** Modules the owner really uses (src/lib/module-usage.ts): which plan the basket suggests. */
  usedModules?: readonly string[];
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

/** The plans to name for a module: the ones with a price, Franchise only when nothing else has it. */
function planNamesFor(key: PlanModuleKey, plans: readonly OverviewPlan[]): string[] {
  const withModule = plansFor(plans, { module: key });
  const priced = withModule.filter((p) => !p.contactSales);
  return (priced.length > 0 ? priced : withModule).map((p) => p.name);
}

const GOOGLE_GATED: Record<Locale, string> = {
  tr: 'Google erişimi açıldığında kullanılır.',
  en: 'Works once Google opens access.',
};

/** What keeps the module on after the trial / opens it on free use. */
function planNote(kind: 'trial' | 'locked', key: PlanModuleKey, input: ModuleOverviewInput): string {
  const { locale } = input;
  const trial = kind === 'trial';
  if (inEveryPlan(input.plans, { module: key })) {
    if (locale === 'tr') return trial ? 'Deneme bitince paketlerin hepsinde açık kalır.' : 'Paketlerin hepsinde var.';
    return trial ? 'After the trial it stays on in every plan.' : 'Included in every plan.';
  }
  const names = planNamesFor(key, input.plans);
  if (names.length === 0) {
    if (locale === 'tr') return trial ? 'Deneme bitince kapanır.' : 'Şu an satışta değil.';
    return trial ? 'It turns off when the trial ends.' : 'It is not on sale right now.';
  }
  if (locale === 'tr') {
    const inPlans = `${joinPlanNames(names, 'tr')} ${trPlanWord(names.length)}`;
    return trial ? `Deneme bitince ${inPlans} açık kalır.` : `${inPlans} var.`;
  }
  return trial ? `After the trial it stays on in ${enPlans(names)}.` : `Included in ${enPlans(names)}.`;
}

/** The contact-sales plan (Franchise) has no price: a meeting instead. */
function meetingCta(locale: Locale): ModuleOverviewCta {
  return {
    kind: 'contact',
    label: locale === 'tr' ? 'Görüşme planla' : 'Book a meeting',
    href: `/${locale}${FRANCHISE_CONTACT_PATH}`,
  };
}

/** True when only a contact-sales plan (Franchise) opens the module for the owner's businesses. */
function inContactPlan(key: PlanModuleKey, input: ModuleOverviewInput): boolean {
  const matching = plansFor(input.plans, { module: key, minBusinesses: Math.max(1, input.ownedBusinesses) });
  return matching.length > 0 && matching.every((p) => p.contactSales) && matching.some((p) => p.id !== input.currentPlan?.id);
}

function contactCta(name: string, locale: Locale): ModuleOverviewCta {
  const subject = encodeURIComponent(locale === 'tr' ? `Modül talebi: ${name}` : `Module request: ${name}`);
  return {
    kind: 'contact',
    label: locale === 'tr' ? 'Bize yazın' : 'Write to us',
    href: `mailto:${SUPPORT_EMAIL}?subject=${subject}`,
  };
}

/** A module outside the package of an owner who paid during the trial: on until the trial ends, then a plan that has it. */
function paidTrialNote(names: readonly string[], locale: Locale): string {
  if (locale === 'tr') {
    return names.length > 0
      ? `Deneme sonuna kadar açık; sonra ${joinPlanNames(names, 'tr')} ${trPlanWord(names.length)} var.`
      : 'Deneme sonuna kadar açık; sonra paketinize eklemek için bize yazın.';
  }
  return names.length > 0
    ? `On until the trial ends; after that it is included in ${enPlans(names)}.`
    : 'On until the trial ends; after that, write to us to add it to your plan.';
}

/** Statuses a switch that is already on overrides: nothing here opens the module. */
const SWITCH_OVERRIDES = new Set<ModuleRowStatus>(['locked', 'not_sold', 'access_gated']);

/**
 * The module is switched on in the owner's businesses although nothing in the
 * plan opens it: `active` ("Kullanılıyor").
 */
function asActive(row: ModuleOverviewRow, input: ModuleOverviewInput, temporary: boolean): ModuleOverviewRow {
  const coverage = input.switchCoverage;
  const total = coverage?.total ?? 0;
  const on = Math.min(coverage?.on[row.key] ?? 0, total);
  if (on <= 0 || !SWITCH_OVERRIDES.has(row.status)) return row;
  const all = on >= total;
  // A managed package rewrites the switches at the next payment, except pinned ones.
  if (temporary && (coverage?.pinnedOn?.[row.key] ?? 0) >= on) temporary = false;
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
  // No button of its own: a plan the owner can choose opens it.
  if (!all && !row.cta) {
    parts.push(
      isTr ? 'İçinde olduğu paketi seçince bütün işletmelerinizde açılır.' : 'A plan that has it turns it on for all your businesses.',
    );
  }
  return {
    ...row,
    status: 'active',
    activeIn: { on, total },
    note: parts.length > 0 ? parts.join(' ') : null,
    // Nothing to ask for while it is on everywhere and stays on.
    cta: all && !temporary ? null : row.cta,
  };
}

/** Rows that open the module; a switch that is off in every active business contradicts them. */
const OPENING = new Set<ModuleRowStatus>(['included', 'addon', 'trial']);

/**
 * The package, a held add-on or the trial opens the module, but an admin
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

const OWNER_CHOOSES: Record<Locale, string> = {
  tr: 'Paketi işletme sahibi seçer.',
  en: 'The business owner chooses the plan.',
};

export function buildModuleOverview(input: ModuleOverviewInput): ModuleOverview {
  const { locale } = input;
  const now = input.now ?? new Date();
  const { kind, trialEnd, isFree } = accountKind(input, now);
  const isOwner = input.role === 'owner';

  // Paid package: what it includes and which add-ons it holds.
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

  // What the owner pays for each held add-on (empty for a manual package).
  const heldPrices = new Map(
    addonOffersForPlan(kind === 'card' ? current : null, input.addonRows, addons?.active).map((o) => [o.key, o]),
  );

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
    const base: ModuleOverviewRow = {
      key,
      name,
      description,
      pageHref: `/${locale}/dashboard/${PAGE_PATH[key]}`,
      status: 'locked',
      priceLabel: null,
      includedIn: planNamesFor(key, input.plans),
      everyPlan: inEveryPlan(input.plans, { module: key }),
      note: null,
      cta: null,
    };

    let row: ModuleOverviewRow;
    if (kind === 'trial' || kind === 'none') {
      if (key === 'googleReviews') {
        row = {
          ...base,
          status: 'access_gated',
          note: GOOGLE_GATED[locale],
          cta: inContactPlan(key, input) ? meetingCta(locale) : null,
        };
      } else {
        row = {
          ...base,
          status: kind === 'trial' ? 'trial' : 'locked',
          note: planNote(kind === 'trial' ? 'trial' : 'locked', key, input),
          cta: inContactPlan(key, input) ? meetingCta(locale) : null,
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
      const removeHref = addons.removeHrefs[key];
      const held = heldPrices.get(key);
      row = {
        ...base,
        status: 'addon',
        priceLabel: held ? `${formatMonthlyPrice(held, locale)}${perMonth(locale)}` : null,
        note: removeHref
          ? locale === 'tr'
            ? 'Kaldırmak yeni dönem başlatır; kalan günlerinizin değeri ona eklenir.'
            : 'Removing it starts a new period; the value of your remaining days carries over.'
          : null,
        cta: removeHref
          ? { kind: 'manage', label: locale === 'tr' ? 'Ek modülü kaldırın' : 'Remove add-on', href: removeHref }
          : null,
      };
    } else if (key === 'googleReviews') {
      row = {
        ...base,
        status: 'access_gated',
        note: GOOGLE_GATED[locale],
        cta: inContactPlan(key, input) ? meetingCta(locale) : null,
      };
    } else {
      // A card owner moves to a plan that has it; a manual package goes through us.
      const names = kind === 'card' ? planNamesFor(key, input.plans) : [];
      row = {
        ...base,
        status: paidTrial ? 'trial' : 'not_sold',
        note: paidTrial
          ? paidTrialNote(names, locale)
          : names.length > 0
            ? planNote('locked', key, input)
            : locale === 'tr'
              ? 'Paketinize eklemek için bize yazın.'
              : 'Write to us to add it to your plan.',
        cta: names.length === 0 ? contactCta(name, locale) : inContactPlan(key, input) ? meetingCta(locale) : null,
      };
    }

    row = asSwitchedOff(asActive(row, input, temporarySwitch), input);

    if (!isOwner) {
      const ownerPays =
        row.status === 'trial' ||
        row.status === 'locked' ||
        row.status === 'not_sold' ||
        (row.activeIn != null && row.activeIn.on < row.activeIn.total);
      const note =
        row.status === 'switched_off' && row.note
          ? row.note.replace(SWITCHED_OFF_ASK[locale], OWNER_CAN_ASK[locale])
          : ownerPays
            ? [row.note, OWNER_CHOOSES[locale]].filter(Boolean).join(' ')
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

  const basket = isOwner ? overviewBasket(input, kind, (kind === 'trial' && !!trialEnd) || paidTrial) : null;
  const owned = Math.max(1, input.ownedBusinesses);

  return {
    role: input.role,
    account:
      kind === 'manual'
        ? 'contract'
        : kind === 'card'
          ? input.subscription?.status === 'past_due'
            ? 'past_due'
            : 'card'
          : kind === 'none' && isFree
            ? 'free'
            : kind,
    isTrial,
    trialDaysLeft,
    planName,
    planManagesModules: temporarySwitch,
    rows,
    basket,
    needsMeeting:
      isOwner &&
      !basket &&
      (kind === 'trial' || kind === 'none') &&
      !!contactSalesPlan(input.plans) &&
      plansByPrice(input.plans, { minBusinesses: owned }).length === 0,
  };
}

/**
 * The plans behind the page's payment card: for an owner without a package and
 * for one with a running card package (their own plan among them while it is on
 * sale). A manual package or a payment in its grace period has none.
 */
function overviewBasket(input: ModuleOverviewInput, kind: AccountKind, afterTrial: boolean): ModuleBasket | null {
  const sub = input.subscription;
  const running = kind === 'card' && sub?.status === 'active';
  if (kind === 'manual' || (kind === 'card' && !running)) return null;
  const { on, pinnedOn } = input.switchCoverage ?? { on: {} };
  return buildModuleBasket({
    plans: input.plans,
    ownedBusinesses: input.ownedBusinesses,
    // A switch an admin pinned on stays on whatever plan is paid for (§5.2).
    modulesOn: PLAN_MODULES.filter((m) => (on[m.key] ?? 0) > (pinnedOn?.[m.key] ?? 0)).map((m) => m.key),
    // A module bought on its own is one the owner uses.
    usedModules: [...(input.usedModules ?? []), ...(running ? sub.addonModules ?? [] : [])],
    ...(running
      ? {
          paidExtras: Math.max(0, sub.extraBusinesses ?? 0),
          currentPlanId: sub.subscriptionPlanId,
          cycle: sub.billingCycle === 'yearly' ? ('yearly' as const) : ('monthly' as const),
        }
      : {}),
    running,
    afterTrial,
    review: input.review,
    locale: input.locale,
  });
}

/**
 * What opens a module for the owner, whatever its switch says (admin view):
 * the package, a held add-on, the trial, or nothing (a switch that is on then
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
