'use client';

// Owner "İşletmeler" — every branch side by side (§49).
//
// One row per business: its last 30 days as daily bars on a shared scale,
// average rating, unread low ratings, review-page links and the newest
// rating. "Panele geç" makes the business the active one and opens its
// dashboard; the row menu reaches settings, platforms, menu, QR and the
// customer page. A status is written only when a business is paused; the
// filter tabs and the search come with longer lists.
//
// The page is scope-blind (§22): every business the user owns or manages is
// listed; the shell's active business does not filter this list.

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ExternalLink,
  MoreHorizontal,
  Pause,
  Play,
  Plug,
  Plus,
  QrCode,
  Search,
  Settings,
  Star,
  Store,
  UtensilsCrossed,
} from 'lucide-react';
import { DailyBars } from '@/components/charts/DailyBars';
import { AnalyticsKpiGrid, type KpiSpec } from '@/components/dashboard/analytics/AnalyticsKpiGrid';
import {
  AlertBanner,
  Badge,
  EmptyState,
  PageHeader,
  PulseMenu,
  PulseMenuDivider,
  PulseMenuItem,
  Tabs,
  type TabItem,
} from '@/components/ui';
import {
  isSuspendedByAdminError,
  restaurantSaveErrorMessage,
  suspendedByAdminMessage,
} from '@/components/dashboard/settings/restaurant-status';
import { ACTIVE_BUSINESS_STORAGE_KEY } from '@/lib/active-business';
import { avatarInk } from '@/lib/avatar-ink';
import {
  attentionReasons,
  portfolioTotals,
  sortPortfolioRows,
  type PortfolioRow,
  type PortfolioSortKey,
} from '@/lib/business-overview';
import { describeChange, describeRatingChange, metricInfo } from '@/lib/feedback-metrics';
import {
  parseRecentBusinesses,
  pushRecentBusiness,
  RECENT_BUSINESS_STORAGE_KEY,
} from '@/lib/business-switcher';
import { formatRelativeTime, type PlatformLinkSummary } from '@/lib/platform-link-status';
import { getSectorByLabel } from '@/lib/sectors';
import type { Locale } from '@/lib/translations';

interface Restaurant {
  id: string;
  slug: string;
  name: string;
  category: string;
  notificationEmail: string | null;
  primaryColor: string;
  isActive: boolean;
  /** Superadmin pause (`Restaurant.suspendedByAdmin`) — owner cannot re-activate. */
  suspendedByAdmin?: boolean;
  createdAt: string;
  _count: { feedbacks: number };
  reviews30d: number;
  avgRating30d: number | null;
  prev30d: { reviews: number; avg: number | null };
  /** Ratings per day over the last 30 days, oldest first. */
  daily: number[];
  /** Low ratings (≤3) nobody has opened yet — notification bell definition. */
  lowUnread: number;
  lastFeedbackAt: string | null;
  platforms: PlatformLinkSummary;
}

interface RestaurantsClientProps {
  locale: Locale;
  initialRestaurants: Restaurant[];
  initialNotificationEmail: string;
  /** Server render time — relative "2 saat önce" text hydrates identically. */
  serverNow: number;
  /**
   * §22 franchise — `team_member` (area manager) sees the locations assigned
   * to them; "Yeni İşletme" is hidden (backend `canWriteRestaurant` rejects).
   */
  role?: string;
  /** §22 viewer-mode — pause / reactivate actions are hidden. */
  viewerMode?: boolean;
}

type StatusFilter = 'active' | 'attention' | 'all' | 'passive';

/** Filter tabs and search from this many businesses on. */
const LONG_LIST = 6;

function toPortfolioRow(restaurant: Restaurant): PortfolioRow {
  return {
    id: restaurant.id,
    name: restaurant.name,
    category: restaurant.category,
    isActive: restaurant.isActive,
    suspendedByAdmin: restaurant.suspendedByAdmin,
    reviewsTotal: restaurant._count.feedbacks,
    reviews30d: restaurant.reviews30d,
    avgRating30d: restaurant.avgRating30d,
    prev30d: restaurant.prev30d,
    daily: restaurant.daily,
    unread: restaurant.lowUnread,
    lastFeedbackAt: restaurant.lastFeedbackAt,
    platforms: restaurant.platforms,
  };
}

export default function RestaurantsClient({
  locale,
  initialRestaurants,
  serverNow,
  role = 'restaurant_owner',
  viewerMode = false,
}: RestaurantsClientProps) {
  const isTr = locale === 'tr';
  const isTeamMember = role === 'team_member';
  const canMutate = !viewerMode;
  const router = useRouter();
  const [restaurants, setRestaurants] = useState<Restaurant[]>(initialRestaurants);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [sortKey, setSortKey] = useState<PortfolioSortKey | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const [nowMs, setNowMs] = useState(serverNow);

  useEffect(() => setRestaurants(initialRestaurants), [initialRestaurants]);
  useEffect(() => setNowMs(Date.now()), []);

  const copy = isTr
    ? {
        title: 'İşletmeler',
        subtitle: isTeamMember
          ? 'Size açılan işletmelerin son 30 günü.'
          : 'Bütün işletmelerinizin son 30 günü yan yana.',
        add: 'İşletme ekle',
        emptyTitle: isTeamMember ? 'Size açılmış bir işletme yok' : 'Henüz işletmeniz yok',
        emptyText: isTeamMember
          ? 'İşletme sahibi size bir işletme açınca burada görünür.'
          : 'İlk işletmenizi ekleyin, QR kodunuz hemen hazır olsun.',
        search: 'İşletme ara',
        active: 'Aktif',
        attention: 'İlgi bekleyen',
        all: 'Hepsi',
        inactive: 'Devre dışı',
        inactiveEmptyTitle: 'Devre dışı işletme yok',
        inactiveEmptyText: 'Devre dışı bıraktığınız işletmeler burada durur ve buradan yeniden açılır.',
        attentionEmptyTitle: 'İlgi bekleyen işletme yok',
        attentionEmptyText: 'Linkler çalışıyor, okunmamış düşük puan yok ve bütün işletmelere puan geliyor.',
        activate: 'Yeniden aç',
        deactivate: 'Devre dışı bırak',
        inactiveStatus: 'Devre dışı',
        pausedByAdmin: 'Buaze tarafından durduruldu',
        open: 'Panele geç',
      }
    : {
        title: 'Businesses',
        subtitle: isTeamMember
          ? 'The last 30 days of the businesses opened to you.'
          : 'The last 30 days of all your businesses, side by side.',
        add: 'Add business',
        emptyTitle: isTeamMember ? 'No business opened to you yet' : 'No business yet',
        emptyText: isTeamMember
          ? 'It appears here once the owner opens one to you.'
          : 'Add your first business and its QR code is ready at once.',
        search: 'Search businesses',
        active: 'Active',
        attention: 'Need a look',
        all: 'All',
        inactive: 'Disabled',
        inactiveEmptyTitle: 'No disabled business',
        inactiveEmptyText: 'Businesses you disable stay here and can be reopened from here.',
        attentionEmptyTitle: 'Nothing needs a look',
        attentionEmptyText: 'Links work, no unread low ratings, and every business is getting ratings.',
        activate: 'Reopen',
        deactivate: 'Disable',
        inactiveStatus: 'Disabled',
        pausedByAdmin: 'Stopped by Buaze',
        open: 'Open dashboard',
      };

  const rows = useMemo(() => restaurants.map(toPortfolioRow), [restaurants]);
  const totals = useMemo(() => portfolioTotals(rows), [rows]);
  const byId = useMemo(() => new Map(restaurants.map((r) => [r.id, r])), [restaurants]);

  // A short list with nothing paused needs neither tabs nor a search box.
  const showTools = rows.length >= LONG_LIST || totals.active < totals.businesses;

  const statusFiltered = rows.filter((row) => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'passive') return !row.isActive;
    if (statusFilter === 'attention') return row.isActive && attentionReasons(row).length > 0;
    return row.isActive;
  });
  const collatorLocale = isTr ? 'tr-TR' : 'en-US';
  const query = searchTerm.trim().toLocaleLowerCase(collatorLocale);
  const filtered = statusFiltered.filter(
    (row) =>
      !query ||
      row.name.toLocaleLowerCase(collatorLocale).includes(query) ||
      row.category.toLocaleLowerCase(collatorLocale).includes(query) ||
      (byId.get(row.id)?.slug ?? '').includes(query),
  );
  const visible = sortKey ? sortPortfolioRows(filtered, sortKey, sortDir, locale) : filtered;

  const toggleSort = (key: PortfolioSortKey) => {
    if (sortKey === key) {
      setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  const categoryLabel = (category: string) =>
    isTr ? category : getSectorByLabel(category)?.display.en ?? category;

  const toggleActive = async (id: string, currentStatus: boolean) => {
    setActionLoadingId(id);
    setNotice(null);
    try {
      const response = await fetch(`/api/restaurants/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !currentStatus }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        if (isSuspendedByAdminError(data)) {
          setRestaurants((prev) => prev.map((r) => (r.id === id ? { ...r, suspendedByAdmin: true } : r)));
        }
        setNotice({
          kind: 'danger',
          text: restaurantSaveErrorMessage(data, locale, isTr ? 'Durum değiştirilemedi.' : 'The status could not be changed.'),
        });
        return;
      }
      setNotice({
        kind: 'success',
        text: !currentStatus
          ? isTr ? 'İşletme yeniden açıldı.' : 'The business is open again.'
          : isTr ? 'İşletme devre dışı bırakıldı.' : 'The business is disabled.',
      });
      setRestaurants((prev) => prev.map((r) => (r.id === id ? { ...r, isActive: !currentStatus } : r)));
      router.refresh();
    } catch (error) {
      console.error(error);
      setNotice({ kind: 'danger', text: isTr ? 'Bağlantı kurulamadı. Tekrar deneyin.' : 'No connection. Try again.' });
    } finally {
      setActionLoadingId(null);
    }
  };

  // Make the business the active one (shell switcher + pages agree via the
  // URL and the remembered id) and open its dashboard.
  const openDashboard = (id: string) => {
    try {
      window.localStorage.setItem(ACTIVE_BUSINESS_STORAGE_KEY, id);
      const recent = parseRecentBusinesses(window.localStorage.getItem(RECENT_BUSINESS_STORAGE_KEY));
      window.localStorage.setItem(RECENT_BUSINESS_STORAGE_KEY, JSON.stringify(pushRecentBusiness(recent, id)));
    } catch {
      /* storage blocked — the URL carries the selection */
    }
    router.push(`/${locale}/dashboard?restaurantId=${encodeURIComponent(id)}`);
  };

  const newBusinessHref = `/${locale}/dashboard/restaurants/new`;
  const attentionCount = totals.needsAttention;
  const statusTabs: TabItem[] = [
    { id: 'active', label: copy.active, count: totals.active },
    { id: 'attention', label: copy.attention, count: attentionCount },
    { id: 'all', label: copy.all, count: totals.businesses },
    { id: 'passive', label: copy.inactive, count: totals.businesses - totals.active },
  ];
  const number = (value: number) => value.toLocaleString(collatorLocale);

  const emptyTitle =
    statusFilter === 'passive'
      ? copy.inactiveEmptyTitle
      : statusFilter === 'attention'
        ? copy.attentionEmptyTitle
        : copy.emptyTitle;
  const emptyText =
    statusFilter === 'passive'
      ? copy.inactiveEmptyText
      : statusFilter === 'attention'
        ? copy.attentionEmptyText
        : copy.emptyText;

  const oneDecimal = (value: number) =>
    value.toLocaleString(collatorLocale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const maxDay = Math.max(1, ...rows.flatMap((row) => row.daily ?? []));
  const compared = isTr ? 'önceki 30 güne göre' : 'vs the 30 days before';
  const kpis: KpiSpec[] = [
    {
      label: isTr ? 'Puan' : 'Ratings',
      value: number(totals.reviews30d),
      info: metricInfo('ratings', isTr),
      change: totals.prevReviews30d > 0 ? describeChange(totals.reviews30d, totals.prevReviews30d, { isTr }) : null,
      changeNote: totals.prevReviews30d > 0 ? compared : isTr ? 'son 30 günde' : 'in the last 30 days',
    },
    {
      label: isTr ? 'Ortalama puan' : 'Average rating',
      value: totals.avgRating30d === null ? '—' : oneDecimal(totals.avgRating30d),
      change: describeRatingChange(totals.avgRating30d, totals.prevAvgRating30d, isTr),
      changeNote: totals.prevAvgRating30d !== null ? compared : isTr ? 'bütün işletmelerde' : 'across all businesses',
    },
    {
      label: isTr ? 'Okunmamış düşük puan' : 'Unread low ratings',
      value: number(totals.unread),
      changeNote: isTr ? '1-3 yıldız, henüz açılmadı' : '1-3 stars, not opened yet',
    },
    {
      label: isTr ? 'İlgi bekleyen işletme' : 'Businesses to look at',
      value: number(attentionCount),
      info: isTr
        ? 'Yorum linki bozuk ya da eksik olan, okunmamış düşük puanı bulunan veya 30 gündür puan gelmeyen işletmeler.'
        : 'Businesses with a broken or missing review link, an unread low rating, or no rating for 30 days.',
      changeNote: isTr ? `${number(totals.active)} aktif işletmeden` : `of ${number(totals.active)} active`,
    },
  ];

  const rating = (value: number | null) =>
    value === null ? (
      <span className="text-pn-muted">—</span>
    ) : (
      <span className="inline-flex items-center gap-1.5 font-medium text-pn-ink">
        <Star size={14} strokeWidth={0} className="fill-current" aria-hidden="true" />
        {oneDecimal(value)}
      </span>
    );

  /** Bars of the last 30 days and their total; words when there is nothing. */
  const activity = (row: PortfolioRow, className: string) => {
    const daily = row.daily ?? [];
    if (row.reviews30d === 0) {
      return (
        <span className="text-[13px] text-pn-muted">
          {row.reviewsTotal === 0
            ? isTr
              ? 'Henüz puan gelmedi'
              : 'No ratings yet'
            : isTr
              ? '30 gündür puan gelmiyor'
              : 'No ratings for 30 days'}
        </span>
      );
    }
    const best = Math.max(...daily);
    return (
      <span className="flex items-center gap-3">
        <DailyBars
          values={daily}
          max={maxDay}
          className={className}
          label={
            isTr
              ? `${row.name}: son 30 günde ${number(row.reviews30d)} puan, en yoğun gün ${number(best)}`
              : `${row.name}: ${number(row.reviews30d)} ratings in the last 30 days, ${number(best)} on the busiest day`
          }
        />
        <span className="text-[15px] font-medium text-pn-ink">{number(row.reviews30d)}</span>
      </span>
    );
  };

  const lowCell = (row: PortfolioRow) =>
    row.unread > 0 ? (
      <Link
        href={`/${locale}/dashboard/feedbacks?restaurantId=${encodeURIComponent(row.id)}`}
        className="inline-flex min-h-[32px] items-center whitespace-nowrap rounded-full bg-pn-negative-soft px-3 text-[13px] font-medium text-pn-negative transition-colors hover:bg-[#FAD9D7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
      >
        {isTr ? `${number(row.unread)} okunmamış` : `${number(row.unread)} unread`}
      </Link>
    ) : (
      <span className="text-[13px] text-pn-muted">{isTr ? 'Yok' : 'None'}</span>
    );

  const platformCell = (row: PortfolioRow) => {
    const { connected, issue } = row.platforms;
    const tone = issue > 0 ? 'text-pn-negative' : connected > 0 ? 'text-pn-muted' : 'text-pn-ink';
    const text =
      issue > 0
        ? isTr
          ? `${issue} link düzeltilmeli`
          : `${issue} to fix`
        : connected > 0
          ? isTr
            ? `${connected} bağlı`
            : `${connected} connected`
          : isTr
            ? 'Bağla'
            : 'Connect';
    return (
      <Link
        href={`/${locale}/dashboard/platforms?restaurantId=${encodeURIComponent(row.id)}`}
        aria-label={isTr ? `${row.name}, platform bağlantıları: ${text}` : `${row.name}, platform links: ${text}`}
        className={`whitespace-nowrap rounded-[8px] text-[13px] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent ${tone} ${issue > 0 || connected === 0 ? 'font-medium' : ''}`}
      >
        {text}
      </Link>
    );
  };

  const statusBadge = (restaurant: Restaurant) =>
    restaurant.suspendedByAdmin ? (
      <Badge kind="danger">{copy.pausedByAdmin}</Badge>
    ) : restaurant.isActive ? null : (
      <Badge kind="off">{copy.inactiveStatus}</Badge>
    );

  const rowMenu = (restaurant: Restaurant) => {
    const suspended = restaurant.suspendedByAdmin === true;
    return (
      <PulseMenu
        trigger={
          <button
            type="button"
            className="bz-btn-icon"
            aria-label={isTr ? `${restaurant.name} işlemleri` : `${restaurant.name} actions`}
          >
            <MoreHorizontal size={16} strokeWidth={2} />
          </button>
        }
        className="min-w-[220px]"
      >
        <PulseMenuItem icon={<Settings size={14} />} onSelect={() => router.push(`/${locale}/dashboard/restaurants/${restaurant.id}/settings`)}>
          {isTr ? 'İşletme ayarları' : 'Business settings'}
        </PulseMenuItem>
        <PulseMenuItem icon={<Plug size={14} />} onSelect={() => router.push(`/${locale}/dashboard/platforms?restaurantId=${restaurant.id}`)}>
          {isTr ? 'Platform bağlantıları' : 'Platform links'}
        </PulseMenuItem>
        <PulseMenuItem icon={<UtensilsCrossed size={14} />} onSelect={() => router.push(`/${locale}/dashboard/restaurants/${restaurant.id}/menu`)}>
          {isTr ? 'Menü' : 'Menu'}
        </PulseMenuItem>
        <PulseMenuItem icon={<QrCode size={14} />} onSelect={() => router.push(`/${locale}/dashboard/qr?restaurantId=${restaurant.id}`)}>
          {isTr ? 'QR kodları' : 'QR codes'}
        </PulseMenuItem>
        <PulseMenuItem icon={<ExternalLink size={14} />} onSelect={() => window.open(`/r/${restaurant.slug}`, '_blank', 'noopener')}>
          {isTr ? 'Müşteri sayfasını aç' : 'Open customer page'}
        </PulseMenuItem>
        <PulseMenuItem icon={<Store size={14} />} onSelect={() => router.push(`/${locale}/dashboard/restaurants/${restaurant.id}`)}>
          {isTr ? 'İşletme sayfası' : 'Business page'}
        </PulseMenuItem>
        {canMutate && (
          <>
            <PulseMenuDivider />
            <PulseMenuItem
              icon={restaurant.isActive ? <Pause size={14} /> : <Play size={14} />}
              danger={restaurant.isActive}
              disabled={suspended || actionLoadingId === restaurant.id}
              onSelect={() => toggleActive(restaurant.id, restaurant.isActive)}
            >
              {suspended ? copy.pausedByAdmin : restaurant.isActive ? copy.deactivate : copy.activate}
            </PulseMenuItem>
          </>
        )}
      </PulseMenu>
    );
  };

  const sortHeader = (key: PortfolioSortKey, label: string, align: 'left' | 'right' = 'left') => {
    const activeSort = sortKey === key;
    const Icon = !activeSort ? ArrowUpDown : sortDir === 'asc' ? ArrowUp : ArrowDown;
    return (
      <th
        scope="col"
        aria-sort={activeSort ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
        className={align === 'right' ? 'text-right' : undefined}
      >
        <button
          type="button"
          onClick={() => toggleSort(key)}
          className={`-mx-1 inline-flex items-center gap-1 rounded px-1 text-left py-0.5 hover:text-pn-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent ${activeSort ? 'text-pn-ink' : ''}`}
        >
          {label}
          <Icon size={12} aria-hidden="true" className={activeSort ? '' : 'opacity-50'} />
        </button>
      </th>
    );
  };

  const nameCell = (restaurant: Restaurant) => (
    <div className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden="true"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[14px] font-medium"
        style={{ background: restaurant.primaryColor || '#111110', color: avatarInk(restaurant.primaryColor || '#111110') }}
      >
        {restaurant.name.trim().charAt(0).toLocaleUpperCase(collatorLocale)}
      </span>
      <div className="min-w-0">
        <span className="flex min-w-0 items-center gap-2">
          <Link
            href={`/${locale}/dashboard/restaurants/${restaurant.id}`}
            title={restaurant.name}
            className="block truncate rounded-[6px] text-[15px] font-medium text-pn-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
          >
            {restaurant.name}
          </Link>
          {statusBadge(restaurant)}
        </span>
        <span className="mt-0.5 block truncate text-[13px] text-pn-muted">{categoryLabel(restaurant.category)}</span>
      </div>
    </div>
  );

  const openButton = (row: PortfolioRow, className = '') => (
    <button
      type="button"
      onClick={() => openDashboard(row.id)}
      disabled={!row.isActive}
      title={!row.isActive ? copy.inactiveStatus : undefined}
      className={`bz-btn-ghost inline-flex min-h-[40px] items-center justify-center whitespace-nowrap text-[14px] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {copy.open}
    </button>
  );

  return (
    <div className="mx-auto max-w-[1440px] space-y-2.5 px-4 sm:px-7 py-6 lg:pb-8 lg:pt-4">
      <PageHeader
        title={copy.title}
        description={rows.length > 0 ? copy.subtitle : undefined}
        actions={
          rows.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              {rows.length > 1 && (
                <Link href={`/${locale}/dashboard/restaurants/report`} className="bz-btn-ghost inline-flex min-h-[44px] items-center">
                  {isTr ? 'Şube raporu' : 'Branch report'}
                </Link>
              )}
              {!isTeamMember && (
                <Link href={newBusinessHref} className="bz-btn-primary inline-flex min-h-[44px] items-center gap-1.5">
                  <Plus size={16} strokeWidth={2} aria-hidden="true" />
                  {copy.add}
                </Link>
              )}
            </div>
          ) : undefined
        }
      />

      {notice && (
        <AlertBanner kind={notice.kind} onDismiss={() => setNotice(null)}>
          {notice.text}
        </AlertBanner>
      )}

      {/* One business has these numbers on its own dashboard. */}
      {rows.length > 1 && <AnalyticsKpiGrid kpis={kpis} isTr={isTr} />}

      {showTools && (
        <div className="flex flex-col gap-3 py-2 lg:flex-row lg:items-center lg:justify-between">
          <Tabs
            items={statusTabs}
            active={statusFilter}
            onChange={(id) => setStatusFilter(id as StatusFilter)}
            ariaLabel={isTr ? 'İşletme filtresi' : 'Business filter'}
            className="overflow-x-auto no-scrollbar"
          />
          <div className="relative w-full lg:max-w-xs">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-pn-muted" aria-hidden="true" />
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder={copy.search}
              aria-label={copy.search}
              className="bz-input"
              style={{ paddingLeft: 42 }}
            />
          </div>
        </div>
      )}

      {statusFiltered.length === 0 ? (
        <div className="bz-card">
          <EmptyState
            icon={<Store size={22} />}
            title={emptyTitle}
            body={emptyText}
            action={
              statusFilter !== 'passive' && statusFilter !== 'attention' && !isTeamMember ? (
                <Link href={newBusinessHref} className="bz-btn-primary inline-flex min-h-[44px] items-center gap-1.5">
                  <Plus size={16} strokeWidth={2} aria-hidden="true" />
                  {copy.add}
                </Link>
              ) : undefined
            }
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="bz-card">
          <EmptyState
            icon={<Search size={22} />}
            title={isTr ? 'Bu adla işletme bulunamadı' : 'No business with that name'}
            body={isTr ? 'Aramayı kısaltıp tekrar deneyin.' : 'Try a shorter search.'}
          />
        </div>
      ) : (
        <>
          {/* Table or cards by the width there is, not by the screen: the open
              side menu used to push the row menu out of the table. */}
          <div className="@container">
          <div className="bz-card hidden overflow-x-auto @min-[860px]:block">
            <table className="bz-table @max-[1040px]:[&_th]:whitespace-normal [&_:is(td,th)]:px-2.5 @min-[1040px]:[&_:is(td,th)]:px-4 [&_:is(td,th):first-child]:pl-4">
              <thead>
                <tr>
                  {sortHeader('name', isTr ? 'İşletme' : 'Business')}
                  {sortHeader('reviews30d', isTr ? 'Son 30 günün puanları' : 'Ratings, last 30 days')}
                  {sortHeader('rating', isTr ? 'Ortalama' : 'Average')}
                  {sortHeader('unread', isTr ? 'Düşük puan' : 'Low ratings')}
                  <th scope="col">{isTr ? 'Yorum sayfaları' : 'Review pages'}</th>
                  <th scope="col" className="hidden @min-[1160px]:table-cell">
                    {isTr ? 'Son puan' : 'Last rating'}
                  </th>
                  <th scope="col" className="text-right">
                    <span className="sr-only">{isTr ? 'İşlemler' : 'Actions'}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => {
                  const restaurant = byId.get(row.id);
                  if (!restaurant) return null;
                  return (
                    <tr key={row.id} className={!row.isActive ? 'text-pn-muted' : undefined}>
                      <td className="w-full max-w-0">{nameCell(restaurant)}</td>
                      <td>{activity(row, 'w-[88px] @min-[1040px]:w-[120px]')}</td>
                      <td>{rating(row.avgRating30d)}</td>
                      <td>{lowCell(row)}</td>
                      <td>{platformCell(row)}</td>
                      <td className="hidden whitespace-nowrap text-[13px] text-pn-muted @min-[1160px]:table-cell">
                        {row.lastFeedbackAt ? formatRelativeTime(row.lastFeedbackAt, locale, nowMs) : '—'}
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-1.5">
                          {openButton(row)}
                          {rowMenu(restaurant)}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 @min-[860px]:hidden" role="list">
            {visible.map((row) => {
              const restaurant = byId.get(row.id);
              if (!restaurant) return null;
              return (
                <li key={row.id} className="bz-card flex flex-col p-5">
                  <div className="flex items-center justify-between gap-2">
                    {nameCell(restaurant)}
                    {rowMenu(restaurant)}
                  </div>
                  <div className="mt-4 flex min-h-[32px] items-center">{activity(row, 'w-[180px]')}</div>
                  <dl className="mt-4 space-y-2.5 border-t border-pn-line pt-4 text-[14px]">
                    <div className="flex min-h-[32px] items-center justify-between gap-3">
                      <dt className="text-pn-muted">{isTr ? 'Ortalama puan' : 'Average rating'}</dt>
                      <dd>{rating(row.avgRating30d)}</dd>
                    </div>
                    <div className="flex min-h-[32px] items-center justify-between gap-3">
                      <dt className="text-pn-muted">{isTr ? 'Düşük puan' : 'Low ratings'}</dt>
                      <dd>{lowCell(row)}</dd>
                    </div>
                    <div className="flex min-h-[32px] items-center justify-between gap-3">
                      <dt className="text-pn-muted">{isTr ? 'Yorum sayfaları' : 'Review pages'}</dt>
                      <dd>{platformCell(row)}</dd>
                    </div>
                  </dl>
                  {openButton(row, 'mt-4 min-h-[44px] w-full')}
                </li>
              );
            })}
          </ul>
          </div>
          {statusFilter === 'passive' && visible.some((row) => byId.get(row.id)?.suspendedByAdmin) && (
            <p className="px-1 text-[13px] leading-[1.5] text-pn-muted">{suspendedByAdminMessage(locale)}</p>
          )}
        </>
      )}
    </div>
  );
}
