'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Delete, Maximize } from 'lucide-react';
import type { DoorLocale } from '@/lib/attendance-door-view';
import { SCREEN_CODE_SECONDS } from '@/lib/attendance';
import { qrMatrixPath } from '@/lib/print-kit';
import { haptic, playSound, unlockAudio } from '@/lib/loyalty-sound';
import { doorCopy, type DoorCopy } from '../../_lib/copy';
import { Clock } from '../DoorView';

/**
 * The tablet at the door (CLAUDE.md §68). The code on it is asked from the
 * server each time it changes; without a connection there is no code to show,
 * and an old one is never left on the screen. The tablet is kept awake while
 * the page is open.
 */

interface Props {
  locale: DoorLocale;
  slug: string;
  screenKey: string;
  businessName: string;
  codeBase: string;
  code: string;
  leftMs: number;
  serverNow: number;
  clock: string;
  timeZone: string;
  keypad: boolean;
}

export default function ScreenView(props: Props) {
  const { locale, slug, screenKey, codeBase } = props;
  const t = doorCopy(locale);
  const [current, setCurrent] = useState<{ code: string; leftMs: number } | null>({ code: props.code, leftMs: props.leftMs });
  const [pad, setPad] = useState(false);
  const closePad = useCallback(() => setPad(false), []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  // Ask for the next code when this one ends; try again every few seconds while offline.
  useEffect(() => {
    let stopped = false;
    let timer = 0;
    const load = async () => {
      try {
        const res = await fetch(`/mesai/${slug}/ekran/code?k=${screenKey}`, { cache: 'no-store' });
        if (stopped) return;
        // The link was renewed or the module closed: the page itself knows what to say.
        if (res.status === 403 || res.status === 404) return window.location.reload();
        if (!res.ok) throw new Error(String(res.status));
        const next = (await res.json()) as { code: string; leftMs: number };
        if (stopped) return;
        setCurrent({ code: next.code, leftMs: next.leftMs });
        timer = window.setTimeout(load, next.leftMs + 150);
      } catch {
        if (stopped) return;
        setCurrent(null);
        timer = window.setTimeout(load, 4_000);
      }
    };
    timer = window.setTimeout(load, props.leftMs + 150);
    // A tablet that slept wakes up with an old code on the screen.
    const wake = () => {
      if (document.visibilityState !== 'visible') return;
      window.clearTimeout(timer);
      void load();
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
    };
  }, [slug, screenKey, props.leftMs]);

  useKeepAwake();

  return (
    <div className="ms-page ms-screen">
      <header className="flex items-center justify-between gap-6 px-[4vmin] pt-[3vmin]">
        <p className="min-w-0 truncate text-[clamp(18px,3vmin,30px)] font-semibold">{props.businessName}</p>
        <FullScreenButton label={t.screenFull} />
      </header>

      <main className="ms-screen-body">
        <div className="min-w-0">
          <Clock initial={props.clock} serverNow={props.serverNow} timeZone={props.timeZone} />
          <h1 className="mt-[4.5vmin] text-balance text-[clamp(24px,4.4vmin,54px)] leading-[1.1]">
            {current ? t.screenScan : t.screenOffline}
          </h1>
          <p className="mt-[1.6vmin] max-w-[34ch] text-[clamp(15px,2.3vmin,24px)] leading-[1.45] text-white/70">
            {current ? t.screenScanLead : t.screenOfflineLead}
          </p>
          {props.keypad && (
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
          <div className="ms-screen-code">{current && <DoorQr value={`${codeBase}${current.code}`} label={t.screenScan} />}</div>
          <TimeLeft key={current?.code ?? 'none'} leftMs={current?.leftMs ?? 0} />
        </div>
      </main>

      <footer className="px-[4vmin] pb-[2.4vmin] text-[clamp(12px,1.7vmin,16px)] text-white/45">Buaze</footer>

      {pad && <NumberPad t={t} slug={slug} screenKey={screenKey} onClose={closePad} />}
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
  | { kind: 'who'; name: string; state: { kind: 'out' } | { kind: 'in'; since: string; ask: boolean } }
  | { kind: 'done'; did: 'in' | 'out'; name: string; at: string };

/** Gives the screen back to the next person. */
const IDLE_MS = 20_000;
const DONE_MS = 3_500;

function NumberPad({ t, slug, screenKey, onClose }: { t: DoorCopy; slug: string; screenKey: string; onClose: () => void }) {
  const [code, setCode] = useState('');
  const [step, setStep] = useState<PadStep>({ kind: 'code' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(onClose, step.kind === 'done' ? DONE_MS : IDLE_MS);
    return () => window.clearTimeout(timer);
  }, [onClose, step, code, error]);

  useEffect(() => {
    boxRef.current?.focus();
  }, []);

  const post = useCallback(
    async (path: 'lookup' | 'scan', body: Record<string, unknown>) => {
      setBusy(true);
      setError(null);
      try {
        const res = await fetch(`/mesai/${slug}/ekran/${path}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ k: screenKey, ...body }),
        });
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (res.ok) return data;
        const failed = typeof data.code === 'string' ? data.code : 'DEFAULT';
        setError(t.errors[failed] ?? t.errors.DEFAULT);
      } catch {
        setError(t.errors.OFFLINE);
      } finally {
        setBusy(false);
      }
      return null;
    },
    [slug, screenKey, t],
  );

  async function lookup() {
    if (busy || code.length < 4) return;
    const data = await post('lookup', { code });
    if (!data) return setCode('');
    setStep({ kind: 'who', name: String(data.name), state: data.state as Extract<PadStep, { kind: 'who' }>['state'] });
  }

  async function scan(intent: 'in' | 'out') {
    if (busy) return;
    const data = await post('scan', { code, intent });
    if (!data) return;
    playSound('stamp');
    haptic([14, 50, 26]);
    setStep({ kind: 'done', did: data.kind as 'in' | 'out', name: String(data.name), at: String(data.at) });
  }

  const press = (digit: string) => {
    setError(null);
    setCode((value) => (value.length < 6 ? value + digit : value));
  };

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Escape') return onClose();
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
          {error && <p role="alert" className="ms-alert">{error}</p>}
          <div className="mt-2 grid gap-3">
            {step.state.kind === 'in' && (
              <button type="button" className="ms-button" data-kind="quiet" disabled={busy} onClick={() => scan('out')}>
                {t.checkOut}
              </button>
            )}
            {(step.state.kind === 'out' || step.state.ask) && (
              <button type="button" className="ms-button" data-kind="in" disabled={busy} onClick={() => scan('in')}>
                {t.checkIn}
              </button>
            )}
          </div>
          <button type="button" className="ms-link justify-center !text-white/70" onClick={onClose}>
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
            {error && <p role="alert">{error}</p>}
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
              disabled={busy || code.length < 4}
              aria-label={t.numberSubmit}
              onClick={lookup}
            >
              <Check size={30} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </div>
          <button type="button" className="ms-link justify-center !text-white/70" onClick={onClose}>
            {t.screenPadBack}
          </button>
        </div>
      )}
    </div>
  );
}
