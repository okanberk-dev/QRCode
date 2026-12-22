'use client';

import { Lock, Sparkles } from 'lucide-react';
import { SUPPORT_EMAIL } from '@/lib/company-constants';
import { FRANCHISE_CONTACT_PATH } from '@/lib/plan-catalog';
import type { ModuleLock } from '@/lib/plan-upsell';
import type { ModuleOverviewCta } from '@/lib/module-overview';
import { usePlanContext, usePlanLock } from './usePlanContext';
import { useModuleOverview } from './useModuleOverview';
import { lockedBuyRoute, wantsLockedBuyRoute } from './module-notes';

/**
 * Notice for a plan module that is off for a business (CLAUDE.md §5.2). It
 * names a plan and price only when a plan really turns the module on
 * (src/lib/plan-upsell.ts). An owner who can buy the module by card goes to
 * the Modüller page with it already picked (`?add=`): the page shows the
 * whole payment, extra businesses included, before the checkout. When the
 * module is not in that basket, the buy route from /api/billing/modules is
 * offered directly (its label carries the price). Otherwise it
 * offers a meeting when only the contact-sales plan (Franchise) has the module,
 * asks the owner to write to us, a team member to ask the owner, and shows
 * nothing to viewers. The screen around it stays read-only; this only
 * explains why.
 */

export type LockedModule =
  | 'googleReviews'
  | 'pulseAi'
  | 'aiAnalytics'
  | 'menu'
  | 'surveys'
  | 'loyalty'
  | 'externalPlatforms'
  | 'attendance';

const MODULE_LABEL: Record<LockedModule, { tr: string; en: string }> = {
  googleReviews: { tr: 'Google yorumlarına yanıt', en: 'Replying to Google reviews' },
  pulseAi: { tr: 'Pulse AI', en: 'Pulse AI' },
  aiAnalytics: { tr: 'AI analitik', en: 'AI analytics' },
  menu: { tr: 'Dijital menü', en: 'The digital menu' },
  surveys: { tr: 'Anketler', en: 'Surveys' },
  loyalty: { tr: 'Sadakat kartı', en: 'The loyalty card' },
  externalPlatforms: { tr: 'Google dışı yorum platformları', en: 'Review platforms other than Google' },
  attendance: { tr: 'Mesai takibi', en: 'Staff hours' },
};

const PLURAL_MODULES = new Set<LockedModule>(['surveys', 'externalPlatforms', 'attendance']);

const AI_MODULES = new Set<LockedModule>(['pulseAi', 'aiAnalytics']);

interface Copy {
  title: string;
  body: string;
  action: { label: string; href: string; nofollow?: boolean } | null;
  /** Quieter second action (e.g. the plans when the add-on is the main one). */
  secondary?: { label: string; href: string } | null;
}

/** The Modüller page with this module picked: one place that shows what the payment adds up to. */
function addModuleAction(module: LockedModule, locale: 'tr' | 'en'): NonNullable<Copy['action']> {
  return {
    label: locale === 'tr' ? 'Modülü ekle' : 'Add module',
    href: `/${locale}/dashboard/modules?add=${module}`,
  };
}

function noticeCopy(
  lock: ModuleLock,
  module: LockedModule,
  locale: 'tr' | 'en',
  isTrial: boolean,
  businessName?: string,
  showForViewers = false,
): Copy | null {
  const tr = locale === 'tr';
  const label = MODULE_LABEL[module][locale];
  const plural = PLURAL_MODULES.has(module);
  const be = plural ? 'are' : 'is';
  const title = tr ? `${label} bu işletmede kapalı` : `${label} ${be} off for this business`;
  const where = businessName?.trim()
    ? tr
      ? `${businessName.trim()} için`
      : `for ${businessName.trim()}`
    : tr
      ? 'bu işletmede'
      : 'for this business';

  switch (lock.kind) {
    case 'none':
      return null;
    case 'hidden':
      return showForViewers
        ? {
            title,
            body: tr ? 'Bu modül şu an kullanılamıyor.' : 'This module is not available right now.',
            action: null,
          }
        : null;
    case 'add_module': {
      // The owner pays for a package by card and can buy just this module
      // (CLAUDE.md §5.2, §15.2); the bigger plan stays one click away.
      const per = tr ? '/ay' : '/mo';
      const them = plural ? 'them' : 'it';
      const alternative = lock.planName
        ? tr
          ? ` Ya da modülün dahil olduğu ${lock.planName} paketine geçebilirsiniz${lock.planPrice ? ` (${lock.planPrice}${per})` : ''}.`
          : ` Or move to the ${lock.planName} plan, which includes ${them}${lock.planPrice ? ` (${lock.planPrice}${per})` : ''}.`
        : '';
      const body = tr
        ? `${label} paketinizde yok. Aylık ${lock.price} ile ekleyebilirsiniz; bütün işletmelerinizde açılır. Toplam tutarı ödemeden önce görürsünüz.${alternative}`
        : `${label} ${plural ? 'are not' : 'is not'} in your plan. Add ${them} for ${lock.price}${per}; ${
            plural ? 'they turn' : 'it turns'
          } on for all your businesses. You see the total before you pay.${alternative}`;
      return {
        title,
        body,
        action: addModuleAction(module, locale),
        // The bigger plan stays one click away when the text names one.
        secondary: lock.planName
          ? { label: tr ? 'Paketleri gör' : 'See plans', href: `/${locale}/dashboard/account?section=billing` }
          : null,
      };
    }
    case 'upgrade': {
      const price = tr ? `${lock.price}/ay` : `${lock.price}/mo`;
      const body = tr
        ? `${label} ${lock.planName} paketinde var (${price}). ${
            isTrial ? 'Bu paketi seçtiğinizde' : 'Paketinizi yükselttiğinizde'
          } ${where} hemen açılır.`
        : `${label} ${be} included in the ${lock.planName} plan (${price}). ${
            isTrial ? 'Choose this plan and' : 'Upgrade your plan and'
          } ${plural ? 'they turn' : 'it turns'} on ${where} right away.`;
      return {
        title,
        body,
        action: {
          label: tr ? 'Paketleri gör' : 'See plans',
          href: `/${locale}/dashboard/account?section=billing`,
        },
      };
    }
    case 'meeting':
      // Franchise has no list price (CLAUDE.md §15.2): a meeting instead of a price.
      return {
        title,
        body: tr
          ? `${label} ${lock.planName} paketinde var. Bu paketin fiyatını şube sayınıza göre görüşmede birlikte belirleriz.`
          : `${label} ${be} included in the ${lock.planName} plan. We agree its price with you in a meeting, based on your branches.`,
        action: { label: tr ? 'Görüşme planla' : 'Book a meeting', href: `/${locale}${FRANCHISE_CONTACT_PATH}` },
      };
    case 'membership':
      // Comes with every paid membership (MEMBERSHIP_MODULES): any module opens it.
      return {
        title,
        body: tr
          ? `${label} ücretli her üyelikte dahildir. Herhangi bir modül eklediğinizde bütün işletmelerinizde açılır.`
          : `${label} ${plural ? 'come' : 'comes'} with every paid membership. Add any module and ${
              plural ? 'they turn' : 'it turns'
            } on for all your businesses.`,
        action: { label: tr ? 'Modülleri gör' : 'See modules', href: `/${locale}/dashboard/modules` },
      };
    case 'contact': {
      const subject = encodeURIComponent(tr ? `Modül talebi: ${label}` : `Module request: ${label}`);
      return {
        title,
        body: tr
          ? 'Bu modül işletmeniz için kapalı. Açtırmak için bize yazın.'
          : 'This module is off for your business. Write to us to have it turned on.',
        action: { label: tr ? 'Bize yazın' : 'Write to us', href: `mailto:${SUPPORT_EMAIL}?subject=${subject}` },
      };
    }
    case 'ask_owner':
      return {
        title,
        body: lock.planName
          ? tr
            ? `${label} ${lock.planName} paketinde var. Açmak için işletme sahibinin paketi değiştirmesi gerekiyor.`
            : `${label} ${be} included in the ${lock.planName} plan. To turn ${plural ? 'them' : 'it'} on, the business owner needs to upgrade the plan.`
          : tr
            ? 'Bu modülü açmak için işletme sahibinin paketi yükseltmesi gerekiyor.'
            : 'To turn this module on, the business owner needs to upgrade the plan.',
        action: null,
      };
  }
}

/**
 * Puts the overview's buy call to action first (an owner without an active
 * package, CLAUDE.md §5.2). Its label already names what is bought and the
 * price; the plans stay as the second button.
 */
function withBuyRoute(
  copy: Copy,
  buy: ModuleOverviewCta,
  lock: ModuleLock,
  module: LockedModule,
  locale: 'tr' | 'en',
  businessName?: string,
  lockedNote?: string | null,
  inBasket = false,
): Copy {
  const tr = locale === 'tr';
  const plans = { label: tr ? 'Paketleri gör' : 'See plans', href: `/${locale}/dashboard/account?section=billing` };
  let body = copy.body;
  if (lockedNote) {
    // The overview's note names both ways (the plans that include the module
    // and the cheaper "plan + module" route the button offers), so the text
    // and the button never disagree.
    body = lockedNote;
  } else if (lock.kind === 'contact') {
    // The contact text says "write to us"; with a way to buy it, say that instead.
    const label = MODULE_LABEL[module][locale];
    const plural = PLURAL_MODULES.has(module);
    const name = businessName?.trim();
    body = tr
      ? `${label} paketinizde yok. Ödeme yaptığınızda ${name ? `${name} için` : 'bu işletmede'} hemen açılır.`
      : `${label} ${plural ? 'are' : 'is'} not in your plan. Pay and ${plural ? 'they turn' : 'it turns'} on ${
          name ? `for ${name}` : 'for this business'
        } right away.`;
  }
  if (inBasket) return { ...copy, body, action: addModuleAction(module, locale), secondary: null };
  return {
    ...copy,
    body,
    action: { label: buy.label, href: buy.href, nofollow: true },
    secondary: plans,
  };
}

interface PlanLockedNoticeProps {
  module: LockedModule;
  locale: 'tr' | 'en';
  variant?: 'card' | 'inline';
  businessName?: string;
  /** Extra line under the message, e.g. what is kept while the module is off. */
  note?: string;
  /**
   * Viewers get no notice by default (the read-only screen speaks for
   * itself). Set when the notice is the whole screen, so they are not left
   * with an empty page.
   */
  showForViewers?: boolean;
  /** Inline variant background: gray inside white cards, white on gray ones. */
  surface?: 'canvas' | 'white';
  className?: string;
}

export default function PlanLockedNotice(props: PlanLockedNoticeProps) {
  const { module, locale, variant = 'card', businessName, showForViewers = false, className = '' } = props;
  const { ready, lock, isTrial } = usePlanLock(module, locale);
  const plan = usePlanContext(locale).data?.plan ?? null;

  if (!ready) return <NoticeSkeleton variant={variant} className={className} />;

  const copy = noticeCopy(lock, module, locale, isTrial, businessName, showForViewers);
  if (!copy) return null;

  // An owner without an active package: ask the module list for a buy route
  // (for a membership module: for the cheapest way in).
  if (wantsLockedBuyRoute({ lockKind: lock.kind, isTrial, planStatus: plan?.status ?? null })) {
    return <NoticeWithBuyRoute {...props} copy={copy} lock={lock} isTrial={isTrial} planStatus={plan?.status ?? null} />;
  }
  return <NoticeView {...props} copy={copy} />;
}

function NoticeSkeleton({ variant = 'card', className = '' }: { variant?: 'card' | 'inline'; className?: string }) {
  return (
    <div
      aria-busy="true"
      className={`bz-skeleton ${variant === 'card' ? 'h-[132px] rounded-[24px]' : 'h-[56px] rounded-[16px]'} ${className}`}
    />
  );
}

function NoticeWithBuyRoute(
  props: PlanLockedNoticeProps & { copy: Copy; lock: ModuleLock; isTrial: boolean; planStatus: string | null },
) {
  const { module, locale, businessName, copy, lock, isTrial, planStatus } = props;
  const { data, isLoading } = useModuleOverview(locale);
  // Wait for the answer so the first button does not change under the cursor.
  if (isLoading) return <NoticeSkeleton variant={props.variant} className={props.className} />;
  const buy = lockedBuyRoute({ module, lockKind: lock.kind, isTrial, planStatus, overview: data });
  const row = data?.rows.find((r) => r.key === module);
  const lockedNote = row?.status === 'locked' ? row.note : null;
  const inBasket = data?.basket?.items.some((i) => i.key === module) ?? false;
  if (lock.kind === 'membership') return <NoticeView {...props} copy={lockedNote ? { ...copy, body: lockedNote } : copy} />;
  return (
    <NoticeView
      {...props}
      copy={buy ? withBuyRoute(copy, buy, lock, module, locale, businessName, lockedNote, inBasket) : copy}
    />
  );
}

function NoticeView({
  module,
  variant = 'card',
  note,
  surface = 'canvas',
  className = '',
  copy,
}: PlanLockedNoticeProps & { copy: Copy }) {
  const Icon = AI_MODULES.has(module) ? Sparkles : Lock;

  const primary = copy.action ? (
    <a href={copy.action.href} rel={copy.action.nofollow ? 'nofollow' : undefined} className="bz-btn-primary">
      {copy.action.label}
    </a>
  ) : null;
  const secondary = copy.secondary ? (
    <a href={copy.secondary.href} className="bz-btn-ghost">
      {copy.secondary.label}
    </a>
  ) : null;
  const action =
    primary || secondary ? (
      <div
        className={`flex flex-wrap items-center gap-2 ${variant === 'inline' ? 'shrink-0 self-start sm:self-center' : ''}`}
      >
        {primary}
        {secondary}
      </div>
    ) : null;

  if (variant === 'inline') {
    return (
      <div
        role="note"
        className={`flex flex-col gap-3 rounded-[16px] p-3.5 sm:flex-row sm:items-center ${
          surface === 'white' ? 'bg-white' : 'bg-pn-canvas'
        } ${className}`}
      >
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span
            aria-hidden="true"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pn-accent text-pn-olive"
          >
            <Icon size={15} strokeWidth={2} />
          </span>
          <p className="min-w-0 text-[13px] leading-[1.5] text-pn-ink">
            {copy.body}
            {note && <span className="block text-[#737373]">{note}</span>}
          </p>
        </div>
        {action}
      </div>
    );
  }

  return (
    <section role="note" className={`bz-card flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:p-6 ${className}`}>
      <span
        aria-hidden="true"
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pn-accent text-pn-olive"
      >
        <Icon size={18} strokeWidth={2} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="pn-card-title">{copy.title}</h2>
        <p className="mt-1.5 text-[14px] leading-[1.55] text-[#737373]">{copy.body}</p>
        {note && <p className="mt-1 text-[14px] leading-[1.55] text-[#737373]">{note}</p>}
        {action && <div className="mt-4">{action}</div>}
      </div>
    </section>
  );
}
