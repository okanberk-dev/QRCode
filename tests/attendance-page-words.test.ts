import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PanelDay, PanelShift, ReportView } from '../src/lib/attendance-panel';
import { lineTicks, linePercent } from '../src/app/[locale]/dashboard/attendance/_components/day-line';
import { draftOf, endMinutes, isChanged, startMinutes, stayProblem, type StayDraft } from '../src/app/[locale]/dashboard/attendance/_components/day-edit';
import {
  atClockTr,
  checkText,
  COPY,
  howText,
  listNames,
  onDayText,
  periodText,
  reportSentence,
} from '../src/app/[locale]/dashboard/attendance/_components/attendance-copy';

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
    period: 'week', from: '2026-12-21', to: '2026-12-27', previous: '2026-12-20', next: null, today: '2026-12-23', days: [], people: [], checks: [],
    sum: { minutes: 0, plannedMinutes: 0, workedDays: 5, lateCount: 0, lateMinutes: 0, earlyCount: 0, earlyMinutes: 0, absentCount: 0, missingOutCount: 0, leaveCount: 0 },
    late: late.map(([name, count, minutes]) => ({ id: name, name, count, minutes })),
    ...extra,
  };
}

test('the report sentence for nobody, 1, 2 and many people', () => {
  assert.equal(reportSentence(view([]), 'tr'), 'Bu hafta geç kalan olmadı.');
  assert.equal(reportSentence(view([]), 'en'), 'Nobody was late this week.');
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
  assert.equal(stayProblem({ ...forgotten, start: '16:10' }, false), 'out');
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
