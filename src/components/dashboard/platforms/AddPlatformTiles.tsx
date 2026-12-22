import Link from 'next/link';
import { Lock, Plus } from 'lucide-react';
import type { PlatformLinkStatus } from '@/lib/platform-link-status';
import { PlatformLogo } from './PlatformLogo';
import { platformPageHref } from './platform-href';

const TILE =
  'flex h-full min-h-[104px] flex-col justify-between gap-3 rounded-[18px] bg-pn-canvas p-3.5 text-left';
const CORNER =
  'flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-pn-ink transition-colors duration-200 max-sm:bg-[#F6F6F6]';

/**
 * Platforms without a link yet, as small logo tiles: adding one is an
 * option, not a missing task, so there is no "eksik" row per platform.
 * Locked ones (module off) keep their place but cannot be opened.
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
    <ul role="list" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
      {statuses.map(({ platform, state }) => {
        const locked = state === 'locked';
        const body = (
          <>
            <span className="flex items-start justify-between gap-2">
              <PlatformLogo platform={platform} size={36} className={locked ? 'opacity-50 grayscale' : ''} />
              <span
                aria-hidden="true"
                className={`${CORNER} ${locked ? 'text-[#8A8A8A]' : 'group-hover:bg-pn-accent group-hover:text-white'}`}
              >
                {locked ? <Lock size={14} /> : <Plus size={16} />}
              </span>
            </span>
            <span className={`text-balance text-[14px] font-medium leading-[1.25] ${locked ? 'text-[#737373]' : 'text-pn-ink'}`}>
              {platform.name}
              <span className="sr-only">{locked ? (isTr ? ', kapalı' : ', off') : isTr ? ', ekle' : ', add'}</span>
            </span>
          </>
        );
        return (
          <li key={platform.slug}>
            {locked ? (
              <div className={TILE}>{body}</div>
            ) : (
              <Link
                href={platformPageHref(locale, platform.slug, restaurantId)}
                className={`group ${TILE} transition-colors duration-200 hover:bg-[#EDEDED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-2`}
              >
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default AddPlatformTiles;
