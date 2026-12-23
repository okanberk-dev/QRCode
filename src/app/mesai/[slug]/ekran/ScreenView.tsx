'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Delete, Maximize } from 'lucide-react';
import type { DoorLocale } from '@/lib/attendance-door-view';
import { SCREEN_CODE_SECONDS } from '@/lib/attendance';
import { qrMatrixPath } from '@/lib/print-kit';
import { haptic, playSound, unlockAudio } from '@/lib/loyalty-sound';
import { doorCopy, type DoorCopy } from '../../_lib/copy';
import { send, type Sent } from '../../_lib/send';
import { Clock } from '../DoorView';
import { ASK_LIMIT_MS, startScreenLoop, type ScreenState } from './screen-loop';

/**
 * The tablet at the door (CLAUDE.md §68). The code on it is asked from the
 * server each time it changes; without a connection there is no code to show,
 * and an old one is never left on the screen. The tablet is kept awake while
 * the page is open.
 */

interface Props {
  locale: DoorLocale;
  slug: string;
  /** The key from the address, until the browser has shown that it keeps it in a cookie. */
  sentKey: string | null;
  businessName: string;
  codeBase: string;
  first: ScreenState;
  serverNow: number;
  clock: string;
  timeZone: string;
  keypad: boolean;
}

type Ask = (path: 'code' | 'lookup' | 'scan', body?: Record<string, unknown>, options?: Parameters<typeof send>[2]) => Promise<Sent>;

export default function ScreenView(props: Props) {
  const { locale, slug, first, sentKey } = props;
  const t = doorCopy(locale);
  const [screen, setScreen] = useState<ScreenState>(first);
  const [serverNow, setServerNow] = useState(props.serverNow);
  const [keypad, setKeypad] = useState(props.keypad);
  const [pad, setPad] = useState(false);
  const closePad = useCallback(() => setPad(false), []);
  const keyRef = useRef(sentKey);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const ask = useCallback<Ask>(
    (path, body, options) => send(`/mesai/${slug}/ekran/${path}`, { ...(keyRef.current && { k: keyRef.current }), ...body }, options),
    [slug],
  );

  // The cookie works: nobody can read the key off the tablet any more.
  const forgetKey = useCallback(() => {
    keyRef.current = null;
    const url = new URL(window.location.href);
    if (!url.searchParams.has('k')) return;
    url.searchParams.delete('k');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);
  }, []);

  useEffect(() => {
    // Opened with the cookie, or with a key that is worth nothing.
    if (!keyRef.current) forgetKey();
    let tried = false;
    const askCode = async (signal: AbortSignal): Promise<ScreenState> => {
      let res = await ask('code', {}, { limitMs: ASK_LIMIT_MS, signal });
      // The first answer brings the cookie, the second one tells whether it came back. A browser
      // that keeps no cookies goes on with the key.
      if (res.ok && keyRef.current && !res.data.kept && !tried) {
        tried = true;
        const again = await ask('code', {}, { limitMs: ASK_LIMIT_MS / 2, signal });
        if (again.ok) res = again;
      }
      if (!res.ok) {
        if (res.code === 'CLOSED') return { kind: 'closed' };
        return { kind: res.code === 'OLD_LINK' || res.code === 'NOT_FOUND' ? 'old' : 'offline' };
      }
      if (res.data.kept) forgetKey();
      setServerNow(Number(res.data.now));
      setKeypad(res.data.keypad === true);
      return { kind: 'code', code: String(res.data.code), leftMs: Number(res.data.leftMs) };
    };
    const loop = startScreenLoop({
      first,
      firstMs: keyRef.current || first.kind !== 'code' ? 0 : first.leftMs + 150,
      ask: askCode,
      show: (next) => {
        setScreen(next);
        if (next.kind === 'closed' || next.kind === 'old') setPad(false);
      },
    });
    const wake = () => {
      if (document.visibilityState === 'visible') loop.wake();
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {
      loop.stop();
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
    };
  }, [ask, first, forgetKey]);

  useKeepAwake();

  if (screen.kind === 'closed' || screen.kind === 'old') {
    const [title, lead] = screen.kind === 'closed' ? [t.closedTitle, t.closedLead] : [t.screenOldTitle, t.screenOldLead];
    return (
      <div className="ms-page ms-screen">
        <span />
        <main className="mx-auto grid max-w-[640px] content-center gap-4 px-8 text-center" role="status">
          <h1 className="text-[clamp(28px,5vmin,48px)] leading-[1.15]">{title}</h1>
          <p className="text-[clamp(16px,2.6vmin,24px)] leading-[1.5] text-white/70">{lead}</p>
        </main>
        <span />
      </div>
    );
  }

  const code = screen.kind === 'code' ? screen.code : null;
  return (
    <div className="ms-page ms-screen">
      <header className="flex items-center justify-between gap-6 px-[4vmin] pt-[3vmin]">
        <p className="min-w-0 truncate text-[clamp(18px,3vmin,30px)] font-semibold">{props.businessName}</p>
        <FullScreenButton label={t.screenFull} />
      </header>

      <main className="ms-screen-body">
        <div className="min-w-0">
          <Clock initial={props.clock} serverNow={serverNow} timeZone={props.timeZone} />
          <h1 className="mt-[4.5vmin] text-balance text-[clamp(24px,4.4vmin,54px)] leading-[1.1]">
            {code ? t.screenScan : t.screenOffline}
          </h1>
          <p className="mt-[1.6vmin] max-w-[34ch] text-[clamp(15px,2.3vmin,24px)] leading-[1.45] text-white/70">
            {code ? t.screenScanLead : t.screenOfflineLead}
          </p>
          {keypad && (
            <button
              type="button"
              className="ms-button mt-[3.4vmin] !min-h-[56px] !w-fit px-7 !text-[17px]"
              data-kind="ghost"
              onClick={() => {
                unlockAudio();
                setPad(true);
              }}
            >
              {t.screenPad}
            </button>
          )}
        </div>
        <div className="grid justify-items-center gap-[2vmin]">
          <div className="ms-screen-code">{code && <DoorQr value={`${props.codeBase}${code}`} label={t.screenScan} />}</div>
          <TimeLeft key={code ?? 'none'} leftMs={screen.kind === 'code' ? screen.leftMs : 0} />
        </div>
      </main>

      <footer className="px-[4vmin] pb-[2.4vmin] text-[clamp(12px,1.7vmin,16px)] text-white/45">Buaze</footer>

      {pad && <NumberPad t={t} ask={ask} onClose={closePad} />}
    </div>
  );
}

function DoorQr({ value, label }: { value: string; label: string }) {
  const { d, size } = useMemo(() => qrMatrixPath(QRCode.create(value, { errorCorrectionLevel: 'M' }).modules, 0), [value]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges" className="block h-full w-full">
      <path d={d} fill="#111110" />
    </svg>
  );
}

function TimeLeft({ leftMs }: { leftMs: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const from = Math.min(1, leftMs / (SCREEN_CODE_SECONDS * 1000));
    ref.current?.animate([{ transform: `scaleX(${from})` }, { transform: 'scaleX(0)' }], { duration: Math.max(1, leftMs), fill: 'forwards' });
  }, [leftMs]);
  return (
    <div className="ms-left" aria-hidden="true">
      <span ref={ref} />
    </div>
  );
}

/** The browser lets go of the lock when the page is hidden: ask again when it is back. */
function useKeepAwake() {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock
        .request('screen')
        .then((next) => {
          if (stopped) void next.release();
          else lock = next;
        })
        .catch(() => undefined);
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release().catch(() => undefined);
    };
  }, []);
}

function FullScreenButton({ label }: { label: string }) {
  const [possible, setPossible] = useState(false);
  useEffect(() => {
    const update = () => setPossible(document.fullscreenEnabled === true && document.fullscreenElement === null);
    update();
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  if (!possible) return null;
  return (
    <button
      type="button"
      className="ms-key !aspect-auto h-12 grid-flow-col gap-2 px-5 !text-[15px]"
      onClick={() => void document.documentElement.requestFullscreen().catch(() => undefined)}
    >
      <Maximize size={17} aria-hidden="true" />
      {label}
    </button>
  );
}

type PadStep =
  | { kind: 'code' }
  | { kind: 'who'; name: string; state: { kind: 'out' } | { kind: 'in'; since: string; ask: boolean }; note: string | null }
  | { kind: 'done'; did: 'in' | 'out'; name: string; at: string };

/** Gives the screen back to the next person. */
const IDLE_MS = 20_000;
const DONE_MS = 3_500;

function NumberPad({ t, ask, onClose }: { t: DoorCopy; ask: Ask; onClose: () => void }) {
  const [code, setCode] = useState('');
  const [step, setStep] = useState<PadStep>({ kind: 'code' });
  /** What is being asked right now; the button that was touched says so. */
  const [busy, setBusy] = useState<null | 'who' | 'in' | 'out'>(null);
  const [error, setError] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  // Not while a request runs: the person is waiting for its answer.
  useEffect(() => {
    if (busy) return;
    const timer = window.setTimeout(onClose, step.kind === 'done' ? DONE_MS : IDLE_MS);
    return () => window.clearTimeout(timer);
  }, [onClose, busy, step, code, error]);

  useEffect(() => {
    boxRef.current?.focus();
  }, []);

  async function post(what: 'who' | 'in' | 'out'): Promise<Sent> {
    setBusy(what);
    setError(null);
    const res = await (what === 'who' ? ask('lookup', { code }) : ask('scan', { code, intent: what }));
    setBusy(null);
    if (!res.ok) setError(t.screenErrors[res.code] ?? t.errors[res.code] ?? t.errors.DEFAULT);
    return res;
  }

  const showWho = (data: Record<string, unknown>, note: string | null = null) =>
    setStep({ kind: 'who', name: String(data.name), state: data.state as Extract<PadStep, { kind: 'who' }>['state'], note });

  async function lookup() {
    if (busy || code.length < 4) return;
    const res = await post('who');
    if (res.ok) showWho(res.data);
    else if (res.code === 'WRONG_CODE') setCode('');
  }

  async function scan(intent: 'in' | 'out') {
    if (busy) return;
    const res = await post(intent);
    if (!res.ok) {
      // Counted before on the person's phone: nothing went wrong, and the answer says where they stand now.
      if (res.data.state) {
        setError(null);
        showWho(res.data, res.code === 'ALREADY_IN' ? t.savedInAgain : t.savedOutAgain);
      }
      return;
    }
    playSound('stamp');
    haptic([14, 50, 26]);
    setStep({ kind: 'done', did: res.data.kind as 'in' | 'out', name: String(res.data.name), at: String(res.data.at) });
  }

  // The scan is on its way and will be saved: leaving now would look as if it had been called off.
  const saving = busy === 'in' || busy === 'out';
  const cancel = () => {
    if (!saving) onClose();
  };

  const press = (digit: string) => {
    setError(null);
    setCode((value) => (value.length < 6 ? value + digit : value));
  };

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Escape') return cancel();
    if (step.kind !== 'code') return;
    if (/^\d$/.test(event.key)) press(event.key);
    else if (event.key === 'Backspace') setCode((value) => value.slice(0, -1));
    else if (event.key === 'Enter') void lookup();
  }

  const done = step.kind === 'done';
  return (
    <div
      ref={boxRef}
      role="dialog"
      aria-modal="true"
      aria-label={t.screenPadTitle}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="fixed inset-0 z-10 grid place-items-center bg-[#111110] p-[4vmin] outline-none"
      data-kind={done ? step.did : undefined}
      style={done && step.did === 'in' ? { background: 'var(--ms-lime)', color: 'var(--ms-ink)' } : undefined}
    >
      {step.kind === 'done' ? (
        <div role="status" className="grid justify-items-center gap-[2vmin] text-center">
          <p className="ms-time ms-stamp !m-0 !text-[clamp(56px,14vmin,150px)] !leading-none">{step.at}</p>
          <p className="mt-[2vmin] text-[clamp(26px,5.4vmin,60px)] font-semibold leading-[1.1]">
            {step.did === 'in' ? t.screenDoneIn(step.name) : t.screenDoneOut(step.name)}
          </p>
        </div>
      ) : step.kind === 'who' ? (
        <div className="grid w-full max-w-[560px] gap-4 text-center">
          <h2 className="text-[clamp(28px,5.4vmin,56px)] leading-[1.1]">{t.screenHello(step.name)}</h2>
          {step.state.kind === 'in' && (
            <p className="text-[clamp(16px,2.5vmin,24px)] text-white/70">{t.screenSince(step.state.since)}</p>
          )}
          {step.note && <p role="status" className="text-[clamp(16px,2.5vmin,24px)] font-medium">{step.note}</p>}
          {error && <p role="alert" className="ms-alert">{error}</p>}
          <div className="mt-2 grid gap-3">
            {step.state.kind === 'in' && (
              <button type="button" className="ms-button" data-kind="quiet" disabled={busy !== null} onClick={() => scan('out')}>
                {busy === 'out' ? t.saving : t.checkOut}
              </button>
            )}
            {(step.state.kind === 'out' || step.state.ask) && (
              <button type="button" className="ms-button" data-kind="in" disabled={busy !== null} onClick={() => scan('in')}>
                {busy === 'in' ? t.saving : t.checkIn}
              </button>
            )}
          </div>
          <button type="button" className="ms-link justify-center !text-white/70 disabled:opacity-40" disabled={saving} onClick={cancel}>
            {t.screenPadBack}
          </button>
        </div>
      ) : (
        <div className="grid w-[min(84vmin,440px)] text-center">
          <h2 className="text-[clamp(22px,4vmin,40px)] leading-[1.15]">{t.screenPadTitle}</h2>
          <p className="ms-time mt-[2.4vmin] min-h-[1.2em] !text-[clamp(38px,7vmin,64px)] tracking-[0.2em]" aria-live="polite">
            {code || <span className="text-white/25">0000</span>}
          </p>
          {/* Its place is kept, so an error never moves the keys under a finger. */}
          <div className="grid min-h-[56px] place-items-center text-balance text-[15px] leading-[1.4] text-[#ffb4a9]">
            {busy ? <p className="text-white/70">{t.numberBusy}</p> : error && <p role="alert">{error}</p>}
          </div>
          <div className="mx-auto mb-[2vmin] mt-1 grid w-[min(58vmin,330px)] grid-cols-3 gap-[1.8vmin]">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button key={digit} type="button" className="ms-key" onClick={() => press(digit)}>
                {digit}
              </button>
            ))}
            <button type="button" className="ms-key" aria-label={t.screenPadClear} onClick={() => setCode((value) => value.slice(0, -1))}>
              <Delete size={26} aria-hidden="true" />
            </button>
            <button type="button" className="ms-key" onClick={() => press('0')}>
              0
            </button>
            <button
              type="button"
              className="ms-key !bg-[var(--ms-lime)] !text-[var(--ms-ink)] disabled:!bg-white/10 disabled:!text-white/30"
              disabled={busy !== null || code.length < 4}
              aria-label={t.numberSubmit}
              onClick={lookup}
            >
              <Check size={30} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </div>
          <button type="button" className="ms-link justify-center !text-white/70" onClick={cancel}>
            {t.screenPadBack}
          </button>
        </div>
      )}
    </div>
  );
}
