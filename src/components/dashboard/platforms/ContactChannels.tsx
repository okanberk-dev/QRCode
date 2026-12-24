import Link from 'next/link';
import type { PlatformLinkStatus } from '@/lib/platform-link-status';
import { PlatformLogo } from './PlatformLogo';
import { platformPageHref } from './platform-href';

/** Instagram, Facebook and WhatsApp links of the customer page: logo, name, one word. */
export function ContactChannels({
  statuses,
  locale,
  restaurantId,
}: {
  statuses: PlatformLinkStatus[];
  locale: 'tr' | 'en';
  restaurantId: string;
}) {
  const isTr = locale === 'tr';
  return (
    <ul className="pn-list -my-1.5">
      {statuses.map(({ platform, state }) => (
        <li key={platform.slug}>
          <Link
            href={platformPageHref(locale, platform.slug, restaurantId)}
            prefetch={false}
            className="pn-list-row !min-h-[56px] !py-2"
          >
            <PlatformLogo platform={platform} size={32} />
            <span className="min-w-0 flex-1 text-[15px] font-medium text-pn-ink">{platform.name}</span>
            {state === 'missing' ? (
              <span className="shrink-0 text-[14px] text-pn-ink underline underline-offset-4">{isTr ? 'Ekle' : 'Add'}</span>
            ) : state === 'issue' ? (
              <span className="shrink-0 text-[14px] text-pn-negative">{isTr ? 'Açılmıyor' : 'Does not open'}</span>
            ) : (
              <span className="shrink-0 text-[14px] text-pn-muted">{isTr ? 'Bağlı' : 'Connected'}</span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default ContactChannels;
