/**
 * Staff hours against a real PostgreSQL (CLAUDE.md §68): the scan at the
 * door, a manager's corrections, people who leave and come back. Skipped
 * unless TEST_DATABASE_URL points at a scratch database; refuses production.
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_test_db npm test
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

const url = process.env.TEST_DATABASE_URL?.trim();
const liveRef = process.env.BILLING_LIVE_DB_REF?.trim();
const skip = !url ? 'TEST_DATABASE_URL not set' : liveRef && url.includes(liveRef) ? 'refusing the production database' : false;

const at = (day: string, clock: string) => new Date(`${day}T${clock}:00+03:00`);

describe('staff hours (database)', { skip }, () => {
  const suffix = randomBytes(5).toString('hex');
  let prisma: import('@prisma/client').PrismaClient;
  let srv: typeof import('../src/lib/attendance-server');
  let door: typeof import('../src/lib/attendance-door');
  let view: typeof import('../src/lib/attendance-door-view');
  let restaurantId = '';
  let otherId = '';
  let settings: import('../src/lib/attendance-server').AttendanceSettingsView;

  before(async () => {
    process.env.DATABASE_URL = url;
    process.env.DIRECT_URL = url;
    process.env.JWT_SECRET ??= 'test-secret';
    ({ prisma } = await import('../src/lib/prisma'));
    srv = await import('../src/lib/attendance-server');
    door = await import('../src/lib/attendance-door');
    view = await import('../src/lib/attendance-door-view');
    const make = (n: string) =>
      prisma.restaurant.create({ data: { name: `Mesai ${n}`, slug: `mesai-${n}-${suffix}` }, select: { id: true } });
    restaurantId = (await make('a')).id;
    otherId = (await make('b')).id;
  });

  after(async () => {
    await prisma.restaurant.deleteMany({ where: { id: { in: [restaurantId, otherId] } } });
    await prisma.$disconnect();
  });

  const scan = (staffId: string, intent: 'in' | 'out', now: Date, over: Partial<import('../src/lib/attendance-server').ScanInput> = {}) =>
    srv.recordScan({ settings, staffId, intent, via: 'qr', deviceId: null, distance: null, unclearPlace: false, now, ...over });

  const refuses = (code: string) => (err: unknown) => {
    assert.ok(err instanceof srv.AttendanceError, String(err));
    assert.equal(err.code, code);
    return true;
  };

  it('people cannot be added before the hours are set', async () => {
    await assert.rejects(srv.addStaff(restaurantId, [{ name: 'Ayşe', title: null }]), refuses('NOT_SET_UP'));
  });

  it('the first save makes the settings with their own secrets; a change keeps the old hours for past days', async () => {
    const first = await srv.saveAttendanceSettings(restaurantId, { graceMinutes: 10 }, at('2026-12-01', '10:00'));
    assert.ok(door.isDoorKey(first.doorKey) && door.isDoorKey(first.screenKey) && first.doorKey !== first.screenKey);
    assert.deepEqual(first.hours.hours[0], { start: 540, end: 1080 });
    await prisma.attendanceSettings.update({ where: { restaurantId }, data: { createdAt: at('2026-12-01', '10:00') } });

    const later = first.hours.hours.map((d) => (d ? { start: 600, end: 1140 } : null));
    settings = await srv.saveAttendanceSettings(restaurantId, { hours: later }, at('2026-12-15', '10:00'));
    assert.equal(settings.hours.history.length, 1);
    assert.equal(settings.hours.history[0].until, '2026-12-14');
    assert.equal(settings.graceMinutes, 10);
    assert.equal(settings.doorKey, first.doorKey);
    // Back to nine o'clock for the rest of the tests.
    settings = await srv.saveAttendanceSettings(restaurantId, { hours: first.hours.hours, graceMinutes: 5 }, at('2026-12-15', '11:00'));
    assert.equal(settings.hours.history.length, 1, 'several changes on one day leave one entry');
  });

  it('the location check is on from the start and works once the place of the door is saved', async () => {
    assert.deepEqual([settings.geoCheck, settings.geoStrict, settings.place], [true, true, null]);
    assert.equal(srv.placeToCheck(settings), null, 'nothing to compare with yet');
    const saved = await srv.saveDoorPlace(restaurantId, { lat: 41.0369, lng: 28.985, accuracy: 12.4 }, at('2026-12-15', '11:30'));
    assert.deepEqual(saved.place, { lat: 41.0369, lng: 28.985, accuracy: 12, setAt: at('2026-12-15', '11:30') });
    assert.deepEqual(srv.placeToCheck(saved), saved.place);

    const off = await srv.saveAttendanceSettings(restaurantId, { geoCheck: false });
    assert.deepEqual([srv.placeToCheck(off), off.place !== null], [null, true], 'the place is kept while the check is off');
    // Saving the place again says: check it.
    settings = await srv.saveDoorPlace(restaurantId, { lat: 41.0369, lng: 28.985, accuracy: 8 });
    assert.equal(settings.geoCheck, true);
    await assert.rejects(srv.saveDoorPlace(otherId, { lat: 41, lng: 29, accuracy: 5 }), refuses('NOT_SET_UP'));
  });

  it('renewing a key changes only that key', async () => {
    const renewed = await srv.renewDoorKey(restaurantId, 'door');
    assert.notEqual(renewed.doorKey, settings.doorKey);
    assert.equal(renewed.screenKey, settings.screenKey);
    await assert.rejects(srv.renewDoorKey(otherId, 'door'), refuses('NOT_SET_UP'));
  });

  it('everyone gets a different number, also when two managers add people at once', async () => {
    const batches = await Promise.all([
      srv.addStaff(restaurantId, [{ name: 'Ayşe Yılmaz', title: 'Garson' }, { name: 'Mehmet Kaya', title: null }], at('2026-12-15', '12:00')),
      srv.addStaff(restaurantId, [{ name: 'Can Demir', title: 'Mutfak' }], at('2026-12-15', '12:00')),
    ]);
    const codes = batches.flat().map((s) => s.code);
    assert.equal(new Set(codes).size, 3);
    assert.ok(codes.every((c) => /^\d{4}$/.test(c)));
    assert.deepEqual((await srv.loadStaff(restaurantId)).map((s) => s.name), ['Ayşe Yılmaz', 'Can Demir', 'Mehmet Kaya']);
  });

  it('in, out, and a tap that is repeated because the answer got lost', async () => {
    const [ayse] = await srv.loadStaff(restaurantId);
    const inAt = at('2026-12-21', '09:03');
    // The same tap twice at the same moment: one record.
    const both = await Promise.all([scan(ayse.id, 'in', inAt), scan(ayse.id, 'in', inAt)]);
    assert.deepEqual(both.map((r) => r.repeated).sort(), [false, true]);
    assert.equal(await prisma.staffShift.count({ where: { staffId: ayse.id } }), 1);
    await assert.rejects(scan(ayse.id, 'in', at('2026-12-21', '11:00')), refuses('ALREADY_IN'));

    const out = await scan(ayse.id, 'out', at('2026-12-21', '18:05'));
    assert.equal(out.repeated, false);
    const again = await scan(ayse.id, 'out', at('2026-12-21', '18:06'));
    assert.deepEqual([again.repeated, again.at], [true, out.at]);
    await assert.rejects(scan(ayse.id, 'out', at('2026-12-21', '18:30')), refuses('NOT_IN'));
  });

  it('a forgotten way out: next morning starts a new record and the old one stays open', async () => {
    const mehmet = (await srv.loadStaff(restaurantId)).find((s) => s.name === 'Mehmet Kaya')!;
    await scan(mehmet.id, 'in', at('2026-12-21', '09:20'));
    assert.deepEqual(await srv.loadDoorState(settings, mehmet, at('2026-12-21', '22:00')), { kind: 'in', since: at('2026-12-21', '09:20'), ask: true });
    // 23 hours later the door simply offers the way in.
    assert.deepEqual(await srv.loadDoorState(settings, mehmet, at('2026-12-22', '08:58')), { kind: 'out' });
    await scan(mehmet.id, 'in', at('2026-12-22', '08:58'));
    const report = await srv.loadAttendanceReport(restaurantId, settings, { from: '2026-12-21', to: '2026-12-22' }, at('2026-12-22', '09:30'));
    const own = report.reports.find((r) => r.staffId === mehmet.id)!;
    assert.deepEqual(own.days.map((d) => d.state), ['missing_out', 'inside']);
    assert.equal(own.days[0].late, 20);
    assert.equal(own.days[1].late, 0);
  });

  it('phones: remembered by a hash, one phone for two people and an unusual phone are noted', async () => {
    const [ayse, can] = await srv.loadStaff(restaurantId);
    const token = door.newPhoneToken();
    const hash = door.phoneTokenHash(token);
    const phone = await srv.rememberPhone(restaurantId, ayse.id, hash);
    assert.equal((await srv.findPhone(restaurantId, hash))?.staff.id, ayse.id);
    assert.equal(await srv.findPhone(otherId, hash), null, 'another business never recognises it');

    await scan(ayse.id, 'in', at('2026-12-22', '09:00'), { deviceId: phone, distance: 12 });
    // Can uses Ayşe's phone the same day.
    assert.equal(await srv.hasScannedWith({ deviceId: phone, staff: ayse }), true);
    assert.equal(await srv.hasScannedWith({ deviceId: phone, staff: can }), false, 'the phone has not been at the door with him yet');
    assert.equal(await srv.rememberPhone(restaurantId, can.id, hash), phone);
    await scan(can.id, 'in', at('2026-12-22', '09:02'), { deviceId: phone });
    // Ayşe leaves with a phone she never used before.
    const second = await srv.rememberPhone(restaurantId, ayse.id, door.phoneTokenHash(door.newPhoneToken()));
    await scan(ayse.id, 'out', at('2026-12-22', '17:58'), { deviceId: second, unclearPlace: true });

    const report = await srv.loadAttendanceReport(restaurantId, settings, { from: '2026-12-22', to: '2026-12-22' }, at('2026-12-22', '18:30'));
    assert.deepEqual(report.shared.get(`${ayse.id}|2026-12-22`), [can.id]);
    const shift = report.reports.find((r) => r.staffId === ayse.id)!.days[0].shifts[0];
    assert.deepEqual([...shift.flags].sort(), ['new_phone', 'unclear_place']);
    assert.equal(shift.inDistance, 12);

    // A new number forgets the phones that knew the old one.
    const renewed = await srv.updateStaff(restaurantId, can.id, { newCode: true, title: 'Barista' });
    assert.notEqual(renewed.code, can.code);
    assert.equal(renewed.title, 'Barista');
    assert.equal(await srv.findPhone(restaurantId, hash), null);
  });

  it('a manager adds, corrects and deletes times; two records never overlap', async () => {
    const [ayse] = await srv.loadStaff(restaurantId);
    const now = at('2026-12-22', '20:00');
    const day = (d: string, start: number, end: number | null) => ({ day: d, start, end, note: null });
    await assert.rejects(srv.saveShift(restaurantId, ayse.id, null, day('2026-12-21', 600, 700), 'u1', now), refuses('OVERLAP'));
    await assert.rejects(srv.saveShift(restaurantId, ayse.id, null, day('2026-12-22', 1260, 1320), 'u1', now), refuses('IN_FUTURE'));
    await assert.rejects(srv.saveShift(restaurantId, ayse.id, null, day('2026-12-18', 540, null), 'u1', now), refuses('BAD_TIMES'));
    await assert.rejects(srv.saveShift(otherId, ayse.id, null, day('2026-12-19', 540, 600), 'u1', now), refuses('NOT_FOUND'));

    // A night shift by hand, then corrected.
    const id = await srv.saveShift(restaurantId, ayse.id, null, day('2026-12-19', 1020, 60), 'u1', now);
    let row = await prisma.staffShift.findUniqueOrThrow({ where: { id } });
    assert.deepEqual([row.inAt, row.outAt, row.inVia, row.editedBy], [at('2026-12-19', '17:00'), at('2026-12-20', '01:00'), 'manual', 'u1']);
    await srv.saveShift(restaurantId, ayse.id, id, day('2026-12-19', 1020, 120), 'u1', now);
    row = await prisma.staffShift.findUniqueOrThrow({ where: { id } });
    assert.deepEqual(row.outAt, at('2026-12-20', '02:00'));

    await assert.rejects(srv.deleteShift(otherId, id), refuses('NOT_FOUND'));
    assert.deepEqual(await srv.deleteShift(restaurantId, id), { staffId: ayse.id, day: '2026-12-19' });

    // Filling in a forgotten way out completes the record.
    const mehmet = (await srv.loadStaff(restaurantId)).find((s) => s.name === 'Mehmet Kaya')!;
    const open = await prisma.staffShift.findFirstOrThrow({ where: { staffId: mehmet.id, day: '2026-12-21' } });
    assert.deepEqual(open.flags, ['no_out']);
    await srv.saveShift(restaurantId, mehmet.id, open.id, day('2026-12-21', 560, 1080), 'u1', now);
    const fixed = await prisma.staffShift.findUniqueOrThrow({ where: { id: open.id } });
    assert.deepEqual([fixed.flags, fixed.outVia, fixed.inVia], [[], 'manual', 'qr']);
  });

  it('days off for one person or everyone, set twice and cleared', async () => {
    const people = await srv.loadStaff(restaurantId);
    await srv.setLeave(restaurantId, 'everyone', ['2026-12-25'], 'leave');
    await srv.setLeave(restaurantId, [people[0].id], ['2026-12-24', '2026-12-25'], 'sick');
    const report = await srv.loadAttendanceReport(restaurantId, settings, { from: '2026-12-24', to: '2026-12-25' }, at('2026-12-26', '09:00'));
    assert.deepEqual(report.reports.map((r) => r.days.map((d) => d.leave ?? d.state)), [
      ['sick', 'sick'],
      ['absent', 'leave'],
      ['absent', 'leave'],
    ]);
    await srv.setLeave(restaurantId, 'everyone', ['2026-12-24', '2026-12-25'], null);
    assert.equal(await prisma.staffLeave.count({ where: { restaurantId } }), 0);
    await assert.rejects(srv.setLeave(otherId, [people[0].id], ['2026-12-24'], 'leave'), refuses('NOT_FOUND'));
  });

  it('someone who leaves keeps their past and stops scanning; coming back asks nothing of the time away', async () => {
    const can = (await srv.loadStaff(restaurantId)).find((s) => s.name === 'Can Demir')!;
    const leaves = async (now: Date, lastDay: string | null = null) => srv.markLeft(restaurantId, can.id, lastDay, 'u1', now);
    // Not before a day they were here, and not ahead.
    await assert.rejects(leaves(at('2026-12-22', '19:00'), '2026-12-21'), refuses('BAD_DAY'));
    await assert.rejects(leaves(at('2026-12-22', '19:00'), '2026-12-23'), refuses('BAD_DAY'));
    const { staff: left, checkedOutAt } = await leaves(at('2026-12-23', '10:00'));
    assert.deepEqual([left.archived, left.endedOn, checkedOutAt], [true, '2026-12-22', null], 'said on Wednesday: Tuesday was the last day with a record');
    await assert.rejects(scan(can.id, 'out', at('2026-12-22', '19:01')), refuses('STAFF_GONE'));
    assert.equal(await srv.findStaffByCode(restaurantId, can.code), null);

    const week = { from: '2026-12-21', to: '2026-12-27' };
    const during = await srv.loadAttendanceReport(restaurantId, settings, week, at('2026-12-28', '09:00'));
    assert.deepEqual(during.reports.find((r) => r.staffId === can.id)!.days.map((d) => d.state).slice(1), ['missing_out', 'off', 'off', 'off', 'off', 'off']);

    const states = async () => {
      const after = await srv.loadAttendanceReport(restaurantId, settings, week, at('2026-12-28', '09:00'));
      return after.reports.find((r) => r.staffId === can.id)!.days.map((d) => d.state).slice(1);
    };
    // Back on Friday before the day begins: expected that day.
    const back = await srv.bringBack(restaurantId, can.id, at('2026-12-25', '08:00'));
    assert.deepEqual([back.archived, back.endedOn], [false, null]);
    assert.deepEqual(await states(), ['missing_out', 'off', 'off', 'absent', 'absent', 'off']);
    // Left and taken back within the day was a mistake: the day counts as before.
    await leaves(at('2026-12-25', '12:00'));
    await srv.bringBack(restaurantId, can.id, at('2026-12-25', '12:05'));
    assert.deepEqual(await states(), ['missing_out', 'off', 'off', 'absent', 'absent', 'off']);
    // The last day was Thursday, back on Saturday at noon: that morning is not held against them.
    await leaves(at('2026-12-25', '07:00'), '2026-12-24');
    await srv.bringBack(restaurantId, can.id, at('2026-12-26', '12:00'));
    assert.deepEqual(await states(), ['missing_out', 'off', 'off', 'off', 'off', 'off']);
  });

  it('the last day can be corrected later, within the records', async () => {
    const [person] = await srv.addStaff(restaurantId, [{ name: 'Derya Ak', title: null }], at('2026-12-14', '08:00'));
    await srv.saveShift(restaurantId, person.id, null, { day: '2026-12-16', start: 540, end: 1080, note: null }, 'u1', at('2026-12-16', '20:00'));
    await srv.setLeave(restaurantId, [person.id], ['2026-12-18'], 'sick');
    const now = at('2026-12-22', '10:00');
    const records = (await srv.loadStaffRecords(settings, now)).get(person.id);
    assert.deepEqual(records, { lastShift: '2026-12-16', last: '2026-12-18', insideSince: null, forgottenSince: null });
    assert.equal((await srv.markLeft(restaurantId, person.id, null, 'u1', now)).staff.endedOn, '2026-12-18', 'the sick day was still theirs');
    const change = (endedOn: string) => srv.updateStaff(restaurantId, person.id, { endedOn }, now);
    assert.equal((await change('2026-12-21')).endedOn, '2026-12-21');
    for (const day of ['2026-12-15', '2026-12-23']) await assert.rejects(change(day), refuses('BAD_DAY'), day);
    await srv.bringBack(restaurantId, person.id, now);
    await assert.rejects(change('2026-12-21'), refuses('BAD_DAY'), 'back at work: there is no last day');
    await srv.deleteStaff(restaurantId, person.id);
  });

  it('whoever leaves while at work is checked out with that moment', async () => {
    const [person] = await srv.addStaff(restaurantId, [{ name: 'Naz Er', title: null }], at('2026-12-22', '08:00'));
    await scan(person.id, 'in', at('2026-12-22', '09:00'));
    const now = at('2026-12-22', '14:30');
    assert.deepEqual((await srv.loadStaffRecords(settings, now)).get(person.id)?.insideSince, at('2026-12-22', '09:00'));
    const { staff, checkedOutAt } = await srv.markLeft(restaurantId, person.id, null, 'u1', now);
    assert.deepEqual([staff.endedOn, checkedOutAt], ['2026-12-22', now]);
    const row = await prisma.staffShift.findFirstOrThrow({ where: { staffId: person.id } });
    assert.deepEqual([row.outAt, row.outVia, row.editedBy], [now, 'manual', 'u1']);
    assert.equal((await srv.markLeft(restaurantId, person.id, null, 'u2', now)).checkedOutAt, null, 'said twice changes nothing');
    await srv.deleteStaff(restaurantId, person.id);
  });

  it('whoever leaves the morning after a forgotten way out gets no hours for the night', async () => {
    const [person] = await srv.addStaff(restaurantId, [{ name: 'Oya Tan', title: null }], at('2026-12-21', '08:00'));
    await scan(person.id, 'in', at('2026-12-21', '14:00'));
    const now = at('2026-12-22', '09:30');
    assert.equal((await srv.loadStaffRecords(settings, now)).get(person.id)?.insideSince, null, 'nobody is shown as inside for that');
    const { staff, checkedOutAt } = await srv.markLeft(restaurantId, person.id, null, 'u1', now);
    assert.deepEqual([staff.endedOn, checkedOutAt], ['2026-12-21', null]);
    const report = await srv.loadAttendanceReport(restaurantId, settings, { from: '2026-12-21', to: '2026-12-22' }, now);
    const own = report.reports.find((r) => r.staffId === person.id)!;
    assert.deepEqual([own.days[0].state, own.totals.minutes], ['missing_out', 0]);
    await srv.deleteStaff(restaurantId, person.id);
  });

  it('marked as left by mistake and taken back: they are still at work, on the phone they had', async () => {
    const [person] = await srv.addStaff(restaurantId, [{ name: 'Tuna Ay', title: null }], at('2026-12-21', '08:00'));
    await prisma.staffDevice.create({ data: { restaurantId, staffId: person.id, tokenHash: `left-${person.id}` } });
    await scan(person.id, 'in', at('2026-12-21', '09:00'));
    await srv.markLeft(restaurantId, person.id, null, 'u1', at('2026-12-21', '14:00'));
    assert.equal(await srv.findPhone(restaurantId, `left-${person.id}`), null, 'not while they are gone');
    await srv.bringBack(restaurantId, person.id, at('2026-12-21', '14:01'));
    assert.equal((await srv.findPhone(restaurantId, `left-${person.id}`))?.staff.id, person.id);
    const out = await scan(person.id, 'out', at('2026-12-21', '18:02'));
    assert.equal(out.kind, 'out');
    const row = await prisma.staffShift.findFirstOrThrow({ where: { staffId: person.id } });
    assert.deepEqual([row.inAt, row.outAt, row.outVia, row.editedAt], [at('2026-12-21', '09:00'), at('2026-12-21', '18:02'), 'qr', null]);
    await srv.deleteStaff(restaurantId, person.id);
  });

  const week = (hours: { start: number; end: number } | null) => Array.from({ length: 7 }, () => hours);

  it('a shift planned for thirteen hours is not a forgotten one before it ends', async () => {
    const [person] = await srv.addStaff(restaurantId, [{ name: 'Uzun Gün', title: null }], at('2026-12-21', '08:00'));
    const long = await srv.updateStaff(restaurantId, person.id, { hours: week({ start: 600, end: 1380 }) }, at('2026-12-21', '08:01'));
    await scan(person.id, 'in', at('2026-12-21', '09:55'));
    const now = at('2026-12-21', '22:30');
    assert.deepEqual(await srv.loadDoorState(settings, long, now), { kind: 'in', since: at('2026-12-21', '09:55'), ask: false });
    assert.deepEqual((await srv.loadStaffRecords(settings, now)).get(person.id)?.insideSince, at('2026-12-21', '09:55'));
    assert.deepEqual((await srv.markLeft(restaurantId, person.id, null, 'u1', now)).checkedOutAt, now);
    await srv.deleteStaff(restaurantId, person.id);
  });

  it('left long after the planned end: no time is made up, and taking it back lets them go on', async () => {
    const [person] = await srv.addStaff(restaurantId, [{ name: 'Geç Kalan', title: null }], at('2026-12-21', '07:00'));
    await scan(person.id, 'in', at('2026-12-21', '08:00'));
    const now = at('2026-12-21', '21:00');
    const known = (await srv.loadStaffRecords(settings, now)).get(person.id);
    assert.deepEqual([known?.insideSince, known?.forgottenSince], [null, at('2026-12-21', '08:00')], 'the dialog says that the way out is missing');
    assert.equal((await srv.markLeft(restaurantId, person.id, null, 'u1', now)).checkedOutAt, null);
    await srv.bringBack(restaurantId, person.id, at('2026-12-21', '21:01'));
    assert.equal((await scan(person.id, 'out', at('2026-12-21', '21:30'))).kind, 'out');
    const row = await prisma.staffShift.findFirstOrThrow({ where: { staffId: person.id } });
    assert.deepEqual([row.outAt, row.flags], [at('2026-12-21', '21:30'), []]);
    await srv.deleteStaff(restaurantId, person.id);
  });

  it('left before midnight by mistake and taken back after it: the night shift goes on', async () => {
    const [person] = await srv.addStaff(restaurantId, [{ name: 'Gece Vardiyası', title: null }], at('2026-12-21', '10:00'));
    await srv.updateStaff(restaurantId, person.id, { hours: week({ start: 960, end: 60 }) }, at('2026-12-21', '10:01'));
    await scan(person.id, 'in', at('2026-12-21', '16:00'));
    await srv.markLeft(restaurantId, person.id, null, 'u1', at('2026-12-21', '23:50'));
    await srv.bringBack(restaurantId, person.id, at('2026-12-22', '00:10'));
    assert.equal((await scan(person.id, 'out', at('2026-12-22', '01:05'))).day, '2026-12-21');
    // The next morning it was no slip of the finger: the way out stays.
    await scan(person.id, 'in', at('2026-12-22', '16:00'));
    await srv.markLeft(restaurantId, person.id, null, 'u1', at('2026-12-22', '23:50'));
    await srv.bringBack(restaurantId, person.id, at('2026-12-23', '09:00'));
    const last = await prisma.staffShift.findFirstOrThrow({ where: { staffId: person.id }, orderBy: { inAt: 'desc' } });
    assert.deepEqual(last.outAt, at('2026-12-22', '23:50'));
    await srv.deleteStaff(restaurantId, person.id);
  });

  it('own hours given right after somebody was entered count for the days entered for them before', async () => {
    const [person] = await srv.addStaff(restaurantId, [{ name: 'Sonradan Yazılan', title: null, startedOn: '2026-12-21' }], at('2026-12-23', '08:00'));
    await srv.updateStaff(restaurantId, person.id, { hours: week({ start: 600, end: 1140 }) }, at('2026-12-23', '08:01'));
    for (const day of ['2026-12-21', '2026-12-22']) {
      await srv.saveShift(restaurantId, person.id, null, { day, start: 600, end: 1140, note: null }, 'u1', at('2026-12-23', '08:05'));
    }
    const { reports } = await srv.loadAttendanceReport(restaurantId, settings, { from: '2026-12-21', to: '2026-12-22' }, at('2026-12-23', '08:06'));
    const { totals } = reports.find((r) => r.staffId === person.id)!;
    assert.deepEqual([totals.lateCount, totals.minutes, totals.plannedMinutes], [0, 1080, 1080]);
    // Changed on a later day, the days before keep what was in force.
    await srv.updateStaff(restaurantId, person.id, { hours: week({ start: 480, end: 1020 }) }, at('2026-12-28', '08:00'));
    const later = await srv.loadAttendanceReport(restaurantId, settings, { from: '2026-12-21', to: '2026-12-22' }, at('2026-12-28', '08:01'));
    assert.equal(later.reports.find((r) => r.staffId === person.id)!.totals.lateCount, 0);
    await srv.deleteStaff(restaurantId, person.id);
  });

  it('a time corrected by hand still says so after leaving was taken back', async () => {
    const [person] = await srv.addStaff(restaurantId, [{ name: 'Suna Ok', title: null }], at('2026-12-21', '08:00'));
    await scan(person.id, 'in', at('2026-12-21', '09:20'));
    const { id } = await prisma.staffShift.findFirstOrThrow({ where: { staffId: person.id } });
    const corrected = at('2026-12-21', '11:00');
    await srv.saveShift(restaurantId, person.id, id, { day: '2026-12-21', start: 540, end: null, note: null }, 'u0', corrected);
    await srv.markLeft(restaurantId, person.id, null, 'u1', at('2026-12-21', '14:00'));
    await srv.bringBack(restaurantId, person.id, at('2026-12-21', '14:01'));
    const row = await prisma.staffShift.findFirstOrThrow({ where: { staffId: person.id } });
    assert.deepEqual([row.inAt, row.outAt, row.outVia, row.editedAt, row.editedBy], [at('2026-12-21', '09:00'), null, null, corrected, 'u0']);
    await srv.deleteStaff(restaurantId, person.id);
  });

  it('whoever comes before their first day is in every list with their time', async () => {
    const [person] = await srv.addStaff(restaurantId, [{ name: 'Erken Gelen', title: null, startedOn: '2027-01-04' }], at('2026-12-21', '08:00'));
    await scan(person.id, 'in', at('2026-12-23', '09:00'));
    const at11 = at('2026-12-23', '11:00');
    const today = await srv.loadAttendanceReport(restaurantId, settings, { from: '2026-12-22', to: '2026-12-24' }, at11);
    assert.deepEqual(today.reports.find((r) => r.staffId === person.id)?.days.map((d) => d.state), ['off', 'inside', 'off']);
    await scan(person.id, 'out', at('2026-12-23', '17:00'));
    const month = await srv.loadAttendanceReport(restaurantId, settings, { from: '2026-12-01', to: '2026-12-31' }, at('2026-12-31', '20:00'));
    const own = month.reports.find((r) => r.staffId === person.id)!;
    assert.deepEqual([own.totals.minutes, own.totals.absentCount, own.totals.lateCount, own.days[22].extra], [480, 0, 0, true]);
    const before = await srv.loadAttendanceReport(restaurantId, settings, { from: '2026-12-14', to: '2026-12-20' }, at11);
    assert.ok(!before.staff.some((s) => s.id === person.id));
    await srv.deleteStaff(restaurantId, person.id);
  });

  it('a first day of their own: ahead, in the past, changed later', async () => {
    const now = at('2026-12-22', '12:00');
    const [soon, since] = await srv.addStaff(
      restaurantId,
      [
        { name: 'Yarın Gelen', title: null, startedOn: '2026-12-24' },
        { name: 'Dün Başlayan', title: null, startedOn: '2026-12-21' },
      ],
      now,
    );
    assert.deepEqual([soon.startedOn, since.startedOn], ['2026-12-24', '2026-12-21']);
    const week = await srv.loadAttendanceReport(restaurantId, settings, { from: '2026-12-21', to: '2026-12-25' }, at('2026-12-26', '09:00'));
    const states = (id: string) => week.reports.find((r) => r.staffId === id)!.days.map((d) => d.state);
    assert.deepEqual(states(soon.id), ['off', 'off', 'off', 'absent', 'absent']);
    assert.deepEqual(states(since.id), ['off', 'off', 'absent', 'absent', 'absent'], 'put on the list on Tuesday at noon: nobody could scan for them before');
    await srv.saveShift(restaurantId, since.id, null, { day: '2026-12-21', start: 540, end: 1080, note: null }, 'u1', now);
    const starts = (startedOn: string) => srv.updateStaff(restaurantId, since.id, { startedOn }, now);
    // Later than a day they worked: that day keeps its time and is a day outside the plan.
    assert.equal((await starts('2026-12-22')).startedOn, '2026-12-22');
    const moved = await srv.loadAttendanceReport(restaurantId, settings, { from: '2026-12-21', to: '2026-12-21' }, now);
    assert.deepEqual(moved.reports.find((r) => r.staffId === since.id)!.days.map((d) => [d.state, d.extra, d.minutes]), [['done', true, 540]]);
    assert.equal((await starts('2026-12-19')).startedOn, '2026-12-19');
    for (const day of ['2025-12-20', '2027-02-21']) await assert.rejects(starts(day), refuses('BAD_DAY'), day);
    await assert.rejects(srv.addStaff(restaurantId, [{ name: 'X', title: null, startedOn: '2027-06-01' }], now), refuses('BAD_DAY'));
    // Entered ahead and never came: no day of theirs counts, and nothing has to be chosen.
    assert.equal((await srv.markLeft(restaurantId, soon.id, null, 'u1', now)).staff.archived, true);
    for (const { id } of [soon, since]) await srv.deleteStaff(restaurantId, id);
  });

  it('closed days: tapped at the same time none gets lost, and nobody is expected on them', async () => {
    const days = ['2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01'];
    await Promise.all(days.map((day) => srv.setHolidays(restaurantId, [day], true)));
    assert.deepEqual((await srv.loadAttendanceSettings(restaurantId))!.hours.holidays, days);
    const open = await srv.setHolidays(restaurantId, ['2026-12-31', '2027-01-01'], false);
    assert.deepEqual(open.hours.holidays, ['2026-12-24', '2026-12-25']);
    const report = await srv.loadAttendanceReport(restaurantId, open, { from: '2026-12-23', to: '2026-12-26' }, at('2026-12-28', '09:00'));
    const mehmet = report.staff.find((s) => s.name === 'Mehmet Kaya')!;
    assert.deepEqual(report.reports.find((r) => r.staffId === mehmet.id)!.days.map((d) => [d.state, d.holiday]), [['absent', false], ['off', true], ['off', true], ['absent', false]]);
    // Whoever comes is recorded on that very day.
    const came = await srv.recordScan({ settings: open, staffId: mehmet.id, intent: 'in', via: 'qr', deviceId: null, distance: null, unclearPlace: false, now: at('2026-12-25', '11:00') });
    assert.equal(came.day, '2026-12-25');
    const { id } = await prisma.staffShift.findFirstOrThrow({ where: { staffId: mehmet.id, day: '2026-12-25' } });
    await srv.deleteShift(restaurantId, id, at('2026-12-22', '12:00'));
    settings = await srv.setHolidays(restaurantId, ['2026-12-24', '2026-12-25'], false);
    assert.deepEqual(settings.hours.holidays, []);
    await assert.rejects(srv.setHolidays(otherId, ['2026-12-24'], true), refuses('NOT_SET_UP'));
  });

  it('own hours apply from the day they are set', async () => {
    const [ayse] = await srv.loadStaff(restaurantId);
    const evening = Array.from({ length: 7 }, (_, i) => (i === 0 ? null : { start: 1020, end: 60 }));
    const changed = await srv.updateStaff(restaurantId, ayse.id, { hours: evening }, at('2026-12-24', '12:00'));
    assert.deepEqual(changed.hours.history, [{ until: '2026-12-23', hours: null }]);
    const same = await srv.updateStaff(restaurantId, ayse.id, { hours: evening }, at('2026-12-26', '12:00'));
    assert.equal(same.hours.history.length, 1, 'saving the same hours again changes nothing');
  });

  it('a person sees their own week: the plan, the stamps and where they stand', async () => {
    const mehmet = (await srv.loadStaff(restaurantId)).find((s) => s.name === 'Mehmet Kaya')!;
    const now = at('2026-12-22', '12:00');
    const week = await srv.loadOwnWeek(settings, mehmet, now);
    assert.deepEqual([week.state.kind, week.activeDay, week.report.days[0].day, week.report.days.length], ['in', '2026-12-22', '2026-12-21', 7]);
    const card = view.toDoorPerson({ name: mehmet.name, title: mehmet.title, ...week, locale: 'tr', proven: true });
    assert.deepEqual([card.firstName, card.plan, card.state], ['Mehmet', '09:00 – 18:00', { kind: 'in', since: '08:58', ask: false }]);
    assert.deepEqual(
      card.week.slice(0, 3).map((d) => [d.label, d.in, d.out, d.note, d.active]),
      [
        ['Pzt', '09:20', '18:00', '20 dk geç', false],
        ['Sal', '08:58', null, null, true],
        ['Çar', null, null, '09:00 – 18:00', false],
      ],
    );
    assert.deepEqual([card.activeTotal, card.held], ['3 sa 2 dk', false]);
    // A phone that only typed the number (it may have been guessed) learns the plan and the button, no hours.
    const stranger = view.toDoorPerson({ name: mehmet.name, title: mehmet.title, ...week, locale: 'tr', proven: false });
    assert.deepEqual([stranger.held, stranger.total, stranger.activeTotal, stranger.state], [true, null, null, { kind: 'in', since: '', ask: false }]);
    // Asked about a way out that may be forgotten, it is not told either when they came.
    const night = view.toDoorPerson({ name: mehmet.name, title: null, ...week, state: { kind: 'in', since: at('2026-12-21', '09:20'), ask: true }, locale: 'tr', proven: false });
    assert.deepEqual(night.state, { kind: 'in', since: '', ask: true });
    // "Your hours appear after the first scan" goes by the plan alone: it must not tell apart who came, was sick or was away.
    const held = (now: Date, state: string) => srv.loadOwnWeek(settings, mehmet, now).then((own) => assert.equal(view.toDoorPerson({ name: 'x', title: null, ...own, locale: 'tr', proven: false }).held, state === 'held', state));
    await held(at('2026-12-28', '10:00'), 'monday morning, nothing before');
    await srv.setLeave(restaurantId, [mehmet.id], ['2026-12-28'], 'sick');
    await held(at('2026-12-29', '10:00'), 'held');
    await srv.setLeave(restaurantId, [mehmet.id], ['2026-12-28'], null);
    await held(at('2026-12-29', '10:00'), 'held');
    assert.ok(!JSON.stringify(stranger).includes('09:20') && !JSON.stringify(stranger).includes('08:58') && !JSON.stringify(stranger).includes('geç'));
    assert.equal(stranger.week[2].note, '09:00 – 18:00', 'the plan of a coming day is not about the person');
    // Sunday evening: nothing planned, the card still shows the week it belongs to.
    const sunday = await srv.loadOwnWeek(settings, mehmet, at('2026-12-27', '20:00'));
    assert.deepEqual([sunday.activeDay, sunday.report.days[6].day], ['2026-12-27', '2026-12-27']);
  });

  it('the shift plan: saved, seen by the scan, the report and the phone, copied over, and taken back', async () => {
    const [person, late] = await srv.addStaff(restaurantId, [{ name: 'Plan Bir', title: null }, { name: 'Plan İki', title: null, startedOn: '2026-12-22' }], at('2026-12-20', '08:00'));
    const saved = await srv.savePlan(restaurantId, [
      { staffId: person.id, day: '2026-12-22', hours: { start: 600, end: 700 } },
      // The last word for a day counts.
      { staffId: person.id, day: '2026-12-22', hours: { start: 960, end: 0 } },
      { staffId: person.id, day: '2026-12-23', hours: 'off' },
      { staffId: late.id, day: '2026-12-21', hours: 'off' },
    ]);
    assert.equal(saved.saved, 2, 'a day before the first one is left out');
    await assert.rejects(srv.savePlan(otherId, [{ staffId: person.id, day: '2026-12-22', hours: 'off' }]), refuses('NOT_FOUND'));

    const now = at('2026-12-23', '01:00');
    await scan(person.id, 'in', at('2026-12-22', '16:10'));
    await scan(person.id, 'out', now);
    const range = { from: '2026-12-21', to: '2026-12-27' };
    const mine = async () => (await srv.loadAttendanceReport(restaurantId, settings, range, now, { overtime: true })).reports.find((r) => r.staffId === person.id)!;
    assert.equal((await mine()).days[1].late, 10);
    assert.equal((await mine()).days[2].plan, null);

    await srv.savePlan(restaurantId, [{ staffId: person.id, day: '2026-12-23', hours: null }]);
    assert.ok((await mine()).days[2].plan, 'back to the usual hours');
    const planned = await srv.loadPlannedStaff(restaurantId, { from: '2026-12-28', to: '2027-01-03' });
    assert.equal(planned.staff.find((s) => s.id === person.id)!.hours.days!.get('2026-12-22')!.start, 960, 'last week comes along');
  });

  it('shifts planned for the time somebody was away are not held against them', async () => {
    const [person] = await srv.addStaff(restaurantId, [{ name: 'Plan Üç', title: null }], at('2026-12-01', '08:00'));
    await srv.savePlan(restaurantId, ['2026-12-10', '2026-12-13', '2026-12-20'].map((day) => ({ staffId: person.id, day, hours: { start: 540, end: 1080 } })));
    await srv.markLeft(restaurantId, person.id, '2026-12-08', 'test', at('2026-12-09', '10:00'));
    await srv.bringBack(restaurantId, person.id, at('2026-12-15', '08:00'));
    const left = await prisma.staffDayPlan.findMany({ where: { staffId: person.id }, select: { day: true } });
    assert.deepEqual(left.map((row) => row.day), ['2026-12-20']);
  });

  it('ready shifts and the overtime rule are kept with the settings', async () => {
    const saved = await srv.saveAttendanceSettings(restaurantId, { shiftTypes: [{ name: 'Sabah', start: 480, end: 960 }], overtime: { weekHours: 40 } });
    assert.deepEqual(saved.shiftTypes, [{ name: 'Sabah', start: 480, end: 960 }]);
    assert.deepEqual(saved.overtime, { weekHours: 40, breaks: true });
  });

  it('deleting a person deletes their records', async () => {
    const [ayse] = await srv.loadStaff(restaurantId);
    await assert.rejects(srv.deleteStaff(otherId, ayse.id), refuses('NOT_FOUND'));
    await srv.deleteStaff(restaurantId, ayse.id);
    assert.equal(await prisma.staffShift.count({ where: { staffId: ayse.id } }), 0);
    assert.equal(await prisma.staffDevice.count({ where: { staffId: ayse.id } }), 0);
  });
});
