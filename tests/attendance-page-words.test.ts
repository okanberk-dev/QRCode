import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PanelDay, PanelShift, ReportView, TodayPerson } from '../src/lib/attendance-panel';
import { lineTicks, linePercent } from '../src/app/[locale]/dashboard/attendance/_components/day-line';
import { draftOf, endMinutes, isChanged, startMinutes, stayProblem, type StayDraft } from '../src/app/[locale]/dashboard/attendance/_components/day-edit';
import {
  atClockTr,
  checkText,
  chosenDayText,
  COPY,
  dayNotes,
  daySummary,
  emptyDaysText,
  howText,
  listNames,
  onDayText,
  periodText,
  reportSentence,
  statusText,
} from '../src/app/[locale]/dashboard/attendance/_components/attendance-copy';
import { markOf } from '../src/app/[locale]/dashboard/attendance/_components/day-mark';

/** The owner's page of staff hours (CLAUDE.md §68): what it says and what it sends. */

test('Turkish clock suffixes follow the last spoken number', () => {
  const said: Record<string, string> = {
    '09:00': "09:00'da", '08:00': "08:00'de", '13:00': "13:00'te", '20:00': "20:00'de", '00:00': "00:00'da", '10:00': "10:00'da",
    '09:01': "09:01'de", '09:02': "09:02'de", '09:03': "09:03'te", '09:04': "09:04'te", '09:05': "09:05'te", '09:06': "09:06'da",
    '09:07': "09:07'de", '09:08': "09:08'de", '09:09': "09:09'da", '09:10': "09:10'da", '09:20': "09:20'de", '09:30': "09:30'da",
    '09:40': "09:40'ta", '09:50': "09:50'de", '18:46': "18:46'da",
  };
  for (const [clock, text] of Object.entries(said)) assert.equal(atClockTr(clock), text);
});

test('month suffixes, periods and names', () => {
  assert.equal(onDayText('2026-12-19', 'tr'), "19 Aralık'ta");
  assert.equal(onDayText('2026-11-03', 'tr'), "3 Kasım'da");
  assert.equal(onDayText('2026-09-01', 'tr'), "1 Eylül'de");
  assert.equal(onDayText('2026-08-30', 'tr'), "30 Ağustos'ta");
  assert.equal(onDayText('2026-12-19', 'en'), 'on 19 December');
  assert.equal(periodText({ period: 'week', from: '2026-12-21', to: '2026-12-27' }, 'tr'), '21 – 27 Aralık');
  assert.equal(periodText({ period: 'week', from: '2026-12-28', to: '2027-01-03' }, 'tr'), '28 Aralık – 3 Ocak');
  assert.equal(periodText({ period: 'month', from: '2026-12-01', to: '2026-12-31' }, 'en'), 'December 2026');
  assert.equal(listNames(['Ayşe'], 'tr'), 'Ayşe');
  assert.equal(listNames(['Ayşe', 'Can'], 'tr'), 'Ayşe ve Can');
  assert.equal(listNames(['Ayşe', 'Can', 'Elif'], 'en'), 'Ayşe, Can and Elif');
});

function view(late: [string, number, number][], extra: Partial<ReportView> = {}): ReportView {
  return {
    period: 'week', from: '2026-12-21', to: '2026-12-27', previous: '2026-12-20', next: null, today: '2026-12-23', days: [], people: [], checks: [], emptyDays: [],
    sum: { minutes: 0, plannedMinutes: 0, workedDays: 5, lateCount: 0, lateMinutes: 0, earlyCount: 0, earlyMinutes: 0, absentCount: 0, missingOutCount: 0, leaveCount: 0, sickCount: 0, overtimeMinutes: 0 },
    late: late.map(([name, count, minutes]) => ({ id: name, name, count, minutes })),
    overtime: [],
    ...extra,
  };
}

test('the report sentence for nobody, 1, 2 and many people', () => {
  assert.equal(reportSentence(view([]), 'tr'), 'Bu hafta geç kalan olmadı.');
  assert.equal(reportSentence(view([]), 'en'), 'Nobody was late this week.');
  // Nobody late because nobody came is no good news.
  const away = view([]);
  away.sum = { ...away.sum, absentCount: 4 };
  assert.equal(reportSentence(away, 'tr'), 'Bu hafta geç kalan olmadı, 4 gün devamsızlık var.');
  assert.equal(reportSentence(away, 'en'), 'Nobody was late this week, but there were 4 days of absence.');
  assert.equal(reportSentence(view([['Mehmet', 3, 72]]), 'tr'), 'Bu hafta yalnız Mehmet geç kaldı.');
  assert.equal(reportSentence(view([['Mehmet', 3, 72]]), 'en'), 'Only Mehmet was late this week.');
  assert.equal(reportSentence(view([['Mehmet', 3, 72], ['Can', 1, 9]]), 'tr'), 'Bu hafta Mehmet ve Can geç kaldı.');
  assert.equal(reportSentence(view([['A', 3, 72], ['B', 1, 9], ['C', 1, 8]]), 'tr'), 'Bu hafta 3 kişi geç kaldı, en sık A.');
  assert.equal(reportSentence(view([['A', 1, 72], ['B', 1, 9], ['C', 1, 8]]), 'en'), '3 people were late this week.');
  const past = { from: '2026-11-01', to: '2026-11-30', period: 'month' as const };
  assert.equal(reportSentence(view([['A', 1, 5]], past), 'tr'), 'Kasım ayında yalnız A geç kaldı.');
  assert.equal(reportSentence(view([['A', 1, 5]], past), 'en'), 'Only A was late in November.');
  const empty = view([]);
  assert.equal(reportSentence({ ...empty, sum: { ...empty.sum, workedDays: 0 } }, 'tr'), 'Bu hafta giriş çıkış kaydı yok.');
});

test('a period that lies ahead says so, whatever is marked in it', () => {
  const ahead = view([], { from: '2026-12-28', to: '2027-01-03' });
  ahead.sum = { ...ahead.sum, workedDays: 0, leaveCount: 4 };
  assert.equal(reportSentence(ahead, 'tr'), '28 Aralık – 3 Ocak haftası henüz başlamadı.');
  assert.equal(reportSentence(ahead, 'en'), 'The week 28 December – 3 January has not begun yet.');
  assert.equal(reportSentence({ ...ahead, period: 'month', from: '2027-01-01', to: '2027-01-31' }, 'tr'), 'Ocak ayı henüz başlamadı.');
  assert.equal(reportSentence({ ...ahead, period: 'month', from: '2027-01-01', to: '2027-01-31' }, 'en'), 'January has not begun yet.');
});

test('checks name everybody without a suffix on a name', () => {
  assert.equal(checkText({ kind: 'missing_out', staffId: 'x', name: 'Elif', day: '2026-12-19', others: [] }, 'tr'), "Elif 19 Aralık'ta çıkış okutmadı");
  assert.equal(checkText({ kind: 'shared_phone', staffId: 'x', name: 'Ayşe', day: '2026-12-22', others: ['Can'] }, 'tr'), "Ayşe ve Can 22 Aralık'ta aynı telefonu kullandı");
});

const shift = (patch: Partial<PanelShift> = {}): PanelShift => ({
  id: 's', in: '16:02', out: '01:08', start: 962, end: 1508, inVia: 'qr', outVia: 'nfc', inDistance: 12, outDistance: null, note: null, edited: false, flags: [], ...patch,
});
const evening: PanelDay['plan'] = { start: 960, end: 1500, text: '16:00 – 01:00' };
const day: PanelDay['plan'] = { start: 540, end: 1080, text: '09:00 – 18:00' };
const typed = (start: string, end: string): StayDraft => ({ key: 'n', id: null, start, end, note: '', removed: false, stored: null });

const panelDay = (patch: Partial<PanelDay> = {}): PanelDay => ({
  day: '2026-12-23', state: 'off', plan: null, in: null, out: null, minutes: 0, late: 0, early: 0, leave: null, extra: false, joined: false, paused: false, holiday: false, shifts: [], sharedWith: [], ...patch,
});
const person = (group: TodayPerson['group'], day: Partial<PanelDay>, rest: Partial<TodayPerson> = {}): TodayPerson => ({
  id: 'p', name: 'Ayşe', title: null, group, day: panelDay({ state: group, ...day }), plan: null, bars: [], waitingFor: 0, ...rest,
});

test('night shifts: "yesterday" is said about the time, not about the working day', () => {
  // On the list of 23 December, the shift of the 22nd: in at 22:02 the evening before, or only at 00:10.
  const night = { day: '2026-12-22', plan: { start: 1320, end: 1800, text: '22:00 – 06:00' } };
  assert.equal(statusText(person('inside', { ...night, in: '22:02' }, { bars: [{ start: -118, end: null }] }), 'tr').main, "Dün 22:02'de geldi");
  assert.equal(statusText(person('inside', { ...night, in: '00:10' }, { bars: [{ start: 10, end: null }] }), 'tr').main, "00:10'da geldi");
  const missed = statusText(person('late', night, { plan: { start: -120, end: 360 }, waitingFor: 210 }), 'tr');
  assert.deepEqual([missed.main, missed.detail], ['3 sa 30 dk gecikti', "Dün 22:00'de bekleniyordu"]);
  // Came at 23:40 for the shift that begins at midnight: that is tonight.
  assert.equal(statusText(person('inside', { day: '2026-12-24', in: '23:40' }, { bars: [{ start: 1420, end: null }] }), 'en').main, 'Arrived at 23:40');
});

test('while scanning was off nobody is called absent or off work', () => {
  const paused = panelDay({ paused: true, plan: { start: 540, end: 1080, text: '09:00 – 18:00' } });
  assert.equal(statusText(person('off', paused), 'tr').main, 'Okutma kapalıydı');
  assert.equal(daySummary(paused, '2026-12-23', 'en'), 'Scanning was off');
  assert.equal(dayNotes(paused, 'tr').length, 1);
  assert.deepEqual(dayNotes({ ...paused, state: 'leave', leave: 'leave' }, 'tr'), []);
});

test('a closed day is called closed everywhere, and work on it is named', () => {
  const closed = panelDay({ holiday: true });
  assert.deepEqual([statusText(person('off', closed), 'tr').main, statusText(person('off', closed), 'en').main], ['Tatil', 'Closed']);
  assert.equal(daySummary(closed, '2026-12-23', 'tr'), 'Tatil');
  assert.deepEqual(dayNotes(closed, 'tr'), [], 'the line about the hours says it already');
  const worked = panelDay({ holiday: true, extra: true, state: 'done', in: '10:00', out: '14:00' });
  assert.deepEqual(dayNotes(worked, 'tr').map((note) => note.text), ['Tatil gününde çalıştı.']);
  assert.deepEqual(dayNotes(worked, 'en').map((note) => note.text), ['Worked on a closed day.']);
});

test('days nobody came, one or several in a row', () => {
  assert.equal(emptyDaysText({ from: '2026-10-29', to: '2026-10-29' }, 'tr'), '29 Ekim Perşembe günü kimse gelmedi');
  assert.equal(emptyDaysText({ from: '2026-10-29', to: '2026-10-29' }, 'en'), 'Nobody came on Thursday 29 October');
  assert.equal(emptyDaysText({ from: '2026-10-29', to: '2026-10-31' }, 'tr'), '29 – 31 Ekim arasında kimse gelmedi');
  assert.equal(emptyDaysText({ from: '2026-12-31', to: '2027-01-01' }, 'en'), 'Nobody came on 31 December – 1 January');
});

test('a chosen day in words: today by name, another year with its number', () => {
  assert.equal(chosenDayText('2026-12-23', '2026-12-23', 'tr'), 'Bugün, 23 Aralık Çarşamba');
  assert.equal(chosenDayText('2026-12-23', '2026-12-23', 'en'), 'Today, Wednesday 23 December');
  assert.equal(chosenDayText('2027-01-04', '2026-12-23', 'tr'), '4 Ocak 2027 Pazartesi');
  assert.equal(chosenDayText('2025-12-24', '2026-12-23', 'en'), 'Wednesday 24 December 2025');
});

test('the squares show late and early apart, and neither where nobody was', () => {
  assert.deepEqual(markOf(panelDay({ state: 'done', late: 12, early: 30 })), { kind: 'worked', late: true, early: true });
  assert.deepEqual(markOf(panelDay({ state: 'done', early: 30 })), { kind: 'worked', late: false, early: true });
  assert.deepEqual(markOf(panelDay({ state: 'missing_out', late: 12 })), { kind: 'problem', late: false, early: false });
  assert.deepEqual(markOf(panelDay({ holiday: true })), { kind: 'none', late: false, early: false });
});

test('clock fields become minutes of the working day', () => {
  assert.equal(startMinutes(typed('09:05', ''), day), 545);
  assert.equal(startMinutes(typed('08:30', ''), day), 510);
  // After midnight on an evening shift: the next day, not 15 hours early.
  assert.equal(startMinutes(typed('00:30', '01:00'), evening), 1470);
  assert.equal(endMinutes(typed('00:30', '01:00'), 1470), 1500);
  assert.equal(endMinutes(typed('16:02', '01:08'), 962), 1508);
  assert.equal(endMinutes(typed('09:00', ''), 540), null);
  // 23:45 before a shift that begins at midnight.
  assert.equal(startMinutes(typed('23:45', ''), { start: 0, end: 480, text: '' }), -15);
  // A stored time that was not touched keeps its day.
  assert.equal(startMinutes(draftOf(shift({ in: '00:30', start: 1470 })), null), 1470);
});

test('what counts as a change and as a mistake', () => {
  const stored = draftOf(shift());
  assert.equal(isChanged(stored), false);
  assert.equal(isChanged({ ...stored, end: '01:10' }), true);
  assert.equal(isChanged({ ...stored, note: ' ' }), false);
  assert.equal(isChanged({ ...stored, removed: true }), true);
  const forgotten = draftOf(shift({ out: null, end: null, outVia: null }));
  assert.equal(stayProblem(forgotten, false), null);
  assert.equal(stayProblem({ ...forgotten, note: 'Sordum, 18:00’de çıkmış' }, false), null);
  assert.equal(stayProblem({ ...forgotten, start: '16:10' }, false), 'out');
  // In and out within one minute (somebody tried the page): not a mistake of whoever opens the day later.
  const sameMinute = draftOf(shift({ in: '08:55', out: '08:55', start: 535, end: 535 }));
  assert.equal(stayProblem(sameMinute, false), null);
  // With a note only, the times go back exactly as they are.
  assert.equal(stayProblem({ ...sameMinute, note: 'Deneme' }, false), null);
  assert.equal(endMinutes(sameMinute, 535), 535);
  assert.equal(stayProblem({ ...sameMinute, start: '08:50' }, false), null);
  assert.equal(stayProblem({ ...sameMinute, start: '08:50', end: '08:50' }, false), 'same');
  assert.equal(stayProblem(typed('09:00', ''), true), null);
  assert.equal(stayProblem(typed('09:00', ''), false), 'out');
  assert.equal(stayProblem(typed('', '18:00'), false), 'in');
  assert.equal(stayProblem(typed('09:00', '09:00'), false), 'same');
});

test('how a stay was recorded', () => {
  assert.equal(howText(shift(), 'tr'), 'Giriş QR ile, kapıya 12 m. Çıkış NFC ile.');
  assert.equal(howText(shift({ outVia: 'qr', outDistance: 12 }), 'tr'), 'Giriş ve çıkış QR ile, kapıya 12 m.');
  assert.equal(howText(shift({ inVia: 'manual', outVia: 'manual', inDistance: null }), 'tr'), 'Elle eklendi.');
  assert.equal(howText(shift({ out: null, outVia: null, edited: true }), 'en'), 'In by QR, 12 m from the door, corrected by hand.');
});

test('the hours over the day line stay readable for any span', () => {
  for (const axis of [{ from: 480, to: 1140 }, { from: -180, to: 1860 }, { from: 540, to: 660 }, { from: 0, to: 1440 }, { from: -1440, to: 2880 }]) {
    const ticks = lineTicks(axis, (axis.from + axis.to) / 2);
    assert.ok(ticks.length >= 2 && ticks.length <= 13, `${axis.from}: ${ticks.length}`);
    assert.ok(ticks.filter((tick) => tick.narrow).length <= 7);
    assert.ok(ticks.every((tick) => tick.at >= 0 && tick.at <= 100));
  }
  assert.equal(linePercent(810, { from: 540, to: 1080 }), 50);
  assert.equal(linePercent(2000, { from: 540, to: 1080 }), 100);
});

test('both languages have the same texts', () => {
  const keys = (value: object): string[] =>
    Object.entries(value).flatMap(([key, v]) => (v && typeof v === 'object' ? keys(v).map((k) => `${key}.${k}`) : [key]));
  assert.deepEqual(keys(COPY.tr).sort(), keys(COPY.en).sort());
});
