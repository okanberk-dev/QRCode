/**
 * Pure helpers of the staff list, the setup and the printed sheets
 * (CLAUDE.md §68): the week as the form holds it, the people typed into it,
 * the week in words. No React, no browser API.
 */
import { ATTENDANCE_LIMITS, clockText, parseClock, parseStaffLines } from '@/lib/attendance';
import type { PanelLocale, PanelSettings, PanelStaff } from '@/lib/attendance-panel';
import { staffPhone } from '@/lib/attendance-phone';
import { staffEmail } from '@/lib/staff-access';
import { shiftDayKey } from '@/lib/period-window';

type WeekJson = PanelSettings['hours'];

// ─── the week in a form ───────────────────────────────────────────────────

/** One row of the hours form. The times stay as typed, so an empty field is possible. */
export interface DayDraft {
  open: boolean;
  start: string;
  end: string;
}

export function weekDraft(hours: WeekJson): DayDraft[] {
  // A closed day already carries the usual hours: switching it on needs no typing.
  const usual = hours.find((day) => day !== null) ?? [540, 1080];
  return hours.map((day) => {
    const [start, end] = day ?? usual;
    return { open: day !== null, start: clockText(start), end: clockText(end) };
  });
}

/** Like parseClock, and "8" is 08:00, "24:00" is midnight. */
export function readClock(text: string): number | null {
  const typed = text.trim();
  if (/^24([:.]?00)?$/.test(typed)) return 0;
  return parseClock(/^\d{1,2}$/.test(typed) ? `${typed}:00` : typed);
}

export type DayIssue = 'missing' | 'same';

export function dayIssue(day: DayDraft): DayIssue | null {
  if (!day.open) return null;
  const start = readClock(day.start);
  const end = readClock(day.end);
  if (start === null || end === null) return 'missing';
  return start === end ? 'same' : null;
}

/** The shift runs past midnight. */
export function endsNextDay(day: DayDraft): boolean {
  const start = readClock(day.start);
  const end = readClock(day.end);
  return start !== null && end !== null && end < start;
}

/** What is sent to the server; null while a row is not finished. */
export function draftHours(week: readonly DayDraft[]): WeekJson | null {
  if (week.some((day) => dayIssue(day) !== null)) return null;
  return week.map((day) => (day.open ? [readClock(day.start)!, readClock(day.end)!] : null));
}

export function sameHours(a: WeekJson | null, b: WeekJson | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Monday's times on every row; which days are open stays as it is. */
export function copyMonday(week: readonly DayDraft[]): DayDraft[] {
  const { start, end } = week[0];
  return week.map((day) => ({ ...day, start, end }));
}

export const WEEKDAYS: Record<PanelLocale, readonly string[]> = {
  tr: ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'],
  en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
};
const SHORT_DAYS: Record<PanelLocale, readonly string[]> = {
  tr: ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
};

/** "Pzt – Cum, 10:00 – 19:00"; hours that differ from day to day are only counted. */
export function weekText(hours: WeekJson, locale: PanelLocale): string {
  const open = hours.flatMap((day, index) => (day ? [{ index, text: `${clockText(day[0])} – ${clockText(day[1])}` }] : []));
  if (open.length === 0) return locale === 'tr' ? 'Çalışma günü yok' : 'No working day';
  if (new Set(open.map((day) => day.text)).size > 1) {
    return locale === 'tr' ? `Haftada ${open.length} gün, saatler değişiyor` : `${open.length} days a week, hours vary`;
  }
  const names = SHORT_DAYS[locale];
  const first = open[0].index;
  const last = open[open.length - 1].index;
  const inARow = open.length > 2 && last - first === open.length - 1;
  const days = open.length === 7 ? (locale === 'tr' ? 'Her gün' : 'Every day') : inARow ? `${names[first]} – ${names[last]}` : open.map((day) => names[day.index]).join(', ');
  return `${days}, ${open[0].text}`;
}

// ─── adding people ────────────────────────────────────────────────────────

export interface PersonRow {
  id: number;
  name: string;
  title: string;
  /** A phone number, an e-mail address or both: whatever the business has. */
  contact: string;
}

export interface PeopleDraft {
  mode: 'rows' | 'list';
  rows: PersonRow[];
  /** One person per line, job and contact after commas. */
  list: string;
}

export interface NewPerson {
  name: string;
  title: string | null;
  phone: string | null;
  email: string | null;
}

let nextRow = 0;
export const emptyRow = (): PersonRow => ({ id: (nextRow += 1), name: '', title: '', contact: '' });
export const emptyPeople = (): PeopleDraft => ({ mode: 'rows', rows: [emptyRow(), emptyRow()], list: '' });

const isBlank = (row: PersonRow) => !row.name.trim() && !row.title.trim() && !row.contact.trim();

/** A draft that was kept on this device; null when there is nothing in it to go on with. */
export function readPeopleDraft(kept: unknown): PeopleDraft | null {
  const from = (kept && typeof kept === 'object' ? kept : {}) as Partial<Record<keyof PeopleDraft, unknown>>;
  const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');
  const rows = (Array.isArray(from.rows) ? from.rows : [])
    .slice(0, ATTENDANCE_LIMITS.bulkMax)
    .map((row) => (row ?? {}) as Partial<Record<keyof PersonRow, unknown>>)
    // New row numbers: the kept ones could meet those of this page.
    .map((row): PersonRow => ({ ...emptyRow(), name: text(row.name, ATTENDANCE_LIMITS.nameMax), title: text(row.title, ATTENDANCE_LIMITS.titleMax), contact: text(row.contact, 300) }))
    .filter((row) => !isBlank(row));
  const list = text(from.list, 20_000);
  if (rows.length === 0 && !list.trim()) return null;
  return { mode: from.mode === 'list' ? 'list' : 'rows', rows: rows.length > 0 ? rows : [emptyRow(), emptyRow()], list };
}

/** One field for both: "0532 123 45 67", "ayse@example.com" or the two of them. `ok` is false when something in it is neither. */
export function readContact(text: string): { phone: string | null; email: string | null; ok: boolean } {
  const address = /[^\s,;]*@[^\s,;]*/.exec(text)?.[0] ?? null;
  const rest = (address ? text.replace(address, ' ') : text).replace(/^[\s,;]+|[\s,;]+$/g, '');
  const email = address && staffEmail(address);
  const phone = rest && staffPhone(rest);
  return { phone: phone || null, email: email || null, ok: (!address || Boolean(email)) && (!rest || Boolean(phone)) };
}

export type RowIssue = 'name' | 'contact' | 'taken';

export interface PeopleCheck {
  people: NewPerson[];
  /** By row id. */
  issues: ReadonlyMap<number, RowIssue>;
  /** Row id of each entry of `people` that came from a row. */
  rowIds: number[];
  tooMany: boolean;
}

/** parseStaffLines stops at the limit; the lines after it must not disappear silently. */
const isCut = (list: string, listed: number) => listed === ATTENDANCE_LIMITS.bulkMax && list.split(/\r?\n/).filter((line) => line.trim()).length > listed;

/** What the contact field of a pasted line holds, the way it was written. */
const contactOf = (line: { phone: string | null; email: string | null }) => [line.phone, line.email].filter(Boolean).join(', ');

/** Everyone in the form: the filled rows, then the pasted list. */
export function checkPeople(draft: PeopleDraft): PeopleCheck {
  const issues = new Map<number, RowIssue>();
  const people: NewPerson[] = [];
  const read = (id: number, { name, title, contact }: Omit<PersonRow, 'id'>) => {
    const { phone, email, ok } = readContact(contact);
    if (!name.trim()) issues.set(id, 'name');
    else if (!ok) issues.set(id, 'contact');
    // One address belongs to one person of the business.
    else if (email && people.some((other) => other.email === email)) issues.set(id, 'taken');
    people.push({ name: name.trim(), title: title.trim() || null, phone, email });
  };
  const filled = draft.rows.filter((row) => !isBlank(row));
  for (const row of filled) read(row.id, row);
  // Pasted lines have no row yet; with something to correct the list becomes rows (see submit), and these get their own ids.
  const listed = parseStaffLines(draft.list);
  listed.forEach((line, index) => read(-1 - index, { name: line.name, title: line.title ?? '', contact: contactOf(line) }));
  return { people, issues, rowIds: filled.map((row) => row.id), tooMany: isCut(draft.list, listed.length) || people.length > ATTENDANCE_LIMITS.bulkMax };
}

/** The pasted list becomes rows, where every field can be corrected. A list over the limit stays a list: it has to be shortened first. */
export function listToRows(draft: PeopleDraft): PeopleDraft {
  const listed = parseStaffLines(draft.list);
  if (isCut(draft.list, listed.length)) return draft;
  const lines = listed.map((line) => ({ ...emptyRow(), name: line.name, title: line.title ?? '', contact: contactOf(line) }));
  if (lines.length === 0) return { ...draft, mode: 'rows' };
  return { mode: 'rows', rows: [...draft.rows.filter((row) => !isBlank(row)), ...lines], list: '' };
}

// ─── first and last day ───────────────────────────────────────────────────

const later = (a: string, b: string) => (a > b ? a : b);
const earlier = (a: string, b: string) => (a < b ? a : b);

/** The days that can be the first one, a year back and 60 days ahead as on the server. The day it is now stays within reach, whatever it is. */
export function firstDayChoice(today: string, person?: Pick<PanelStaff, 'startedOn'>): { min: string; max: string } {
  const min = shiftDayKey(today, -366);
  const max = shiftDayKey(today, ATTENDANCE_LIMITS.leaveDaysMax);
  return person ? { min: earlier(min, person.startedOn), max: later(max, person.startedOn) } : { min, max };
}

/**
 * The days that can be the last one: not before the first day, not before a
 * day they were here, and never ahead of today (a shift that began tonight
 * can already belong to tomorrow). `usual` = the last day there is something
 * of them. Null = entered ahead and never began.
 */
export function lastDayChoice(
  person: Pick<PanelStaff, 'startedOn' | 'endedOn' | 'records'>,
  today: string,
): { min: string; max: string; usual: string } | null {
  if (person.startedOn > today) return null;
  const min = later(person.records?.lastShift ?? person.startedOn, person.startedOn);
  const max = later(today, min);
  return { min, max, usual: earlier(max, later(min, person.endedOn ?? person.records?.last ?? min)) };
}

// ─── number slips ─────────────────────────────────────────────────────────

export const SLIPS_PER_SHEET = 10;

export function slipSheets<T>(people: readonly T[]): T[][] {
  const sheets: T[][] = [];
  for (let i = 0; i < people.length; i += SLIPS_PER_SHEET) sheets.push(people.slice(i, i + SLIPS_PER_SHEET));
  return sheets;
}
