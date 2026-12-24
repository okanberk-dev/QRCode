'use client';

import { useId, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { send } from '@/app/mesai/_lib/send';
import { countDays } from '@/lib/period-window';
import { REQUEST_LIMITS } from '@/lib/staff-request-rules';
import { rangeWords } from '@/lib/staff-words';
import { staffCopy, staffError } from '../_lib/copy';
import RangeCalendar, { type DayRange } from './RangeCalendar';
import Sheet from './Sheet';

type Kind = 'leave' | 'sick';

/** Days off or sick days: the days, a note if there is something to say, one button. */
export default function AskLeave({
  locale,
  today,
  from,
  leaveDays,
  sickDays,
  onClose,
}: {
  locale: 'tr' | 'en';
  today: string;
  from: string | null;
  leaveDays: { min: string; max: string };
  sickDays: { min: string; max: string };
  onClose: () => void;
}) {
  const t = staffCopy(locale);
  const router = useRouter();
  const noteId = useId();
  const [kind, setKind] = useState<Kind>('leave');
  const [range, setRange] = useState<DayRange | null>(from ? { from, to: from } : null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const days = kind === 'leave' ? leaveDays : sickDays;

  function choose(next: Kind) {
    setKind(next);
    const allowed = next === 'leave' ? leaveDays : sickDays;
    if (range && range.from < allowed.min) setRange(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!range) return setError(t.ask.pick);
    setBusy(true);
    setError(null);
    const res = await send('/personel/api/requests', { kind, ...range, shiftId: null, start: null, end: null, note: note.trim() || null });
    setBusy(false);
    if (!res.ok) return setError(staffError(t, res.code, res.data));
    setSent(true);
    router.refresh();
  }

  return (
    <Sheet title={sent ? t.ask.sent : t.ask.title} closeLabel={t.close} onClose={onClose}>
      {sent ? (
        <SentNote lead={`${rangeWords(range!, locale)}. ${t.ask.sentLead}`} close={t.close} onClose={onClose} />
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <div className="sp-switch" role="group" aria-label={t.ask.title}>
            {(['leave', 'sick'] as const).map((option) => (
              <button key={option} type="button" aria-pressed={kind === option} onClick={() => choose(option)}>
                {t.ask.kinds[option]}
              </button>
            ))}
          </div>
          <RangeCalendar
            locale={locale}
            today={today}
            {...days}
            value={range}
            onChange={(next) => {
              setRange(next);
              setError(null);
            }}
            labels={{ previous: t.ask.previous, next: t.ask.next }}
          />
          <p className="text-[16px] font-medium" aria-live="polite">
            {range ? `${rangeWords(range, locale)}${range.from === range.to ? '' : `, ${t.ask.days(countDays(range.from, range.to))}`}` : <span className="sp-quiet !text-[15px] font-normal">{t.ask.pick}</span>}
          </p>
          <div>
            <label htmlFor={noteId} className="mb-1.5 block text-[14px] font-medium">
              {t.ask.note}
            </label>
            <textarea id={noteId} className="sp-field" rows={2} maxLength={REQUEST_LIMITS.noteMax} value={note} onChange={(event) => setNote(event.target.value)} />
            {kind === 'sick' && <p className="mt-1.5 text-[13px] text-[var(--ms-muted)]">{t.ask.noteSick}</p>}
          </div>
          {error && (
            <p className="ms-alert" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="ms-button !min-h-[58px] !text-[17px]" data-kind="plain" disabled={busy}>
            {busy ? t.sending : t.ask.send}
          </button>
        </form>
      )}
    </Sheet>
  );
}

/** "Gönderildi": what was sent and what happens next. */
export function SentNote({ lead, close, onClose }: { lead: string; close: string; onClose: () => void }) {
  return (
    <div role="status">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-[var(--ms-lime)]">
        <Check size={26} aria-hidden="true" />
      </span>
      <p className="mt-4 text-[16px] leading-[1.5]">{lead}</p>
      <button type="button" className="ms-button mt-5 !min-h-[56px] !text-[17px]" data-kind="plain" onClick={onClose} autoFocus>
        {close}
      </button>
    </div>
  );
}
