'use client';

// Owner "İşletmeler" — every branch side by side (§49).
//
// Wide screens: a table, one row per business with its last 30 days as daily
// bars on a shared scale, average rating, unread low ratings, review pages and
// the newest rating. "Panele geç" makes the business the active one and opens
// its dashboard; the row menu reaches settings, platforms, menu, QR and the
// customer page. Phones: name, average, count and the one thing that needs a
// look; a tap opens the business page, which has all of those jobs. The filter
// and the search come with longer lists.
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
  BarChart3,
  ExternalLink,
  MoreHorizontal,
  Pause,
  Play,
  Plug,
  Plus,
  QrCode,
  Search,
  Settings,
  Store,
  UtensilsCrossed,
} from 'lucide-react';
import { DailyBars } from '@/components/charts/DailyBars';
import {
  AlertBanner,
  Badge,
  EmptyState,
  PageHeader,
  PulseMenu,
  PulseMenuDivider,
  PulseMenuItem,
} from '@/components/ui';
import { Segmented, type SegmentedItem } from '@/components/ui/Segmented';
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
        add: 'İşletme ekle',
        emptyTitle: isTeamMember ? 'Size açılmış bir işletme yok' : 'Henüz işletme yok',
        emptyText: isTeamMember
          ? 'İşletme sahibi size bir işletme açınca burada görünür.'
          : 'İşletmenizi ekleyince QR kodu hemen hazır olur.',
        search: 'İşletme ara',
        active: 'Aktif',
        attention: 'İlgi bekleyen',
        all: 'Hepsi',
        inactive: 'Devre dışı',
        inactiveEmptyTitle: 'Devre dışı işletme yok',
        inactiveEmptyText: 'Devre dışı bıraktığınız işletmeler burada durur ve buradan yeniden açılır.',
        attentionEmptyTitle: 'İlgi bekleyen işletme yok',
        attentionEmptyText: 'Bağlantılar çalışıyor, okunmamış düşük puan yok ve bütün işletmelere puan geliyor.',
        activate: 'Yeniden aç',
        deactivate: 'Devre dışı bırak',
        inactiveStatus: 'Devre dışı',
        pausedByAdmin: 'Buaze tarafından durduruldu',
        open: 'Panele geç',
      }
    : {
        title: 'Businesses',
        add: 'Add business',
        emptyTitle: isTeamMember ? 'No business opened to you yet' : 'No business yet',
        emptyText: isTeamMember
          ? 'It appears here once the owner opens one to you.'
          : 'Once you add your business, its QR code is ready.',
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
      setNotice({ kind: 'danger', text: isTr ? 'Bağlantı kurulamadı. Yeniden deneyin.' : 'No connection. Try again.' });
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
  const statusTabs: SegmentedItem<StatusFilter>[] = [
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
  const summary =
    totals.reviews30d === 0
      ? isTr ? 'Son 30 günde puan gelmedi.' : 'No ratings in the last 30 days.'
      : isTr
        ? `Son 30 günde ${number(totals.reviews30d)} puan${totals.avgRating30d === null ? '' : `, ortalama ${oneDecimal(totals.avgRating30d)}`}.`
        : `${number(totals.reviews30d)} ratings in the last 30 days${totals.avgRating30d === null ? '' : `, average ${oneDecimal(totals.avgRating30d)}`}.`;

  const rating = (value: number | null) =>
    value === null ? (
      <span className="text-pn-muted">—</span>
    ) : (
      <span className="text-[15px] font-medium text-pn-ink">{oneDecimal(value)}</span>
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
        className="whitespace-nowrap rounded-[8px] text-[14px] text-pn-negative underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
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
          ? `${issue} tanesi açılmıyor`
          : `${issue} not opening`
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
        className={`whitespace-nowrap rounded-[8px] text-[14px] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent ${tone} ${connected === 0 && issue === 0 ? 'underline' : ''}`}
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
            className="pn-quiet-btn"
            aria-label={isTr ? `${restaurant.name} işlemleri` : `${restaurant.name} actions`}
          >
            <MoreHorizontal size={18} aria-hidden="true" />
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
          className={`-mx-1 inline-flex items-center gap-1 rounded px-1 py-0.5 hover:text-pn-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent ${activeSort ? 'text-pn-ink' : ''}`}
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

  /** The one thing to look at first, or nothing. */
  const phoneStatus = (row: PortfolioRow, restaurant: Restaurant): { text: string; bad: boolean } | null => {
    if (restaurant.suspendedByAdmin) return { text: copy.pausedByAdmin, bad: true };
    switch (attentionReasons(row)[0]) {
      case 'paused':
        return { text: copy.inactiveStatus, bad: false };
      case 'platform_issue':
        return { text: isTr ? 'Yorum sayfası açılmıyor' : 'Review page does not open', bad: true };
      case 'no_platform':
        return { text: isTr ? 'Yorum sayfası bağlı değil' : 'No review page connected', bad: false };
      case 'unread':
        return { text: isTr ? `${number(row.unread)} okunmamış düşük puan` : `${number(row.unread)} unread low ratings`, bad: true };
      case 'quiet':
        return { text: isTr ? 'Puan gelmiyor' : 'No ratings coming in', bad: false };
      default:
        return null;
    }
  };

  const openButton = (row: PortfolioRow) => (
    <button
      type="button"
      onClick={() => openDashboard(row.id)}
      disabled={!row.isActive}
      title={!row.isActive ? copy.inactiveStatus : undefined}
      className="bz-btn bz-btn-sm whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
    >
      {copy.open}
    </button>
  );

  return (
    <div className="mx-auto max-w-[1440px] space-y-3 px-4 sm:px-7 py-6 lg:pb-8 lg:pt-4">
      <PageHeader
        title={copy.title}
        subtitle={rows.length > 1 ? summary : undefined}
        actions={
          rows.length > 0 && !isTeamMember ? (
            <Link href={newBusinessHref} className="bz-btn-primary">
              {copy.add}
            </Link>
          ) : undefined
        }
        more={
          rows.length > 1
            ? [{ id: 'report', label: isTr ? 'Şube raporu' : 'Branch report', icon: BarChart3, href: `/${locale}/dashboard/restaurants/report` }]
            : undefined
        }
      />

      {notice && (
        <AlertBanner kind={notice.kind} onDismiss={() => setNotice(null)}>
          {notice.text}
        </AlertBanner>
      )}

      {showTools && (
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Segmented<StatusFilter>
            items={statusTabs}
            value={statusFilter}
            onChange={setStatusFilter}
            ariaLabel={isTr ? 'Gösterilen işletmeler' : 'Businesses shown'}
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
        <div className="bz-card p-5 sm:p-6">
          <EmptyState
            icon={<Store size={22} />}
            title={emptyTitle}
            body={emptyText}
            action={
              statusFilter !== 'passive' && statusFilter !== 'attention' && !isTeamMember ? (
                <Link href={newBusinessHref} className="bz-btn-primary">
                  <Plus size={16} strokeWidth={2} aria-hidden="true" />
                  {copy.add}
                </Link>
              ) : undefined
            }
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="bz-card p-5 sm:p-6">
          <EmptyState
            icon={<Search size={22} />}
            title={isTr ? 'Bu adla işletme bulunamadı' : 'No business with that name'}
            body={isTr ? 'Aramayı kısaltın ya da başka bir ad yazın.' : 'Try a shorter search or another name.'}
          />
        </div>
      ) : (
        <>
          {/* Desktop table (§23.6 — card list below lg). */}
          <div className="bz-card hidden overflow-x-auto lg:block">
            <table className="bz-table">
              <thead>
                <tr>
                  {sortHeader('name', isTr ? 'İşletme' : 'Business')}
                  {sortHeader('reviews30d', isTr ? 'Son 30 günün puanları' : 'Ratings, last 30 days')}
                  {sortHeader('rating', isTr ? 'Ortalama' : 'Average')}
                  {sortHeader('unread', isTr ? 'Düşük puan' : 'Low ratings')}
                  <th scope="col">{isTr ? 'Yorum sayfaları' : 'Review pages'}</th>
                  <th scope="col" className="hidden xl:table-cell">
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
                      <td className="max-w-[300px]">{nameCell(restaurant)}</td>
                      <td>{activity(row, 'w-[120px]')}</td>
                      <td>{rating(row.avgRating30d)}</td>
                      <td>{lowCell(row)}</td>
                      <td>{platformCell(row)}</td>
                      <td className="hidden whitespace-nowrap text-[13px] text-pn-muted xl:table-cell">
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

          {/* Below lg: one compact row per business. */}
          <ul className="bz-card pn-list px-5 py-2 sm:px-6 lg:hidden" role="list">
            {visible.map((row) => {
              const restaurant = byId.get(row.id);
              if (!restaurant) return null;
              const status = phoneStatus(row, restaurant);
              return (
                <li key={row.id}>
                  <Link href={`/${locale}/dashboard/restaurants/${row.id}`} prefetch={false} className="pn-list-row">
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[14px] font-medium"
                      style={{ background: restaurant.primaryColor || '#111110', color: avatarInk(restaurant.primaryColor || '#111110') }}
                    >
                      {restaurant.name.trim().charAt(0).toLocaleUpperCase(collatorLocale)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[15px] leading-[1.3] font-medium text-pn-ink">{restaurant.name}</span>
                      <span className={`mt-0.5 block break-words text-[13px] leading-[1.35] ${status?.bad ? 'text-pn-negative' : 'text-pn-muted'}`}>
                        {status?.text ?? categoryLabel(restaurant.category)}
                      </span>
                    </span>
                    {row.reviews30d > 0 && (
                      <span className="shrink-0 text-right">
                        <span className="block text-[15px] font-medium tabular-nums text-pn-ink">
                          {row.avgRating30d === null ? '' : oneDecimal(row.avgRating30d)}
                        </span>
                        <span className="mt-0.5 block text-[13px] text-pn-muted">
                          {isTr ? `${number(row.reviews30d)} puan` : `${number(row.reviews30d)} ${row.reviews30d === 1 ? 'rating' : 'ratings'}`}
                        </span>
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
          {statusFilter === 'passive' && visible.some((row) => byId.get(row.id)?.suspendedByAdmin) && (
            <p className="px-1 text-[13px] leading-[1.5] text-pn-muted">{suspendedByAdminMessage(locale)}</p>
          )}
        </>
      )}
    </div>
  );
}
