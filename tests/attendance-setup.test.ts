import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkPeople,
  copyMonday,
  dayIssue,
  draftHours,
  emptyRow,
  endsNextDay,
  firstDayChoice,
  lastDayChoice,
  listToRows,
  readClock,
  readContact,
  slipSheets,
  weekDraft,
  weekText,
  type PeopleDraft,
} from '../src/app/[locale]/dashboard/attendance/_components/setup-text';
import { setupCopy } from '../src/app/[locale]/dashboard/attendance/_components/setup-copy';
import { inviteMessage, rangeWords, whatsAppLink } from '../src/lib/staff-words';
import { DEFAULT_WEEK_HOURS, weekHoursJson } from '../src/lib/attendance';

const WEEK = weekHoursJson(DEFAULT_WEEK_HOURS);

test('a time can be typed the way people type it', () => {
  assert.equal(readClock('8'), 480);
  assert.equal(readClock('830'), 510);
  assert.equal(readClock('8.30'), 510);
  assert.equal(readClock('08:30'), 510);
  assert.equal(readClock('24'), 0);
  assert.equal(readClock('24:00'), 0);
  for (const bad of ['', '25', '8:', '1275', 'x']) assert.equal(readClock(bad), null, bad);
});

test('the week survives the form, and a closed day already knows the usual hours', () => {
  const draft = weekDraft(WEEK);
  assert.deepEqual(draftHours(draft), WEEK);
  assert.deepEqual(draft[6], { open: false, start: '09:00', end: '18:00' });
  draft[6].open = true;
  assert.deepEqual(draftHours(draft)?.[6], [540, 1080]);
});

test('an unfinished or empty shift is not sent', () => {
  const draft = weekDraft(WEEK);
  draft[1].end = '';
  assert.equal(dayIssue(draft[1]), 'missing');
  assert.equal(draftHours(draft), null);
  draft[1].end = '09:00';
  assert.equal(dayIssue(draft[1]), 'same');
  draft[1].open = false;
  assert.notEqual(draftHours(draft), null);
});

test('hours past midnight belong to the same row', () => {
  assert.equal(endsNextDay({ open: true, start: '16:00', end: '01:00' }), true);
  assert.equal(endsNextDay({ open: true, start: '09:00', end: '18:00' }), false);
});

test('Monday is copied to every row without opening closed days', () => {
  const draft = weekDraft(WEEK);
  draft[0] = { open: true, start: '10:00', end: '02:00' };
  const next = copyMonday(draft);
  assert.ok(next.every((day) => day.start === '10:00' && day.end === '02:00'));
  assert.equal(next[6].open, false);
});

test('own hours in a few words', () => {
  assert.equal(weekText(WEEK, 'tr'), 'Pzt – Cmt, 09:00 – 18:00');
  assert.equal(weekText([[600, 60], null, [600, 60], null, null, null, null], 'tr'), 'Pzt, Çar, 10:00 – 01:00');
  assert.equal(weekText(Array.from({ length: 7 }, () => [600, 1200]), 'en'), 'Every day, 10:00 – 20:00');
  assert.equal(weekText([[600, 1200], [540, 1200], null, null, null, null, null], 'en'), '2 days a week, hours vary');
});

test('the message greets by first name and puts the right suffix on the business', () => {
  const person = { name: 'Ayşe Yılmaz', code: '4562' };
  assert.equal(
    inviteMessage(person, 'Örnek Kafe', 'tr'),
    "Merhaba Ayşe, Örnek Kafe'de giriş çıkışlar artık kapıdaki QR kodla yapılıyor. Personel numaranız: 4562. Kapıdaki kodu telefonunuzun kamerasıyla okutun, numaranızı bir kez yazın.",
  );
  for (const [name, text] of [
    ['Moda', "Moda'da"],
    ['Bistro Park', "Bistro Park'ta"],
    ['Köşk', "Köşk'te"],
    ['KIRINTI', "KIRINTI'da"],
    ['Kafe 34', 'Kafe 34 işletmesinde'],
  ]) {
    assert.ok(inviteMessage(person, name, 'tr').includes(` ${text} giriş`), name);
  }
  assert.equal(whatsAppLink('+905321234567', 'a b&c'), 'https://wa.me/905321234567?text=a%20b%26c');
});

const draftWith = (rows: Partial<PeopleDraft['rows'][number]>[], list = ''): PeopleDraft => ({
  mode: 'rows',
  rows: rows.map((row) => ({ ...emptyRow(), ...row })),
  list,
});

test('rows and the pasted list are saved together, blank rows are not', () => {
  const draft = draftWith([{ name: ' Ayşe ', title: 'Garson', contact: '0532 123 45 67' }, {}], 'Can, Aşçı, 0533 222 11 00\n\nElif, elif@ornek.com');
  const { people, issues, rowIds } = checkPeople(draft);
  assert.deepEqual(people, [
    { name: 'Ayşe', title: 'Garson', phone: '+905321234567', email: null },
    { name: 'Can', title: 'Aşçı', phone: '+905332221100', email: null },
    { name: 'Elif', title: null, phone: null, email: 'elif@ornek.com' },
  ]);
  assert.equal(issues.size, 0);
  assert.deepEqual(rowIds, [draft.rows[0].id]);
});

test('one field takes a phone number, an e-mail address or both', () => {
  assert.deepEqual(readContact(''), { phone: null, email: null, ok: true });
  assert.deepEqual(readContact(' 0532 123 45 67 '), { phone: '+905321234567', email: null, ok: true });
  assert.deepEqual(readContact('Ayse@Ornek.com'), { phone: null, email: 'ayse@ornek.com', ok: true });
  assert.deepEqual(readContact('0532 123 45 67, ayse@ornek.com'), { phone: '+905321234567', email: 'ayse@ornek.com', ok: true });
  assert.deepEqual(readContact('ayse@ornek.com 05321234567'), { phone: '+905321234567', email: 'ayse@ornek.com', ok: true });
  for (const bad of ['ayse@ornek', 'ayse ornek com', '0532', 'ayse@ornek.com, 0532', '@']) assert.equal(readContact(bad).ok, false, bad);
});

test('a row without a name, with a broken contact or somebody else’s address is pointed at', () => {
  const draft = draftWith([{ title: 'Garson' }, { name: 'Can', contact: '0532' }, { name: 'Ece', contact: 'ece@ornek.com' }, { name: 'Umut', contact: 'ECE@ornek.com' }]);
  const { issues } = checkPeople(draft);
  assert.deepEqual(draft.rows.map((row) => issues.get(row.id)), ['name', 'contact', undefined, 'taken']);
});

test('a broken phone in a pasted list is pointed at too, and becomes a row to correct', () => {
  const draft: PeopleDraft = { ...draftWith([{}], 'Can, Aşçı, 0533 222 11 00\nElif, Kasa, 0532 123 45'), mode: 'list' };
  assert.deepEqual([...checkPeople(draft).issues.values()], ['contact']);
  const rows = listToRows(draft);
  const elif = rows.rows.find((row) => row.name === 'Elif')!;
  assert.equal(checkPeople(rows).issues.get(elif.id), 'contact');
  assert.deepEqual([rows.mode, elif.contact], ['rows', '0532 123 45']);
  // A line with an address and no name: the row asks for the name.
  const nameless = listToRows({ ...draftWith([{}], 'umut@ornek.com'), mode: 'list' });
  assert.deepEqual([nameless.rows[0].contact, checkPeople(nameless).issues.get(nameless.rows[0].id)], ['umut@ornek.com', 'name']);
});

test('the first day: a year back, 60 days ahead', () => {
  const today = '2026-12-23';
  assert.deepEqual(firstDayChoice(today), { min: '2025-12-22', max: '2027-02-21' });
  assert.deepEqual(firstDayChoice(today, { startedOn: '2026-12-01' }), { min: '2025-12-22', max: '2027-02-21' });
  // What is stored stays within reach, also when it could not be chosen any more.
  assert.deepEqual(firstDayChoice(today, { startedOn: '2024-05-01' }), { min: '2024-05-01', max: '2027-02-21' });
});

test('the last day: from the last day they were here to today, proposed where the records end', () => {
  const today = '2026-12-23';
  const person = { startedOn: '2026-12-01', endedOn: null, records: { lastShift: '2026-12-18', last: '2026-12-21', insideSince: null, forgottenSince: null } };
  assert.deepEqual(lastDayChoice(person, today), { min: '2026-12-18', max: today, usual: '2026-12-21' });
  assert.deepEqual(lastDayChoice({ ...person, endedOn: '2026-12-19' }, today)?.usual, '2026-12-19', 'what was chosen before');
  // Here today, tonight already in tomorrow's shift, never here, not begun yet.
  const at = (lastShift: string) => ({ ...person, records: { ...person.records, lastShift, last: lastShift } });
  assert.deepEqual(lastDayChoice(at(today), today), { min: today, max: today, usual: today });
  assert.deepEqual(lastDayChoice(at('2026-12-24'), today), { min: '2026-12-24', max: '2026-12-24', usual: '2026-12-24' });
  assert.deepEqual(lastDayChoice({ ...person, records: null }, today), { min: '2026-12-01', max: today, usual: '2026-12-01' });
  assert.equal(lastDayChoice({ ...person, startedOn: '2027-01-04', records: null }, today), null);
});

test('days in a row are written as one', () => {
  const year = new Date().getUTCFullYear();
  assert.equal(rangeWords({ from: `${year}-10-29`, to: `${year}-10-29` }, 'tr'), '29 Ekim');
  assert.equal(rangeWords({ from: `${year}-12-24`, to: `${year}-12-26` }, 'tr'), '24 – 26 Aralık');
  assert.equal(rangeWords({ from: `${year}-12-31`, to: `${year + 1}-01-01` }, 'en'), `31 December – 1 January ${year + 1}`);
});

test('lines after the limit are reported, not dropped', () => {
  const lines = (n: number) => Array.from({ length: n }, (_, i) => `Kişi ${i}`).join('\n');
  assert.equal(checkPeople(draftWith([], lines(50))).tooMany, false);
  assert.equal(checkPeople(draftWith([], lines(51))).tooMany, true);
  assert.equal(checkPeople(draftWith([{ name: 'Ayşe' }], lines(50))).tooMany, true);
});

test('switching from the list to rows keeps both', () => {
  const next = listToRows({ ...draftWith([{ name: 'Ayşe' }, {}], 'Can, Aşçı, 0533 222 11 00'), mode: 'list' });
  assert.deepEqual(next.rows.map((row) => [row.name, row.title, row.contact]), [['Ayşe', '', ''], ['Can', 'Aşçı', '0533 222 11 00']]);
  assert.equal(next.list, '');
});

test('a list over the limit stays a list, nobody is dropped on the way to rows', () => {
  const list = Array.from({ length: 60 }, (_, i) => `Kişi ${i}`).join('\n');
  const draft: PeopleDraft = { ...draftWith([{}], list), mode: 'list' };
  assert.equal(listToRows(draft), draft);
  assert.equal(checkPeople(listToRows(draft)).tooMany, true);
});

test('ten slips on a sheet, everyone once', () => {
  const people = Array.from({ length: 23 }, (_, i) => i);
  assert.deepEqual(slipSheets(people).map((sheet) => sheet.length), [10, 10, 3]);
  assert.deepEqual(slipSheets(people).flat(), people);
  assert.deepEqual(slipSheets([]), []);
});

test('texts: both languages say the same things, without signs we do not use', () => {
  const walk = (value: unknown, path: string, out: Map<string, string>) => {
    if (typeof value === 'string') out.set(path, value);
    else if (typeof value === 'function') out.set(path, String((value as (...args: unknown[]) => unknown)(/(lastDay|startsOn|savedFacts)$/.test(path) ? '2026-12-22' : 'Ayşe', 12)));
    else if (value && typeof value === 'object') for (const [key, child] of Object.entries(value)) walk(child, `${path}.${key}`, out);
  };
  const [tr, en] = (['tr', 'en'] as const).map((locale) => {
    const out = new Map<string, string>();
    walk(setupCopy(locale), locale, out);
    return out;
  });
  assert.deepEqual([...tr.keys()].map((k) => k.slice(3)), [...en.keys()].map((k) => k.slice(3)));
  for (const [key, text] of [...tr, ...en]) assert.doesNotMatch(text, /[—·→!…]/, key);
});
