'use client';

// Small shared pieces of the staff list, the settings and the setup wizard.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import type { PanelLocale } from '@/lib/attendance-panel';
import { qrMatrixPath, type QrMatrix } from '@/lib/print-kit';
import { attendanceErrorText } from './attendance-client';
import { setupCopy } from './setup-copy';

export const CODE_FONT = 'var(--font-jetbrains-mono), ui-monospace, Menlo, monospace';

/** A menu hands the focus back to its button when it closes; a dialog opened at once would lose it. */
export function afterMenuCloses(open: () => void): void {
  window.setTimeout(open, 120);
}

/**
 * A button that saves. While it does it ignores further taps instead of being
 * disabled: a disabled button loses the keyboard focus, and the next Tab would
 * start at the top of the page.
 */
export function BusyButton({
  busy,
  disabled = false,
  onClick,
  className = '',
  spinner = 16,
  children,
}: {
  busy: boolean;
  disabled?: boolean;
  onClick: () => void;
  className?: string;
  /** Size of the turning circle; 0 = none. */
  spinner?: number;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled && !busy}
      aria-disabled={busy || undefined}
      aria-busy={busy || undefined}
      onClick={() => {
        if (!busy) onClick();
      }}
      className={`${className} ${busy ? 'cursor-progress opacity-60' : ''}`}
    >
      {busy && spinner > 0 && <Loader2 size={spinner} className="animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

/** A staff number: monospaced, so the digits can be read out one by one. */
export function StaffCode({ code, className = '' }: { code: string; className?: string }) {
  return (
    <span className={`font-medium tracking-[0.06em] text-pn-ink ${className}`} style={{ fontFamily: CODE_FONT }}>
      {code}
    </span>
  );
}

/** A few short choices side by side; the chosen one is black. */
export function Choices<T extends string | number>({
  options,
  value,
  onChange,
  label,
  disabled = false,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  disabled?: boolean;
}) {
  const move = (step: number) => {
    const at = options.findIndex((option) => option.value === value);
    onChange(options[(at + step + options.length) % options.length].value);
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex max-w-full gap-1 rounded-full bg-pn-canvas p-1"
      onKeyDown={(event) => {
        const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
        if (!step || disabled) return;
        event.preventDefault();
        move(step);
        const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]');
        const at = [...buttons].findIndex((button) => button === document.activeElement);
        buttons[(at + step + buttons.length) % buttons.length]?.focus();
      }}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={`min-h-[44px] min-w-[52px] whitespace-nowrap rounded-full px-4 text-[14px] font-medium tabular-nums transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-2 disabled:opacity-50 max-sm:px-3 sm:min-h-[40px] ${
              on ? 'bg-pn-accent text-white' : 'text-pn-ink hover:bg-[#EDEDED]'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

// ─── saving ───────────────────────────────────────────────────────────────

export interface SaveState {
  /** Which control is being saved. */
  busy: string | null;
  /** What was saved last; cleared after a moment. */
  done: string | null;
  /** What went wrong, by control; stays until that control is saved again. */
  failed: Readonly<Record<string, string>>;
}

/** Runs one save at a time and says next to the control how it went. */
export function useSave(locale: PanelLocale) {
  const [state, setState] = useState<SaveState>({ busy: null, done: null, failed: {} });
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const run = useCallback(
    async <T,>(key: string, job: () => Promise<T>): Promise<T | null> => {
      window.clearTimeout(timer.current);
      setState(({ failed: { [key]: _again, ...failed } }) => ({ busy: key, done: null, failed }));
      try {
        const result = await job();
        setState((now) => ({ ...now, busy: null, done: key }));
        timer.current = window.setTimeout(() => setState((now) => ({ ...now, done: null })), 3_000);
        return result;
      } catch (err) {
        setState((now) => ({ busy: null, done: null, failed: { ...now.failed, [key]: attendanceErrorText(err, locale) } }));
        return null;
      }
    },
    [locale],
  );
  return { state, run };
}

/** "Kaydedildi" or what went wrong, for the controls named in `keys`. */
export function SaveNote({ state, keys, locale, className = '' }: { state: SaveState; keys: readonly string[]; locale: PanelLocale; className?: string }) {
  const failed = keys.map((key) => state.failed[key]).find(Boolean) ?? null;
  const done = state.done !== null && keys.includes(state.done);
  return (
    <p role="status" className={`text-[13px] leading-[1.45] empty:hidden ${failed ? 'text-[#D92D20]' : 'text-[#23863A]'} ${className}`}>
      {failed ?? (done ? setupCopy(locale).saved : null)}
    </p>
  );
}

/** Copies text; false when the browser does not allow it. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** A button that copies and says so on itself. */
export function CopyButton({
  text,
  label,
  done,
  failed,
  icon,
  after,
  className = 'bz-btn',
}: {
  text: string;
  label: string;
  done: string;
  failed: string;
  icon?: ReactNode;
  after?: ReactNode;
  className?: string;
}) {
  const [result, setResult] = useState<'done' | 'failed' | null>(null);
  useEffect(() => {
    if (!result) return;
    const timer = window.setTimeout(() => setResult(null), 2_500);
    return () => window.clearTimeout(timer);
  }, [result]);
  return (
    <button type="button" className={className} onClick={() => void copyText(text).then((ok) => setResult(ok ? 'done' : 'failed'))}>
      {icon}
      <span aria-live="polite">{result === 'done' ? done : result === 'failed' ? failed : label}</span>
      {after}
    </button>
  );
}

// ─── QR code ──────────────────────────────────────────────────────────────

export interface QrShape {
  d: string;
  size: number;
}

type QrLib = { create: (text: string, options: { errorCorrectionLevel: 'M' | 'Q' }) => { modules: QrMatrix } };
let qrLib: Promise<QrLib> | null = null;

/** The code as one SVG path without a margin; null while the library loads. */
export function useQrShape(text: string | null, level: 'M' | 'Q' = 'M'): QrShape | null {
  const [shape, setShape] = useState<QrShape | null>(null);
  useEffect(() => {
    if (!text) {
      setShape(null);
      return;
    }
    let stopped = false;
    qrLib ??= import('qrcode').then((mod) => (mod.default ?? mod) as unknown as QrLib);
    qrLib
      .then((lib) => {
        if (!stopped) setShape(qrMatrixPath(lib.create(text, { errorCorrectionLevel: level }).modules, 0));
      })
      .catch(() => {
        qrLib = null; // the next code tries again
      });
    return () => {
      stopped = true;
    };
  }, [text, level]);
  return shape;
}

export function QrImage({ shape, size, label }: { shape: QrShape; size: string; label: string }) {
  return (
    <svg
      viewBox={`0 0 ${shape.size} ${shape.size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      style={{ width: size, height: size, display: 'block', flexShrink: 0 }}
    >
      <path d={shape.d} fill="#111110" />
    </svg>
  );
}
