'use client';

import type { CSSProperties } from 'react';
import {
  A4,
  PRINT_KIT_FORMATS,
  sheetMargins,
  type PrintKitFormat,
  type PrintKitLocale,
} from '@/lib/print-kit';

/** A QR code already turned into one SVG path (see `qrMatrixPath`). */
export interface KitQr {
  d: string;
  size: number;
  dark: string;
  light: string;
}

export interface KitCardData {
  locale: PrintKitLocale;
  businessName: string;
  headline: string;
  subline: string;
  /** Thin brand strip colour (the business colour, or ink). */
  accent: string;
  rating: KitQr;
  menu: KitQr | null;
  wifi: { qr: KitQr; ssid: string; password: string | null } | null;
}

const INK = '#111110';
const MUTED = '#5C5C5C';
const FONT = "var(--font-jakarta), var(--font-inter), system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";

function QrSvg({ qr, mm, label }: { qr: KitQr; mm: number; label: string }) {
  return (
    <svg
      viewBox={`0 0 ${qr.size} ${qr.size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      style={{ width: `${mm}mm`, height: `${mm}mm`, display: 'block', flexShrink: 0 }}
    >
      <rect width={qr.size} height={qr.size} fill={qr.light} />
      <path d={qr.d} fill={qr.dark} />
    </svg>
  );
}

function SmallQr({ qr, mm, title, lines }: { qr: KitQr; mm: number; title: string; lines: string[] }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '2.5mm', minWidth: 0 }}>
      <QrSvg qr={qr} mm={mm} label={title} />
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '9pt', fontWeight: 600, color: INK }}>{title}</div>
        {lines.map((line) => (
          <div
            key={line}
            style={{ fontSize: '7.5pt', color: MUTED, overflowWrap: 'anywhere', lineHeight: 1.3, marginTop: '0.4mm' }}
          >
            {line}
          </div>
        ))}
      </div>
    </div>
  );
}

function extrasFor(data: KitCardData) {
  const tr = data.locale === 'tr';
  const out: Array<{ key: string; qr: KitQr; title: string; lines: string[] }> = [];
  if (data.menu) out.push({ key: 'menu', qr: data.menu, title: tr ? 'Menü' : 'Menu', lines: [tr ? 'Okutun, menüyü açın' : 'Scan to open the menu'] });
  if (data.wifi) {
    const lines = [data.wifi.ssid];
    if (data.wifi.password) lines.push(`${tr ? 'Şifre' : 'Password'}: ${data.wifi.password}`);
    out.push({ key: 'wifi', qr: data.wifi.qr, title: 'Wi-Fi', lines });
  }
  return out;
}

const cellBase: CSSProperties = {
  boxSizing: 'border-box',
  position: 'relative',
  overflow: 'hidden',
  background: '#FFFFFF',
  color: INK,
  fontFamily: FONT,
};

/** One face of the table tent (210 × 148.5 mm). */
function TentFace({ data }: { data: KitCardData }) {
  const tr = data.locale === 'tr';
  const extras = extrasFor(data);
  return (
    <div style={{ ...cellBase, width: '210mm', height: '148.5mm', padding: '12mm 14mm' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, right: 0, height: '3mm', background: data.accent }} />
      <div style={{ display: 'flex', height: '100%', gap: '10mm' }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: '13pt', fontWeight: 500, color: MUTED, overflowWrap: 'anywhere' }}>{data.businessName}</div>
          <div style={{ fontSize: '28pt', fontWeight: 600, lineHeight: 1.08, marginTop: '4mm', overflowWrap: 'anywhere' }}>
            {data.headline}
          </div>
          <div style={{ fontSize: '12pt', color: MUTED, marginTop: '4mm', lineHeight: 1.35 }}>{data.subline}</div>
          {extras.length > 0 && (
            <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '4mm' }}>
              {extras.map((e) => (
                <SmallQr key={e.key} qr={e.qr} mm={24} title={e.title} lines={e.lines} />
              ))}
            </div>
          )}
        </div>
        <div style={{ width: '70mm', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <QrSvg qr={data.rating} mm={66} label={tr ? 'Puan verme QR kodu' : 'Rating QR code'} />
          <div style={{ fontSize: '11pt', fontWeight: 600, marginTop: '3mm' }}>{tr ? 'Okutun, puan verin' : 'Scan and rate'}</div>
        </div>
      </div>
    </div>
  );
}

/** A6 table card (105 × 148.5 mm). */
function StandCard({ data }: { data: KitCardData }) {
  const tr = data.locale === 'tr';
  const extras = extrasFor(data);
  // Worst case (2-line headline + 2 extras) still fits the 130 mm of content.
  const big = extras.length === 0 ? 70 : extras.length === 1 ? 58 : 48;
  return (
    <div
      style={{
        ...cellBase,
        width: '105mm',
        height: '148.5mm',
        padding: '9mm 8mm 7mm',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
      }}
    >
      <div style={{ position: 'absolute', left: 0, top: 0, right: 0, height: '2.5mm', background: data.accent }} />
      <div style={{ fontSize: '9.5pt', fontWeight: 500, color: MUTED, overflowWrap: 'anywhere' }}>{data.businessName}</div>
      <div style={{ fontSize: '17pt', fontWeight: 600, lineHeight: 1.12, marginTop: '2mm', overflowWrap: 'anywhere' }}>
        {data.headline}
      </div>
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '3mm 0',
        }}
      >
        <QrSvg qr={data.rating} mm={big} label={tr ? 'Puan verme QR kodu' : 'Rating QR code'} />
        <div style={{ fontSize: '9pt', color: MUTED, marginTop: '2.5mm', lineHeight: 1.35 }}>{data.subline}</div>
      </div>
      {extras.length > 0 && (
        <div
          style={{
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            gap: '2mm',
            textAlign: 'left',
            borderTop: '0.3mm solid #E6E6E6',
            paddingTop: '3mm',
          }}
        >
          {extras.map((e) => (
            <SmallQr key={e.key} qr={e.qr} mm={14} title={e.title} lines={e.lines} />
          ))}
        </div>
      )}
    </div>
  );
}

/** 6 × 6 cm sticker: rating QR only. */
function Sticker({ data }: { data: KitCardData }) {
  const tr = data.locale === 'tr';
  return (
    <div
      style={{
        ...cellBase,
        width: '60mm',
        height: '60mm',
        padding: '4mm',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
      }}
    >
      <div style={{ fontSize: '8.5pt', fontWeight: 600, lineHeight: 1.15, overflowWrap: 'anywhere' }}>{data.headline}</div>
      <div style={{ marginTop: '2mm' }}>
        <QrSvg qr={data.rating} mm={38} label={tr ? 'Puan verme QR kodu' : 'Rating QR code'} />
      </div>
      <div style={{ fontSize: '6.5pt', color: MUTED, marginTop: '1.5mm', overflowWrap: 'anywhere', lineHeight: 1.2 }}>
        {data.businessName}
      </div>
    </div>
  );
}

/** 85 × 55 mm check presenter card: rating QR only. */
function CheckCard({ data }: { data: KitCardData }) {
  const tr = data.locale === 'tr';
  return (
    <div style={{ ...cellBase, width: '85mm', height: '55mm', padding: '6mm', display: 'flex', alignItems: 'center', gap: '4mm' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '2mm', background: data.accent }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '7.5pt', fontWeight: 500, color: MUTED, overflowWrap: 'anywhere' }}>{data.businessName}</div>
        <div style={{ fontSize: '12.5pt', fontWeight: 600, lineHeight: 1.12, marginTop: '1.5mm', overflowWrap: 'anywhere' }}>
          {data.headline}
        </div>
        <div style={{ fontSize: '7.5pt', color: MUTED, marginTop: '1.5mm', lineHeight: 1.3 }}>{data.subline}</div>
      </div>
      <QrSvg qr={data.rating} mm={36} label={tr ? 'Puan verme QR kodu' : 'Rating QR code'} />
    </div>
  );
}

export function KitCard({ format, data }: { format: PrintKitFormat; data: KitCardData }) {
  switch (format) {
    case 'table_tent':
      return <TentFace data={data} />;
    case 'stand_card':
      return <StandCard data={data} />;
    case 'sticker':
      return <Sticker data={data} />;
    case 'check_card':
      return <CheckCard data={data} />;
  }
}

/**
 * The printable A4 sheet: cells on a grid with light cut lines; the table
 * tent's upper face is upside down so both faces read right once folded.
 */
export function KitSheet({ format, data }: { format: PrintKitFormat; data: KitCardData }) {
  const spec = PRINT_KIT_FORMATS[format];
  const margin = sheetMargins(format);
  const sheet: CSSProperties = {
    width: `${A4.w}mm`,
    // A hair under A4 and no forced break: one sheet must print as one page
    // (rounding at 297 mm with a 0 margin can spill a blank second page).
    height: `${A4.h - 0.5}mm`,
    boxSizing: 'border-box',
    background: '#FFFFFF',
    position: 'relative',
    breakInside: 'avoid',
    overflow: 'hidden',
  };

  if (format === 'table_tent') {
    return (
      <div className="bz-kit-sheet" style={sheet}>
        <div style={{ transform: 'rotate(180deg)' }}>
          <TentFace data={data} />
        </div>
        <TentFace data={data} />
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: '148.5mm',
            borderTop: '0.3mm dashed #BDBDBD',
          }}
        />
      </div>
    );
  }

  const cells = Array.from({ length: spec.perSheet });
  return (
    <div className="bz-kit-sheet" style={{ ...sheet, padding: `${margin.y}mm ${margin.x}mm` }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${spec.cols}, ${spec.cellW}mm)`,
          gridAutoRows: `${spec.cellH}mm`,
        }}
      >
        {cells.map((_, i) => (
          <div key={i} style={{ position: 'relative' }}>
            <KitCard format={format} data={data} />
            {/* Cut line: a border overlay (outlines do not print reliably). */}
            <div
              aria-hidden="true"
              style={{ position: 'absolute', inset: 0, border: '0.25mm dashed #BDBDBD', pointerEvents: 'none' }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
