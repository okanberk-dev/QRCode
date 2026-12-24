'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { durationText } from '@/lib/attendance';
import type { HoursDay, HoursView } from '@/lib/staff-panel-view';
import { rangeWords } from '@/lib/staff-words';
import { staffCopy, type StaffCopy } from '../_lib/copy';
import DaySheet from './DaySheet';
import { dayNote } from './WeekCard';

interface Props {
  locale: 'tr' | 'en';
  view: HoursView;
  /** "Aralık 2026". */
  month: string;
  current: boolean;
  /** A day of the month before and after, when there is something. */
  earlier: string | null;
  later: string | null;
  openDay: string | null;
  correct: boolean;
}

export default function HoursList({ locale, view, month, current, earlier, later, openDay, correct }: Props) {
  const t = staffCopy(locale);
  const [open, setOpen] = useState<{ day: string; form: boolean } | null>(openDay ? { day: openDay, form: correct } : null);
  const close = useCallback(() => setOpen(null), []);
  const day = open && view.weeks.flatMap((week) => week.days).find((item) => item.day === open.day);
  const facts = [
    view.lateCount > 0 ? t.hours.late(view.lateCount) : null,
    view.leaveCount > 0 ? t.hours.leave(view.leaveCount) : null,
    view.missingOut > 0 ? t.hours.missing(view.missingOut) : null,
  ].filter((fact) => fact !== null);

  return (
    <>
      <h1 className="sp-title px-1 pb-4 pt-2">{t.hours.title}</h1>
      <div className="min-[900px]:grid min-[900px]:grid-cols-[320px_minmax(0,1fr)] min-[900px]:items-start min-[900px]:gap-6">
        <section className="sp-card min-[900px]:sticky min-[900px]:top-6">
          <div className="-mx-2 -mt-2 flex items-center justify-between">
            <MonthLink day={earlier} label={t.hours.previous} Icon={ChevronLeft} />
            <p className="text-[16px] font-semibold">{month}</p>
            <MonthLink day={later} label={t.hours.next} Icon={ChevronRight} />
          </div>
          <p className="mt-5 text-[44px] font-semibold leading-none tracking-[-0.045em] [font-variant-numeric:tabular-nums]">{view.total}</p>
          <p className="sp-quiet mt-2">{current ? t.hours.total : t.hours.totalOf(month)}</p>
          <p className="mt-4 border-t border-[var(--ms-line)] pt-3 text-[15px] leading-[1.5]">
            {t.hours.days(view.workedDays)}
            {facts.length > 0 && <span className="text-[var(--ms-muted)]">{`, ${facts.join(', ')}`}</span>}
          </p>
          <p className="mt-1 text-[13px] leading-[1.45] text-[var(--ms-muted)]">{t.hours.explain}</p>
        </section>

        <div className="mt-3 grid gap-3 min-[900px]:mt-0">
          {view.weeks.length === 0 && (
            <section className="sp-card">
              <h2 className="sp-label">{t.hours.empty}</h2>
              <p className="sp-quiet mt-1">{t.hours.emptyLead}</p>
            </section>
          )}
          {view.weeks.map((week) => (
            <section key={week.from} className="sp-card !px-2 !pb-2 !pt-4">
              <div className="flex items-baseline justify-between gap-3 px-3 pb-1.5">
                <h2 className="sp-label">{rangeWords(week, locale)}</h2>
                <p className="ms-time">{week.total}</p>
              </div>
              <ul>
                {week.days.map((item) => (
                  <li key={item.day}>
                    <DayRow t={t} locale={locale} day={item} onOpen={() => setOpen({ day: item.day, form: false })} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
      {day && <DaySheet locale={locale} day={day} form={open!.form} onClose={close} />}
    </>
  );
}

function MonthLink({ day, label, Icon }: { day: string | null; label: string; Icon: typeof ChevronLeft }) {
  if (!day) return <span className="h-11 w-11" />;
  return (
    <Link href={`/personel/saatler?ay=${day}`} className="sp-round" aria-label={label} scroll={false}>
      <Icon size={18} aria-hidden="true" />
    </Link>
  );
}

function DayRow({ t, locale, day, onOpen }: { t: StaffCopy; locale: 'tr' | 'en'; day: HoursDay; onOpen: () => void }) {
  const note = dayNote(t, day);
  const under =
    day.asked?.status === 'open'
      ? t.hours.asked
      : day.corrected
        ? t.hours.corrected
        : day.late > 0
          ? t.hours.lateBy(durationText(day.late, locale))
          : day.early > 0
            ? t.hours.earlyBy(durationText(day.early, locale))
            : null;
  return (
    <button type="button" className="sp-day" data-today={day.today || undefined} onClick={onOpen}>
      <span className="sp-day-name">
        {day.short}
        <b>{day.number}</b>
      </span>
      <span className="min-w-0">
        <span className="ms-time sp-span block">{day.first ? `${day.first} – ${day.last ?? '…'}` : '–'}</span>
        {under && <span className="block text-[13px] text-[var(--ms-muted)]">{under}</span>}
      </span>
      <span className="ms-note whitespace-nowrap !text-[clamp(13px,3.8vw,15px)]" data-attention={note.attention || undefined}>
        {note.text}
      </span>
    </button>
  );
}
