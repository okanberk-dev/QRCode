'use client';

/**
 * Slips: one per person, ten on an A4 sheet with cut lines. Handed out once.
 * With a way into the panel they carry its code or password (CLAUDE.md §69),
 * otherwise the three steps for the door: the sign is at the door, the slip
 * is in the pocket.
 */
import { useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import type { PanelLocale, PanelStaff } from '@/lib/attendance-panel';
import { sheetStyle, usePrintHost } from '@/components/panel/print/usePrintHost';
import { accessCopy } from './access-copy';
import { PRINT_FONT } from './DoorPoster';
import { CODE_FONT, QrImage, qrShapeOf, type QrShape } from './setup-kit';
import { setupCopy } from './setup-copy';
import { slipSheets } from './setup-text';

export type SlipPerson = Pick<PanelStaff, 'id' | 'name' | 'title' | 'code'> & {
  way?: { kind: 'link'; url: string; until: string } | { kind: 'password'; url: string; who: string; password: string } | { kind: 'number' };
};

const oneLine: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };

const quiet: CSSProperties = { fontSize: '8pt', lineHeight: 1.3, color: '#4A4A4A' };

function Slip({ person, businessName, locale, qr }: { person: SlipPerson; businessName: string; locale: PanelLocale; qr: QrShape | null }) {
  const t = setupCopy(locale).slip;
  const { way } = person;
  const link = way?.kind === 'link' && qr ? way : null;
  const password = way?.kind === 'password' ? way : null;
  return (
    <div
      style={{
        boxSizing: 'border-box',
        position: 'relative',
        width: '95mm',
        height: '54mm',
        padding: '5.5mm 6.5mm 5mm',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: '#FFFFFF',
        color: '#111110',
        fontFamily: PRINT_FONT,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '5mm' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '13pt', fontWeight: 600, lineHeight: 1.15, display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: link || password ? 2 : 3, overflow: 'hidden', overflowWrap: 'anywhere' }}>
            {person.name}
          </div>
          <div style={{ ...oneLine, marginTop: '0.8mm', fontSize: '8.5pt', lineHeight: 1.3, color: '#4A4A4A' }}>{businessName}</div>
        </div>
        <div style={{ flexShrink: 0, textAlign: 'right' }}>
          <div style={{ fontFamily: CODE_FONT, fontSize: link || password ? '17pt' : '25pt', fontWeight: 600, lineHeight: 1, letterSpacing: '0.04em' }}>{person.code}</div>
          <div style={{ ...quiet, marginTop: '1.2mm', lineHeight: 1.2 }}>{link || password ? accessCopy(locale).slip.door : t.number}</div>
        </div>
      </div>
      {link && qr ? (
        <PanelCode link={link} qr={qr} locale={locale} />
      ) : password ? (
        <PanelPassword way={password} locale={locale} />
      ) : (
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '1mm', fontSize: '9pt', lineHeight: 1.25 }}>
          {t.steps.map((step, index) => (
            <li key={step} style={{ display: 'grid', gridTemplateColumns: '4.5mm 1fr' }}>
              <span style={{ fontWeight: 700 }}>{index + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      )}
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, border: '0.25mm dashed #BDBDBD' }} />
    </div>
  );
}

/** The person's own code: scanned once, their panel is open. */
function PanelCode({ link, qr, locale }: { link: { until: string }; qr: QrShape; locale: PanelLocale }) {
  const t = accessCopy(locale).slip;
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4.5mm' }}>
      <QrImage shape={qr} size="25mm" label="" />
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '9pt', lineHeight: 1.3 }}>{t.scan}</div>
        <div style={{ ...quiet, marginTop: '1.5mm' }}>{t.until(link.until)}</div>
      </div>
    </div>
  );
}

function PanelPassword({ way, locale }: { way: { url: string; who: string; password: string }; locale: PanelLocale }) {
  const t = accessCopy(locale).slip;
  // Typed by hand: the short address of the panel, not the one with the business in it.
  const address = way.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/giris.*$/, '');
  const rows = [
    [t.signIn, address],
    [t.who, way.who],
    [t.password, way.password],
  ];
  return (
    <div style={{ display: 'grid', gap: '1.1mm' }}>
      {rows.map(([name, value], index) => (
        <div key={name} style={{ display: 'grid', gridTemplateColumns: '31mm 1fr', alignItems: 'baseline', gap: '2mm' }}>
          <span style={quiet}>{name}</span>
          <span style={{ ...oneLine, fontFamily: index === 0 ? undefined : CODE_FONT, fontSize: index === 2 ? '12pt' : '9.5pt', fontWeight: 600, lineHeight: 1.25 }}>{value}</span>
        </div>
      ))}
    </div>
  );
}

export function StaffSlips({ people, businessName, locale, codes }: { people: readonly SlipPerson[]; businessName: string; locale: PanelLocale; codes?: ReadonlyMap<string, QrShape> }) {
  const sheets = slipSheets(people);
  return (
    <>
      {sheets.map((sheet, index) => (
        <div key={sheet[0].id} style={{ ...sheetStyle(index === sheets.length - 1), padding: '13.25mm 10mm' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 95mm)', gridAutoRows: '54mm' }}>
            {sheet.map((person) => (
              <Slip key={person.id} person={person} businessName={businessName} locale={locale} qr={codes?.get(person.id) ?? null} />
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

/** Prints a slip for each of these people. */
export function PrintSlipsButton({
  people,
  businessName,
  locale,
  label,
  disabled = false,
  onPrinted,
  className = 'bz-btn',
}: {
  people: readonly SlipPerson[];
  businessName: string;
  locale: PanelLocale;
  label?: string;
  disabled?: boolean;
  onPrinted?: () => void;
  className?: string;
}) {
  const { host, print } = usePrintHost();
  const [codes, setCodes] = useState<ReadonlyMap<string, QrShape>>(new Map());
  const start = async () => {
    // Every code is drawn before the browser takes its picture of the sheet.
    const drawn = await Promise.all(
      people.flatMap(({ id, way }) => (way?.kind === 'link' ? [qrShapeOf(way.url).then((shape): [string, QrShape] => [id, shape])] : [])),
    ).catch(() => []);
    setCodes(new Map(drawn));
    print();
    onPrinted?.();
  };
  return (
    <>
      <button type="button" className={className} disabled={disabled || people.length === 0 || host !== null} onClick={() => void start()}>
        <Printer size={16} aria-hidden="true" />
        {label ?? setupCopy(locale).printSlips}
      </button>
      {host && createPortal(<StaffSlips people={people} businessName={businessName} locale={locale} codes={codes} />, host)}
    </>
  );
}
