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

/** Where a code scanned inside the staff panel leads: only a door of our site counts, and only the path of it is used. */
export function readDoorAddress(value: string): { slug: string; href: string } | null {
  try {
    const url = new URL(value);
    const slug = /^\/mesai\/([a-z0-9-]{1,80})$/.exec(url.pathname)?.[1];
    return slug && (url.searchParams.has('k') || url.searchParams.has('t')) ? { slug, href: `${url.pathname}${url.search}` } : null;
  } catch {
    return null;
  }
}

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
  /** The business is closed on the active day. */
  holiday: boolean;
  week: DoorDay[];
  /** The week after, once a shift is planned there; empty until then. */
  next: DoorDay[];
  /** "24 sa 10 dk", or null before the first hour. */
  total: string | null;
  /** Time worked on the active day, null before the first minute. */
  activeTotal: string | null;
  /**
   * This phone has recorded something at the door for this person before.
   * Until then it only typed a number, and a four-digit number can be
   * guessed: earlier times, days off and sick days stay out.
   */
  proven: boolean;
  /**
   * The card says that earlier hours appear after the first scan. Goes by the
   * week's plan alone: shown only to people who have records or a sick day, the
   * sentence itself would tell.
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
  if (cell.state === 'off' && cell.holiday) return { note: tr ? 'Tatil' : 'Closed', attention: false };
  // Added that day after the hours had begun: the hours stand above, "not working" would contradict them.
  if (cell.state === 'off' && cell.joined) return { note: null, attention: false };
  if (cell.state === 'off' && cell.paused) return { note: tr ? 'Okutma kapalı' : 'Scanning off', attention: false };
  if (cell.state === 'off') return { note: tr ? 'Çalışma yok' : 'Not working', attention: false };
  return { note: null, attention: false };
}

/**
 * The day as the plan alone has it, for a phone that only typed a number: a
 * working day looks the same whether its owner came, was ill or stayed away,
 * and so does a closed one.
 */
function planNote(cell: DayCell<ReportShift>, locale: DoorLocale): { note: string | null; attention: boolean } {
  if (cell.plan && !cell.paused) return { note: null, attention: false };
  return dayNote({ ...cell, state: 'off', leave: null, late: 0, early: 0, joined: false }, locale);
}

export function toDoorPerson(input: {
  name: string;
  title: string | null;
  state: DoorState;
  activeDay: string;
  report: StaffReport<ReportShift>;
  next?: StaffReport<ReportShift> | null;
  locale: DoorLocale;
  /** This phone has recorded a scan of this person before. */
  proven: boolean;
  timeZone?: string;
}): DoorPerson {
  const { state, activeDay, report, locale, proven } = input;
  const timeZone = input.timeZone ?? resolveDisplayTimeZone();
  const active = report.days.find((cell) => cell.day === activeDay) ?? null;
  const plan = active?.plan ?? null;
  const row = (cell: DayCell<ReportShift>): DoorDay => {
    const ahead = cell.day > activeDay && (!proven || cell.shifts.length === 0);
    const base = { day: cell.day, label: weekdayLabel(cell.day, locale), active: cell.day === activeDay, ahead };
    // "09:00" of a coming day helps more than an empty row.
    const planned = { note: cell.plan ? `${clockAt(cell.plan.start, timeZone)} – ${clockAt(cell.plan.end, timeZone)}` : null, attention: false };
    if (!proven) return { ...base, in: null, out: null, ...(ahead && cell.plan ? planned : planNote(cell, locale)) };
    return {
      ...base,
      in: cell.firstIn ? clockAt(cell.firstIn, timeZone) : null,
      out: cell.lastOut ? clockAt(cell.lastOut, timeZone) : null,
      ...(ahead && cell.plan && cell.state !== 'leave' ? planned : dayNote(cell, locale)),
    };
  };
  return {
    name: input.name,
    firstName: firstNameOf(input.name),
    title: input.title,
    state: state.kind === 'in' ? { kind: 'in', since: proven ? clockAt(state.since, timeZone) : '', ask: state.ask } : { kind: 'out' },
    holiday: active?.holiday ?? false,
    plan: plan ? `${clockAt(plan.start, timeZone)} – ${clockAt(plan.end, timeZone)}` : null,
    week: report.days.map(row),
    next: input.next?.days.map(row) ?? [],
    total: proven && report.totals.minutes > 0 ? durationText(report.totals.minutes, locale) : null,
    activeTotal: proven && active && active.minutes > 0 ? durationText(active.minutes, locale) : null,
    proven,
    held: !proven && report.days.some((cell) => cell.day < activeDay && cell.plan !== null),
  };
}
