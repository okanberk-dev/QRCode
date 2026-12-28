import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { verifyJwt } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getScopedRestaurantIdsForUserPayload } from '@/lib/panel-access';
import { latestChecksForRestaurants } from '@/lib/platform-link-test';
import { lastDaysWindow } from '@/lib/period-window';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { describeRatingChange, HAS_EMAIL, type ChangeText } from '@/lib/feedback-metrics';
import { PageHeader } from '@/components/ui';
import PrintButton from './PrintButton';
import { panelTitle } from '@/lib/panel-title';

export const dynamic = 'force-dynamic';

export const generateMetadata = panelTitle('Şube raporu', 'Branch report');

const DAY_MS = 24 * 60 * 60 * 1000;
const PERIODS = [7, 30, 90] as const;

interface Row {
  id: string;
  name: string;
  isActive: boolean;
  reviews: number;
  avg: number | null;
  prevAvg: number | null;
  low: number;
  /** Low ratings whose customer left an e-mail (only those can be answered). */
  answerable: number;
  replied: number;
  scans: number;
  redirects: number;
  brokenLinks: number;
}

function countMap(rows: Array<{ restaurantId: string | null; _count: unknown }>): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) {
    if (!r.restaurantId) continue;
    out.set(r.restaurantId, typeof r._count === 'object' && r._count ? Number((r._count as { _all?: number })._all ?? 0) : 0);
  }
  return out;
}

/**
 * Franchise report (Stage 176): every business of the workspace side by side
 * for a period, printable as a PDF from the browser. Same numbers as the
 * inbox and the analytics page (§58): low rating = 1–3★; answered = of the
 * low ratings whose customer left an e-mail, those with at least one reply.
 */
export default async function FranchiseReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ days?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = rawLocale === 'en' ? 'en' : 'tr';
  const isTr = locale === 'tr';
  const sp = await searchParams;
  const days = PERIODS.find((d) => String(d) === sp.days) ?? 30;

  const token = (await cookies()).get('user_token')?.value;
  const payload = token ? await verifyJwt(token) : null;
  if (!payload || typeof payload.userId !== 'string') {
    redirect(`/${locale}/auth/login?next=/${locale}/dashboard/restaurants/report`);
  }
  const ids = await getScopedRestaurantIdsForUserPayload({
    userId: payload.userId,
    role: payload.role,
    email: payload.email,
  });

  const now = Date.now();
  const { start, prevStart, prevEnd } = lastDaysWindow(days, new Date(now), resolveDisplayTimeZone());
  const where = { restaurantId: { in: ids } };

  const [restaurants, current, previous, low, answerable, replied, scans, redirects] =
    ids.length > 0
      ? await prisma.$transaction([
          prisma.restaurant.findMany({
            where: { id: { in: ids } },
            select: { id: true, name: true, isActive: true },
            orderBy: { name: 'asc' },
          }),
          prisma.feedback.groupBy({
            by: ['restaurantId'],
            where: { ...where, createdAt: { gte: start } },
            _count: { _all: true },
            _avg: { rating: true },
            orderBy: { restaurantId: 'asc' },
          }),
          prisma.feedback.groupBy({
            by: ['restaurantId'],
            where: { ...where, createdAt: { gte: prevStart, lte: prevEnd } },
            _avg: { rating: true },
            orderBy: { restaurantId: 'asc' },
          }),
          prisma.feedback.groupBy({
            by: ['restaurantId'],
            where: { ...where, createdAt: { gte: start }, rating: { lte: 3 } },
            _count: { _all: true },
            orderBy: { restaurantId: 'asc' },
          }),
          prisma.feedback.groupBy({
            by: ['restaurantId'],
            where: { ...where, createdAt: { gte: start }, rating: { lte: 3 }, redirected: false, ...HAS_EMAIL },
            _count: { _all: true },
            orderBy: { restaurantId: 'asc' },
          }),
          prisma.feedback.groupBy({
            by: ['restaurantId'],
            where: {
              ...where,
              createdAt: { gte: start },
              rating: { lte: 3 },
              redirected: false,
              ...HAS_EMAIL,
              replies: { some: {} },
            },
            _count: { _all: true },
            orderBy: { restaurantId: 'asc' },
          }),
          prisma.qrScan.groupBy({
            by: ['restaurantId'],
            where: { ...where, createdAt: { gte: start } },
            _count: { _all: true },
            orderBy: { restaurantId: 'asc' },
          }),
          prisma.platformRedirectEvent.groupBy({
            by: ['restaurantId'],
            where: { ...where, createdAt: { gte: start } },
            _count: { _all: true },
            orderBy: { restaurantId: 'asc' },
          }),
        ])
      : [[], [], [], [], [], [], [], []];
  const checks = ids.length > 0 ? await latestChecksForRestaurants(ids, new Date(now - 90 * DAY_MS)) : [];

  const currentById = new Map(current.map((r) => [r.restaurantId as string, r]));
  const prevById = new Map(previous.map((r) => [r.restaurantId as string, r._avg?.rating ?? null]));
  const lowById = countMap(low);
  const answerableById = countMap(answerable);
  const repliedById = countMap(replied);
  const scansById = countMap(scans);
  const redirectsById = countMap(redirects);
  const brokenById = new Map<string, number>();
  for (const c of checks) if (!c.ok) brokenById.set(c.restaurantId, (brokenById.get(c.restaurantId) ?? 0) + 1);

  const rows: Row[] = restaurants.map((r) => {
    const cur = currentById.get(r.id);
    const count = typeof cur?._count === 'object' && cur._count ? cur._count._all ?? 0 : 0;
    return {
      id: r.id,
      name: r.name,
      isActive: r.isActive,
      reviews: count,
      avg: cur?._avg?.rating ?? null,
      prevAvg: prevById.get(r.id) ?? null,
      low: lowById.get(r.id) ?? 0,
      answerable: answerableById.get(r.id) ?? 0,
      replied: repliedById.get(r.id) ?? 0,
      scans: scansById.get(r.id) ?? 0,
      redirects: redirectsById.get(r.id) ?? 0,
      brokenLinks: brokenById.get(r.id) ?? 0,
    };
  });
  const totals = rows.reduce(
    (t, r) => ({
      reviews: t.reviews + r.reviews,
      ratingSum: t.ratingSum + (r.avg ?? 0) * r.reviews,
      low: t.low + r.low,
      answerable: t.answerable + r.answerable,
      replied: t.replied + r.replied,
      scans: t.scans + r.scans,
      redirects: t.redirects + r.redirects,
      brokenLinks: t.brokenLinks + r.brokenLinks,
    }),
    { reviews: 0, ratingSum: 0, low: 0, answerable: 0, replied: 0, scans: 0, redirects: 0, brokenLinks: 0 },
  );

  const nf = new Intl.NumberFormat(isTr ? 'tr-TR' : 'en-US');
  const fmtAvg = (v: number | null) => (v == null ? '—' : v.toFixed(1).replace('.', isTr ? ',' : '.'));
  const answered = (part: number, whole: number) => (whole > 0 ? `${nf.format(part)}/${nf.format(whole)}` : '—');
  const dateFmt = new Intl.DateTimeFormat(isTr ? 'tr-TR' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: resolveDisplayTimeZone(),
  });
  const range = `${dateFmt.format(start)} - ${dateFmt.format(new Date(now))}`;

  const t = isTr
    ? {
        title: 'Şube raporu',
        description: `${range}. Ortalamanın yanındaki değişim önceki ${days} güne göredir.`,
        print: 'PDF olarak indir',
        businesses: 'İşletmeler',
        period: 'Dönem',
        days: (d: number) => `${d} gün`,
        cols: ['Şube', 'Puan', 'Ortalama', 'Düşük puan', 'Yanıtlanan', 'QR okutma', 'Yorum sayfasına geçen', 'Bozuk link'],
        total: 'Toplam',
        paused: 'Devre dışı',
        empty: 'Henüz işletmeniz yok.',
        note: 'Düşük puan 1-3 yıldızdır. Yanıtlanan sütunu, e-posta bırakan düşük puanlı müşterilerden kaçına yanıt yazdığınızı gösterir.',
      }
    : {
        title: 'Branch report',
        description: `${range}. The change next to the average is against the previous ${days} days.`,
        print: 'Download as PDF',
        businesses: 'Businesses',
        period: 'Period',
        days: (d: number) => `${d} days`,
        cols: ['Branch', 'Ratings', 'Average', 'Low ratings', 'Answered', 'QR scans', 'Went to a review page', 'Broken links'],
        total: 'Total',
        paused: 'Disabled',
        empty: 'No businesses yet.',
        note: 'Low ratings are 1-3 stars. Answered shows how many of the low-rating customers who left an e-mail you replied to.',
      };

  const change = (value: ChangeText | null) =>
    value && value.arrow ? (
      <span className={`ml-2 text-[13px] ${value.tone === 'good' ? 'text-pn-positive' : 'text-pn-negative'}`}>
        {value.arrow === '↑' ? '+' : '-'}
        {value.text}
      </span>
    ) : null;

  return (
    <div className="bz-print-area mx-auto max-w-[1440px] space-y-2.5 px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
      <PageHeader
        trail={[{ label: t.businesses, href: `/${locale}/dashboard/restaurants` }]}
        title={t.title}
        description={t.description}
        actions={
          <div className="bz-print-hide flex flex-wrap items-center gap-2">
            <nav className="flex flex-wrap items-center gap-2" aria-label={t.period}>
              {PERIODS.map((d) => (
                <Link
                  key={d}
                  href={`/${locale}/dashboard/restaurants/report?days=${d}`}
                  aria-current={d === days ? 'page' : undefined}
                  className={`inline-flex min-h-[44px] items-center rounded-full px-4 text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-2 ${
                    d === days ? 'bg-pn-accent text-white' : 'bg-white text-pn-ink hover:bg-[#EDEDED]'
                  }`}
                >
                  {t.days(d)}
                </Link>
              ))}
            </nav>
            <PrintButton label={t.print} />
          </div>
        }
      />

      {rows.length === 0 ? (
        <p className="bz-card p-6 text-[14px] text-pn-muted">{t.empty}</p>
      ) : (
        <div className="bz-card overflow-x-auto">
          <table className="bz-table w-full min-w-[900px]">
            <thead>
              <tr>
                {t.cols.map((c, i) => (
                  <th key={c} scope="col" className={i === 0 ? '' : 'text-right'}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <th scope="row" className="text-left font-medium text-pn-ink">
                    {r.name}
                    {!r.isActive && <span className="ml-2 text-[13px] font-normal text-pn-muted">({t.paused})</span>}
                  </th>
                  <td className="text-right tabular-nums">{nf.format(r.reviews)}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">
                    {fmtAvg(r.avg)}
                    {change(describeRatingChange(r.avg, r.prevAvg, isTr))}
                  </td>
                  <td className="text-right tabular-nums">{nf.format(r.low)}</td>
                  <td className="text-right tabular-nums">{answered(r.replied, r.answerable)}</td>
                  <td className="text-right tabular-nums">{nf.format(r.scans)}</td>
                  <td className="text-right tabular-nums">{nf.format(r.redirects)}</td>
                  <td className={`text-right tabular-nums ${r.brokenLinks > 0 ? 'font-medium text-pn-negative' : ''}`}>
                    {nf.format(r.brokenLinks)}
                  </td>
                </tr>
              ))}
            </tbody>
            {rows.length > 1 && (
              <tfoot>
                <tr className="font-medium text-pn-ink">
                  <th scope="row" className="text-left font-medium">
                    {t.total}
                  </th>
                  <td className="text-right tabular-nums">{nf.format(totals.reviews)}</td>
                  <td className="text-right tabular-nums">
                    {fmtAvg(totals.reviews > 0 ? totals.ratingSum / totals.reviews : null)}
                  </td>
                  <td className="text-right tabular-nums">{nf.format(totals.low)}</td>
                  <td className="text-right tabular-nums">{answered(totals.replied, totals.answerable)}</td>
                  <td className="text-right tabular-nums">{nf.format(totals.scans)}</td>
                  <td className="text-right tabular-nums">{nf.format(totals.redirects)}</td>
                  <td className="text-right tabular-nums">{nf.format(totals.brokenLinks)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
      <p className="px-1 text-[13px] leading-[1.55] text-pn-muted">{t.note}</p>
    </div>
  );
}
