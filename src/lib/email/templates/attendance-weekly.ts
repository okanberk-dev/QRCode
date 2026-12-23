import { PULSE, FONTS } from '../tokens';
import { pulseLayout } from '../layout';
import { escapeHtml } from '../escape';
import { renderButton, renderP, spacer } from '../components';
import { durationText } from '@/lib/attendance';
import { LC_TABLE, lcPage, lcSection, lcHero } from './lifecycle-ui';

// Render-only (CLAUDE.md §21.26): last week's staff hours, every Monday, to
// the owner (src/lib/attendance-weekly.ts). Names and hours only; the numbers
// arrive counted (attendance-panel.ts `buildReportView`).

/** Rows per list; the rest is in the report. Also keeps a large team's mail under Gmail's 102 KB. */
export const ATTENDANCE_WEEKLY_ROWS = 12;

export interface AttendanceWeeklyPerson {
  name: string;
  workedDays: number;
  minutes: number;
  lateCount: number;
  absentCount: number;
  leaveCount: number;
  missingOutCount: number;
  /** Over the weekly limit in the settings. */
  overtimeMinutes: number;
}

export interface AttendanceWeeklyParams {
  restaurantName: string;
  /** Monday and Sunday as day keys ("2026-12-14"). */
  from: string;
  to: string;
  graceMinutes: number;
  /** Totals of the whole team. */
  lateCount: number;
  lateMinutes: number;
  minutes: number;
  workedDays: number;
  /** Most often late first. */
  late: { name: string; count: number; minutes: number }[];
  /** People with a day that has a way in but no way out. */
  missingOut: { name: string; days: string[] }[];
  /** Days nobody came although people were expected: a closed day that was not entered, most likely. */
  emptyDays: string[];
  people: AttendanceWeeklyPerson[];
  reportUrl: string;
  settingsUrl: string;
}

type Locale = 'tr' | 'en';

const DASH = '–';

const dateFormat = (locale: Locale, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'tr-TR', { timeZone: 'UTC', ...options });
const dayDate = (day: string) => new Date(`${day}T00:00:00Z`);

/** "14 – 20 Aralık", "28 Aralık – 3 Ocak". */
export function weekRangeText(from: string, to: string, locale: Locale): string {
  const full = dateFormat(locale, { day: 'numeric', month: 'long' });
  const start = from.slice(0, 7) === to.slice(0, 7) ? String(Number(from.slice(8))) : full.format(dayDate(from));
  return `${start} – ${full.format(dayDate(to))}`;
}

/** "Salı, Cumartesi", in the order of the week. */
export function weekdayNames(days: readonly string[], locale: Locale): string {
  const weekday = dateFormat(locale, { weekday: 'long' });
  return [...new Set(days)].sort().map((day) => weekday.format(dayDate(day))).join(', ');
}

/** Long business names would push the finding out of the inbox line. */
const shortName = (name: string) => (name.length > 32 ? `${name.slice(0, 31).trimEnd()}…` : name);

interface Copy {
  /** "Örnek Kafe mesai raporu": an owner of three businesses gets three mails. */
  topic: (business: string) => string;
  /** "geçen hafta 7 geç kalma": the subject after the topic, and the title. */
  finding: (p: AttendanceWeeklyParams) => string;
  sentence: (p: AttendanceWeeklyParams) => string;
  lateTitle: string;
  lateTimes: (n: number) => string;
  grace: (minutes: number) => string;
  missingTitle: string;
  missingNote: string;
  peopleTitle: string;
  columns: { name: string; days: string; hours: string; late: string; absent: string };
  leave: (n: number) => string;
  overtime: (time: string) => string;
  morePeople: (n: number) => string;
  emptyDays: (weekdays: string, n: number) => string;
  cta: string;
  offBefore: string;
  offLink: string;
  offAfter: string;
}

const COPY: Record<Locale, Copy> = {
  tr: {
    topic: (business) => `${business} mesai raporu`,
    finding: (p) => {
      if (p.workedDays === 0) return 'geçen hafta hiç giriş kaydı yok';
      return p.lateCount === 0 ? 'geçen hafta geç kalan olmadı' : `geçen hafta ${p.lateCount} geç kalma`;
    },
    sentence: (p) => {
      if (p.workedDays === 0) return 'Çalışma saatleri planlıydı ama kimse giriş okutmadı. Kapı kodunun yerinde olduğunu ve herkesin personel numarasını bildiğini kontrol edin.';
      if (p.lateCount === 0) return `Ekip toplam ${durationText(p.minutes, 'tr')} çalıştı.`;
      const total = durationText(p.lateMinutes, 'tr');
      if (p.late.length > 1) return `${p.late.length} kişi toplam ${total} geç kaldı.`;
      return `${p.late[0]?.name ?? ''} ${p.lateCount > 1 ? 'toplam ' : ''}${total} geç kaldı.`.trim();
    },
    lateTitle: 'Geç kalanlar',
    lateTimes: (n) => `${n} kez`,
    grace: (m) => `${m} dakikaya kadar olan gecikmeler sayılmadı.`,
    missingTitle: 'Çıkış okutmayanlar',
    missingNote: 'Çıkışı olmayan girişlerin süresi sayılmadı. Çıkış saatini raporda siz yazabilirsiniz.',
    peopleTitle: 'Bütün ekip',
    columns: { name: 'Kişi', days: 'Gün', hours: 'Çalışma', late: 'Geç', absent: 'Gelmedi' },
    leave: (n) => `${n} gün izinli ya da raporlu`,
    overtime: (time) => `${time} fazla mesai`,
    morePeople: (n) => `${n} kişi daha raporda.`,
    emptyDays: (weekdays, n) => `${weekdays} ${n > 1 ? 'günleri' : 'günü'} kimse gelmedi. Kapalıydıysanız raporda tatil olarak işaretleyin, o zaman gelmedi sayılmaz.`,
    cta: 'Raporu aç',
    offBefore: 'Bu e-posta her pazartesi gelir. İstemiyorsanız ',
    offLink: 'Mesai takibi ayarlarındaki',
    offAfter: ' “Haftalık rapor” bölümünden kapatabilirsiniz.',
  },
  en: {
    topic: (business) => `${business} staff hours`,
    finding: (p) => {
      if (p.workedDays === 0) return 'no arrivals recorded last week';
      if (p.lateCount === 0) return 'nobody was late last week';
      return `${p.lateCount} late ${p.lateCount === 1 ? 'arrival' : 'arrivals'} last week`;
    },
    sentence: (p) => {
      if (p.workedDays === 0) return 'Working hours were planned, but nobody scanned in. Check that the door code is in its place and that everyone knows their staff number.';
      if (p.lateCount === 0) return `The team worked ${durationText(p.minutes, 'en')} in total.`;
      const total = durationText(p.lateMinutes, 'en');
      if (p.late.length > 1) return `${p.late.length} people were late by ${total} in total.`;
      return `${p.late[0]?.name ?? ''} was late by ${total}${p.lateCount > 1 ? ' in total' : ''}.`.trim();
    },
    lateTitle: 'Late arrivals',
    lateTimes: (n) => (n === 1 ? 'once' : `${n} times`),
    grace: (m) => (m === 1 ? 'A delay of 1 minute does not count.' : `Delays of up to ${m} minutes do not count.`),
    missingTitle: 'No scan on the way out',
    missingNote: 'Time without a scan on the way out is not counted. You can enter the time in the report.',
    peopleTitle: 'The whole team',
    columns: { name: 'Person', days: 'Days', hours: 'Hours', late: 'Late', absent: 'Absent' },
    leave: (n) => `${n} ${n === 1 ? 'day' : 'days'} off or sick`,
    overtime: (time) => `${time} of overtime`,
    morePeople: (n) => `${n} more in the report.`,
    emptyDays: (weekdays) => `Nobody came on ${weekdays}. If you were closed, mark it as closed in the report, then nobody counts as absent.`,
    cta: 'Open the report',
    offBefore: 'This e-mail comes every Monday. You can switch it off under “Weekly report” in the ',
    offLink: 'staff hours settings',
    offAfter: '.',
  },
};

const sentenceCase = (value: string, locale: Locale) =>
  value.charAt(0).toLocaleUpperCase(locale === 'tr' ? 'tr-TR' : 'en-GB') + value.slice(1);

/**
 * Everyone when they fit; otherwise the people with something to look at
 * first (late, did not come, no way out), still in the report's order.
 */
export function shownPeople(people: readonly AttendanceWeeklyPerson[], max: number = ATTENDANCE_WEEKLY_ROWS): AttendanceWeeklyPerson[] {
  if (people.length <= max) return [...people];
  const weight = (p: AttendanceWeeklyPerson) => p.lateCount + p.absentCount + p.missingOutCount;
  const chosen = new Set(
    people
      .map((person, i) => ({ i, weight: weight(person) }))
      .sort((a, b) => b.weight - a.weight || a.i - b.i)
      .slice(0, max)
      .map((entry) => entry.i),
  );
  return people.filter((_, i) => chosen.has(i));
}

// ─── html parts ───────────────────────────────────────────────────────────

const heading = (label: string) =>
  `<h2 style="font-family:${FONTS.heading};font-size:16px;font-weight:600;letter-spacing:-0.01em;line-height:1.35;color:${PULSE.graphite};margin:0;">${escapeHtml(label)}</h2>`;

const muted = (value: string) => renderP(escapeHtml(value), { size: 12, color: PULSE.n500 });

interface Cell {
  html: string;
  /** The name column takes the free width and may wrap; numbers never do. */
  grow?: boolean;
  color?: string;
  weight?: number;
}

function row(cells: Cell[], opts: { head?: boolean } = {}): string {
  const tag = opts.head ? 'th' : 'td';
  return `<tr>${cells
    .map((cell, i) => {
      const width = cell.grow ? 'width:100%;' : 'white-space:nowrap;overflow-wrap:normal;word-break:normal;';
      const type = opts.head
        ? `font-size:12px;font-weight:500;color:${PULSE.n500};`
        : `font-size:14px;font-weight:${cell.weight ?? 400};color:${cell.color ?? PULSE.graphite};`;
      return `<${tag}${opts.head ? ' scope="col"' : ''} align="${i === 0 ? 'left' : 'right'}" valign="top" style="${width}padding:${opts.head ? '0 0 8px' : '10px 0 10px'} ${i === 0 ? 0 : 12}px;border-bottom:1px solid ${PULSE.line};font-family:${FONTS.body};line-height:1.45;text-align:${i === 0 ? 'left' : 'right'};${type}">${cell.html}</${tag}>`;
    })
    .join('')}</tr>`;
}

const table = (rows: string[]) => `<table ${LC_TABLE} width="100%" style="width:100%;border-collapse:collapse;">${rows.join('')}</table>`;

const section = (parts: string[]) => lcSection(parts.join(''), { padding: '20px 40px 12px' });

export function renderAttendanceWeekly(params: AttendanceWeeklyParams, locale: Locale = 'tr'): { subject: string; html: string; text: string } {
  const lang: Locale = locale === 'en' ? 'en' : 'tr';
  const copy = COPY[lang];
  const extras = (person: AttendanceWeeklyPerson): string[] => [
    ...(person.overtimeMinutes > 0 ? [copy.overtime(durationText(person.overtimeMinutes, lang))] : []),
    ...(person.leaveCount > 0 ? [copy.leave(person.leaveCount)] : []),
  ];
  const finding = copy.finding(params);
  const sentence = copy.sentence(params);
  const place = `${params.restaurantName}, ${weekRangeText(params.from, params.to, lang)}`;
  const subject = `${copy.topic(shortName(params.restaurantName))}: ${finding}`;

  // Without a single record the lists would only repeat that nobody came.
  const recorded = params.workedDays > 0;
  const late = recorded ? params.late.slice(0, ATTENDANCE_WEEKLY_ROWS) : [];
  const missing = recorded ? params.missingOut.slice(0, ATTENDANCE_WEEKLY_ROWS) : [];
  const people = recorded ? shownPeople(params.people) : [];
  const more = (all: number, shown: number) => (all > shown && shown > 0 ? copy.morePeople(all - shown) : null);
  const moreLate = more(params.late.length, late.length);
  const moreMissing = more(params.missingOut.length, missing.length);
  const morePeople = more(params.people.length, people.length);
  const emptyDays = people.length > 0 && params.emptyDays.length > 0 ? copy.emptyDays(weekdayNames(params.emptyDays, lang), params.emptyDays.length) : null;
  const grace = params.graceMinutes > 0 ? copy.grace(params.graceMinutes) : null;

  const note = (...lines: (string | null)[]) => {
    const line = lines.filter(Boolean).join(' ');
    return line ? spacer(10) + muted(line) : '';
  };
  const count = (n: number, bad = false): Cell => (n > 0 ? { html: String(n), ...(bad ? { color: PULSE.danger, weight: 600 } : {}) } : { html: DASH, color: PULSE.n400 });

  const rows: string[] = [
    lcHero({ eyebrow: escapeHtml(place), title: escapeHtml(sentenceCase(finding, lang)), titleSize: 28, intro: [escapeHtml(sentence)] }),
  ];
  if (late.length > 0) {
    rows.push(
      section([
        heading(copy.lateTitle),
        spacer(6),
        table(
          late.map((person) =>
            row([
              { html: escapeHtml(person.name), grow: true, weight: 500 },
              { html: escapeHtml(copy.lateTimes(person.count)), color: PULSE.n600 },
              { html: escapeHtml(durationText(person.minutes, lang)), weight: 600 },
            ]),
          ),
        ),
        note(moreLate, grace),
      ]),
    );
  }
  if (missing.length > 0) {
    rows.push(
      section([
        heading(copy.missingTitle),
        spacer(6),
        // Up to seven weekdays: they stand under the name, not beside it.
        table(
          missing.map((person) =>
            row([
              {
                html: `${escapeHtml(person.name)}<div style="font-size:13px;font-weight:400;color:${PULSE.n600};">${escapeHtml(weekdayNames(person.days, lang))}</div>`,
                grow: true,
                weight: 500,
              },
            ]),
          ),
        ),
        note(moreMissing, copy.missingNote),
      ]),
    );
  }
  if (people.length > 0) {
    rows.push(
      section([
        heading(copy.peopleTitle),
        spacer(12),
        table([
          row([{ html: copy.columns.name, grow: true }, { html: copy.columns.days }, { html: copy.columns.hours }, { html: copy.columns.late }, { html: copy.columns.absent }], { head: true }),
          ...people.map((person) =>
            row([
              {
                html: `${escapeHtml(person.name)}${extras(person)
                  .map((text) => `<div style="font-size:12px;font-weight:400;color:${PULSE.n500};">${escapeHtml(text)}</div>`)
                  .join('')}`,
                grow: true,
                weight: 500,
              },
              count(person.workedDays),
              person.minutes > 0 ? { html: escapeHtml(durationText(person.minutes, lang)) } : { html: DASH, color: PULSE.n400 },
              count(person.lateCount, true),
              count(person.absentCount, true),
            ]),
          ),
        ]),
        note(morePeople, emptyDays),
      ]),
    );
  }
  rows.push(
    lcSection(renderButton({ href: escapeHtml(params.reportUrl), label: escapeHtml(copy.cta), variant: 'dark', size: 'lg' }), { padding: '24px 40px 28px' }),
    lcSection(
      `<div style="border-top:1px solid ${PULSE.line};padding-top:20px;">${renderP(
        `${escapeHtml(copy.offBefore)}<a href="${escapeHtml(params.settingsUrl)}" style="color:${PULSE.n600};text-decoration:underline;">${escapeHtml(copy.offLink)}</a>${escapeHtml(copy.offAfter)}`,
        { size: 12, color: PULSE.n500 },
      )}</div>`,
      { padding: '4px 40px 40px' },
    ),
  );

  const text = [
    place,
    '',
    sentenceCase(finding, lang),
    sentence,
    ...(late.length > 0
      ? ['', copy.lateTitle, ...late.map((p) => `- ${p.name}: ${copy.lateTimes(p.count)}, ${durationText(p.minutes, lang)}`), ...[moreLate, grace].filter((l): l is string => l !== null)]
      : []),
    ...(missing.length > 0
      ? ['', copy.missingTitle, ...missing.map((p) => `- ${p.name}: ${weekdayNames(p.days, lang)}`), ...(moreMissing ? [moreMissing] : []), copy.missingNote]
      : []),
    ...(people.length > 0
      ? [
          '',
          copy.peopleTitle,
          ...people.map((p) =>
            [
              `- ${p.name}: ${copy.columns.days} ${p.workedDays}`,
              `${copy.columns.hours} ${durationText(p.minutes, lang)}`,
              `${copy.columns.late} ${p.lateCount}`,
              `${copy.columns.absent} ${p.absentCount}`,
              ...extras(p),
            ].join(', '),
          ),
          ...[morePeople, emptyDays].filter((l): l is string => l !== null),
        ]
      : []),
    '',
    `${copy.cta}: ${params.reportUrl}`,
    '',
    `${copy.offBefore}${copy.offLink}${copy.offAfter}`,
    params.settingsUrl,
  ].join('\n');

  return {
    subject,
    html: pulseLayout({ subject, preheader: `${place}. ${sentence}`, content: lcPage(rows), footer: { locale: lang } }),
    text,
  };
}
