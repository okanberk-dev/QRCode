import Link from 'next/link';
import { platformRowText, type PlatformLinkStatus } from '@/lib/platform-link-status';
import { PlatformLogo } from './PlatformLogo';
import { platformPageHref } from './platform-href';

/**
 * One platform as one link: logo, name and one line that says in words how it
 * is doing. Opening the outside page, the date of the last check and the
 * reason of a failure are on the platform's own page. A platform that is
 * closed for the business is a plain row.
 */
export function ConnectedPlatformRow({
  status,
  opens,
  locale,
  restaurantId,
}: {
  status: PlatformLinkStatus;
  /** Customers sent there in the last 30 days. */
  opens?: number;
  locale: 'tr' | 'en';
  restaurantId: string;
}) {
  const { platform, state } = status;
  const quiet = state === 'off' || state === 'locked';
  const body = (
    <>
      <PlatformLogo platform={platform} size={40} className={quiet ? 'opacity-50 grayscale' : ''} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium leading-5 text-pn-ink">{platform.name}</span>
        <span className={`mt-0.5 block text-[13px] leading-[1.45] ${state === 'issue' ? 'text-pn-negative' : 'text-pn-muted'}`}>
          {platformRowText(status, opens, locale)}
        </span>
      </span>
    </>
  );
  return (
    <li>
      {state === 'locked' ? (
        <div className="pn-list-row">{body}</div>
      ) : (
        <Link href={platformPageHref(locale, platform.slug, restaurantId)} prefetch={false} className="pn-list-row">
          {body}
        </Link>
      )}
    </li>
  );
}

export default ConnectedPlatformRow;
