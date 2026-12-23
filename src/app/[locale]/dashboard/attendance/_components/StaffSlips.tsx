'use client';

/**
 * Number slips: one per person, ten on an A4 sheet with cut lines. Handed
 * out once; the three steps are on them because the sign is at the door and
 * the slip is in the pocket.
 */
import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import type { PanelLocale, PanelStaff } from '@/lib/attendance-panel';
import { sheetStyle, usePrintHost } from '@/components/panel/print/usePrintHost';
import { PRINT_FONT } from './DoorPoster';
import { CODE_FONT } from './setup-kit';
import { setupCopy } from './setup-copy';
import { slipSheets } from './setup-text';

type SlipPerson = Pick<PanelStaff, 'id' | 'name' | 'title' | 'code'>;

const oneLine: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };

function Slip({ person, businessName, locale }: { person: SlipPerson; businessName: string; locale: PanelLocale }) {
  const t = setupCopy(locale).slip;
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
          <div style={{ fontSize: '13pt', fontWeight: 600, lineHeight: 1.15, display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 3, overflow: 'hidden', overflowWrap: 'anywhere' }}>
            {person.name}
          </div>
          <div style={{ ...oneLine, marginTop: '0.8mm', fontSize: '8.5pt', lineHeight: 1.3, color: '#4A4A4A' }}>{businessName}</div>
        </div>
        <div style={{ flexShrink: 0, textAlign: 'right' }}>
          <div style={{ fontFamily: CODE_FONT, fontSize: '25pt', fontWeight: 600, lineHeight: 1, letterSpacing: '0.04em' }}>{person.code}</div>
          <div style={{ marginTop: '1.2mm', fontSize: '8pt', lineHeight: 1.2, color: '#4A4A4A' }}>{t.number}</div>
        </div>
      </div>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '1mm', fontSize: '9pt', lineHeight: 1.25 }}>
        {t.steps.map((step, index) => (
          <li key={step} style={{ display: 'grid', gridTemplateColumns: '4.5mm 1fr' }}>
            <span style={{ fontWeight: 700 }}>{index + 1}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, border: '0.25mm dashed #BDBDBD' }} />
    </div>
  );
}

export function StaffSlips({ people, businessName, locale }: { people: readonly SlipPerson[]; businessName: string; locale: PanelLocale }) {
  const sheets = slipSheets(people);
  return (
    <>
      {sheets.map((sheet, index) => (
        <div key={sheet[0].id} style={{ ...sheetStyle(index === sheets.length - 1), padding: '13.25mm 10mm' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 95mm)', gridAutoRows: '54mm' }}>
            {sheet.map((person) => (
              <Slip key={person.id} person={person} businessName={businessName} locale={locale} />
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
  className = 'bz-btn',
}: {
  people: readonly SlipPerson[];
  businessName: string;
  locale: PanelLocale;
  label?: string;
  className?: string;
}) {
  const { host, print } = usePrintHost();
  return (
    <>
      <button type="button" className={className} disabled={people.length === 0 || host !== null} onClick={print}>
        <Printer size={16} aria-hidden="true" />
        {label ?? setupCopy(locale).printSlips}
      </button>
      {host && createPortal(<StaffSlips people={people} businessName={businessName} locale={locale} />, host)}
    </>
  );
}
