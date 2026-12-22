'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  Loader2,
  Mail,
  RefreshCw,
  Search,
  Send,
  Trash2,
  TrendingDown,
  Users,
  X,
} from 'lucide-react';
import { getNewsletterSourceLabel } from '@/lib/newsletter-sources';
import { PageHeader, PulseSelect, StatCard, useConfirmDialog } from '@/components/ui';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';

const RANGE_LABEL: Record<'7d' | '30d' | '90d' | 'all', { long: string; short: string }> = {
  '7d': { long: 'Son 7 gün', short: '7 gün' },
  '30d': { long: 'Son 30 gün', short: '30 gün' },
  '90d': { long: 'Son 90 gün', short: '90 gün' },
  all: { long: 'Tümü', short: 'Tümü' },
};

type Range = '7d' | '30d' | '90d' | 'all';
type Status = 'all' | 'active' | 'cancelled';
type LocaleFilter = 'all' | 'tr' | 'en';

interface SubscriberRow {
  id: string;
  email: string;
  locale: string;
  source: string | null;
  createdAt: string;
  unsubscribedAt: string | null;
}

interface SubscribersResponse {
  data: SubscriberRow[];
  meta: { total: number; page: number; limit: number; totalPages: number };
  summary: { total: number; active: number; cancelled: number; cancelRate: number };
  facets: { sources: Array<{ value: string; count: number }> };
}

const PAGE_SIZE = 25;

export default function AdminNewslettersPage() {
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [confirmDialog, askConfirm] = useConfirmDialog();
  const [data, setData] = useState<SubscribersResponse | null>(null);

  // Filters
  const [range, setRange] = useState<Range>('30d');
  const [status, setStatus] = useState<Status>('active');
  const [localeFilter, setLocaleFilter] = useState<LocaleFilter>('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [searchDebounced, setSearchDebounced] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => setSearchDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [range, status, localeFilter, sourceFilter, searchDebounced]);

  const buildQuery = useCallback((overrides: Partial<{ page: number }> = {}) => {
    const q = new URLSearchParams();
    q.set('range', range);
    q.set('status', status);
    if (localeFilter !== 'all') q.set('locale', localeFilter);
    if (sourceFilter !== 'all') q.set('source', sourceFilter);
    if (searchDebounced) q.set('search', searchDebounced);
    q.set('limit', String(PAGE_SIZE));
    q.set('page', String(overrides.page ?? page));
    return q;
  }, [range, status, localeFilter, sourceFilter, searchDebounced, page]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/newsletters?${buildQuery().toString()}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Aboneler yüklenemedi');
      setData(body);
    } catch (e) {
      setError((e as Error).message);
    }
    setLoading(false);
  }, [buildQuery]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const downloadCsv = async () => {
    setExporting(true);
    setError(null);
    try {
      const q = buildQuery();
      q.delete('page');
      q.delete('limit');
      const res = await fetch(`/api/admin/newsletters/export?${q.toString()}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'CSV indirilemedi');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `newsletter-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      setError((e as Error).message);
    }
    setExporting(false);
  };

  const triggerNewsletter = () => {
    askConfirm({
      title: 'Bülteni şimdi gönder?',
      body: 'Aylık bülteni aktif tüm abonelere şimdi göndereceksin. Bu işlem geri alınamaz.',
      confirmLabel: 'Gönder',
      cancelLabel: 'Vazgeç',
      onConfirm: doTriggerNewsletter,
    });
  };

  const doTriggerNewsletter = async () => {
    setSending(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch('/api/admin/newsletters/trigger', { method: 'POST' });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Gönderim başarısız');
      setInfo(`Bülten gönderildi · ${body.sent ?? 0} mail · ${body.skipped ?? 0} atlandı · ${body.failed ?? 0} başarısız`);
      fetchData();
    } catch (e) {
      setError((e as Error).message);
    }
    setSending(false);
  };

  // KVKK / GDPR right-to-erasure: hard delete the row. Soft-delete
  // (unsubscribedAt) is the default for opt-outs; this is reserved for
  // explicit data-removal requests.
  const deleteSubscriber = (id: string, email: string) => {
    askConfirm({
      title: 'Aboneliği kalıcı sil?',
      body: `"${email}" aboneliğini KALICI olarak sileceksin. Bu işlem geri alınamaz. Yalnızca KVKK silme talepleri için kullan.`,
      confirmLabel: 'Kalıcı sil',
      cancelLabel: 'Vazgeç',
      variant: 'danger',
      onConfirm: () => doDeleteSubscriber(id, email),
    });
  };

  const doDeleteSubscriber = async (id: string, email: string) => {
    setDeletingId(id);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch(`/api/admin/newsletters/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Silme başarısız');
      }
      setInfo(`${email} kalıcı olarak silindi.`);
      fetchData();
    } catch (e) {
      setError((e as Error).message);
    }
    setDeletingId(null);
  };

  const hasActiveFilters = useMemo(
    () => !!(searchDebounced || (sourceFilter !== 'all') || (localeFilter !== 'all')) || range !== '30d' || status !== 'active',
    [searchDebounced, sourceFilter, localeFilter, range, status],
  );
  const resetFilters = () => {
    setRange('30d');
    setStatus('active');
    setLocaleFilter('all');
    setSourceFilter('all');
    setSearch('');
  };

  const rows = data?.data ?? [];
  const totalPages = data?.meta.totalPages ?? 1;

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-4 sm:px-7 py-6 lg:pb-8 lg:pt-4">
      <PageHeader
        eyebrow="BÜLTEN ABONELERİ"
        title="Bülten aboneleri"
        description="Pulse aylık bültenine kayıtlı kullanıcılar. KVKK uyumlu — her abone aboneliğini tek tıkla iptal edebilir."
        actions={
          <>
            <button
              onClick={fetchData}
              disabled={loading}
              className="bz-btn-ghost"
            >
              {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} strokeWidth={2} />}
              Yenile
            </button>
            <button
              onClick={downloadCsv}
              disabled={exporting || (data?.meta.total ?? 0) === 0}
              className="bz-btn-ghost"
            >
              {exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} strokeWidth={2} />}
              CSV İndir
            </button>
            <button
              onClick={triggerNewsletter}
              disabled={sending || (data?.summary.active ?? 0) === 0}
              className="bz-btn-lime"
            >
              {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} strokeWidth={2} />}
              Şimdi gönder
            </button>
          </>
        }
      />

      {!data && loading && (
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-4" aria-hidden="true">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bz-card space-y-3 p-4">
              <SkBox className="h-3 w-16" />
              <SkBox className="h-7 w-20" />
            </div>
          ))}
        </div>
      )}
      {data && (
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
          <StatCard label="Toplam abone" value={data.summary.total.toLocaleString('tr-TR')} icon={<Users size={14} />} />
          <StatCard label="Aktif" value={data.summary.active.toLocaleString('tr-TR')} icon={<Mail size={14} />} accent="#111110" />
          <StatCard label="İptal" value={data.summary.cancelled.toLocaleString('tr-TR')} icon={<X size={14} />} />
          <StatCard label="İptal oranı" value={`%${data.summary.cancelRate.toFixed(1)}`} icon={<TrendingDown size={14} />} />
        </div>
      )}

      {/* Filters */}
      <div className="rounded-[24px] border border-pn-line bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          {/* 4-column grid with short labels on mobile — the eyebrow-tracked
              labels pushed 'Tümü' off-screen in an overflow strip at 390px. */}
          <div
            role="group"
            aria-label="Tarih aralığı"
            className="grid w-full grid-cols-4 gap-1 rounded-[20px] border border-pn-line bg-pn-canvas p-1 text-[13px] font-medium sm:inline-flex sm:w-auto"
          >
            {(['7d', '30d', '90d', 'all'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                aria-pressed={range === opt}
                onClick={() => setRange(opt)}
                className={`min-w-0 rounded-[14px] px-1.5 py-1.5 transition-all sm:shrink-0 sm:px-3 ${
                  range === opt ? 'bg-pn-accent text-white ' : 'text-pn-ink-2 hover:text-pn-ink'
                }`}
              >
                <span className="sm:hidden">{RANGE_LABEL[opt].short}</span>
                <span className="hidden sm:inline">{RANGE_LABEL[opt].long}</span>
              </button>
            ))}
          </div>

          <PulseSelect
            value={status}
            onChange={(v) => setStatus(v as Status)}
            options={[
              { value: 'active', label: 'Aktif' },
              { value: 'cancelled', label: 'İptal' },
              { value: 'all', label: 'Tümü' },
            ]}
            ariaLabel="Durum filtresi"
            className="min-w-[120px]"
          />

          <PulseSelect
            value={localeFilter}
            onChange={(v) => setLocaleFilter(v as LocaleFilter)}
            options={[
              { value: 'all', label: 'Tüm diller' },
              { value: 'tr', label: 'Türkçe' },
              { value: 'en', label: 'English' },
            ]}
            ariaLabel="Dil filtresi"
            className="min-w-[130px]"
          />

          <PulseSelect
            value={sourceFilter}
            onChange={setSourceFilter}
            options={[
              { value: 'all', label: 'Tüm kaynaklar' },
              ...(data?.facets.sources ?? []).map((s) => ({
                value: s.value,
                label: `${getNewsletterSourceLabel(s.value, 'tr')} (${s.count})`,
              })),
            ]}
            ariaLabel="Kaynak filtresi"
            className="min-w-[170px]"
          />

          <div className="relative w-full flex-1 sm:w-auto sm:min-w-[200px]">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280]" strokeWidth={2} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="E-posta ara…"
              aria-label="Bülten abonesi ara"
              className="w-full rounded-[20px] border border-pn-line bg-white py-2 pl-9 pr-3 text-xs font-medium text-pn-ink outline-none focus:ring-2 focus:ring-pn-accent"
            />
          </div>

          {hasActiveFilters && (
            <button
              onClick={resetFilters}
              className="bz-btn bz-btn-sm"
            >
              <X size={12} strokeWidth={2} />
              Filtreleri temizle
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-[24px] border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700">{error}</div>
      )}
      {info && (
        <div className="rounded-[24px] border border-pn-accent bg-pn-accent-soft p-4 text-xs font-medium text-pn-ink">{info}</div>
      )}

      <div className="overflow-hidden rounded-[24px] border border-pn-line bg-white ">
        {loading && !data ? (
          // Row skeleton (§40.10) instead of a second spinner after loading.tsx.
          <div className="divide-y divide-pn-line" aria-busy="true">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-4">
                <SkBox className="h-4 w-48 max-w-[50%]" />
                <SkBox className="h-4 w-10" />
                <SkBox className="hidden h-4 w-24 md:block" />
                <SkBox className="ml-auto h-4 w-20" />
              </div>
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-12 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-pn-canvas text-[#6B7280]">
              <Mail size={22} strokeWidth={2} />
            </div>
            <p className="text-sm font-medium text-pn-ink">Kriterlere uyan abone yok</p>
            <p className="mt-1 text-xs font-medium text-[#6B7280]">Filtreleri değiştirerek veya temizleyerek tekrar deneyin.</p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="bg-pn-canvas">
                  <tr className="text-[13px] font-medium text-[#737373]">
                    <th className="px-5 py-3">E-posta</th>
                    <th className="px-5 py-3">Dil</th>
                    <th className="px-5 py-3">Kaynak</th>
                    <th className="px-5 py-3">Kayıt Tarihi</th>
                    <th className="px-5 py-3">Durum</th>
                    <th className="px-5 py-3 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pn-line">
                  {rows.map((r) => (
                    <tr key={r.id} className="hover:bg-pn-canvas/50">
                      <td className="px-5 py-3 font-medium text-pn-ink">
                        <a href={`mailto:${r.email}`} className="hover:underline">{r.email}</a>
                      </td>
                      <td className="px-5 py-3 text-pn-ink-2">
                        <span className="text-[13px] font-medium text-[#525252]">{r.locale.toUpperCase()}</span>
                      </td>
                      <td className="px-5 py-3 text-pn-ink-2">{getNewsletterSourceLabel(r.source, 'tr')}</td>
                      <td className="px-5 py-3 text-pn-ink-2">
                        {new Date(r.createdAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </td>
                      <td className="px-5 py-3">
                        <StatusPill cancelled={!!r.unsubscribedAt} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          onClick={() => deleteSubscriber(r.id, r.email)}
                          disabled={deletingId === r.id}
                          title="Kalıcı sil (KVKK)"
                          className="inline-flex items-center gap-1 rounded-full border border-pn-line bg-white px-2 py-1 text-[12px] font-medium text-[#525252] hover:border-red-300 hover:text-red-600 active:scale-95 disabled:opacity-50"
                        >
                          {deletingId === r.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} strokeWidth={2} />}
                          Sil
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="divide-y divide-pn-line md:hidden">
              {rows.map((r) => (
                <div key={r.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <a href={`mailto:${r.email}`} className="min-w-0 flex-1 truncate text-sm font-medium text-pn-ink hover:underline">{r.email}</a>
                    <StatusPill cancelled={!!r.unsubscribedAt} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-medium text-[#6B7280]">
                    <span>{r.locale.toUpperCase()}</span>
                    <span>·</span>
                    <span className="truncate">{getNewsletterSourceLabel(r.source, 'tr')}</span>
                    <span>·</span>
                    <span>{new Date(r.createdAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}</span>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <button
                      onClick={() => deleteSubscriber(r.id, r.email)}
                      disabled={deletingId === r.id}
                      className="inline-flex items-center gap-1 rounded-full border border-pn-line bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#525252] hover:border-red-300 hover:text-red-600 active:scale-95 disabled:opacity-50"
                    >
                      {deletingId === r.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} strokeWidth={2} />}
                      Kalıcı sil (KVKK)
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between gap-3 border-t border-pn-line bg-pn-canvas px-5 py-3">
                <p className="text-[13px] font-medium text-[#6B7280]">
                  Sayfa {data?.meta.page} / {totalPages} · Toplam {data?.meta.total}
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1 || loading}
                    className="rounded-[14px] border border-pn-line bg-white px-3 py-1.5 text-[13px] font-medium text-pn-ink hover:bg-pn-canvas active:scale-95 disabled:opacity-40"
                  >
                    Önceki
                  </button>
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page >= totalPages || loading}
                    className="rounded-[14px] border border-pn-line bg-white px-3 py-1.5 text-[13px] font-medium text-pn-ink hover:bg-pn-canvas active:scale-95 disabled:opacity-40"
                  >
                    Sonraki
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
      {confirmDialog}
    </div>
  );
}

function StatusPill({ cancelled }: { cancelled: boolean }) {
  return cancelled ? (
    <span className="inline-flex items-center gap-1 rounded-full border border-pn-line bg-white px-2 py-0.5 text-[12px] font-medium text-[#737373]">İptal</span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#E3F4A6] px-2 py-0.5 text-[12px] font-medium text-pn-ink">
      <span className="h-1.5 w-1.5 rounded-full bg-pn-ink" />Aktif
    </span>
  );
}
