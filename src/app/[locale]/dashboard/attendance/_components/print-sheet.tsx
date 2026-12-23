'use client';

// Prints the report or the shift plan as a landscape sheet of its own.
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';

const PRINT_HOST_ID = 'bz-hours-print';
const PRINT_CSS = `
@page { size: A4 landscape; margin: 11mm 12mm; }
@media screen { #${PRINT_HOST_ID} { display: none; } }
@media print {
  html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; height: auto !important; min-height: 0 !important; overflow: visible !important; }
  body > *:not(#${PRINT_HOST_ID}) { display: none !important; }
  #${PRINT_HOST_ID} * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}`;

/**
 * True while the browser prints this page, from the button or with Ctrl+P.
 * The poster and the number slips print through their own host; then this one
 * stays out of the way.
 */
export function usePrinting(): boolean {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const before = () => {
      if (document.getElementById('bz-print-kit')) return;
      // The sheet has to be on the page before the browser takes its picture.
      flushSync(() => setPrinting(true));
    };
    const after = () => setPrinting(false);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);
  return printing;
}

export function PrintSheet({ children }: { children: ReactNode }) {
  return createPortal(
    <div id={PRINT_HOST_ID} className="text-pn-ink">
      <style>{PRINT_CSS}</style>
      {children}
    </div>,
    document.body,
  );
}
