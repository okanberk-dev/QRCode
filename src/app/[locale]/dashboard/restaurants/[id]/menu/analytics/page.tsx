'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { SlidersHorizontal } from 'lucide-react';
import type { Locale } from '@/lib/translations';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { mapMenuApiError } from '@/lib/menu-api-error';
import { describeChange } from '@/lib/feedback-metrics';
import { MeasuredChart } from '@/components/charts/MeasuredChart';
import { AnalyticsKpiGrid, type KpiSpec } from '@/components/dashboard/analytics/AnalyticsKpiGrid';
import { AlertBanner, EmptyState, PageHeader, PulseSelect, Segmented } from '@/components/ui';
import { AnalyticsSkeleton, MENU_ANALYTICS_WRAPPER } from './_components/AnalyticsSkeleton';

/**
 * Menü performansı — how often the menu is opened, which items are seen and
 * which ones people tap for details. Same language as the analytics page:
 * period pills, one card of headline numbers, daily bars, lists with slim
 * bars. Numbers from GET /api/restaurants/[id]/analytics/menu.
 */

const DayCountCanvas = dynamic(() => import('@/components/charts/DayCountCanvas'), {
  ssr: false,
  loading: () => <div className="h-full w-full rounded-[18px] bg-pn-canvas" aria-hidden="true" />,
});

type Range = '7d' | '30d' | '90d' | 'all';
const RANGES: readonly Range[] = ['7d', '30d', '90d', 'all'];
const SOURCES = ['qr', 'table', 'link', 'direct', 'delivery'] as const;
/** Rows of the item table before "Tümünü göster". */
const ITEMS_SHOWN = 8;

interface ProductRow {
  productId: string;
  productName: string;
  categoryId: string | null;
  categoryName: string | null;
  views: number;
  clicks: number;
  ctr: number;
}

interface CategoryRow {
  categoryId: string;
  categoryName: string;
  views: number;
  clicks: number;
  productClicks: number;
}

interface LowInterestRow extends ProductRow {
  status: 'low_interest' | 'needs_review' | 'check_description';
}

interface Insight {
  kind: string;
  title: string;
  description: string;
}

interface Report {
  window: { start: string | null; end: string };
  overview: {
    totalMenuViews: number;
    totalProductViews: number;
    totalProductClicks: number;
    totalCategoryClicks: number;
    productClickRate: number;
  };
  previous: { menuViews: number; productViews: number; productClicks: number; productClickRate: number | null } | null;
  trend: { date: string; menuViews: number; productClicks: number }[];
  topProducts: ProductRow[];
  topCategories: CategoryRow[];
  lowInterest: LowInterestRow[];
  insights: Insight[];
  categories: { id: string; name: string }[];
  menu?: { enabled: boolean; published: boolean };
}

const TEXT = {
  tr: {
    menu: 'Menü',
    title: 'Menü performansı',
    allTime: 'Menünün ilk açılışından bugüne',
    period: 'Dönem',
    filters: 'Rapor filtreleri',
    filterButton: 'Filtreler',
    range: { '7d': '7 gün', '30d': '30 gün', '90d': '90 gün', all: 'Tümü' } as Record<Range, string>,
    rangeLong: { '7d': 'Son 7 gün', '30d': 'Son 30 gün', '90d': 'Son 90 gün', all: 'Tüm zamanlar' } as Record<Range, string>,
    category: 'Kategori',
    allCategories: 'Tüm kategoriler',
    source: 'Nereden açıldı',
    allSources: 'Tüm kaynaklar',
    sources: { qr: 'Menü QR’ı', table: 'Masa QR’ı', link: 'Başka siteden', direct: 'Doğrudan', delivery: 'Paket servis' } as Record<string, string>,
    reset: 'Filtreleri temizle',
    retry: 'Yeniden dene',
    opens: 'Menü açılışı',
    opensInfo: 'Menünün kaç kez açıldığı. Aynı kişinin birkaç dakika içinde yenilemesi bir kez sayılır.',
    seen: 'Görülen ürün',
    seenInfo: 'Ekranda görünen ürün kartları. Bir müşteri menüyü kaydırırken gördüğü her ürün bir kez sayılır.',
    tapped: 'Açılan ürün',
    tappedInfo: 'Fotoğrafı ve açıklamasını okumak için dokunulan ürünler.',
    interest: 'İlgi oranı',
    interestInfo: 'Görülen ürünlerin yüzde kaçına dokunulduğu.',
    before: { '7d': 'önceki 7 güne göre', '30d': 'önceki 30 güne göre', '90d': 'önceki 90 güne göre', all: '' } as Record<Range, string>,
    overTime: 'Günlere göre menü açılışı',
    categories: 'Kategoriler',
    categoryLine: (views: string, taps: string) => `${views} görülme, ${taps} dokunma`,
    look: 'Göz atmanız iyi olur',
    lookBody: 'Çok görülüp az dokunulan ürünlerde fotoğraf ya da açıklama eksik olabilir.',
    seenTapped: (views: string, taps: string) => `${views} kez görüldü, ${taps} kez açıldı`,
    edit: 'Düzenle',
    editOf: (name: string) => `${name} ürününü düzenle`,
    items: 'Ürünler',
    colItem: 'Ürün',
    colSeen: 'Görülme',
    colTapped: 'Açılma',
    colInterest: 'İlgi',
    itemLine: (category: string | null, taps: string, rate: string) => `${category ? `${category}, ` : ''}${taps} açılma, ${rate} ilgi`,
    more: (n: number) => `${n} ürün daha göster`,
    less: 'Daha az göster',
    noCategories: 'Bu dönemde görülen kategori yok.',
    draftTitle: 'Menünüz henüz yayında değil',
    draftBody: 'Yayına aldığınızda ziyaretler burada görünür.',
    goToMenu: 'Menüye git',
    quietTitle: 'Bu dönemde menüyü açan olmadı',
    quietBody: 'Menü QR’ını masalara koyduysanız ilk açılışlar burada görünür.',
    getQr: 'Menü QR’ını al',
    showAll: 'Tüm zamanlara bak',
    filteredTitle: 'Bu filtreyle kayıt yok',
    filteredBody: 'Başka bir dönem, kategori ya da kaynak deneyin.',
  },
  en: {
    menu: 'Menu',
    title: 'Menu performance',
    allTime: 'From the first time the menu was opened until today',
    period: 'Period',
    filters: 'Report filters',
    filterButton: 'Filters',
    range: { '7d': '7 days', '30d': '30 days', '90d': '90 days', all: 'All' } as Record<Range, string>,
    rangeLong: { '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days', all: 'All time' } as Record<Range, string>,
    category: 'Category',
    allCategories: 'All categories',
    source: 'Opened from',
    allSources: 'All sources',
    sources: { qr: 'Menu QR', table: 'Table QR', link: 'Another site', direct: 'Directly', delivery: 'Delivery' } as Record<string, string>,
    reset: 'Clear filters',
    retry: 'Try again',
    opens: 'Menu opens',
    opensInfo: 'How often the menu was opened. The same person refreshing within a few minutes counts once.',
    seen: 'Items seen',
    seenInfo: 'Item cards that came on screen. Every item a guest scrolls past counts once.',
    tapped: 'Items opened',
    tappedInfo: 'Items tapped to read the description or see the photo.',
    interest: 'Interest rate',
    interestInfo: 'The share of seen items that were tapped.',
    before: { '7d': 'vs the 7 days before', '30d': 'vs the 30 days before', '90d': 'vs the 90 days before', all: '' } as Record<Range, string>,
    overTime: 'Menu opens by day',
    categories: 'Categories',
    categoryLine: (views: string, taps: string) => `${views} views, ${taps} taps`,
    look: 'Worth a look',
    lookBody: 'Items seen a lot but rarely tapped may be missing a photo or a description.',
    seenTapped: (views: string, taps: string) => `Seen ${views} times, opened ${taps} times`,
    edit: 'Edit',
    editOf: (name: string) => `Edit ${name}`,
    items: 'Items',
    colItem: 'Item',
    colSeen: 'Seen',
    colTapped: 'Opened',
    colInterest: 'Interest',
    itemLine: (category: string | null, taps: string, rate: string) => `${category ? `${category}, ` : ''}opened ${taps} times, ${rate} interest`,
    more: (n: number) => `Show ${n} more items`,
    less: 'Show fewer',
    noCategories: 'No category was seen in this period.',
    draftTitle: 'Your menu is not live yet',
    draftBody: 'Once you publish it, visits show up here.',
    goToMenu: 'Go to menu',
    quietTitle: 'Nobody opened the menu in this period',
    quietBody: 'Put the menu QR on your tables and the first visits show up here.',
    getQr: 'Get the menu QR',
    showAll: 'View all time',
    filteredTitle: 'Nothing for these filters',
    filteredBody: 'Try another period, category or source.',
  },
};
type Text = (typeof TEXT)['tr'];

function useFormat(isTr: boolean) {
  return useMemo(() => {
    const tag = isTr ? 'tr-TR' : 'en-US';
    const count = new Intl.NumberFormat(tag);
    const percent = new Intl.NumberFormat(tag, { style: 'percent', maximumFractionDigits: 0 });
    return {
      count: (n: number) => count.format(Number.isFinite(n) ? n : 0),
      rate: (r: number) => percent.format(Math.min(1, Math.max(0, Number.isFinite(r) ? r : 0))),
    };
  }, [isTr]);
}
type Format = ReturnType<typeof useFormat>;

export default function MenuAnalyticsPage() {
  const params = useParams();
  const id = params?.id as string;
  const locale: Locale = params?.locale === 'en' ? 'en' : 'tr';
  const isTr = locale === 'tr';
  const t = TEXT[locale];
  const fmt = useFormat(isTr);

  const [range, setRange] = useState<Range>('30d');
  const [categoryId, setCategoryId] = useState('');
  const [sourceType, setSourceType] = useState('');
  const [data, setData] = useState<Report | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Only the newest request may update the screen (clicks can overlap and
  // answers arrive out of order).
  const requestSeq = useRef(0);

  const load = useCallback(async () => {
    if (!id) return;
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ range, locale });
      if (categoryId) qs.set('categoryId', categoryId);
      if (sourceType) qs.set('sourceType', sourceType);
      const res = await fetch(`/api/restaurants/${id}/analytics/menu?${qs.toString()}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw { status: res.status, code: json?.code, error: json?.error };
      if (seq === requestSeq.current) setData(json as Report);
    } catch (e) {
      if (seq === requestSeq.current) setError(mapMenuApiError(e as Parameters<typeof mapMenuApiError>[0], isTr));
    }
    if (seq === requestSeq.current) setLoading(false);
  }, [id, range, categoryId, sourceType, locale, isTr]);

  useEffect(() => {
    void load();
  }, [load]);

  // First request: the very same skeleton the route's loading.tsx shows.
  if (loading && !data && !error) return <AnalyticsSkeleton />;

  const base = `/${locale}/dashboard/restaurants/${id}/menu`;
  const filtered = !!(categoryId || sourceType);
  const o = data?.overview;
  const hasData = !!o && o.totalMenuViews + o.totalProductViews + o.totalProductClicks + o.totalCategoryClicks > 0;
  const live = !!data?.menu?.enabled && !!data?.menu?.published;
  const resetFilters = () => {
    setCategoryId('');
    setSourceType('');
  };

  return (
    <div className={MENU_ANALYTICS_WRAPPER}>
      <PageHeader
        trail={[{ label: t.menu, href: base }]}
        title={t.title}
        subtitle={data ? `${windowLine(data.window, isTr, t)}${data.previous ? `, ${t.before[range]}` : ''}` : <span aria-hidden="true">&nbsp;</span>}
      />

      <div role="group" aria-label={t.filters} className="flex flex-wrap items-center gap-2">
        <Segmented
          items={RANGES.map((key) => ({ id: key, label: t.range[key], ariaLabel: t.rangeLong[key] }))}
          value={range}
          onChange={setRange}
          ariaLabel={t.period}
          className="max-sm:min-w-0 max-sm:flex-1 max-sm:[&>*]:flex-1 max-sm:[&>*]:px-1"
        />
        {/* Phones: the two lists wait behind one button, so the numbers stay on the first screen. */}
        <button
          type="button"
          onClick={() => setFiltersOpen((open) => !open)}
          aria-expanded={filtersOpen || filtered}
          aria-label={t.filterButton}
          className="pn-quiet-btn shrink-0 sm:hidden"
        >
          <SlidersHorizontal size={18} aria-hidden="true" />
        </button>
        <div className={`flex flex-wrap items-center gap-2 max-sm:w-full ${filtersOpen || filtered ? '' : 'max-sm:hidden'}`}>
          {((data?.categories.length ?? 0) > 1 || categoryId) && (
            <PulseSelect
              value={categoryId}
              onChange={setCategoryId}
              ariaLabel={t.category}
              className="min-w-0 flex-1 sm:w-[190px] sm:flex-none"
              options={[{ value: '', label: t.allCategories }, ...(data?.categories ?? []).map((c) => ({ value: c.id, label: c.name }))]}
            />
          )}
          <PulseSelect
            value={sourceType}
            onChange={setSourceType}
            ariaLabel={t.source}
            className="min-w-0 flex-1 sm:w-[190px] sm:flex-none"
            options={[{ value: '', label: t.allSources }, ...SOURCES.map((key) => ({ value: key, label: t.sources[key] }))]}
          />
          {filtered && hasData && (
            <button type="button" onClick={resetFilters} className="min-h-11 shrink-0 px-2 text-[14px] text-pn-ink underline underline-offset-4">
              {t.reset}
            </button>
          )}
        </div>
      </div>

      {error && (
        <AlertBanner kind="danger" onDismiss={() => setError(null)}>
          {/* The banner has its own "try again": drop the sentence the message ends with. */}
          {error.replace(/\.\s+(Tekrar deneyin|Tekrar dene|Yeniden deneyin|Try again)\.$/, '.')}{' '}
          <button type="button" onClick={() => void load()} className="font-medium underline underline-offset-2">
            {t.retry}
          </button>
        </AlertBanner>
      )}

      {!data ? null : !hasData ? (
        <EmptyReport
          t={t}
          base={base}
          live={live}
          filtered={filtered}
          onReset={resetFilters}
          onShowAll={range !== 'all' ? () => setRange('all') : undefined}
        />
      ) : (
        <div className={`space-y-3 transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
          <AnalyticsKpiGrid kpis={buildKpis(data, t, fmt, isTr)} isTr={isTr} />
          <LookCard data={data} t={t} fmt={fmt} base={base} />
          <div className={`grid gap-3 ${data.trend.length > 0 ? 'xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.55fr)]' : ''}`}>
            {data.trend.length > 0 && <TrendCard trend={data.trend} t={t} isTr={isTr} />}
            <CategoriesCard rows={data.topCategories} t={t} fmt={fmt} />
          </div>
          <ItemsCard rows={data.topProducts} t={t} fmt={fmt} />
        </div>
      )}
    </div>
  );
}

/** "23 Kasım - 22 Aralık 2026", in the business's own time zone (CLAUDE.md §46). */
function windowLine(window: Report['window'], isTr: boolean, t: Text): string {
  if (!window.start) return t.allTime;
  const fmt = new Intl.DateTimeFormat(isTr ? 'tr-TR' : 'en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: resolveDisplayTimeZone(),
  });
  return `${fmt.format(new Date(window.start))} - ${fmt.format(new Date(window.end))}`;
}

function buildKpis(data: Report, t: Text, fmt: Format, isTr: boolean): KpiSpec[] {
  const { overview: now, previous: before } = data;
  const change = (current: number, previous: number | null | undefined) =>
    before && previous != null && (current > 0 || previous > 0)
      ? { change: describeChange(current, previous, { isTr }) }
      : {};
  return [
    { label: t.opens, info: t.opensInfo, value: fmt.count(now.totalMenuViews), ...change(now.totalMenuViews, before?.menuViews) },
    { label: t.seen, info: t.seenInfo, value: fmt.count(now.totalProductViews), ...change(now.totalProductViews, before?.productViews) },
    { label: t.tapped, info: t.tappedInfo, value: fmt.count(now.totalProductClicks), ...change(now.totalProductClicks, before?.productClicks) },
    {
      label: t.interest,
      info: t.interestInfo,
      value: fmt.rate(now.productClickRate),
      ...change(Math.round(now.productClickRate * 100), before?.productClickRate == null ? null : Math.round(before.productClickRate * 100)),
    },
  ];
}

function TrendCard({ trend, t, isTr }: { trend: Report['trend']; t: Text; isTr: boolean }) {
  const points = useMemo(() => {
    const tag = isTr ? 'tr-TR' : 'en-US';
    const short = new Intl.DateTimeFormat(tag, { day: 'numeric', month: 'short', timeZone: 'UTC' });
    const long = new Intl.DateTimeFormat(tag, { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'UTC' });
    return trend.map((d) => {
      const at = new Date(`${d.date}T00:00:00Z`);
      return { label: short.format(at), longLabel: long.format(at), value: d.menuViews, extra: d.productClicks };
    });
  }, [trend, isTr]);
  return (
    <section className="bz-card min-w-0 p-5 sm:p-6" aria-labelledby="menu-trend">
      <h2 id="menu-trend" className="pn-card-title mb-4">
        {t.overTime}
      </h2>
      <MeasuredChart className="h-[220px] w-full sm:h-[260px]">
        {({ width, height }) => (
          <DayCountCanvas width={width} height={height} points={points} valueLabel={t.opens} extraLabel={t.tapped} />
        )}
      </MeasuredChart>
    </section>
  );
}

function CategoriesCard({ rows, t, fmt }: { rows: CategoryRow[]; t: Text; fmt: Format }) {
  const shown = rows.filter((r) => r.views + r.clicks + r.productClicks > 0).slice(0, 6);
  const max = Math.max(1, ...shown.map((r) => r.views));
  return (
    <section className="bz-card min-w-0 p-5 sm:p-6" aria-labelledby="menu-categories">
      <h2 id="menu-categories" className="pn-card-title mb-4">
        {t.categories}
      </h2>
      {shown.length === 0 ? (
        <p className="text-[14px] leading-[1.55] text-pn-muted">{t.noCategories}</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {[...shown]
            .sort((a, b) => b.views - a.views)
            .map((r) => (
              <li key={r.categoryId}>
                <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-[14px]">
                  <span className="min-w-0 truncate font-medium text-pn-ink">{r.categoryName}</span>
                  <span className="shrink-0 text-[13px] text-pn-muted">
                    {t.categoryLine(fmt.count(r.views), fmt.count(r.clicks + r.productClicks))}
                  </span>
                </span>
                <span className="pn-share mt-2" aria-hidden="true">
                  <span style={{ width: `${(r.views / max) * 100}%` }} />
                </span>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}

/** Items to improve and the rule-based hints; nothing at all when there is nothing to say. */
function LookCard({ data, t, fmt, base }: { data: Report; t: Text; fmt: Format; base: string }) {
  const hints = data.insights.filter((i) => i.kind !== 'low_ctr_product');
  const low = data.lowInterest.slice(0, 5);
  if (hints.length === 0 && low.length === 0) return null;
  return (
    <section className="bz-card min-w-0 p-5 sm:p-6" aria-labelledby="menu-look">
      <h2 id="menu-look" className="pn-card-title text-pn-ink">
        {t.look}
      </h2>
      {low.length > 0 && <p className="mt-1 text-[14px] leading-[1.55] text-pn-muted">{t.lookBody}</p>}
      <ul className="pn-list mt-1">
        {low.map((r) => (
          <li key={r.productId} className="flex items-center gap-4 py-3 last:pb-0">
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium leading-snug text-pn-ink">{r.productName}</span>
              <span className="mt-0.5 block text-[13px] text-pn-muted">
                {t.seenTapped(fmt.count(r.views), fmt.count(r.clicks))}
              </span>
            </span>
            <Link
              href={`${base}?edit=${encodeURIComponent(r.productId)}`}
              className="bz-btn bz-btn-sm shrink-0"
              aria-label={t.editOf(r.productName)}
            >
              {t.edit}
            </Link>
          </li>
        ))}
        {hints.map((h) => (
          <li key={h.kind} className="py-3 last:pb-0">
            <span className="min-w-0">
              <span className="block text-[15px] font-medium leading-snug text-pn-ink">{h.title}</span>
              <span className="mt-0.5 block max-w-[80ch] text-[13px] leading-[1.5] text-pn-muted">{h.description}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ItemsCard({ rows, t, fmt }: { rows: ProductRow[]; t: Text; fmt: Format }) {
  const [all, setAll] = useState(false);
  if (rows.length === 0) return null;
  const shown = all ? rows : rows.slice(0, ITEMS_SHOWN);
  const max = Math.max(1, ...rows.map((r) => r.views));
  return (
    <section className="bz-card min-w-0 p-5 sm:p-6" aria-labelledby="menu-items">
      <h2 id="menu-items" className="pn-card-title text-pn-ink">
        {t.items}
      </h2>
      <table className="mt-3 w-full border-collapse text-left text-[14px]">
        <thead>
          <tr className="text-[13px] text-pn-muted">
            <th scope="col" className="pb-2 pr-3 font-normal">
              {t.colItem}
            </th>
            <th scope="col" className="w-[30%] pb-2 pr-3 font-normal max-sm:w-auto max-sm:pr-0 max-sm:text-right">
              {t.colSeen}
            </th>
            <th scope="col" className="pb-2 pr-3 text-right font-normal max-sm:hidden">
              {t.colTapped}
            </th>
            <th scope="col" className="pb-2 text-right font-normal max-sm:hidden">
              {t.colInterest}
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.productId} className="border-t border-pn-line">
              <th scope="row" className="py-3 pr-3 font-normal">
                <span className="block font-medium leading-snug text-pn-ink">{r.productName}</span>
                {r.categoryName && <span className="mt-0.5 block text-[13px] text-pn-muted max-sm:hidden">{r.categoryName}</span>}
                <span className="mt-0.5 block text-[13px] text-pn-muted sm:hidden">{t.itemLine(r.categoryName, fmt.count(r.clicks), fmt.rate(r.ctr))}</span>
              </th>
              <td className="py-3 pr-3 max-sm:pr-0 max-sm:text-right">
                <span className="flex items-center gap-3 max-sm:justify-end">
                  <span className="w-10 shrink-0 font-medium tabular-nums text-pn-ink max-sm:w-auto">{fmt.count(r.views)}</span>
                  <span className="pn-share flex-1 max-sm:hidden" aria-hidden="true">
                    <span style={{ width: `${(r.views / max) * 100}%` }} />
                  </span>
                </span>
              </td>
              <td className="py-3 pr-3 text-right tabular-nums text-pn-ink max-sm:hidden">{fmt.count(r.clicks)}</td>
              <td className="py-3 text-right tabular-nums text-pn-ink max-sm:hidden">{fmt.rate(r.ctr)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > ITEMS_SHOWN && (
        <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="bz-btn mt-3 w-full">
          {all ? t.less : t.more(rows.length - ITEMS_SHOWN)}
        </button>
      )}
    </section>
  );
}

function EmptyReport({
  t,
  base,
  live,
  filtered,
  onReset,
  onShowAll,
}: {
  t: Text;
  base: string;
  live: boolean;
  filtered: boolean;
  onReset: () => void;
  onShowAll?: () => void;
}) {
  if (filtered) {
    return (
      <EmptyState
        title={t.filteredTitle}
        body={t.filteredBody}
        action={
          <button type="button" onClick={onReset} className="bz-btn-primary">
            {t.reset}
          </button>
        }
      />
    );
  }
  if (!live) {
    return (
      <EmptyState
        title={t.draftTitle}
        body={t.draftBody}
        action={
          <Link href={base} className="bz-btn-primary">
            {t.goToMenu}
          </Link>
        }
      />
    );
  }
  return (
    <EmptyState
      title={t.quietTitle}
      body={t.quietBody}
      action={
        <span className="flex flex-wrap items-center justify-center gap-2">
          <Link href={`${base}?share=1`} className="bz-btn-primary">
            {t.getQr}
          </Link>
          {onShowAll && (
            <button type="button" onClick={onShowAll} className="bz-btn">
              {t.showAll}
            </button>
          )}
        </span>
      }
    />
  );
}
