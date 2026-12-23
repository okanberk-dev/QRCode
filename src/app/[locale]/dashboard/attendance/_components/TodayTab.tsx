'use client';

// "Bugün": who is here and who is missing, on one line per person
// (CLAUDE.md §68). The page asks for itself again every minute while it is
// looked at, so "now" and every status move on without a reload.
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, MoreHorizontal, UsersRound } from 'lucide-react';
import { EmptyState, PulseMenu, PulseMenuDivider, PulseMenuItem } from '@/components/ui';
import { clockText, type LeaveKind } from '@/lib/attendance';
import type { PanelLocale, TodayPerson, TodayView } from '@/lib/attendance-panel';
import type { OpenDay } from './AttendanceClient';
import { attendanceErrorText, attendanceRequest, serverAnswers } from './attendance-client';
import { COPY, statusText } from './attendance-copy';
import { linePercent, lineTicks, type LineAxis } from './day-line';
import { afterMenuCloses } from './setup-kit';

const REFRESH_MS = 60_000;

/** One grid for the hours and every person, so the lanes line up. */
const GRID = 'grid grid-cols-[minmax(0,1fr)_auto_44px] items-center gap-x-3 lg:grid-cols-[minmax(0,190px)_minmax(0,1fr)_minmax(0,156px)_44px] lg:gap-x-5';

const HATCH = 'repeating-linear-gradient(-45deg, #D92D20 0 1.5px, transparent 1.5px 5px)';

/** Asks the server again every minute and whenever the page is looked at again. */
function useLiveRefresh() {
  const router = useRouter();
  const last = useRef(0);
  useEffect(() => {
    let stopped = false;
    last.current = performance.now();
    const refresh = async () => {
      if (document.visibilityState !== 'visible') return;
      last.current = performance.now();
      // The page stays open all day: a short outage must not take it (or an open dialog) away.
      if ((await serverAnswers()) && !stopped) router.refresh();
    };
    const timer = window.setInterval(() => void refresh(), REFRESH_MS);
    const onShow = () => {
      if (performance.now() - last.current > 5_000) void refresh();
    };
    document.addEventListener('visibilitychange', onShow);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [router]);
}

interface Props {
  locale: PanelLocale;
  restaurantId: string;
  view: TodayView;
  /** Everyone on the list, also who is not due today. */
  staffCount: number;
  onOpenDay: (open: OpenDay) => void;
  onAddStaff: () => void;
  onError: (text: string | null) => void;
}

export default function TodayTab({ locale, restaurantId, view, staffCount, onOpenDay, onAddStaff, onError }: Props) {
  const t = COPY[locale];
  const router = useRouter();
  // The row stays dimmed until the new state is on the page, not only until it is saved.
  const [saving, setSaving] = useState<string | null>(null);
  const [touched, setTouched] = useState<string | null>(null);
  const [refreshing, startRefresh] = useTransition();
  useLiveRefresh();

  if (staffCount === 0) {
    return (
      <div className="bz-card p-5 sm:p-6">
        <EmptyState
          icon={<UsersRound size={22} />}
          title={t.noStaff}
          body={t.noStaffBody}
          action={
            <button type="button" className="bz-btn" onClick={onAddStaff}>
              {t.addStaff}
            </button>
          }
        />
      </div>
    );
  }

  const markLeave = async (person: TodayPerson, kind: LeaveKind | null) => {
    if (saving === person.id) return;
    setSaving(person.id);
    setTouched(person.id);
    onError(null);
    try {
      await attendanceRequest(restaurantId, 'leave', {
        method: 'POST',
        body: { staffIds: [person.id], from: person.day.day, to: person.day.day, kind },
      });
      startRefresh(() => router.refresh());
    } catch (err) {
      onError(attendanceErrorText(err, locale));
    } finally {
      setSaving(null);
    }
  };

  const { counts } = view;
  const allOff = view.people.every((p) => (p.group === 'off' && !p.day.joined && !p.day.paused) || p.group === 'leave');
  const figures = [
    ...(counts.late > 0 ? [{ key: 'late', text: t.running(counts.late), alert: true }] : []),
    ...(counts.waiting > 0 ? [{ key: 'waiting', text: t.waiting(counts.waiting), alert: false }] : []),
    ...(counts.left > 0 ? [{ key: 'left', text: t.left(counts.left), alert: false }] : []),
  ];
  const drawsLine = !allOff;
  // Only what the lines above show: on a closed day nothing is planned and nobody is late.
  const legend = [
    { text: t.legendPlan, mark: 'h-3 bg-[var(--pn-share-track,#ECECEC)]', drawn: view.people.some((p) => p.plan) },
    { text: t.legendReal, mark: 'h-[7px] bg-pn-accent', drawn: view.people.some((p) => p.bars.length > 0) },
    { text: t.legendLate, mark: 'h-[7px]', background: HATCH, drawn: view.people.some((p) => stripesUntil(p, view.now) !== null) },
  ].filter((item) => item.drawn);

  return (
    <section className="bz-card px-4 pb-4 pt-5 sm:p-6" aria-labelledby="attendance-now">
      <header className="flex flex-col gap-x-10 gap-y-3 max-sm:px-1 sm:flex-row sm:items-end">
        {allOff ? (
          <div>
            <h2 id="attendance-now" className="text-[26px] font-medium leading-[1.2] tracking-[-0.02em] text-pn-ink sm:text-[30px]">
              {view.holiday ? t.holidayToday : t.allOff}
            </h2>
            <p className="mt-2 max-w-xl text-[14px] leading-[1.55] text-[#737373]">{t.allOffBody}</p>
          </div>
        ) : counts.inside === 0 ? (
          <h2 id="attendance-now" className="text-[30px] font-medium leading-[1.15] tracking-[-0.02em] text-pn-ink sm:text-[36px]">
            {t.nobodyInside}
          </h2>
        ) : (
          <h2 id="attendance-now" className="flex items-baseline gap-2.5 text-pn-ink">
            <span className="pn-num text-[56px] leading-none sm:text-[64px]">{counts.inside}</span>
            <span className="text-[20px] font-medium tracking-[-0.01em] sm:text-[22px]">{t.inside(counts.inside)}</span>
          </h2>
        )}
        {figures.length > 0 && (
          <ul className="flex flex-wrap gap-x-6 gap-y-1 text-[15px] leading-[1.4] sm:pb-1.5">
            {figures.map((figure) => (
              <li key={figure.key} className={figure.alert ? 'font-medium text-[#D92D20]' : 'text-[#525252]'}>
                {figure.text}
              </li>
            ))}
          </ul>
        )}
      </header>

      {drawsLine && <Hours axis={view.axis} now={view.now} label={t.nowAt(clockText(view.now))} />}

      {view.people.length > 0 && (
        <ul aria-label={t.peopleToday} className={drawsLine ? '' : 'mt-5'}>
          {view.people.map((person) => (
            <PersonRow
              key={person.id}
              locale={locale}
              person={person}
              view={view}
              drawsLine={drawsLine}
              busy={saving === person.id || (refreshing && touched === person.id)}
              onOpen={(add) => onOpenDay({ staffId: person.id, day: person.day.day, add })}
              onLeave={(kind) => void markLeave(person, kind)}
            />
          ))}
        </ul>
      )}

      {drawsLine && (
        <div aria-hidden="true" className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[12px] text-[#737373] max-sm:px-1 lg:ml-[210px]">
          {legend.map(({ text, mark, background }) => (
            <span key={text} className="inline-flex items-center gap-2">
              <span className={`w-7 rounded-full ${mark}`} style={{ background }} />
              {text}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

/** The hours along the top with the time it is now; stays in sight in a long list. */
function Hours({ axis, now, label }: { axis: LineAxis; now: number; label: string }) {
  const at = linePercent(now, axis);
  return (
    <div className={`${GRID} mt-5 lg:sticky lg:top-0 lg:z-20 lg:-mx-1 lg:bg-white lg:px-1`}>
      {/* Which hours fit depends on the lane, not on the window: the menu beside it folds away. */}
      <div className="relative col-span-full h-9 @container/hours lg:col-span-1 lg:col-start-2">
        {lineTicks(axis, now).map((tick) => (
          <span
            key={tick.minute}
            aria-hidden="true"
            className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-[12px] tabular-nums text-[#737373] ${
              tick.narrow && !tick.hiddenNarrow ? '' : '@max-[540px]/hours:hidden'
            } ${tick.hidden ? '@[540px]/hours:hidden' : ''} ${tick.at < 2 ? 'max-lg:translate-x-0' : tick.at > 98 ? 'max-lg:-translate-x-full' : ''}`}
            style={{ left: `${tick.at}%` }}
          >
            {clockText(tick.minute)}
          </span>
        ))}
        <span
          className="absolute top-1/2 whitespace-nowrap rounded-full bg-pn-accent px-2 py-[3px] text-[12px] font-medium tabular-nums leading-[1.3] text-white"
          // Near the ends the pill slides inside the lane instead of over the edge.
          style={{ left: `${at}%`, transform: `translate(-${Math.min(100, Math.max(0, at < 8 ? at * 6.25 : at > 92 ? 50 + (at - 92) * 6.25 : 50))}%, -50%)` }}
        >
          <span className="sr-only">{label}</span>
          <span aria-hidden="true">{clockText(now)}</span>
        </span>
      </div>
    </div>
  );
}

function PersonRow({
  locale,
  person,
  view,
  drawsLine,
  busy,
  onOpen,
  onLeave,
}: {
  locale: PanelLocale;
  person: TodayPerson;
  view: TodayView;
  drawsLine: boolean;
  busy: boolean;
  onOpen: (add: boolean) => void;
  onLeave: (kind: LeaveKind | null) => void;
}) {
  const t = COPY[locale];
  const status = statusText(person, locale);
  // Nothing is expected from somebody who is off today, whatever their hours say.
  const hasLane = person.group !== 'leave' && (person.plan !== null || person.bars.length > 0);
  // The menu speaks about the shift the row shows; last night's is not "today".
  const { leave } = person.day;
  const isToday = person.day.day === view.day;
  return (
    <li
      aria-busy={busy || undefined}
      className={`${GRID} group relative border-t border-pn-line transition-[background-color,opacity] duration-200 lg:min-h-[60px] lg:hover:bg-pn-canvas ${busy ? 'opacity-50' : ''} ${drawsLine ? '' : 'first:border-t-0'}`}
    >
      <div className="min-w-0 max-lg:pl-1 max-lg:pt-3 lg:py-2.5">
        <button
          type="button"
          onClick={() => onOpen(false)}
          aria-label={`${t.openDay(person.name)}. ${status.main}${status.detail ? `, ${status.detail}` : ''}`}
          title={person.name}
          className="line-clamp-2 w-full break-words text-left text-[15px] font-medium leading-[1.35] text-pn-ink after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-[14px] focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-pn-accent"
        >
          {person.name}
        </button>
        {person.title && <p className="truncate text-[13px] leading-[1.35] text-[#737373]">{person.title}</p>}
      </div>

      <div
        className={`pointer-events-none max-lg:order-last max-lg:col-span-full max-lg:mx-1 lg:self-stretch ${
          drawsLine && hasLane ? 'max-lg:mb-3.5 max-lg:mt-2 max-lg:h-4' : 'max-lg:h-3'
        }`}
      >
        {drawsLine && <Lane person={person} axis={view.axis} now={view.now} visible={hasLane} />}
      </div>

      <div className="min-w-0 max-w-[52vw] text-right max-lg:pt-3 lg:max-w-none lg:py-2.5 lg:text-left">
        <p
          className={`truncate text-[14px] leading-[1.35] tabular-nums ${
            status.tone === 'alert' ? 'font-medium text-[#D92D20]' : status.tone === 'quiet' ? 'text-[#737373]' : 'text-pn-ink'
          }`}
        >
          {status.main}
        </p>
        {status.detail && (
          <p className={`text-[13px] leading-[1.35] tabular-nums ${status.detailAlert ? 'text-[#D92D20]' : 'text-[#737373]'}`}>{status.detail}</p>
        )}
      </div>

      <div className="relative z-10 max-lg:pt-2">
        <PulseMenu
          trigger={
            <button
              type="button"
              aria-busy={busy || undefined}
              aria-label={t.more(person.name)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#737373] transition-colors hover:bg-[#EDEDED] hover:text-pn-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent data-[state=open]:bg-[#EDEDED] data-[state=open]:text-pn-ink"
            >
              <MoreHorizontal size={18} aria-hidden="true" />
            </button>
          }
        >
          <PulseMenuItem icon={<Clock size={16} />} onSelect={() => afterMenuCloses(() => onOpen(true))}>
            {t.addTime}
          </PulseMenuItem>
          {(leave || person.bars.length === 0) && <PulseMenuDivider />}
          {leave ? (
            <PulseMenuItem onSelect={() => onLeave(null)}>{leave === 'sick' ? t.clearSick : t.clearLeave}</PulseMenuItem>
          ) : (
            // Somebody who came is not off today; half days are corrected by their times.
            person.bars.length === 0 && (
              <>
                <PulseMenuItem onSelect={() => onLeave('leave')}>{isToday ? t.offToday : t.offShift}</PulseMenuItem>
                <PulseMenuItem onSelect={() => onLeave('sick')}>{isToday ? t.sickToday : t.sickShift}</PulseMenuItem>
              </>
            )
          )}
        </PulseMenu>
      </div>
    </li>
  );
}

/** Where the red stripes end: planned to be here and not here until then. Null = none. */
function stripesUntil({ plan, bars, day, group }: TodayPerson, now: number): number | null {
  if (!plan) return null;
  const until = bars.length > 0 ? (day.late > 0 ? bars[0].start : null) : group === 'late' ? now : group === 'absent' ? plan.end : null;
  return until !== null && until > plan.start ? until : null;
}

/**
 * Pale band = planned, black = at work, red stripes = planned and not here.
 * Whoever is inside now ends in a lime cap on the "now" line. The status words
 * say the same, so the drawing is hidden from screen readers.
 */
function Lane({ person, axis, now, visible }: { person: TodayPerson; axis: LineAxis; now: number; visible: boolean }) {
  const at = (minute: number) => linePercent(minute, axis);
  const { plan, bars, group } = person;
  const lateUntil = stripesUntil(person, now);
  return (
    <div aria-hidden="true" className="relative h-full">
      {visible && plan && (
        <span
          className="absolute top-1/2 h-4 -translate-y-1/2 rounded-full bg-[var(--pn-share-track,#ECECEC)] transition-colors lg:h-5 lg:group-hover:bg-[#E2E2E2]"
          style={{ left: `${at(plan.start)}%`, width: `${at(plan.end) - at(plan.start)}%` }}
        />
      )}
      {visible && plan && lateUntil !== null && (
        <span
          className="absolute top-1/2 h-2 -translate-y-1/2 lg:h-2.5"
          style={{ left: `calc(${at(plan.start)}% + 3px)`, width: `max(2px, calc(${at(lateUntil) - at(plan.start)}% - 4px))`, background: HATCH }}
        />
      )}
      <span className={`absolute inset-y-0 w-px -translate-x-1/2 bg-pn-ink ${visible ? 'max-lg:-inset-y-1' : 'max-lg:hidden'}`} style={{ left: `${at(now)}%` }} />
      {visible &&
        bars.map((bar, i) => {
          // An old record without a way out is no stay we can draw: only its beginning.
          const open = bar.end === null;
          const inside = open && i === bars.length - 1 && group === 'inside';
          const end = inside ? now : bar.end;
          if (end === null) {
            return <span key={i} className="absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border-2 border-[#D92D20] bg-white" style={{ left: `${at(bar.start)}%` }} />;
          }
          return (
            <span
              key={i}
              className="absolute top-1/2 h-2 min-w-[10px] -translate-y-1/2 overflow-hidden rounded-full bg-pn-accent lg:h-2.5"
              style={{ right: `${100 - at(end)}%`, width: `${at(end) - at(bar.start)}%` }}
            >
              {inside && <span className="absolute inset-y-0 right-0 w-1.5 bg-pn-olive lg:w-2.5" />}
            </span>
          );
        })}
    </div>
  );
}
