'use client';

import { Lock, Sparkles } from 'lucide-react';
import { SUPPORT_EMAIL } from '@/lib/company-constants';
import { FRANCHISE_CONTACT_PATH } from '@/lib/plan-catalog';
import type { ModuleLock } from '@/lib/plan-upsell';
import { usePlanLock } from './usePlanContext';

/**
 * Notice for a plan module that is off for a business (CLAUDE.md §5.2). It
 * names a plan and price only when a plan really turns the module on
 * (src/lib/plan-upsell.ts); the button opens the Modüller page with that plan
 * marked (`?add=`), where the whole payment is shown, extra businesses
 * included. It offers a meeting when only Franchise has the module, asks the
 * owner to write to us or a team member to ask the owner, and shows nothing to
 * viewers. The screen around it stays read-only; this only explains why.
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
  action: { label: string; href: string } | null;
}

function noticeCopy(
  lock: ModuleLock,
  module: LockedModule,
  locale: 'tr' | 'en',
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
    case 'upgrade': {
      const n = lock.businesses;
      const price = tr
        ? `${n > 1 ? `${n} işletmeniz için ` : ''}${lock.price}/ay`
        : `${lock.price}/mo${n > 1 ? ` for your ${n} businesses` : ''}`;
      const body = tr
        ? `${label} ${lock.planName} paketinde var (${price}). Paketi seçince ${where} hemen açılır.`
        : `${label} ${be} included in the ${lock.planName} plan (${price}). Choose the plan and ${
            plural ? 'they turn' : 'it turns'
          } on ${where} right away.`;
      return {
        title,
        body,
        action: {
          label: tr ? 'Paketleri gör' : 'See plans',
          href: `/${locale}/dashboard/modules?add=${module}`,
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
            ? `${label} ${lock.planName} paketinde var. Açmak için işletme sahibinin bu paketi seçmesi gerekiyor.`
            : `${label} ${be} included in the ${lock.planName} plan. To turn ${plural ? 'them' : 'it'} on, the business owner needs to choose the plan.`
          : tr
            ? 'Bu modülü açmak için işletme sahibinin bir paket seçmesi gerekiyor.'
            : 'To turn this module on, the business owner needs to choose a plan.',
        action: null,
      };
  }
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
  const { ready, lock } = usePlanLock(module, locale);

  if (!ready) return <NoticeSkeleton variant={variant} className={className} />;

  const copy = noticeCopy(lock, module, locale, businessName, showForViewers);
  if (!copy) return null;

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

function NoticeView({
  module,
  variant = 'card',
  note,
  surface = 'canvas',
  className = '',
  copy,
}: PlanLockedNoticeProps & { copy: Copy }) {
  const Icon = AI_MODULES.has(module) ? Sparkles : Lock;

  const action = copy.action ? (
    <a
      href={copy.action.href}
      className={`bz-btn-primary ${variant === 'inline' ? 'shrink-0 self-start sm:self-center' : ''}`}
    >
      {copy.action.label}
    </a>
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
            {note && <span className="block text-pn-muted">{note}</span>}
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
        <p className="mt-1.5 text-[14px] leading-[1.55] text-pn-muted">{copy.body}</p>
        {note && <p className="mt-1 text-[14px] leading-[1.55] text-pn-muted">{note}</p>}
        {action && <div className="mt-4">{action}</div>}
      </div>
    </section>
  );
}
