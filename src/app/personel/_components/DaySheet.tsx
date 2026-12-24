'use client';

import { useId, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { send } from '@/app/mesai/_lib/send';
import { clockText, parseClock } from '@/lib/attendance';
import { REQUEST_LIMITS } from '@/lib/staff-request-rules';
import type { HoursDay, StayView } from '@/lib/staff-panel-view';
import { staffCopy, staffError, type StaffCopy } from '../_lib/copy';
import { SentNote } from './AskLeave';
import Sheet from './Sheet';

const DAY = 24 * 60;

/** A minute of the working day as the clock shows it (26:00 → 02:00). */
const onClock = (minute: number): string => clockText(((minute % DAY) + DAY) % DAY);

/** "02:10" typed for a stay that began at 01:50 of the next day stays on that day. */
function nearTo(base: number, typed: number): number {
  return Math.floor(base / DAY) * DAY + typed;
}

export default function DaySheet({ locale, day, form, onClose }: { locale: 'tr' | 'en'; day: HoursDay; form: boolean; onClose: () => void }) {
  const t = staffCopy(locale);
  const [writing, setWriting] = useState(form && day.canAsk);
  const [sent, setSent] = useState<string | null>(null);

  return (
    <Sheet title={`${day.long}, ${day.date}`} closeLabel={t.close} onClose={onClose}>
      {sent ? (
        <SentNote lead={`${sent}. ${t.day.sentLead}`} close={t.close} onClose={onClose} />
      ) : writing ? (
        <TimeForm t={t} day={day} onSent={setSent} />
      ) : (
        <Details t={t} day={day} onWrong={() => setWriting(true)} />
      )}
    </Sheet>
  );
}

function Details({ t, day, onWrong }: { t: StaffCopy; day: HoursDay; onWrong: () => void }) {
  const asked = day.asked && `${onClock(day.asked.start)} – ${day.asked.end === null ? '…' : onClock(day.asked.end)}`;
  return (
    <>
      <dl className="sp-list">
        {day.stays.map((stay) => (
          <div key={stay.id} className="py-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="sp-quiet">{t.day.stay}</dt>
              <dd className="ms-time !text-[20px]">{`${stay.in} – ${stay.out ?? '…'}`}</dd>
            </div>
            {!stay.out && !stay.open && <p className="mt-1 text-right text-[14px] text-[var(--ms-red)]">{t.hours.noOut}</p>}
            {stay.corrected && <p className="mt-1 text-[14px] leading-[1.45] text-[var(--ms-muted)]">{stay.corrected.was ? t.day.correctedFrom(stay.corrected.was) : t.day.added}</p>}
            {stay.note && (
              <p className="mt-1 text-[14px] leading-[1.45] text-[var(--ms-muted)]">
                {t.day.note}: {stay.note}
              </p>
            )}
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-3 py-2.5">
          <dt className="sp-quiet">{t.day.plan}</dt>
          <dd className="text-[16px] font-medium">{day.plan ?? t.day.noPlan}</dd>
        </div>
      </dl>
      {day.asked?.status === 'open' && <p className="rounded-[18px] bg-[var(--ms-lime-soft)] px-4 py-3 text-[15px] leading-[1.45]">{t.day.waiting(asked!)}</p>}
      {day.asked?.status === 'declined' && <p className="text-[15px] text-[var(--ms-muted)]">{t.day.declined}</p>}
      {day.canAsk && (
        <button type="button" className="ms-button !min-h-[56px] !text-[17px]" data-kind="plain" onClick={onWrong}>
          {day.stays.length > 0 ? t.day.wrong : t.day.missing}
        </button>
      )}
    </>
  );
}

function TimeForm({ t, day, onSent }: { t: StaffCopy; day: HoursDay; onSent: (hours: string) => void }) {
  const router = useRouter();
  const id = useId();
  // The one with something missing first: that is why most people come here.
  const [stay, setStay] = useState<StayView | null>(day.stays.find((item) => !item.out && !item.open) ?? day.stays[0] ?? null);
  const base = { start: stay?.start ?? day.planStart ?? 9 * 60, end: stay?.end ?? day.planEnd ?? 18 * 60 };
  const [start, setStart] = useState(onClock(base.start));
  const [end, setEnd] = useState(onClock(base.end));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stillIn = stay?.open === true;

  const typedStart = parseClock(start);
  const typedEnd = parseClock(end);
  const from = typedStart === null ? null : nearTo(base.start, typedStart);
  const to = stillIn || typedEnd === null || typedStart === null || from === null ? null : from - typedStart + typedEnd + (typedEnd <= typedStart ? DAY : 0);

  function choose(next: StayView) {
    setStay(next);
    setStart(onClock(next.start));
    setEnd(onClock(next.end ?? day.planEnd ?? next.start + 8 * 60));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (from === null || (!stillIn && to === null)) return setError(t.errors.BAD_TIMES);
    setBusy(true);
    setError(null);
    const res = await send('/personel/api/requests', { kind: 'time', from: day.day, to: day.day, shiftId: stay?.id ?? null, start: from, end: to, note: note.trim() || null });
    setBusy(false);
    if (!res.ok) return setError(staffError(t, res.code, res.data));
    router.refresh();
    onSent(`${onClock(from)} – ${to === null ? '…' : onClock(to)}`);
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      {day.stays.length > 1 && (
        <div>
          <p className="mb-1.5 text-[14px] font-medium">{t.day.which}</p>
          <div className="sp-switch !grid-flow-row !rounded-[22px] sm:!grid-flow-col">
            {day.stays.map((item) => (
              <button key={item.id} type="button" className="ms-time" aria-pressed={stay?.id === item.id} onClick={() => choose(item)}>
                {`${item.in} – ${item.out ?? '…'}`}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className={stillIn ? '' : 'grid grid-cols-2 gap-3'}>
        <label className="grid gap-1.5 text-[14px] font-medium">
          {t.day.in}
          <input type="time" className="sp-field sp-time" value={start} onChange={(event) => setStart(event.target.value)} required />
        </label>
        {!stillIn && (
          <label className="grid gap-1.5 text-[14px] font-medium">
            <span className="flex justify-between">
              {t.day.out}
              {to !== null && to >= DAY && <span className="font-normal text-[var(--ms-muted)]">{t.day.nextDay}</span>}
            </span>
            <input type="time" className="sp-field sp-time" value={end} onChange={(event) => setEnd(event.target.value)} required />
          </label>
        )}
      </div>
      {stillIn && <p className="sp-quiet">{t.day.stillIn}</p>}
      <div>
        <label htmlFor={id} className="mb-1.5 block text-[14px] font-medium">
          {t.day.reason}
        </label>
        <textarea id={id} className="sp-field" rows={2} maxLength={REQUEST_LIMITS.noteMax} value={note} onChange={(event) => setNote(event.target.value)} />
      </div>
      {error && (
        <p className="ms-alert" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="ms-button !min-h-[58px] !text-[17px]" data-kind="plain" disabled={busy}>
        {busy ? t.sending : t.day.send}
      </button>
    </form>
  );
}
