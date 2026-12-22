'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import PlanLockedNotice from '@/components/dashboard/plan/PlanLockedNotice';
import { ConnectedPlatformRow } from '@/components/dashboard/platforms/ConnectedPlatformRow';
import { PlatformCard } from '@/components/dashboard/platforms/PlatformCard';
import { useFocusClearance } from '@/components/dashboard/platforms/useFocusClearance';
import {
  computePlatformLinkStatuses,
  describeLinkSummary,
  describeRouting,
  sortPlatformLinkStatuses,
  summarizePlatformLinks,
  type LatestCheckLite,
  type PlatformLinkRow,
} from '@/lib/platform-link-status';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2! focus-visible:ring-pn-accent focus-visible:ring-offset-2';

// WCAG 2.4.11 (focus not obscured): keyboard-focused controls keep clear of
// the sticky topbar and the fixed mobile bottom nav — same pattern as the
// platform pages (useFocusClearance reads these scroll margins).
const FOCUS_CLEARANCE =
  '[&_:is(a,button)]:scroll-mt-24 [&_:is(a,button)]:scroll-mb-[calc(var(--dash-bottom-nav-h,0px)+16px)]';

export type PlatformLinksSummaryRestaurant = PlatformLinkRow & {
  id: string;
  redirectMinRating?: number | null;
};

interface BusinessPlatformLinksSummaryProps {
  restaurant: PlatformLinksSummaryRestaurant;
  locale: 'tr' | 'en';
  /** Latest check per provider; `null` while the parent is still loading them. */
  checks: Record<string, LatestCheckLite> | null;
  /** Reference time for "2 saat önce" (SSR-stable). */
  nowMs: number;
}

/**
 * Settings → "Platform bağlantıları" tab: the connected review platforms and
 * the routing rule in one sentence, both edited on the platform links page.
 * No inline URL editing here (two forms for the same fields would drift).
 */
export function BusinessPlatformLinksSummary({
  restaurant,
  locale,
  checks,
  nowMs,
}: BusinessPlatformLinksSummaryProps) {
  const isTr = locale === 'tr';
  useFocusClearance();

  const reviewStatuses = useMemo(
    () => computePlatformLinkStatuses(restaurant, checks ?? {}, { categories: ['review'] }),
    [restaurant, checks],
  );
  const linked = useMemo(
    () => sortPlatformLinkStatuses(reviewStatuses.filter((status) => status.url !== null), restaurant.category),
    [reviewStatuses, restaurant.category],
  );

  const overviewHref = `/${locale}/dashboard/platforms?restaurantId=${encodeURIComponent(restaurant.id)}`;

  return (
    <div className={`space-y-2.5 ${FOCUS_CLEARANCE}`} data-focus-clearance>
      {restaurant.externalPlatformsEnabled === false && (
        <PlanLockedNotice
          module="externalPlatforms"
          locale={locale}
          variant="inline"
          surface="white"
          note={isTr ? 'Kayıtlı linkler korunur.' : 'Saved links are kept.'}
        />
      )}

      <PlatformCard
        titleId="bpls-review-title"
        title={isTr ? 'Bağlı platformlar' : 'Connected platforms'}
        description={describeLinkSummary(summarizePlatformLinks(linked), locale)}
        headingLevel={3}
        actions={
          <Link
            href={overviewHref}
            className={`bz-btn-primary inline-flex min-h-[44px] w-full items-center justify-center sm:w-auto ${FOCUS_RING}`}
          >
            {isTr ? 'Düzenle' : 'Edit'}
          </Link>
        }
      >
        {linked.length > 0 ? (
          <ul className="pn-list -mb-2 -mt-2" aria-busy={checks === null || undefined}>
            {linked.map((status) => (
              <ConnectedPlatformRow
                key={status.platform.slug}
                status={status}
                locale={locale}
                restaurantId={restaurant.id}
                nowMs={nowMs}
              />
            ))}
          </ul>
        ) : (
          <p className="text-[14px] leading-[1.6] text-[#737373]">
            {isTr
              ? 'Yüksek puan veren müşterinin geçeceği bir yorum sayfası yok. Google ile başlayın.'
              : 'There is no review page for customers with a high rating yet. Start with Google.'}
          </p>
        )}
      </PlatformCard>

      <PlatformCard
        titleId="bpls-routing-title"
        title={isTr ? 'Müşteri yönlendirme' : 'Customer routing'}
        headingLevel={3}
        actions={
          <Link
            href={`${overviewHref}#yonlendirme`}
            aria-label={isTr ? 'Müşteri yönlendirmesini değiştir' : 'Change customer routing'}
            className={`bz-btn-ghost inline-flex min-h-[44px] w-full items-center justify-center text-[14px] sm:w-auto ${FOCUS_RING}`}
          >
            {isTr ? 'Değiştir' : 'Change'}
          </Link>
        }
      >
        <p className="text-[14px] leading-[1.6] text-[#525252]">{describeRouting(restaurant, checks, locale)}</p>
      </PlatformCard>
    </div>
  );
}

export default BusinessPlatformLinksSummary;
