'use client';

// Denetim Merkezi — sonuçlar (spec §3.6).
//
// Sayfa sunucudan gelir (ilk boyamada iskelet yok). Üstte dönem seçimi; altında
// yan yana iki kart (rakamlar + puan dağılımı, dikkat edilecek maddeler), sonra
// aramasıyla birlikte tek yanıt listesi. Rakamlar HER ZAMAN tüm filtrelenmiş
// kümeden (aggregate) gelir; liste 50'şerli sayfalardır, "Daha fazla göster" bir
// sonrakini ekler.

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { BarChart3, Download, Loader2, Search, Share2 } from 'lucide-react';
import {
  AlertBanner,
  Badge,
  EmptyState,
  PulseSelect,
  PageHeader,
} from '@/components/ui';
import type { Locale } from '@/lib/translations';
import type {
  AuditMissSummary,
  AuditResponseListRow,
  AuditResponsesPage,
  AuditResultsInitial,
} from '@/lib/audits/queries';
import { parseAuditErrorResponse, summarizeAuditError } from '@/lib/audits/error-humanizer';
import { formatResponseStamp, itemsCount, kindLabel, responsesCount } from './audit-ui';
import ChipRadioGroup from './ChipRadioGroup';
import ShareLinksModal from './ShareLinksModal';

type RangeFilter = '7d' | '30d' | '90d' | 'all';
type PassedFilter = 'all' | 'true' | 'false';

interface Props {
  locale: Locale;
  initial: AuditResultsInitial;
  /** Denetimdeki madde sayısı (paylaşım penceresi için). */
  questionCount: number;
  /** Tanım gereği puanlanabilir madde sayısı; 0 ise "tümü tamam" denemez. */
  evaluableCount: number;
  /** Filtreden bağımsız toplam yanıt (boş durum ayrımı). */
  responseCountAllTime: number;
  appUrl: string;
  /** Salt-okunur (viewer) üyeler paylaşım penceresini açamaz. */
  canWrite: boolean;
}

const CSV_CAP = 5000;
const MISS_PREVIEW = 5;
const HISTOGRAM_MIN_RESPONSES = 5;

function isRange(v: string): v is RangeFilter {
  return v === '7d' || v === '30d' || v === '90d' || v === 'all';
}

export default function AuditResultsClient({
  locale,
  initial,
  questionCount,
  evaluableCount,
  responseCountAllTime,
  appUrl,
  canWrite,
}: Props) {
  const isTr = locale === 'tr';
  const ui = isTr ? 'tr' : 'en';
  const { template } = initial;
  const idBase = useId();
  const hasPassMark = template.passingScore !== null;
  const archived = template.status === 'archived';

  const [range, setRange] = useState<RangeFilter>(isRange(initial.range) ? initial.range : '30d');
  const [passedFilter, setPassedFilter] = useState<PassedFilter>('all');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  const [page, setPage] = useState<AuditResponsesPage>(initial.responses);
  const [rows, setRows] = useState<AuditResponseListRow[]>(initial.responses.data);
  const [misses, setMisses] = useState<AuditMissSummary>(initial.misses);

  const [listLoading, setListLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAllMisses, setShowAllMisses] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const apiBase = `/api/restaurants/${template.restaurantId}/audits/templates/${template.id}`;
  const base = `/${locale}/dashboard/audits`;

  // Aramayı 400 ms geciktir.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const filterKey = `${range}|${passedFilter}|${search}`;
  const loadedKeyRef = useRef(filterKey);
  const missRangeRef = useRef<RangeFilter>(range);
  // Eski bir yanıtın yenisini ezmesini engeller (hızlı filtre değişimi).
  const requestRef = useRef(0);

  const buildQuery = useCallback(
    (pageNo: number) => {
      const qs = new URLSearchParams();
      if (range !== 'all') qs.set('range', range);
      if (hasPassMark && passedFilter !== 'all') qs.set('passed', passedFilter);
      if (search) qs.set('search', search);
      qs.set('page', String(pageNo));
      return qs.toString();
    },
    [range, passedFilter, search, hasPassMark],
  );

  const fetchFirstPage = useCallback(async () => {
    const reqId = ++requestRef.current;
    setListLoading(true);
    setError(null);
    try {
      const needMisses = missRangeRef.current !== range;
      const [listRes, missRes] = await Promise.all([
        fetch(`${apiBase}/responses?${buildQuery(1)}`),
        needMisses
          ? fetch(`${apiBase}/summary${range !== 'all' ? `?range=${range}` : ''}`)
          : Promise.resolve(null),
      ]);
      if (reqId !== requestRef.current) return;
      if (!listRes.ok) {
        setError(summarizeAuditError(await parseAuditErrorResponse(listRes, locale)));
        return;
      }
      const next = (await listRes.json()) as AuditResponsesPage;
      if (reqId !== requestRef.current) return;
      setPage(next);
      setRows(next.data);
      if (missRes) {
        if (missRes.ok) {
          setMisses((await missRes.json()) as AuditMissSummary);
          missRangeRef.current = range;
        } else {
          setError(summarizeAuditError(await parseAuditErrorResponse(missRes, locale)));
        }
      }
    } catch {
      if (reqId === requestRef.current) setError(isTr ? 'Bağlantı hatası' : 'Connection error');
    } finally {
      if (reqId === requestRef.current) setListLoading(false);
    }
  }, [apiBase, buildQuery, range, locale, isTr]);

  useEffect(() => {
    if (filterKey === loadedKeyRef.current) return; // sunucudan gelen ilk veri
    loadedKeyRef.current = filterKey;
    void fetchFirstPage();
    // yalnız filtre değişince
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey]);

  async function loadMore() {
    if (loadingMore || !page.meta.hasMore) return;
    const reqId = requestRef.current;
    setLoadingMore(true);
    setError(null);
    try {
      const res = await fetch(`${apiBase}/responses?${buildQuery(page.meta.page + 1)}`);
      if (reqId !== requestRef.current) return;
      if (!res.ok) {
        setError(summarizeAuditError(await parseAuditErrorResponse(res, locale)));
        return;
      }
      const next = (await res.json()) as AuditResponsesPage;
      if (reqId !== requestRef.current) return;
      setPage(next);
      setRows((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        return [...prev, ...next.data.filter((r) => !seen.has(r.id))];
      });
    } catch {
      setError(isTr ? 'Bağlantı hatası' : 'Connection error');
    } finally {
      setLoadingMore(false);
    }
  }

  async function handleExport() {
    setExporting(true);
    setError(null);
    try {
      const res = await fetch(`${apiBase}/responses/export`);
      if (!res.ok) {
        setError(summarizeAuditError(await parseAuditErrorResponse(res, locale)));
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit-${template.id}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setError(isTr ? 'Bağlantı hatası' : 'Connection error');
    } finally {
      setExporting(false);
    }
  }

  function clearFilters() {
    setRange('all');
    setPassedFilter('all');
    setSearchInput('');
    setSearch('');
  }

  const summary = page.summary;
  const distributionTotal = useMemo(
    () => page.distribution.reduce((n, b) => n + b.count, 0),
    [page.distribution],
  );
  const filtersActive = range !== 'all' || passedFilter !== 'all' || search !== '';
  const noResponsesAtAll = responseCountAllTime === 0;

  const rangeOptions = [
    { value: '7d' as const, label: isTr ? '7 gün' : '7 days' },
    { value: '30d' as const, label: isTr ? '30 gün' : '30 days' },
    { value: '90d' as const, label: isTr ? '90 gün' : '90 days' },
    { value: 'all' as const, label: isTr ? 'Tümü' : 'All' },
  ];
  const rangeText = {
    '7d': isTr ? 'Son 7 gün' : 'Last 7 days',
    '30d': isTr ? 'Son 30 gün' : 'Last 30 days',
    '90d': isTr ? 'Son 90 gün' : 'Last 90 days',
    all: isTr ? 'Bütün yanıtlar' : 'All responses',
  }[range];

  const visibleMisses = showAllMisses ? misses.items : misses.items.slice(0, MISS_PREVIEW);
  const showMissCard = evaluableCount > 0 && misses.total > 0;

  const passLabel = isTr ? 'Geçti' : 'Passed';
  const failLabel = isTr ? 'Kaldı' : 'Failed';

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
      <PageHeader
        trail={[
          { label: isTr ? 'Denetim Merkezi' : 'Audit Center', href: base },
          { label: template.title, href: `${base}/${template.id}` },
        ]}
        crumb={isTr ? 'Sonuçlar' : 'Results'}
        title={template.title}
        description={
          <>
            {kindLabel(template.kind, ui)}, {itemsCount(questionCount, ui, template.kind)},{' '}
            {responsesCount(responseCountAllTime, ui)}
            {responseCountAllTime > CSV_CAP && (
              <>
                {'. '}
                {isTr
                  ? `Tablo en yeni ${CSV_CAP} yanıtı içerir.`
                  : `The table download holds the newest ${CSV_CAP} responses.`}
              </>
            )}
          </>
        }
        actions={
          // Hiç yanıt yokken indirilecek bir şey yok: düğme gösterilmez.
          noResponsesAtAll ? undefined : (
            <button
              type="button"
              className="bz-btn min-h-11 sm:min-h-9"
              onClick={handleExport}
              disabled={exporting}
            >
              {exporting ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <Download size={14} aria-hidden="true" />
              )}
              {isTr ? 'Tabloyu indir' : 'Download table'}
            </button>
          )
        }
      />

      {archived && (
        <AlertBanner kind="info">
          {isTr
            ? 'Bu denetim arşivlendi. Linkleri kapandı, yanıtlar korunuyor.'
            : 'This audit is archived. Its links are closed; responses are kept.'}
        </AlertBanner>
      )}
      {error && (
        <AlertBanner kind="danger" onDismiss={() => setError(null)}>
          {error}
        </AlertBanner>
      )}

      {noResponsesAtAll ? (
        <EmptyState
          icon={<BarChart3 size={20} aria-hidden="true" />}
          title={isTr ? 'Henüz yanıt yok' : 'No responses yet'}
          body={
            isTr
              ? 'Linki paylaştığınızda yanıtlar burada görünür.'
              : 'Once you share the link, responses show up here.'
          }
          action={
            canWrite && !archived ? (
              <button type="button" className="bz-btn-primary min-h-11" onClick={() => setShareOpen(true)}>
                <Share2 size={14} aria-hidden="true" /> {isTr ? 'Linki paylaş' : 'Share link'}
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <ChipRadioGroup
            name={`${idBase}-range`}
            label={isTr ? 'Tarih aralığı' : 'Date range'}
            value={range}
            options={rangeOptions}
            onChange={(v) => setRange(v)}
          />

          <div className={`grid gap-2.5 ${showMissCard ? 'lg:grid-cols-2' : ''}`}>
            {/* Rakamlar + puan dağılımı */}
            <section className="bz-card p-5 sm:p-6" aria-labelledby={`${idBase}-sum`} aria-busy={listLoading}>
              <h2 id={`${idBase}-sum`} className="pn-card-title">
                {isTr ? 'Özet' : 'Summary'}
              </h2>
              <p className="mt-1 text-[13px] text-[#737373]">{rangeText}</p>
              <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-4">
                <SummaryFigure label={isTr ? 'Yanıt' : 'Responses'}>{summary.total}</SummaryFigure>
                <SummaryFigure label={isTr ? 'Ortalama puan' : 'Average score'}>
                  {summary.averageScore !== null ? (
                    <>
                      {Math.round(summary.averageScore)}
                      <span className="text-[16px] text-[#9A9A9A]">/100</span>
                    </>
                  ) : (
                    '-'
                  )}
                </SummaryFigure>
                {hasPassMark && (
                  <SummaryFigure label={isTr ? 'Geçme oranı' : 'Pass rate'}>
                    {summary.passRate !== null ? (isTr ? `%${summary.passRate}` : `${summary.passRate}%`) : '-'}
                  </SummaryFigure>
                )}
              </dl>
              {/* Dağılım yalnız anlam taşıyacak kadar yanıt varken çizilir. */}
              {distributionTotal >= HISTOGRAM_MIN_RESPONSES && (
                <div className="mt-6 border-t border-pn-line pt-5">
                  <h3 className="text-[14px] font-medium text-pn-ink">
                    {isTr ? 'Puan dağılımı' : 'Score distribution'}
                  </h3>
                  <ScoreBars buckets={page.distribution} isTr={isTr} />
                </div>
              )}
            </section>

            {/* Dikkat edilecek maddeler */}
            {showMissCard && (
              <section className="bz-card p-5 sm:p-6" aria-labelledby={`${idBase}-miss`}>
                <h2 id={`${idBase}-miss`} className="pn-card-title">
                  {isTr ? 'Dikkat edilecek maddeler' : 'Items needing attention'}
                </h2>
                <p className="mt-1 text-[13px] text-[#737373]">
                  {misses.items.length === 0
                    ? isTr
                      ? 'Bu dönemde bütün maddeler tamam görünüyor.'
                      : 'Every item looks fine in this period.'
                    : isTr
                      ? 'En çok aksayan madde en üstte.'
                      : 'The most-missed item comes first.'}
                </p>
                {misses.items.length > 0 && (
                  <>
                    <ol className="mt-5 space-y-4">
                      {visibleMisses.map((m) => (
                        <li key={m.questionId}>
                          <div className="flex items-start justify-between gap-4">
                            <p className="min-w-0 break-words text-[14px] leading-snug text-pn-ink">{m.prompt}</p>
                            <p className="shrink-0 text-right text-[13px] text-[#737373]">
                              {isTr
                                ? `${m.answered} yanıtın ${m.missed} tanesinde`
                                : `in ${m.missed} of ${m.answered}`}
                            </p>
                          </div>
                          <span className="pn-share mt-2" role="img" aria-label={`${Math.round(m.missRate * 100)}%`}>
                            <span
                              style={{ width: `${Math.max(3, Math.round(m.missRate * 100))}%`, background: '#D92D20' }}
                            />
                          </span>
                        </li>
                      ))}
                    </ol>
                    {misses.items.length > MISS_PREVIEW && (
                      <button
                        type="button"
                        className="bz-btn mt-4 min-h-11 sm:min-h-9"
                        onClick={() => setShowAllMisses((v) => !v)}
                        aria-expanded={showAllMisses}
                      >
                        {showAllMisses
                          ? isTr
                            ? 'Daha az göster'
                            : 'Show fewer'
                          : isTr
                            ? `Tümünü göster (${misses.items.length})`
                            : `Show all (${misses.items.length})`}
                      </button>
                    )}
                    {misses.truncated && (
                      <p className="mt-3 text-[13px] text-[#737373]">
                        {isTr
                          ? 'Çok sayıda cevap olduğu için en yeni cevaplara göre hesaplandı.'
                          : 'Based on the newest answers because there are very many.'}
                      </p>
                    )}
                  </>
                )}
              </section>
            )}
          </div>

          {/* Yanıtlar: araması ve listesi tek kartta */}
          <section className="bz-card p-5 sm:p-6" aria-labelledby={`${idBase}-list`}>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <h2 id={`${idBase}-list`} className="pn-card-title mr-auto">
                {isTr ? 'Yanıtlar' : 'Responses'}
              </h2>
              {hasPassMark && (
                <PulseSelect
                  id={`${idBase}-outcome`}
                  ariaLabel={isTr ? 'Sonuç' : 'Outcome'}
                  className="w-full sm:w-auto sm:min-w-[150px]"
                  value={passedFilter}
                  onChange={(v) => setPassedFilter(v as PassedFilter)}
                  options={[
                    { value: 'all', label: isTr ? 'Bütün sonuçlar' : 'All outcomes' },
                    { value: 'true', label: passLabel },
                    { value: 'false', label: failLabel },
                  ]}
                />
              )}
              <div className="relative w-full sm:w-[280px]">
                <Search
                  size={15}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#737373]"
                />
                <label htmlFor={`${idBase}-search`} className="sr-only">
                  {isTr ? 'Ad veya e-postayla ara' : 'Search by name or email'}
                </label>
                <input
                  id={`${idBase}-search`}
                  type="search"
                  className="bz-input pl-10"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={isTr ? 'Ad ya da e-posta ara' : 'Search name or e-mail'}
                  enterKeyHint="search"
                  autoComplete="off"
                />
              </div>
            </div>

            {rows.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-[15px] font-medium text-pn-ink">
                  {listLoading
                    ? isTr
                      ? 'Yükleniyor'
                      : 'Loading'
                    : isTr
                      ? 'Bu seçimle yanıt yok'
                      : 'No responses for this selection'}
                </p>
                {!listLoading && (
                  <p className="mt-1 text-[13px] text-[#737373]">
                    {isTr
                      ? 'Daha geniş bir dönem seçin ya da aramayı temizleyin.'
                      : 'Pick a longer period or clear the search.'}
                  </p>
                )}
                {!listLoading && filtersActive && (
                  <button type="button" className="bz-btn mt-4 min-h-11 sm:min-h-9" onClick={clearFilters}>
                    {isTr ? 'Filtreleri temizle' : 'Clear filters'}
                  </button>
                )}
              </div>
            ) : (
              <div
                className={`mt-3 transition-opacity ${listLoading ? 'opacity-60' : ''}`}
                aria-busy={listLoading}
              >
                <ul className="pn-list">
                  {rows.map((r) => (
                    <li key={r.id}>
                      <Link href={`${base}/${template.id}/responses/${r.id}`} className="pn-list-row">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-medium leading-snug text-pn-ink">
                            {r.respondentName || (isTr ? 'İsimsiz' : 'No name')}
                          </span>
                          <span className="mt-0.5 block truncate text-[13px] text-[#737373]">
                            {[
                              formatResponseStamp(r.completedAt ?? r.createdAt, ui),
                              r.respondentEmail,
                              r.reviewedAt ? (isTr ? 'incelendi' : 'reviewed') : null,
                            ]
                              .filter(Boolean)
                              .join(', ')}
                          </span>
                        </span>
                        {hasPassMark && r.passed !== null && (
                          <Badge kind={r.passed ? 'ok' : 'danger'} dot={false}>
                            {r.passed ? passLabel : failLabel}
                          </Badge>
                        )}
                        {r.score !== null && (
                          <span className="pn-num shrink-0 text-[18px] text-pn-ink">
                            {r.score}
                            <span className="text-[13px] text-[#9A9A9A]">/100</span>
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
                {/* Tamamı ekrandaysa sayım gereksiz; yalnız devamı varken yazılır. */}
                {page.meta.hasMore && (
                  <div className="mt-4 flex flex-col items-center gap-2">
                    <p className="text-[13px] text-[#737373]" aria-live="polite">
                      {isTr
                        ? `${summary.total} yanıtın ${rows.length} tanesi gösteriliyor`
                        : `Showing ${rows.length} of ${summary.total} responses`}
                    </p>
                    <button
                      type="button"
                      className="bz-btn min-h-11 sm:min-h-9"
                      onClick={() => {
                        if (!loadingMore) loadMore();
                      }}
                      aria-disabled={loadingMore}
                    >
                      {loadingMore && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
                      {isTr ? 'Daha fazla göster' : 'Show more'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        </>
      )}

      {shareOpen && (
        <ShareLinksModal
          locale={ui}
          restaurantId={template.restaurantId}
          templateId={template.id}
          title={template.title}
          kind={template.kind}
          isPublished={template.isPublished}
          questionCount={questionCount}
          appUrl={appUrl}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}

/** One headline figure of the summary card: the label sits above the number. */
/**
 * How the scores spread, in ten bars from 0 to 100. The axis names only its
 * ends and the middle: ten range labels do not fit under the bars on a phone.
 */
function ScoreBars({ buckets, isTr }: { buckets: { bucket: string; count: number }[]; isTr: boolean }) {
  const max = Math.max(...buckets.map((b) => b.count), 1);
  const spoken = buckets
    .filter((b) => b.count > 0)
    .map((b) => (isTr ? `${b.bucket} puan ${b.count} yanıt` : `${b.count} scored ${b.bucket}`))
    .join(', ');
  return (
    <div className="mt-4" role="img" aria-label={spoken}>
      <div className="flex h-[104px] items-end gap-1.5 sm:gap-2" aria-hidden="true">
        {buckets.map((b) => (
          <div key={b.bucket} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5" title={b.bucket}>
            {b.count > 0 && <span className="text-[13px] leading-none text-[#525252]">{b.count}</span>}
            <span
              className={`w-full max-w-[32px] rounded-[8px] ${b.count > 0 ? 'bg-pn-accent' : 'bg-[#E6E6E6]'}`}
              style={{ height: b.count > 0 ? `${Math.max(10, Math.round((b.count / max) * 76))}px` : '4px' }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-3 text-[13px] text-[#737373]" aria-hidden="true">
        <span>0</span>
        <span className="text-center">50</span>
        <span className="text-right">{isTr ? '100 puan' : '100 points'}</span>
      </div>
    </div>
  );
}

function SummaryFigure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-[13px] text-[#737373]">{label}</dt>
      <dd className="pn-num mt-1 text-[34px] leading-none text-pn-ink">{children}</dd>
    </div>
  );
}
