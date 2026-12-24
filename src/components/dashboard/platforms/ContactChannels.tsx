import Link from 'next/link';
import { ChevronRight, Plus } from 'lucide-react';
import { describePlatformLinkStatus, type PlatformLinkStatus } from '@/lib/platform-link-status';
import { PlatformLogo } from './PlatformLogo';
import { platformPageHref } from './platform-href';

/** Instagram, Facebook and WhatsApp links of the customer page, one line each. */
export function ContactChannels({
  statuses,
  locale,
  restaurantId,
  nowMs,
}: {
  statuses: PlatformLinkStatus[];
  locale: 'tr' | 'en';
  restaurantId: string;
  nowMs: number;
}) {
  const isTr = locale === 'tr';
  return (
    <ul className="pn-list -my-1.5">
      {statuses.map((status) => {
        const { platform, state } = status;
        const missing = state === 'missing';
        const issue = state === 'issue';
        return (
          <li key={platform.slug}>
            <Link
              href={platformPageHref(locale, platform.slug, restaurantId)}
              className="pn-list-row !min-h-[60px] !py-2.5"
            >
              <PlatformLogo platform={platform} size={34} />
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-medium leading-5 text-pn-ink">{platform.name}</span>
                {issue && (
                  <span className="mt-0.5 block text-[13px] leading-[1.4] text-pn-negative">
                    {describePlatformLinkStatus(status, locale, nowMs)}
                  </span>
                )}
              </span>
              {missing ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-pn-ink">
                  <Plus size={15} aria-hidden="true" />
                  {isTr ? 'Ekle' : 'Add'}
                </span>
              ) : (
                <ChevronRight size={18} className="shrink-0 text-pn-muted" aria-hidden="true" />
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default ContactChannels;
