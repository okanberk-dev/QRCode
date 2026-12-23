'use client';

// A month to tap days in: the closed days of the business, or one day of a
// form. The browser's own date field speaks the browser's language, does not
// show the weekday and takes a single day only.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { daysBetween, periodRange, weekdayOf } from '@/lib/attendance';
import type { PanelLocale } from '@/lib/attendance-panel';
import { shiftDayKey } from '@/lib/period-window';
import { chosenDayText, COPY, dayLongText, dayNumber, periodText, WEEKDAY_NAMES } from './attendance-copy';

interface Bounds {
  locale: PanelLocale;
  /** Days outside cannot be chosen. */
  min: string;
  max: string;
  today: string;
}

const STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
const ARROW =
  'inline-flex h-11 w-11 items-center justify-center rounded-full text-pn-ink transition-colors duration-200 hover:bg-[#EDEDED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent disabled:text-[#C4C4C4] disabled:hover:bg-transparent';

export function MonthCalendar({
  locale,
  min,
  max,
  today,
  startAt,
  isOn,
  isPale = () => false,
  onPick,
  label,
}: Bounds & {
  /** Opens on the month of this day. */
  startAt: string;
  isOn: (day: string) => boolean;
  /** Printed paler, but can be tapped: days that are closed anyway. */
  isPale?: (day: string) => boolean;
  onPick: (day: string) => void;
  label: string;
}) {
  const t = COPY[locale];
  // The day the arrow keys stand on; its month is the one shown.
  const [at, setAt] = useState(startAt);
  const { from, to } = periodRange('month', at);
  const days = daysBetween(from, to);
  const open = (day: string) => day >= min && day <= max;
  const stop = open(at) ? at : days.find(open);

  const grid = useRef<HTMLDivElement>(null);
  const walked = useRef(false);
  useEffect(() => {
    if (!walked.current) return;
    walked.current = false;
    grid.current?.querySelector<HTMLElement>(`[data-day="${at}"]`)?.focus();
  }, [at]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = STEP[event.key];
    const day = (event.target as HTMLElement).dataset.day;
    if (!step || !day) return;
    event.preventDefault();
    const next = shiftDayKey(day, step);
    if (!open(next)) return;
    walked.current = true;
    setAt(next);
  };

  return (
    <div role="group" aria-label={label}>
      <div className="flex items-center justify-between gap-3">
        <p aria-live="polite" className="text-[15px] font-medium text-pn-ink">
          {periodText({ period: 'month', from, to }, locale)}
        </p>
        <div className="-mr-2 flex">
          <button type="button" className={ARROW} aria-label={t.monthBefore} disabled={from <= min} onClick={() => setAt(shiftDayKey(from, -1))}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button type="button" className={ARROW} aria-label={t.monthAfter} disabled={to >= max} onClick={() => setAt(shiftDayKey(to, 1))}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div ref={grid} className="mt-1 grid grid-cols-7" onKeyDown={onKeyDown}>
        {WEEKDAY_NAMES[locale].map((weekday) => (
          <span key={weekday} aria-hidden="true" className="pb-1 text-center text-[12px] text-[#737373]">
            {weekday}
          </span>
        ))}
        {days.map((day, i) => {
          const on = isOn(day);
          return (
            <button
              key={day}
              type="button"
              data-day={day}
              aria-pressed={on}
              aria-label={dayLongText(day, locale)}
              disabled={!open(day)}
              tabIndex={day === stop ? 0 : -1}
              // The month begins under its own weekday.
              style={i === 0 ? { gridColumnStart: weekdayOf(day) + 1 } : undefined}
              onClick={() => {
                setAt(day);
                onPick(day);
              }}
              className="group flex h-11 items-center justify-center focus-visible:outline-none disabled:cursor-default"
            >
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-full border text-[14px] tabular-nums transition-colors duration-150 group-focus-visible:ring-2 group-focus-visible:ring-pn-accent group-focus-visible:ring-offset-2 group-disabled:text-[#C4C4C4] ${
                  on
                    ? 'border-transparent bg-pn-accent font-medium text-white'
                    : `${day === today ? 'border-[#BDBDBD]' : 'border-transparent'} ${isPale(day) ? 'text-[#8A8A8A]' : 'text-pn-ink'} group-enabled:group-hover:bg-[#EDEDED]`
                }`}
              >
                {dayNumber(day)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** One day of a form: the day in words, the month opens under it. */
export function DayField({
  label,
  hint,
  value,
  onChange,
  ...bounds
}: Bounds & { label: string; hint: string; value: string; onChange: (day: string) => void }) {
  const { locale, today } = bounds;
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <div>
      <p id={`${id}-label`} className="text-[14px] font-medium leading-[1.3] text-pn-ink">
        {label}
      </p>
      <p id={`${id}-hint`} className="mb-2 mt-0.5 text-[13px] leading-[1.45] text-[#737373]">
        {hint}
      </p>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-month`}
        aria-labelledby={`${id}-label ${id}-day`}
        aria-describedby={`${id}-hint`}
        onClick={() => setOpen(!open)}
        className="bz-input flex w-full items-center justify-between gap-3 text-left sm:max-w-[342px]"
      >
        <span id={`${id}-day`} className="min-w-0 truncate tabular-nums">
          {chosenDayText(value, today, locale)}
        </span>
        <ChevronDown size={16} aria-hidden="true" className={`shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      <div id={`${id}-month`} hidden={!open} className="mt-2 rounded-[18px] border border-pn-line p-4 sm:max-w-[342px] [&[hidden]]:hidden">
        {open && (
          <MonthCalendar
            {...bounds}
            startAt={value}
            isOn={(day) => day === value}
            onPick={(day) => {
              onChange(day);
              setOpen(false);
              button.current?.focus();
            }}
            label={label}
          />
        )}
      </div>
    </div>
  );
}
