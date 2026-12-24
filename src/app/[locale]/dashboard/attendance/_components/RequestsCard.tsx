'use client';

/**
 * What staff ask for (CLAUDE.md §69), above the day because it waits for the
 * owner: days off, sick days, a corrected time. Approving writes it, with
 * the same rules as when the owner types it.
 */
import { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, X } from 'lucide-react';
import { clockText, daysBetween } from '@/lib/attendance';
import type { PanelLocale } from '@/lib/attendance-panel';
import { REQUEST_LIMITS, type OpenRequestView } from '@/lib/staff-request-rules';
import { dayWords, rangeWords } from '@/lib/staff-words';
import { accessCopy } from './access-copy';
import { AttendanceRequestError, attendanceErrorText, attendanceRequest } from './attendance-client';
import { BusyButton } from './setup-kit';

/** Refusals after which what is on the screen is no longer true. */
const STALE = new Set(['ANSWERED', 'CHANGED', 'NOT_FOUND', 'STAFF_GONE']);

export default function RequestsCard({ locale, restaurantId, requests, onError }: { locale: PanelLocale; restaurantId: string; requests: readonly OpenRequestView[]; onError: (text: string | null) => void }) {
  const t = accessCopy(locale).requests;
  const router = useRouter();
  /** Answered here: the row says how until the page is read again. */
  const [answered, setAnswered] = useState<ReadonlyMap<string, 'approved' | 'declined'>>(new Map());
  const waiting = requests.filter((request) => !answered.has(request.id)).length;

  const decide = async (request: OpenRequestView, approve: boolean, answer: string | null): Promise<string | null> => {
    onError(null);
    try {
      await attendanceRequest(restaurantId, `requests/${request.id}`, { method: 'POST', body: { approve, answer, seen: request.recorded, lang: locale } });
      setAnswered((all) => new Map(all).set(request.id, approve ? 'approved' : 'declined'));
      // Long enough to be read, then the day below already knows it.
      window.setTimeout(() => router.refresh(), 1_200);
      return null;
    } catch (err) {
      const text = attendanceErrorText(err, locale);
      if (err instanceof AttendanceRequestError && STALE.has(err.code)) {
        onError(text);
        router.refresh();
        return null;
      }
      return text;
    }
  };

  return (
    <section id="istekler" className="bz-card scroll-mt-20 p-5 sm:p-6 lg:scroll-mt-4" aria-labelledby="att-requests">
      <h2 id="att-requests" className="pn-card-title text-pn-ink" aria-live="polite">
        {t.title(Math.max(1, waiting))}
      </h2>
      <ul className="pn-list mt-3">
        {requests.map((request) => (
          <Row key={request.id} locale={locale} request={request} answered={answered.get(request.id) ?? null} onDecide={(approve, answer) => decide(request, approve, answer)} />
        ))}
      </ul>
    </section>
  );
}

function times(at: { start: number | null; end: number | null }, noOut: string): string {
  return at.start === null ? '' : `${clockText(at.start)} – ${at.end === null ? noOut : clockText(at.end)}`;
}

function Row({
  locale,
  request,
  answered,
  onDecide,
}: {
  locale: PanelLocale;
  request: OpenRequestView;
  answered: 'approved' | 'declined' | null;
  /** What went wrong, or null. */
  onDecide: (approve: boolean, answer: string | null) => Promise<string | null>;
}) {
  const t = accessCopy(locale).requests;
  const id = useId();
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<'approve' | 'decline' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { kind, from, to, name, title, note, recorded } = request;
  const days = kind === 'time' ? 1 : daysBetween(from, to).length;

  const answer = async (approve: boolean) => {
    if (busy) return;
    setBusy(approve ? 'approve' : 'decline');
    setError(await onDecide(approve, approve ? null : reason.trim() || null));
    setBusy(null);
  };

  return (
    <li className="py-4 first:pt-2 last:pb-0">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-[260px]">
          <p className="text-[15px] font-medium leading-[1.4] text-pn-ink">
            {name}
            {title && <span className="font-normal text-[#666666]">, {title}</span>}
          </p>
          <p className="mt-0.5 text-[15px] leading-[1.45] text-pn-ink">
            {t.kind[kind]}, {kind === 'time' ? dayWords(from, locale, { weekday: true }) : rangeWords({ from, to }, locale)}
            {t.days(days) && <span className="text-[#666666]"> ({t.days(days)})</span>}
          </p>
          {kind === 'time' && (
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-[14px] tabular-nums">
              <dt className="text-[#666666]">{t.recorded}</dt>
              <dd className="text-[#525252]">{recorded ? times(recorded, t.noOut) : t.noRecord}</dd>
              <dt className="text-[#666666]">{t.wanted}</dt>
              <dd className="font-medium text-pn-ink">{times(request, t.noOut)}</dd>
            </dl>
          )}
          {note && <p className="mt-2 max-w-[60ch] break-words text-[14px] leading-[1.5] text-[#525252]">“{note}”</p>}
        </div>
        {answered ? (
          <p role="status" className={`flex min-h-[44px] items-center gap-2 text-[14px] font-medium ${answered === 'approved' ? 'text-[#1E7A33]' : 'text-[#525252]'}`}>
            {answered === 'approved' ? <Check size={17} aria-hidden="true" /> : <X size={17} aria-hidden="true" />}
            {t[answered]}
          </p>
        ) : (
          !refusing && (
            <div className="flex gap-2 max-sm:w-full">
              <button type="button" className="bz-btn max-sm:flex-1" disabled={busy !== null} onClick={() => setRefusing(true)}>
                {t.decline}
                <span className="sr-only">, {name}</span>
              </button>
              <BusyButton className="bz-btn-primary inline-flex items-center justify-center max-sm:flex-1" busy={busy === 'approve'} onClick={() => void answer(true)}>
                {t.approve}
                <span className="sr-only">, {name}</span>
              </BusyButton>
            </div>
          )
        )}
      </div>
      {refusing && !answered && (
        <form
          className="mt-3 rounded-[20px] bg-pn-canvas p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void answer(false);
          }}
        >
          <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-pn-ink">
            {t.reason}
          </label>
          <textarea id={id} className="bz-input min-h-[72px] w-full !bg-white" rows={2} maxLength={REQUEST_LIMITS.answerMax} value={reason} autoFocus onChange={(event) => setReason(event.target.value)} />
          <div className="mt-3 flex gap-2 sm:justify-end">
            <button type="button" className="bz-btn !bg-white max-sm:flex-1" onClick={() => setRefusing(false)} disabled={busy !== null}>
              {t.cancel}
            </button>
            <button type="submit" className="bz-btn-primary max-sm:flex-1 max-sm:justify-center" aria-busy={busy === 'decline' || undefined}>
              {t.declineDo}
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-2 text-[13px] text-[#C9271B]">
          {error}
        </p>
      )}
    </li>
  );
}
