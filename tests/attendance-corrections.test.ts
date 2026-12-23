/**
 * Staff hours against a real PostgreSQL (CLAUDE.md §68): what goes wrong on an
 * ordinary day and has to come out right. A scan while the owner is typing,
 * leaving after midnight, scanning that was stopped, people and accounts that
 * are deleted. Skipped unless TEST_DATABASE_URL points at a scratch database;
 * refuses production.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

const url = process.env.TEST_DATABASE_URL?.trim();
const liveRef = process.env.BILLING_LIVE_DB_REF?.trim();
const skip = !url ? 'TEST_DATABASE_URL not set' : liveRef && url.includes(liveRef) ? 'refusing the production database' : false;

/** "08:55" or "08:55:40" in Istanbul. */
const at = (day: string, clock: string) => new Date(`${day}T${clock.length === 5 ? `${clock}:00` : clock}+03:00`);
const EVERY_DAY = (start: number, end: number) => Array.from({ length: 7 }, () => ({ start, end }));

describe('staff hours: corrections, nights and closed times (database)', { skip }, () => {
  const suffix = randomBytes(5).toString('hex');
  const shops: string[] = [];
  const users: string[] = [];
  let prisma: import('@prisma/client').PrismaClient;
  let srv: typeof import('../src/lib/attendance-server');
  let modules: typeof import('../src/lib/plan-modules');

  before(async () => {
    process.env.DATABASE_URL = url;
    process.env.DIRECT_URL = url;
    process.env.JWT_SECRET ??= 'test-secret';
    ({ prisma } = await import('../src/lib/prisma'));
    srv = await import('../src/lib/attendance-server');
    modules = await import('../src/lib/plan-modules');
  });

  after(async () => {
    await prisma.restaurant.deleteMany({ where: { id: { in: shops } } });
    await prisma.adminAuditLog.deleteMany({ where: { payload: { path: ['test'], equals: suffix } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
  });

  const refuses = (code: string) => (err: unknown) => err instanceof srv.AttendanceError && err.code === code;

  async function owner(plan = 'monthly') {
    const n = users.length;
    const user = await prisma.user.create({
      data: { email: `mesai-fix-${n}-${suffix}@example.test`, passwordHash: 'x', plan },
      select: { id: true, email: true },
    });
    users.push(user.id);
    return user;
  }

  /** A business with its hours and one person, set up on 1 December. */
  async function shop(hours = EVERY_DAY(540, 1080), over: { userId?: string; attendanceEnabled?: boolean } = {}) {
    const n = shops.length;
    const { id } = await prisma.restaurant.create({ data: { name: `Mesai ${n}`, slug: `mesai-fix-${n}-${suffix}`, ...over }, select: { id: true } });
    shops.push(id);
    const settings = await srv.saveAttendanceSettings(id, { hours }, at('2026-12-01', '10:00'));
    const [person] = await srv.addStaff(id, [{ name: 'Ali Can', title: null }], at('2026-12-01', '10:00'));
    const scan = (intent: 'in' | 'out', now: Date, deviceId: string | null = null) =>
      srv.recordScan({ settings, staffId: person.id, intent, via: 'qr', deviceId, distance: null, unclearPlace: false, now });
    const stays = () => prisma.staffShift.findMany({ where: { staffId: person.id }, orderBy: { inAt: 'asc' } });
    return { id, settings, person, scan, stays };
  }

  // ── corrections ────────────────────────────────────────────────────────

  it('a way out scanned while the owner is typing is not lost', async () => {
    const { id, person, scan, stays } = await shop();
    await scan('in', at('2026-12-21', '09:00:10'));
    const [open] = await stays();
    const opened = { start: 540, end: null };
    await scan('out', at('2026-12-21', '18:00:10'));

    const note = { day: '2026-12-21', start: 540, end: null, note: 'Erken geldi' };
    await assert.rejects(srv.saveShift(id, person.id, open.id, { ...note, seen: opened }, 'u1', at('2026-12-21', '18:01')), refuses('CHANGED'));
    assert.deepEqual((await stays())[0].outAt, at('2026-12-21', '18:00:10'));

    // Opened again: the note is saved, the scans keep their seconds and nothing reads as corrected.
    await srv.saveShift(id, person.id, open.id, { ...note, end: 1080, seen: { start: 540, end: 1080 } }, 'u1', at('2026-12-21', '18:02'));
    const [saved] = await stays();
    assert.deepEqual([saved.note, saved.inAt, saved.outAt, saved.editedAt], ['Erken geldi', at('2026-12-21', '09:00:10'), at('2026-12-21', '18:00:10'), null]);

    // Taking the way out away on purpose still works while they can be at work.
    await srv.saveShift(id, person.id, open.id, { ...note, seen: { start: 540, end: 1080 } }, 'u1', at('2026-12-21', '18:03'));
    assert.deepEqual([(await stays())[0].outAt, (await stays())[0].editedBy], [null, 'u1']);
  });

  it('out and in again within the same minute can be corrected afterwards', async () => {
    const { id, person, scan, stays } = await shop();
    await scan('in', at('2026-12-21', '08:50'));
    await scan('out', at('2026-12-21', '08:55:40'));
    await scan('in', at('2026-12-21', '08:55:52'));
    const [, second] = await stays();
    await srv.saveShift(id, person.id, second.id, { day: '2026-12-21', start: 535, end: 1080, note: null, seen: { start: 535, end: null } }, 'u1', at('2026-12-21', '20:00'));
    assert.deepEqual((await stays())[1].outAt, at('2026-12-21', '18:00'));
    // A real overlap is still one.
    await assert.rejects(srv.saveShift(id, person.id, null, { day: '2026-12-21', start: 534, end: 536, note: null }, 'u1', at('2026-12-21', '20:00')), refuses('OVERLAP'));
  });

  it('two stays that touch in one minute: the first one can be corrected too', async () => {
    const { id, person, scan, stays } = await shop();
    await scan('in', at('2026-12-21', '08:50'));
    await scan('out', at('2026-12-21', '08:55:40'));
    await scan('in', at('2026-12-21', '08:55:52'));
    const [first] = await stays();
    // Came earlier than the scan says; the way out stays at 08:55, seconds before the second way in.
    await srv.saveShift(id, person.id, first.id, { day: '2026-12-21', start: 520, end: 535, note: null, seen: { start: 530, end: 535 } }, 'u1', at('2026-12-21', '20:00'));
    assert.deepEqual((await stays())[0].inAt, at('2026-12-21', '08:40'));
    await assert.rejects(
      srv.saveShift(id, person.id, first.id, { day: '2026-12-21', start: 520, end: 536, note: null, seen: { start: 520, end: 535 } }, 'u1', at('2026-12-21', '20:00')),
      refuses('OVERLAP'),
    );
  });

  it('“new check-in” tapped by mistake: the first record can go on', async () => {
    const { id, scan, stays } = await shop();
    await scan('in', at('2026-12-21', '09:00'));
    const wrong = await scan('in', at('2026-12-21', '21:30'));
    assert.equal(wrong.repeated, false);
    const [first, second] = await stays();
    assert.deepEqual(first.flags, ['no_out']);
    await srv.deleteShift(id, second.id, at('2026-12-21', '21:40'));
    const out = await scan('out', at('2026-12-21', '23:00'));
    assert.deepEqual([out.kind, out.day, (await stays())[0].flags], ['out', '2026-12-21', []]);
  });

  it('a note alone changes nothing else, on a forgotten way out and on in and out in one minute too', async () => {
    const { id, person, scan, stays } = await shop();
    await scan('in', at('2026-12-19', '09:00'));
    await scan('in', at('2026-12-21', '08:55:10'));
    await scan('out', at('2026-12-21', '08:55:50'));
    const [forgotten, short] = await stays();
    const later = at('2026-12-22', '10:00');
    await srv.saveShift(id, person.id, forgotten.id, { day: '2026-12-19', start: 540, end: null, note: 'Sordum', seen: { start: 540, end: null } }, 'u1', later);
    await srv.saveShift(id, person.id, short.id, { day: '2026-12-21', start: 535, end: 535, note: 'Deneme', seen: { start: 535, end: 535 } }, 'u1', later);
    const rows = await stays();
    assert.deepEqual(rows.map((r) => r.note), ['Sordum', 'Deneme']);
    for (const [i, before] of [forgotten, short].entries()) {
      assert.deepEqual([rows[i].inAt, rows[i].outAt, rows[i].flags, rows[i].editedAt], [before.inAt, before.outAt, before.flags, null]);
    }
    // Typed as new times, the same two are still refused.
    await assert.rejects(srv.saveShift(id, person.id, null, { day: '2026-12-21', start: 600, end: 600, note: null }, 'u1', later), refuses('BAD_TIMES'));
  });

  // ── nights ─────────────────────────────────────────────────────────────

  it('leaving after the planned end of an evening shift: the card stays on that day', async () => {
    const { settings, person, scan } = await shop(EVERY_DAY(960, 60));
    // Sunday evening, out on Monday at 01:12.
    await scan('in', at('2026-12-20', '15:58'));
    const out = await scan('out', at('2026-12-21', '01:12'));
    assert.equal(out.day, '2026-12-20');
    const right = await srv.loadOwnWeek(settings, person, at('2026-12-21', '01:12'), out.day);
    assert.deepEqual([right.activeDay, right.report.days[6].minutes], ['2026-12-20', 554]);
    // Opened again a little later, without a scan.
    assert.equal((await srv.loadOwnWeek(settings, person, at('2026-12-21', '01:40'))).activeDay, '2026-12-20');
    assert.equal((await srv.loadOwnWeek(settings, person, at('2026-12-21', '11:00'))).activeDay, '2026-12-21');
    // Back in to finish something: still Sunday's evening, so Monday's lateness is not hidden by it.
    const back = await scan('in', at('2026-12-21', '01:20'));
    await scan('out', at('2026-12-21', '02:00'));
    assert.equal(back.day, '2026-12-20');
    const monday = await scan('in', at('2026-12-21', '17:30'));
    assert.equal(monday.day, '2026-12-21');
    const week = await srv.loadOwnWeek(settings, person, at('2026-12-21', '17:31'));
    assert.equal(week.report.days[0].late, 90);
  });

  it('added after midnight while the evening is still running: the hours of that night are in the report', async () => {
    const { id, settings } = await shop(EVERY_DAY(1080, 120));
    const [neu] = await srv.addStaff(id, [{ name: 'Yeni Kişi', title: null }], at('2026-12-21', '00:30'));
    assert.equal(neu.startedOn, '2026-12-20');
    for (const [intent, clock] of [['in', '00:35'], ['out', '02:00']] as const) {
      await srv.recordScan({ settings, staffId: neu.id, intent, via: 'qr', deviceId: null, distance: null, unclearPlace: false, now: at('2026-12-21', clock) });
    }
    const report = await srv.loadAttendanceReport(id, settings, { from: '2026-12-14', to: '2026-12-20' }, at('2026-12-21', '12:00'));
    const own = report.reports.find((r) => r.staffId === neu.id)!;
    assert.deepEqual([own.totals.minutes, own.totals.lateCount, own.days[6].joined], [85, 0, true]);
    // Added in the afternoon: that day.
    assert.equal((await srv.addStaff(id, [{ name: 'Gündüz', title: null }], at('2026-12-21', '15:00')))[0].startedOn, '2026-12-21');
  });

  // ── phones ─────────────────────────────────────────────────────────────

  it('a phone token of another business is worth nothing here', async () => {
    const door = await import('../src/lib/attendance-door');
    const [a, b] = [await shop(), await shop()];
    const token = door.newPhoneToken();
    const hash = door.phoneTokenHash(token);
    await srv.rememberPhone(a.id, a.person.id, hash);
    assert.deepEqual(await srv.claimPhoneToken(a.id, a.person.id, token), { token, phoneId: null });
    const elsewhere = await srv.claimPhoneToken(b.id, b.person.id, token);
    assert.notEqual(elsewhere.token, token);
    assert.equal(elsewhere.phoneId, null, 'nothing connects the two businesses');
    const unknown = door.newPhoneToken();
    assert.deepEqual(await srv.claimPhoneToken(b.id, b.person.id, unknown), { token: unknown, phoneId: null });
    // Even a row that ended up with somebody of the other business shows nobody.
    await prisma.staffDevice.update({ where: { tokenHash: hash }, data: { staffId: b.person.id } });
    assert.deepEqual([await srv.findPhone(a.id, hash), await srv.findPhone(b.id, hash)], [null, null]);
  });

  // ── times without scans ────────────────────────────────────────────────

  const weekOf = async (id: string) => {
    const settings = (await srv.loadAttendanceSettings(id))!;
    const report = await srv.loadAttendanceReport(id, settings, { from: '2026-12-14', to: '2026-12-20' }, at('2026-12-21', '12:00'));
    const [own] = report.reports;
    return { states: own.days.map((d) => d.state), absent: own.totals.absentCount, planned: own.totals.plannedMinutes };
  };

  it('nobody is absent while the owner had stopped the scans', async () => {
    const { id } = await shop();
    assert.equal((await weekOf(id)).absent, 7);
    await srv.saveAttendanceSettings(id, { isActive: false }, at('2026-12-15', '12:00'));
    await srv.saveAttendanceSettings(id, { isActive: false, graceMinutes: 10 }, at('2026-12-16', '12:00'));
    const settings = await srv.saveAttendanceSettings(id, { isActive: true }, at('2026-12-18', '08:00'));
    assert.deepEqual(settings.pauses, [{ from: at('2026-12-15', '12:00'), to: at('2026-12-18', '08:00') }]);
    assert.deepEqual(await weekOf(id), { states: ['absent', 'absent', 'off', 'off', 'absent', 'absent', 'absent'], absent: 5, planned: 5 * 540 });
  });

  it('the same while the module was off or the business was paused', async () => {
    const pauses = await import('../src/lib/attendance-pauses');
    const user = await owner('free');
    const { id } = await shop(undefined, { userId: user.id });
    const isClosed = async () => (await srv.loadAttendanceSettings(id))!.pauses.at(-1)?.to === null;

    await prisma.$transaction((tx) => modules.applyModuleSwitchesInTx(tx, user.id, []));
    assert.equal(await isClosed(), true, 'the free plan closes the door');
    await prisma.$transaction((tx) => modules.applyModuleSwitchesInTx(tx, user.id, modules.ownerModuleKeys([], ['menu'])));
    assert.equal(await isClosed(), false, 'the first paid module opens it');

    await prisma.restaurant.update({ where: { id }, data: { isActive: false } });
    assert.equal(await pauses.syncDoorPauses({ id }), 1);
    assert.equal(await pauses.syncDoorPauses({ id }), 0, 'asked twice, written once');
    assert.equal(await isClosed(), true);
    // The owner starts scans while the business itself is paused: still closed.
    await srv.saveAttendanceSettings(id, { isActive: false });
    await srv.saveAttendanceSettings(id, { isActive: true });
    assert.equal(await isClosed(), true);
    await prisma.restaurant.update({ where: { id }, data: { isActive: true } });
    await pauses.noteDoorChange({ id });
    assert.equal(await isClosed(), false);
    assert.equal((await srv.loadAttendanceSettings(id))!.pauses.length, 2);
  });

  // ── the membership ─────────────────────────────────────────────────────

  it('a paid membership without a package opens staff hours; the free plan and a pinned switch do not', async () => {
    const isOpen = (id: string) => prisma.restaurant.findUniqueOrThrow({ where: { id }, select: { attendanceEnabled: true } }).then((r) => r.attendanceEnabled);
    const withRow = async (plan: string) => {
      const user = await owner(plan);
      // What the admin billing dialog writes when "Paket" is left empty.
      await prisma.billingSubscription.create({ data: { userId: user.id, plan, status: 'active', source: 'manual' }, select: { userId: true } });
      return user.id;
    };
    const contract = await withRow('enterprise');
    const [plain, pinned] = [await shop(undefined, { userId: contract, attendanceEnabled: false }), await shop(undefined, { userId: contract, attendanceEnabled: false })];
    await prisma.restaurant.update({ where: { id: pinned.id }, data: { moduleOverrides: { attendance: true } } });
    assert.equal(await modules.applyPlanModulesForOwner(contract), 1);
    assert.deepEqual([await isOpen(plain.id), await isOpen(pinned.id)], [true, false]);
    // Set up while the module was off: that time is written down, and paying ends it.
    const { pauses } = (await srv.loadAttendanceSettings(plain.id))!;
    assert.equal(pauses.length, 1);
    assert.ok(pauses[0].to, 'the closed time is over');
    assert.equal(await modules.applyPlanModulesForOwner(contract), 0, 'nothing left to open');

    const free = await withRow('free');
    const closed = await shop(undefined, { userId: free, attendanceEnabled: false });
    assert.equal(await modules.applyPlanModulesForOwner(free), 0);
    assert.equal(await isOpen(closed.id), false);
  });

  // ── deleting ───────────────────────────────────────────────────────────

  it('an erased account leaves no staff names and no hours in the activity log', async () => {
    const { writePanelAuditLog } = await import('../src/lib/audit-log');
    const { executeUserHardDelete } = await import('../src/lib/user-hard-delete');
    const user = await owner();
    const { id, person } = await shop(undefined, { userId: user.id });
    const log = (action: string, payload: Record<string, unknown>) =>
      writePanelAuditLog({ id: user.id, source: 'user' }, action, user.id, { restaurantId: id, restaurantName: 'Mesai', ...payload });
    await log('owner.attendance.staff_add', { count: 1, staffIds: [person.id], staffNames: ['Ali Can'] });
    await log('owner.attendance.shift_save', { staffId: person.id, staffName: 'Ali Can', day: '2026-12-01', in: '09:10', out: '18:00', before: { in: '09:00', out: null } });
    await log('owner.restaurant.update', { fields: ['name'], test: suffix });

    const result = await executeUserHardDelete(user.id, user.email, { id: null, source: 'cron', action: 'cron.account.scheduled_delete', extra: { test: suffix } });
    assert.ok(!('deferred' in result), JSON.stringify(result));
    assert.equal(await prisma.staffMember.count({ where: { id: person.id } }), 0);
    const rows = await prisma.adminAuditLog.findMany({ where: { payload: { path: ['restaurantId'], equals: id } } });
    assert.equal(rows.length, 3);
    for (const row of rows.filter((r) => r.action.startsWith('owner.attendance.'))) assert.deepEqual(row.payload, { restaurantId: id });
    assert.ok(!JSON.stringify(rows).includes('Ali Can'));
    await prisma.adminAuditLog.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
  });
});
