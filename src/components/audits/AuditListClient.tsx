'use client';

// Denetim Merkezi — owner liste sayfası (spec §3.1).
//
// İki sekme: "Denetimlerim" ve "Hazır şablonlar"; sekmeler, arama ve hazır
// şablon süzgeçleri tek araç çubuğundadır. İstatistik kutusu, "Aktif işletme"
// kartı YOK: işletme seçimi kabuktaki tek anahtardır. Veri sunucudan gelir (ilk
// boyamada iskelet yok); başka işletmeye geçince yalnız liste alanı iskelet
// gösterir ve hiçbir zaman bir işletmenin satırları başka işletmenin başlığı
// altında çizilmez (`byBusiness` önbelleği etkin işletme id'sine göre anahtarlıdır).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BarChart3,
  ClipboardCheck,
  Copy as CopyIcon,
  Eye,
  Link2,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  AlertBanner,
  Badge,
  EmptyState,
  PageHeader,
  PulseMenu,
  PulseMenuDivider,
  PulseMenuItem,
  Tabs,
  useConfirmDialog,
} from '@/components/ui';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import type { Locale } from '@/lib/translations';
import { useDebouncedUrlInput, useUrlFilter } from '@/hooks/useUrlFilter';
import { parseAuditErrorResponse, summarizeAuditError } from '@/lib/audits/error-humanizer';
import { auditSectorForBusiness, deriveAuditStatus } from '@/lib/audits/kind';
import type { CatalogTemplateRow, OwnerAuditTemplateRow } from '@/lib/audits/queries';
import { useActiveBusinessSelection } from './useActiveBusinessSelection';
import ReadyTemplatesTab, { ReadyTemplatesFilters, useReadyTemplatesFilter } from './ReadyTemplatesTab';
import ShareLinksModal from './ShareLinksModal';
import Disclosure from './Disclosure';
import {
  SEARCH_MIN_AUDITS,
  deleteConfirmCopy,
  formatResponseStamp,
  itemsCount,
  kindLabel,
  matchesAuditQuery,
  pauseConfirmCopy,
  responsesCount,
  statusLabel,
} from './audit-ui';

interface RestaurantOption {
  id: string;
  name: string;
  category: string | null;
}

interface Props {
  locale: Locale;
  restaurants: RestaurantOption[];
  /** Sunucunun çözdüğü işletme (URL `?restaurantId` ya da ilk işletme). */
  hydratedRestaurantId: string | null;
  initialTemplates: OwnerAuditTemplateRow[];
  catalog: CatalogTemplateRow[];
  /** Salt-okunur (viewer) ekip üyesi false → yazma düğmeleri yok. */
  canWrite: boolean;
  appUrl: string;
}

type TabId = 'mine' | 'ready';

// How many times this list has mounted in this browser session. The first mount
// carries a fresh server render; a later one (Back from a detail/builder page)
// is restored from the router cache and its list can be older than the server.
let listMountCount = 0;

interface ShareTarget {
  row: OwnerAuditTemplateRow;
  restaurantId: string;
  autoPublish: boolean;
}

export default function AuditListClient({
  locale,
  restaurants,
  hydratedRestaurantId,
  initialTemplates,
  catalog,
  canWrite,
  appUrl,
}: Props) {
  const isTr = locale === 'tr';
  const router = useRouter();

  const business = useActiveBusinessSelection(restaurants, hydratedRestaurantId);
  const activeId = business.activeId;
  const activeRestaurant = restaurants.find((r) => r.id === activeId) ?? null;

  // İşletme id'sine göre önbellek. İlk değer sunucunun getirdiği işletmeye aittir.
  const [byBusiness, setByBusiness] = useState<Record<string, OwnerAuditTemplateRow[]>>(
    () => (hydratedRestaurantId ? { [hydratedRestaurantId]: initialTemplates } : {}),
  );
  // Kabuk `?restaurantId`'yi güncelleyip sayfa yeniden render olunca yeni sunucu
  // verisi prop olarak gelir; istemci isteği olmadan önbelleğe yaz.
  useEffect(() => {
    if (!hydratedRestaurantId) return;
    setByBusiness((prev) => ({ ...prev, [hydratedRestaurantId]: initialTemplates }));
  }, [hydratedRestaurantId, initialTemplates]);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const requestedRef = useRef<Set<string>>(new Set());

  const rows = activeId ? byBusiness[activeId] : undefined;

  // Önbellekte olmayan işletme: yalnız o işletmenin listesini çek.
  const hasCache = rows !== undefined;
  useEffect(() => {
    if (!business.ready || !activeId || hasCache) return;
    if (requestedRef.current.has(activeId)) return;
    requestedRef.current.add(activeId);
    setLoadError(null);
    const target = activeId;
    (async () => {
      try {
        const res = await fetch(`/api/restaurants/${target}/audits/templates`);
        if (!res.ok) {
          requestedRef.current.delete(target);
          const parsed = await parseAuditErrorResponse(res, locale);
          setLoadError(summarizeAuditError(parsed));
          return;
        }
        const json = (await res.json()) as { data?: OwnerAuditTemplateRow[] };
        setByBusiness((prev) => ({ ...prev, [target]: Array.isArray(json.data) ? json.data : [] }));
      } catch {
        requestedRef.current.delete(target);
        setLoadError(isTr ? 'Bağlantı hatası' : 'Connection error');
      }
    })();
  }, [business.ready, activeId, hasCache, retryTick, locale, isTr]);

  // Back from an audit/builder page restores this page from the router cache, so
  // a just-created or just-renamed audit can be missing. On a repeat mount, quietly
  // re-read the active business's list and swap it in (no skeleton, no flash).
  const isRepeatMountRef = useRef(false);
  useEffect(() => {
    isRepeatMountRef.current = listMountCount > 0;
    listMountCount += 1;
  }, []);
  useEffect(() => {
    if (!isRepeatMountRef.current || !business.ready || !activeId) return;
    const target = activeId;
    isRepeatMountRef.current = false;
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(`/api/restaurants/${target}/audits/templates`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) return;
        const json = (await res.json()) as { data?: OwnerAuditTemplateRow[] };
        if (Array.isArray(json.data)) {
          setByBusiness((prev) => ({ ...prev, [target]: json.data as OwnerAuditTemplateRow[] }));
        }
      } catch {
        // Keep showing the list we have; the next visit tries again.
      }
    })();
    return () => controller.abort();
  }, [business.ready, activeId]);

  const loadingRows = Boolean(activeId) && rows === undefined;
  const nonArchived = useMemo(() => (rows ?? []).filter((r) => r.status !== 'archived'), [rows]);
  const archived = useMemo(() => (rows ?? []).filter((r) => r.status === 'archived'), [rows]);

  // Sekme: `?tab=mine|ready` açık seçimdir; yoksa denetimi (arşivlenmiş olsa bile) varsa
  // "Denetimlerim", hiç yoksa ve katalogda şablon varsa "Hazır şablonlar". Son
  // denetimi arşivleyince sayfa başka sekmeye sıçramasın: arşiv bölümü
  // "Denetimlerim"in içinde. Katalog boşsa boş bir sekmeye açılmaz.
  const filters = useUrlFilter({ tab: '', q: '' });
  const tabParam = filters.values.tab;
  const hasCatalog = catalog.length > 0;
  const effectiveTab: TabId =
    tabParam === 'mine' || tabParam === 'ready'
      ? tabParam
      : loadingRows || (rows ?? []).length > 0 || !hasCatalog
        ? 'mine'
        : 'ready';

  const search = useDebouncedUrlInput(filters.values.q, (v) => filters.set('q', v));
  const showSearch = nonArchived.length >= SEARCH_MIN_AUDITS;
  const query = showSearch ? filters.values.q : '';
  const visible = useMemo(
    () => nonArchived.filter((r) => matchesAuditQuery(r.title, query)),
    [nonArchived, query],
  );

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [usingId, setUsingId] = useState<string | null>(null);
  const [shareFor, setShareFor] = useState<ShareTarget | null>(null);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [confirmEl, askConfirm] = useConfirmDialog();
  // "Kullan" çift tıklamasına / geri tuşuna karşı eşzamanlı kilit: yönlendirme
  // bitene kadar ikinci bir canlı kopya oluşmasın.
  const useGuardRef = useRef(false);

  const businessQuery = activeId ? `?restaurantId=${encodeURIComponent(activeId)}` : '';
  const base = `/${locale}/dashboard/audits`;
  const newHref = `${base}/new${businessQuery}`;
  const detailHref = (id: string) => `${base}/${id}`;
  const copyEditHref = (id: string) =>
    `${base}/new?from=${encodeURIComponent(id)}${activeId ? `&restaurantId=${encodeURIComponent(activeId)}` : ''}`;

  const updateRow = useCallback(
    (id: string, fn: (r: OwnerAuditTemplateRow) => OwnerAuditTemplateRow) => {
      if (!activeId) return;
      setByBusiness((prev) => ({
        ...prev,
        [activeId]: (prev[activeId] ?? []).map((r) => (r.id === id ? fn(r) : r)),
      }));
    },
    [activeId],
  );
  const removeRow = useCallback(
    (id: string) => {
      if (!activeId) return;
      setByBusiness((prev) => ({
        ...prev,
        [activeId]: (prev[activeId] ?? []).filter((r) => r.id !== id),
      }));
    },
    [activeId],
  );

  const failFrom = useCallback(
    async (res: Response) => {
      const parsed = await parseAuditErrorResponse(res, locale);
      setError(summarizeAuditError(parsed));
    },
    [locale],
  );

  async function handleUse(templateId: string) {
    if (!activeId || useGuardRef.current) return;
    useGuardRef.current = true;
    setUsingId(templateId);
    setError(null);
    try {
      const res = await fetch(`/api/restaurants/${activeId}/audits/templates/${templateId}/fork`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ publish: true, shareLink: true }),
      });
      if (!res.ok) {
        await failFrom(res);
        useGuardRef.current = false;
        setUsingId(null);
        return;
      }
      const json = (await res.json()) as { data?: { id?: string } };
      if (json.data?.id) {
        // Kilit yönlendirme bitene kadar açık kalır.
        router.push(`${base}/${json.data.id}?share=1`);
        return;
      }
      useGuardRef.current = false;
      setUsingId(null);
      router.refresh();
    } catch {
      setError(isTr ? 'Bağlantı hatası' : 'Connection error');
      useGuardRef.current = false;
      setUsingId(null);
    }
  }

  async function handleDuplicate(row: OwnerAuditTemplateRow) {
    if (!activeId || busyId) return;
    setBusyId(row.id);
    setError(null);
    try {
      const res = await fetch(`/api/restaurants/${activeId}/audits/templates/${row.id}/duplicate`, {
        method: 'POST',
      });
      if (!res.ok) {
        await failFrom(res);
        return;
      }
      const json = (await res.json()) as { data?: { id?: string } };
      if (json.data?.id) router.push(detailHref(json.data.id));
      else router.refresh();
    } catch {
      setError(isTr ? 'Bağlantı hatası' : 'Connection error');
    } finally {
      setBusyId(null);
    }
  }

  function askPause(row: OwnerAuditTemplateRow) {
    const copy = pauseConfirmCopy(locale);
    askConfirm({
      title: copy.title,
      body: copy.body,
      variant: 'danger',
      confirmLabel: copy.confirm,
      cancelLabel: isTr ? 'Vazgeç' : 'Cancel',
      onConfirm: async () => {
        if (!activeId) return;
        setBusyId(row.id);
        setError(null);
        try {
          const res = await fetch(`/api/restaurants/${activeId}/audits/templates/${row.id}`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ publish: false }),
          });
          if (!res.ok) {
            await failFrom(res);
            return;
          }
          updateRow(row.id, (r) => ({
            ...r,
            isPublished: false,
            status: deriveAuditStatus({
              isActive: r.isActive,
              isPublished: false,
              assignmentCount: r._count.assignments,
              responseCount: r._count.responses,
            }),
          }));
          setNotice(isTr ? 'Denetim duraklatıldı.' : 'Audit paused.');
          router.refresh();
        } catch {
          setError(isTr ? 'Bağlantı hatası' : 'Connection error');
        } finally {
          setBusyId(null);
        }
      },
    });
  }

  function askDelete(row: OwnerAuditTemplateRow) {
    const hasResponses = row._count.responses > 0;
    const copy = deleteConfirmCopy(hasResponses, locale);
    askConfirm({
      title: copy.title,
      body: copy.body,
      variant: 'danger',
      confirmLabel: copy.confirm,
      cancelLabel: isTr ? 'Vazgeç' : 'Cancel',
      onConfirm: async () => {
        if (!activeId) return;
        setBusyId(row.id);
        setError(null);
        try {
          const res = await fetch(`/api/restaurants/${activeId}/audits/templates/${row.id}`, {
            method: 'DELETE',
          });
          if (!res.ok) {
            await failFrom(res);
            return;
          }
          const json = (await res.json().catch(() => ({}))) as { mode?: string };
          if (json.mode === 'soft-disabled') {
            updateRow(row.id, (r) => ({ ...r, isActive: false, status: 'archived' }));
            setArchivedOpen(true);
            setNotice(isTr ? 'Denetim arşivlendi. Yanıtlar korunuyor.' : 'Audit archived. Responses are kept.');
          } else {
            removeRow(row.id);
            setNotice(isTr ? 'Denetim silindi.' : 'Audit deleted.');
          }
          router.refresh();
        } catch {
          setError(isTr ? 'Bağlantı hatası' : 'Connection error');
        } finally {
          setBusyId(null);
        }
      },
    });
  }

  // Kaynak şablon → etkin işletmede kullanılan (arşivlenmemiş) denetim sayısı.
  const inUse = useMemo(() => {
    const out: Record<string, number> = {};
    for (const r of nonArchived) {
      if (r.forkedFromId) out[r.forkedFromId] = (out[r.forkedFromId] ?? 0) + 1;
    }
    return out;
  }, [nonArchived]);

  const businessSector = auditSectorForBusiness(activeRestaurant?.category);
  const readyFilter = useReadyTemplatesFilter(catalog, locale, businessSector);

  function setTab(id: string) {
    filters.set('tab', id === 'mine' || id === 'ready' ? id : '');
  }

  const pageTitle = isTr ? 'Denetim Merkezi' : 'Audit Center';
  const pageDescription = isTr
    ? 'Ekibiniz için kontrol listeleri ve testler. Linki paylaşın, yanıtları burada okuyun.'
    : 'Checklists and tests for your team. Share a link and read the answers here.';

  // ─── İşletme yok ──────────────────────────────────────────────────────
  if (restaurants.length === 0) {
    return (
      <div className="mx-auto max-w-[1440px] space-y-4 px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
        <PageHeader title={pageTitle} description={pageDescription} />
        <EmptyState
          icon={<ClipboardCheck size={20} />}
          title={isTr ? 'Önce bir işletme ekleyin' : 'Add a business first'}
          body={isTr ? 'Denetimler bir işletmeye bağlıdır.' : 'Audits belong to a business.'}
          action={
            <Link href={`/${locale}/dashboard/restaurants`} className="bz-btn-primary min-h-11 sm:min-h-9">
              {isTr ? 'İşletmelere git' : 'Go to businesses'}
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
      <PageHeader
        title={pageTitle}
        description={pageDescription}
        actions={
          canWrite ? (
            <Link href={newHref} className="bz-btn-primary min-h-11 gap-2 sm:min-h-9">
              <Plus size={16} aria-hidden="true" />
              {isTr ? 'Yeni denetim' : 'New audit'}
            </Link>
          ) : undefined
        }
      />

      {error && (
        <AlertBanner kind="danger" onDismiss={() => setError(null)}>
          {error}
        </AlertBanner>
      )}
      {notice && (
        <AlertBanner kind="success" onDismiss={() => setNotice(null)}>
          {notice}
        </AlertBanner>
      )}

      {/* Tek araç çubuğu: sekmeler + (Denetimlerim) arama / (Hazır şablonlar) süzgeçler. */}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
        <Tabs
          className="shrink-0 [&_[role=tab]]:min-h-11 sm:[&_[role=tab]]:min-h-0"
          ariaLabel={isTr ? 'Denetim Merkezi bölümleri' : 'Audit Center sections'}
          active={effectiveTab}
          onChange={setTab}
          items={[
            {
              id: 'mine',
              label: isTr ? 'Denetimler' : 'Audits',
              count: loadingRows ? undefined : nonArchived.length,
            },
            { id: 'ready', label: isTr ? 'Hazır şablonlar' : 'Ready-made templates' },
          ]}
        />
        {effectiveTab === 'ready' ? (
          <ReadyTemplatesFilters filter={readyFilter} locale={locale} />
        ) : (
          showSearch &&
          !loadingRows && (
            <div className="relative w-full min-w-0 sm:max-w-[360px] sm:flex-1">
              <Search
                size={14}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#737373]"
              />
              <input
                type="search"
                className="bz-input pl-9"
                value={search.input}
                onChange={(e) => search.setInput(e.target.value)}
                placeholder={isTr ? 'Denetim ara' : 'Search audits'}
                aria-label={isTr ? 'Denetim ara' : 'Search audits'}
                enterKeyHint="search"
              />
            </div>
          )
        )}
      </div>

      {effectiveTab === 'ready' ? (
        <div role="tabpanel" aria-label={isTr ? 'Hazır şablonlar' : 'Ready-made templates'}>
          <ReadyTemplatesTab
            locale={locale}
            filter={readyFilter}
            inUse={inUse}
            canWrite={canWrite}
            usingId={usingId}
            onUse={(id) => void handleUse(id)}
            copyEditHref={copyEditHref}
            hasBusiness={Boolean(activeId)}
          />
        </div>
      ) : (
        <div role="tabpanel" aria-label={isTr ? 'Denetimler' : 'Audits'} className="space-y-4">
          {loadError && rows === undefined && (
            <AlertBanner
              kind="danger"
              onDismiss={() => {
                setLoadError(null);
              }}
            >
              <span>{loadError} </span>
              <button
                type="button"
                className="font-medium underline"
                onClick={() => {
                  setLoadError(null);
                  setRetryTick((n) => n + 1);
                }}
              >
                {isTr ? 'Tekrar dene' : 'Try again'}
              </button>
            </AlertBanner>
          )}

          {loadingRows && !loadError ? (
            <AuditRowsSkeleton />
          ) : nonArchived.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck size={20} />}
              title={
                archived.length > 0
                  ? isTr
                    ? 'Etkin denetim yok'
                    : 'No active audits'
                  : isTr
                    ? 'Henüz denetim yok'
                    : 'No audits yet'
              }
              body={
                !canWrite
                  ? isTr
                    ? 'Yeni bir denetim oluşturulunca burada görünür.'
                    : 'A new audit shows up here once it is created.'
                  : hasCatalog
                    ? isTr
                      ? 'Hazır bir şablon seçin, linki hemen hazır olur. İsterseniz "Yeni denetim" ile kendi listenizi yazın.'
                      : 'Pick a ready-made template and its link is ready right away. Or write your own list with "New audit".'
                    : isTr
                      ? 'İlk kontrol listenizi ya da testinizi "Yeni denetim" ile oluşturun, linkini ekibinizle paylaşın.'
                      : 'Create your first checklist or test with "New audit" and share its link with your team.'
              }
              action={
                canWrite && hasCatalog ? (
                  <button type="button" className="bz-btn min-h-11 sm:min-h-9" onClick={() => setTab('ready')}>
                    {isTr ? 'Hazır şablonlara bak' : 'Browse ready-made templates'}
                  </button>
                ) : undefined
              }
            />
          ) : (
            <>
              {visible.length === 0 ? (
                <EmptyState
                  icon={<Search size={20} />}
                  title={isTr ? 'Eşleşen denetim yok' : 'No matching audits'}
                  body={isTr ? 'Başka bir sözcükle arayın.' : 'Try another word.'}
                  action={
                    <button
                      type="button"
                      className="bz-btn min-h-11 sm:min-h-9"
                      onClick={() => {
                        search.replaceInput('');
                        filters.set('q', '');
                      }}
                    >
                      <X size={12} aria-hidden="true" /> {isTr ? 'Aramayı temizle' : 'Clear search'}
                    </button>
                  }
                />
              ) : (
                <ul className="bz-card pn-list px-5 py-2 sm:px-6">
                  {visible.map((row) => (
                    <AuditRow
                      key={row.id}
                      row={row}
                      locale={locale}
                      canWrite={canWrite}
                      busy={busyId === row.id}
                      detailHref={detailHref(row.id)}
                      resultsHref={`${detailHref(row.id)}/results`}
                      onShare={(autoPublish) =>
                        activeId && setShareFor({ row, restaurantId: activeId, autoPublish })
                      }
                      onResults={() => router.push(`${detailHref(row.id)}/results`)}
                      onEdit={() => router.push(`${detailHref(row.id)}/edit`)}
                      onDuplicate={() => void handleDuplicate(row)}
                      onPause={() => askPause(row)}
                      onDelete={() => askDelete(row)}
                    />
                  ))}
                </ul>
              )}
            </>
          )}

          {!loadingRows && archived.length > 0 && (
            <section>
              <Disclosure
                open={archivedOpen}
                onToggle={() => setArchivedOpen((v) => !v)}
                controls="audit-archived-list"
              >
                {isTr ? `Arşivlenenler (${archived.length})` : `Archived (${archived.length})`}
              </Disclosure>
              {archivedOpen && (
                <ul id="audit-archived-list" className="bz-card pn-list mt-2 px-5 py-2 sm:px-6">
                  {archived.map((row) => (
                    <li key={row.id} className="pn-list-row">
                      <div className="min-w-0 flex-1">
                        <Link
                          href={detailHref(row.id)}
                          className="block truncate text-[15px] font-medium text-pn-ink underline-offset-4 hover:underline"
                        >
                          {row.title}
                        </Link>
                        <p className="mt-0.5 text-[13px] text-[#737373]">
                          {responsesCount(row._count.responses, locale)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Link
                          href={`${detailHref(row.id)}/results`}
                          className="bz-btn bz-btn-sm min-h-11 sm:min-h-9"
                        >
                          {isTr ? 'Sonuçlar' : 'Results'}
                        </Link>
                        {canWrite && (
                          <PulseMenu
                            trigger={
                              <button
                                type="button"
                                className="bz-btn-icon h-11 w-11 sm:h-9 sm:w-9"
                                aria-label={isTr ? `${row.title} için diğer işlemler` : `More actions for ${row.title}`}
                                disabled={busyId === row.id}
                              >
                                <MoreHorizontal size={18} aria-hidden="true" />
                              </button>
                            }
                          >
                            <PulseMenuItem icon={<CopyIcon size={14} />} onSelect={() => void handleDuplicate(row)}>
                              {isTr ? 'Kopyasını oluştur' : 'Duplicate'}
                            </PulseMenuItem>
                          </PulseMenu>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      )}

      {shareFor && (
        <ShareLinksModal
          key={shareFor.row.id}
          locale={locale}
          restaurantId={shareFor.restaurantId}
          templateId={shareFor.row.id}
          title={shareFor.row.title}
          kind={shareFor.row.kind}
          isPublished={shareFor.row.isPublished}
          questionCount={shareFor.row._count.questions}
          appUrl={appUrl}
          autoPublish={shareFor.autoPublish}
          onClose={() => setShareFor(null)}
          onPublished={() => {
            updateRow(shareFor.row.id, (r) => ({ ...r, isPublished: true, status: 'live' }));
            router.refresh();
          }}
        />
      )}

      {confirmEl}
    </div>
  );
}

// ─── Satır ──────────────────────────────────────────────────────────────

/** Three placeholder rows in the same card as the real list. */
function AuditRowsSkeleton() {
  return (
    <div className="bz-card px-5 py-2 sm:px-6" aria-busy="true">
      <ul className="pn-list">
        {[0, 1, 2].map((i) => (
          <li key={i} className="pn-list-row flex-wrap gap-y-3 !py-4 sm:flex-nowrap sm:!gap-6">
            <div className="min-w-0 basis-full space-y-2.5 sm:flex-1 sm:basis-0">
              <SkBox className="h-4 w-64 max-w-full" />
              <SkBox className="h-3.5 w-72 max-w-full" />
            </div>
            <SkBox className="h-6 w-20" />
            <div className="ml-auto flex items-center gap-2">
              <SkBox className="h-11 w-[132px] rounded-full sm:h-9" />
              <SkBox className="h-11 w-11 rounded-full sm:h-9 sm:w-9" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AuditRow({
  row,
  locale,
  canWrite,
  busy,
  detailHref,
  resultsHref,
  onShare,
  onResults,
  onEdit,
  onDuplicate,
  onPause,
  onDelete,
}: {
  row: OwnerAuditTemplateRow;
  locale: Locale;
  canWrite: boolean;
  busy: boolean;
  detailHref: string;
  resultsHref: string;
  onShare: (autoPublish: boolean) => void;
  onResults: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onPause: () => void;
  onDelete: () => void;
}) {
  const isTr = locale === 'tr';
  const noQuestions = row._count.questions === 0;
  const answers = row._count.responses;
  const live = row.status === 'live';

  const stamp = formatResponseStamp(row.lastResponseAt, locale);
  const last = stamp
    ? isTr
      ? `son yanıt ${stamp.charAt(0).toLocaleLowerCase('tr-TR')}${stamp.slice(1)}`
      : `last response ${stamp.charAt(0).toLowerCase()}${stamp.slice(1)}`
    : null;
  const meta = [kindLabel(row.kind, locale), itemsCount(row._count.questions, locale, row.kind), last]
    .filter(Boolean)
    .join(', ');

  // Yayında ve yanıt alan denetim normal haldir: yalnız diğerleri rozet taşır.
  const chip = !live ? (
    <Badge kind={row.status === 'paused' ? 'warn' : 'ghost'} dot={false}>
      {statusLabel(row.status, locale)}
    </Badge>
  ) : answers === 0 ? (
    <Badge kind="lime">{statusLabel('live', locale)}</Badge>
  ) : null;

  return (
    <li className="pn-list-row relative flex-wrap gap-y-3 !py-4 sm:flex-nowrap sm:!gap-6">
      <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {/* Başlık bağlantısı bütün satırı kaplar; düğmeler üstünde kalır (z-10). */}
          <Link
            href={detailHref}
            className="min-w-0 truncate text-[15px] font-medium leading-snug text-pn-ink underline-offset-4 after:absolute after:-inset-x-3 after:inset-y-0 after:rounded-[16px] after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-pn-ink"
          >
            {row.title}
          </Link>
          {chip}
        </div>
        <p className="mt-1 text-[13px] leading-snug text-[#737373]">{meta}</p>
      </div>

      <p className="flex min-w-[88px] items-baseline gap-1.5 text-[13px] text-[#737373] sm:justify-end">
        <span className="pn-num text-[22px] leading-none text-pn-ink">{answers}</span>
        {isTr ? 'yanıt' : answers === 1 ? 'response' : 'responses'}
      </p>

      <div className="relative z-10 ml-auto flex shrink-0 items-center gap-2">
        {!canWrite ? (
          <Link href={resultsHref} className="bz-btn bz-btn-sm min-h-11 min-w-[132px] sm:min-h-9">
            {isTr ? 'Sonuçlar' : 'Results'}
          </Link>
        ) : live ? (
          <button
            type="button"
            className="bz-btn bz-btn-sm min-h-11 min-w-[132px] sm:min-h-9"
            onClick={() => onShare(false)}
            disabled={busy}
          >
            <Link2 size={14} aria-hidden="true" /> {isTr ? 'Linki paylaş' : 'Share link'}
          </button>
        ) : noQuestions ? (
          // Maddesi olmayan denetim yayınlanamaz: düğme doğrudan düzenlemeye götürür.
          <button
            type="button"
            className="bz-btn bz-btn-sm min-h-11 min-w-[132px] sm:min-h-9"
            onClick={onEdit}
            disabled={busy}
          >
            <Plus size={14} aria-hidden="true" /> {isTr ? 'Madde ekle' : 'Add items'}
          </button>
        ) : (
          <button
            type="button"
            className="bz-btn-primary bz-btn-sm min-h-11 min-w-[132px] sm:min-h-9"
            onClick={() => onShare(true)}
            disabled={busy}
          >
            {row.status === 'paused' ? <Play size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
            {row.status === 'paused' ? (isTr ? 'Yeniden başlat' : 'Restart') : isTr ? 'Yayınla' : 'Publish'}
          </button>
        )}

        {canWrite && (
          <PulseMenu
            trigger={
              <button
                type="button"
                className="bz-btn-icon h-11 w-11 sm:h-9 sm:w-9"
                aria-label={isTr ? `${row.title} için diğer işlemler` : `More actions for ${row.title}`}
                disabled={busy}
              >
                <MoreHorizontal size={18} aria-hidden="true" />
              </button>
            }
          >
            <PulseMenuItem icon={<BarChart3 size={14} />} onSelect={onResults}>
              {isTr ? 'Sonuçları aç' : 'Open results'}
            </PulseMenuItem>
            <PulseMenuItem icon={<Pencil size={14} />} onSelect={onEdit}>
              {isTr ? 'Düzenle' : 'Edit'}
            </PulseMenuItem>
            <PulseMenuItem icon={<CopyIcon size={14} />} onSelect={onDuplicate}>
              {isTr ? 'Kopyasını oluştur' : 'Duplicate'}
            </PulseMenuItem>
            {live && (
              <PulseMenuItem icon={<Pause size={14} />} onSelect={onPause}>
                {isTr ? 'Duraklat' : 'Pause'}
              </PulseMenuItem>
            )}
            <PulseMenuDivider />
            <PulseMenuItem icon={<Trash2 size={14} />} danger onSelect={onDelete}>
              {isTr ? 'Sil' : 'Delete'}
            </PulseMenuItem>
          </PulseMenu>
        )}
      </div>
    </li>
  );
}
