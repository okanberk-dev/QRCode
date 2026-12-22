'use client';

// Owner home "Son hareketler": what customers and the team did, newest first.
//
// The server renders the first list; `useRealtimeActivity` (SSE,
// /api/realtime/activity, CLAUDE.md §55) adds ratings the moment they come in.
// The connection badge shows only when it says something: "Canlı" while
// connected, a warning when a live connection dropped. When the first rating
// of a new business arrives the page refreshes so the overview cards appear.

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef } from 'react';
import { ArrowUpRight, MessageSquare, Reply, Settings, Sparkles } from 'lucide-react';
import { subDays } from 'date-fns';
import { RatingBadge } from '@/components/dashboard/feedbacks/RatingBadge';
import type { ActivityEvent, ActivityType } from '@/lib/activity-feed';
import { useRealtimeActivity, type RealtimeStatus } from '@/hooks/useRealtimeActivity';
import {
  formatClock,
  formatFullDateTimeInTimeZone,
  formatStampInTimeZone,
  isSameDayInTimeZone,
} from '@/lib/timezone';

const TYPE_ICON: Record<ActivityType, typeof MessageSquare> = {
  feedback: MessageSquare,
  reply: Reply,
  ai_draft: Sparkles,
  system: Settings,
};

/** "Bugün / Dün / Daha önce"; days are cut in the business's time zone (§46). */
function groupEventsByDay(events: ActivityEvent[], isTr: boolean) {
  const now = new Date();
  const yesterday = subDays(now, 1);
  const groups = [
    { key: 'today', label: isTr ? 'Bugün' : 'Today', events: [] as ActivityEvent[] },
    { key: 'yesterday', label: isTr ? 'Dün' : 'Yesterday', events: [] as ActivityEvent[] },
    { key: 'earlier', label: isTr ? 'Daha önce' : 'Earlier', events: [] as ActivityEvent[] },
  ];
  for (const ev of events) {
    if (isSameDayInTimeZone(ev.timestamp, now)) groups[0].events.push(ev);
    else if (isSameDayInTimeZone(ev.timestamp, yesterday)) groups[1].events.push(ev);
    else groups[2].events.push(ev);
  }
  return groups.filter((g) => g.events.length > 0);
}

const capitalise = (text: string, isTr: boolean) =>
  text ? text.charAt(0).toLocaleUpperCase(isTr ? 'tr-TR' : 'en-US') + text.slice(1) : text;

export interface ActivityFeedProps {
  /** Server-rendered first list; live ratings are added on top. */
  events: ActivityEvent[];
  /**
   * Businesses the feed covers; live pushes outside them are ignored. Key the
   * component by the same scope so a business switch also resets the list.
   */
  restaurantIds?: string[];
  /** The ↗ link; default the reviews page. */
  viewAllHref?: string;
  isTr?: boolean;
  className?: string;
}

function ConnectionBadge({ status, isTr }: { status: RealtimeStatus; isTr: boolean }) {
  if (status !== 'connected' && status !== 'reconnecting' && status !== 'offline') return null;
  const live = status === 'connected';
  const text = live
    ? isTr ? 'Canlı' : 'Live'
    : status === 'offline'
      ? isTr ? 'Çevrimdışı' : 'Offline'
      : isTr ? 'Bağlanıyor' : 'Connecting';
  const label = live
    ? isTr ? 'Canlı: yeni puanlar kendiliğinden eklenir' : 'Live: new ratings are added by themselves'
    : status === 'offline'
      ? isTr ? 'Canlı bağlantı koptu' : 'Live connection lost'
      : isTr ? 'Canlı bağlantı yeniden kuruluyor' : 'Reconnecting';
  return (
    <span role="status" aria-label={label} title={label} className="inline-flex items-center gap-1.5 text-[13px] text-[#737373]">
      {live ? (
        <span aria-hidden="true" className="bz-pulse-dot" />
      ) : (
        <span aria-hidden="true" className={`inline-block h-2 w-2 rounded-full ${status === 'offline' ? 'bg-[#D92D20]' : 'bg-[#D97706]'}`} />
      )}
      {text}
    </span>
  );
}

/** Phones list fewer: the rest is one tap away behind the ↗ button. */
const PHONE_ROWS = 5;

function ActivityRow({
  event,
  isNew,
  isTr,
  dated,
  index,
}: {
  event: ActivityEvent;
  isNew: boolean;
  isTr: boolean;
  dated: boolean;
  /** Position in the whole list, across the day groups. */
  index: number;
}) {
  const locale = isTr ? 'tr' : 'en';
  const Icon = TYPE_ICON[event.type];
  const unnamed = event.actor === (isTr ? 'İsimsiz' : 'Unnamed');
  // Most customers leave no name: then what happened is the headline, not
  // a column of "İsimsiz".
  const title = unnamed ? capitalise(event.action, isTr) : event.actor;
  const detail = event.quote
    ? event.quote
    : unnamed
      ? null
      : capitalise([event.action, event.type === 'reply' ? event.target : null].filter(Boolean).join(' '), isTr);
  const inner = (
    <>
      {event.rating ? (
        <RatingBadge rating={event.rating} isTr={isTr} />
      ) : (
        <span className="pn-row-icon !bg-[#F1F1F1] max-sm:!bg-white" aria-hidden="true">
          <Icon size={17} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[15px] font-medium text-pn-ink">{title}</span>
            {isNew && <span className="pn-new-dot" aria-hidden="true" />}
          </span>
          <time
            dateTime={event.timestamp.toISOString()}
            title={formatFullDateTimeInTimeZone(event.timestamp, locale)}
            className="shrink-0 text-[13px] text-[#737373]"
          >
            {dated ? formatStampInTimeZone(event.timestamp, locale) : formatClock(event.timestamp, locale)}
          </time>
        </span>
        {(detail || event.place) && (
          <span className="mt-0.5 flex items-baseline gap-3 text-[14px] leading-[1.45] text-[#525252]">
            {detail && <span className="line-clamp-2 min-w-0 flex-1">{detail}</span>}
            {event.place && (
              <span className={`shrink-0 text-[13px] text-[#737373] ${detail ? 'max-w-[40%] truncate' : 'min-w-0 truncate'}`}>
                {event.place}
              </span>
            )}
          </span>
        )}
      </span>
    </>
  );
  return (
    <li
      className={index >= PHONE_ROWS ? 'max-sm:hidden' : undefined}
      style={isNew ? { animation: 'activity-row-in 350ms cubic-bezier(0.4, 0, 0.2, 1)' } : undefined}
    >
      {event.href ? (
        <Link href={event.href} className="pn-list-row">
          {inner}
        </Link>
      ) : (
        <div className="pn-list-row">{inner}</div>
      )}
    </li>
  );
}

export function ActivityFeed({
  events: initialEvents,
  restaurantIds,
  isTr = true,
  viewAllHref = isTr ? '/tr/dashboard/feedbacks' : '/en/dashboard/feedbacks',
  className = '',
}: ActivityFeedProps) {
  const router = useRouter();
  const { events, status, newEventIds } = useRealtimeActivity({ initialEvents, restaurantIds, isTr });

  // The very first rating: refresh once so the page swaps its first-visit
  // card for the real numbers.
  const startedEmpty = useRef(initialEvents.length === 0);
  useEffect(() => {
    if (startedEmpty.current && events.length > 0) {
      startedEmpty.current = false;
      router.refresh();
    }
  }, [events.length, router]);

  const groups = useMemo(() => groupEventsByDay(events, isTr), [events, isTr]);
  const position = useMemo(() => new Map(events.map((e, i) => [e.id, i])), [events]);
  const newCount = newEventIds.size;

  return (
    <section className={`bz-card min-w-0 p-5 sm:p-6 ${className}`} aria-labelledby="home-activity" aria-busy={status === 'connecting'}>
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-h-[44px] items-start gap-3 pt-1">
          <h2 id="home-activity" className="pn-card-title text-pn-ink">
            {isTr ? 'Son hareketler' : 'Latest activity'}
          </h2>
          <span className="pt-1">
            <ConnectionBadge status={status} isTr={isTr} />
          </span>
        </div>
        {events.length > 0 && (
          <Link href={viewAllHref} className="pn-arrow-btn" aria-label={isTr ? 'Bütün yorumları aç' : 'Open all reviews'}>
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        )}
      </header>

      <p className="sr-only" role="status" aria-live="polite">
        {newCount > 0 ? (isTr ? `${newCount} yeni hareket` : `${newCount} new ${newCount === 1 ? 'event' : 'events'}`) : ''}
      </p>

      {groups.length === 0 ? (
        <p className="pt-1 text-[14px] leading-[1.55] text-[#737373]">
          {isTr
            ? 'Henüz puan yok. İlk puan geldiği anda, sayfayı yenilemeden burada görünür.'
            : 'No ratings yet. The first one shows up here the moment it arrives, without a reload.'}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {groups.map((group) => (
            <section
              key={group.key}
              aria-label={group.label}
              className={(position.get(group.events[0].id) ?? 0) >= PHONE_ROWS ? 'max-sm:hidden' : undefined}
            >
              <h3 className="mt-1 text-[13px] font-normal text-[#737373]">{group.label}</h3>
              <ol className="pn-list">
                {group.events.map((event) => (
                  <ActivityRow
                    key={event.id}
                    event={event}
                    isNew={newEventIds.has(event.id)}
                    isTr={isTr}
                    dated={group.key === 'earlier'}
                    index={position.get(event.id) ?? 0}
                  />
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}

export default ActivityFeed;
