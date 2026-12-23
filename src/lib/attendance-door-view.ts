/**
 * What the door pages show a staff member about themselves (CLAUDE.md §68):
 * their time card of the week. Built on the server, every time already in
 * the business's time zone and the page's language. Pure.
 */
import {
  clockAt,
  durationText,
  type DayCell,
  type DoorState,
  type ReportShift,
  type StaffReport,
} from '@/lib/attendance';
import { resolveDisplayTimeZone } from '@/lib/timezone';

export type DoorLocale = 'tr' | 'en';

export interface DoorDay {
  day: string;
  /** "Pzt" / "Mon". */
  label: string;
  /** The working day the person is in (or would start now). */
  active: boolean;
  /** Still to come. */
  ahead: boolean;
  in: string | null;
  out: string | null;
  /** "12 dk geç", "Çıkış yok", "İzinli", "Kapalı". */
  note: string | null;
  /** The note is something to look at (late, missing), not just a fact. */
  attention: boolean;
}

export interface DoorPerson {
  name: string;
  firstName: string;
  title: string | null;
  state: { kind: 'out' } | { kind: 'in'; since: string; ask: boolean };
  /** "09:00 – 18:00" for the active day; null = not a working day. */
  plan: string | null;
  week: DoorDay[];
  /** "24 sa 10 dk", or null before the first hour. */
  total: string | null;
  /** Time worked on the active day, null before the first minute. */
  activeTotal: string | null;
  /**
   * The phone only typed a number so far: a four-digit number can be guessed,
   * so earlier hours, days off and sick days stay out until this phone has
   * recorded something at the door. False when there is nothing to hold back.
   */
  held: boolean;
}

export function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] ?? '';
}

const DAY_LABEL: Record<DoorLocale, Intl.DateTimeFormat> = {
  tr: new Intl.DateTimeFormat('tr-TR', { weekday: 'short', timeZone: 'UTC' }),
  en: new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' }),
};

export function weekdayLabel(day: string, locale: DoorLocale): string {
  return DAY_LABEL[locale].format(new Date(`${day}T00:00:00Z`));
}

function dayNote(cell: DayCell<ReportShift>, locale: DoorLocale): { note: string | null; attention: boolean } {
  const tr = locale === 'tr';
  if (cell.state === 'missing_out') return { note: tr ? 'Çıkış yok' : 'No scan out', attention: true };
  if (cell.late > 0) return { note: tr ? `${durationText(cell.late, 'tr')} geç` : `${durationText(cell.late, 'en')} late`, attention: true };
  if (cell.early > 0) return { note: tr ? `${durationText(cell.early, 'tr')} erken` : `${durationText(cell.early, 'en')} early`, attention: true };
  if (cell.state === 'leave') {
    return { note: cell.leave === 'sick' ? (tr ? 'Raporlu' : 'Sick leave') : tr ? 'İzinli' : 'Day off', attention: false };
  }
  if (cell.state === 'absent') return { note: tr ? 'Kayıt yok' : 'No record', attention: true };
  if (cell.state === 'off' && cell.paused) return { note: tr ? 'Okutma kapalı' : 'Scanning off', attention: false };
  if (cell.state === 'off') return { note: tr ? 'Çalışma yok' : 'Not working', attention: false };
  return { note: null, attention: false };
}

/** Says something about the person, not only about the plan. */
const isPersonal = (cell: DayCell<ReportShift>): boolean => cell.shifts.length > 0 || cell.leave !== null || cell.state === 'absent';

export function toDoorPerson(input: {
  name: string;
  title: string | null;
  state: DoorState;
  activeDay: string;
  report: StaffReport<ReportShift>;
  locale: DoorLocale;
  /** This phone has recorded a scan of this person before. */
  proven: boolean;
  timeZone?: string;
}): DoorPerson {
  const { state, activeDay, report, locale, proven } = input;
  const timeZone = input.timeZone ?? resolveDisplayTimeZone();
  const active = report.days.find((cell) => cell.day === activeDay) ?? null;
  const plan = active?.plan ?? null;
  return {
    name: input.name,
    firstName: firstNameOf(input.name),
    title: input.title,
    // The question about a forgotten way out needs the time; without it a phone that is new does not learn it.
    state: state.kind === 'in' ? { kind: 'in', since: proven || state.ask ? clockAt(state.since, timeZone) : '', ask: state.ask } : { kind: 'out' },
    plan: plan ? `${clockAt(plan.start, timeZone)} – ${clockAt(plan.end, timeZone)}` : null,
    week: report.days.map((cell): DoorDay => {
      const ahead = cell.day > activeDay && cell.shifts.length === 0;
      const base = { day: cell.day, label: weekdayLabel(cell.day, locale), active: cell.day === activeDay, ahead };
      // "09:00" of a coming day helps more than an empty row.
      const planned = { note: cell.plan ? `${clockAt(cell.plan.start, timeZone)} – ${clockAt(cell.plan.end, timeZone)}` : null, attention: false };
      if (!proven && isPersonal(cell)) {
        // A coming day off has to look like the other coming days: a blank row gives it away.
        const coming = cell.plan ? planned : dayNote({ ...cell, state: 'off', leave: null }, locale);
        return { ...base, in: null, out: null, ...(ahead ? coming : { note: null, attention: false }) };
      }
      return {
        ...base,
        in: cell.firstIn ? clockAt(cell.firstIn, timeZone) : null,
        out: cell.lastOut ? clockAt(cell.lastOut, timeZone) : null,
        ...(ahead && cell.plan && cell.state !== 'leave' ? planned : dayNote(cell, locale)),
      };
    }),
    total: proven && report.totals.minutes > 0 ? durationText(report.totals.minutes, locale) : null,
    activeTotal: proven && active && active.minutes > 0 ? durationText(active.minutes, locale) : null,
    held: !proven && report.days.some(isPersonal),
  };
}
