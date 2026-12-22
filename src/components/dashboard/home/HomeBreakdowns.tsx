import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowUpRight, Link2, Star } from 'lucide-react';
import { PlatformLogo } from '@/components/dashboard/platforms/PlatformLogo';
import { getManageablePlatformByProvider } from '@/lib/platform-management';
import { formatQrRating, qrPointLabel } from '@/lib/qr-performance';
import type { HomePoint, PlatformOpen, StarBucket } from '@/lib/home-overview';

/**
 * Breakdown cards of a period, shared by the owner home and analytics: how
 * the stars split, which QR points bring ratings and which review pages
 * customers opened. Same row language in all three: name, number, slim bar.
 */
function Shell({
  id,
  title,
  href,
  openLabel,
  children,
}: {
  id: string;
  title: string;
  /** "Open the page" arrow; left out on the page it would open. */
  href?: string;
  openLabel?: string;
  children: ReactNode;
}) {
  return (
    <section className="bz-card flex min-w-0 flex-col p-5 sm:p-6" aria-labelledby={id}>
      <header className={`flex items-start justify-between gap-3 ${href ? '' : 'mb-3'}`}>
        <h2 id={id} className={`pn-card-title text-pn-ink ${href ? 'min-h-[44px] pt-1' : ''}`}>
          {title}
        </h2>
        {href && (
          <Link href={href} className="pn-arrow-btn" aria-label={openLabel}>
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}

/** Red only for the ratings an owner has to act on. */
const STAR_BAR: Record<StarBucket['stars'], string> = {
  5: 'var(--color-pn-ink)',
  4: 'var(--color-pn-ink)',
  3: '#A3A3A3',
  2: '#D92D20',
  1: '#D92D20',
};

const num = (isTr: boolean) => (n: number) => n.toLocaleString(isTr ? 'tr-TR' : 'en-US');
const percent = (isTr: boolean) => (n: number) => (isTr ? `%${n}` : `${n}%`);

export function StarsCard({ stars, href, isTr }: { stars: { total: number; buckets: StarBucket[] }; href?: string; isTr: boolean }) {
  const fmt = num(isTr);
  const pct = percent(isTr);
  const max = Math.max(1, ...stars.buckets.map((b) => b.count));
  return (
    <Shell
      id="breakdown-stars"
      title={isTr ? 'Puan dağılımı' : 'How the stars split'}
      href={href}
      openLabel={isTr ? 'Analitiği aç' : 'Open analytics'}
    >
      <ul className="flex flex-1 flex-col justify-between gap-1 pt-1">
        {stars.buckets.map((b) => (
          <li key={b.stars} className="grid min-h-[36px] grid-cols-[34px_minmax(0,1fr)_34px_46px] items-center gap-3 text-[14px]">
            <span className="inline-flex items-center gap-1 font-medium text-pn-ink">
              {b.stars}
              <Star size={13} strokeWidth={0} className="fill-current text-[#8A8A8A]" aria-hidden="true" />
              <span className="sr-only">{isTr ? 'yıldız' : 'stars'}</span>
            </span>
            <span className="pn-share" aria-hidden="true">
              <span style={{ width: `${(b.count / max) * 100}%`, background: STAR_BAR[b.stars] }} />
            </span>
            <span className="text-right font-medium text-pn-ink">{fmt(b.count)}</span>
            <span className="text-right text-[#737373]">{pct(b.share)}</span>
          </li>
        ))}
      </ul>
    </Shell>
  );
}

export function PointsCard({ points, href, isTr }: { points: HomePoint[]; href: string; isTr: boolean }) {
  const locale = isTr ? 'tr' : 'en';
  const fmt = num(isTr);
  const max = Math.max(1, ...points.map((p) => p.ratings));
  // Without labels every rating lands in one nameless row: say what a label
  // would show instead of a one-row chart.
  const labelled = points.some((p) => p.label !== null);
  return (
    <Shell
      id="breakdown-points"
      title={isTr ? 'Puanlar nereden geliyor' : 'Where ratings come from'}
      href={href}
      openLabel={isTr ? 'QR kodlarını aç' : 'Open QR codes'}
    >
      {labelled ? (
        <ul className="flex flex-1 flex-col gap-3.5 pt-1">
          {points.map((p) => (
            <li key={p.label ?? 'none'}>
              <span className="flex items-baseline justify-between gap-3 text-[14px]">
                <span className="min-w-0 truncate font-medium text-pn-ink">{qrPointLabel(p.label, locale)}</span>
                <span className="shrink-0 text-[#737373]">
                  <span className="font-medium text-pn-ink">{fmt(p.ratings)}</span>{' '}
                  {isTr ? 'puan, ort.' : p.ratings === 1 ? 'rating, avg' : 'ratings, avg'} {formatQrRating(p.avg, locale)}
                </span>
              </span>
              <span className="pn-share mt-2" aria-hidden="true">
                <span style={{ width: `${(p.ratings / max) * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pt-1 text-[14px] leading-[1.55] text-[#737373]">
          {isTr
            ? 'QR kodlarınıza "Masa 1" ya da "Kasa" gibi bir etiket verin; hangi noktanın daha çok ve daha iyi puan topladığı burada görünür.'
            : 'Give your QR codes a label such as “Table 1” or “Counter” and this card shows which spot collects more, and better, ratings.'}
        </p>
      )}
    </Shell>
  );
}

export function PlatformsCard({
  platforms,
  href,
  isTr,
  limit = 4,
}: {
  platforms: { total: number; items: PlatformOpen[] };
  href?: string;
  isTr: boolean;
  limit?: number;
}) {
  const fmt = num(isTr);
  const pct = percent(isTr);
  return (
    <Shell
      id="breakdown-platforms"
      title={isTr ? 'Açılan yorum sayfaları' : 'Review pages opened'}
      href={href}
      openLabel={isTr ? 'Platform bağlantılarını aç' : 'Open platform links'}
    >
      {platforms.items.length > 0 ? (
        <ul className="pn-list -mt-1.5 flex-1">
          {platforms.items.slice(0, limit).map((p) => {
            const def = getManageablePlatformByProvider(p.platform);
            return (
              <li key={p.platform} className="pn-list-row !min-h-[56px] !py-2">
                {def ? (
                  <PlatformLogo platform={def} size={34} />
                ) : (
                  <span className="pn-row-icon !h-9 !w-9" aria-hidden="true">
                    <Link2 size={16} />
                  </span>
                )}
                <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-pn-ink">{def?.name ?? p.platform}</span>
                <span className="shrink-0 text-[14px] font-medium text-pn-ink">{fmt(p.count)}</span>
                <span className="w-[42px] shrink-0 text-right text-[14px] text-[#737373]">{pct(p.share)}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="pt-1 text-[14px] leading-[1.55] text-[#737373]">
          {isTr
            ? 'Bu dönemde yüksek puan veren bir müşteri yorum sayfasına geçmedi.'
            : 'No customer went on to a review page in this period.'}
        </p>
      )}
    </Shell>
  );
}

/** The three side by side, under the rating overview of the home page. */
export function HomeBreakdowns({
  stars,
  points,
  platforms,
  analyticsHref,
  qrHref,
  platformsHref,
  isTr,
}: {
  stars: { total: number; buckets: StarBucket[] };
  points: HomePoint[];
  platforms: { total: number; items: PlatformOpen[] };
  analyticsHref: string;
  qrHref: string;
  platformsHref: string;
  isTr: boolean;
}) {
  return (
    <div className="grid gap-2.5 md:grid-cols-2 lg:grid-cols-3">
      <StarsCard stars={stars} href={analyticsHref} isTr={isTr} />
      <PointsCard points={points} href={qrHref} isTr={isTr} />
      <PlatformsCard platforms={platforms} href={platformsHref} isTr={isTr} />
    </div>
  );
}

export default HomeBreakdowns;
