'use client';

// Every person and every day of the report: the week with its times, the
// month as small squares. The same tables are printed (`print`), there
// without buttons. On a phone each person is a card with the days below.
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { durationText, weekdayOf } from '@/lib/attendance';
import type { PanelDay, PanelLocale, PanelPerson, ReportView } from '@/lib/attendance-panel';
import { COPY, dayLongText, daySummary, dayNumber, isAhead, leaveText, WEEKDAY_NAMES, weekdayShort } from './attendance-copy';
import { DayMark, markOf } from './day-mark';
import type { OpenDay } from './AttendanceClient';

interface GridProps {
  locale: PanelLocale;
  view: ReportView;
  onOpenDay: (open: OpenDay) => void;
  print?: boolean;
}

const RED = 'text-[#D92D20]';

/** What a day of the week table says. */
function WeekCell({ day, locale }: { day: PanelDay; locale: PanelLocale }): ReactNode {
  const t = COPY[locale];
  if (day.in) {
    const open = day.state === 'missing_out' ? <span className={RED}>{t.noOut}</span> : day.state === 'inside' ? t.insideNow : day.out;
    return (
      <>
        <span className={`block ${day.late > 0 ? RED : ''}`}>{day.in}</span>
        {day.late > 0 && <span className={`block text-[12px] ${RED}`}>{lateShort(day.late, locale)}</span>}
        <span className={`block ${day.early > 0 ? RED : ''}`}>{open}</span>
        {day.early > 0 && <span className={`block text-[12px] ${RED}`}>{earlyShort(day.early, locale)}</span>}
        {day.holiday && <span className="block text-[12px] text-[#737373]">{t.holiday}</span>}
      </>
    );
  }
  if (day.state === 'leave') return <span className="text-[#737373]">{leaveText(day.leave, locale)}</span>;
  if (day.state === 'absent') return <span className={RED}>{t.absent}</span>;
  if (day.state === 'late') return <span className={RED}>{t.lateNow}</span>;
  if (day.state === 'waiting' && day.plan) return <span className="text-[#737373]">{day.plan.text.slice(0, 5)}</span>;
  if (day.holiday) return <span className="text-[#737373]">{t.holiday}</span>;
  return <span className="text-[#C4C4C4]">–</span>;
}

const lateShort = (minutes: number, locale: PanelLocale) => `${durationText(minutes, locale)} ${locale === 'tr' ? 'geç' : 'late'}`;
const earlyShort = (minutes: number, locale: PanelLocale) => `${durationText(minutes, locale)} ${locale === 'tr' ? 'erken' : 'early'}`;

function cellLabel(person: PanelPerson, day: PanelDay, view: ReportView, locale: PanelLocale): string {
  return `${person.name}, ${dayLongText(day.day, locale)}: ${daySummary(day, view.today, locale) || '–'}`;
}

function PersonHead({ person, locale, print = false }: { person: PanelPerson; locale: PanelLocale; print?: boolean }) {
  const second = [person.title, person.archived ? COPY[locale].leftJob : null].filter(Boolean).join(', ');
  return (
    <>
      <span className={`${print ? 'block' : 'line-clamp-2'} break-words text-[14px] font-medium leading-[1.3] text-pn-ink`} title={person.name}>
        {person.name}
      </span>
      {second && <span className="block truncate text-[12px] font-normal text-[#737373]">{second}</span>}
    </>
  );
}

function Totals({ person, locale }: { person: PanelPerson; locale: PanelLocale }) {
  const t = COPY[locale];
  const { totals } = person;
  return (
    <>
      <span className={`block whitespace-nowrap text-[14px] tabular-nums ${totals.minutes > 0 ? 'font-medium text-pn-ink' : 'text-[#737373]'}`}>{durationText(totals.minutes, locale)}</span>
      {totals.overtimeMinutes > 0 && (
        <span className="block text-[12px] tabular-nums text-[#525252]">
          {locale === 'tr' ? `${durationText(totals.overtimeMinutes, 'tr')} fazla` : `${durationText(totals.overtimeMinutes, 'en')} over`}
        </span>
      )}
      {totals.lateCount > 0 && (
        <span className={`block text-[12px] tabular-nums ${RED}`}>
          {locale === 'tr' ? `${t.times(totals.lateCount)} geç` : `late ${t.times(totals.lateCount)}`}
        </span>
      )}
      {totals.earlyCount > 0 && (
        <span className={`block text-[12px] tabular-nums ${RED}`}>
          {locale === 'tr' ? `${t.times(totals.earlyCount)} erken` : `early ${t.times(totals.earlyCount)}`}
        </span>
      )}
    </>
  );
}

const NAME_CELL = 'pr-3 text-left align-top font-normal';
const STICKY = 'sticky left-0 z-[1] bg-white';

export function WeekTable({ locale, view, onOpenDay, print = false }: GridProps) {
  const t = COPY[locale];
  return (
    <table className={`w-full border-collapse text-[14px] leading-[1.35] tabular-nums ${print ? '' : 'min-w-[820px] table-fixed'}`}>
      {!print && (
        <colgroup>
          <col className="w-[180px]" />
          {view.days.map((day) => (
            <col key={day} />
          ))}
          <col className="w-[116px]" />
        </colgroup>
      )}
      <thead>
        <tr>
          <th scope="col" className={`${NAME_CELL} ${print ? '' : STICKY} pb-3 text-[13px] text-[#737373]`}>
            {t.person}
          </th>
          {view.days.map((day) => (
            <th key={day} scope="col" className={`px-2.5 pb-3 text-left text-[13px] font-normal ${day === view.today ? 'text-pn-ink' : 'text-[#737373]'}`}>
              <span className={day === view.today ? 'font-medium' : ''}>
                {weekdayShort(day, locale)} {dayNumber(day)}
              </span>
            </th>
          ))}
          <th scope="col" className="pb-3 pl-3 text-right text-[13px] font-normal text-[#737373]">
            {!isAhead(view) && t.total}
          </th>
        </tr>
      </thead>
      <tbody>
        {view.people.map((person) => (
          <tr key={person.id} className="border-t border-pn-line" style={print ? { breakInside: 'avoid' } : undefined}>
            <th scope="row" className={`${NAME_CELL} ${print ? 'w-[46mm]' : STICKY} py-2.5`}>
              <PersonHead person={person} locale={locale} print={print} />
            </th>
            {person.days.map((day) => (
              <td key={day.day} className="h-px py-1 align-top">
                {print ? (
                  <div className="px-2.5 py-1.5">
                    <WeekCell day={day} locale={locale} />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenDay({ staffId: person.id, day: day.day, add: false })}
                    aria-label={cellLabel(person, day, view, locale)}
                    className="flex h-full min-h-[52px] w-full flex-col justify-start rounded-[12px] px-2.5 py-1.5 text-left transition-colors hover:bg-pn-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pn-accent"
                  >
                    <WeekCell day={day} locale={locale} />
                  </button>
                )}
              </td>
            ))}
            <td className="py-2.5 pl-3 text-right align-top">
              {!isAhead(view) && <Totals person={person} locale={locale} />}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface Tip {
  x: number;
  y: number;
  name: string;
  day: string;
  text: string;
}

export function MonthTable({ locale, view, onOpenDay, print = false }: GridProps) {
  const t = COPY[locale];
  const wrap = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<Tip | null>(null);

  const show = (target: EventTarget) => {
    const cell = (target as Element).closest?.<HTMLElement>('button[data-row]');
    if (!cell || !wrap.current) return setTip(null);
    const person = view.people[Number(cell.dataset.row)];
    const day = person?.days[Number(cell.dataset.col)];
    if (!day) return;
    const box = wrap.current.getBoundingClientRect();
    const at = cell.getBoundingClientRect();
    setTip({
      // Kept inside the card at both ends.
      x: Math.min(box.width - 110, Math.max(110, at.left + at.width / 2 - box.left)),
      y: at.top - box.top,
      name: person.name,
      day: dayLongText(day.day, locale),
      text: daySummary(day, view.today, locale),
    });
  };

  // One Tab stop per person; the arrows walk through the days.
  const onKeyDown = (event: KeyboardEvent<HTMLTableElement>) => {
    const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[event.key];
    const cell = (event.target as Element).closest<HTMLElement>('button[data-row]');
    if (!step || !cell) return;
    event.preventDefault();
    event.currentTarget
      .querySelector<HTMLElement>(`button[data-row="${Number(cell.dataset.row) + step[0]}"][data-col="${Number(cell.dataset.col) + step[1]}"]`)
      ?.focus();
  };

  const table = (
    <table className="w-full table-fixed border-collapse tabular-nums" onKeyDown={print ? undefined : onKeyDown}>
      <colgroup>
        {/* 31 days have to fit beside the names on a small laptop too. */}
        <col className={print ? 'w-[38mm]' : 'w-[172px] @max-[900px]/month:w-[136px]'} />
        {view.days.map((day) => (
          <col key={day} />
        ))}
        <col className={print ? 'w-[26mm]' : 'w-[116px] @max-[900px]/month:w-[104px]'} />
      </colgroup>
      <thead>
        <tr>
          <th scope="col" className="pb-2 pr-3 text-left text-[13px] font-normal text-[#737373]">
            {t.person}
          </th>
          {view.days.map((day) => (
            <th
              key={day}
              scope="col"
              className={`pb-2 text-center text-[12px] ${day === view.today ? 'font-medium text-pn-ink' : 'font-normal text-[#737373]'}`}
            >
              <span aria-hidden="true">{dayNumber(day)}</span>
              <span className="sr-only">{dayLongText(day, locale)}</span>
            </th>
          ))}
          <th scope="col" className="pb-2 pl-3 text-right text-[13px] font-normal text-[#737373]">
            {!isAhead(view) && t.total}
          </th>
        </tr>
      </thead>
      <tbody>
        {view.people.map((person, row) => (
          <tr key={person.id} className={`border-t border-pn-line ${print ? '' : 'h-[58px]'}`} style={print ? { breakInside: 'avoid' } : undefined}>
            <th scope="row" className="py-2 pr-3 text-left font-normal">
              <PersonHead person={person} locale={locale} print={print} />
            </th>
            {person.days.map((day, col) => (
              <td key={day.day} className="p-0 text-center align-middle">
                {print ? (
                  <DayMark {...markOf(day)} className="align-middle" />
                ) : (
                  <button
                    type="button"
                    data-row={row}
                    data-col={col}
                    tabIndex={col === 0 ? 0 : -1}
                    onClick={() => onOpenDay({ staffId: person.id, day: day.day, add: false })}
                    aria-label={cellLabel(person, day, view, locale)}
                    className="flex h-11 w-full items-center justify-center rounded-[8px] transition-colors hover:bg-pn-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pn-accent"
                  >
                    <DayMark {...markOf(day)} />
                  </button>
                )}
              </td>
            ))}
            <td className="py-2 pl-3 text-right align-middle">
              {!isAhead(view) && <Totals person={person} locale={locale} />}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  if (print) return table;

  return (
    <div
      ref={wrap}
      className="relative @container/month"
      onPointerOver={(event) => event.pointerType === 'mouse' && show(event.target)}
      onPointerLeave={() => setTip(null)}
      onFocus={(event) => event.target.matches(':focus-visible') && show(event.target)}
      onBlur={() => setTip(null)}
    >
      {table}
      {tip && tip.text && (
        <div aria-hidden="true" className="pn-chart-tip pointer-events-none absolute z-30 w-max max-w-[220px] -translate-x-1/2 -translate-y-full" style={{ left: tip.x, top: tip.y - 2 }}>
          <p className="font-medium">{tip.name}</p>
          <p className="pn-chart-tip-muted">{tip.day}</p>
          <p className="mt-1 tabular-nums">{tip.text}</p>
        </div>
      )}
    </div>
  );
}

/** Phones: a card per person, the week in one row or the month as a small calendar. */
export function PersonCards({ locale, view, onOpenDay }: GridProps) {
  const lead = weekdayOf(view.from);
  return (
    <ul className="space-y-2.5">
      {view.people.map((person) => (
        <li key={person.id} className="bz-card p-4">
          <div className="flex items-start justify-between gap-4 px-1">
            <div className="min-w-0">
              <PersonHead person={person} locale={locale} />
            </div>
            {!isAhead(view) && (
              <div className="shrink-0 text-right">
                <Totals person={person} locale={locale} />
              </div>
            )}
          </div>
          <div className="mt-3 grid grid-cols-7">
            {WEEKDAY_NAMES[locale].map((weekday) => (
              <span key={weekday} aria-hidden="true" className="pb-1 text-center text-[12px] text-[#737373]">
                {weekday}
              </span>
            ))}
            {person.days.map((day, i) => (
              <button
                key={day.day}
                type="button"
                // The month begins under its own weekday.
                style={i === 0 && view.period === 'month' ? { gridColumnStart: lead + 1 } : undefined}
                onClick={() => onOpenDay({ staffId: person.id, day: day.day, add: false })}
                aria-label={cellLabel(person, day, view, locale)}
                className="flex h-11 items-center justify-center rounded-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pn-accent"
              >
                <DayMark {...markOf(day)} number={dayNumber(day.day)} />
              </button>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}
