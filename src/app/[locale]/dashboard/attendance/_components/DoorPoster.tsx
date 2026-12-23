'use client';

/**
 * The sign at the staff door (CLAUDE.md §68). Black on white, one left edge:
 * who, what to do, the code, the three steps. Sizes are millimetres of the
 * printed paper. The A5 sign is the A4 drawing at 1:√2, so there is one
 * drawing to keep right; two of them lie sideways on an A4 sheet.
 */
import type { CSSProperties } from 'react';
import type { PanelLocale } from '@/lib/attendance-panel';
import { sheetStyle } from '@/components/panel/print/usePrintHost';
import { QrImage, type QrShape } from './setup-kit';
import { setupCopy } from './setup-copy';

export type PosterFormat = 'a4' | 'a5' | 'sticker';
export const POSTER_FORMATS: readonly PosterFormat[] = ['a4', 'a5', 'sticker'];

/** One sign, in millimetres. */
export const POSTER_SIZE: Record<PosterFormat, { w: number; h: number }> = {
  a4: { w: 210, h: 296.5 },
  a5: { w: 148.5, h: 209.7 },
  sticker: { w: 90, h: 90 },
};

export interface PosterData {
  locale: PanelLocale;
  businessName: string;
  qr: QrShape;
  /** Leave a marked round spot for an NFC tag. */
  nfcSpot: boolean;
  /** Staff phones are asked for their position. */
  geoNote: boolean;
}

const INK = '#111110';
const GREY = '#4A4A4A';
export const PRINT_FONT = "var(--font-jakarta), system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
const CUT = '0.25mm dashed #BDBDBD';

const paper: CSSProperties = {
  boxSizing: 'border-box',
  position: 'relative',
  overflow: 'hidden',
  background: '#FFFFFF',
  color: INK,
  fontFamily: PRINT_FONT,
  // The small preview stands inside a button, which centres text.
  textAlign: 'left',
};

/** Two lines at most, whatever the business is called. */
const twoLines: CSSProperties = {
  display: '-webkit-box',
  WebkitBoxOrient: 'vertical',
  WebkitLineClamp: 2,
  overflow: 'hidden',
  overflowWrap: 'anywhere',
};

/** Where the tag goes: a ring around it, the sign for "tap" inside. */
function TagSpot({ mm, label, fontSize }: { mm: number; label: string; fontSize: string }) {
  return (
    <div style={{ width: `${mm}mm`, textAlign: 'center' }}>
      <svg viewBox="0 0 48 48" aria-hidden="true" style={{ width: `${mm}mm`, height: `${mm}mm`, display: 'block' }}>
        <circle cx="24" cy="24" r="23.4" fill="none" stroke={INK} strokeWidth="1.2" />
        <g fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round">
          <path d="M17.5 19.5a9 9 0 0 1 0 9" />
          <path d="M23 16a16 16 0 0 1 0 16" />
          <path d="M28.5 12.5a23 23 0 0 1 0 23" />
        </g>
      </svg>
      <div style={{ marginTop: `${mm / 14}mm`, fontSize, fontWeight: 600, lineHeight: 1.2, textWrap: 'balance' }}>{label}</div>
    </div>
  );
}

function Steps({ steps, fontSize, gap, numberWidth }: { steps: readonly string[]; fontSize: string; gap: string; numberWidth: string }) {
  return (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap, fontSize, lineHeight: 1.22 }}>
      {steps.map((step, index) => (
        <li key={step} style={{ display: 'grid', gridTemplateColumns: `${numberWidth} 1fr`, alignItems: 'baseline' }}>
          <span style={{ fontWeight: 700 }}>{index + 1}</span>
          <span style={{ fontWeight: 500 }}>{step}</span>
        </li>
      ))}
    </ol>
  );
}

function A4Sign({ data }: { data: PosterData }) {
  const t = setupCopy(data.locale).sign;
  const { nfcSpot } = data;
  return (
    <div
      style={{
        ...paper,
        width: `${POSTER_SIZE.a4.w}mm`,
        height: `${POSTER_SIZE.a4.h}mm`,
        padding: '15mm 16mm 13mm',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <div>
        <div style={{ ...twoLines, fontSize: data.businessName.length > 60 ? '13pt' : '17pt', fontWeight: 600, lineHeight: 1.2 }}>{data.businessName}</div>
        <div style={{ marginTop: '3.5mm', fontSize: nfcSpot ? '61pt' : '39.5pt', fontWeight: 700, lineHeight: 1.02, letterSpacing: '-0.03em', textWrap: 'balance', whiteSpace: nfcSpot ? 'normal' : 'nowrap' }}>
          {t.title}
        </div>
      </div>
      {nfcSpot ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <QrImage shape={data.qr} size="122mm" label={t.codeLabel} />
          <TagSpot mm={46} label={t.tap} fontSize="13.5pt" />
        </div>
      ) : (
        <QrImage shape={data.qr} size="178mm" label={t.codeLabel} />
      )}
      <div>
        <Steps steps={t.steps} fontSize={nfcSpot ? '21pt' : '16pt'} gap={nfcSpot ? '3.6mm' : '2mm'} numberWidth={nfcSpot ? '11mm' : '8.5mm'} />
        {data.geoNote && <div style={{ marginTop: nfcSpot ? '6mm' : '4mm', fontSize: '10.5pt', lineHeight: 1.3, color: GREY }}>{t.geo}</div>}
      </div>
    </div>
  );
}

const A5_SCALE = POSTER_SIZE.a5.w / POSTER_SIZE.a4.w;

function A5Sign({ data }: { data: PosterData }) {
  return (
    <div style={{ width: `${POSTER_SIZE.a5.w}mm`, height: `${POSTER_SIZE.a5.h}mm`, overflow: 'hidden' }}>
      <div style={{ width: `${POSTER_SIZE.a4.w}mm`, transform: `scale(${A5_SCALE})`, transformOrigin: 'top left' }}>
        <A4Sign data={data} />
      </div>
    </div>
  );
}

function StickerSign({ data }: { data: PosterData }) {
  const t = setupCopy(data.locale).sign;
  return (
    <div
      style={{
        ...paper,
        width: `${POSTER_SIZE.sticker.w}mm`,
        height: `${POSTER_SIZE.sticker.h}mm`,
        padding: '6mm 7mm 5.5mm',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        alignItems: 'center',
        textAlign: 'center',
      }}
    >
      <div style={{ width: '100%' }}>
        <div style={{ fontSize: '14pt', fontWeight: 700, lineHeight: 1.1, letterSpacing: '-0.025em', whiteSpace: 'nowrap' }}>{t.title}</div>
        <div style={{ marginTop: '0.8mm', fontSize: '7.5pt', fontWeight: 500, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {data.businessName}
        </div>
      </div>
      {data.nfcSpot ? (
        <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <QrImage shape={data.qr} size="47mm" label={t.codeLabel} />
          <TagSpot mm={26} label={t.tap} fontSize="7pt" />
        </div>
      ) : (
        <QrImage shape={data.qr} size="56mm" label={t.codeLabel} />
      )}
      <div style={{ fontSize: '7.5pt', fontWeight: 500, lineHeight: 1.25 }}>{t.steps[1]}</div>
    </div>
  );
}

export function PosterSign({ format, data }: { format: PosterFormat; data: PosterData }) {
  if (format === 'a4') return <A4Sign data={data} />;
  if (format === 'a5') return <A5Sign data={data} />;
  return <StickerSign data={data} />;
}

/** The A4 sheet that comes out of the printer. */
export function PosterSheet({ format, data }: { format: PosterFormat; data: PosterData }) {
  if (format === 'a4') {
    return (
      <div style={sheetStyle(true)}>
        <A4Sign data={data} />
      </div>
    );
  }
  if (format === 'a5') {
    // Each sign lies on its side: a portrait sheet prints the same everywhere, a landscape one does not.
    return (
      <div style={sheetStyle(true)}>
        {[0, 1].map((half) => (
          <div key={half} style={{ position: 'absolute', left: 0, top: `${half * 148.25}mm`, width: '210mm', height: '148.25mm', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', left: '209.85mm', top: 0, transform: 'rotate(90deg)', transformOrigin: 'top left' }}>
              <A5Sign data={data} />
            </div>
          </div>
        ))}
        <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '148.25mm', borderTop: CUT }} />
      </div>
    );
  }
  return (
    <div style={{ ...sheetStyle(true), padding: '13.25mm 15mm' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 90mm)', gridAutoRows: '90mm' }}>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} style={{ position: 'relative' }}>
            <StickerSign data={data} />
            {/* Cut line: a border on top (outlines do not print reliably). */}
            <div aria-hidden="true" style={{ position: 'absolute', inset: 0, border: CUT }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** The sign on the screen, `width` CSS pixels wide. */
export function PosterPreview({ format, data, width }: { format: PosterFormat; data: PosterData; width: number }) {
  const size = POSTER_SIZE[format];
  const scale = width / (size.w * (96 / 25.4));
  return (
    <div
      className="shrink-0 overflow-hidden rounded-[6px] bg-white shadow-[0_1px_4px_rgba(17,17,16,0.14)]"
      style={{ width, height: Math.round((width * size.h) / size.w) }}
    >
      <div style={{ width: `${size.w}mm`, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
        <PosterSign format={format} data={data} />
      </div>
    </div>
  );
}
