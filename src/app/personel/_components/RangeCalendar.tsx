'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { shiftDayKey } from '@/lib/period-window';

export interface DayRange {
  from: string;
  to: string;
}

const inUtc = (day: string) => new Date(`${day}T00:00:00Z`);
const monthOf = (day: string) => day.slice(0, 7);

function shiftMonth(month: string, by: number): string {
  const [year, index] = month.split('-').map(Number);
  return new Date(Date.UTC(year, index - 1 + by, 1)).toISOString().slice(0, 7);
}

/** One tap = one day, a tap on a later day = everything in between, one more tap starts again. */
export function rangeAfterTap(value: DayRange | null, day: string): DayRange {
  if (value && value.from === value.to && day > value.from) return { from: value.from, to: day };
  return { from: day, to: day };
}

export default function RangeCalendar({
  locale,
  today,
  min,
  max,
  value,
  onChange,
  labels,
}: {
  locale: 'tr' | 'en';
  today: string;
  min: string;
  max: string;
  value: DayRange | null;
  onChange: (value: DayRange) => void;
  labels: { previous: string; next: string };
}) {
  const [month, setMonth] = useState(monthOf(value?.from ?? (today >= min ? today : min)));
  const language = locale === 'tr' ? 'tr-TR' : 'en-GB';
  const say = (day: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(language, { ...options, timeZone: 'UTC' }).format(inUtc(day));
  const first = `${month}-01`;
  const lead = (inUtc(first).getUTCDay() + 6) % 7;
  const count = inUtc(shiftDayKey(`${shiftMonth(month, 1)}-01`, -1)).getUTCDate();
  const days = Array.from({ length: count }, (_, i) => shiftDayKey(first, i));
  // Any Monday to Sunday gives the seven names.
  const names = Array.from({ length: 7 }, (_, i) => say(shiftDayKey('2026-12-21', i), { weekday: 'short' }));

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <button type="button" className="sp-round" onClick={() => setMonth(shiftMonth(month, -1))} disabled={month <= monthOf(min)} aria-label={labels.previous} style={{ visibility: month <= monthOf(min) ? 'hidden' : undefined }}>
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <p className="text-[16px] font-semibold" aria-live="polite">
          {say(first, { month: 'long', year: 'numeric' })}
        </p>
        <button type="button" className="sp-round" onClick={() => setMonth(shiftMonth(month, 1))} aria-label={labels.next} style={{ visibility: month >= monthOf(max) ? 'hidden' : undefined }}>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="sp-cal">
        {names.map((name) => (
          <span key={name} aria-hidden="true">
            {name}
          </span>
        ))}
        {days.map((day, i) => {
          const chosen = value !== null && day >= value.from && day <= value.to;
          return (
            <button
              key={day}
              type="button"
              style={i === 0 ? { gridColumnStart: lead + 1 } : undefined}
              disabled={day < min || day > max}
              aria-pressed={chosen}
              aria-label={say(day, { weekday: 'long', day: 'numeric', month: 'long' })}
              data-today={day === today || undefined}
              data-first={(chosen && day === value.from) || undefined}
              data-last={(chosen && day === value.to) || undefined}
              onClick={() => onChange(rangeAfterTap(value, day))}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}
