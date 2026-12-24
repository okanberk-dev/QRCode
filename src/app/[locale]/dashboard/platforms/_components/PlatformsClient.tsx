'use client';

// Owner `/dashboard/platforms`: where customers go after a rating.
//
// The connected review platforms as plain rows (broken ones first, each row
// opens the platform's own page), then what a high rating opens, the
// platforms that can be added, and the contact links of the customer page.
// The business is picked with the shell's switcher and the page follows
// `?restaurantId`. All scoped businesses are in props, so following a switch never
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
import { Download, Plug, RefreshCw } from 'lucide-react';
import { AlertBanner, EmptyState, PageHeader } from '@/components/ui';
import { Segmented } from '@/components/ui/Segmented';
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
    window.scrollTo(0, 0);
    document.getElementById('panel-main-content')?.scrollIntoView({ block: 'start' });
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
            ? `Çok sık denendi. ${retryAfter > 0 ? `${retryAfter} saniye sonra` : 'Biraz sonra'} yeniden deneyin.`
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
      const okCount = results.filter((result) => result.ok).length;
      const failCount = results.length - okCount;
      setRetestNotice(
        failCount === 0
          ? isTr
            ? `${okCount} bağlantı kontrol edildi, hepsi çalışıyor.`
            : `${okCount} ${okCount === 1 ? 'link' : 'links'} checked, all working.`
          : isTr
            ? `${results.length} bağlantı kontrol edildi: ${okCount} çalışıyor, ${failCount} açılmadı.`
            : `${results.length} links checked: ${okCount} working, ${failCount} did not open.`,
      );
      router.refresh();
    } catch (err) {
      setRetestError(
        err instanceof Error && err.message
          ? err.message
          : isTr
            ? 'Kontrol yapılamadı. Bağlantınızı kontrol edip yeniden deneyin.'
            : 'Could not run the check. Check your connection and try again.',
      );
    } finally {
      setRetesting(false);
    }
  };

  const title = isTr ? PLATFORM_LINKS_LABEL.tr : PLATFORM_LINKS_LABEL.en;

  if (!resolved) {
    return (
      <>
        <PageHeader title={title} />
        {/* Unresolved only happens with 2+ businesses, so the switch comes too. */}
        <PlatformsOverviewBodySkeleton withTabs />
      </>
    );
  }

  const exportHref = `/api/dashboard/platforms/log/export?locale=${locale}&restaurantId=${encodeURIComponent(restaurant.id)}`;
  const summary = summarizePlatformLinks(linked);

  // §49 — franchise owners switch between this business and the matrix.
  const viewSwitch =
    rows.length > 1 ? (
      <Segmented<'business' | 'all'>
        items={[
          { id: 'business', label: isTr ? 'Bu işletme' : 'This business' },
          { id: 'all', label: isTr ? 'Tüm işletmeler' : 'All businesses' },
        ]}
        value={view}
        onChange={changeView}
        ariaLabel={isTr ? 'Gösterilen işletmeler' : 'Businesses shown'}
      />
    ) : null;

  if (view === 'all' && rows.length > 1) {
    return (
      <PlatformsPortfolio
        title={title}
        locale={locale}
        businesses={rows}
        checksById={checks}
        toolbarStart={viewSwitch}
        hiddenPausedCount={hiddenPausedCount}
        onOpenBusiness={openBusinessFromPortfolio}
        onChecks={(restaurantId, next) => setChecks((current) => ({ ...current, [restaurantId]: next }))}
      />
    );
  }

  const choices = (list: typeof addable) => (
    <AddPlatformTiles statuses={list} locale={locale} restaurantId={restaurant.id} />
  );

  return (
    <>
      <PageHeader
        title={title}
        subtitle={linked.length > 0 ? stateLine(summary, isTr) : undefined}
        more={
          linked.length > 0
            ? [
                ...(testableCount > 0
                  ? [
                      {
                        id: 'check',
                        label: isTr ? 'Tümünü kontrol et' : 'Check all',
                        icon: RefreshCw,
                        onSelect: () => void runRetestAll(),
                        busy: retesting,
                      },
                    ]
                  : []),
                { id: 'history', label: isTr ? 'Kontrol geçmişini indir' : 'Download the check history', icon: Download, href: exportHref },
              ]
            : undefined
        }
      />

      {viewSwitch}

      {/* Always mounted (live regions must exist before their text changes). */}
      <p role="status" aria-live="polite" className="text-[14px] leading-[1.5] text-pn-ink empty:hidden">
        {retesting ? (isTr ? 'Bağlantılar kontrol ediliyor.' : 'Checking the links.') : retestNotice}
      </p>
      {retestError && (
        <AlertBanner kind="danger" onDismiss={() => setRetestError(null)}>
          {retestError}
        </AlertBanner>
      )}

      {restaurant.externalPlatformsEnabled === false && (
        <PlanLockedNotice
          module="externalPlatforms"
          locale={locale}
          variant="inline"
          surface="white"
          businessName={restaurant.name}
          note={isTr ? 'Kayıtlı bağlantılar korunur.' : 'Saved links are kept.'}
        />
      )}

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {/* ── Connected review platforms ─────────────────────────── */}
        <PlatformCard titleId="pl-review-title" title={isTr ? 'Yorum sayfaları' : 'Review pages'}>
          {linked.length > 0 ? (
            <>
              <ul className="pn-list -mt-2">
                {linked.map((status) => (
                  <ConnectedPlatformRow
                    key={status.platform.slug}
                    status={status}
                    opens={opens[status.platform.provider]}
                    locale={locale}
                    restaurantId={restaurant.id}
                  />
                ))}
              </ul>
              <p className="mt-3 text-[13px] leading-[1.5] text-pn-muted">
                {isTr ? 'Bağlantılar her gün kendiliğinden kontrol edilir.' : 'Links are checked automatically every day.'}
              </p>
            </>
          ) : (
            <EmptyState
              icon={<Plug size={20} />}
              title={isTr ? 'Henüz bağlı yorum sayfası yok' : 'No review page connected yet'}
              body={
                isTr
                  ? 'İşletmenizi adıyla bulun, Google yorum sayfanız bağlansın.'
                  : 'Find your business by name to connect its Google review page.'
              }
              action={
                <Link href={platformPageHref(locale, 'google', restaurant.id)} className="bz-btn-primary">
                  {isTr ? "Google'ı bağla" : 'Connect Google'}
                </Link>
              }
            />
          )}
        </PlatformCard>

        {/* ── What a high rating opens (business-level) ───────────── */}
        <div id="yonlendirme" className="scroll-mt-24 [&>section]:h-full">
          <PlatformCard titleId="pl-routing-title" title={isTr ? 'Yüksek puandan sonra' : 'After a high rating'}>
            <h3 id="pl-threshold-label" className="mb-2 text-[14px] font-medium text-pn-ink">
              {isTr ? 'Yorum sayfası hangi puanda açılsın?' : 'Which rating opens the review page?'}
            </h3>
            <RedirectThresholdPicker
              key={`threshold-${restaurant.id}`}
              restaurantId={restaurant.id}
              initialValue={restaurant.redirectMinRating}
              locale={locale}
              labelId="pl-threshold-label"
              onSaved={(next) => updateRow(restaurant.id, { redirectMinRating: next })}
            />
            <h3 id="pl-default-label" className="mb-2 mt-6 text-[14px] font-medium text-pn-ink">
              {isTr ? 'Hangi sayfa açılsın?' : 'Which page opens?'}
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

        {/* ── Platforms that can be added ─────────────────────────── */}
        {addable.length + addableOther.length > 0 && (
          <PlatformCard
            titleId="pl-add-title"
            title={isTr ? 'Platform ekle' : 'Add a platform'}
            description={
              isTr ? 'İşletmenizin sayfası olan platformları seçin.' : 'Pick the platforms where your business has a page.'
            }
          >
            {addable.length > 0 && choices(addable)}
            {addableOther.length > 0 && (
              <details className={`group/other ${addable.length > 0 ? 'mt-2' : ''}`}>
                <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center rounded-full text-[14px] text-pn-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent [&::-webkit-details-marker]:hidden">
                  <span className="group-open/other:hidden">
                    {isTr ? `${addableOther.length} platform daha` : `${addableOther.length} more`}
                  </span>
                  <span className="hidden group-open/other:inline">{isTr ? 'Daha az göster' : 'Show fewer'}</span>
                </summary>
                {choices(addableOther)}
              </details>
            )}
          </PlatformCard>
        )}

        {/* ── Contact channels ───────────────────────────────────── */}
        <PlatformCard titleId="pl-contact-title" title={isTr ? 'Müşteri sayfanızdaki iletişim' : 'Contact on your customer page'}>
          <ContactChannels statuses={contactStatuses} locale={locale} restaurantId={restaurant.id} />
        </PlatformCard>
      </div>
    </>
  );
}

/** "3 yorum sayfası bağlı, 1 tanesi açılmıyor." */
function stateLine({ connected, issue, off }: { connected: number; issue: number; off: number }, isTr: boolean): string {
  const total = connected + issue;
  if (total === 0) return isTr ? `${off} yorum sayfası kapalı.` : `${off} review ${off === 1 ? 'page is' : 'pages are'} off.`;
  const pages = isTr ? `${total} yorum sayfası bağlı` : `${total} review ${total === 1 ? 'page' : 'pages'} connected`;
  if (issue === 0) return `${pages}.`;
  return isTr
    ? `${pages}, ${issue === total ? 'bağlantısını düzeltin' : `${issue} tanesini düzeltin`}.`
    : `${pages}, ${issue} to fix.`;
}
