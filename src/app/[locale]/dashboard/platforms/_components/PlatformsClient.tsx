'use client';

// Owner `/dashboard/platforms`: where customers go after a rating.
//
// Left: the connected review platforms (does the link work, how many
// customers went on to it in the last 30 days) and the ones that can still
// be added, as small logo tiles. Right: the routing rule and the contact
// links of the customer page. The business is picked with the shell's
// switcher and the page follows `?restaurantId`; the first tab carries its
// name. All scoped businesses are in props, so following a switch never
// needs a server round trip and never shows another business's numbers.
// Franchise owners also get the "Tüm işletmeler" matrix (?view=all).
//
// Hydration: nothing reads localStorage during render. When the URL has no
// ?restaurantId and the owner has more than one business, a skeleton renders
// until the remembered business is resolved after mount (the shell's
// active-business effect and this page then agree on the same id).

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, Plug, RefreshCw } from 'lucide-react';
import { AlertBanner, EmptyState, PageHeader, Tabs } from '@/components/ui';
import { PlatformsPortfolio } from '@/components/dashboard/platforms/PlatformsPortfolio';
import DefaultRedirectPicker from '@/components/dashboard/DefaultRedirectPicker';
import RedirectThresholdPicker from '@/components/dashboard/RedirectThresholdPicker';
import { AddPlatformTiles } from '@/components/dashboard/platforms/AddPlatformTiles';
import { ConnectedPlatformRow } from '@/components/dashboard/platforms/ConnectedPlatformRow';
import { ContactChannels } from '@/components/dashboard/platforms/ContactChannels';
import { PlatformCard } from '@/components/dashboard/platforms/PlatformCard';
import { platformPageHref } from '@/components/dashboard/platforms/platform-href';
import { useFocusClearance } from '@/components/dashboard/platforms/useFocusClearance';
import { PlatformsOverviewBodySkeleton } from '@/components/dashboard/platforms/PlatformSkeletons';
import {
  ACTIVE_BUSINESS_STORAGE_KEY,
  resolveActiveRestaurantId,
  setRestaurantParam,
} from '@/lib/active-business';
import {
  PLATFORM_LINKS_LABEL,
  type PlatformEnabledField,
  type PlatformUrlField,
} from '@/lib/platform-management';
import {
  computePlatformLinkStatuses,
  countTestableLinks,
  defaultPickerPlatformIds,
  describeLinkSummary,
  isPlatformLinkVisible,
  sortPlatformLinkStatuses,
  summarizePlatformLinks,
  type LatestCheckLite,
} from '@/lib/platform-link-status';
import PlanLockedNotice from '@/components/dashboard/plan/PlanLockedNotice';

export type PlatformsRestaurant = {
  id: string;
  name: string;
  category: string;
  externalPlatformsEnabled: boolean;
  defaultRedirectPlatform: string | null;
  redirectMinRating: number | null;
} & Record<PlatformUrlField, string | null> &
  Record<PlatformEnabledField, boolean>;

interface PlatformsClientProps {
  locale: 'tr' | 'en';
  restaurants: PlatformsRestaurant[];
  checksByRestaurant: Record<string, Record<string, LatestCheckLite>>;
  /** Customers sent to each platform in the last 30 days: business → provider → count. */
  opensByRestaurant: Record<string, Record<string, number>>;
  initialRestaurantId: string;
  /** Server render time — first client render uses the same reference so
   *  "son kontrol 2 sa önce" text hydrates identically. */
  serverNow: number;
  /** Paused businesses left out of this page (named in the matrix note). */
  hiddenPausedCount?: number;
}

interface RetestResult {
  provider: string;
  ok: boolean;
  statusCode?: number | null;
  error?: string | null;
  checkedAt?: string;
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2! focus-visible:ring-pn-accent focus-visible:ring-offset-2';

function readStoredRestaurantId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_BUSINESS_STORAGE_KEY);
  } catch {
    return null;
  }
}

export default function PlatformsClient({
  locale,
  restaurants,
  checksByRestaurant,
  opensByRestaurant,
  initialRestaurantId,
  serverNow,
  hiddenPausedCount = 0,
}: PlatformsClientProps) {
  const isTr = locale === 'tr';
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryRestaurantId = searchParams.get('restaurantId') ?? searchParams.get('restaurant');

  const [rows, setRows] = useState<PlatformsRestaurant[]>(restaurants);
  const [checks, setChecks] = useState(checksByRestaurant);
  const [selectedId, setSelectedId] = useState<string>(initialRestaurantId);
  // Skeleton (not the first business's data) until the remembered business
  // is known — only needed when the URL does not already name one.
  const [resolved, setResolved] = useState<boolean>(() => Boolean(queryRestaurantId) || restaurants.length <= 1);
  const [nowMs, setNowMs] = useState<number>(serverNow);
  const [retesting, setRetesting] = useState(false);
  const [retestNotice, setRetestNotice] = useState<string>('');
  const [retestError, setRetestError] = useState<string | null>(null);
  // §49 — franchise owners get an "all businesses" matrix (?view=all).
  const [view, setView] = useState<'business' | 'all'>(() =>
    restaurants.length > 1 && searchParams.get('view') === 'all' ? 'all' : 'business',
  );
  useFocusClearance();

  useEffect(() => setRows(restaurants), [restaurants]);
  useEffect(() => setChecks(checksByRestaurant), [checksByRestaurant]);
  useEffect(() => setNowMs(Date.now()), []);

  // Resolve the active business after mount: ?restaurantId → remembered
  // business → first. Keep the URL in sync with replaceState (no server
  // round trip — all businesses' data is already here). Next 15 syncs
  // useSearchParams from replaceState, so the shell sees the same id and does
  // not issue its own router.replace for it.
  useEffect(() => {
    const next = resolveActiveRestaurantId({
      restaurants: rows,
      queryRestaurantId,
      storedRestaurantId: readStoredRestaurantId(),
    });
    if (!next) return;
    setSelectedId(next);
    setResolved(true);
    if (queryRestaurantId !== next) {
      const search = setRestaurantParam(window.location.search, next);
      window.history.replaceState(null, '', `${window.location.pathname}?${search}${window.location.hash}`);
    }
  }, [queryRestaurantId, rows]);

  // "Değiştir" links from the provider page and settings land on
  // #yonlendirme. On client navigation Next applies the hash scroll while
  // loading.tsx is still on screen (the section does not exist yet), and
  // when the URL names no business the skeleton is up until `resolved`. So
  // scroll once the real content is rendered. scrollIntoView also scrolls
  // the lg panel scroll container (§42.5.1); the section has scroll-mt-24.
  useEffect(() => {
    if (!resolved || window.location.hash !== '#yonlendirme') return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById('yonlendirme')?.scrollIntoView({ block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [resolved]);

  // A finished "Tümünü kontrol et" message belongs to the business it ran
  // for — clear it when the page follows a business switch.
  useEffect(() => {
    setRetestNotice('');
    setRetestError(null);
  }, [selectedId]);

  const restaurant = rows.find((row) => row.id === selectedId) ?? rows[0];
  const restaurantChecks = useMemo(() => checks[restaurant.id] ?? {}, [checks, restaurant.id]);

  const statuses = useMemo(
    () => computePlatformLinkStatuses(restaurant, restaurantChecks),
    [restaurant, restaurantChecks],
  );
  const reviewStatuses = statuses.filter((status) => status.platform.category === 'review');
  // With a saved link (or switched off with one): a row. Without: a tile.
  const linked = sortPlatformLinkStatuses(
    reviewStatuses.filter((status) => status.url !== null),
    restaurant.category,
  );
  const addable = sortPlatformLinkStatuses(
    reviewStatuses.filter((status) => status.url === null && isPlatformLinkVisible(status)),
    restaurant.category,
  );
  const addableOther = sortPlatformLinkStatuses(
    reviewStatuses.filter((status) => status.url === null && !isPlatformLinkVisible(status)),
    restaurant.category,
  );
  const contactStatuses = statuses.filter((status) => status.platform.category !== 'review');
  const testableCount = countTestableLinks(statuses);
  const pickerIds = useMemo(() => defaultPickerPlatformIds(restaurant), [restaurant]);
  const opens = opensByRestaurant[restaurant.id] ?? {};

  const updateRow = useCallback((id: string, patch: Partial<PlatformsRestaurant>) => {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }, []);

  const changeView = (next: 'business' | 'all') => {
    setView(next);
    const params = new URLSearchParams(window.location.search);
    if (next === 'all') params.set('view', 'all');
    else params.delete('view');
    const search = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${search ? `?${search}` : ''}`);
  };

  const openBusinessFromPortfolio = (id: string) => {
    selectRestaurant(id);
    changeView('business');
    window.requestAnimationFrame(() => document.getElementById('pl-linked')?.scrollIntoView({ block: 'start' }));
  };

  const selectRestaurant = (id: string) => {
    if (id === selectedId) return;
    setSelectedId(id);
    setRetestNotice('');
    setRetestError(null);
    try {
      window.localStorage.setItem(ACTIVE_BUSINESS_STORAGE_KEY, id);
    } catch {
      /* storage blocked — URL still carries the selection */
    }
    window.dispatchEvent(new CustomEvent('buaze:active-restaurant-change', { detail: { restaurantId: id } }));
    const search = setRestaurantParam(window.location.search, id);
    window.history.replaceState(null, '', `${window.location.pathname}?${search}`);
  };

  const runRetestAll = async () => {
    if (retesting || testableCount === 0) return;
    const id = restaurant.id;
    setRetesting(true);
    setRetestNotice('');
    setRetestError(null);
    try {
      const response = await fetch(`/api/restaurants/${id}/integrations/retest?locale=${locale}`, {
        method: 'POST',
      });
      if (response.status === 429) {
        const retryAfter = Number(response.headers.get('Retry-After') || '0');
        setRetestNotice(
          isTr
            ? `Çok sık denendi. ${retryAfter > 0 ? `${retryAfter} saniye sonra` : 'Biraz sonra'} tekrar deneyin.`
            : `Too many checks. Try again ${retryAfter > 0 ? `in ${retryAfter} seconds` : 'shortly'}.`,
        );
        return;
      }
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || (isTr ? 'Kontrol yapılamadı.' : 'Could not run the check.'));
      }
      const results: RetestResult[] = Array.isArray(data?.results) ? data.results : [];
      setChecks((current) => {
        const nextForRestaurant = { ...(current[id] ?? {}) };
        for (const result of results) {
          nextForRestaurant[result.provider] = {
            ok: Boolean(result.ok),
            checkedAt: result.checkedAt ?? new Date().toISOString(),
            error: result.error ?? null,
            statusCode: typeof result.statusCode === 'number' ? result.statusCode : null,
          };
        }
        return { ...current, [id]: nextForRestaurant };
      });
      setNowMs(Date.now());
      const okCount = results.filter((result) => result.ok).length;
      const failCount = results.length - okCount;
      setRetestNotice(
        failCount === 0
          ? isTr
            ? `${okCount} link kontrol edildi, hepsi çalışıyor.`
            : `${okCount} ${okCount === 1 ? 'link' : 'links'} checked, all working.`
          : isTr
            ? `${results.length} link kontrol edildi: ${okCount} çalışıyor, ${failCount} açılmadı.`
            : `${results.length} links checked: ${okCount} working, ${failCount} did not open.`,
      );
      router.refresh();
    } catch (err) {
      setRetestError(
        err instanceof Error && err.message
          ? err.message
          : isTr
            ? 'Kontrol yapılamadı. Bağlantınızı kontrol edip tekrar deneyin.'
            : 'Could not run the check. Check your connection and try again.',
      );
    } finally {
      setRetesting(false);
    }
  };

  const title = isTr ? PLATFORM_LINKS_LABEL.tr : PLATFORM_LINKS_LABEL.en;
  const header = (
    <PageHeader
      title={title}
      description={
        isTr
          ? 'Yüksek puan veren müşterilerinizin geçtiği yorum sayfaları ve müşteri sayfanızdaki iletişim linkleri.'
          : 'The review pages customers go on to after a high rating, and the contact links on your customer page.'
      }
    />
  );

  if (!resolved) {
    return (
      <>
        {header}
        {/* Unresolved only happens with 2+ businesses, so the view tabs come. */}
        <PlatformsOverviewBodySkeleton withTabs />
      </>
    );
  }

  const exportHref = `/api/dashboard/platforms/log/export?locale=${locale}&restaurantId=${encodeURIComponent(restaurant.id)}`;

  // §49 — franchise owners switch between this business and the matrix.
  // In the matrix view the same row also carries its filter and check-all
  // action (one toolbar instead of a tab row + a section header).
  const viewTabs =
    rows.length > 1 ? (
      <Tabs
        items={[
          { id: 'business', label: <span className="max-w-[200px] truncate">{restaurant.name}</span> },
          { id: 'all', label: isTr ? 'Tüm işletmeler' : 'All businesses', count: rows.length },
        ]}
        active={view}
        onChange={(id) => changeView(id as 'business' | 'all')}
        ariaLabel={isTr ? 'Görünüm' : 'View'}
      />
    ) : null;

  const retestButton = (
    <button
      type="button"
      onClick={runRetestAll}
      // Not `disabled` while running: disabling the focused button
      // would drop keyboard focus to <body>. The handler guards re-entry.
      aria-disabled={retesting || undefined}
      aria-busy={retesting || undefined}
      className={`bz-btn-ghost inline-flex min-h-[44px] w-full items-center justify-center gap-2 text-[14px] sm:w-auto ${FOCUS_RING}`}
    >
      {retesting ? (
        <Loader2 size={15} className="animate-spin" aria-hidden="true" />
      ) : (
        <RefreshCw size={15} aria-hidden="true" />
      )}
      {retesting ? (isTr ? 'Kontrol ediliyor' : 'Checking') : isTr ? 'Tümünü kontrol et' : 'Check all'}
    </button>
  );

  const tiles = (list: typeof addable) => <AddPlatformTiles statuses={list} locale={locale} restaurantId={restaurant.id} />;

  return (
    <>
      {header}

      {view === 'all' && rows.length > 1 ? (
        <PlatformsPortfolio
          locale={locale}
          businesses={rows}
          checksById={checks}
          toolbarStart={viewTabs}
          hiddenPausedCount={hiddenPausedCount}
          onOpenBusiness={openBusinessFromPortfolio}
          onChecks={(restaurantId, next) => {
            setChecks((current) => ({ ...current, [restaurantId]: next }));
            setNowMs(Date.now());
          }}
        />
      ) : (
        <>
          {viewTabs}

          <div className="grid items-start gap-2.5 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="grid min-w-0 gap-2.5">
              {restaurant.externalPlatformsEnabled === false && (
                <PlanLockedNotice
                  module="externalPlatforms"
                  locale={locale}
                  variant="inline"
                  surface="white"
                  businessName={restaurant.name}
                  note={isTr ? 'Kayıtlı linkler korunur.' : 'Saved links are kept.'}
                />
              )}

              {/* ── Connected review platforms ─────────────────────────── */}
              <div id="pl-linked" className="scroll-mt-24">
                <PlatformCard
                  titleId="pl-review-title"
                  title={isTr ? 'Bağlı platformlar' : 'Connected platforms'}
                  description={linked.length > 0 ? describeLinkSummary(summarizePlatformLinks(linked), locale) : undefined}
                  actions={testableCount > 0 ? retestButton : undefined}
                >
                  {/* Always mounted (live regions must exist before their text changes). */}
                  <p
                    role="status"
                    aria-live="polite"
                    className="text-[13px] leading-[1.5] text-[#525252] [&:not(:empty)]:-mt-1 [&:not(:empty)]:mb-2"
                  >
                    {retestNotice}
                  </p>
                  {retestError && (
                    <div className="mb-3">
                      <AlertBanner kind="danger" onDismiss={() => setRetestError(null)}>
                        {retestError}
                      </AlertBanner>
                    </div>
                  )}

                  {linked.length > 0 ? (
                    <ul className="pn-list -mt-2">
                      {linked.map((status) => (
                        <ConnectedPlatformRow
                          key={status.platform.slug}
                          status={status}
                          opens={opens[status.platform.provider] ?? 0}
                          locale={locale}
                          restaurantId={restaurant.id}
                          nowMs={nowMs}
                        />
                      ))}
                    </ul>
                  ) : (
                    <EmptyState
                      icon={<Plug size={20} />}
                      title={isTr ? 'Henüz bağlı bir platform yok' : 'No platform connected yet'}
                      body={
                        isTr
                          ? 'Google ile başlayın: işletmenizi adıyla bulun, yorum sayfanız bağlansın.'
                          : 'Start with Google: find your business by name and its review page is connected.'
                      }
                      action={
                        <Link
                          href={platformPageHref(locale, 'google', restaurant.id)}
                          className={`bz-btn-primary inline-flex min-h-[44px] items-center justify-center ${FOCUS_RING}`}
                        >
                          {isTr ? "Google'ı bağla" : 'Connect Google'}
                        </Link>
                      }
                    />
                  )}

                  {linked.length > 0 && (
                    <p className="mt-2 border-t border-pn-line pt-4 text-[13px] leading-[1.55] text-[#737373]">
                      {isTr
                        ? 'Linkler her gün kendiliğinden kontrol edilir. Bazı platformlar bu kontrolü engeller; açılmadı görünen bir link tarayıcınızda yine de açılabilir. '
                        : 'Links are checked automatically every day. Some platforms block this check, so a link marked as not opening may still work in your browser. '}
                      <a
                        href={exportHref}
                        download
                        className={`rounded-[6px] font-medium text-pn-ink underline decoration-[#C4C4C4] underline-offset-[3px] hover:decoration-pn-ink ${FOCUS_RING}`}
                      >
                        {isTr ? 'Kontrol geçmişini indir' : 'Download the check history'}
                      </a>
                    </p>
                  )}
                </PlatformCard>
              </div>

              {/* ── Platforms that can be added ─────────────────────────── */}
              {addable.length + addableOther.length > 0 && (
                <PlatformCard
                  titleId="pl-add-title"
                  title={isTr ? 'Ekleyebileceğiniz platformlar' : 'Platforms you can add'}
                  description={
                    isTr
                      ? 'Yalnız işletmenizin sayfası olanları ekleyin.'
                      : 'Add only the ones where your business has a page.'
                  }
                >
                  {addable.length > 0 && tiles(addable)}
                  {addableOther.length > 0 && (
                    <details className={`group/other ${addable.length > 0 ? 'mt-3' : ''}`}>
                      <summary
                        className={`inline-flex min-h-[44px] cursor-pointer list-none items-center rounded-full text-[14px] font-medium text-pn-ink underline decoration-[#C4C4C4] underline-offset-[4px] hover:decoration-pn-ink group-open/other:mb-2 [&::-webkit-details-marker]:hidden ${FOCUS_RING}`}
                      >
                        <span className="group-open/other:hidden">
                          {isTr ? `${addableOther.length} platform daha` : `${addableOther.length} more`}
                        </span>
                        <span className="hidden group-open/other:inline">{isTr ? 'Daha az' : 'Fewer'}</span>
                      </summary>
                      {tiles(addableOther)}
                    </details>
                  )}
                </PlatformCard>
              )}
            </div>

            <div className="grid min-w-0 gap-2.5">
              {/* ── Customer routing (business-level) ───────────────────── */}
              <div id="yonlendirme" className="scroll-mt-24">
                <PlatformCard
                  titleId="pl-routing-title"
                  title={isTr ? 'Müşteri yönlendirme' : 'Customer routing'}
                >
                  <h3 id="pl-threshold-label" className="mb-2.5 text-[14px] font-medium text-pn-ink">
                    {isTr ? 'Yorum sayfası kime açılsın?' : 'Who gets the review page?'}
                  </h3>
                  <RedirectThresholdPicker
                    key={`threshold-${restaurant.id}`}
                    restaurantId={restaurant.id}
                    initialValue={restaurant.redirectMinRating}
                    locale={locale}
                    labelId="pl-threshold-label"
                    onSaved={(next) => updateRow(restaurant.id, { redirectMinRating: next })}
                  />
                  <h3 id="pl-default-label" className="mb-2.5 mt-6 text-[14px] font-medium text-pn-ink">
                    {isTr ? 'Hangi platform açılsın?' : 'Which platform opens?'}
                  </h3>
                  <DefaultRedirectPicker
                    key={`default-${restaurant.id}`}
                    restaurantId={restaurant.id}
                    enabledPlatforms={pickerIds}
                    initialValue={restaurant.defaultRedirectPlatform}
                    locale={locale}
                    labelId="pl-default-label"
                    onSaved={(next) => updateRow(restaurant.id, { defaultRedirectPlatform: next })}
                  />
                </PlatformCard>
              </div>

              {/* ── Contact channels ───────────────────────────────────── */}
              <PlatformCard
                titleId="pl-contact-title"
                title={isTr ? 'İletişim linkleri' : 'Contact links'}
                description={isTr ? 'Müşteri sayfanızda görünür.' : 'Shown on your customer page.'}
              >
                <ContactChannels statuses={contactStatuses} locale={locale} restaurantId={restaurant.id} nowMs={nowMs} />
              </PlatformCard>
            </div>
          </div>
        </>
      )}
    </>
  );
}
