/**
 * The hours as a table file (CLAUDE.md §68). Pure: the numbers come from the
 * report the owner sees, this only writes them down. One line per person and
 * day, then one line with the totals of each person.
 *
 * Turkish spreadsheets split a CSV at ";" (the comma is their decimal sign),
 * English ones at ",".
 */
import { csvCell } from '@/lib/csv-safe';
import type { PanelDay, PanelLocale, PanelPerson, ReportView } from '@/lib/attendance-panel';

export interface AttendanceCsvInput {
  report: Pick<ReportView, 'from' | 'to' | 'today' | 'people'>;
  /** Since when and until when each person works here; days outside are left out. */
  employment: readonly { id: string; startedOn: string; endedOn: string | null }[];
  locale: PanelLocale;
}

const COPY = {
  tr: {
    header: ['Ad soyad', 'Görev', 'Tarih', 'Gün', 'Planlanan giriş', 'Planlanan çıkış', 'Giriş', 'Çıkış', 'Çalışma (dk)', 'Geç (dk)', 'Erken çıkış (dk)', 'Fazla mesai (dk)', 'Durum', 'Not'],
    states: {
      done: 'Geldi',
      inside: 'İçeride',
      missing_out: 'Çıkış yok',
      waiting: 'Bekleniyor',
      late: 'Henüz gelmedi',
      absent: 'Gelmedi',
      off: 'Çalışma günü değil',
    },
    leave: 'İzinli',
    sick: 'Raporlu',
    extra: 'plan dışı',
    holiday: 'Tatil',
    joined: 'Henüz listede değildi',
    paused: 'Okutma kapalı',
    byHand: 'Elle düzeltildi',
    stays: 'Giriş çıkışlar',
    total: 'Toplam',
    planned: (minutes: number) => `Planlanan ${minutes} dk`,
    counts: {
      workedDays: (n: number) => `${n} gün geldi`,
      lateCount: (n: number) => `${n} kez geç kaldı`,
      earlyCount: (n: number) => `${n} kez erken çıktı`,
      absentCount: (n: number) => `${n} gün gelmedi`,
      missingOutCount: (n: number) => `${n} gün çıkış yok`,
      leaveCount: (n: number) => `${n} gün izinli`,
      sickCount: (n: number) => `${n} gün raporlu`,
    },
  },
  en: {
    header: ['Name', 'Job', 'Date', 'Day', 'Planned start', 'Planned end', 'In', 'Out', 'Worked (min)', 'Late (min)', 'Left early (min)', 'Overtime (min)', 'Status', 'Note'],
    states: {
      done: 'Came in',
      inside: 'Inside',
      missing_out: 'No scan out',
      waiting: 'Expected',
      late: 'Not here yet',
      absent: 'Absent',
      off: 'Not a working day',
    },
    leave: 'Day off',
    sick: 'Sick',
    extra: 'not planned',
    holiday: 'Closed',
    joined: 'Not on the list yet',
    paused: 'Scanning was off',
    byHand: 'Corrected by hand',
    stays: 'Stays',
    total: 'Total',
    planned: (minutes: number) => `Planned ${minutes} min`,
    counts: {
      workedDays: (n: number) => `came in on ${n} ${n === 1 ? 'day' : 'days'}`,
      lateCount: (n: number) => `late ${n} ${n === 1 ? 'time' : 'times'}`,
      earlyCount: (n: number) => `left early ${n} ${n === 1 ? 'time' : 'times'}`,
      absentCount: (n: number) => `absent on ${n} ${n === 1 ? 'day' : 'days'}`,
      missingOutCount: (n: number) => `no scan out on ${n} ${n === 1 ? 'day' : 'days'}`,
      leaveCount: (n: number) => `off on ${n} ${n === 1 ? 'day' : 'days'}`,
      sickCount: (n: number) => `sick on ${n} ${n === 1 ? 'day' : 'days'}`,
    },
  },
} as const;

type Copy = (typeof COPY)[PanelLocale];
type Cell = string | number | null;

/** Made once: a formatter per row took half a second for a large team's month. */
const WEEKDAY: Record<PanelLocale, Intl.DateTimeFormat> = {
  tr: new Intl.DateTimeFormat('tr-TR', { weekday: 'long', timeZone: 'UTC' }),
  en: new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }),
};
const weekday = (day: string, locale: PanelLocale): string => WEEKDAY[locale].format(new Date(`${day}T00:00:00Z`));

function statusOf(day: PanelDay, copy: Copy, locale: PanelLocale): string {
  const off = day.leave === 'sick' ? copy.sick : copy.leave;
  const small = (text: string) => text.toLocaleLowerCase(locale);
  // A closed day inside somebody's time off is not counted as a used day, and says so.
  if (day.state === 'leave') return day.plan ? off : `${off}, ${small(day.holiday ? copy.holiday : copy.states.off)}`;
  if (day.state === 'off' && day.holiday) return copy.holiday;
  if (day.state === 'off' && (day.joined || day.paused)) return day.joined ? copy.joined : copy.paused;
  const words: string[] = [copy.states[day.state]];
  if (day.leave) words.push(small(off));
  else if (day.extra) words.push(day.holiday ? small(copy.holiday) : copy.extra);
  return words.join(', ');
}

function noteOf(day: PanelDay, copy: Copy): string {
  const parts: string[] = [];
  // The columns hold the first way in and the last way out; a break outside is written here.
  if (day.shifts.length > 1) parts.push(`${copy.stays}: ${day.shifts.map((s) => `${s.in} – ${s.out ?? '?'}`).join(', ')}`);
  if (day.shifts.some((s) => s.edited)) parts.push(copy.byHand);
  parts.push(...day.shifts.flatMap((s) => (s.note ? [s.note] : [])));
  return parts.join('. ');
}

function dayRow(person: PanelPerson, day: PanelDay, copy: Copy, locale: PanelLocale): Cell[] {
  const [planStart, planEnd] = day.plan ? day.plan.text.split(' – ') : [null, null];
  const came = day.shifts.length > 0;
  return [
    person.name,
    person.title,
    day.day,
    weekday(day.day, locale),
    planStart,
    planEnd,
    day.in,
    day.out,
    came ? day.minutes : null,
    came ? day.late : null,
    came ? day.early : null,
    // Counted by the week, so it stands in the line with the totals.
    null,
    statusOf(day, copy, locale),
    noteOf(day, copy),
  ];
}

function totalRow(person: PanelPerson, copy: Copy): Cell[] {
  // Sick days stand on their own here: whoever does the payroll treats them differently.
  const totals = { ...person.totals, leaveCount: person.totals.leaveCount - person.totals.sickCount };
  const counts = (Object.keys(copy.counts) as (keyof Copy['counts'])[]).flatMap((key) => (totals[key] > 0 ? [copy.counts[key](totals[key])] : []));
  return [
    person.name,
    person.title,
    copy.total,
    null,
    null,
    null,
    null,
    null,
    totals.minutes,
    totals.lateMinutes,
    totals.earlyMinutes,
    totals.overtimeMinutes,
    counts.join(', '),
    copy.planned(totals.plannedMinutes),
  ];
}

export function attendanceCsv({ report, employment, locale }: AttendanceCsvInput): string {
  const copy = COPY[locale];
  const works = new Map(employment.map((person) => [person.id, person]));
  const line = (cells: readonly Cell[]) => cells.map(csvCell).join(locale === 'tr' ? ';' : ',');
  const belongs = (person: PanelPerson, day: PanelDay): boolean => {
    if (day.shifts.length > 0) return true;
    const since = works.get(person.id);
    if (since && (day.day < since.startedOn || (since.endedOn !== null && day.day > since.endedOn))) return false;
    // Of the days ahead only what is already known: a day off.
    return day.day <= report.today || day.state === 'leave';
  };
  const lines = [
    line(copy.header),
    ...report.people.flatMap((person) => person.days.filter((day) => belongs(person, day)).map((day) => line(dayRow(person, day, copy, locale)))),
    '',
    ...report.people.map((person) => line(totalRow(person, copy))),
  ];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function attendanceCsvName(slug: string, report: Pick<ReportView, 'from' | 'to'>): string {
  return `mesai-${slug.replace(/[^a-z0-9-]/gi, '')}-${report.from}-${report.to}.csv`;
}
