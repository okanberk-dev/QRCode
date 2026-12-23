/**
 * The staff page's own handlers (CLAUDE.md §68) against a real PostgreSQL:
 * the first scan on a phone, the tap, saving where the door is. What a phone
 * that only typed a number may learn, and what it shows when the answer to a
 * tap got lost. Skipped unless TEST_DATABASE_URL points at a scratch
 * database; refuses production.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import type { DoorPerson } from '../src/lib/attendance-door-view';

const url = process.env.TEST_DATABASE_URL?.trim();
const liveRef = process.env.BILLING_LIVE_DB_REF?.trim();
const skip = !url ? 'TEST_DATABASE_URL not set' : liveRef && url.includes(liveRef) ? 'refusing the production database' : false;

type Handler = (req: import('next/server').NextRequest, ctx: { params: Promise<{ slug: string }> }) => Promise<Response>;
interface Answer {
  status: number;
  body: Record<string, unknown> & { person?: DoorPerson };
  /** The phone's token after the call. */
  phone: string | null;
}

describe('staff page handlers (route + database)', { skip }, () => {
  const suffix = randomBytes(5).toString('hex');
  const shops: { id: string; slug: string; personId: string; code: string }[] = [];
  const users: string[] = [];
  let prisma: import('@prisma/client').PrismaClient;
  let srv: typeof import('../src/lib/attendance-server');
  let door: typeof import('../src/lib/attendance-door');
  let Prisma: typeof import('@prisma/client').Prisma;
  let Req: typeof import('next/server').NextRequest;
  let handlers: Record<'identify' | 'scan' | 'konum/save' | 'ekran/code' | 'ekran/lookup' | 'ekran/scan', Handler>;
  let owner = '';
  let manager = '';

  before(async () => {
    process.env.DATABASE_URL = url;
    process.env.DIRECT_URL = url;
    process.env.JWT_SECRET ??= 'test-secret';
    ({ prisma } = await import('../src/lib/prisma'));
    ({ Prisma } = await import('@prisma/client'));
    ({ NextRequest: Req } = await import('next/server'));
    srv = await import('../src/lib/attendance-server');
    door = await import('../src/lib/attendance-door');
    handlers = {
      identify: (await import('../src/app/mesai/[slug]/identify/route')).POST,
      scan: (await import('../src/app/mesai/[slug]/scan/route')).POST,
      'konum/save': (await import('../src/app/mesai/[slug]/konum/save/route')).POST,
      'ekran/code': (await import('../src/app/mesai/[slug]/ekran/code/route')).POST,
      'ekran/lookup': (await import('../src/app/mesai/[slug]/ekran/lookup/route')).POST,
      'ekran/scan': (await import('../src/app/mesai/[slug]/ekran/scan/route')).POST,
    };
    const user = async (label: string, role: string) => {
      const email = `mesai-door-${label}-${suffix}@example.test`;
      const { id } = await prisma.user.create({ data: { email, passwordHash: 'x', role }, select: { id: true } });
      users.push(id);
      return { id, email };
    };
    owner = (await user('owner', 'restaurant_owner')).id;
    const member = await user('manager', 'team_member');
    manager = member.id;
    await prisma.teamMember.create({ data: { ownerId: owner, email: member.email, role: 'manager', status: 'active' }, select: { id: true } });
    const { dayKeyInZone, shiftDayKey } = await import('../src/lib/period-window');
    for (const n of ['a', 'b']) {
      const slug = `mesai-door-${n}-${suffix}`;
      const { id } = await prisma.restaurant.create({ data: { name: `Kapı ${n}`, slug, userId: owner }, select: { id: true } });
      // Open around the clock: these handlers use the real time.
      await srv.saveAttendanceSettings(id, { hours: Array.from({ length: 7 }, () => ({ start: 0, end: 1439 })) });
      const [person] = await srv.addStaff(id, [{ name: 'Elif Koç', title: 'Barista', startedOn: shiftDayKey(dayKeyInZone(new Date(), 'Europe/Istanbul'), -30) }]);
      shops.push({ id, slug, personId: person.id, code: person.code });
    }
  });

  after(async () => {
    await prisma.restaurant.deleteMany({ where: { id: { in: shops.map((s) => s.id) } } });
    await prisma.adminAuditLog.deleteMany({ where: { targetId: { in: users } } });
    await prisma.teamMember.deleteMany({ where: { ownerId: { in: users } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
  });

  async function post(name: keyof typeof handlers, shop: (typeof shops)[number], body: Record<string, unknown>, phone: string | null = null): Promise<Answer> {
    const cookie = door.phoneCookieName(shop.slug);
    const req = new Req(`http://localhost/mesai/${shop.slug}/${name}`, {
      method: 'POST',
      headers: phone ? { cookie: `${cookie}=${phone}` } : {},
      body: JSON.stringify(body),
    });
    const res = await handlers[name](req, { params: Promise.resolve({ slug: shop.slug }) });
    const set = res.headers.getSetCookie().find((line) => line.startsWith(`${cookie}=`));
    return { status: res.status, body: await res.json(), phone: set ? set.slice(cookie.length + 1).split(';')[0] : phone };
  }
  const pass = (shop: (typeof shops)[number]) => door.issueDoorPass(shop.id, new Date());
  const identify = (shop: (typeof shops)[number], phone: string | null = null) => post('identify', shop, { pass: pass(shop), code: shop.code, lang: 'tr' }, phone);
  const tap = (shop: (typeof shops)[number], intent: 'in' | 'out', phone: string | null) =>
    post('scan', shop, { pass: pass(shop), intent, via: 'qr', lang: 'tr', place: null, placeUnavailable: false }, phone);
  /** Moves the person's last record back, as if the tap had been some minutes ago. */
  const age = async (shop: (typeof shops)[number], minutes: number) => {
    const last = await prisma.staffShift.findFirstOrThrow({ where: { staffId: shop.personId }, orderBy: { inAt: 'desc' } });
    const back = (at: Date | null) => at && new Date(at.getTime() - minutes * 60_000);
    await prisma.staffShift.update({ where: { id: last.id }, data: { inAt: back(last.inAt)!, outAt: back(last.outAt) } });
  };
  const clock = /\d{2}:\d{2}/;
  /** "Your earlier hours appear after the first scan" is said from Tuesday on: on Monday the week has no earlier day. */
  const saysHeld = async () => {
    const { dayKeyInZone } = await import('../src/lib/period-window');
    const { weekdayOf } = await import('../src/lib/attendance');
    return weekdayOf(dayKeyInZone(new Date(), 'Europe/Istanbul')) > 0;
  };

  it('the answer to a tap got lost: the next tap shows what is on record', async () => {
    const [shop] = shops;
    const { phone } = await identify(shop);
    const first = await tap(shop, 'in', phone);
    assert.equal(first.status, 200);
    assert.match(String(first.body.at), clock);
    assert.equal(first.body.person?.held, false);

    await age(shop, 10);
    const again = await tap(shop, 'in', phone);
    assert.deepEqual([again.status, again.body.code, again.body.person?.state.kind], [409, 'ALREADY_IN', 'in']);
    assert.match(again.body.person!.week.find((d) => d.active)!.in!, clock);

    assert.equal((await tap(shop, 'out', phone)).status, 200);
    await age(shop, 5);
    const out = await tap(shop, 'out', phone);
    assert.deepEqual([out.status, out.body.code, out.body.person?.state.kind], [409, 'NOT_IN', 'out']);
    assert.match(out.body.person!.week.find((d) => d.active)!.out!, clock);
    assert.equal(await prisma.staffShift.count({ where: { staffId: shop.personId } }), 1);
  });

  it('a phone that only typed a colleague’s number does not learn when they came', async () => {
    const [shop] = shops;
    const { phone } = await identify(shop);
    await tap(shop, 'in', phone);
    // Another phone, right after the tap and later.
    const other = await identify(shop);
    const held = await saysHeld();
    assert.deepEqual([other.body.person?.held, other.body.person?.state], [held, { kind: 'in', since: '', ask: false }]);
    const repeated = await tap(shop, 'in', other.phone);
    assert.deepEqual([repeated.status, repeated.body.at, repeated.body.person?.held], [200, '', held]);
    await age(shop, 10);
    const later = await tap(shop, 'in', other.phone);
    assert.equal(later.status, 409);
    const { person, ...rest } = later.body;
    assert.deepEqual(rest, { error: 'ALREADY_IN', code: 'ALREADY_IN' });
    assert.deepEqual(person!.week.flatMap((d) => [d.in, d.out]).filter(Boolean), []);
  });

  it('a coming sick day looks like any other coming day to such a phone', async () => {
    const [shop] = shops;
    const { dayKeyInZone, shiftDayKey } = await import('../src/lib/period-window');
    const { periodRange, daysBetween } = await import('../src/lib/attendance');
    const today = dayKeyInZone(new Date(), 'Europe/Istanbul');
    const coming = daysBetween(shiftDayKey(today, 1), periodRange('week', today).to);
    await srv.setLeave(shop.id, [shop.personId], daysBetween(shiftDayKey(today, 1), shiftDayKey(today, 7)), 'sick');
    const { body } = await identify(shop);
    for (const day of body.person!.week.filter((d) => coming.includes(d.day))) assert.deepEqual([day.note, day.ahead], ['00:00 – 23:59', true], day.day);
    assert.ok(!JSON.stringify(body).includes('Raporlu'));
  });

  it('the card says the same to a guessed number, whether that person was here, ill or away', async () => {
    const [, shop] = shops;
    const { dayKeyInZone, shiftDayKey } = await import('../src/lib/period-window');
    const { weekdayOf } = await import('../src/lib/attendance');
    const yesterday = shiftDayKey(dayKeyInZone(new Date(), 'Europe/Istanbul'), -1);
    const everyDay = Array.from({ length: 7 }, () => ({ start: 0, end: 1439 }));
    const card = async () => {
      const { person } = (await identify(shop)).body;
      return JSON.stringify({ ...person, state: null });
    };
    // Yesterday a working day, a day off, a holiday, and before their first day.
    const prepare = {
      'working day': () => srv.saveAttendanceSettings(shop.id, { hours: everyDay }),
      'day off': () => prisma.staffMember.update({ where: { id: shop.personId }, data: { hours: everyDay.map((range, i) => (i === weekdayOf(yesterday) ? null : range)) } }),
      holiday: () => srv.setHolidays(shop.id, [yesterday], true),
      'not here yet': () => prisma.staffMember.update({ where: { id: shop.personId }, data: { startedOn: shiftDayKey(yesterday, 1) } }),
    };
    for (const [kind, set] of Object.entries(prepare)) {
      await set();
      const away = await card();
      await srv.setLeave(shop.id, [shop.personId], [yesterday], 'sick');
      assert.equal(await card(), away, `${kind}: ill`);
      await srv.setLeave(shop.id, [shop.personId], [yesterday], null);
      const inAt = new Date(Date.now() - 24 * 3600_000);
      await prisma.staffShift.create({
        data: { restaurantId: shop.id, staffId: shop.personId, day: yesterday, inAt, outAt: new Date(inAt.getTime() + 60_000), inVia: 'qr', outVia: 'qr' },
      });
      assert.equal(await card(), away, `${kind}: here`);
      await prisma.staffShift.deleteMany({ where: { staffId: shop.personId } });
    }
    await srv.setHolidays(shop.id, [yesterday], false);
    await prisma.staffMember.update({ where: { id: shop.personId }, data: { hours: Prisma.DbNull, startedOn: shiftDayKey(yesterday, -30) } });
  });

  it('forty numbers sent at once are not forty tries', async () => {
    const [, shop] = shops;
    const wrong = shop.code === '9876' ? '6789' : '9876';
    const answers = await Promise.all(Array.from({ length: 40 }, () => post('identify', shop, { pass: pass(shop), code: wrong, lang: 'tr' })));
    const count = (code: string) => answers.filter((answer) => answer.body.code === code).length;
    assert.deepEqual([count('WRONG_CODE'), count('TOO_MANY_TRIES')], [11, 29]);
    const { resetRateLimit } = await import('../src/lib/rate-limit');
    for (const key of [`attendance:wrong:${shop.id}:unknown`, `attendance:wrong:${shop.id}`]) resetRateLimit(`${key}:blocked`);
  });

  it('the tablet: numbers can be typed on it only once the owner says so', async () => {
    const [other, shop] = shops;
    const { screenKey: k } = (await srv.loadAttendanceSettings(shop.id))!;
    const foreign = (await srv.loadAttendanceSettings(other.id))!.screenKey;
    assert.deepEqual([(await post('ekran/code', shop, { k })).body.keypad, (await post('ekran/code', shop, { k: foreign })).body.code], [false, 'OLD_LINK']);
    const lookup = (key = k) => post('ekran/lookup', shop, { k: key, code: shop.code });
    const scan = (intent: 'in' | 'out') => post('ekran/scan', shop, { k, code: shop.code, intent });
    for (const answer of [await lookup(), await scan('in')]) assert.deepEqual([answer.status, answer.body.code], [403, 'NO_KEYPAD']);

    await srv.saveAttendanceSettings(shop.id, { keypad: true });
    assert.equal((await post('ekran/code', shop, { k })).body.keypad, true);
    assert.equal((await lookup(foreign)).body.code, 'OLD_LINK');
    assert.deepEqual((await lookup()).body, { name: 'Elif K.', state: { kind: 'out' } });
    const came = await scan('in');
    assert.deepEqual([came.status, came.body.kind, came.body.name], [200, 'in', 'Elif K.']);
    await age(shop, 10);
    const again = await scan('in');
    assert.deepEqual([again.status, again.body.code, (again.body.state as { kind: string }).kind], [409, 'ALREADY_IN', 'in']);
    await srv.saveAttendanceSettings(shop.id, { keypad: false });
    await prisma.staffShift.deleteMany({ where: { staffId: shop.personId } });
  });

  it('a token copied from another business stays there', async () => {
    const [a, b] = shops;
    const { phone } = await identify(a);
    const there = await identify(b, phone);
    assert.equal(there.status, 200);
    assert.ok(there.phone && there.phone !== phone);
    const row = await prisma.staffDevice.findUniqueOrThrow({ where: { tokenHash: door.phoneTokenHash(phone!) } });
    assert.deepEqual([row.restaurantId, row.staffId], [a.id, a.personId]);
    assert.equal((await tap(b, 'in', there.phone)).status, 200);
    // On its own business the token is kept: the report can tell when a phone changes hands.
    assert.equal((await identify(a, phone)).phone, phone);
  });

  it('the place of the door: only while whoever asked for the link may still manage the business', async () => {
    const [shop] = shops;
    const save = (holder: string) =>
      post('konum/save', shop, { pass: door.issuePlacePass(shop.id, { id: holder, source: 'user' }, new Date()), lat: 41.01, lng: 28.97, accuracy: 12 });
    assert.equal((await save(manager)).status, 200);
    await prisma.teamMember.updateMany({ where: { ownerId: owner }, data: { status: 'removed' } });
    assert.deepEqual([(await save(manager)).status, (await save(manager)).body.code], [403, 'PASS_EXPIRED']);
    assert.equal((await save('nobody')).body.code, 'PASS_EXPIRED');
    // The owner may, also while scans are stopped, but not while the module is off.
    await srv.saveAttendanceSettings(shop.id, { isActive: false });
    assert.equal((await save(owner)).status, 200);
    await prisma.restaurant.update({ where: { id: shop.id }, data: { attendanceEnabled: false } });
    assert.deepEqual([(await save(owner)).status, (await save(owner)).body.code], [403, 'CLOSED']);
  });
});
