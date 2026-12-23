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
  if (cell.state === 'off') return { note: tr ? 'Çalışma yok' : 'Not working', attention: false };
  return { note: null, attention: false };
}

export function toDoorPerson(input: {
  name: string;
  title: string | null;
  state: DoorState;
  activeDay: string;
  report: StaffReport<ReportShift>;
  locale: DoorLocale;
  timeZone?: string;
}): DoorPerson {
  const { state, activeDay, report, locale } = input;
  const timeZone = input.timeZone ?? resolveDisplayTimeZone();
  const active = report.days.find((cell) => cell.day === activeDay) ?? null;
  const plan = active?.plan ?? null;
  return {
    name: input.name,
    firstName: firstNameOf(input.name),
    title: input.title,
    state: state.kind === 'in' ? { kind: 'in', since: clockAt(state.since, timeZone), ask: state.ask } : { kind: 'out' },
    plan: plan ? `${clockAt(plan.start, timeZone)} – ${clockAt(plan.end, timeZone)}` : null,
    week: report.days.map((cell) => {
      const ahead = cell.day > activeDay && cell.shifts.length === 0;
      return {
        day: cell.day,
        label: weekdayLabel(cell.day, locale),
        active: cell.day === activeDay,
        ahead,
        in: cell.firstIn ? clockAt(cell.firstIn, timeZone) : null,
        out: cell.lastOut ? clockAt(cell.lastOut, timeZone) : null,
        // "09:00" of a coming day helps more than an empty row.
        ...(ahead && cell.plan && cell.state !== 'leave'
          ? { note: `${clockAt(cell.plan.start, timeZone)} – ${clockAt(cell.plan.end, timeZone)}`, attention: false }
          : dayNote(cell, locale)),
      };
    }),
    total: report.totals.minutes > 0 ? durationText(report.totals.minutes, locale) : null,
    activeTotal: active && active.minutes > 0 ? durationText(active.minutes, locale) : null,
  };
}
