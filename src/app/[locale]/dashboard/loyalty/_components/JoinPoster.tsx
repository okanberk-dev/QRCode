'use client';

// The join code on paper (§60): an A4 sheet cut in half gives two A5 counter
// cards. Says how the card works, never asks for a review (Google's rule).
// Sizes are millimetres of the printed paper.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { sheetStyle, usePrintHost } from '@/components/panel/print/usePrintHost';
import { loyaltyJoinPath } from '@/lib/loyalty';
import { ruleSentence } from '@/lib/loyalty-rule';
import { qrMatrixPath, type QrMatrix } from '@/lib/print-kit';
import type { ProgramDto } from './loyalty-client';

const INK = '#111110';
const FONT = "var(--font-jakarta), system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";

export function joinAddress(baseUrl: string, slug: string): { url: string; qr: string; shown: string } {
  const url = `${baseUrl}${loyaltyJoinPath(slug)}`;
  // `source=qr` greets the customer and counts how they came.
  return { url, qr: `${url}?source=qr`, shown: url.replace(/^https?:\/\/(www\.)?/, '') };
}

export function useJoinPoster({ locale, businessName, program, baseUrl }: { locale: 'tr' | 'en'; businessName: string; program: ProgramDto; baseUrl: string }) {
  const { host, print } = usePrintHost();
  const address = joinAddress(baseUrl, program.slug);
  const [code, setCode] = useState<{ d: string; size: number } | null>(null);
  useEffect(() => {
    let stopped = false;
    void import('qrcode')
      .then((mod) => {
        const lib = (mod.default ?? mod) as unknown as { create: (text: string, o: { errorCorrectionLevel: 'Q' }) => { modules: QrMatrix } };
        if (!stopped) setCode(qrMatrixPath(lib.create(address.qr, { errorCorrectionLevel: 'Q' }).modules, 0));
      })
      .catch(() => undefined);
    return () => {
      stopped = true;
    };
  }, [address.qr]);

  const tr = locale === 'tr';
  const half = (key: string) => (
    <div
      key={key}
      style={{
        height: '148mm',
        boxSizing: 'border-box',
        padding: '16mm 16mm 16mm 18mm',
        display: 'flex',
        alignItems: 'center',
        gap: '14mm',
        ...(key === 'top' ? { borderBottom: '0.25mm dashed #BDBDBD' } : null),
      }}
    >
      <svg viewBox={`0 0 ${code?.size ?? 1} ${code?.size ?? 1}`} role="img" aria-label="QR" shapeRendering="crispEdges" style={{ width: '82mm', height: '82mm', flexShrink: 0 }}>
        <path d={code?.d ?? ''} fill={INK} />
      </svg>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '12pt', fontWeight: 500, overflowWrap: 'anywhere' }}>{businessName}</div>
        <div style={{ marginTop: '4mm', fontSize: '27pt', fontWeight: 700, lineHeight: 1.08, letterSpacing: '-0.02em', textWrap: 'balance' }}>
          {tr ? 'Okutun, kartınız açılsın' : 'Scan to open your card'}
        </div>
        <div style={{ marginTop: '7mm', fontSize: '13pt', lineHeight: 1.45 }}>{ruleSentence(program, locale)}</div>
        <div style={{ marginTop: '8mm', fontSize: '9pt', color: '#4A4A4A', overflowWrap: 'anywhere' }}>{address.shown}</div>
      </div>
    </div>
  );

  const sheet = host
    ? createPortal(
        <div lang={locale} style={{ ...sheetStyle(true), color: INK, fontFamily: FONT }}>
          {half('top')}
          {half('bottom')}
        </div>,
        host,
      )
    : null;

  return { print, ready: code !== null && host === null, sheet };
}
