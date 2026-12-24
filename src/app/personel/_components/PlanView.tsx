'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react';
import type { PlanDay, PlanWeek } from '@/lib/staff-panel-view';
import type { RequestView } from '@/lib/staff-request-rules';
import { rangeWords } from '@/lib/staff-words';
import { staffCopy, type StaffCopy } from '../_lib/copy';
import AskLeave from './AskLeave';
import RequestList from './RequestList';
import Sheet from './Sheet';

interface Props {
  locale: 'tr' | 'en';
  weeks: PlanWeek[];
  requests: RequestView[];
  today: string;
  canAsk: boolean;
  leaveDays: { min: string; max: string };
  sickDays: { min: string; max: string };
  page: number;
  lastPage: number;
}

export default function PlanView({ locale, weeks, requests, today, canAsk, leaveDays, sickDays, page, lastPage }: Props) {
  const t = staffCopy(locale);
  /** The day a request starts with; 'any' = opened with the button. */
  const [asking, setAsking] = useState<string | null>(null);
  const [day, setDay] = useState<PlanDay | null>(null);
  const closeDay = useCallback(() => setDay(null), []);
  const closeAsk = useCallback(() => setAsking(null), []);

  return (
    <>
      <div className="flex items-center justify-between gap-3 px-1 pb-4 pt-2">
        <h1 className="sp-title">{t.plan.title}</h1>
        {canAsk && (
          <button type="button" className="sp-pill -my-1" data-strong onClick={() => setAsking('any')}>
            <CalendarPlus size={17} aria-hidden="true" />
            {t.plan.ask}
          </button>
        )}
      </div>

      <div className="grid gap-3 min-[900px]:grid-cols-2 min-[900px]:items-start">
        {weeks.map((week, i) => (
          <section key={week.from} className="sp-card !px-2 !pb-2 !pt-4">
            <div className="flex items-baseline justify-between gap-3 px-3 pb-2">
              <h2 className="sp-label">{page === 0 ? (i === 0 ? t.plan.thisWeek : t.plan.nextWeek) : rangeWords(week, locale)}</h2>
              <p className="text-[14px] text-[var(--ms-muted)]">{week.planned ? t.plan.planned(week.planned) : null}</p>
            </div>
            <ul>
              {week.days.map((item) => (
                <li key={item.day}>
                  <PlanRow t={t} day={item} onOpen={() => setDay(item)} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <nav className="mt-4 flex justify-between gap-3" aria-label={t.plan.title}>
        {page > 0 ? (
          <Link href={page === 1 ? '/personel/plan' : `/personel/plan?sayfa=${page - 1}`} className="sp-pill" data-on-canvas>
            <ChevronLeft size={17} aria-hidden="true" />
            {t.plan.earlier}
          </Link>
        ) : (
          <span />
        )}
        {page < lastPage && (
          <Link href={`/personel/plan?sayfa=${page + 1}`} className="sp-pill" data-on-canvas>
            {t.plan.later}
            <ChevronRight size={17} aria-hidden="true" />
          </Link>
        )}
      </nav>

      {requests.length > 0 && <RequestList locale={locale} requests={requests} />}

      {day && (
        <Sheet title={`${day.long}, ${day.date}`} closeLabel={t.close} onClose={closeDay}>
          <PlanDetail
            t={t}
            day={day}
            onAsk={() => {
              setAsking(day.day);
              setDay(null);
            }}
          />
        </Sheet>
      )}
      {asking && <AskLeave locale={locale} today={today} from={asking === 'any' ? null : asking} leaveDays={leaveDays} sickDays={sickDays} onClose={closeAsk} />}
    </>
  );
}

const awayWord = (t: StaffCopy, day: PlanDay): string => (day.away ? t.plan[day.away] : t.plan.free);

function PlanRow({ t, day, onOpen }: { t: StaffCopy; day: PlanDay; onOpen: () => void }) {
  const chip = day.asked ? { tone: undefined, text: t.plan.asked } : day.changed ? { tone: 'new', text: t.plan.changed } : null;
  const body = (
    <>
      <span className="sp-day-name">
        {day.short}
        <b>{day.number}</b>
      </span>
      <span className="min-w-0">
        <span className="sp-hours block" data-free={day.hours === null || undefined}>
          {day.hours ?? awayWord(t, day)}
        </span>
        {(day.changed || (day.overnight && !day.past)) && (
          <span className="block truncate text-[clamp(12px,3.6vw,13px)] text-[var(--ms-muted)]">{day.changed ? t.plan.usual(day.changed.usual) : t.plan.overnight}</span>
        )}
      </span>
      {chip ? (
        <span className="sp-chip" data-tone={chip.tone}>
          {chip.text}
        </span>
      ) : (
        <span className="sp-place-of-day" aria-hidden="true">
          {day.place && <span style={{ left: `${day.place.left}%`, width: `${day.place.width}%` }} />}
        </span>
      )}
    </>
  );
  // A day with nothing behind it is not a button.
  if (day.past || (!day.canAsk && !day.changed && !day.asked && !day.overnight)) {
    return (
      <div className="sp-day" data-today={day.today || undefined} data-past={day.past || undefined}>
        {body}
      </div>
    );
  }
  return (
    <button type="button" className="sp-day" data-today={day.today || undefined} onClick={onOpen}>
      {body}
    </button>
  );
}

function PlanDetail({ t, day, onAsk }: { t: StaffCopy; day: PlanDay; onAsk: () => void }) {
  return (
    <>
      <div>
        <p className="text-[30px] font-semibold leading-[1.1] tracking-[-0.03em] [font-variant-numeric:tabular-nums]">{day.hours ?? awayWord(t, day)}</p>
        <p className="sp-quiet mt-1.5">
          {[day.overnight ? t.plan.overnight : null, day.changed ? t.plan.usual(day.changed.usual) : null].filter(Boolean).join(', ')}
        </p>
        {day.asked && <p className="sp-quiet mt-1.5">{t.plan.askedNote}</p>}
      </div>
      {day.canAsk && (
        <button type="button" className="ms-button !min-h-[56px] !text-[17px]" data-kind="plain" onClick={onAsk}>
          {t.plan.askDay}
        </button>
      )}
    </>
  );
}
