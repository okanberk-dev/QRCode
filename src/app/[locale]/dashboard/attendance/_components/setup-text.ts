/**
 * Pure helpers of the staff list, the setup and the printed sheets
 * (CLAUDE.md §68): the week as the form holds it, the message that carries
 * someone's number, the week in words. No React, no browser API.
 */
import { ATTENDANCE_LIMITS, clockText, parseClock, parseStaffLines } from '@/lib/attendance';
import type { PanelLocale, PanelSettings, PanelStaff } from '@/lib/attendance-panel';
import { staffPhone } from '@/lib/attendance-phone';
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

// ─── the number, sent to its owner ────────────────────────────────────────

/** "Örnek Kafe'de", "Bistro Park'ta": the suffix follows the last vowel and the last consonant. */
function inBusiness(name: string): string {
  const word = name.trim().toLocaleLowerCase('tr');
  const last = word.at(-1) ?? '';
  const vowel = [...word].reverse().find((letter) => 'aıoueiöü'.includes(letter));
  // A name that ends in a digit or a sign has no safe suffix.
  if (!vowel || !/\p{L}/u.test(last)) return `${name.trim()} işletmesinde`;
  return `${name.trim()}'${'fstkçşhp'.includes(last) ? 't' : 'd'}${'aıou'.includes(vowel) ? 'a' : 'e'}`;
}

export function inviteMessage(person: { name: string; code: string }, businessName: string, locale: PanelLocale): string {
  const first = person.name.trim().split(/\s+/)[0];
  return locale === 'tr'
    ? `Merhaba ${first}, ${inBusiness(businessName)} giriş çıkışlar artık kapıdaki QR kodla yapılıyor. Personel numaranız: ${person.code}. Kapıdaki kodu telefonunuzun kamerasıyla okutun, numaranızı bir kez yazın.`
    : `Hello ${first}, at ${businessName.trim()} you now check in and out with the QR code at the door. Your staff number is ${person.code}. Scan the code at the door with your phone camera and type your number once.`;
}

export function whatsAppLink(phone: string, message: string): string {
  return `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
}

// ─── adding people ────────────────────────────────────────────────────────

export interface PersonRow {
  id: number;
  name: string;
  title: string;
  phone: string;
}

export interface PeopleDraft {
  mode: 'rows' | 'list';
  rows: PersonRow[];
  /** One person per line, job and phone after commas. */
  list: string;
}

export interface NewPerson {
  name: string;
  title: string | null;
  phone: string | null;
}

let nextRow = 0;
export const emptyRow = (): PersonRow => ({ id: (nextRow += 1), name: '', title: '', phone: '' });
export const emptyPeople = (): PeopleDraft => ({ mode: 'rows', rows: [emptyRow(), emptyRow()], list: '' });

const isBlank = (row: PersonRow) => !row.name.trim() && !row.title.trim() && !row.phone.trim();

export type RowIssue = 'name' | 'phone';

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

/** Everyone in the form: the filled rows, then the pasted list. */
export function checkPeople(draft: PeopleDraft): PeopleCheck {
  const issues = new Map<number, RowIssue>();
  const filled = draft.rows.filter((row) => !isBlank(row));
  for (const row of filled) {
    if (!row.name.trim()) issues.set(row.id, 'name');
    else if (row.phone.trim() && !staffPhone(row.phone)) issues.set(row.id, 'phone');
  }
  const listed = parseStaffLines(draft.list);
  // Pasted lines have no row yet; with something to correct the list becomes rows (see submit), and these get their own ids.
  listed.forEach((line, index) => {
    if (line.phone && !staffPhone(line.phone)) issues.set(-1 - index, 'phone');
  });
  const people = [
    ...filled.map((row) => ({ name: row.name.trim(), title: row.title.trim() || null, phone: row.phone.trim() || null })),
    ...listed,
  ];
  return { people, issues, rowIds: filled.map((row) => row.id), tooMany: isCut(draft.list, listed.length) || people.length > ATTENDANCE_LIMITS.bulkMax };
}

/** The pasted list becomes rows, where every field can be corrected. A list over the limit stays a list: it has to be shortened first. */
export function listToRows(draft: PeopleDraft): PeopleDraft {
  const listed = parseStaffLines(draft.list);
  if (isCut(draft.list, listed.length)) return draft;
  const lines = listed.map((line) => ({ ...emptyRow(), name: line.name, title: line.title ?? '', phone: line.phone ?? '' }));
  if (lines.length === 0) return { ...draft, mode: 'rows' };
  return { mode: 'rows', rows: [...draft.rows.filter((row) => !isBlank(row)), ...lines], list: '' };
}

// ─── first and last day ───────────────────────────────────────────────────

const later = (a: string, b: string) => (a > b ? a : b);
const earlier = (a: string, b: string) => (a < b ? a : b);

/** The days that can be the first one, a year back and 60 days ahead as on the server; not after a day they already worked. */
export function firstDayChoice(today: string, person?: Pick<PanelStaff, 'startedOn' | 'records'>): { min: string; max: string } {
  const min = shiftDayKey(today, -366);
  const max = shiftDayKey(today, ATTENDANCE_LIMITS.leaveDaysMax);
  if (!person) return { min, max };
  // The day it is now stays within reach, whatever it is.
  return { min: earlier(min, person.startedOn), max: later(earlier(max, person.records?.firstShift ?? max), person.startedOn) };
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
