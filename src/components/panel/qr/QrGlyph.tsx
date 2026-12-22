'use client';

import { useEffect, useState } from 'react';
import { ensureScannableDark, normaliseHex } from '@/lib/qr-colors';
import { qrMatrixPath, type QrMatrix } from '@/lib/print-kit';

type QrLib = { create: (text: string, opts: { errorCorrectionLevel: 'M' }) => { modules: QrMatrix } };

let libPromise: Promise<QrLib> | null = null;
/** One shared, on-demand import for every code on the page. */
function loadQrLib(): Promise<QrLib> {
  libPromise ??= import('qrcode').then((mod) => (mod.default ?? mod) as unknown as QrLib).catch((err: unknown) => {
    libPromise = null; // the next code tries again
    throw err;
  });
  return libPromise;
}

/**
 * A QR code drawn in the browser as one SVG path, in its saved colours (kept
 * dark enough to scan). Lists show dozens of codes: this replaces one image
 * request per row and stays sharp at any size.
 */
export function QrGlyph({
  url,
  dark,
  light,
  label,
  className = '',
}: {
  url: string;
  dark?: string | null;
  light?: string | null;
  /** Spoken name; leave out when the name stands next to it. */
  label?: string;
  className?: string;
}) {
  const [shape, setShape] = useState<{ d: string; size: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadQrLib()
      .then((lib) => {
        if (!cancelled) setShape(qrMatrixPath(lib.create(url, { errorCorrectionLevel: 'M' }).modules));
      })
      .catch(() => {
        /* the grey tile stays; downloads and printing do not need this */
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  const bg = normaliseHex(light ?? '') ?? '#FFFFFF';
  const fg = ensureScannableDark(dark ?? '#111110', bg).color;
  if (!shape) return <span aria-hidden="true" className={`block aspect-square bg-[#EDEDED] ${className}`} />;
  return (
    <svg
      viewBox={`0 0 ${shape.size} ${shape.size}`}
      shapeRendering="crispEdges"
      className={`block aspect-square ${className}`}
      style={{ background: bg }}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <path d={shape.d} fill={fg} />
    </svg>
  );
}

export default QrGlyph;
