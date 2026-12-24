'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Check, ScanLine } from 'lucide-react';
import type { DoorDay, DoorPerson, DoorLocale } from '@/lib/attendance-door-view';
import { readPhonePosition, type PhonePosition } from '@/lib/geo-client';
import { haptic, playSound, unlockAudio } from '@/lib/loyalty-sound';
import { distanceText, doorCopy, type DoorCopy } from '../_lib/copy';
import { send, type Sent } from '../_lib/send';

/**
 * The staff member's page on their own phone (CLAUDE.md §68).
 *
 * The code (or NFC tag) at the door is worth one pass of five minutes; within
 * it the phone says who it is (number typed once) and one big button records
 * the way in or out. The time is the server's. Without a valid code the page
 * still shows the person their own week.
 */

export type DoorProblem = 'none' | 'old' | 'screen' | 'expired' | 'closed';

interface Props {
  slug: string;
  locale: DoorLocale;
  businessName: string;
  /** Server clock at render, in milliseconds, and the same moment as text. */
  serverNow: number;
  clock: string;
  dateLabel: string;
  timeZone: string;
  pass: string | null;
  passMs: number;
  via: 'qr' | 'nfc';
  problem: DoorProblem | null;
  person: DoorPerson | null;
  /** The phone has to show that it is at the door. */
  geoCheck: boolean;
  /** Set when the owner or a manager is the one trying the code. */
  manager: { placeSaved: boolean; placeHref: string; panelHref: string } | null;
}

type Done = { kind: 'in' | 'out'; at: string; day: string };
type Failure = { code: string; text: string };
/** The code that was scanned, as long as it is good. */
type Opened = { pass: string; via: 'qr' | 'nfc'; ms: number };

const PASS_ENDED = 'PASS_EXPIRED';

/**
 * The pass of this tab, so that reading the privacy notice (or saving the
 * door's place) and coming back does not need a second scan: the address no
 * longer has the code. Never longer than the pass itself, and gone with the
 * record.
 */
const keptPassKey = (slug: string) => `buaze:mesai-pass:${slug}`;

function keepPass(slug: string, opened: Opened | null): void {
  try {
    if (opened) sessionStorage.setItem(keptPassKey(slug), JSON.stringify({ pass: opened.pass, via: opened.via, until: Date.now() + opened.ms }));
    else sessionStorage.removeItem(keptPassKey(slug));
  } catch {
    // Storage is off: one more scan.
  }
}

function readKeptPass(slug: string): Opened | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(keptPassKey(slug)) ?? 'null') as { pass: string; via: 'qr' | 'nfc'; until: number } | null;
    return kept && kept.until > Date.now() ? { pass: kept.pass, via: kept.via, ms: kept.until - Date.now() } : null;
  } catch {
    return null;
  }
}

export default function DoorView(props: Props) {
  const { slug, locale, businessName, problem } = props;
  const t = doorCopy(locale);
  const [opened, setOpened] = useState<Opened | null>(props.pass ? { pass: props.pass, via: props.via, ms: props.passMs } : null);
  const [person, setPerson] = useState<DoorPerson | null>(props.person);
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState<null | 'saving' | 'locating'>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  /** The tap changed nothing because the record was there already. */
  const [noted, setNoted] = useState<'ALREADY_IN' | 'NOT_IN' | null>(null);
  const [ended, setEnded] = useState(false);
  const [geoCheck, setGeoCheck] = useState(props.geoCheck);
  const alertRef = useRef<HTMLDivElement>(null);

  // The page's language is a choice of the visitor, not of the address.
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  // The code leaves the address bar: opening the page again from the history
  // or sending its address to someone is worth nothing.
  useEffect(() => {
    const url = new URL(window.location.href);
    const secrets = ['k', 't', 'p', 'via'].filter((name) => url.searchParams.has(name));
    if (secrets.length === 0) return;
    for (const name of secrets) url.searchParams.delete(name);
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);
  }, []);

  // Came back to the page without a code.
  useEffect(() => {
    if (problem === 'none') setOpened(readKeptPass(slug));
  }, [slug, problem]);

  useEffect(() => {
    if (!opened) return;
    keepPass(slug, opened);
    const timer = window.setTimeout(() => setEnded(true), opened.ms);
    return () => window.clearTimeout(timer);
  }, [slug, opened]);

  useEffect(() => {
    if (done || ended) keepPass(slug, null);
  }, [slug, done, ended]);

  useEffect(() => {
    if (failure) alertRef.current?.focus();
  }, [failure]);

  const errorText = useCallback((code: string) => t.errors[code] ?? t.errors.DEFAULT, [t]);

  const post = useCallback((path: string, body: unknown) => send(`/mesai/${slug}/${path}`, body), [slug]);

  async function scan(intent: 'in' | 'out') {
    if (!opened || busy) return;
    unlockAudio();
    setFailure(null);
    setNoted(null);
    await record(opened, intent, geoCheck);
  }

  async function record(code: Opened, intent: 'in' | 'out', askPlace: boolean): Promise<void> {
    let place: PhonePosition | null = null;
    let placeUnavailable = false;
    if (askPlace) {
      setBusy('locating');
      const found = await readPhonePosition();
      if (found === 'refused') {
        setBusy(null);
        setFailure({ code: 'PLACE_REQUIRED', text: errorText('PLACE_REQUIRED') });
        return;
      }
      if (found === 'unavailable') placeUnavailable = true;
      else place = found;
    }
    setBusy('saving');
    const res = await post('scan', { pass: code.pass, intent, via: code.via, lang: locale, place, placeUnavailable });
    if (!res.ok && res.code === 'PLACE_REQUIRED' && !askPlace) {
      // The check was switched on after this page was opened: the phone has not been asked yet.
      setGeoCheck(true);
      return record(code, intent, true);
    }
    setBusy(null);
    if (res.ok) {
      setPerson(res.data.person as DoorPerson);
      setDone({ kind: res.data.kind as 'in' | 'out', at: String(res.data.at), day: String(res.data.day) });
      playSound('stamp');
      haptic([14, 50, 26]);
      return;
    }
    if (res.code === PASS_ENDED) return setEnded(true);
    if ((res.code === 'ALREADY_IN' || res.code === 'NOT_IN') && res.data.person) {
      setPerson(res.data.person as DoorPerson);
      return setNoted(res.code);
    }
    if (res.code === 'UNKNOWN_PHONE') {
      setPerson(null);
      setTyping(true);
    }
    const text =
      res.code === 'TOO_FAR' ? t.tooFar(distanceText(Number(res.data.meters) || 0, locale)) : errorText(res.code);
    setFailure({ code: res.code, text });
  }

  async function forget() {
    const res = await post('forget', {});
    if (!res.ok) return setFailure({ code: res.code, text: errorText(res.code) });
    window.location.reload();
  }

  const canScan = opened !== null && !ended;
  const askNumber = canScan && !done && (person === null || typing);
  const message = done ? null : ended ? 'expired' : canScan ? null : problem ?? 'none';
  const hasActions = !askNumber && person !== null && (done !== null || canScan);
  const alert = failure && !askNumber && (
    <div ref={alertRef} tabIndex={-1} role="alert" className="ms-alert outline-none">
      <p className="font-medium">{failure.text}</p>
      {t.placeHelp[failure.code] && (
        <ul className="mt-2 grid gap-1 text-[14px]">
          {t.placeHelp[failure.code].map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="ms-page flex flex-col">
      <header className="mx-auto flex w-full max-w-[460px] items-center justify-between gap-4 px-5 pt-[calc(12px+env(safe-area-inset-top,0px))]">
        <p className="min-w-0 truncate text-[15px] font-semibold">{businessName}</p>
        {/* A full load: the server writes every time and day in the new language. */}
        <LanguageLink locale={locale} label={t.otherLanguage} opened={canScan && !done ? opened : null} />
      </header>

      <main className="mx-auto flex w-full max-w-[460px] flex-1 flex-col px-4">
        <div className="px-1 pb-5 pt-4">
          <Clock initial={props.clock} serverNow={props.serverNow} timeZone={props.timeZone} />
          <p className="mt-3 text-[15px] leading-[1.4] text-[var(--ms-muted)]">
            {props.dateLabel}
            {person && !askNumber && <span className="block">{person.plan ? t.shift(person.plan) : person.holiday ? t.holiday : t.noShift}</span>}
          </p>
        </div>

        {props.manager && canScan && !done && <ManagerStrip t={t} manager={props.manager} />}

        {askNumber ? (
          <NumberStep
            t={t}
            pass={opened!.pass}
            locale={locale}
            post={post}
            errorText={errorText}
            firstError={failure?.code === 'UNKNOWN_PHONE' ? failure.text : null}
            keepLabel={person ? t.keepMe(person.firstName) : null}
            onKeep={() => setTyping(false)}
            onKnown={(next) => {
              setPerson(next);
              setTyping(false);
              setFailure(null);
            }}
            onEnded={() => setEnded(true)}
          />
        ) : (
          <>
            {message && <ScanMessage t={t} problem={message} person={person} />}
            {person && <TimeCard t={t} person={person} done={done} />}
            {person && <NextWeek t={t} days={person.next} />}
          </>
        )}

        {alert && !hasActions && <div className="mt-3">{alert}</div>}

        <div className="flex-1" />

        {hasActions && (
          <div className="ms-actions -mx-4 mt-3">
            {/* Beside the button that failed: the bar sticks to the bottom and would cover it anywhere else. */}
            {alert && <div className="mb-3">{alert}</div>}
            {noted && !done && <SavedNote t={t} noted={noted} person={person} />}
            {done ? (
              <DonePanel t={t} done={done} person={person} />
            ) : person.state.kind === 'in' && person.state.ask ? (
              <div className="grid gap-2.5">
                <p className="px-2 text-[15px] leading-[1.45]">
                  {t.askTitle(person.state.since)} {t.askLead}
                </p>
                <ScanButton kind="out" label={t.askOut} busyLabel={busyLabel(t, busy)} busy={busy !== null} onClick={() => scan('out')} />
                <ScanButton kind="in" label={t.askIn} busyLabel={busyLabel(t, busy)} busy={busy !== null} onClick={() => scan('in')} />
              </div>
            ) : (
              <ScanButton
                kind={person.state.kind === 'in' ? 'out' : 'in'}
                label={person.state.kind === 'in' ? t.checkOut : t.checkIn}
                busyLabel={busyLabel(t, busy)}
                busy={busy !== null}
                onClick={() => scan(person.state.kind === 'in' ? 'out' : 'in')}
              />
            )}
            {!done && !noted && geoCheck && <p className="mt-2.5 px-3 text-center text-[13px] leading-[1.45] text-[var(--ms-muted)]">{t.placeHint}</p>}
          </div>
        )}
      </main>

      <footer className="mx-auto w-full max-w-[460px] px-5 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-1">
        <div className="flex flex-wrap items-center gap-x-5">
          {/* The panel's session is not sent to this address: the page behind the link knows whether they are signed in. */}
          <a className="ms-link" href={`/personel/giris?i=${encodeURIComponent(slug)}`}>
            {t.panel}
          </a>
          {person && canScan && !done && !typing && (
            <button type="button" className="ms-link" onClick={() => setTyping(true)}>
              {t.notMe(person.firstName)}
            </button>
          )}
          {person && (!canScan || done) && (
            <button type="button" className="ms-link" onClick={forget}>
              {t.forget}
            </button>
          )}
          <a className="ms-link" href={`/mesai/${slug}/aydinlatma${locale === 'en' ? '?lang=en' : ''}`}>
            {t.notice}
          </a>
        </div>
        <p className="text-[13px] leading-[1.45] text-[var(--ms-muted)]">{t.keeper(businessName)}</p>
      </footer>
    </div>
  );
}

/** The owner tries the code with their own phone: it works, and the door's place can be saved here. */
function ManagerStrip({ t, manager }: { t: DoorCopy; manager: NonNullable<Props['manager']> }) {
  return (
    <section className="mb-3 rounded-[28px] bg-[var(--ms-ink)] p-5 text-white">
      <h2 className="text-[18px] leading-[1.25]">{t.managerTitle}</h2>
      <p className="mt-1.5 text-[14px] leading-[1.5] text-white/70">{manager.placeSaved ? t.managerLead : t.managerLeadNoPlace}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
        <a
          className={manager.placeSaved ? 'ms-link !text-white/80' : 'ms-button !min-h-[48px] !w-auto px-6 !text-[16px]'}
          data-kind="in"
          href={manager.placeHref}
        >
          {manager.placeSaved ? t.managerPlaceAgain : t.managerPlace}
        </a>
        <a className="ms-link !text-white/80" href={manager.panelHref}>
          {t.managerPanel}
        </a>
      </div>
    </section>
  );
}

function busyLabel(t: DoorCopy, busy: null | 'saving' | 'locating'): string {
  return busy === 'locating' ? t.locating : t.saving;
}

function LanguageLink({ locale, label, opened }: { locale: DoorLocale; label: string; opened: Opened | null }) {
  const other = locale === 'en' ? 'tr' : 'en';
  return (
    <a
      className="ms-link shrink-0"
      href={`?lang=${other}${opened ? `&p=${opened.pass}${opened.via === 'nfc' ? '&via=nfc' : ''}` : ''}`}
      hrefLang={other}
      lang={other}
    >
      {label}
    </a>
  );
}

/** The server's clock, ticking: the phone's own may be wrong. */
export function Clock({ initial, serverNow, timeZone }: { initial: string; serverNow: number; timeZone: string }) {
  const [text, setText] = useState(initial);
  useEffect(() => {
    const offset = serverNow - Date.now();
    const format = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const tick = () => setText(format.format(new Date(Date.now() + offset)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [serverNow, timeZone]);
  return (
    <p className="ms-clock" role="timer" aria-live="off">
      {text}
    </p>
  );
}

function NumberStep({
  t,
  pass,
  locale,
  post,
  errorText,
  firstError,
  keepLabel,
  onKeep,
  onKnown,
  onEnded,
}: {
  t: DoorCopy;
  pass: string;
  locale: DoorLocale;
  post: (path: string, body: unknown) => Promise<Sent>;
  errorText: (code: string) => string;
  /** Why the page asks for the number again. */
  firstError: string | null;
  keepLabel: string | null;
  onKeep: () => void;
  onKnown: (person: DoorPerson) => void;
  onEnded: () => void;
}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(firstError);
  const inputRef = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (code.length < 4) return inputRef.current?.focus();
    unlockAudio();
    setBusy(true);
    setError(null);
    const res = await post('identify', { pass, code, lang: locale });
    setBusy(false);
    if (res.ok) return onKnown(res.data.person as DoorPerson);
    if (res.code === PASS_ENDED) return onEnded();
    setError(errorText(res.code));
    inputRef.current?.focus();
    inputRef.current?.select();
  }

  return (
    // Sent before this script is there, a post keeps the address and its door key; a get would drop them.
    <form method="post" onSubmit={submit} noValidate>
      <h1 className="px-1 text-[26px] leading-[1.15]">{t.numberTitle}</h1>
      <p className="mt-2 px-1 text-[15px] leading-[1.5] text-[var(--ms-muted)]">{t.numberLead}</p>
      <input
        ref={inputRef}
        className="ms-number mt-5"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        maxLength={6}
        placeholder="0000"
        aria-label={t.numberLabel}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'ms-number-error' : undefined}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
      />
      {error && (
        <p id="ms-number-error" role="alert" className="ms-alert mt-3 font-medium">
          {error}
        </p>
      )}
      <button type="submit" className="ms-button mt-3" data-kind="plain" disabled={busy}>
        {busy ? t.numberBusy : t.numberSubmit}
      </button>
      {keepLabel && (
        <button type="button" className="ms-link mt-1 w-full justify-center" onClick={onKeep}>
          {keepLabel}
        </button>
      )}
    </form>
  );
}

function ScanButton({
  kind,
  label,
  busyLabel: whileBusy,
  busy,
  onClick,
}: {
  kind: 'in' | 'out';
  label: string;
  busyLabel: string;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className="ms-button" data-kind={kind} disabled={busy} onClick={onClick}>
      {busy ? whileBusy : label}
    </button>
  );
}

function DonePanel({ t, done, person }: { t: DoorCopy; done: Done; person: DoorPerson }) {
  return (
    <div className="ms-done" data-kind={done.kind} role="status">
      <p className="text-[19px] font-semibold leading-[1.25]">
        {done.kind === 'in' ? t.doneIn : t.doneOut}
        {done.at && <span className="ms-time ml-2.5 text-[19px]">{done.at}</span>}
      </p>
      <p className="mt-1 text-[15px] leading-[1.45] opacity-80">
        {done.kind === 'in' ? t.doneInLead(person.firstName) : t.doneOutLead(person.firstName, person.activeTotal)}
      </p>
    </div>
  );
}

/** The time of the last way out this week: "18:04", or "Pzt 18:04" when it belongs to an earlier day. */
function lastOut(person: DoorPerson): string | null {
  const last = [...person.week].reverse().find((day) => day.in !== null || day.out !== null);
  if (!last?.out) return null;
  return last.active ? last.out : `${last.label} ${last.out}`;
}

function SavedNote({ t, noted, person }: { t: DoorCopy; noted: 'ALREADY_IN' | 'NOT_IN'; person: DoorPerson }) {
  const out = lastOut(person);
  const [title, lead] =
    noted === 'ALREADY_IN'
      ? [t.savedIn(person.state.kind === 'in' ? person.state.since : ''), t.savedInAgain]
      : out
        ? [t.savedOut(out), t.savedOutAgain]
        : [t.notIn, t.notInLead];
  return (
    <div role="status" className="mb-3 rounded-[20px] bg-white px-[18px] py-3.5 text-[15px] leading-[1.45]">
      <p className="font-semibold">{title}</p>
      <p className="text-[var(--ms-muted)]">{lead}</p>
    </div>
  );
}

function ScanMessage({ t, problem, person }: { t: DoorCopy; problem: DoorProblem; person: DoorPerson | null }) {
  // Opened without a code just after a scan (reloaded, another language): what
  // is on record comes first, or the person scans again and undoes it.
  const saved = problem === 'none' ? savedToday(t, person) : null;
  const [title, lead] =
    saved ??
    {
      none: [t.scanTitle, t.scanLead],
      old: [t.oldTitle, t.oldLead],
      screen: [t.screenTitle, t.screenLead],
      expired: [t.expiredTitle, t.expiredLead],
      closed: [t.closedTitle, t.closedLead],
    }[problem];
  const Icon = saved ? Check : ScanLine;
  return (
    <section className="mb-3 flex items-start gap-4 rounded-[28px] bg-white p-5" role={problem === 'none' ? undefined : 'status'}>
      <span className="mt-0.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--ms-ink)] text-[var(--ms-lime)]">
        <Icon size={20} strokeWidth={2} aria-hidden="true" />
      </span>
      <div>
        <h1 className="text-[20px] leading-[1.2]">{title}</h1>
        <p className="mt-1.5 text-[15px] leading-[1.5] text-[var(--ms-muted)]">{lead}</p>
      </div>
    </section>
  );
}

function savedToday(t: DoorCopy, person: DoorPerson | null): [string, string] | null {
  if (person?.state.kind === 'in') return person.state.ask ? null : [t.savedIn(person.state.since), t.savedInLead];
  const out = person?.week.find((day) => day.active)?.out;
  return out ? [t.savedOut(out), t.savedOutLead] : null;
}

function TimeCard({ t, person, done }: { t: DoorCopy; person: DoorPerson; done: Done | null }) {
  return (
    <section className="ms-card" aria-label={t.cardTitle}>
      {/* The whole name: it says whose hours the button records. */}
      <div className="px-2.5 pb-2">
        <h1 className="break-words text-[19px] leading-[1.25]">{person.name}</h1>
        {person.title && <p className="truncate text-[14px] text-[var(--ms-muted)]">{person.title}</p>}
      </div>
      <div className="ms-rows" role="table" aria-label={t.cardTitle}>
        <div className="ms-row" data-head="" role="row">
          <span role="columnheader" />
          <span role="columnheader">{t.inColumn}</span>
          <span role="columnheader">{t.outColumn}</span>
          <span role="columnheader" />
        </div>
        {person.week.map((day) => (
          <CardRow key={day.day} day={day} done={done?.day === day.day ? done : null} />
        ))}
      </div>
      {person.held && <p className="mt-1 border-t border-[var(--ms-line)] px-2.5 pt-3 text-[14px] leading-[1.45] text-[var(--ms-muted)]">{t.held}</p>}
      {person.total && (
        <p className="mt-1 flex items-baseline justify-between gap-3 border-t border-[var(--ms-line)] px-2.5 pt-3 text-[14px]">
          <span className="text-[var(--ms-muted)]">{t.weekTotal}</span>
          <span className="font-semibold">{person.total}</span>
        </p>
      )}
    </section>
  );
}

/** The shift plan of the week after, so nobody has to ask for it. */
function NextWeek({ t, days }: { t: DoorCopy; days: DoorDay[] }) {
  if (days.length === 0) return null;
  return (
    <section className="ms-card" aria-labelledby="ms-next">
      <h2 id="ms-next" className="px-2.5 pb-2 text-[17px] leading-[1.25]">
        {t.nextWeek}
      </h2>
      <dl>
        {days.map((day) => (
          <div key={day.day} className="flex min-h-[37px] items-center justify-between gap-3 border-t border-[var(--ms-line)] px-2.5 text-[14px]">
            <dt>
              {day.label} {Number(day.day.slice(8))}
            </dt>
            <dd className="tabular-nums text-[var(--ms-muted)]">{day.note}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function CardRow({ day, done }: { day: DoorDay; done: Done | null }) {
  const cell = (kind: 'in' | 'out'): ReactNode => {
    const value = day[kind];
    // The row shows the first way in: the stamp of a second one that day does not belong on it.
    const stamped = done?.kind === kind && done.at === value;
    if (value) return <span className={`ms-time ${stamped ? 'ms-stamp' : ''}`}>{value}</span>;
    return day.active ? <span className="ms-slot" aria-hidden="true" /> : null;
  };
  return (
    <div className="ms-row" role="row" data-active={day.active ? '' : undefined} data-ahead={day.ahead ? '' : undefined}>
      <span role="rowheader" className={day.active ? 'font-semibold' : ''}>
        {day.label}
      </span>
      <span role="cell">{cell('in')}</span>
      <span role="cell">{cell('out')}</span>
      <span role="cell" className="ms-note" data-attention={day.attention ? '' : undefined}>
        {day.note}
      </span>
    </div>
  );
}
