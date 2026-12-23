import type { PanelDay, PanelLocale, ReportView } from '@/lib/attendance-panel';
import { COPY, isAhead } from './attendance-copy';

type MarkKind = 'worked' | 'problem' | 'leave' | 'plan' | 'none';

export function markOf(day: PanelDay): { kind: MarkKind; late: boolean } {
  const late = day.late > 0;
  switch (day.state) {
    case 'done':
    case 'inside':
      return { kind: 'worked', late };
    case 'missing_out':
    case 'absent':
    case 'late':
      return { kind: 'problem', late: false };
    case 'leave':
      return { kind: 'leave', late: false };
    case 'waiting':
      return { kind: 'plan', late: false };
    default:
      return { kind: 'none', late: false };
  }
}

const LOOK: Record<MarkKind, string> = {
  worked: 'bg-pn-accent text-white',
  problem: 'border-[1.5px] border-[#D92D20] text-[#D92D20]',
  leave: 'bg-[#CFCFCF] text-pn-ink',
  plan: 'border-[1.5px] border-[#D9D9D9] text-[#737373]',
  none: 'text-[#737373]',
};

/**
 * A day as a small square: filled = worked, red dot = came late, red outline =
 * no way out or did not come, grey = day off, pale outline = still to come,
 * nothing = not a working day. `number` writes the date into it (phones).
 */
export function DayMark({ kind, late, number, className = '' }: { kind: MarkKind; late: boolean; number?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex items-center justify-center tabular-nums ${number === undefined ? 'h-[18px] w-[18px] rounded-[5px] @max-[900px]/month:h-3.5 @max-[900px]/month:w-3.5 @max-[900px]/month:rounded-[4px]' : 'h-8 w-8 rounded-[10px] text-[13px] font-medium'} ${LOOK[kind]} ${className}`}
    >
      {number ?? (kind === 'none' ? <span className="h-[3px] w-[3px] rounded-full bg-[#C4C4C4]" /> : null)}
      {late && <span className="absolute -right-[3px] -top-[3px] h-2 w-2 rounded-full bg-[#D92D20] ring-2 ring-white max-sm:ring-[#F6F6F6]" />}
    </span>
  );
}

/** Only the marks that can be on the page: nothing has been worked in a period that lies ahead. */
export function MarkLegend({ locale, view, className = '' }: { locale: PanelLocale; view: ReportView; className?: string }) {
  const { legend, workday } = COPY[locale];
  const items: { kind: MarkKind; late: boolean; text: string }[] = [
    ...(isAhead(view)
      ? []
      : [
          { kind: 'worked' as const, late: false, text: legend.worked },
          { kind: 'worked' as const, late: true, text: legend.late },
          { kind: 'problem' as const, late: false, text: legend.problem },
        ]),
    { kind: 'leave', late: false, text: legend.leave },
    ...(view.today < view.to ? [{ kind: 'plan' as const, late: false, text: isAhead(view) ? workday : legend.plan }] : []),
  ];
  return (
    <ul className={`flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-[#737373] ${className}`}>
      {items.map((item) => (
        <li key={item.text} className="inline-flex items-center gap-2">
          <DayMark kind={item.kind} late={item.late} className="!h-3.5 !w-3.5 !rounded-[4px]" />
          {item.text}
        </li>
      ))}
    </ul>
  );
}
