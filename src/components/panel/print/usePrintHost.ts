'use client';

/**
 * Prints designed A4 sheets with the browser's own dialog (which can also
 * save a PDF). The sheets are rendered into a body-level host; while printing
 * everything else on the page is hidden.
 *
 *   const { host, print } = usePrintHost();
 *   <button onClick={print} disabled={Boolean(host)}>Yazdır</button>
 *   {host && createPortal(<Sheets />, host)}
 *
 * A sheet is `SHEET_STYLE`: a hair under A4 and no page break after the last
 * one, because rounding at 297 mm can spill a blank extra page.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { A4 } from '@/lib/print-kit';

const PRINT_HOST_ID = 'bz-print-kit';
const PRINT_STYLE_ID = 'bz-print-kit-style';

/** CSS pixels per millimetre (96 dpi), for on-screen previews. */
export const PX_PER_MM = 3.7795;

const PRINT_CSS = `
@page { size: A4 portrait; margin: 0; }
@media screen { #${PRINT_HOST_ID} { position: fixed; left: -10000px; top: 0; } }
@media print {
  html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; height: auto !important; min-height: 0 !important; overflow: visible !important; }
  body > *:not(#${PRINT_HOST_ID}) { display: none !important; }
  #${PRINT_HOST_ID} { display: block !important; position: static !important; }
  #${PRINT_HOST_ID} * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}`;

/** One printed A4 page. */
export function sheetStyle(last: boolean): CSSProperties {
  return {
    width: `${A4.w}mm`,
    height: `${A4.h - 0.5}mm`,
    boxSizing: 'border-box',
    background: '#FFFFFF',
    position: 'relative',
    breakInside: 'avoid',
    breakAfter: last ? 'auto' : 'page',
    overflow: 'hidden',
  };
}

export function usePrintHost(onDone?: () => void): { host: HTMLElement | null; print: () => void } {
  const [host, setHost] = useState<HTMLElement | null>(null);
  // Latest callback without re-running the print effect on every parent render.
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (!host) return;
    let done = false;
    const style = document.createElement('style');
    style.id = PRINT_STYLE_ID;
    style.textContent = PRINT_CSS;
    document.head.appendChild(style);
    const cleanup = () => {
      if (done) return;
      done = true;
      style.remove();
      host.remove();
      setHost(null);
      onDoneRef.current?.();
    };
    window.addEventListener('afterprint', cleanup, { once: true });
    const raf = window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => {
        window.print();
        // Browsers without `afterprint` (or a blocked dialog): clean up anyway.
        window.setTimeout(cleanup, 60_000);
      }),
    );
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('afterprint', cleanup);
      if (!done) {
        done = true;
        style.remove();
        host.remove();
      }
    };
  }, [host]);

  const print = useCallback(() => {
    if (document.getElementById(PRINT_HOST_ID)) return;
    const next = document.createElement('div');
    next.id = PRINT_HOST_ID;
    document.body.appendChild(next);
    setHost(next);
  }, []);

  return { host, print };
}
