'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Bell, Check, Megaphone, Settings } from 'lucide-react';
import type { DashboardAnnouncement } from '@/components/dashboard/AnnouncementBanner';
import { RatingBadge } from '@/components/dashboard/feedbacks/RatingBadge';
import { formatRelativeTime } from '@/lib/relative-time';

interface AttentionFeedback {
  id: string;
  rating: number;
  comment: string | null;
  name: string | null;
  createdAt: string;
  restaurant?: { name: string } | null;
}

interface NotificationBellProps {
  /** Locale for copy. */
  locale: 'tr' | 'en';
  /** Server-fetched active announcements (already deduped & sorted). */
  announcements?: DashboardAnnouncement[];
  /** Default-link prefix for "settings" + reviews. Admin shell passes
   *  `/admin`; owner shell passes `/${locale}/dashboard`. Used only as
   *  a fallback — explicit `reviewsHref` / `notificationsSettingsHref`
   *  win when present. */
  panelBase?: string;
  /** Where the "All reviews" footer link goes. Owner panel route is
   *  `/${locale}/dashboard/feedbacks`, not `/dashboard/reviews`, so
   *  callers should pass an explicit href. */
  reviewsHref?: string;
  /** Where the gear icon + "settings" footer link goes. Owner has its own
   *  page at `/${locale}/dashboard/notifications`. Pass `null` to hide both
   *  links — the admin panel has no notification-preferences page. */
  notificationsSettingsHref?: string | null;
  /** Active owner business scope. When present, low-rating feedback notifications are scoped to it. */
  restaurantId?: string | null;
  /** Which edge of the bell the panel hangs from: `start` where the bell sits at the left of the screen. */
  align?: 'start' | 'end';
}

// Unread-state storage key. We keep one key per `panelBase` so that admin
// vs owner panels track their own last-viewed timestamps independently
// (otherwise an admin checking the bell would silently mark owner-side
// alerts as read on the same browser).
const LAST_VIEWED_KEY_PREFIX = 'buaze.notifications.lastViewedAt:';
// How long we trust the in-memory snapshot before refetching on open.
const STALE_MS = 30_000;
// Background poll interval while the tab is visible. While the dropdown is
// closed the poll only refreshes the badge (`/api/feedback/counts?only=
// lowUnread`, one count); the 5-row list is fetched with it only while open.
const POLL_MS = 60_000;

function readLastViewed(scope: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(LAST_VIEWED_KEY_PREFIX + scope);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}
function writeLastViewed(scope: string, ts: number) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAST_VIEWED_KEY_PREFIX + scope, String(ts));
  } catch {
    /* quota / private mode — silently degrade to "always unread" */
  }
}

function withSearchParams(href: string, values: Record<string, string | null | undefined>): string {
  const [path, query = ''] = href.split('?');
  const params = new URLSearchParams(query);
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
  }
  const next = params.toString();
  return next ? `${path}?${next}` : path;
}

/**
 * Bell of the top bar (owner + admin): unread low ratings and announcements.
 * The badge (a dot) counts on load; the list is fetched when the bell opens
 * and refreshed while it stays open. Opening it marks announcements as seen;
 * a review becomes read when it is opened or with "Hepsini okundu say".
 */
export default function NotificationBell({
  locale,
  announcements = [],
  panelBase,
  reviewsHref,
  notificationsSettingsHref,
  restaurantId,
  align = 'end',
}: NotificationBellProps) {
  const isTr = locale === 'tr';
  const base = panelBase ?? '/admin';
  const reviewsLink = reviewsHref ?? `${base}/reviews`;
  const settingsLink =
    notificationsSettingsHref === null ? null : notificationsSettingsHref ?? `${base}/notifications`;
  // Use the panel base as the storage scope so admin + owner tabs in
  // the same browser don't clobber each other's read-state.
  const scope = base;

  const [open, setOpen] = useState(false);
  const [attention, setAttention] = useState<AttentionFeedback[]>([]);
  // Stage 80 §38.160 — Real low-unread count (`rating <= 3 AND isRead =
  // false`) backend `/api/feedback/counts` lowUnread field'ından gelir.
  // attention array max 5 row cap'lenir (dropdown listesi); badge sayısı
  // bu cap'ten bağımsız gerçek total. Inbox'ta okundu yapınca anında
  // azalır (markFeedbackRead helper custom event ile sync).
  const [lowUnreadCount, setLowUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [markingAllRead, setMarkingAllRead] = useState(false);
  // When the dropdown list was last fetched (the badge has its own requests).
  const [lastFetchedAt, setLastFetchedAt] = useState(0);
  const [lastViewedAt, setLastViewedAt] = useState(0);

  const panelRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Mirrors `open` for the poll / event handlers below.
  const openRef = useRef(false);
  // Set when the badge was refreshed without the list (dropdown closed), so
  // the next open refetches the list instead of showing an older snapshot.
  const listStaleRef = useRef(false);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  // Hydrate last-viewed timestamp on mount (SSR-safe).
  useEffect(() => {
    setLastViewedAt(readLastViewed(scope));
  }, [scope]);

  // Dropdown list: the 5 newest unread low-rating reviews.
  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      // Stage 79 §38.159 — `isRead=false` query param (CLAUDE.md §38.137
      // Stage 56 Feedback.isRead migration). Backend artık sadece okunmamış
      // low-rating feedback'leri döner; dropdown list 5-row cap'lenir.
      const feedbackParams = new URLSearchParams({
        rating: 'low',
        limit: '5',
        isRead: 'false',
      });
      if (restaurantId) feedbackParams.set('restaurantId', restaurantId);
      const listRes = await fetch(`/api/feedback?${feedbackParams.toString()}`, {
        cache: 'no-store',
      });
      if (listRes.ok) {
        const json = await listRes.json();
        const list: AttentionFeedback[] = Array.isArray(json) ? json : json?.data ?? [];
        setAttention(list);
      } else {
        setAttention([]);
      }
    } catch {
      // Network blip — leave the previous snapshot intact rather than
      // flashing an empty list.
    } finally {
      // Cleared on failure too (like lastFetchedAt), so a failed fetch is not
      // retried in a loop by the open effect.
      listStaleRef.current = false;
      setLoading(false);
      setLastFetchedAt(Date.now());
    }
  }, [restaurantId]);

  // Badge: Stage 80 §38.160 — real total of unread low ratings (`rating <= 3
  // AND isRead = false`), independent of the 5-row list cap. Inbox'ta okundu
  // yapınca PATCH isRead=true (§38.83 Stage 13) sonrası `buaze:feedback-read`
  // custom event tetiklenir → bell anında refetch (60s polling beklemez) +
  // bottom nav badge anında düşer.
  const fetchBadge = useCallback(async () => {
    try {
      const countsParams = new URLSearchParams({ only: 'lowUnread' });
      if (restaurantId) countsParams.set('restaurantId', restaurantId);
      const countsRes = await fetch(`/api/feedback/counts?${countsParams.toString()}`, {
        cache: 'no-store',
      });
      if (countsRes.ok) {
        const counts = await countsRes.json();
        const lu = Number(counts?.lowUnread);
        setLowUnreadCount(Number.isFinite(lu) && lu >= 0 ? lu : 0);
      }
    } catch {
      // Network blip — keep the previous badge.
    }
  }, [restaurantId]);

  // List + badge together (first load, refresh while the dropdown is open).
  const fetchAttention = useCallback(async () => {
    await Promise.all([fetchList(), fetchBadge()]);
  }, [fetchList, fetchBadge]);

  // Background refresh: everything while the dropdown is open; only the
  // badge while it is closed (the list is refetched when it next opens).
  const refreshInBackground = useCallback(() => {
    if (openRef.current) {
      void fetchAttention();
      return;
    }
    listStaleRef.current = true;
    void fetchBadge();
  }, [fetchAttention, fetchBadge]);

  // Stage 80 §38.160 — Inbox'ta row tıklanınca page-level PATCH isRead=true
  // sonrası `buaze:feedback-read` custom event tetiklenir; NotificationBell
  // 60s polling beklemeden anında refetch eder. Menülerdeki sayı
  // `buaze:notification-count` event'i ile eşitlenir (`useLowRatingCount`).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = () => refreshInBackground();
    window.addEventListener('buaze:feedback-read', handler);
    return () => window.removeEventListener('buaze:feedback-read', handler);
  }, [refreshInBackground]);

  // Lazy fetch on first open, refresh if the snapshot is older than
  // STALE_MS (or the badge moved on without it) so a long-idle tab still
  // shows fresh data when re-opened.
  useEffect(() => {
    if (!open) return;
    if (Date.now() - lastFetchedAt > STALE_MS || listStaleRef.current) {
      void fetchAttention();
    }
  }, [open, lastFetchedAt, fetchAttention]);

  // Background poll while tab is visible. Runs even when the dropdown
  // is closed so the badge stays accurate without the user having to
  // open the bell. Throttled by visibility — minimised tabs don't poll.
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const start = () => {
      if (pollTimerRef.current) return;
      pollTimerRef.current = setInterval(() => {
        if (document.visibilityState === 'visible') {
          refreshInBackground();
        }
      }, POLL_MS);
    };
    const stop = () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };

    // Badge only on mount (§56): the 5-row list is fetched when the bell is
    // first opened, so a page load sends one small count request instead of
    // also listing reviews on every panel page.
    if (lastFetchedAt === 0) {
      listStaleRef.current = true;
      void fetchBadge();
    }
    start();
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        // Returning to the tab — refresh immediately, then resume the
        // polling cadence.
        refreshInBackground();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      stop();
    };
    // We intentionally do not depend on `lastFetchedAt` here; the timer
    // updates it itself. Re-creating the interval on every fetch would
    // shift the cadence forward unpredictably.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchAttention, refreshInBackground]);

  // Click-outside / Escape — close the panel.
  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      const t = e.target as Node;
      if (panelRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  // Opening the dropdown marks announcement-style items viewed locally.
  // Feedback notifications use the backend `Feedback.isRead` state and are
  // marked via item click or the explicit "mark all read" action.
  const markAnnouncementsViewed = useCallback(() => {
    const now = Date.now();
    writeLastViewed(scope, now);
    setLastViewedAt(now);
  }, [scope]);

  const attentionHref = useCallback(
    (feedbackId: string) =>
      withSearchParams(reviewsLink, {
        focus: feedbackId,
        restaurantId,
      }),
    [restaurantId, reviewsLink],
  );

  const markFeedbackRead = useCallback(
    async (feedbackId: string) => {
      setAttention((current) => current.filter((item) => item.id !== feedbackId));
      setLowUnreadCount((current) => Math.max(0, current - 1));
      try {
        const res = await fetch(`/api/feedback/${feedbackId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isRead: true }),
          keepalive: true,
        });
        if (!res.ok) throw new Error('mark_read_failed');
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('buaze:feedback-read'));
        }
      } catch {
        void fetchAttention();
      }
    },
    [fetchAttention],
  );

  const markAllFeedbackRead = useCallback(async () => {
    if (markingAllRead) return;
    setMarkingAllRead(true);
    markAnnouncementsViewed();
    setAttention([]);
    setLowUnreadCount(0);
    try {
      const res = await fetch('/api/feedback/read-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating: 'low',
          ...(restaurantId ? { restaurantId } : {}),
        }),
      });
      if (!res.ok) throw new Error('mark_all_read_failed');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('buaze:feedback-read'));
      }
    } catch {
      void fetchAttention();
    } finally {
      setMarkingAllRead(false);
    }
  }, [fetchAttention, markAnnouncementsViewed, markingAllRead, restaurantId]);

  const totalCount = announcements.length + lowUnreadCount;

  // Unread = items strictly newer than `lastViewedAt`. Falling back to
  // `totalCount` on the very first render (before localStorage is read)
  // ensures the badge reflects reality immediately rather than briefly
  // flickering to 0.
  //
  // Stage 79 §38.159 + Stage 80 §38.160 — Feedback unread source backend
  // (Feedback.isRead). Badge `lowUnreadCount` (real total `rating <= 3 AND
  // isRead = false`, attention 5-row dropdown cap'inden bağımsız). Inbox'ta
  // row tıklayınca PATCH isRead=true → `buaze:feedback-read` custom event
  // → NotificationBell anında refetch → unreadCount düşer → bottom nav
  // custom event (§38.141 Stage 60) ile yansır. Announcements için
  // lastViewedAt-driven logic intact (markAllRead announcement read
  // tracking için kullanılır).
  const unreadCount = useMemo(() => {
    if (lastViewedAt === 0) return totalCount;
    const annNew = announcements.filter((a) => {
      const t = Date.parse(a.updatedAt);
      return Number.isFinite(t) && t > lastViewedAt;
    }).length;
    return annNew + lowUnreadCount;
  }, [announcements, lastViewedAt, lowUnreadCount, totalCount]);

  // The menus show the unread low ratings beside "Yorumlar"
  // (`useLowRatingCount`): the bell tells them, so nothing is counted twice.
  // `base` keeps the owner and admin panels in one browser apart.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
      new CustomEvent('buaze:notification-count', {
        detail: { base, count: unreadCount, low: lowUnreadCount },
      }),
    );
  }, [base, unreadCount, lowUnreadCount]);

  // First load only: a refresh in the background keeps the rows on screen.
  const showSkeleton = attention.length === 0 && (loading || (lastFetchedAt === 0 && lowUnreadCount > 0));

  const handleToggle = () => {
    setOpen((v) => {
      const next = !v;
      if (next) markAnnouncementsViewed();
      return next;
    });
  };

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-label={
          unreadCount > 0
            ? isTr
              ? `Bildirimler, ${unreadCount} yeni`
              : `Notifications, ${unreadCount} new`
            : isTr
              ? 'Bildirimler'
              : 'Notifications'
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        className="pn-icon-btn"
      >
        <Bell size={19} className="text-pn-ink" />
        {/* Pano: a red dot (the count is in the aria-label and the panel). */}
        {unreadCount > 0 && <span aria-hidden className="pn-dot" />}
      </button>

      {open && (
        <>
          {/* Phones: dims the page behind the sheet. z-45 sits above the top
              bar and the bottom bar (both z-40), below the sheet. */}
          <div className="fixed inset-0 z-[45] bg-black/20 sm:hidden" onClick={() => setOpen(false)} aria-hidden />
          <div
            ref={panelRef}
            role="dialog"
            aria-label={isTr ? 'Bildirimler' : 'Notifications'}
            // Below sm it hangs from the window, not from the bell: anchored to
            // the bell it ran past the left edge and was cut off.
            className={`absolute top-[calc(100%+12px)] z-50 flex max-h-[min(640px,calc(100dvh-112px))] w-[400px] flex-col overflow-hidden rounded-[24px] bg-white shadow-[0_24px_64px_-16px_rgba(0,0,0,0.3)] animate-slide-in max-sm:fixed max-sm:inset-x-3 max-sm:top-[80px] max-sm:w-auto ${align === 'start' ? 'left-0 origin-top-left' : 'right-0 origin-top-right'}`}
          >
            <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-4">
              <h2 className="text-[20px] font-medium text-pn-ink">{isTr ? 'Bildirimler' : 'Notifications'}</h2>
              {settingsLink ? (
                <Link
                  href={settingsLink}
                  onClick={() => setOpen(false)}
                  aria-label={isTr ? 'Bildirim ayarları' : 'Notification settings'}
                  className="bz-btn-icon inline-flex items-center justify-center max-sm:!h-11 max-sm:!w-11"
                >
                  <Settings size={16} aria-hidden="true" />
                </Link>
              ) : null}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
              {(showSkeleton || attention.length > 0) && (
                <section>
                  <SectionTitle
                    title={
                      lowUnreadCount > 0
                        ? isTr
                          ? `${lowUnreadCount} okunmamış düşük puan`
                          : `${lowUnreadCount} unread low ${lowUnreadCount === 1 ? 'rating' : 'ratings'}`
                        : isTr
                          ? 'Düşük puanlar'
                          : 'Low ratings'
                    }
                    action={
                      attention.length > 0 && (
                        <button
                          type="button"
                          onClick={() => void markAllFeedbackRead()}
                          disabled={markingAllRead}
                          className={QUIET_LINK}
                        >
                          {isTr ? 'Hepsini okundu say' : 'Mark all as read'}
                        </button>
                      )
                    }
                  />
                  {showSkeleton ? (
                    <ul aria-label={isTr ? 'Yükleniyor' : 'Loading'}>
                      {[0, 1, 2].map((i) => (
                        <li key={i} className="flex gap-3 px-3 py-3">
                          <span className="h-10 w-10 shrink-0 rounded-full bg-[#EDEDED]" />
                          <span className="flex-1 space-y-2 pt-1">
                            <span className="block h-3.5 w-2/5 rounded bg-[#EDEDED]" />
                            <span className="block h-3 w-4/5 rounded bg-[#EDEDED]" />
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <ul>
                      {attention.map((f) => (
                        <li key={f.id}>
                          <Link
                            href={attentionHref(f.id)}
                            onClick={() => {
                              setOpen(false);
                              void markFeedbackRead(f.id);
                            }}
                            className={`${ROW} hover:bg-pn-canvas`}
                          >
                            <RatingBadge rating={f.rating} isTr={isTr} />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-baseline justify-between gap-3">
                                <span className="truncate text-[14px] font-medium text-pn-ink">
                                  {f.name || (isTr ? 'İsimsiz' : 'No name')}
                                </span>
                                <span className="shrink-0 text-[12px] text-pn-muted">
                                  {formatRelativeTime(f.createdAt, locale, Date.now())}
                                </span>
                              </span>
                              <span className="mt-0.5 line-clamp-2 text-[13px] leading-[1.45] text-pn-muted">
                                {f.comment?.trim() || (isTr ? 'Yorum yazmadı.' : 'Left no comment.')}
                              </span>
                              {/* One business in view: its name would repeat on every row. */}
                              {!restaurantId && f.restaurant?.name && (
                                <span className="mt-1 block truncate text-[12px] text-pn-muted">{f.restaurant.name}</span>
                              )}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {announcements.length > 0 && (
                <section>
                  <SectionTitle
                    title={isTr ? 'Duyurular' : 'Announcements'}
                    action={
                      <Link href={`${base}/announcements`} onClick={() => setOpen(false)} className={QUIET_LINK}>
                        {isTr ? 'Tümünü gör' : 'View all'}
                      </Link>
                    }
                  />
                  <ul>
                    {announcements.map((a) => {
                      const body = (
                        <>
                          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F1F1F1] text-pn-ink">
                            <Megaphone size={16} aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[14px] font-medium leading-[1.35] text-pn-ink">{a.title}</span>
                            <span className="mt-0.5 line-clamp-3 text-[13px] leading-[1.45] text-pn-muted">{a.message}</span>
                          </span>
                        </>
                      );
                      return (
                        <li key={a.id}>
                          {a.ctaLink ? (
                            <Link href={a.ctaLink} onClick={() => setOpen(false)} className={`${ROW} hover:bg-pn-canvas`}>
                              {body}
                            </Link>
                          ) : (
                            <div className={ROW}>{body}</div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}

              {!showSkeleton && announcements.length === 0 && attention.length === 0 && (
                <div className="px-6 py-10 text-center">
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-pn-accent-soft text-pn-ink">
                    <Check size={20} aria-hidden="true" />
                  </span>
                  <p className="mt-4 text-[16px] font-medium text-pn-ink">{isTr ? 'Yeni bildirim yok' : 'Nothing new'}</p>
                  <p className="mt-1 text-[14px] leading-[1.5] text-pn-muted">
                    {isTr
                      ? 'Düşük puanlı yeni bir geri bildirim gelince burada görünür.'
                      : 'New low ratings show up here.'}
                  </p>
                </div>
              )}
            </div>

            <div className="px-5 pb-5 pt-2">
              <Link href={reviewsLink} onClick={() => setOpen(false)} className="bz-btn w-full justify-center">
                {isTr ? 'Bütün yorumları aç' : 'Open all reviews'}
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const ROW =
  'flex gap-3 rounded-[16px] px-3 py-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pn-accent';
const QUIET_LINK =
  'rounded-full text-[13px] text-pn-muted underline underline-offset-2 hover:text-pn-ink disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent max-sm:py-2';

function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 pb-1 pt-2">
      <h3 className="text-[13px] font-normal text-pn-muted">{title}</h3>
      {action}
    </div>
  );
}
