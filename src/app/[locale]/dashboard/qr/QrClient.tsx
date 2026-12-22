'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Copy, Download, Eye, Plus, Printer, QrCode, Trash2 } from 'lucide-react';
import {
  AlertBanner,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  PageHeader,
  PulseMenuDivider,
  PulseMenuItem,
  PulseSelect,
  Tabs,
} from '@/components/ui';
import { CreateQrDialog, type SavedQr } from '@/components/panel/qr/CreateQrDialog';
import { PrintKitDialog } from '@/components/panel/qr/PrintKitDialog';
import { QrDetailDialog } from '@/components/panel/qr/QrDetailDialog';
import { QrPointsCard } from '@/components/panel/qr/QrPointsCard';
import { useQrPerformance } from '@/components/panel/qr/useQrPerformance';
import {
  downloadQrPng,
  qrCodeName,
  qrDownloadErrorMessage,
  qrPlatformFilterOptions,
} from '@/components/panel/qr/qr-shared';
import { useActiveBusinessSelection } from '@/components/audits/useActiveBusinessSelection';
import { copyToClipboard } from '@/lib/clipboard';
import type { QrBusiness } from '@/lib/qr-business';
import { compareQrLabels, type QrPerformanceDays, type QrPointRow } from '@/lib/qr-performance';
import { dedupeQrRows } from '@/lib/qr-signature';
import { QrPointsSkeleton } from './_components/QrPointsSkeleton';

interface Restaurant extends QrBusiness {
  /** Public menu on + published: the print kit can add a menu QR. */
  menuEnabled?: boolean;
  menuPublished?: boolean;
}

export interface QrHistoryItem {
  id: string;
  qrUrl: string;
  tableNumber: string | null;
  platform: string | null;
  serviceType?: string | null;
  type?: string | null;
  /** Colours picked for the code; null in the default black and white. */
  darkColor?: string | null;
  lightColor?: string | null;
  createdAt: string;
  restaurantId: string;
}

/** One business's QR list — loaded once, kept while the owner switches. */
interface HistoryState {
  status: 'loading' | 'ok' | 'error';
  rows: QrHistoryItem[];
}

type Scope = 'business' | 'all';

/** A history request that hangs is aborted and shown as an error with retry
 *  instead of leaving the page on skeleton cards. */
const HISTORY_TIMEOUT_MS = 15_000;

/** `/qr/history` returns a bare array; tolerate `{ data: [] }` too. */
function parseHistoryRows(data: unknown, restaurantId: string): QrHistoryItem[] | null {
  const list = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { data?: unknown }).data)
      ? ((data as { data: unknown[] }).data)
      : null;
  if (!list) return null;
  return list
    .filter(
      (row): row is Omit<QrHistoryItem, 'restaurantId'> =>
        !!row && typeof row === 'object' && typeof (row as { id?: unknown }).id === 'string',
    )
    .map((row) => ({ ...row, restaurantId }));
}


interface QrClientProps {
  initialRestaurants?: Restaurant[];
  /** Server-rendered QR list per business (every listed business has an
   *  entry, `[]` when it has none). Undefined → loaded per business here. */
  initialHistories?: Record<string, QrHistoryItem[]>;
}

export default function QrClient({ initialRestaurants, initialHistories }: QrClientProps) {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const locale = params.locale === 'en' ? 'en' : 'tr';
  const isTr = locale === 'tr';
  const preselected = searchParams.get('restaurantId') || searchParams.get('restaurant') || '';
  const autoOpenCreate = searchParams.get('new') === '1';
  // `?kit=1` (setup checklist "Yazdır") opens the print kit for this
  // business's QR code, or the create dialog when it has none yet.
  const autoOpenKit = searchParams.get('kit') === '1';

  // §40.10 server-hydration — undefined → client fetch (admin session).
  const [restaurants, setRestaurants] = useState<Restaurant[]>(initialRestaurants ?? []);
  const [restaurantsLoaded, setRestaurantsLoaded] = useState(initialRestaurants !== undefined);
  const skipFirstRestaurantsFetchRef = useRef(initialRestaurants !== undefined);

  const [histories, setHistories] = useState<Record<string, HistoryState>>(() => {
    const out: Record<string, HistoryState> = {};
    for (const [id, rows] of Object.entries(initialHistories ?? {})) {
      out[id] = { status: 'ok', rows };
    }
    return out;
  });
  const inflightRef = useRef(new Map<string, AbortController>());

  const [scope, setScope] = useState<Scope>('business');
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [days, setDays] = useState<QrPerformanceDays>(30);
  const [showCreate, setShowCreate] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  // Short success note — "QR kodu oluşturuldu" / "Bağlantı kopyalandı".
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<QrHistoryItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  /** Codes in the print kit; all of one business. */
  const [printing, setPrinting] = useState<QrHistoryItem[]>([]);
  const [detail, setDetail] = useState<{ item: QrHistoryItem; stats: QrPointRow | null } | null>(null);

  // The page follows the shell's business switcher (?restaurantId + the
  // `buaze:active-restaurant-change` event) — no second business picker here.
  const { activeId, ready: selectionReady } = useActiveBusinessSelection(
    restaurants,
    preselected || null,
  );

  // "Tüm işletmeler" is a local view. Picking a business in the shell
  // switcher (even the one already active) brings the page back to that
  // business, otherwise the switch would look like it did nothing.
  useEffect(() => {
    const back = () => setScope('business');
    window.addEventListener('buaze:active-restaurant-change', back);
    return () => window.removeEventListener('buaze:active-restaurant-change', back);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // 1) Load restaurants once — §40.10 skip if SSR hydrated.
  useEffect(() => {
    if (skipFirstRestaurantsFetchRef.current) {
      skipFirstRestaurantsFetchRef.current = false;
      return;
    }
    let cancelled = false;
    fetch('/api/restaurants')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data) ? data : data?.data || [];
        setRestaurants(list);
      })
      .catch(() => {
        if (!cancelled) setRestaurants([]);
      })
      .finally(() => {
        if (!cancelled) setRestaurantsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 2) QR history per business. Each request has its own state, so one slow
  // or failing business never keeps the whole page on skeleton cards, and a
  // business that was already loaded is not fetched again when the owner
  // switches back to it.
  const loadHistory = useCallback((restaurantId: string) => {
    inflightRef.current.get(restaurantId)?.abort();
    const controller = new AbortController();
    inflightRef.current.set(restaurantId, controller);
    const isCurrent = () => inflightRef.current.get(restaurantId) === controller;
    const timer = window.setTimeout(() => controller.abort(), HISTORY_TIMEOUT_MS);
    setHistories((prev) => ({
      ...prev,
      [restaurantId]: { status: 'loading', rows: prev[restaurantId]?.rows ?? [] },
    }));
    fetch(`/api/restaurants/${restaurantId}/qr/history`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const rows = parseHistoryRows(await res.json(), restaurantId);
        if (!rows) throw new Error('Unexpected response');
        if (isCurrent()) {
          setHistories((prev) => ({
            ...prev,
            [restaurantId]: { status: 'ok', rows: dedupeQrRows(rows) },
          }));
        }
      })
      .catch(() => {
        if (isCurrent()) {
          setHistories((prev) => ({
            ...prev,
            [restaurantId]: { status: 'error', rows: prev[restaurantId]?.rows ?? [] },
          }));
        }
      })
      .finally(() => {
        window.clearTimeout(timer);
        if (isCurrent()) inflightRef.current.delete(restaurantId);
      });
  }, []);

  const multi = restaurants.length > 1;
  const effectiveScope: Scope = multi ? scope : 'business';

  const scopeIds = useMemo(
    () =>
      effectiveScope === 'all' ? restaurants.map((r) => r.id) : activeId ? [activeId] : [],
    [effectiveScope, restaurants, activeId],
  );
  const scopeIdsKey = scopeIds.join(',');

  useEffect(() => {
    if (!restaurantsLoaded || !selectionReady) return;
    for (const id of scopeIdsKey ? scopeIdsKey.split(',') : []) {
      if (!histories[id] && !inflightRef.current.has(id)) loadHistory(id);
    }
  }, [restaurantsLoaded, selectionReady, scopeIdsKey, histories, loadHistory]);

  const pending =
    !restaurantsLoaded ||
    !selectionReady ||
    scopeIds.some((id) => !histories[id] || histories[id].status === 'loading');
  const failedIds = scopeIds.filter((id) => histories[id]?.status === 'error');

  const items = useMemo(
    () => dedupeQrRows(scopeIds.flatMap((id) => histories[id]?.rows ?? [])),
    [scopeIds, histories],
  );

  const restaurantById = useMemo(() => {
    const m = new Map<string, Restaurant>();
    for (const r of restaurants) m.set(r.id, r);
    return m;
  }, [restaurants]);
  const activeRestaurant = activeId ? restaurantById.get(activeId) ?? null : null;

  // Platform options come from the QRs that actually exist. The filter is
  // hidden when it could only offer one choice.
  const platformOptions = useMemo(
    () =>
      qrPlatformFilterOptions(
        items.map((it) => it.platform),
        {
          all: isTr ? 'Bütün yorum sayfaları' : 'All review pages',
          general: isTr ? 'Varsayılan yorum sayfası' : 'Default review page',
        },
      ),
    [items, isTr],
  );
  const showPlatformFilter = platformOptions.length > 2;
  // A deleted QR or a business switch can remove the selected platform —
  // fall back to "all" instead of filtering by a choice that is not offered.
  const activePlatform =
    showPlatformFilter && platformOptions.some((o) => o.value === platformFilter)
      ? platformFilter
      : 'all';

  const filteredItems = useMemo(() => {
    if (activePlatform === 'all') return items;
    if (activePlatform === 'general') return items.filter((it) => !it.platform);
    return items.filter((it) => it.platform === activePlatform);
  }, [items, activePlatform]);

  const nameOfBusiness = useCallback(
    (id: string) => restaurantById.get(id)?.name || (isTr ? 'İşletme' : 'Business'),
    [restaurantById, isTr],
  );

  // Scans and ratings per label, for every business in view that has a code.
  const reportIds = useMemo(() => scopeIds.filter((id) => (histories[id]?.rows.length ?? 0) > 0), [scopeIds, histories]);
  const performance = useQrPerformance(reportIds, days, !pending);

  // A new code goes to the active business (the switcher picks it). The
  // all-businesses view keeps the dialog's business picker, as does a paused
  // active business (paused businesses cannot get new QR codes).
  const activeRestaurants = useMemo(
    () => restaurants.filter((r) => r.isActive !== false),
    [restaurants],
  );
  const dialogBusinesses =
    effectiveScope === 'business' && activeRestaurant && activeRestaurant.isActive !== false
      ? [activeRestaurant]
      : activeRestaurants;
  const dialogDefaultId =
    activeId && dialogBusinesses.some((r) => r.id === activeId) ? activeId : undefined;
  const existingCodes = useMemo(() => Object.values(histories).flatMap((h) => h.rows), [histories]);
  const printBusiness = printing.length > 0 ? restaurantById.get(printing[0].restaurantId) ?? null : null;
  const canCreate = restaurantsLoaded && activeRestaurants.length > 0;
  // Every business is paused — new QR codes cannot be created, so say why
  // instead of leaving a disabled button with no reason.
  const allPaused = restaurantsLoaded && restaurants.length > 0 && activeRestaurants.length === 0;
  const pausedText = isTr
    ? multi
      ? 'İşletmeleriniz duraklatılmış. Yeni QR oluşturmak için bir işletmeyi yeniden etkinleştirin.'
      : 'İşletmeniz duraklatılmış. Yeni QR oluşturmak için işletmeyi yeniden etkinleştirin.'
    : multi
      ? 'Your businesses are paused. Reactivate one to create new QR codes.'
      : 'Your business is paused. Reactivate it to create new QR codes.';

  // `?new=1` (top bar, setup list) opens the dialog; the flag is dropped so
  // a refresh does not open it again.
  useEffect(() => {
    if (!autoOpenCreate) return;
    if (!restaurantsLoaded || !selectionReady) return;
    if (activeRestaurants.length === 0) return;
    setShowCreate(true);
    const next = new URLSearchParams(searchParams.toString());
    next.delete('new');
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [
    autoOpenCreate,
    restaurantsLoaded,
    selectionReady,
    activeRestaurants.length,
    pathname,
    router,
    searchParams,
  ]);

  useEffect(() => {
    if (!autoOpenKit || !restaurantsLoaded || !selectionReady || !activeId) return;
    const history = histories[activeId];
    if (!history || history.status === 'loading') return;
    const rows = history.rows;
    const pick = rows.find((r) => !r.tableNumber && !r.platform) ?? rows[0] ?? null;
    if (pick) setPrinting([pick]);
    else if (activeRestaurants.length > 0) setShowCreate(true);
    const next = new URLSearchParams(searchParams.toString());
    next.delete('kit');
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [autoOpenKit, restaurantsLoaded, selectionReady, activeId, histories, activeRestaurants.length, pathname, router, searchParams]);

  // Printing from the kit completes the "print or share your QR" setup step
  // (best effort; a viewer's 403 is ignored).
  const markPrinted = useCallback((restaurantId: string) => {
    void fetch(`/api/restaurants/${restaurantId}/activation`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark_qr_printed' }),
    }).catch(() => undefined);
  }, []);

  const handleSaved = (restaurantId: string, rows: SavedQr[]) => {
    const ids = new Set(rows.map((r) => r.id));
    setHistories((prev) => ({
      ...prev,
      [restaurantId]: {
        status: prev[restaurantId]?.status ?? 'ok',
        rows: dedupeQrRows([...rows, ...(prev[restaurantId]?.rows ?? []).filter((r) => !ids.has(r.id))]),
      },
    }));
  };

  const retryFailed = () => {
    for (const id of failedIds) loadHistory(id);
  };

  // Delete confirms via ConfirmDialog, then runs optimistically; on failure
  // the row comes back and a banner explains.
  const confirmDelete = useCallback(async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setDeleting(true);
    setPageError(null);
    setHistories((prev) => {
      const current = prev[target.restaurantId];
      if (!current) return prev;
      return {
        ...prev,
        [target.restaurantId]: { ...current, rows: current.rows.filter((it) => it.id !== target.id) },
      };
    });
    try {
      const res = await fetch(`/api/restaurants/${target.restaurantId}/qr/history/${target.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch {
      setHistories((prev) => {
        const current = prev[target.restaurantId];
        return {
          ...prev,
          [target.restaurantId]: {
            status: current?.status ?? 'ok',
            rows: dedupeQrRows([...(current?.rows ?? []), target]),
          },
        };
      });
      setPageError(isTr ? 'QR kaydı silinemedi. Tekrar deneyin.' : 'Could not delete the QR record. Please try again.');
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  }, [pendingDelete, isTr]);

  const downloadPng = async (item: QrHistoryItem) => {
    setPageError(null);
    try {
      await downloadQrPng(item, `${nameOfBusiness(item.restaurantId)} - ${qrCodeName(item, locale)}`);
    } catch (err) {
      setPageError(qrDownloadErrorMessage(err, isTr));
    }
  };

  const copyLink = async (item: QrHistoryItem) => {
    const ok = await copyToClipboard(item.qrUrl);
    if (ok) setNotice(isTr ? 'Bağlantı kopyalandı.' : 'Link copied.');
    else setPageError(isTr ? 'Bağlantı kopyalanamadı.' : 'Could not copy the link.');
  };

  const menuItems = (item: QrHistoryItem) => (
    <>
      <PulseMenuItem icon={<Printer size={15} />} onSelect={() => setPrinting([item])}>
        {isTr ? 'Masa kartı ve çıkartma' : 'Table cards and stickers'}
      </PulseMenuItem>
      <PulseMenuItem icon={<Download size={15} />} onSelect={() => void downloadPng(item)}>
        {isTr ? 'PNG indir' : 'Download PNG'}
      </PulseMenuItem>
      <PulseMenuItem icon={<Copy size={15} />} onSelect={() => void copyLink(item)}>
        {isTr ? 'Bağlantıyı kopyala' : 'Copy link'}
      </PulseMenuItem>
      <PulseMenuItem icon={<Eye size={15} />} onSelect={() => window.open(item.qrUrl, '_blank', 'noopener,noreferrer')}>
        {isTr ? 'Müşteri sayfasını aç' : 'Open the customer page'}
      </PulseMenuItem>
      <PulseMenuDivider />
      <PulseMenuItem icon={<Trash2 size={15} />} danger onSelect={() => setPendingDelete(item)}>
        {isTr ? 'Listeden kaldır' : 'Remove from the list'}
      </PulseMenuItem>
    </>
  );

  // "Hepsini yazdır" needs one business: the kit carries its name and menu.
  const printable =
    effectiveScope === 'business' ? [...items].sort((a, b) => compareQrLabels(a.tableNumber, b.tableNumber)) : [];

  const showSkeleton = pending && items.length === 0;
  const loadFailed = !pending && items.length === 0 && failedIds.length > 0;

  return (
    <div className="mx-auto max-w-[1280px] px-4 sm:px-7 py-6 lg:pb-8 lg:pt-4 space-y-4">
      <PageHeader
        title={isTr ? 'QR kodları' : 'QR codes'}
        description={
          isTr
            ? 'Hangi kodun kaç puan getirdiğini görün, masa kartlarını buradan yazdırın.'
            : 'See how many ratings each code brings and print your table cards here.'
        }
        actions={
          // The empty page has its own button in the middle.
          items.length > 0 && (
            <>
              {printable.length > 1 && (
                <button type="button" onClick={() => setPrinting(printable)} className="bz-btn">
                  <Printer size={16} aria-hidden="true" />
                  {isTr ? 'Hepsini yazdır' : 'Print all'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                disabled={!canCreate}
                title={allPaused ? pausedText : undefined}
                className="bz-btn-primary disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Plus size={16} aria-hidden="true" />
                {isTr ? 'QR oluştur' : 'Create QR code'}
              </button>
            </>
          )
        }
      />

      {pageError && (
        <AlertBanner kind="danger" onDismiss={() => setPageError(null)}>
          {pageError}
        </AlertBanner>
      )}

      {notice && (
        <AlertBanner kind="success" onDismiss={() => setNotice(null)}>
          {notice}
        </AlertBanner>
      )}

      {allPaused && items.length > 0 && (
        <AlertBanner kind="info">
          {pausedText}{' '}
          <Link
            href={`/${locale}/dashboard/restaurants`}
            className="font-medium underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
          >
            {isTr ? 'İşletmelere git' : 'Go to businesses'}
          </Link>
        </AlertBanner>
      )}

      {failedIds.length > 0 && items.length > 0 && (
        <AlertBanner kind="warn">
          {isTr
            ? 'Bazı işletmelerin QR kodları yüklenemedi. '
            : "Some businesses' QR codes could not be loaded. "}
          <button
            type="button"
            onClick={retryFailed}
            className="font-medium underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
          >
            {isTr ? 'Tekrar dene' : 'Try again'}
          </button>
        </AlertBanner>
      )}

      {/* Businesses shown and review page; both hidden when there is
          nothing to choose. */}
      {(multi || showPlatformFilter) && (
        <div className="flex flex-wrap items-center gap-2">
          {multi && (
            <Tabs
              items={[
                { id: 'business', label: activeRestaurant?.name ?? (isTr ? 'Bu işletme' : 'This business') },
                { id: 'all', label: isTr ? 'Tüm işletmeler' : 'All businesses', count: restaurants.length },
              ]}
              active={effectiveScope}
              onChange={(id) => setScope(id as Scope)}
              ariaLabel={isTr ? 'Gösterilen işletmeler' : 'Businesses shown'}
              className="shrink-0"
            />
          )}
          {showPlatformFilter && (
            <PulseSelect
              value={activePlatform}
              onChange={setPlatformFilter}
              ariaLabel={isTr ? 'Yorum sayfasına göre süz' : 'Filter by review page'}
              className="w-full sm:ml-auto sm:w-[240px]"
              options={platformOptions}
            />
          )}
        </div>
      )}

      {showSkeleton && (
        <div aria-busy="true" aria-label={isTr ? 'QR kodları yükleniyor' : 'Loading QR codes'}>
          <QrPointsSkeleton />
        </div>
      )}

      {/* No business yet */}
      {!pending && restaurants.length === 0 && (
        <EmptyState
          icon={<QrCode size={28} />}
          title={isTr ? 'Henüz işletme eklenmemiş' : 'No business yet'}
          body={
            isTr
              ? 'QR kodu oluşturabilmek için önce bir işletme ekleyin.'
              : 'Add a business first to create QR codes.'
          }
          action={
            <Link
              href={`/${locale}/dashboard/restaurants/new`}
              className="bz-btn-primary inline-flex min-h-[44px] items-center gap-1.5 sm:min-h-[36px]"
            >
              <Plus size={14} />
              {isTr ? 'İşletme ekle' : 'Add business'}
            </Link>
          }
        />
      )}

      {loadFailed && (
        <ErrorState
          title={isTr ? 'QR kodları yüklenemedi' : 'QR codes could not be loaded'}
          body={
            isTr
              ? 'Bağlantınızda bir sorun olabilir. Tekrar deneyin.'
              : 'There may be a connection problem. Please try again.'
          }
          onRetry={retryFailed}
          retryLabel={isTr ? 'Tekrar dene' : 'Try again'}
        />
      )}

      {/* No QR codes yet: the one button that matters. */}
      {!pending && !loadFailed && restaurants.length > 0 && items.length === 0 && (
        <EmptyState
          icon={<QrCode size={28} />}
          title={
            effectiveScope === 'business' && activeRestaurant && multi
              ? isTr
                ? `${activeRestaurant.name} için henüz QR kodu yok`
                : `No QR codes for ${activeRestaurant.name} yet`
              : isTr
                ? 'Henüz QR kodu yok'
                : 'No QR codes yet'
          }
          body={
            allPaused
              ? pausedText
              : isTr
                ? 'Masalarınızın kodlarını tek seferde oluşturun, masa kartı olarak yazdırın. Okutan müşteri puan verir.'
                : 'Create the codes of all your tables at once and print them as table cards. Customers who scan one rate you.'
          }
          action={
            allPaused ? (
              <Link href={`/${locale}/dashboard/restaurants`} className="bz-btn">
                {isTr ? 'İşletmelere git' : 'Go to businesses'}
              </Link>
            ) : (
              <button type="button" onClick={() => setShowCreate(true)} disabled={!canCreate} className="bz-btn-primary">
                <Plus size={16} aria-hidden="true" />
                {isTr ? 'İlk QR kodunu oluştur' : 'Create the first QR code'}
              </button>
            )
          }
        />
      )}

      {filteredItems.length > 0 && (
        <QrPointsCard
          key={scopeIdsKey}
          items={filteredItems}
          performance={performance}
          days={days}
          onDaysChange={setDays}
          businessName={effectiveScope === 'all' ? nameOfBusiness : undefined}
          locale={locale}
          onOpen={(item, stats) => setDetail({ item, stats })}
          onPrint={(item) => setPrinting([item])}
          menuItems={menuItems}
        />
      )}

      {detail && (
        <QrDetailDialog
          item={detail.item}
          stats={detail.stats}
          days={days}
          businessName={nameOfBusiness(detail.item.restaurantId)}
          locale={locale}
          onClose={() => setDetail(null)}
          onPrint={() => {
            setPrinting([detail.item]);
            setDetail(null);
          }}
        />
      )}

      {showCreate && (
        <CreateQrDialog
          restaurants={dialogBusinesses}
          defaultRestaurantId={dialogDefaultId}
          locale={locale}
          existing={existingCodes}
          platformsHref={(id) => `/${locale}/dashboard/platforms?restaurantId=${encodeURIComponent(id)}`}
          onClose={() => setShowCreate(false)}
          onSaved={handleSaved}
          onPrint={(_, rows) => {
            setShowCreate(false);
            setPrinting(rows);
          }}
        />
      )}

      {printBusiness && (
        <PrintKitDialog
          targets={printing.map((it) => ({
            id: it.id,
            label: it.tableNumber || it.platform ? qrCodeName(it, locale) : null,
            qrUrl: it.qrUrl,
            darkColor: it.darkColor,
            lightColor: it.lightColor,
          }))}
          restaurant={{
            id: printBusiness.id,
            name: printBusiness.name,
            slug: printBusiness.slug,
            primaryColor: printBusiness.primaryColor ?? null,
            menuAvailable: printBusiness.menuEnabled === true && printBusiness.menuPublished === true,
          }}
          locale={locale}
          onClose={() => setPrinting([])}
          onPrinted={() => markPrinted(printBusiness.id)}
        />
      )}

      <ConfirmDialog
        open={!!pendingDelete}
        variant="danger"
        title={isTr ? 'QR kodunu listeden kaldır' : 'Remove the QR code from the list'}
        body={
          isTr
            ? 'Kod yalnız bu listeden kalkar. Basılmış kodlar çalışmaya ve puan toplamaya devam eder; aynı etiketle istediğiniz zaman yeniden oluşturabilirsiniz.'
            : 'The code only leaves this list. Printed codes keep working and collecting ratings; you can create it again with the same label anytime.'
        }
        confirmLabel={isTr ? 'Kaldır' : 'Remove'}
        cancelLabel={isTr ? 'Vazgeç' : 'Cancel'}
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
      />
    </div>
  );
}
