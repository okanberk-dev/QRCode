import type { PanelDay, PanelLocale, ReportView } from '@/lib/attendance-panel';
import { COPY, isAhead } from './attendance-copy';

type MarkKind = 'worked' | 'problem' | 'leave' | 'plan' | 'none';

export interface Mark {
  kind: MarkKind;
  late: boolean;
  early: boolean;
}

const plain = (kind: MarkKind): Mark => ({ kind, late: false, early: false });

export function markOf(day: PanelDay): Mark {
  switch (day.state) {
    case 'done':
    case 'inside':
      return { kind: 'worked', late: day.late > 0, early: day.early > 0 };
    case 'missing_out':
    case 'absent':
    case 'late':
      return plain('problem');
    case 'leave':
      return plain('leave');
    case 'waiting':
      return plain('plan');
    default:
      return plain('none');
  }
}

const LOOK: Record<MarkKind, string> = {
  worked: 'bg-pn-accent text-white',
  problem: 'border-[1.5px] border-pn-negative text-pn-negative',
  leave: 'bg-[#CFCFCF] text-pn-ink',
  plan: 'border-[1.5px] border-[#D9D9D9] text-pn-muted',
  none: 'text-pn-muted',
};

const DOT = 'absolute -right-[3px] h-2 w-2 rounded-full ring-2 ring-white max-sm:ring-[#F6F6F6]';

/**
 * A day as a small square: filled = worked, red dot on top = came late, red
 * ring below = left early, red outline = no way out or did not come, grey =
 * day off, pale outline = still to come, nothing = not a working day.
 * `number` writes the date into it (phones).
 */
export function DayMark({ kind, late, early, number, className = '' }: Mark & { number?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex items-center justify-center tabular-nums ${number === undefined ? 'h-[18px] w-[18px] rounded-[5px] @max-[900px]/month:h-3.5 @max-[900px]/month:w-3.5 @max-[900px]/month:rounded-[4px]' : 'h-8 w-8 rounded-[10px] text-[13px] font-medium'} ${LOOK[kind]} ${className}`}
    >
      {number ?? (kind === 'none' ? <span className="h-[3px] w-[3px] rounded-full bg-[#C4C4C4]" /> : null)}
      {late && <span className={`${DOT} -top-[3px] bg-pn-negative`} />}
      {early && <span className={`${DOT} -bottom-[3px] border-2 border-pn-negative bg-white`} />}
    </span>
  );
}

/** Explains the marks that are on the page, and only those. */
export function MarkLegend({ locale, view, className = '' }: { locale: PanelLocale; view: ReportView; className?: string }) {
  const { legend, workday } = COPY[locale];
  const marks = view.people.flatMap((person) => person.days.map(markOf));
  const items = [
    { ...plain('worked'), text: legend.worked, there: marks.some((mark) => mark.kind === 'worked') },
    { ...plain('worked'), late: true, text: legend.late, there: marks.some((mark) => mark.late) },
    { ...plain('worked'), early: true, text: legend.early, there: marks.some((mark) => mark.early) },
    { ...plain('problem'), text: legend.problem, there: marks.some((mark) => mark.kind === 'problem') },
    { ...plain('leave'), text: legend.leave, there: marks.some((mark) => mark.kind === 'leave') },
    { ...plain('plan'), text: isAhead(view) ? workday : legend.plan, there: marks.some((mark) => mark.kind === 'plan') },
  ].filter((item) => item.there);
  return (
    <ul className={`flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-pn-muted ${className}`}>
      {items.map((item) => (
        <li key={item.text} className="inline-flex items-center gap-2">
          <DayMark kind={item.kind} late={item.late} early={item.early} className="!h-3.5 !w-3.5 !rounded-[4px]" />
          {item.text}
        </li>
      ))}
    </ul>
  );
}
