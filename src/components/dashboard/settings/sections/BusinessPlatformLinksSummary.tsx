'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import PlanLockedNotice from '@/components/dashboard/plan/PlanLockedNotice';
import { ConnectedPlatformRow } from '@/components/dashboard/platforms/ConnectedPlatformRow';
import { SettingsCard } from '../SettingsCard';
import { useFocusClearance } from '@/components/dashboard/platforms/useFocusClearance';
import {
  computePlatformLinkStatuses,
  describeRouting,
  sortPlatformLinkStatuses,
  type LatestCheckLite,
  type PlatformLinkRow,
} from '@/lib/platform-link-status';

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
    <div className={`space-y-3 ${FOCUS_CLEARANCE}`} data-focus-clearance>
      <SettingsCard title={isTr ? 'Yorum sayfaları' : 'Review pages'}>
        {linked.length > 0 ? (
          <ul className="pn-list -mt-3" aria-busy={checks === null || undefined}>
            {linked.map((status) => (
              <ConnectedPlatformRow key={status.platform.slug} status={status} locale={locale} restaurantId={restaurant.id} />
            ))}
          </ul>
        ) : (
          <p className="text-[14px] leading-[1.5] text-pn-muted">
            {isTr
              ? 'Yüksek puan veren müşterinin geçeceği bir yorum sayfası yok. Google ile başlayın.'
              : 'There is no review page for customers with a high rating yet. Start with Google.'}
          </p>
        )}
        <Link href={overviewHref} className="bz-btn-primary mt-4">
          {isTr ? 'Platform bağlantılarını aç' : 'Open platform links'}
        </Link>
        {restaurant.externalPlatformsEnabled === false && (
          <PlanLockedNotice
            module="externalPlatforms"
            locale={locale}
            variant="inline"
            className="mt-4"
            note={isTr ? 'Kayıtlı bağlantılar korunur.' : 'Saved links are kept.'}
          />
        )}
      </SettingsCard>

      <SettingsCard title={isTr ? 'Yüksek puandan sonra' : 'After a high rating'}>
        <p className="max-w-[62ch] text-[14px] leading-[1.5] text-pn-muted">{describeRouting(restaurant, checks, locale)}</p>
        <Link
          href={`${overviewHref}#yonlendirme`}
          aria-label={isTr ? 'Müşteri yönlendirmesini değiştir' : 'Change customer routing'}
          className="mt-2 inline-flex min-h-[44px] items-center text-[14px] text-pn-ink underline underline-offset-4"
        >
          {isTr ? 'Değiştir' : 'Change'}
        </Link>
      </SettingsCard>
    </div>
  );
}

export default BusinessPlatformLinksSummary;
