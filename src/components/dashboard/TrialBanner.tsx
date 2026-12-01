'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarClock, Crown, X } from 'lucide-react';
import type { Locale } from '@/lib/translations';
import { renewalDaysLeft } from '@/lib/billing/owner-plan-view';

/**
 * Panel top banner for the workspace owner (never for team members, they
 * cannot pay):
 * - trial: shown in the last 7 days, links to the in-panel billing section;
 * - paid card period (PayNKolay, CLAUDE.md §44): there is no automatic
 *   charge, so in the last 7 days it asks to extend and links straight to
 *   the checkout for the same plan and cycle.
 * ≤3 days uses the danger tone.
 *
 * Dismiss: localStorage `bz_<kind>_banner_dismissed_${YYYY-MM-DD}` — back the
 * next day.
 */

interface RenewalOffer {
  daysLeft: number;
  href: string;
}

interface SummaryForRenewal {
  source?: string | null;
  status?: string | null;
  renewsAt?: string | null;
  subscriptionPlanId?: string | null;
  billingCycle?: string | null;
}

function readDismissed(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

export default function TrialBanner({
  locale,
  plan,
  trialDaysLeft,
}: {
  locale: Locale;
  /** `User.plan` of the owner: 'trial', or the paid cycle ('monthly' | 'yearly'). */
  plan: string;
  trialDaysLeft: number | null;
}) {
  const isTr = locale === 'tr';
  const isTrial = plan === 'trial';
  const kind = isTrial ? 'trial' : 'renewal';
  const todayKey = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const storageKey = `bz_${kind}_banner_dismissed_${todayKey}`;

  // Hidden until mounted (SSR-safe) and, for a paid period, until the
  // summary says the period ends soon.
  const [dismissed, setDismissed] = useState(true);
  const [renewal, setRenewal] = useState<RenewalOffer | null>(null);

  useEffect(() => {
    setDismissed(readDismissed(storageKey));
  }, [storageKey]);

  useEffect(() => {
    if (isTrial) return;
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch('/api/billing/summary', { signal: controller.signal });
        if (!res.ok) return;
        const s = (await res.json()) as SummaryForRenewal;
        const days = renewalDaysLeft(s, new Date());
        const cycle = s.billingCycle === 'monthly' || s.billingCycle === 'yearly' ? s.billingCycle : null;
        if (days == null || !s.subscriptionPlanId || !cycle) return;
        setRenewal({
          daysLeft: days,
          href: `/api/billing/paynkolay/checkout?planId=${encodeURIComponent(s.subscriptionPlanId)}&cycle=${cycle}&locale=${locale}`,
        });
      } catch {
        // No banner when the summary cannot be read.
      }
    })();
    return () => controller.abort();
  }, [isTrial, locale]);

  const daysLeft = isTrial ? trialDaysLeft : renewal?.daysLeft ?? null;
  if (dismissed || daysLeft == null || daysLeft > 7) return null;
  const isDanger = daysLeft <= 3;

  const message = isTrial
    ? daysLeft === 0
      ? isTr ? 'Deneme süreniz bugün bitiyor.' : 'Your trial ends today.'
      : isTr
        ? `Deneme sürenizde ${daysLeft} gün kaldı.`
        : daysLeft === 1
          ? '1 day left in your trial.'
          : `${daysLeft} days left in your trial.`
    : daysLeft === 0
      ? isTr ? 'Paketinizin süresi bugün bitiyor.' : 'Your plan ends today.'
      : daysLeft === 1
        ? isTr ? 'Paketinizin süresi yarın bitiyor.' : 'Your plan ends tomorrow.'
        : isTr
          ? `Paketinizin süresi ${daysLeft} gün sonra bitiyor.`
          : `Your plan ends in ${daysLeft} days.`;
  const detail = isTrial
    ? isTr
      ? 'Paketinizi seçin; verileriniz ve QR kodlarınız aynı kalır.'
      : 'Pick a plan; your data and QR codes stay the same.'
    : isTr
      ? 'Süreyi uzatın; verileriniz ve QR kodlarınız aynı kalır.'
      : 'Extend it; your data and QR codes stay the same.';

  const dismiss = () => {
    try {
      window.localStorage.setItem(storageKey, '1');
    } catch {
      // Private mode: hide for this page view only.
    }
    setDismissed(true);
  };

  const ctaClass =
    'inline-flex h-10 shrink-0 items-center rounded-full bg-white px-5 text-[14px] font-medium text-pn-ink transition-colors hover:bg-pn-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';
  const Icon = isTrial ? Crown : CalendarClock;

  return (
    <div className="legal-print-hide mx-auto w-full max-w-[1440px] px-4 pt-4 sm:px-7">
      {/* Pano: a black pill with a white call to action (DASHBOARD_DESIGN.md §5.4). */}
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-3 rounded-[28px] bg-[#000000] py-2 pl-5 pr-2 text-[14px] text-white sm:rounded-full"
      >
        <Icon size={18} className="shrink-0 text-white" aria-hidden="true" />
        {/* Wraps instead of truncating: on a phone the ellipsis cut off the
            number of days, the one thing the banner is for. */}
        <span className="min-w-0 flex-1 leading-snug">
          <span className="font-medium" style={{ color: isDanger ? '#FFC4C0' : undefined }}>
            {message}
          </span>{' '}
          <span className="hidden text-white/60 sm:inline">{detail}</span>
        </span>
        {isTrial ? (
          <Link href={`/${locale}/dashboard/account?section=billing`} className={ctaClass}>
            {isTr ? 'Paket seç' : 'Choose a plan'}
          </Link>
        ) : renewal ? (
          <a href={renewal.href} rel="nofollow" className={ctaClass}>
            {isTr ? 'Süreyi uzat' : 'Extend'}
          </a>
        ) : null}
        <button
          type="button"
          onClick={dismiss}
          aria-label={isTr ? 'Uyarıyı kapat' : 'Dismiss notice'}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
