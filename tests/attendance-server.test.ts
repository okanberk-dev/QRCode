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
    assert.deepEqual(await srv.loadDoorState(mehmet.id, at('2026-12-21', '22:00')), { kind: 'in', since: at('2026-12-21', '09:20'), ask: true });
    // 23 hours later the door simply offers the way in.
    assert.deepEqual(await srv.loadDoorState(mehmet.id, at('2026-12-22', '08:58')), { kind: 'out' });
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
    const left = await srv.updateStaff(restaurantId, can.id, { archived: true }, at('2026-12-22', '19:00'));
    assert.deepEqual([left.archived, left.endedOn], [true, '2026-12-22'], 'they were here today');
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
    const back = await srv.updateStaff(restaurantId, can.id, { archived: false }, at('2026-12-25', '08:00'));
    assert.equal(back.archived, false);
    assert.deepEqual(await states(), ['missing_out', 'off', 'off', 'absent', 'absent', 'off']);
    // Left and taken back within the day was a mistake: the day counts as before.
    await srv.updateStaff(restaurantId, can.id, { archived: true }, at('2026-12-25', '12:00'));
    await srv.updateStaff(restaurantId, can.id, { archived: false }, at('2026-12-25', '12:05'));
    assert.deepEqual(await states(), ['missing_out', 'off', 'off', 'absent', 'absent', 'off']);
    // Left on Thursday evening, back on Saturday at noon: that morning is not held against them.
    await srv.updateStaff(restaurantId, can.id, { archived: true }, at('2026-12-25', '07:00'));
    await srv.updateStaff(restaurantId, can.id, { archived: false }, at('2026-12-26', '12:00'));
    assert.deepEqual(await states(), ['missing_out', 'off', 'off', 'off', 'off', 'off']);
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
    assert.ok(!JSON.stringify(stranger).includes('09:20') && !JSON.stringify(stranger).includes('08:58') && !JSON.stringify(stranger).includes('geç'));
    assert.equal(stranger.week[2].note, '09:00 – 18:00', 'the plan of a coming day is not about the person');
    // Sunday evening: nothing planned, the card still shows the week it belongs to.
    const sunday = await srv.loadOwnWeek(settings, mehmet, at('2026-12-27', '20:00'));
    assert.deepEqual([sunday.activeDay, sunday.report.days[6].day], ['2026-12-27', '2026-12-27']);
  });

  it('deleting a person deletes their records', async () => {
    const [ayse] = await srv.loadStaff(restaurantId);
    await assert.rejects(srv.deleteStaff(otherId, ayse.id), refuses('NOT_FOUND'));
    await srv.deleteStaff(restaurantId, ayse.id);
    assert.equal(await prisma.staffShift.count({ where: { staffId: ayse.id } }), 0);
    assert.equal(await prisma.staffDevice.count({ where: { staffId: ayse.id } }), 0);
  });
});
