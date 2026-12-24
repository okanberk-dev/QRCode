import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { verifyJwt } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getScopedRestaurantIdsForUserPayload } from '@/lib/panel-access';
import { latestChecksForRestaurants } from '@/lib/platform-link-test';
import { lastDaysWindow } from '@/lib/period-window';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { describeRatingChange, HAS_EMAIL, type ChangeText } from '@/lib/feedback-metrics';
import { EmptyState } from '@/components/ui';
import { Segmented } from '@/components/ui/Segmented';
import { ReportHeader } from './ReportHeader';

export const dynamic = 'force-dynamic';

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
        print: 'PDF olarak indir',
        businesses: 'İşletmeler',
        period: 'Dönem',
        days: (d: number) => `${d} gün`,
        cols: ['Şube', 'Puan', 'Ortalama', 'Düşük puan', 'Yanıtlanan', 'QR okutma', 'Yorum sayfasına geçen', 'Açılmayan bağlantı'],
        total: 'Toplam',
        paused: 'Devre dışı',
        empty: 'Henüz işletme yok',
        note: `Ortalamanın yanındaki değişim önceki ${days} güne göredir. Düşük puan 1-3 yıldızdır. Yanıtlanan, e-posta bırakan düşük puanlı müşterileri sayar.`,
      }
    : {
        title: 'Branch report',
        print: 'Download as PDF',
        businesses: 'Businesses',
        period: 'Period',
        days: (d: number) => `${d} days`,
        cols: ['Branch', 'Ratings', 'Average', 'Low ratings', 'Answered', 'QR scans', 'Went to a review page', 'Links not opening'],
        total: 'Total',
        paused: 'Disabled',
        empty: 'No business yet',
        note: `The change next to the average is against the previous ${days} days. Low ratings are 1-3 stars. Answered counts low-rating customers who left an e-mail.`,
      };

  const change = (value: ChangeText | null) =>
    value && value.arrow ? (
      <span className={`ml-2 text-[13px] ${value.tone === 'good' ? 'text-pn-positive' : 'text-pn-negative'}`}>
        {value.arrow === '↑' ? '+' : '-'}
        {value.text}
      </span>
    ) : null;

  const phoneRow = (id: string, name: string, r: Omit<Row, 'id' | 'name' | 'isActive' | 'prevAvg'>, delta: ReactNode) => ({
    id,
    name,
    line: isTr
      ? `${nf.format(r.reviews)} puan, ${nf.format(r.scans)} okutma`
      : `${nf.format(r.reviews)} ${r.reviews === 1 ? 'rating' : 'ratings'}, ${nf.format(r.scans)} ${r.scans === 1 ? 'scan' : 'scans'}`,
    avg: fmtAvg(r.avg),
    change: delta,
    more: [
      [t.cols[3], nf.format(r.low), false],
      [t.cols[4], answered(r.replied, r.answerable), false],
      [t.cols[6], nf.format(r.redirects), false],
      [t.cols[7], nf.format(r.brokenLinks), r.brokenLinks > 0],
    ] as Array<[string, string, boolean]>,
  });
  const phoneRows = [
    ...rows.map((r) =>
      phoneRow(r.id, r.isActive ? r.name : `${r.name} (${t.paused})`, r, change(describeRatingChange(r.avg, r.prevAvg, isTr))),
    ),
    ...(rows.length > 1
      ? [phoneRow('total', t.total, { ...totals, avg: totals.reviews > 0 ? totals.ratingSum / totals.reviews : null }, null)]
      : []),
  ];

  return (
    <div className="bz-print-area mx-auto max-w-[1440px] space-y-3 px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
      <ReportHeader
        trail={[{ label: t.businesses, href: `/${locale}/dashboard/restaurants` }]}
        title={t.title}
        subtitle={range}
        print={rows.length > 0 ? t.print : null}
      />
      {rows.length > 0 && (
        <div className="bz-print-hide">
          <Segmented
            items={PERIODS.map((d) => ({
              id: String(d),
              label: t.days(d),
              href: `/${locale}/dashboard/restaurants/report?days=${d}`,
            }))}
            value={String(days)}
            ariaLabel={t.period}
          />
        </div>
      )}

      {rows.length === 0 ? (
        <div className="bz-card p-5 sm:p-6">
          <EmptyState title={t.empty} />
        </div>
      ) : (
        <>
        {/* Phones: average on the right, the rest one tap away. */}
        <ul className="bz-card pn-list px-5 py-2 sm:px-6 lg:hidden print:hidden">
          {phoneRows.map((r) => (
            <li key={r.id}>
              <details className="group">
                <summary className="flex min-h-[64px] cursor-pointer list-none items-center gap-3 py-3 outline-none focus-visible:ring-2 focus-visible:ring-pn-accent [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-[15px] leading-[1.3] font-medium text-pn-ink">{r.name}</span>
                    <span className="mt-0.5 block text-[13px] text-pn-muted">{r.line}</span>
                  </span>
                  <span className="shrink-0 text-right text-[15px] font-medium tabular-nums text-pn-ink">
                    {r.avg}
                    {r.change}
                  </span>
                  <ChevronDown size={18} className="shrink-0 text-pn-muted transition-transform duration-150 group-open:rotate-180" aria-hidden="true" />
                </summary>
                <dl className="pb-3 text-[14px]">
                  {r.more.map(([label, value, bad]) => (
                    <div key={label} className="flex justify-between gap-3 py-1.5">
                      <dt className="text-pn-muted">{label}</dt>
                      <dd className={`tabular-nums ${bad ? 'text-pn-negative' : 'text-pn-ink'}`}>{value}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            </li>
          ))}
        </ul>
        <div className="bz-card hidden overflow-x-auto lg:block print:block">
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
        </>
      )}
      <p className="max-w-[80ch] px-1 text-[13px] leading-[1.55] text-pn-muted">{t.note}</p>
    </div>
  );
}
