'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createPortal } from 'react-dom';
import { Bot, ExternalLink, RefreshCw, Settings2, Unplug } from 'lucide-react';
import { AlertBanner, EmptyState, HeaderMore, PanelSelectionBar, type HeaderMoreItem } from '@/components/ui';
import { InboxToolbar } from '@/components/dashboard/feedbacks/InboxToolbar';
import type { InboxTab } from '@/components/dashboard/feedbacks/InboxStatusTabs';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import { blockedReplyMessage, issuesFromBody } from '@/components/reply/ReplyRiskNotice';
import { InboxReviewCard, type SendResult } from './InboxReviewCard';
import { InboxFilters, inboxFilterCount } from './InboxFilters';
import dynamic from 'next/dynamic';

// Loaded only when opened (§56): they are not part of the first view.
const InboxAnalysis = dynamic(() => import('./InboxAnalysis').then((m) => m.InboxAnalysis), { ssr: false });
const BulkReplyDialog = dynamic(() => import('./BulkReplyDialog').then((m) => m.BulkReplyDialog), { ssr: false });
const ReplySettingsDialog = dynamic(() => import('./ReplySettingsDialog').then((m) => m.ReplySettingsDialog), {
  ssr: false,
});
const AutoReplyDialog = dynamic(() => import('./AutoReplyDialog').then((m) => m.AutoReplyDialog), { ssr: false });
import {
  DEFAULT_FILTER,
  applyReplyDeleted,
  applyReplySent,
  errorCodeOf,
  filterToQuery,
  inboxErrorMessage,
  isFilterActive,
  neighbourAfter,
  removeReview,
  type InboxAutoReply,
  type InboxFilterState,
  type InboxListState,
  type InboxPage,
  type InboxReview,
  type InboxStatus,
} from './inbox-client';

const LEAVE_MS = 280;

function ago(iso: string | null, locale: 'tr' | 'en'): string {
  if (!iso) return locale === 'tr' ? 'henüz yok' : 'not yet';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const min = Math.max(0, Math.floor((Date.now() - ms) / 60_000));
  if (min < 1) return locale === 'tr' ? 'az önce' : 'just now';
  if (min < 60) return locale === 'tr' ? `${min} dk önce` : `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return locale === 'tr' ? `${h} sa önce` : `${h} h ago`;
  return locale === 'tr' ? `${Math.floor(h / 24)} gün önce` : `${Math.floor(h / 24)} d ago`;
}

function isTypingTarget(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable;
}

export interface GoogleReviewsInboxProps {
  restaurantId: string;
  restaurantName: string;
  locale: 'tr' | 'en';
  canWrite: boolean;
  aiEnabled: boolean;
  /** Google Maps profile, shown inside "Analiz". */
  profileSlot?: ReactNode;
  onDisconnect: () => void;
  /** A Google call said the connection must be renewed. */
  onConnectionProblem: () => void;
  /** First page of the default filter, prepared on the server (§56). */
  initialPage?: InboxPage | null;
  /**
   * Places in the page's head for the state line and the "…" menu. Undefined:
   * the inbox draws its own small head (Google İşletme Profili page).
   */
  headState?: HTMLElement | null;
  headMenu?: HTMLElement | null;
  /** Show the snapshot health score inside "Analiz" (off on the profile page). */
  showHealthCard?: boolean;
}

/** How long a cached inbox page is shown without asking the server again. */
const PAGE_FRESH_MS = 15_000;

class InboxLoadError extends Error {
  constructor(readonly code: string | null) {
    super('inbox load failed');
  }
}

const toListState = (page: InboxPage): InboxListState => ({
  items: page.items,
  matching: page.matching,
  summary: page.summary,
});

/**
 * Google review reply inbox (CLAUDE.md §54). Reads the stored reviews only;
 * Google is called to send/delete a reply, to draft (AI) and to sync.
 */
export function GoogleReviewsInbox({
  restaurantId,
  restaurantName,
  locale,
  canWrite,
  aiEnabled,
  profileSlot,
  onDisconnect,
  onConnectionProblem,
  initialPage,
  headState,
  headMenu,
  showHealthCard = true,
}: GoogleReviewsInboxProps) {
  const isTr = locale === 'tr';
  const api = `/api/restaurants/${restaurantId}/google/business`;

  const [filter, setFilter] = useState<InboxFilterState>(DEFAULT_FILTER);
  const [qInput, setQInput] = useState('');
  const [list, setList] = useState<InboxListState | null>(initialPage ? toListState(initialPage) : null);
  const [nextCursor, setNextCursor] = useState<string | null>(initialPage?.nextCursor ?? null);
  const [loading, setLoading] = useState(!initialPage);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<'idle' | 'running' | 'error'>('idle');
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<Set<string>>(new Set());
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [openSignals, setOpenSignals] = useState<Record<string, number>>({});
  const [flags, setFlags] = useState<Set<string>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selectNotice, setSelectNotice] = useState<string | null>(null);
  const [bulkIds, setBulkIds] = useState<string[] | null>(null);
  const [resumeJobId, setResumeJobId] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [autoOpen, setAutoOpen] = useState(false);
  // Saved in the dialog; wins over the (possibly cached) summary.
  const [autoOverride, setAutoOverride] = useState<InboxAutoReply | null>(null);
  const [view, setView] = useState<'inbox' | 'analysis'>('inbox');
  const [statsKey, setStatsKey] = useState(0);
  const autoSyncedRef = useRef(false);
  const seqRef = useRef(0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const flagKey = `bz_google_review_flags:${restaurantId}`;
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(flagKey);
      const arr = raw ? (JSON.parse(raw) as unknown) : [];
      setFlags(new Set(Array.isArray(arr) ? (arr as string[]) : []));
    } catch {
      setFlags(new Set());
    }
  }, [flagKey]);

  const toggleFlag = (reviewName: string) => {
    setFlags((prev) => {
      const next = new Set(prev);
      if (next.has(reviewName)) next.delete(reviewName);
      else next.add(reviewName);
      try {
        window.localStorage.setItem(flagKey, JSON.stringify(Array.from(next)));
      } catch {
        /* storage blocked */
      }
      return next;
    });
  };

  // Debounced search.
  useEffect(() => {
    const t = window.setTimeout(() => {
      setFilter((f) => (f.q === qInput ? f : { ...f, q: qInput }));
    }, 300);
    return () => window.clearTimeout(t);
  }, [qInput]);

  // §56 — one cache for inbox pages (React Query): each filter's first page
  // is kept for a short while, so switching Yanıtsız / Yanıtlandı / Tümü is
  // instant and only revalidates in the background. `listKeyRef` names the
  // filter the list on screen belongs to.
  const queryClient = useQueryClient();
  const queryKeyFor = useCallback(
    (f: InboxFilterState) => ['google-inbox', restaurantId, filterToQuery(f)] as const,
    [restaurantId],
  );
  const listKeyRef = useRef<string | null>(initialPage ? filterToQuery(DEFAULT_FILTER) : null);
  const seededRef = useRef(false);
  if (!seededRef.current) {
    seededRef.current = true;
    if (initialPage) queryClient.setQueryData(queryKeyFor(DEFAULT_FILTER), initialPage);
  }

  const fetchPage = useCallback(
    async (f: InboxFilterState, extra: Record<string, string>): Promise<InboxPage> => {
      const res = await fetch(`${api}/inbox?${filterToQuery(f, extra)}`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new InboxLoadError(errorCodeOf(data));
      return data as InboxPage;
    },
    [api],
  );

  /** Fetch a filter's first page into the cache (no-op while it is fresh). */
  const prefetchFilter = useCallback(
    (f: InboxFilterState) =>
      queryClient
        .prefetchQuery({ queryKey: queryKeyFor(f), queryFn: () => fetchPage(f, { limit: '20' }), staleTime: PAGE_FRESH_MS })
        .catch(() => undefined),
    [fetchPage, queryClient, queryKeyFor],
  );

  // A reply changes which tab a review belongs to: drop the other filters'
  // cached pages (the list on screen is already updated in place) and fetch
  // the status tabs again in the background.
  const refreshOtherFilters = useCallback(() => {
    const current = listKeyRef.current;
    queryClient.removeQueries({
      queryKey: ['google-inbox', restaurantId],
      predicate: (q) => q.queryKey[2] !== current,
    });
    if (!isFilterActive(filter)) {
      for (const status of ['unreplied', 'replied', 'all'] as InboxStatus[]) {
        if (status !== filter.status) void prefetchFilter({ ...filter, status });
      }
    }
  }, [filter, prefetchFilter, queryClient, restaurantId]);

  // Keep the cache in step with local edits (sent reply, new draft, more pages).
  useEffect(() => {
    if (loading || !list || !listKeyRef.current) return;
    queryClient.setQueryData(['google-inbox', restaurantId, listKeyRef.current], { ...list, nextCursor });
  }, [list, nextCursor, loading, queryClient, restaurantId]);

  const load = useCallback(
    async (opts: { cursor?: string | null; force?: boolean } = {}) => {
      const seq = ++seqRef.current;
      const key = queryKeyFor(filter);
      setLoadError(null);
      let cached: InboxPage | undefined;
      if (opts.cursor) {
        setLoadingMore(true);
      } else {
        if (opts.force) queryClient.removeQueries({ queryKey: key, exact: true });
        cached = queryClient.getQueryData<InboxPage>(key);
        if (cached) {
          // Cached: show it at once, revalidate below if it is old.
          listKeyRef.current = key[2];
          setList(toListState(cached));
          setNextCursor(cached.nextCursor);
          setLoading(false);
        } else {
          // Not cached: a skeleton, never the previous filter's list or an
          // empty state that is not true yet.
          if (listKeyRef.current !== key[2]) setList(null);
          setLoading(true);
        }
      }
      try {
        const page = opts.cursor
          ? await fetchPage(filter, { limit: '20', cursor: opts.cursor })
          : await queryClient.fetchQuery({
              queryKey: key,
              queryFn: () => fetchPage(filter, { limit: '20' }),
              staleTime: PAGE_FRESH_MS,
            });
        if (seq !== seqRef.current) return null;
        listKeyRef.current = key[2];
        setList((prev) =>
          opts.cursor && prev
            ? { items: [...prev.items, ...page.items], matching: page.matching, summary: page.summary }
            : toListState(page),
        );
        setNextCursor(page.nextCursor);
        return page;
      } catch (err) {
        if (seq === seqRef.current && !cached) {
          setLoadError(
            err instanceof InboxLoadError
              ? inboxErrorMessage(err.code, locale)
              : isTr
                ? 'Yorumlar yüklenemedi. Bağlantınızı kontrol edip yeniden deneyin.'
                : "Couldn't load reviews. Check your connection and try again.",
          );
        }
        return null;
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [fetchPage, filter, isTr, locale, queryClient, queryKeyFor],
  );

  const syncNow = useCallback(
    async (manual: boolean) => {
      setSyncState('running');
      setSyncNotice(null);
      try {
        const res = await fetch(`${api}/reviews/sync`, { method: 'POST' });
        const data = await res.json().catch(() => null);
        if (!res.ok || data?.ok === false) {
          const code = errorCodeOf(data);
          if (code === 'GOOGLE_REAUTH_REQUIRED') onConnectionProblem();
          setSyncState('error');
          setSyncNotice(inboxErrorMessage(code ?? (res.status === 429 ? 'SYNC_THROTTLED' : null), locale));
          return;
        }
        setSyncState('idle');
        if (manual) setSyncNotice(isTr ? 'Yorumlar güncellendi.' : 'Reviews updated.');
        setStatsKey((k) => k + 1);
        await load({ force: true });
        refreshOtherFilters();
      } catch {
        setSyncState('error');
        setSyncNotice(isTr ? "Google'a ulaşılamadı. Biraz sonra yeniden deneyin." : "Couldn't reach Google. Try again shortly.");
      }
    },
    [api, isTr, load, locale, onConnectionProblem],
  );

  // Opening the page refreshes from Google (§54): the newest page only, and
  // the server skips it when the last sync is under 2 minutes old. Quiet: no
  // error banner (the stored list stays), except a broken connection.
  const pageSync = useCallback(async () => {
    setSyncState('running');
    try {
      const res = await fetch(`${api}/reviews/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trigger: 'page' }),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; fresh?: boolean; busy?: boolean; inserted?: number; code?: string }
        | null;
      setSyncState('idle');
      if (!res.ok || data?.ok === false) {
        if (errorCodeOf(data) === 'GOOGLE_REAUTH_REQUIRED') onConnectionProblem();
        return;
      }
      if (data?.fresh || data?.busy) return;
      const inserted = data?.inserted ?? 0;
      if (inserted > 0) {
        setSyncNotice(
          isTr
            ? `${inserted} yeni Google yorumu geldi.`
            : `${inserted} new Google review${inserted === 1 ? '' : 's'}.`,
        );
      }
      setStatsKey((k) => k + 1);
      await load({ force: true });
      refreshOtherFilters();
    } catch {
      setSyncState('idle');
    }
  }, [api, isTr, load, onConnectionProblem, refreshOtherFilters]);

  // (Re)load on filter change; the very first load also refreshes from
  // Google (a full first sync when nothing is stored yet). The status tabs of
  // an unfiltered list are fetched ahead so switching them shows cached data
  // at once (§56).
  useEffect(() => {
    void load().then((page) => {
      if (page && !isFilterActive(filter)) {
        for (const status of ['unreplied', 'replied', 'all'] as InboxStatus[]) {
          if (status !== filter.status) void prefetchFilter({ ...filter, status });
        }
      }
      if (page && !autoSyncedRef.current) {
        autoSyncedRef.current = true;
        if (page.summary.needsSync && canWrite) void syncNow(false);
        else if (!page.summary.syncing) void pageSync();
      }
      if (page?.summary.activeJobId) setResumeJobId(page.summary.activeJobId);
    });
    setSelected(new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  // Infinite scroll.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !nextCursor) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !loadingMore) void load({ cursor: nextCursor });
      },
      { rootMargin: '400px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [nextCursor, loadingMore, load]);

  const items = useMemo(() => list?.items ?? [], [list]);
  const summary = list?.summary ?? null;
  const autoReply: InboxAutoReply | null = autoOverride ?? summary?.autoReply ?? null;

  const leaveAndFocusNext = (reviewId: string, openNext: boolean) => {
    const next = neighbourAfter(items, reviewId);
    setLeaving((prev) => new Set(prev).add(reviewId));
    window.setTimeout(() => {
      setList((prev) => (prev ? removeReview(prev, reviewId) : prev));
      setLeaving((prev) => {
        const n = new Set(prev);
        n.delete(reviewId);
        return n;
      });
      setFocusedId(next);
      if (next && openNext) setOpenSignals((s) => ({ ...s, [next]: (s[next] ?? 0) + 1 }));
    }, LEAVE_MS);
  };

  const sendReply = async (review: InboxReview, text: string, opts: { next: boolean }): Promise<SendResult> => {
    try {
      const res = await fetch(`${api}/reviews/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewName: review.reviewName, comment: text, confirmResponsibility: true }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const code = errorCodeOf(data);
        if (code === 'CONTENT_BLOCKED') return { ok: false, message: blockedReplyMessage(issuesFromBody(data), locale) };
        if (code === 'BANNED_PHRASE') {
          const phrases = Array.isArray(data?.phrases) ? (data.phrases as string[]).join(', ') : '';
          return { ok: false, message: `${inboxErrorMessage(code, locale)}${phrases ? ` (${phrases})` : ''}` };
        }
        if (code === 'GOOGLE_REAUTH_REQUIRED') onConnectionProblem();
        return { ok: false, message: inboxErrorMessage(code, locale) };
      }
      const reply = { comment: data?.reply?.comment ?? text, updateTime: data?.reply?.updateTime ?? new Date().toISOString() };
      let leaves = false;
      setList((prev) => {
        if (!prev) return prev;
        const nextState = applyReplySent(prev, review.reviewId, reply, filter.status);
        leaves = nextState.leaves;
        return { items: nextState.items, matching: nextState.matching, summary: nextState.summary };
      });
      setSelected((prev) => {
        if (!prev.has(review.reviewId)) return prev;
        const n = new Set(prev);
        n.delete(review.reviewId);
        return n;
      });
      setStatsKey((k) => k + 1);
      refreshOtherFilters();
      if (leaves || filter.status === 'unreplied') leaveAndFocusNext(review.reviewId, opts.next);
      else if (opts.next) {
        const next = neighbourAfter(items, review.reviewId);
        if (next) {
          setFocusedId(next);
          setOpenSignals((s) => ({ ...s, [next]: (s[next] ?? 0) + 1 }));
        }
      }
      return { ok: true };
    } catch {
      return { ok: false, message: inboxErrorMessage('GOOGLE_NETWORK_ERROR', locale) };
    }
  };

  const deleteReply = async (review: InboxReview): Promise<SendResult> => {
    try {
      const res = await fetch(`${api}/reviews/reply`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewName: review.reviewName }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const code = errorCodeOf(data);
        if (code === 'GOOGLE_REAUTH_REQUIRED') onConnectionProblem();
        return { ok: false, message: inboxErrorMessage(code, locale) };
      }
      let leaves = false;
      setList((prev) => {
        if (!prev) return prev;
        const nextState = applyReplyDeleted(prev, review.reviewId, filter.status);
        leaves = nextState.leaves;
        return { items: nextState.items, matching: nextState.matching, summary: nextState.summary };
      });
      setStatsKey((k) => k + 1);
      refreshOtherFilters();
      if (leaves || filter.status === 'replied') leaveAndFocusNext(review.reviewId, false);
      return { ok: true };
    } catch {
      return { ok: false, message: inboxErrorMessage('GOOGLE_NETWORK_ERROR', locale) };
    }
  };

  const draftFor = async (review: InboxReview): Promise<{ text: string | null; message?: string }> => {
    try {
      const res = await fetch(`${api}/reviews/draft`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewId: review.reviewId, locale }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || typeof data?.suggestion !== 'string') {
        return { text: null, message: inboxErrorMessage(errorCodeOf(data), locale) };
      }
      setList((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((r) =>
                r.reviewId === review.reviewId
                  ? { ...r, draft: { body: data.suggestion, source: data.source, generatedAt: new Date().toISOString() } }
                  : r,
              ),
            }
          : prev,
      );
      return { text: data.suggestion };
    } catch {
      return { text: null, message: inboxErrorMessage('GOOGLE_NETWORK_ERROR', locale) };
    }
  };

  // J/K navigation, R reply, / search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(document.activeElement)) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const key = e.key.toLowerCase();
      if (key !== 'j' && key !== 'k' && key !== 'r' && key !== '/') return;
      if (key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (items.length === 0) return;
      e.preventDefault();
      const idx = focusedId ? items.findIndex((r) => r.reviewId === focusedId) : -1;
      if (key === 'j') setFocusedId(items[Math.min(items.length - 1, idx + 1)]?.reviewId ?? null);
      if (key === 'k') setFocusedId(items[Math.max(0, idx - 1)]?.reviewId ?? null);
      if (key === 'r') {
        const target = focusedId ?? items[0].reviewId;
        setFocusedId(target);
        setOpenSignals((s) => ({ ...s, [target]: (s[target] ?? 0) + 1 }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [items, focusedId]);

  const setStatus = (status: InboxStatus) => setFilter((f) => ({ ...f, status }));
  const clearFilters = () => {
    setQInput('');
    setFilter((f) => ({ ...DEFAULT_FILTER, status: f.status }));
  };

  const selectAllInFilter = async (f: InboxFilterState = filter) => {
    setSelectNotice(null);
    try {
      const res = await fetch(`${api}/inbox?${filterToQuery(f, { mode: 'bulk-ids' })}`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(data?.reviewIds)) {
        setSelectNotice(inboxErrorMessage(errorCodeOf(data), locale));
        return;
      }
      setSelected(new Set(data.reviewIds as string[]));
      setSelectNotice(
        data.reviewIds.length === 0
          ? isTr ? 'Birlikte yanıtlanacak yorum yok: yanıtsız 4 ve 5 yıldızlı yorum bulunamadı.' : 'Nothing to answer together: no unanswered 4 or 5 star review.'
          : data.reviewIds.length >= (data.limit ?? 100)
            ? isTr ? `İlk ${data.limit} yorum seçildi; bir seferde en çok bu kadar.` : `The first ${data.limit} are selected, the most at once.`
            : null,
      );
    } catch {
      setSelectNotice(inboxErrorMessage('GOOGLE_NETWORK_ERROR', locale));
    }
  };

  const suggestBulk = async () => {
    const f: InboxFilterState = { ...DEFAULT_FILTER, status: 'unreplied', stars: [4, 5] };
    setQInput('');
    setSelectMode(true);
    setFilter(f);
    await selectAllInFilter(f);
  };

  const fmt = (n: number) => n.toLocaleString(isTr ? 'tr-TR' : 'en-US');
  const syncing = syncState === 'running' || Boolean(summary?.syncing);

  // The state in one line: rating, how many, how many wait.
  const stateLine = summary ? (
    <>
      {summary.averageRating != null &&
        `${isTr ? 'Google puanı' : 'Google rating'} ${summary.averageRating.toLocaleString(isTr ? 'tr-TR' : 'en-US', {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        })}. `}
      {isTr
        ? `${fmt(summary.totalReviewCount)} yorum${summary.unreplied > 0 ? ',' : '.'}`
        : `${fmt(summary.totalReviewCount)} ${summary.totalReviewCount === 1 ? 'review' : 'reviews'}${summary.unreplied > 0 ? ',' : '.'}`}{' '}
      {summary.unreplied > 0
        ? isTr
          ? `${fmt(summary.unreplied)} tanesi yanıt bekliyor.`
          : `${fmt(summary.unreplied)} waiting for a reply.`
        : isTr
          ? 'Hepsi yanıtlandı.'
          : 'All answered.'}
    </>
  ) : null;

  const menuItems: HeaderMoreItem[] = [
    {
      id: 'auto',
      icon: Bot,
      label: `${isTr ? 'Otomatik yanıt' : 'Auto-reply'}: ${
        autoReply?.enabled ? (isTr ? 'açık' : 'on') : isTr ? 'kapalı' : 'off'
      }`,
      onSelect: () => setAutoOpen(true),
    },
    { id: 'settings', icon: Settings2, label: isTr ? 'Yanıt ayarları' : 'Reply settings', onSelect: () => setSettingsOpen(true) },
  ];
  if (canWrite) {
    menuItems.push({
      id: 'sync',
      icon: RefreshCw,
      busy: syncing,
      label: syncing
        ? isTr
          ? "Google'dan alınıyor"
          : 'Reading from Google'
        : isTr
          ? `Google'dan yenile (${ago(summary?.fetchedAt ?? null, locale)})`
          : `Refresh from Google (${ago(summary?.fetchedAt ?? null, locale)})`,
      onSelect: () => void syncNow(true),
    });
  }
  if (summary?.reviewsUrl) {
    const url = summary.reviewsUrl;
    menuItems.push({
      id: 'google',
      icon: ExternalLink,
      label: isTr ? "Google'da aç" : 'Open on Google',
      onSelect: () => window.open(url, '_blank', 'noopener'),
    });
  }
  if (canWrite) {
    menuItems.push({
      id: 'disconnect',
      icon: Unplug,
      danger: true,
      label: isTr ? 'Google bağlantısını kes' : 'Disconnect Google',
      // The menu gives the focus back first, then the question opens.
      onSelect: () => window.setTimeout(onDisconnect, 350),
    });
  }
  const menu = <HeaderMore items={menuItems} />;

  const tabs: InboxTab[] = [
    { id: 'unreplied', label: isTr ? 'Yanıtsız' : 'Unanswered', count: summary?.unreplied || null },
    { id: 'replied', label: isTr ? 'Yanıtlandı' : 'Answered', count: summary?.replied || null },
    { id: 'all', label: isTr ? 'Tümü' : 'All', count: summary?.stored || null },
    { id: 'analysis', label: isTr ? 'Analiz' : 'Analysis' },
  ];
  const filterCount = inboxFilterCount(filter);
  const textButton =
    'inline-flex min-h-11 shrink-0 items-center text-[14px] text-pn-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-ink';

  return (
    <div>
      {headState === undefined ? (
        <div className="mb-3 mt-8 flex items-start justify-between gap-4 lg:mt-10">
          <div className="min-w-0">
            <h2 className="pn-card-title text-pn-ink">{isTr ? 'Google yorumlarınız' : 'Your Google reviews'}</h2>
            <p className="mt-0.5 min-h-[21px] text-[14px] text-pn-muted">{stateLine}</p>
          </div>
          {menu}
        </div>
      ) : (
        <>
          {headState && createPortal(stateLine, headState)}
          {headMenu && createPortal(menu, headMenu)}
        </>
      )}

      <InboxToolbar
        isTr={isTr}
        className="max-sm:-mx-4 sm:!static sm:!px-0"
        tabs={tabs}
        activeTab={view === 'analysis' ? 'analysis' : filter.status}
        onTabChange={(id) => {
          if (id === 'analysis') {
            setView('analysis');
            return;
          }
          setView('inbox');
          if (id !== filter.status) setStatus(id as InboxStatus);
        }}
        listId="google-review-list"
        search={qInput}
        onSearchChange={(v) => setQInput(v.slice(0, 100))}
        searchRef={searchRef}
        allFiltersCount={filterCount}
        onOpenAllFilters={() => setFiltersOpen(true)}
        showClear={filterCount > 0}
        onClear={clearFilters}
        tabsOnly={view === 'analysis'}
      />

      {syncNotice && (
        <AlertBanner kind={syncState === 'error' ? 'warn' : 'success'} className="mb-3" onDismiss={() => setSyncNotice(null)}>
          {syncNotice}
        </AlertBanner>
      )}

      {resumeJobId && !bulkIds && (
        <p className="mb-2 flex flex-wrap items-center gap-x-3 text-[14px] text-pn-ink">
          {isTr ? 'Toplu yanıtlar gönderiliyor.' : 'Bulk replies are being sent.'}
          <button type="button" onClick={() => setBulkIds([])} className={textButton}>
            {isTr ? 'İlerlemeyi gör' : 'View progress'}
          </button>
        </p>
      )}

      {view === 'analysis' && (
        <InboxAnalysis
          restaurantId={restaurantId}
          locale={locale}
          refreshKey={statsKey}
          profileSlot={profileSlot}
          showHealthCard={showHealthCard}
        />
      )}

      <div className={view === 'inbox' ? '' : 'hidden'}>
        {selectMode && (
          <div className="mb-2 flex flex-col gap-1 text-[14px] leading-[1.55] text-pn-muted sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <p>
              {selectNotice ??
                (isTr
                  ? 'Yanıtsız 4 ve 5 yıldızlı yorumlar birlikte yanıtlanır. 1–3 yıldızlılar tek tek.'
                  : 'Unanswered 4 and 5 star reviews are answered together. 1–3 stars one by one.')}
            </p>
            <span className="flex flex-wrap gap-x-5">
              <button type="button" onClick={() => void suggestBulk()} className={textButton}>
                {isTr ? 'Hepsini seç' : 'Select all of them'}
              </button>
              {isFilterActive(filter) && (
                <button type="button" onClick={() => void selectAllInFilter()} className={textButton}>
                  {isTr ? 'Filtreye uyanları seç' : 'Select what matches the filter'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectMode(false);
                  setSelected(new Set());
                  setSelectNotice(null);
                }}
                className={textButton}
              >
                {isTr ? 'Vazgeç' : 'Cancel'}
              </button>
            </span>
          </div>
        )}

        {/* White card from sm; on phones the rows stand on the white page. */}
        <section
          id="google-review-list"
          className="max-sm:-mx-4 sm:rounded-[24px] sm:bg-white sm:py-1.5 sm:[&_.bz-btn]:bg-[#F6F6F6] sm:[&_.bz-btn:hover]:bg-[#EBEBEB]"
          aria-label={isTr ? 'Google yorumları' : 'Google reviews'}
          aria-busy={loading || undefined}
        >
          {loadError ? (
            <div className="px-4 py-5 sm:px-6">
              <p role="alert" className="text-[15px] text-pn-ink">
                {loadError}
              </p>
              <button type="button" className="bz-btn mt-4" onClick={() => void load({ force: true })}>
                {isTr ? 'Yeniden dene' : 'Try again'}
              </button>
            </div>
          ) : loading && !list ? (
            <div aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex gap-3 border-t border-pn-line px-4 py-4 first:border-t-0 sm:px-6">
                  <SkBox className="h-10 w-10 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-2 pt-0.5">
                    <SkBox className="h-4 w-40" />
                    <SkBox className="h-3.5 w-full" />
                    <SkBox className="h-3.5 w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="px-4 py-3">
              {syncState === 'running' || summary?.needsSync ? (
                <EmptyState
                  title={isTr ? "Yorumlar Google'dan alınıyor" : 'Reading your reviews from Google'}
                  body={isTr ? 'Birkaç saniye sürebilir.' : 'This can take a few seconds.'}
                />
              ) : isFilterActive(filter) ? (
                <EmptyState
                  title={isTr ? 'Eşleşen yorum yok' : 'No matching reviews'}
                  action={
                    <button type="button" className="bz-btn" onClick={clearFilters}>
                      {isTr ? 'Filtreleri temizle' : 'Clear filters'}
                    </button>
                  }
                />
              ) : (
                <EmptyState
                  title={
                    filter.status === 'unreplied'
                      ? isTr
                        ? 'Yanıt bekleyen yorum yok'
                        : 'No reviews waiting for a reply'
                      : isTr
                        ? 'Henüz yorum yok'
                        : 'No reviews yet'
                  }
                  body={isTr ? 'Yeni yorumlar geldikçe burada görünür.' : 'New reviews show up here as they arrive.'}
                />
              )}
            </div>
          ) : (
            <>
              {canWrite && !selectMode && filter.status === 'unreplied' && (
                <div className="flex justify-end border-b border-pn-line px-4 sm:px-6">
                  <button type="button" onClick={() => setSelectMode(true)} className={textButton}>
                    {isTr ? 'Birlikte yanıtla' : 'Answer several at once'}
                  </button>
                </div>
              )}
              <ul className="pn-list">
                {items.map((review) => (
                  <li key={review.reviewId}>
                    <InboxReviewCard
                      review={review}
                      locale={locale}
                      businessName={restaurantName}
                      canWrite={canWrite}
                      aiEnabled={aiEnabled}
                      focused={focusedId === review.reviewId}
                      leaving={leaving.has(review.reviewId)}
                      flagged={flags.has(review.reviewName)}
                      selectMode={selectMode}
                      selected={selected.has(review.reviewId)}
                      openSignal={openSignals[review.reviewId] ?? 0}
                      onToggleSelect={() =>
                        setSelected((prev) => {
                          const n = new Set(prev);
                          if (n.has(review.reviewId)) n.delete(review.reviewId);
                          else n.add(review.reviewId);
                          return n;
                        })
                      }
                      onToggleFlag={() => toggleFlag(review.reviewName)}
                      onFocus={() => setFocusedId(review.reviewId)}
                      onDraft={() => draftFor(review)}
                      onSend={(text, opts) => sendReply(review, text, opts)}
                      onDelete={() => deleteReply(review)}
                    />
                  </li>
                ))}
              </ul>
              {nextCursor && (
                <div ref={sentinelRef} className="flex justify-center p-4">
                  <button
                    type="button"
                    onClick={() => void load({ cursor: nextCursor })}
                    disabled={loadingMore}
                    aria-busy={loadingMore || undefined}
                    className="bz-btn"
                  >
                    {isTr ? 'Daha eskileri göster' : 'Show older ones'}
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        <p className="mt-3 hidden text-[13px] text-pn-muted lg:block">
          {isTr
            ? 'Klavyeyle: J ve K yorumlar arasında gezer, R yanıtlar, / arar, Ctrl ya da ⌘ + Enter gönderir (Shift ile sonrakine geçer).'
            : 'With the keyboard: J and K move, R replies, / searches, Ctrl or ⌘ + Enter sends (with Shift it goes on to the next one).'}
        </p>
      </div>

      {filtersOpen && (
        <InboxFilters
          filter={filter}
          locale={locale}
          onChange={(patch) => setFilter((f) => ({ ...f, ...patch }))}
          onClear={clearFilters}
          onClose={() => setFiltersOpen(false)}
        />
      )}

      <PanelSelectionBar
        count={selected.size}
        label={isTr ? 'yorum seçildi' : 'reviews selected'}
        ariaLabel={isTr ? 'Toplu yanıt' : 'Bulk reply'}
        onClear={() => setSelected(new Set())}
        clearLabel={isTr ? 'Seçimi temizle' : 'Clear selection'}
        countLocale={isTr ? 'tr-TR' : 'en-US'}
        actions={[
          {
            key: 'bulk-draft',
            label: isTr ? 'AI taslaklarını yaz' : 'Write AI drafts',
            variant: 'primary',
            onClick: () => setBulkIds(Array.from(selected)),
          },
        ]}
      />

      {bulkIds && (
        <BulkReplyDialog
          restaurantId={restaurantId}
          locale={locale}
          reviewIds={bulkIds}
          resumeJobId={bulkIds.length === 0 ? resumeJobId : null}
          onClose={() => {
            setBulkIds(null);
            void load({ force: true }).then((page) => setResumeJobId(page?.summary.activeJobId ?? null));
            refreshOtherFilters();
          }}
          onFinished={() => {
            setSelected(new Set());
            setStatsKey((k) => k + 1);
          }}
        />
      )}

      {autoOpen && (
        <AutoReplyDialog
          restaurantId={restaurantId}
          locale={locale}
          canWrite={canWrite}
          onClose={() => setAutoOpen(false)}
          onSaved={(state) => {
            setAutoOverride({ enabled: state.enabled, scope: state.scope, since: state.since });
            setSyncNotice(
              state.enabled
                ? isTr
                  ? 'Otomatik yanıt açık. Bundan sonra gelen yorumlar yanıtlanacak.'
                  : 'Auto-reply is on. Reviews that arrive from now on will be answered.'
                : isTr
                  ? 'Otomatik yanıt kapatıldı.'
                  : 'Auto-reply is off.',
            );
          }}
        />
      )}

      {settingsOpen && (
        <ReplySettingsDialog
          restaurantId={restaurantId}
          locale={locale}
          canWrite={canWrite}
          onClose={() => setSettingsOpen(false)}
          onSaved={() => setSyncNotice(isTr ? 'Yanıt ayarları kaydedildi.' : 'Reply settings saved.')}
        />
      )}
    </div>
  );
}
