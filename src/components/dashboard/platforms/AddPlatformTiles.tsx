import Link from 'next/link';
import type { PlatformLinkStatus } from '@/lib/platform-link-status';
import { PlatformLogo } from './PlatformLogo';
import { platformPageHref } from './platform-href';

const CHOICE = 'inline-flex min-h-[44px] items-center gap-2.5 rounded-full border border-pn-line py-1 pl-2 pr-4 text-[14px]';

/**
 * Platforms without a link yet, as plain choices: adding one is an option,
 * not a missing task, so there is no "eksik" row per platform. Locked ones
 * (module off) keep their place but cannot be opened.
 */
export function AddPlatformTiles({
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
    <ul role="list" className="flex flex-wrap gap-2">
      {statuses.map(({ platform, state }) => (
        <li key={platform.slug}>
          {state === 'locked' ? (
            <span className={`${CHOICE} text-pn-muted`}>
              <PlatformLogo platform={platform} size={28} className="opacity-50 grayscale" />
              {platform.name}
              <span className="sr-only">{isTr ? ', kapalı' : ', off'}</span>
            </span>
          ) : (
            <Link
              href={platformPageHref(locale, platform.slug, restaurantId)}
              prefetch={false}
              className={`${CHOICE} bg-white font-medium text-pn-ink transition-colors duration-150 hover:border-pn-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-2`}
            >
              <PlatformLogo platform={platform} size={28} />
              {platform.name}
              <span className="sr-only">{isTr ? ', ekle' : ', add'}</span>
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

export default AddPlatformTiles;
