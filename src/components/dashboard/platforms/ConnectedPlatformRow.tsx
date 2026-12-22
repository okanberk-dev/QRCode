import Link from 'next/link';
import { ChevronRight, ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui';
import { describePlatformLinkStatus, type PlatformLinkStatus } from '@/lib/platform-link-status';
import { PlatformLogo } from './PlatformLogo';
import { platformPageHref } from './platform-href';

/**
 * A review platform with a saved link: is it working, how many customers
 * went on to it in the last 30 days, open the page itself, edit the link.
 * The whole row opens the edit page (stretched link); "open the page" sits
 * above it.
 */
export function ConnectedPlatformRow({
  status,
  opens,
  locale,
  restaurantId,
  nowMs,
}: {
  status: PlatformLinkStatus;
  /** Customers sent there in the last 30 days; undefined hides the number. */
  opens?: number;
  locale: 'tr' | 'en';
  restaurantId: string;
  /** Reference time for "2 saat önce", so server and client text match. */
  nowMs: number;
}) {
  const isTr = locale === 'tr';
  const { platform, state, url } = status;
  const issue = state === 'issue';
  const quiet = state === 'off' || state === 'locked';
  const count = (opens ?? 0).toLocaleString(isTr ? 'tr-TR' : 'en-US');
  const people = isTr ? 'müşteri' : opens === 1 ? 'customer' : 'customers';
  const canOpen = Boolean(url) && /^https?:\/\//i.test(url ?? '');
  const editable = state !== 'locked';

  const name = editable ? (
    <Link
      href={platformPageHref(locale, platform.slug, restaurantId)}
      className="outline-none after:absolute after:inset-0 after:rounded-[16px] focus-visible:after:shadow-[inset_0_0_0_2px_var(--color-pn-ink)]"
    >
      {platform.name}
      <span className="sr-only">{isTr ? ', linki düzenle' : ', edit link'}</span>
    </Link>
  ) : (
    platform.name
  );

  return (
    <li>
      <div
        className={`relative -mx-3 flex items-center gap-3.5 rounded-[16px] px-3 py-3.5 transition-colors duration-200 sm:gap-4 ${
          editable ? 'has-[a:hover]:bg-[var(--pn-list-hover,#F6F6F6)]' : ''
        }`}
      >
        <PlatformLogo platform={platform} size={40} className={quiet ? 'opacity-50 grayscale' : ''} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-[15px] font-medium leading-5 text-pn-ink">{name}</h3>
            {status.isDefault && (
              <Badge kind="lime" dot={false}>
                {isTr ? 'Varsayılan' : 'Default'}
              </Badge>
            )}
          </div>
          <p className={`mt-1 break-words text-[13px] leading-[1.45] ${issue ? 'text-[#C4271B]' : 'text-[#737373]'}`}>
            {describePlatformLinkStatus(status, locale, nowMs)}
          </p>
          {opens !== undefined && !quiet && (
            <p className="mt-0.5 text-[13px] leading-[1.45] text-[#737373] sm:hidden">
              {isTr ? `30 günde ${count} müşteri geçti` : `${count} ${people} in 30 days`}
            </p>
          )}
        </div>
        {opens !== undefined && !quiet && (
          <div className="hidden shrink-0 text-right sm:block">
            <p className="text-[15px] font-medium leading-5 text-pn-ink">
              {count} {people}
            </p>
            <p className="mt-1 text-[13px] leading-[1.45] text-[#737373]">{isTr ? 'son 30 günde' : 'last 30 days'}</p>
          </div>
        )}
        <div className="flex shrink-0 items-center gap-1">
          {canOpen && (
            <a
              href={url as string}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={isTr ? `${platform.name} sayfasını yeni sekmede aç` : `Open the ${platform.name} page in a new tab`}
              title={isTr ? 'Sayfayı aç' : 'Open the page'}
              className="relative z-[1] flex h-11 w-11 items-center justify-center rounded-full text-[#737373] transition-colors hover:bg-pn-accent hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
            >
              <ExternalLink size={17} aria-hidden="true" />
            </a>
          )}
          {editable && <ChevronRight size={18} className="text-[#8A8A8A]" aria-hidden="true" />}
        </div>
      </div>
    </li>
  );
}

export default ConnectedPlatformRow;
