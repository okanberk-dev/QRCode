'use client';

import { useEffect, useState } from 'react';
import { paymentResultMessage } from '@/lib/billing/payment-result-copy';
import { lostModulesLine, planFit, type WorkspaceUsage } from '@/lib/billing/owner-plan-view';
import type { RenewalNoticeData } from '@/lib/billing/card-types';
import { Check, Download, FileText, Loader2, Minus, Receipt } from 'lucide-react';
import SavedCardPanel from '@/components/dashboard/billing/SavedCardPanel';
import RenewalNotice from '@/components/dashboard/billing/RenewalNotice';
import { billingText } from '@/components/dashboard/billing/billing-copy';
import { AlertBanner, Badge, Eyebrow, Modal } from '@/components/ui';
import type { BadgeKind } from '@/components/ui/Badge';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import type { ExtraBusinessOffer, PublicPlan } from '@/lib/subscription-plans';
import { FRANCHISE_CONTACT_PATH, businessCountLabel } from '@/lib/plan-catalog';
import { PLAN_LABELS } from '@/lib/constants';
import { FREE_TIER } from '@/lib/free-tier';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import {
  canAddExtraBusiness,
  checkoutTryWithExtras,
  isPerBusinessOffer,
  pickerExtras,
  planExtrasCopy,
} from '@/components/dashboard/billing/plan-extras';
import {
  EMPTY_ADDONS,
  billingAddonsCopy,
  carriedAddons,
  carriedAddonsTry,
  readSummaryAddons,
} from '@/components/dashboard/billing/billing-addons';
import ModuleAddonsPanel from '@/components/dashboard/billing/ModuleAddonsPanel';
import { paynkolayCheckoutHref } from '@/lib/billing/checkout-href';
import { moduleName } from '@/lib/module-addon-copy';

/** Workspace counts the caller already has (no extra fetch here). */
export interface BillingUsageCounts {
  restaurantCount: number;
  teamCount: number;
}

interface BillingReadOnlyCardProps {
  isTr: boolean;
  /**
   * Optional "Kullanım" row: businesses (against the plan's cap) + team
   * members. Omitted → the row is not rendered.
   */
  usage?: BillingUsageCounts;
}

interface BillingSummary {
  plan: string;
  planLabel: string;
  status: string;
  trialDaysLeft: number | null;
  renewsAt: string | null;
  quota: { used: number; limit: number };
  /** Workspace counts: business cap + what a smaller plan would turn off. */
  usage?: WorkspaceUsage;
  paymentMethod: { brand: string; last4: string } | null;
  amount: number | null;
  /** §15.2 canonical billing — yıllık toplam (tier'a bağlı subscription'da). */
  yearlyTotal?: number | null;
  currency: string | null;
  billingCycle: string | null;
  subscriptionPlanId?: string | null;
  tier?: {
    id: string;
    name: string | null;
    isFeatured: boolean;
    /** null = no business cap. */
    maxBusinesses?: number | null;
    moduleKeys?: string[];
    /** Extra-business add-on of the plan (CLAUDE.md §15.2); null = none. */
    extraBusiness?: ExtraBusinessOffer | null;
    /** Contact-sales plan (Franchise): price agreed in a meeting, billed by an admin. */
    contactSales?: boolean;
  } | null;
  /** Extra businesses paid for on top of the plan (0 on the free plan). */
  extraBusinesses?: number;
  /**
   * Add-on modules (CLAUDE.md §5.2, §15.2): active ones, offers with checkout
   * links and "drop this one" links; read through readSummaryAddons.
   */
  addons?: unknown;
  /** Free plan limits; null on other plans (status 'free'). */
  free?: { maxBusinesses: number } | null;
  /** Module keys switched on in the businesses in use (an admin can turn one on by hand). */
  modulesOn?: string[];
  /** Modules an admin pinned on in every business where they are on: no plan turns them off. */
  modulesPinned?: string[];
  /** §44 self-service provider signals — null/'manual' = manual admin flow.
   *  'paynkolay' = owner paid a period by card (no auto-renewal).
   *  Stage 149 §38.229 — eski 'iyzico' enum slot kaldırıldı (provider iptal). */
  source?: string | null;
  cancelAtPeriodEnd?: boolean;
  /** Saved cards on (PAYNKOLAY_CARD_STORAGE + binding + keys): the card panel replaces the legacy caption. */
  cardStorage?: boolean;
  /** The viewer is the workspace owner (team members never see card details, D9). */
  viewerIsOwner?: boolean;
  autoRenew?: boolean;
  /** The open renewal of the current period (reminder mode), for the banner. */
  renewal?: RenewalNoticeData | null;
  billingAddress: {
    companyName: string | null;
    taxNumber: string | null;
    address: string | null;
    city: string | null;
  } | null;
}

interface Invoice {
  id: string;
  invoiceNumber?: string | null;
  date: string;
  amount: number;
  status: 'paid' | 'pending' | 'failed' | 'refunded';
  url?: string;
  currency?: string;
  description?: string | null;
}

const STATUS_LABELS_TR: Record<Invoice['status'], string> = {
  paid: 'Ödendi',
  pending: 'Bekliyor',
  failed: 'Başarısız',
  refunded: 'İade',
};
const STATUS_LABELS_EN: Record<Invoice['status'], string> = {
  paid: 'Paid',
  pending: 'Pending',
  failed: 'Failed',
  refunded: 'Refunded',
};

const STATUS_KIND: Record<Invoice['status'], 'lime' | 'ghost' | 'danger' | 'info'> = {
  paid: 'lime',
  pending: 'ghost',
  failed: 'danger',
  refunded: 'info',
};

function formatCurrency(amount: number, currency: string | null, locale: 'tr' | 'en') {
  // §38.225 Stage 145 — USD-only fiyatlandırma. Mevcut TRY subscription'lar
  // (legacy) tutarlarını korumaya devam eder; yeni hesaplar USD ile gelir.
  const cur = currency || 'USD';
  try {
    return new Intl.NumberFormat(locale === 'tr' ? 'tr-TR' : 'en-US', {
      style: 'currency',
      currency: cur,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${cur} ${amount.toFixed(0)}`;
  }
}

/**
 * Owner panel "Plan ve faturalama" card: current plan (white Pano card) +
 * payment method + billing address + usage + invoice table.
 *
 * Card payments go through PayNKolay (§44): one payment buys one period and
 * the owner extends from this card; admin-managed plans stay manual (§44.5).
 *
 * Free plan and extra businesses (CLAUDE.md §15.2): status 'free' shows what
 * the free plan covers and what is off, with "Paket seç". Every checkout link
 * for the plan the owner pays for carries `&extra=<paid extras>`; the picker
 * adds the extras a plan needs for the owner's businesses; "Ek işletme ekle"
 * buys one more extra (a new period, unused days carried over).
 *
 * Add-on modules (CLAUDE.md §5.2, §15.2): every checkout link also carries the
 * add-ons the owner pays for (paynkolayCheckoutHref `modules`), so extending
 * never drops one; the "Ek modüller" card lists them and the modules the
 * owner can add (summary `addons.offers`).
 */
export default function BillingReadOnlyCard({ isTr, usage }: BillingReadOnlyCardProps) {
  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // The summary's planLabel follows the user's saved language, not the page
  // URL — resolve the legacy plan bucket label for the language on screen.
  // Free plan (CLAUDE.md §15.2): an ended trial or card period moved the owner
  // to it; a stale subscription row may still name the old paid plan.
  const isFree = summary?.status === 'free';
  const modulesOn = new Set(Array.isArray(summary?.modulesOn) ? summary.modulesOn : []);
  const planName = summary
    ? isFree
      ? (isTr ? FREE_TIER.nameTr : FREE_TIER.nameEn)
      : (summary.tier?.name ?? PLAN_LABELS[summary.plan]?.[isTr ? 'tr' : 'en'] ?? summary.planLabel)
    : isTr ? 'Deneme' : 'Trial';
  const [notice, setNotice] = useState<{ kind: 'success' | 'danger'; message: string } | null>(null);
  const paidByCard = !isFree && summary?.source === 'paynkolay';
  const locale = isTr ? 'tr' : 'en';
  const extrasCopy = planExtrasCopy(locale);
  const currentExtras = isFree ? 0 : Math.max(0, summary?.extraBusinesses ?? 0);
  // Add-on modules on top of the package (none on the free plan).
  const addons = isFree || !summary ? EMPTY_ADDONS : readSummaryAddons(summary.addons);
  const currentAddons = addons.active;
  const addonsCopy = billingAddonsCopy(locale);
  const cardStorage = summary?.cardStorage === true;
  // A card subscription that can be renewed or have its card replaced on the review page.
  const renewable =
    cardStorage &&
    paidByCard &&
    summary?.tier?.contactSales !== true &&
    (summary?.status === 'active' || summary?.status === 'past_due');
  const needsPayment =
    renewable &&
    (summary?.status === 'past_due' ||
      summary?.renewal?.state === 'retry_wait' ||
      summary?.renewal?.state === 'needs_action' ||
      summary?.renewal?.state === 'manual_review');
  const [pickerCycle, setPickerCycle] = useState<'monthly' | 'yearly'>('monthly');

  // Result of a PayNKolay payment: the return route sends the owner back
  // with `?payment=<status>` (CLAUDE.md §44). Shown once, then dropped from
  // the URL so a reload does not repeat it.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('payment');
    if (!status) return;
    const m = paymentResultMessage(status, isTr ? 'tr' : 'en');
    if (m) setNotice(m);
    params.delete('payment');
    const qs = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
  }, [isTr]);

  // §44 Stage 148 (§38.228) — Owner-side plan picker modal for self-service
  // plan choice. Opened by "Paketi yükselt" / "Paketi değiştir". Fetches the
  // public plan catalog (/api/plans) lazily on open so the card mount stays
  // cheap. Each card-payable tier opens the PayNKolay checkout.
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerPlans, setPickerPlans] = useState<PublicPlan[] | null>(null);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [sumRes, invRes] = await Promise.all([
          fetch('/api/billing/summary'),
          fetch('/api/billing/invoices'),
        ]);
        if (cancelled) return;
        if (sumRes.ok) {
          setSummary(await sumRes.json());
        } else {
          throw new Error('summary_failed');
        }
        if (invRes.ok) {
          const data = await invRes.json();
          setInvoices((data.data as Invoice[]) ?? []);
        }
      } catch {
        if (!cancelled) {
          setError(isTr ? 'Faturalandırma bilgileri yüklenemedi.' : 'Could not load billing info.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [isTr]);

  useEffect(() => {
    if (!notice || notice.kind !== 'success') return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);


  // §44 Stage 148 — open plan picker modal + lazy-load /api/plans.
  // Cache plans across re-opens (DB değişikliği nadir, owner aynı modal'ı
  // birkaç kez açabilir). 10s fresh + 60s SWR header (/api/plans, §38.219)
  // browser cache'inde zaten korunuyor; bu state mount-scope cache.
  const handleOpenPicker = async () => {
    setPickerCycle(summary?.billingCycle === 'yearly' ? 'yearly' : 'monthly');
    setPickerOpen(true);
    if (pickerPlans !== null || pickerLoading) return;
    setPickerLoading(true);
    setPickerError(null);
    try {
      const localeParam = isTr ? 'tr' : 'en';
      const res = await fetch(`/api/plans?locale=${localeParam}`);
      if (!res.ok) throw new Error('plans_failed');
      const json = (await res.json()) as { data?: PublicPlan[] };
      setPickerPlans(json.data ?? []);
    } catch {
      setPickerError(isTr ? 'Paketler yüklenemedi.' : 'Plans could not load.');
    } finally {
      setPickerLoading(false);
    }
  };

  const dateFormat = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString(isTr ? 'tr-TR' : 'en-US', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: resolveDisplayTimeZone(),
      });
    } catch {
      return iso;
    }
  };

  if (loading) {
    // Shape-matching skeleton: plan hero + payment/address column + invoices.
    return (
      <section id="billing" className="space-y-4 scroll-mt-20" aria-busy="true">
        <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-3.5">
          <div className="bz-card p-5 sm:p-6 space-y-3">
            <SkBox className="h-3 w-24" />
            <SkBox className="h-9 w-40" />
            <SkBox className="h-5 w-32 rounded-full" />
            <div className="flex gap-2 pt-5">
              <SkBox className="h-11 w-32 rounded-full sm:h-9" />
              <SkBox className="h-11 w-32 rounded-full sm:h-9" />
            </div>
          </div>
          <div className="flex flex-col gap-3.5">
            {/* Same shape as SavedCardPanel (card + meta line + actions), so nothing below jumps on load. */}
            <div className="bz-card p-5">
              <SkBox className="h-3 w-28" />
              <SkBox className="mt-3 aspect-[1.586/1] w-full max-w-[340px] rounded-[14px]" />
              <SkBox className="mt-3 h-3 w-56 max-w-full" />
              <SkBox className="mt-4 h-11 w-32 rounded-full sm:h-8" />
              <div className="mt-3 min-h-[18px]" />
            </div>
            <div className="bz-card p-5 space-y-3">
              <SkBox className="h-3 w-24" />
              <SkBox className="h-4 w-44 max-w-full" />
            </div>
          </div>
        </div>
        <div className="bz-card p-5 space-y-3">
          <SkBox className="h-4 w-24" />
          <SkBox className="h-10 w-full" />
        </div>
      </section>
    );
  }

  const intLocale = isTr ? 'tr-TR' : 'en-US';
  const businessCount = summary?.usage?.businessCount ?? usage?.restaurantCount ?? 0;
  // Business cap: on the free plan the businesses the owner kept (at least one), or the plan plus the extras paid for.
  const businessLimit = isFree
    ? Math.max(summary?.free?.maxBusinesses ?? FREE_TIER.maxBusinesses, businessCount)
    : summary?.tier?.maxBusinesses != null
      ? summary.tier.maxBusinesses + currentExtras
      : null;
  const usageItems: Array<{ label: string; used: number; limit: number | null }> = usage
    ? [
        { label: billingText('usage.businesses', locale), used: businessCount, limit: businessLimit },
        { label: billingText('usage.team', locale), used: usage.teamCount, limit: null },
      ]
    : [];
  // Workspace counts for the picker; an older summary without `usage` still
  // blocks too-small plans from the business count the page knows.
  const workspaceUsage: WorkspaceUsage | null =
    summary?.usage ?? (usage ? { businessCount, loyaltyMembers: 0, publishedMenus: 0, activeSurveys: 0 } : null);

  const isTrial = summary?.status === 'trial' || summary?.plan === 'trial';
  const status = summary?.status ?? 'active';
  // Franchise (contact sales, CLAUDE.md §15.2): renewed through a meeting, not by card.
  const onContactPlan = !isFree && summary?.tier?.contactSales === true;
  const statusBadge: { kind: BadgeKind; label: string } = isTrial
    ? {
        kind: (summary?.trialDaysLeft ?? 0) <= 3 ? 'warn' : 'lime',
        label:
          summary?.trialDaysLeft == null
            ? (isTr ? 'Deneme' : 'Trial')
            : summary.trialDaysLeft <= 0
              ? billingText('hero.trialToday', locale)
              : summary.trialDaysLeft === 1
                ? billingText('hero.trialOneDay', locale)
                : billingText('hero.trialDays', locale, { days: summary.trialDaysLeft }),
      }
    : isFree
      ? { kind: 'ok', label: extrasCopy.statusFree }
    : status === 'past_due'
      ? { kind: 'warn', label: billingText('hero.statusPastDue', locale) }
      : status === 'canceled'
        ? { kind: 'danger', label: billingText('hero.statusCanceled', locale) }
        : status === 'expired'
          ? { kind: 'danger', label: billingText('hero.statusExpired', locale) }
          : { kind: 'ok', label: billingText('hero.statusActive', locale) };

  // Same plan + cycle (+ the extra businesses and add-on modules paid for) as
  // today: "Süreyi uzat" goes straight to the checkout (§15.2).
  const checkoutHref = (planId: string, cycle: 'monthly' | 'yearly', extras = 0, modules: readonly string[] = []) =>
    paynkolayCheckoutHref({ planId, cycle, locale, extra: extras, modules, review: cardStorage });
  const currentCycle =
    summary?.billingCycle === 'monthly' || summary?.billingCycle === 'yearly' ? summary.billingCycle : null;
  // Franchise is billed by an admin: no card renewal or add-business link.
  const extendHref =
    !onContactPlan && paidByCard && summary?.subscriptionPlanId && currentCycle && status === 'active'
      ? checkoutHref(summary.subscriptionPlanId, currentCycle, currentExtras, currentAddons)
      : null;
  // One more extra business on the plan the owner pays for by card: a new
  // period starts and the unused days of this one carry over (§15.2).
  const addBusinessHref =
    extendHref && summary?.subscriptionPlanId && currentCycle && canAddExtraBusiness(summary.tier?.extraBusiness, currentExtras)
      ? checkoutHref(summary.subscriptionPlanId, currentCycle, currentExtras + 1, currentAddons)
      : null;

  // Pre-contract information next to every pay button (Mesafeli Sözleşmeler
  // Yönetmeliği), same wording as the pricing page.
  const preInfo = (
    <p className="text-[12px] leading-[1.5] text-[#737373]">
      {billingText('picker.preInfoBefore', locale)}
      <a href={`/${locale}/mesafeli-hizmet-sozlesmesi`} target="_blank" rel="noopener noreferrer" className="text-pn-ink underline underline-offset-2">
        {billingText('picker.preInfoContract', locale)}
      </a>
      {billingText('picker.preInfoMiddle', locale)}
      <a href={`/${locale}/iade-iptal-politikasi`} target="_blank" rel="noopener noreferrer" className="text-pn-ink underline underline-offset-2">
        {billingText('picker.preInfoRefund', locale)}
      </a>
      {billingText('picker.preInfoAfter', locale)}
    </p>
  );

  // The settings section above already titles this block ("Plan ve
  // faturalama"), so the old in-card eyebrow + title + "contact us" caption
  // (which contradicted the self-service upgrade button) are gone.
  return (
    <section id="billing" className="space-y-4 scroll-mt-20">
      {error && (
        <AlertBanner kind="danger" onDismiss={() => setError(null)}>
          {error}
        </AlertBanner>
      )}
      {notice && (
        <AlertBanner
          kind={notice.kind === 'success' ? 'success' : 'danger'}
          onDismiss={() => setNotice(null)}
        >
          {notice.message}
        </AlertBanner>
      )}

      {cardStorage && summary?.viewerIsOwner ? (
        <RenewalNotice
          locale={locale}
          renewal={summary.renewal ?? null}
          status={summary.status ?? null}
          renewsAt={summary.renewsAt}
          canRenew={renewable}
          now={new Date()}
        />
      ) : null}

      {/* ─── Top row: Plan hero + Payment method ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-3.5">
        {/* Plan hero — white Pano card (DASHBOARD_DESIGN.md: no dark hero). */}
        <div className="bz-card p-5 sm:p-6">
          <p className="text-[13px] text-[#737373]">{billingText('hero.currentPlan', locale)}</p>
          <h3 className="bz-h-tight-2 mt-1.5 text-[32px] sm:text-[36px] text-pn-ink">{planName}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Badge kind={statusBadge.kind}>{statusBadge.label}</Badge>
            {currentExtras > 0 && !isTrial ? (
              <Badge kind="ghost">
                {summary?.tier?.maxBusinesses != null
                  ? extrasCopy.businessesBadge(summary.tier.maxBusinesses + currentExtras)
                  : extrasCopy.extrasBadge(currentExtras)}
              </Badge>
            ) : null}
            {onContactPlan && !isTrial ? <Badge kind="ghost">{extrasCopy.contactCurrent(planName)}</Badge> : null}
          </div>
          {currentAddons.length > 0 && !isTrial ? (
            <p className="mt-2 text-[13px] leading-[1.5] text-[#525252]">
              {addonsCopy.heroLine(currentAddons.map((k) => moduleName(k, locale)).join(', '))}
            </p>
          ) : null}

          {/* Free plan (§15.2): what it covers and what is off until a plan is chosen. */}
          {isFree ? (
            <div className="mt-4 space-y-3">
              <p className="text-[13px] leading-[1.5] text-[#525252]">
                {extrasCopy.freeLead(!modulesOn.has('externalPlatforms'))}
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-[16px] bg-pn-canvas p-3.5">
                  <p className="text-[12px] font-medium text-pn-ink">{extrasCopy.freeIncluded}</p>
                  <ul className="mt-2 space-y-1.5">
                    {(isTr ? FREE_TIER.featuresTr : FREE_TIER.featuresEn).map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-[12px] leading-[1.45] text-pn-ink">
                        <Check size={11} strokeWidth={2.5} className="mt-0.5 shrink-0 text-pn-ink" aria-hidden />
                        {feat}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-[16px] bg-pn-canvas p-3.5">
                  <p className="text-[12px] font-medium text-pn-ink">{extrasCopy.freeOff}</p>
                  <ul className="mt-2 space-y-1.5">
                    {extrasCopy.freeOffModules.map(({ key, label }) =>
                      modulesOn.has(key) ? (
                        // Already switched on in a business: not something to add.
                        <li key={key} className="flex items-start gap-2 text-[12px] leading-[1.45] text-pn-ink">
                          <Check size={11} strokeWidth={2.5} className="mt-0.5 shrink-0 text-pn-ink" aria-hidden />
                          <span>
                            {label} <span className="text-[#737373]">· {extrasCopy.freeOn}</span>
                          </span>
                        </li>
                      ) : (
                        <li key={key} className="flex items-start gap-2 text-[12px] leading-[1.45] text-[#525252]">
                          <Minus size={11} strokeWidth={2.5} className="mt-0.5 shrink-0 text-[#A3A3A3]" aria-hidden />
                          {label}
                        </li>
                      ),
                    )}
                  </ul>
                </div>
              </div>
            </div>
          ) : null}

          {/* §15.2 canonical amount — yearly cycle shows the yearly total +
              the monthly equivalent; an admin override shows the cycle it
              belongs to. */}
          {summary?.amount != null && !isTrial && !isFree ? (
            <div className="mt-4">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="bz-h-tight-2 text-[28px] sm:text-[32px] text-pn-ink">
                  {formatCurrency(summary.amount, summary.currency, locale)}
                </span>
                <span className="text-[13px] text-[#737373]">
                  {summary.billingCycle === 'yearly'
                    ? billingText('price.perYear', locale)
                    : summary.billingCycle === 'monthly'
                      ? billingText('price.perMonth', locale)
                      : ''}
                </span>
              </div>
              {summary.billingCycle === 'yearly' && summary.yearlyTotal != null ? (
                <div className="mt-1 text-[12px] text-[#737373]">
                  ≈ {formatCurrency(Math.round(summary.yearlyTotal / 12), summary.currency, locale)}{' '}
                  {billingText('price.perMonth', locale)}
                </div>
              ) : null}
            </div>
          ) : null}

          {isFree ? null : (
            <p className="mt-4 text-[13px] text-[#525252]">
              {isTrial
                ? billingText('hero.trialPick', locale)
                : summary?.renewsAt
                  ? billingText(paidByCard ? 'hero.periodEnd' : 'hero.nextBill', locale, { date: dateFormat(summary.renewsAt) })
                  : billingText('hero.noRenewal', locale)}
            </p>
          )}

          {/* Only the owner pays (checkout refuses team members: owner_only). */}
          {summary?.viewerIsOwner === false ? null : (
          <>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {/* §44 PayNKolay: each payment buys one period; there is no
                automatic charge, so a card subscriber extends from here. */}
            {needsPayment ? (
              <a href={`/billing/${locale}/checkout?intent=renew`} className="bz-btn-primary inline-flex items-center">
                {billingText('hero.payNow', locale)}
              </a>
            ) : extendHref ? (
              <a href={extendHref} rel="nofollow" className="bz-btn-primary inline-flex items-center">
                {billingText('hero.extend', locale)}
              </a>
            ) : null}
            {isFree ? (
              // Genel (free): modules are bought one by one on the Modüller page, which shows each price.
              <a href={`/${locale}/dashboard/modules`} className="bz-btn-primary inline-flex items-center">
                {extrasCopy.chooseCta}
              </a>
            ) : (
              <button
                type="button"
                onClick={handleOpenPicker}
                className={`${needsPayment || extendHref ? 'bz-btn-ghost' : 'bz-btn-primary'} inline-flex items-center`}
              >
                {billingText(needsPayment || extendHref || paidByCard ? 'hero.changePlan' : 'hero.upgrade', locale)}
              </button>
            )}
            {addBusinessHref && !needsPayment ? (
              <a href={addBusinessHref} rel="nofollow" className="bz-btn-ghost inline-flex items-center">
                {extrasCopy.addBusiness}
              </a>
            ) : null}
          </div>
          {isTrial ? null : (
            <p className="mt-3 text-[12px] leading-[1.5] text-[#737373]">
              {isFree
                ? extrasCopy.freeCaption
                : billingText(paidByCard ? 'hero.autoOff' : 'hero.pickPlan', locale)}
            </p>
          )}
          {addBusinessHref && !needsPayment ? (
            <p className="mt-1.5 text-[12px] leading-[1.5] text-[#737373]">{extrasCopy.addBusinessHint}</p>
          ) : null}
          {onContactPlan && !isTrial ? (
            <div className="mt-3 rounded-[16px] bg-pn-canvas p-3.5">
              <a
                href={`/${locale}${FRANCHISE_CONTACT_PATH}`}
                className="text-[13px] font-medium text-pn-ink underline underline-offset-2"
              >
                {extrasCopy.contactRenew}
              </a>
              <p className="mt-1 text-[12px] leading-[1.5] text-[#737373]">{extrasCopy.contactRenewHint}</p>
            </div>
          ) : null}
          {extendHref && !needsPayment ? <div className="mt-1.5">{preInfo}</div> : null}
          </>
          )}
        </div>

        {/* Payment method + Billing address (right column stacked) */}
        <div className="flex flex-col gap-3.5">
          {cardStorage ? (
            summary?.viewerIsOwner ? (
              <SavedCardPanel locale={locale} renewable={renewable} onPickPlan={handleOpenPicker} />
            ) : (
              <div className="bz-card p-5">
                <Eyebrow>{billingText('pm.eyebrow', locale)}</Eyebrow>
                <p className="mt-3 text-[13px] leading-[1.5] text-[#525252]">{billingText('pm.teamOnly', locale)}</p>
              </div>
            )
          ) : (
          <div className="bz-card p-5">
            <Eyebrow>{isTr ? 'Ödeme yöntemi' : 'Payment method'}</Eyebrow>
            {summary?.viewerIsOwner === false ? (
              // D9: the summary carries no card data for team members.
              <p className="mt-3 text-[13px] leading-[1.5] text-[#525252]">{billingText('pm.teamOnly', locale)}</p>
            ) : summary?.paymentMethod ? (
              <div className="mt-3 flex items-center gap-3">
                <div className="flex h-9 w-12 items-center justify-center rounded-[10px] bg-[#1A1F71] text-[12px] font-medium text-white ">
                  {summary.paymentMethod.brand.toUpperCase().slice(0, 4)}
                </div>
                <div>
                  <div className="text-[14px] font-medium text-pn-ink">
                    •••• {summary.paymentMethod.last4}
                  </div>
                  {summary.source === 'manual' ? (
                    <div className="text-[12px] text-[#737373] mt-0.5">{billingText('pm.legacyManual', locale)}</div>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="mt-3 text-[13px] text-[#737373]">{billingText('pm.legacyNone', locale)}</p>
            )}
          </div>
          )}

          <div className="bz-card p-5">
            <Eyebrow>{isTr ? 'Fatura adresi' : 'Billing address'}</Eyebrow>
            {summary?.billingAddress?.companyName ||
            summary?.billingAddress?.address ||
            summary?.billingAddress?.city ? (
              <div className="mt-2.5 text-[13px] text-pn-ink leading-[1.6]">
                {summary.billingAddress.companyName && (
                  <div className="font-medium">{summary.billingAddress.companyName}</div>
                )}
                {summary.billingAddress.taxNumber && (
                  <div className="text-[12px] text-[#737373]">
                    {isTr ? 'VKN' : 'Tax No'}: {summary.billingAddress.taxNumber}
                  </div>
                )}
                {summary.billingAddress.address && (
                  <div className="text-[#525252] mt-1 whitespace-pre-line">
                    {summary.billingAddress.address}
                  </div>
                )}
                {summary.billingAddress.city && (
                  <div className="text-[#525252]">{summary.billingAddress.city}</div>
                )}
              </div>
            ) : (
              <p className="mt-3 text-[13px] text-[#737373]">
                {isTr ? 'Henüz fatura adresi eklenmedi.' : 'No billing address on file.'}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ─── Add-on modules (CLAUDE.md §5.2, §15.2) ─── */}
      {!isTrial && !isFree && summary ? (
        <ModuleAddonsPanel
          locale={locale}
          addons={addons}
          cycle={currentCycle ?? 'monthly'}
          canPay={summary.viewerIsOwner !== false && paidByCard && status === 'active' && !needsPayment}
          teamView={summary.viewerIsOwner === false}
          preInfo={preInfo}
        />
      ) : null}

      {/* ─── Usage (businesses against the plan's cap, team) ─── */}
      {usageItems.length > 0 && (
        <div className="bz-card grid grid-cols-2 divide-x divide-pn-line">
          {usageItems.map((item) => {
            const pct =
              item.limit && item.limit > 0
                ? Math.min(100, Math.round((item.used / item.limit) * 100))
                : null;
            return (
              <div key={item.label} className="min-w-0 p-3 sm:p-5">
                <div className="text-[12px] leading-tight text-[#737373]">{item.label}</div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="bz-h-tight tabular-nums text-[20px] text-pn-ink">
                    {item.used.toLocaleString(intLocale)}
                  </span>
                  {item.limit != null && (
                    <span className="tabular-nums text-[12px] text-[#737373]">
                      / {item.limit.toLocaleString(intLocale)}
                    </span>
                  )}
                </div>
                {pct != null && (
                  <div
                    className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-pn-line"
                    role="progressbar"
                    aria-label={item.label}
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${pct}%`,
                        // Reaching the plan's cap is normal; only going over it is a problem.
                        background: item.limit != null && item.used > item.limit ? '#D92D20' : '#111110',
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ─── Invoice list ─── */}
      <div className="bz-card">
        <div className="flex items-center gap-2 border-b border-pn-line px-5 py-4">
          <Receipt size={14} className="text-pn-ink" strokeWidth={2} />
          <h3 className="text-[15px] font-medium text-pn-ink">
            {isTr ? 'Faturalar' : 'Invoices'}
          </h3>
        </div>
        {invoices.length === 0 ? (
          <div className="flex items-center justify-center gap-2 p-8 text-[13px] text-[#737373]">
            <FileText size={14} className="text-[#A3A3A3]" strokeWidth={2} />
            {isTr
              ? 'Henüz fatura yok. İlk faturan oluşturulduğunda burada görünür.'
              : 'No invoices yet. Your first invoice will appear here.'}
          </div>
        ) : (
          <>
            {/* Desktop table — scroll wrapper so a long description / invoice
                number can't push the row past the card at md–lg widths. */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-pn-line bg-pn-canvas text-[12px] text-[#737373]">
                  <th className="px-5 py-3 font-medium">{isTr ? 'Tarih' : 'Date'}</th>
                  <th className="px-5 py-3 font-medium">{isTr ? 'Fatura no' : 'Invoice'}</th>
                  <th className="px-5 py-3 font-medium">{isTr ? 'Tutar' : 'Amount'}</th>
                  <th className="px-5 py-3 font-medium">{isTr ? 'Durum' : 'Status'}</th>
                  <th className="px-5 py-3 text-right" />
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr
                    key={inv.id}
                    className="border-b border-pn-line last:border-0 hover:bg-pn-canvas/50"
                  >
                    <td className="px-5 py-3.5 text-[#525252]">{dateFormat(inv.date)}</td>
                    <td className="tabular-nums px-5 py-3.5 text-[12px] text-[#525252]">
                      {inv.invoiceNumber || inv.id.slice(0, 10).toUpperCase()}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-pn-ink">
                        {formatCurrency(inv.amount, inv.currency || null, isTr ? 'tr' : 'en')}
                      </div>
                      {inv.description && (
                        <div className="text-[12px] text-[#737373] mt-0.5">{inv.description}</div>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge kind={STATUS_KIND[inv.status]}>
                        {(isTr ? STATUS_LABELS_TR : STATUS_LABELS_EN)[inv.status]}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {inv.url ? (
                        <a
                          href={inv.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-[12px] text-[#525252] hover:text-pn-ink"
                        >
                          {isTr ? 'PDF indir' : 'Download PDF'}
                          <Download size={12} aria-hidden />
                        </a>
                      ) : (
                        <span className="text-[12px] text-[#A3A3A3]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>

            {/* Mobile cards */}
            <div className="md:hidden divide-y divide-pn-line">
              {invoices.map((inv) => (
                <div key={inv.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-medium text-pn-ink">
                        {formatCurrency(inv.amount, inv.currency || null, isTr ? 'tr' : 'en')}
                      </span>
                      <Badge kind={STATUS_KIND[inv.status]}>
                        {(isTr ? STATUS_LABELS_TR : STATUS_LABELS_EN)[inv.status]}
                      </Badge>
                    </div>
                    <div className="mt-1 text-[12px] text-[#737373] flex items-center gap-2">
                      <span>{dateFormat(inv.date)}</span>
                      <span>·</span>
                      <span className="bz-mono">
                        {inv.invoiceNumber || inv.id.slice(0, 8).toUpperCase()}
                      </span>
                    </div>
                    {inv.description && (
                      <div className="mt-0.5 text-[12px] text-[#737373]">{inv.description}</div>
                    )}
                  </div>
                  {inv.url && (
                    <a
                      href={inv.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-pn-line px-3 py-1.5 text-[12px] text-[#525252] hover:text-pn-ink hover:border-pn-ink"
                    >
                      <Download size={11} aria-hidden />
                      PDF
                    </a>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* §44 — Cancel modal kaldırıldı (PayNKolay'da otomatik yenileme yok).
          customer portal içinde tam UI ile yapılır (renewsAt countdown,
          grace period info, payment method update — hepsi tek surface).
          "Aboneliği yönet" buton portal'a yönlendirir. */}

      {/* §44 Stage 148 (§38.228) — Plan picker modal. Owner panel'da inline
          tier seçimi yaparak marketing /pricing turunu atlatır. PayNKolay ile
          ödenebilen tier'lar checkout'a gider; TL fiyatı olmayanlar
          "Yakında" + disabled. Her kart tüm maddelerini gösterir; işletme
          sayısına yetmeyen paket seçilemez, sahibin kullandığı modülleri
          kapatan paket bunu satırda söyler (engellemez, §5.2).

          Modal primitive `open` prop almıyor — conditional render kullanılır
          (CLAUDE.md §23.3, mevcut customer + restaurants + menu callsite
          paterni). `description` field'ı da yok; children içinde subtitle. */}
      {pickerOpen && (
      <Modal
        onClose={() => setPickerOpen(false)}
        size={780}
        title={billingText('picker.title', locale)}
      >
        <p className="-mt-1 mb-4 text-[13px] text-[#737373] leading-snug">
          {billingText(cardStorage ? 'picker.intro' : 'picker.introLegacy', locale)}
        </p>
        <div role="group" aria-label={billingText('review.cycle', locale)} className="mb-4 inline-flex rounded-full bg-pn-canvas p-1">
          {(['monthly', 'yearly'] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={pickerCycle === c}
              onClick={() => setPickerCycle(c)}
              className={`min-h-[36px] rounded-full px-4 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent ${
                pickerCycle === c ? 'bg-pn-ink text-white' : 'text-[#525252] hover:text-pn-ink'
              }`}
            >
              {billingText(c === 'monthly' ? 'review.monthly' : 'review.yearly', locale)}
              {c === 'yearly' ? <span className={`ml-1.5 text-[12px] ${pickerCycle === c ? 'text-white/70' : 'text-[#737373]'}`}>· {billingText('review.yearlyHint', locale)}</span> : null}
            </button>
          ))}
        </div>
        {pickerLoading && (
          <div className="flex items-center justify-center gap-2 py-10 text-[13px] text-[#737373]">
            <Loader2 size={14} className="animate-spin" />
            {isTr ? 'Paketler yükleniyor…' : 'Loading plans…'}
          </div>
        )}
        {pickerError && (
          <div className="my-4">
            <AlertBanner kind="danger">{pickerError}</AlertBanner>
          </div>
        )}
        {!pickerLoading && !pickerError && pickerPlans && pickerPlans.length === 0 && (
          <p className="py-10 text-center text-[13px] text-[#737373]">
            {isTr
              ? 'Henüz aktif paket bulunmuyor. Lütfen daha sonra tekrar deneyin.'
              : 'No active plans yet. Please try again later.'}
          </p>
        )}
        {!pickerLoading && !pickerError && pickerPlans && pickerPlans.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pickerPlans.map((p) => {
              // Extra businesses (§15.2): what the owner's businesses need,
              // and on the plan they pay for at least the extras they have.
              // Null = too small even with every extra (checkout refuses it).
              const planExtras = pickerExtras(
                p,
                workspaceUsage?.businessCount ?? null,
                isFree ? null : { planId: summary?.subscriptionPlanId ?? null, extras: currentExtras },
              );
              const extras = planExtras ?? 0;
              // The add-ons this plan does not include are kept (§15.2).
              const keptAddons = isFree ? [] : carriedAddons(p, currentAddons);
              const keptAddonsTry = carriedAddonsTry(keptAddons, addons.prices, pickerCycle);
              // Card payment (PayNKolay, TRY) for the chosen cycle, extras included.
              const baseTry = checkoutTryWithExtras(p, pickerCycle, extras);
              // Genel: its 0 needs extras or kept add-ons to make a payment.
              const wired = baseTry != null && (baseTry > 0 || (keptAddonsTry ?? 0) > 0);
              // Null = an add-on kept here has no known price: no amount on the button.
              const checkoutTry = wired && keptAddonsTry != null ? (baseTry as number) + keptAddonsTry : null;
              const isCurrent =
                !isFree && !!summary?.subscriptionPlanId && summary.subscriptionPlanId === p.id && summary.billingCycle === pickerCycle;
              const fit = {
                ...planFit(p, workspaceUsage, {
                  on: Array.isArray(summary?.modulesOn) ? summary.modulesOn : null,
                  keptAddons,
                  pinned: Array.isArray(summary?.modulesPinned) ? summary.modulesPinned : null,
                }),
                tooSmall: planExtras == null,
              };
              const lossLine = lostModulesLine(fit.lostModules, locale);
              const featured = p.isFeatured;
              const monthlyShown = p.discount.active ? p.discount.discountedMonthly : p.priceMonthly;
              const tryLabel =
                checkoutTry != null
                  ? new Intl.NumberFormat(intLocale, { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }).format(checkoutTry)
                  : wired
                    ? new Intl.NumberFormat(intLocale, { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }).format(baseTry as number)
                    : null;
              const extendsCurrent = isCurrent && paidByCard && extras === currentExtras;
              const contact = p.contactSales === true;
              // Per-business plan (§15.2): price of one business, and the businesses the payment covers.
              const unitTry = checkoutTryWithExtras(p, 'monthly', 0);
              const perBusiness = isPerBusinessOffer(p, unitTry);
              const unitLabel =
                perBusiness && unitTry != null
                  ? new Intl.NumberFormat(intLocale, { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }).format(unitTry)
                  : null;
              if (contact) {
                return (
                  <div key={p.id} className="flex flex-col rounded-[24px] border border-pn-line bg-white p-5">
                    {!isFree && summary?.subscriptionPlanId === p.id ? (
                      <div className="mb-2 flex flex-wrap items-center gap-1.5">
                        <Badge kind="ok">{billingText('picker.current', locale)}</Badge>
                      </div>
                    ) : null}
                    <h3 className="text-[18px] font-medium tracking-[-0.02em] text-pn-ink">{p.name}</h3>
                    <p className="mt-1 text-[12px] leading-snug text-[#525252]">{p.description}</p>
                    <p className="mt-3 bz-h-tight text-[24px] font-medium leading-none tracking-[-0.03em] text-pn-ink">
                      {extrasCopy.customPrice}
                    </p>
                    <p className="mt-1.5 text-[12px] text-[#737373]">{extrasCopy.contactLine}</p>
                    <p className="mt-2 text-[12px] font-medium text-pn-ink">{extrasCopy.unlimited}</p>
                    <ul className="mt-3 mb-4 flex-1 space-y-1.5">
                      {p.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2 text-[12px] text-pn-ink">
                          <Check size={11} strokeWidth={2.5} className="mt-0.5 shrink-0 text-pn-ink" aria-hidden />
                          {feat}
                        </li>
                      ))}
                    </ul>
                    <a
                      href={`/${locale}${FRANCHISE_CONTACT_PATH}`}
                      className="flex min-h-[44px] w-full items-center justify-center rounded-full bg-pn-canvas px-3 py-2.5 text-center text-[13px] font-medium text-pn-ink transition-colors hover:bg-pn-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-ink focus-visible:ring-offset-2"
                    >
                      {extrasCopy.bookMeeting}
                    </a>
                  </div>
                );
              }
              return (
                <div
                  key={p.id}
                  className={`flex flex-col rounded-[24px] bg-white p-5 ${
                    featured ? 'border-2 border-pn-ink' : 'border border-pn-line'
                  }`}
                >
                  {(featured || isCurrent) && (
                    <div className="mb-2 flex flex-wrap items-center gap-1.5">
                      {featured ? (
                        <span className="inline-block rounded-full bg-pn-olive px-3 py-1 text-[12px] font-medium text-pn-ink">
                          {billingText('picker.featured', locale)}
                        </span>
                      ) : null}
                      {isCurrent ? <Badge kind="ok">{billingText('picker.current', locale)}</Badge> : null}
                    </div>
                  )}
                  <h3 className="text-[18px] font-medium tracking-[-0.02em] text-pn-ink">{p.name}</h3>
                  <p className="mt-1 text-[12px] leading-snug text-[#525252]">{p.description}</p>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="bz-h-tight text-[28px] font-medium leading-none tracking-[-0.03em] text-pn-ink">
                      {tryLabel ?? (monthlyShown === 0 ? (isTr ? 'Ücretsiz' : 'Free') : `$${monthlyShown.toLocaleString('en-US')}`)}
                    </span>
                    {(monthlyShown > 0 || wired) && (
                      <span className="text-[13px] text-[#737373]">
                        {billingText(wired && pickerCycle === 'yearly' ? 'price.perYear' : 'price.perMonth', locale)}
                      </span>
                    )}
                  </div>
                  {p.maxBusinesses != null && (
                    <p className="mt-2 text-[12px] font-medium text-pn-ink">
                      {perBusiness && unitLabel ? (
                        <>
                          {extrasCopy.pickerBusinesses(p.maxBusinesses + extras)}
                          <span className="font-normal text-[#525252]"> · {extrasCopy.perBusiness(unitLabel)}</span>
                        </>
                      ) : (
                        <>
                          {businessCountLabel(p.maxBusinesses, locale)}
                          {extras > 0 ? <span className="font-normal text-[#525252]"> · {extrasCopy.pickerExtras(extras)}</span> : null}
                        </>
                      )}
                    </p>
                  )}
                  {/* Every bullet: the module differences between plans are the reason to pick one. */}
                  <ul className="mt-3 mb-4 flex-1 space-y-1.5">
                    {p.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-[12px] text-pn-ink">
                        <Check size={11} strokeWidth={2.5} className="mt-0.5 shrink-0 text-pn-ink" aria-hidden />
                        {feat}
                      </li>
                    ))}
                  </ul>
                  {lossLine && !fit.tooSmall ? (
                    <div className="mb-3 rounded-[12px] bg-pn-canvas px-3 py-2 text-[12px] leading-[1.45] text-[#525252]">
                      <p className="font-medium text-pn-ink">{lossLine}</p>
                      <p className="mt-0.5">{billingText('picker.dataKept', locale)}</p>
                    </div>
                  ) : null}
                  {keptAddons.length > 0 && wired && !fit.tooSmall ? (
                    <p className="mb-3 text-[12px] leading-[1.45] text-[#525252]">
                      {(checkoutTry != null ? addonsCopy.pickerKept : addonsCopy.pickerKeptUnknown)(
                        keptAddons.map((k) => moduleName(k, locale)).join(', '),
                      )}
                    </p>
                  ) : null}
                  {fit.tooSmall && p.maxBusinesses != null ? (
                    <p className="mb-3 text-[12px] leading-[1.45] text-[#B42318]">
                      {billingText('picker.tooSmall', locale, {
                        count: workspaceUsage?.businessCount ?? 0,
                        max: p.maxBusinesses + (p.extraBusiness?.max ?? 0),
                      })}
                    </p>
                  ) : null}
                  {fit.tooSmall ? (
                    <button
                      type="button"
                      disabled
                      className="block min-h-[44px] w-full cursor-not-allowed rounded-full bg-pn-canvas py-2.5 text-center text-[13px] font-medium text-[#A3A3A3]"
                    >
                      {billingText('picker.tooSmallButton', locale)}
                    </button>
                  ) : wired ? (
                    <a
                      href={checkoutHref(p.id, pickerCycle, extras, keptAddons)}
                      rel="nofollow"
                      className={`flex min-h-[44px] w-full items-center justify-center rounded-full px-3 py-2.5 text-center text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-ink focus-visible:ring-offset-2 ${
                        featured ? 'bg-pn-ink text-white hover:bg-pn-ink-3' : 'bg-pn-canvas text-pn-ink hover:bg-pn-line'
                      }`}
                    >
                      {checkoutTry != null
                        ? billingText(extendsCurrent ? 'picker.extend' : 'picker.continue', locale, {
                            price: `${tryLabel}${billingText(pickerCycle === 'yearly' ? 'picker.yearlyShort' : 'picker.monthlyShort', locale)}`,
                          })
                        : extendsCurrent
                          ? addonsCopy.extend
                          : addonsCopy.continue}
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="block min-h-[44px] w-full cursor-not-allowed rounded-full bg-pn-canvas py-2.5 text-center text-[13px] font-medium text-[#A3A3A3]"
                      title={billingText('picker.soonHint', locale)}
                    >
                      {billingText('picker.soon', locale)}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <div className="mt-5">{preInfo}</div>
        {paidByCard && status === 'active' ? (
          <p className="mt-2 text-[12px] leading-[1.5] text-[#737373]">{extrasCopy.pickerCarry}</p>
        ) : null}
        <p className="mt-3 text-[12px] font-medium text-[#737373]">
          {billingText('picker.footer', locale)}
        </p>
      </Modal>
      )}
    </section>
  );
}
