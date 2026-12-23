/**
 * The owner's staff hours API (CLAUDE.md §68) with real session cookies
 * against a real PostgreSQL: who gets in, what is refused, what is logged.
 * Skipped unless TEST_DATABASE_URL points at a scratch database; refuses
 * production.
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_test_db npm test
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import type { PanelSettings, PanelStaff } from '../src/lib/attendance-panel';

const url = process.env.TEST_DATABASE_URL?.trim();
const liveRef = process.env.BILLING_LIVE_DB_REF?.trim();
const skip = !url ? 'TEST_DATABASE_URL not set' : liveRef && url.includes(liveRef) ? 'refusing the production database' : false;

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Handler = (req: import('next/server').NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
type Answer<T = Record<string, unknown>> = { status: number; headers: Headers; text: string; body: T };

const HOURS = [[540, 1080], [540, 1080], [540, 1080], [540, 1080], [540, 1080], [1320, 360], null];
const NAME = 'Ayşe Yılmaz';

describe('staff hours API (route + database)', { skip }, () => {
  const suffix = randomBytes(5).toString('hex');
  const users: Record<string, { id: string; token: string }> = {};
  const shops: Record<'a' | 'b' | 'off', string> = { a: '', b: '', off: '' };
  let prisma: import('@prisma/client').PrismaClient;
  let Req: typeof import('next/server').NextRequest;
  let handlers: Record<string, Partial<Record<Method, Handler>>>;
  let today = '';
  let yesterday = '';
  let foreign: { staffId: string; shiftId: string };

  /** `call('PATCH', 'staff/<id>', body)` → the route handler Next would pick. */
  async function call<T = Record<string, unknown>>(
    method: Method,
    path: string,
    body?: unknown,
    { as = 'owner', shop = shops.a }: { as?: string | null; shop?: string } = {},
  ): Promise<Answer<T>> {
    const headers = new Headers(as ? { cookie: `user_token=${users[as].token}` } : {});
    const req = new Req(`http://localhost/api/restaurants/${shop}/attendance/${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const [name, sub] = path.split('?')[0].split('/');
    const handler = handlers[sub ? `${name}/*` : name]?.[method];
    assert.ok(handler, `${method} ${path} has a handler`);
    const res = await handler(req, { params: Promise.resolve({ id: shop, ...(name === 'staff' ? { staffId: sub } : { shiftId: sub }) }) });
    const text = Buffer.from(await res.arrayBuffer()).toString('utf8');
    assert.equal(res.headers.get('cache-control'), 'private, no-store');
    const json = res.headers.get('content-type')?.includes('json');
    return { status: res.status, headers: res.headers, text, body: (json ? JSON.parse(text) : {}) as T };
  }

  /** One valid request per route and method, aimed at the given ids. */
  const everyWrite = (staffId: string, shiftId: string): [Method, string, unknown?][] => [
    ['PUT', 'settings', { graceMinutes: 10 }],
    ['POST', 'door', { which: 'door' }],
    ['POST', 'place', {}],
    ['PUT', 'place', { lat: 41.0369, lng: 28.985, accuracy: 12 }],
    ['POST', 'staff', { people: [{ name: 'Deneme' }] }],
    ['PATCH', `staff/${staffId}`, { title: 'Şef' }],
    ['DELETE', `staff/${staffId}`],
    ['POST', 'shifts', { staffId, shiftId: null, day: yesterday, start: 540, end: 600, note: null, seen: null }],
    ['DELETE', `shifts/${shiftId}`],
    ['POST', 'leave', { staffIds: [staffId], from: today, to: today, kind: 'leave' }],
    ['POST', 'holidays', { from: today, to: today, closed: false }],
    ['PUT', 'plan', { changes: [{ staffId, day: today, hours: [480, 960] }] }],
  ];
  const READS: [Method, string][] = [
    ['GET', 'place'],
    ['GET', 'export?period=week&locale=tr'],
  ];

  const logs = (action: string, shop = shops.a) =>
    prisma.adminAuditLog
      .findMany({ where: { targetId: users.owner.id, action: `owner.attendance.${action}` }, orderBy: { createdAt: 'desc' } })
      .then((rows) => rows.map((row) => row.payload as Record<string, unknown>).filter((payload) => payload.restaurantId === shop));

  before(async () => {
    process.env.DATABASE_URL = url;
    process.env.DIRECT_URL = url;
    process.env.JWT_SECRET ??= randomBytes(32).toString('base64');
    ({ prisma } = await import('../src/lib/prisma'));
    ({ NextRequest: Req } = await import('next/server'));
    const { signJwt } = await import('../src/lib/auth');
    const { hashToken } = await import('../src/lib/session-hash');
    const { dayKeyInZone, shiftDayKey } = await import('../src/lib/period-window');
    today = dayKeyInZone(new Date(), 'Europe/Istanbul');
    yesterday = shiftDayKey(today, -1);
    handlers = {
      settings: await import('../src/app/api/restaurants/[id]/attendance/settings/route'),
      door: await import('../src/app/api/restaurants/[id]/attendance/door/route'),
      place: await import('../src/app/api/restaurants/[id]/attendance/place/route'),
      staff: await import('../src/app/api/restaurants/[id]/attendance/staff/route'),
      'staff/*': await import('../src/app/api/restaurants/[id]/attendance/staff/[staffId]/route'),
      shifts: await import('../src/app/api/restaurants/[id]/attendance/shifts/route'),
      'shifts/*': await import('../src/app/api/restaurants/[id]/attendance/shifts/[shiftId]/route'),
      leave: await import('../src/app/api/restaurants/[id]/attendance/leave/route'),
      holidays: await import('../src/app/api/restaurants/[id]/attendance/holidays/route'),
      plan: await import('../src/app/api/restaurants/[id]/attendance/plan/route'),
      export: await import('../src/app/api/restaurants/[id]/attendance/export/route'),
    } as unknown as typeof handlers;

    const user = async (label: string, role: string) => {
      const email = `mesai-api-${label}-${suffix}@example.test`;
      const { id } = await prisma.user.create({ data: { email, passwordHash: 'not-a-real-hash', role }, select: { id: true } });
      const token = await signJwt({ userId: id, role, email });
      await prisma.userSession.create({ data: { userId: id, tokenHash: hashToken(token) }, select: { id: true } });
      users[label] = { id, token };
      return email;
    };
    await user('owner', 'restaurant_owner');
    await user('other', 'restaurant_owner');
    for (const role of ['manager', 'staff', 'viewer']) {
      const email = await user(role, 'team_member');
      await prisma.teamMember.create({ data: { ownerId: users.owner.id, email, role, status: 'active' }, select: { id: true } });
    }
    const shop = async (label: 'a' | 'b' | 'off', owner: string, attendanceEnabled = true) => {
      const row = await prisma.restaurant.create({
        data: { slug: `mesai-api-${label}-${suffix}`, name: `Mesai API ${label}`, userId: users[owner].id, attendanceEnabled },
        select: { id: true },
      });
      shops[label] = row.id;
    };
    await shop('a', 'owner');
    await shop('b', 'other');
    await shop('off', 'owner');

    // The other owner's business is fully set up: its ids must be worth nothing here.
    await call('PUT', 'settings', { hours: HOURS }, { as: 'other', shop: shops.b });
    const staff = await call<{ staff: PanelStaff[] }>('POST', 'staff', { people: [{ name: 'Yabancı' }] }, { as: 'other', shop: shops.b });
    const staffId = staff.body.staff[0].id;
    const shift = await call<{ id: string }>(
      'POST',
      'shifts',
      { staffId, shiftId: null, day: yesterday, start: 540, end: 1080, note: null, seen: null },
      { as: 'other', shop: shops.b },
    );
    foreign = { staffId, shiftId: shift.body.id };
    assert.ok(foreign.shiftId);
  });

  after(async () => {
    if (!prisma) return;
    const userIds = Object.values(users).map((u) => u.id);
    await prisma.restaurant.deleteMany({ where: { id: { in: Object.values(shops).filter(Boolean) } } });
    await prisma.adminAuditLog.deleteMany({ where: { targetId: { in: userIds } } });
    await prisma.teamMember.deleteMany({ where: { ownerId: { in: userIds } } });
    await prisma.userSession.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  });

  const addPerson = async (person: Record<string, unknown>, shop = shops.a) => {
    const res = await call<{ staff: PanelStaff[] }>('POST', 'staff', { people: [person] }, { shop });
    assert.equal(res.status, 200, res.text);
    return res.body.staff[0];
  };

  // ── who gets in ────────────────────────────────────────────────────────

  it('without a session every route answers 401', async () => {
    for (const [method, path, body] of [...everyWrite('x', 'x'), ...READS]) {
      assert.equal((await call(method, path, body, { as: null })).status, 401, `${method} ${path}`);
    }
  });

  it('another owner, team staff and viewers are refused everywhere', async () => {
    for (const as of ['other', 'staff', 'viewer']) {
      for (const [method, path, body] of [...everyWrite('x', 'x'), ...READS]) {
        const res = await call(method, path, body, { as });
        assert.deepEqual([res.status, res.body.code], [403, 'FORBIDDEN'], `${as} ${method} ${path}`);
      }
    }
    assert.equal(await prisma.attendanceSettings.count({ where: { restaurantId: shops.a } }), 0);
  });

  // ── setup ──────────────────────────────────────────────────────────────

  it('before the setup: people, door, place link and download say so', async () => {
    for (const [method, path, body] of [
      ['POST', 'staff', { people: [{ name: NAME }] }],
      ['POST', 'door', { which: 'door' }],
      ['POST', 'place', {}],
      ['PUT', 'place', { lat: 41, lng: 29, accuracy: 10 }],
      ['POST', 'holidays', { from: today, to: today, closed: true }],
      ['GET', 'export', undefined],
    ] as [Method, string, unknown][]) {
      const res = await call(method, path, body);
      assert.deepEqual([res.status, res.body.code], [409, 'NOT_SET_UP'], `${method} ${path}`);
    }
    assert.deepEqual((await call('GET', 'place')).body, { place: null });
  });

  it('settings: two first saves at once make one setup, a team manager may change them', async () => {
    const both = await Promise.all([call('PUT', 'settings', { hours: HOURS, graceMinutes: 5 }), call('PUT', 'settings', { hours: HOURS, graceMinutes: 5 })]);
    assert.deepEqual(both.map((r) => r.status), [200, 200]);
    assert.ok((await logs('setup')).length >= 1);

    const res = await call<{ settings: PanelSettings }>('PUT', 'settings', { graceMinutes: 10, radiusMeters: 300, geoStrict: false }, { as: 'manager' });
    assert.equal(res.status, 200, res.text);
    const { settings } = res.body;
    assert.deepEqual([settings.graceMinutes, settings.radiusMeters, settings.geoStrict, settings.isActive], [10, 300, false, true]);
    assert.deepEqual(settings.hours, HOURS);
    assert.match(settings.doorUrl, new RegExp(`/mesai/mesai-api-a-${suffix}\\?k=[\\w-]{22}$`));
    assert.match(settings.nfcUrl, /&via=nfc$/);
    const [entry] = await logs('settings');
    assert.equal(entry.graceMinutes, 10);
    assert.equal(entry.restaurantName, 'Mesai API a');
    assert.ok(!JSON.stringify(entry).includes(settings.doorUrl.split('k=')[1]));
  });

  it('settings: hours that are not a week and values out of range are refused', async () => {
    for (const body of [{ hours: [[540, 540], null, null, null, null, null, null] }, { hours: [[540, 1080]] }, { hours: [[540, 1500], null, null, null, null, null, null] }]) {
      const res = await call('PUT', 'settings', body);
      assert.deepEqual([res.status, res.body.code], [400, 'BAD_TIMES']);
    }
    for (const body of [{ graceMinutes: 61 }, { graceMinutes: 2.5 }, { radiusMeters: 10 }, { doorMode: 'door' }, null]) {
      const res = await call('PUT', 'settings', body);
      assert.deepEqual([res.status, res.body.error], [400, 'validation_error'], JSON.stringify(body));
    }
  });

  it('door: renews only the asked secret', async () => {
    const { body: was } = await call<{ settings: PanelSettings }>('PUT', 'settings', {});
    const { body: now } = await call<{ settings: PanelSettings }>('POST', 'door', { which: 'screen' });
    assert.equal(now.settings.doorUrl, was.settings.doorUrl);
    assert.notEqual(now.settings.screenUrl, was.settings.screenUrl);
    assert.deepEqual((await logs('door_renew')).map((p) => p.which), ['screen']);
  });

  it('place: a link that works for this business, saved from the panel, read by the waiting computer', async () => {
    const link = await call<{ url: string; minutes: number }>('POST', 'place', {});
    assert.equal(link.body.minutes, 30);
    const pass = new URL(link.body.url).searchParams.get('s');
    const { readPlacePass } = await import('../src/lib/attendance-door');
    assert.deepEqual(readPlacePass(shops.a, pass, new Date()), { id: users.owner.id, source: 'user' });
    assert.equal(readPlacePass(shops.b, pass, new Date()), null);

    assert.equal((await call('PUT', 'place', { lat: 41, lng: 29, accuracy: 101 })).status, 400);
    assert.equal((await call('PUT', 'place', { lat: 91, lng: 29, accuracy: 10 })).status, 400);
    const saved = await call<{ settings: PanelSettings }>('PUT', 'place', { lat: 41.0369, lng: 28.985, accuracy: 12.4 });
    const { setAt, ...place } = saved.body.settings.place!;
    assert.deepEqual(place, { lat: 41.0369, lng: 28.985, accuracy: 12, setOn: today });
    assert.deepEqual((await call('GET', 'place')).body, { place: saved.body.settings.place });
    // Saved again at the same spot: the waiting computer can still tell.
    const again = await call<{ settings: PanelSettings }>('PUT', 'place', { lat: 41.0369, lng: 28.985, accuracy: 12.4 });
    assert.ok(again.body.settings.place!.setAt! > setAt!);
    assert.deepEqual((await logs('place')).map((p) => [p.accuracy, 'lat' in p]), [[12, false], [12, false]]);
  });

  // ── people ─────────────────────────────────────────────────────────────

  it('staff: added with a number of their own, phone in one form, nothing secret in the log', async () => {
    const res = await call<{ staff: PanelStaff[] }>('POST', 'staff', {
      people: [
        { name: `  ${NAME} `, title: 'Garson', phone: '0532 123 45 67' },
        { name: 'Mehmet Kaya', title: null, phone: '' },
      ],
    });
    assert.equal(res.status, 200, res.text);
    const [ayse, mehmet] = res.body.staff;
    assert.deepEqual([ayse.name, ayse.title, ayse.phone, mehmet.phone], [NAME, 'Garson', '+905321234567', null]);
    assert.ok(/^\d{4}$/.test(ayse.code) && ayse.code !== mehmet.code);
    const [entry] = await logs('staff_add');
    assert.deepEqual(entry.staffNames, [NAME, 'Mehmet Kaya']);
    assert.ok(!JSON.stringify(entry).includes('5321234567') && !Object.values(entry).includes(ayse.code));

    const bad = await call('POST', 'staff', { people: [{ name: 'Can' }, { name: 'Elif', phone: '123' }] });
    assert.deepEqual([bad.status, bad.body.code, bad.body.index], [400, 'INVALID_PHONE', 1]);
    const blank = await call('POST', 'staff', { people: [{ name: ' \u200b ' }] });
    assert.deepEqual([blank.status, blank.body.code, blank.body.index], [400, 'INVALID_NAME', 0]);
    assert.equal(await prisma.staffMember.count({ where: { restaurantId: shops.a } }), 2, 'a refused list adds nobody');
    assert.equal((await call('POST', 'staff', { people: Array.from({ length: 51 }, () => ({ name: 'X' })) })).status, 400);
  });

  it('staff: change, own hours, a new number that forgets the phone, left and back', async () => {
    const person = await addPerson({ name: 'Can Demir', phone: '+4915112345678' });
    const path = `staff/${person.id}`;
    const patch = async (body: unknown) => {
      const res = await call<{ staff: PanelStaff }>('PATCH', path, body);
      assert.equal(res.status, 200, res.text);
      return res.body.staff;
    };
    const own = await patch({ name: 'Can Demirci', title: ' ', phone: null, hours: HOURS });
    assert.deepEqual([own.name, own.title, own.phone, own.hours, own.code], ['Can Demirci', null, null, HOURS, person.code]);
    assert.equal((await patch({ hours: null })).hours, null);

    await prisma.staffDevice.create({ data: { restaurantId: shops.a, staffId: person.id, tokenHash: `test-${suffix}` } });
    const renewed = await patch({ newCode: true, phone: '05321234567' });
    assert.notEqual(renewed.code, person.code);
    assert.equal(await prisma.staffDevice.count({ where: { staffId: person.id } }), 0);
    const [entry] = await logs('staff_update');
    assert.deepEqual((entry.fields as string[]).sort(), ['newCode', 'phone']);
    assert.ok(![person.code, renewed.code, '5321234567'].some((secret) => JSON.stringify({ ...entry, staffId: '', restaurantId: '', restaurantName: '' }).includes(secret)));

    assert.equal((await patch({ archived: true })).archived, true);
    assert.equal((await patch({ archived: false })).endedOn, null);
    for (const body of [{}, { newCode: false }, { code: '1234' }]) assert.equal((await call('PATCH', path, body)).status, 400, JSON.stringify(body));
    assert.equal((await call('PATCH', path, { phone: '12' })).body.code, 'INVALID_PHONE');
    assert.equal((await call('PATCH', path, { hours: [] })).body.code, 'BAD_TIMES');

    // Marked off together with somebody else, corrected by hand: all of it is in the log.
    const other = await addPerson({ name: 'Zehra Koç' });
    await call('POST', 'leave', { staffIds: [person.id, other.id], from: today, to: today, kind: 'leave' });
    await call('POST', 'shifts', { staffId: person.id, shiftId: null, day: yesterday, start: 540, end: 1080, note: null, seen: null });
    const about = async (id: string) => {
      const rows = await prisma.adminAuditLog.findMany({ where: { targetId: users.owner.id, action: { startsWith: 'owner.attendance.' } } });
      return rows.map((row) => JSON.stringify(row.payload)).filter((text) => text.includes(id));
    };
    assert.ok((await about(person.id)).some((text) => text.includes('Can Demir') && text.includes('09:00')));

    assert.deepEqual((await call('DELETE', path)).body, { ok: true });
    assert.equal((await call('DELETE', path)).status, 404);
    const left = await about(person.id);
    assert.ok(left.length >= 4, 'that something was changed stays');
    assert.ok(!left.some((text) => /Can Demir|09:00|18:00/.test(text)), left.join('\n'));
    const [leave] = await logs('leave');
    assert.deepEqual([leave.staffIds, leave.staffNames], [[other.id], ['Zehra Koç']], 'the other person of that entry stays');
    assert.deepEqual((await logs('staff_delete')).map((p) => Object.keys(p).sort()), [['restaurantId', 'restaurantName', 'staffId']]);
  });

  it('staff: the first day of a list, the last day said when someone leaves and corrected later', async () => {
    const { shiftDayKey } = await import('../src/lib/period-window');
    const from = shiftDayKey(today, -10);
    const added = await call<{ staff: PanelStaff[] }>('POST', 'staff', { people: [{ name: 'İlk Gün' }, { name: 'Son Gün' }], startedOn: from });
    assert.deepEqual(added.body.staff.map((s) => s.startedOn), [from, from]);
    const [first, last] = added.body.staff;
    assert.equal((await call('POST', 'staff', { people: [{ name: 'X' }], startedOn: shiftDayKey(today, 400) })).body.code, 'BAD_DAY');
    assert.equal((await call('POST', 'staff', { people: [{ name: 'X' }], startedOn: 'dün' })).status, 400);
    await call('POST', 'shifts', { staffId: last.id, shiftId: null, day: shiftDayKey(today, -5), start: 540, end: 1080, note: null, seen: null });

    const change = (id: string, body: unknown) => call<{ staff: PanelStaff; checkedOutAt?: string | null; code?: string }>('PATCH', `staff/${id}`, body);
    assert.equal((await change(first.id, { startedOn: shiftDayKey(today, -20) })).body.staff.startedOn, shiftDayKey(today, -20));
    assert.equal((await change(first.id, { endedOn: today })).body.code, 'BAD_DAY', 'still on the list: there is no last day to correct');
    assert.equal((await change(last.id, { archived: true, endedOn: shiftDayKey(today, -6) })).body.code, 'BAD_DAY', 'they worked the day after');
    const left = await change(last.id, { archived: true, endedOn: shiftDayKey(today, -4) });
    assert.deepEqual([left.body.staff.archived, left.body.staff.endedOn, left.body.checkedOutAt], [true, shiftDayKey(today, -4), null]);
    assert.equal((await change(last.id, { endedOn: shiftDayKey(today, -5) })).body.staff.endedOn, shiftDayKey(today, -5));

    // Someone inside: checked out with this very moment, and the answer says so.
    await prisma.staffShift.create({ data: { restaurantId: shops.a, staffId: first.id, day: today, inAt: new Date(Date.now() - 3600_000), inVia: 'qr' } });
    const gone = await change(first.id, { archived: true });
    assert.match(String(gone.body.checkedOutAt), /^\d{2}:\d{2}$/);
    const [entry] = await logs('staff_update');
    assert.deepEqual([entry.fields, entry.archived, entry.out], [['archived'], true, gone.body.checkedOutAt]);

    // One thing at a time: leaving is not mixed with other changes.
    for (const body of [{ archived: true, name: 'Y' }, { archived: false, endedOn: today }, { archived: false, phone: null }, { startedOn: '2026-13-01' }]) {
      assert.equal((await change(first.id, body)).status, 400, JSON.stringify(body));
    }
    for (const { id } of [first, last]) assert.equal((await call('DELETE', `staff/${id}`)).status, 200);
  });

  it('a new number while people are being added is never given twice', async () => {
    const person = await addPerson({ name: 'Nur' });
    await Promise.all([
      call('PATCH', `staff/${person.id}`, { newCode: true }),
      call('POST', 'staff', { people: [{ name: 'Oya' }, { name: 'Pelin' }] }),
      call('PATCH', `staff/${person.id}`, { newCode: true }),
    ]).then((all) => assert.deepEqual(all.map((r) => r.status), [200, 200, 200]));
    const codes = await prisma.staffMember.findMany({ where: { restaurantId: shops.a }, select: { code: true } });
    assert.equal(new Set(codes.map((c) => c.code)).size, codes.length);
  });

  // ── hours ──────────────────────────────────────────────────────────────

  it('shifts: added, corrected, past midnight, overlapping, deleted', async () => {
    const person = await addPerson({ name: 'Deniz Ak' });
    const save = (over: Record<string, unknown>) =>
      call<{ id: string; code?: string }>('POST', 'shifts', { staffId: person.id, shiftId: null, day: yesterday, start: 540, end: 1080, note: null, seen: null, ...over });
    const { dayKeyInZone, shiftDayKey } = await import('../src/lib/period-window');
    const { id } = (await save({ note: ' Telefonu\nbozuktu ' })).body;
    const row = await prisma.staffShift.findUniqueOrThrow({ where: { id } });
    assert.deepEqual([row.note, row.inVia, row.editedBy, row.day], ['Telefonu bozuktu', 'manual', users.owner.id, yesterday]);

    assert.deepEqual((await save({ start: 600, end: 700 })).body.code, 'OVERLAP');
    assert.equal((await save({ shiftId: id, start: 560 })).status, 400, 'an existing record needs what was seen of it');
    assert.deepEqual([(await save({ shiftId: id, start: 560, seen: { start: 540, end: null } })).body.code], ['CHANGED']);
    assert.equal((await save({ shiftId: id, start: 560, seen: { start: 540, end: 1080 } })).body.id, id);
    const [entry] = await logs('shift_save');
    assert.deepEqual([entry.staffName, entry.in, entry.out, entry.before], ['Deniz Ak', '09:20', '18:00', { in: '09:00', out: '18:00' }]);

    // A night shift that began the evening before: 00:30 to 06:00 of the next calendar day.
    const before = shiftDayKey(yesterday, -2);
    const night = await save({ day: before, start: 1470, end: 360 });
    assert.equal(night.status, 200, night.text);
    const late = await prisma.staffShift.findUniqueOrThrow({ where: { id: night.body.id } });
    assert.equal(late.day, before);
    assert.equal(dayKeyInZone(late.inAt, 'Europe/Istanbul'), shiftDayKey(before, 1));
    assert.equal(late.outAt!.getTime() - late.inAt.getTime(), 330 * 60_000);

    const refused: [Record<string, unknown>, string][] = [
      [{ end: 540 }, 'BAD_TIMES'],
      [{ start: 100, end: 2000 }, 'BAD_TIMES'],
      [{ start: 1500, end: 20 }, 'BAD_TIMES'],
      [{ day: shiftDayKey(today, 1) }, 'IN_FUTURE'],
      [{ day: shiftDayKey(yesterday, -3), end: null }, 'BAD_TIMES'],
      [{ shiftId: 'nobody', seen: { start: 540, end: 1080 } }, 'NOT_FOUND'],
    ];
    for (const [over, code] of refused) assert.equal((await save(over)).body.code, code, JSON.stringify(over));
    assert.equal((await save({ day: '2026-02-30' })).status, 400);
    assert.equal((await save({ note: 'x'.repeat(201) })).status, 400);

    assert.deepEqual((await call('DELETE', `shifts/${id}`)).body, { ok: true });
    assert.equal((await call('DELETE', `shifts/${id}`)).status, 404);
    assert.deepEqual((await logs('shift_delete')).map((p) => [p.staffName, p.day, p.in, p.out]), [['Deniz Ak', yesterday, '09:20', '18:00']]);
  });

  it('leave: some people, everyone, cleared again; at most 60 days', async () => {
    const person = await addPerson({ name: 'Ece Su' });
    const { shiftDayKey } = await import('../src/lib/period-window');
    const mark = (over: Record<string, unknown>) => call('POST', 'leave', { staffIds: [person.id], from: today, to: today, kind: 'sick', ...over });
    assert.deepEqual((await mark({ to: shiftDayKey(today, 2) })).body, { people: 1, days: 3 });
    const [entry] = await logs('leave');
    assert.deepEqual([entry.staffNames, entry.cleared], [['Ece Su'], false]);
    assert.ok(!JSON.stringify(entry).includes('sick'), 'an illness is not written to the log');
    assert.deepEqual((await mark({ kind: null })).body, { people: 1, days: 1 });
    assert.equal(await prisma.staffLeave.count({ where: { staffId: person.id } }), 2);

    const people = await prisma.staffMember.count({ where: { restaurantId: shops.a, archivedAt: null } });
    assert.deepEqual((await mark({ staffIds: 'everyone', kind: 'leave' })).body, { people, days: 1 });
    assert.equal((await logs('leave'))[0].everyone, true);
    assert.equal((await mark({ staffIds: 'everyone', kind: null })).status, 200);

    assert.equal((await mark({ to: shiftDayKey(today, 59) })).status, 200);
    for (const over of [{ to: shiftDayKey(today, 60) }, { to: yesterday }, { staffIds: [] }, { staffIds: 'all' }, { kind: 'holiday' }, { from: 'today' }]) {
      assert.equal((await mark(over)).status, 400, JSON.stringify(over));
    }
  });

  it('closed days: marked, taken back, at most 60 at once, in the log', async () => {
    const { shiftDayKey } = await import('../src/lib/period-window');
    const day = (n: number) => shiftDayKey(today, n);
    const mark = (over: Record<string, unknown> = {}) =>
      call<{ settings: PanelSettings; error?: string }>('POST', 'holidays', { from: day(3), to: day(5), closed: true, ...over });
    assert.deepEqual((await mark()).body.settings.holidays, [day(3), day(4), day(5)]);
    assert.deepEqual((await mark({ from: day(4), to: day(4), closed: false })).body.settings.holidays, [day(3), day(5)]);
    assert.deepEqual((await logs('holidays')).map((p) => [p.from, p.to, p.closed]), [[day(4), day(4), false], [day(3), day(5), true]]);
    for (const over of [{ to: day(2) }, { from: day(0), to: day(60) }, { from: 'bugün' }, { closed: 'evet' }]) {
      assert.equal((await mark(over)).body.error, 'validation_error', JSON.stringify(over));
    }
    assert.deepEqual((await mark({ closed: false })).body.settings.holidays, []);
  });

  it('plan: single days written, off, back to the usual hours; shift names and overtime are settings', async () => {
    const { shiftDayKey } = await import('../src/lib/period-window');
    const person = await addPerson({ name: 'Planlı Kişi' });
    const day = (n: number) => shiftDayKey(today, n);
    const put = (...changes: unknown[]) => call<{ saved: number; error?: string; code?: string }>('PUT', 'plan', { changes });
    const rows = async () =>
      (await prisma.staffDayPlan.findMany({ where: { staffId: person.id }, orderBy: { day: 'asc' } })).map((row) => [row.day, row.start, row.end]);

    const three = await put(...([[480, 960], 'off', [1320, 360]] as const).map((hours, n) => ({ staffId: person.id, day: day(n + 1), hours })));
    assert.deepEqual([three.status, three.body.saved], [200, 3]);
    assert.deepEqual(await rows(), [[day(1), 480, 960], [day(2), null, null], [day(3), 1320, 360]]);
    // Written again it is replaced, and null leaves nothing behind.
    await put({ staffId: person.id, day: day(1), hours: [600, 900] }, { staffId: person.id, day: day(2), hours: null });
    assert.deepEqual(await rows(), [[day(1), 600, 900], [day(3), 1320, 360]]);

    for (const [change, code] of [
      [{ day: day(400), hours: 'off' }, 'BAD_DAY'],
      [{ day: day(-400), hours: 'off' }, 'BAD_DAY'],
      [{ day: day(1), hours: [540, 540] }, 'BAD_TIMES'],
      [{ day: day(1), hours: [540, 5000] }, 'BAD_TIMES'],
    ] as const) {
      const res = await put({ staffId: person.id, ...change });
      assert.deepEqual([res.status, res.body.code], [400, code], JSON.stringify(change));
    }
    for (const change of [{ day: 'yarın', hours: 'off' }, { day: day(1) }, { day: day(1), hours: 'tatil' }, { day: day(1), hours: [540] }]) {
      assert.equal((await put({ staffId: person.id, ...change })).body.error, 'validation_error', JSON.stringify(change));
    }
    assert.equal((await put()).body.error, 'validation_error');
    assert.deepEqual(await rows(), [[day(1), 600, 900], [day(3), 1320, 360]]);
    // The log says how much was planned, not for whom.
    assert.ok(!JSON.stringify(await logs('plan')).includes('Planlı Kişi'));

    const save = (body: unknown) => call<{ settings: PanelSettings; error?: string; code?: string }>('PUT', 'settings', body);
    const shifts = [{ name: 'Sabah', start: 480, end: 960 }];
    assert.deepEqual((await save({ shiftTypes: shifts, overtime: { weekHours: 40 } })).body.settings.shiftTypes, shifts);
    assert.deepEqual((await save({ overtime: { breaks: false } })).body.settings.overtime, { weekHours: 40, breaks: false });
    for (const body of [{ shiftTypes: [{ name: '', start: 480, end: 960 }] }, { shiftTypes: [{ name: 'Sabah', start: 480, end: 480 }] }, { overtime: { weekHours: 41 } }]) {
      assert.equal((await save(body)).status, 400, JSON.stringify(body));
    }
    assert.equal((await call('DELETE', `staff/${person.id}`)).status, 200);
    assert.deepEqual(await rows(), []);
  });

  // ── rules for every route ──────────────────────────────────────────────

  it('unknown fields are refused on every route with a body', async () => {
    for (const [method, path, body] of everyWrite('x', 'x')) {
      if (body === undefined) continue;
      const res = await call(method, path, { ...(body as object), restaurantId: shops.b });
      assert.deepEqual([res.status, res.body.error], [400, 'validation_error'], `${method} ${path}`);
    }
    assert.equal((await call('POST', 'staff', { people: [{ name: 'X', code: '1111' }] })).status, 400);
  });

  it('ids of another business are not found on any route, and nothing there changes', async () => {
    const mine = await addPerson({ name: 'Kendi' });
    const shift = { shiftId: null, day: yesterday, start: 60, end: 120, note: null, seen: null };
    const known = { ...shift, shiftId: foreign.shiftId, seen: { start: 540, end: 1080 } };
    const tries: [Method, string, unknown?][] = [
      ['PATCH', `staff/${foreign.staffId}`, { name: 'Ele geçirildi' }],
      ['PATCH', `staff/${foreign.staffId}`, { newCode: true }],
      ['DELETE', `staff/${foreign.staffId}`],
      ['POST', 'shifts', { ...shift, staffId: foreign.staffId }],
      ['POST', 'shifts', { ...known, staffId: foreign.staffId }],
      ['POST', 'shifts', { ...known, staffId: mine.id }],
      ['DELETE', `shifts/${foreign.shiftId}`],
      ['POST', 'leave', { staffIds: [foreign.staffId], from: today, to: today, kind: 'leave' }],
      ['POST', 'leave', { staffIds: [mine.id, foreign.staffId], from: today, to: today, kind: 'leave' }],
      ['PUT', 'plan', { changes: [{ staffId: foreign.staffId, day: today, hours: 'off' }] }],
    ];
    const state = () =>
      Promise.all([
        prisma.staffMember.findUnique({ where: { id: foreign.staffId } }),
        prisma.staffShift.findUnique({ where: { id: foreign.shiftId } }),
        prisma.staffShift.count({ where: { staffId: { in: [foreign.staffId, mine.id] } } }),
        prisma.staffLeave.count({ where: { staffId: { in: [foreign.staffId, mine.id] } } }),
        prisma.staffDayPlan.count({ where: { staffId: { in: [foreign.staffId, mine.id] } } }),
      ]);
    const was = await state();
    for (const [method, path, body] of tries) {
      const res = await call(method, path, body);
      assert.deepEqual([res.status, res.body.code], [404, 'NOT_FOUND'], `${method} ${path} ${JSON.stringify(body)}`);
    }
    assert.deepEqual(await state(), was);
    assert.ok(!(await call('GET', 'export?period=month')).text.includes('Yabancı'));
  });

  it('download: week and month, both languages, a table file', async () => {
    const before = (await logs('export')).length;
    const res = await call('GET', `export?period=week&day=${yesterday}&locale=tr`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'text/csv; charset=utf-8');
    assert.match(res.headers.get('content-disposition') ?? '', new RegExp(`^attachment; filename="mesai-mesai-api-a-${suffix}-\\d{4}-\\d{2}-\\d{2}-\\d{4}-\\d{2}-\\d{2}\\.csv"$`));
    assert.ok(res.headers.get('server-timing'));
    assert.ok(res.text.startsWith('\uFEFF"Ad soyad";') && res.text.includes(NAME) && !res.text.includes('5321234567'));
    const month = await call('GET', 'export?period=month&day=not-a-day&locale=en');
    assert.ok(month.text.startsWith('\uFEFF"Name","Job"'));
    assert.match(month.headers.get('content-disposition') ?? '', /-\d{4}-\d{2}-01-/);
    const written = await logs('export');
    assert.equal(written.length - before, 2, 'who took the table with them is in the activity log');
    assert.ok(typeof written[0].from === 'string' && typeof written[0].people === 'number' && !JSON.stringify(written).includes(NAME));
  });

  it('module off: every change is refused; reading, the download and deleting stay', async () => {
    const shop = shops.off;
    await call('PUT', 'settings', { hours: HOURS }, { shop });
    const person = await addPerson({ name: 'Kayıtlı Kişi' }, shop);
    const shift = await call<{ id: string }>('POST', 'shifts', { staffId: person.id, shiftId: null, day: yesterday, start: 540, end: 1080, note: null, seen: null }, { shop });
    await prisma.restaurant.update({ where: { id: shop }, data: { attendanceEnabled: false } });
    const deletes = (method: Method) => method === 'DELETE';
    for (const [method, path, body] of everyWrite(person.id, shift.body.id).filter(([method]) => !deletes(method))) {
      const res = await call(method, path, body, { shop });
      assert.deepEqual([res.status, res.body.error, res.body.code], [403, 'ATTENDANCE_DISABLED', 'ATTENDANCE_DISABLED'], `${method} ${path}`);
    }
    assert.equal((await call('GET', 'place', undefined, { shop })).status, 200);
    const csv = await call('GET', `export?day=${yesterday}`, undefined, { shop });
    assert.equal(csv.status, 200);
    assert.match(csv.text, /"Kayıtlı Kişi";"";"\d{4}-\d{2}-\d{2}";"[^"]+";[^\n]*"09:00";"18:00";"540"/);
    // Somebody asks for their data to be deleted: no module has to be bought for that.
    assert.equal((await call('DELETE', `shifts/${shift.body.id}`, undefined, { shop })).status, 200);
    assert.equal((await call('DELETE', `staff/${person.id}`, undefined, { shop })).status, 200);
    assert.equal(await prisma.staffMember.count({ where: { restaurantId: shop } }), 0);
  });

  it('too many requests: 429 with the time to wait', async () => {
    let last: Answer | null = null;
    for (let i = 0; i < 12 && last?.status !== 429; i += 1) last = await call('POST', 'door', { which: 'screen' });
    assert.deepEqual([last?.status, last?.body.code], [429, 'RATE_LIMIT']);
    assert.ok(Number(last?.headers.get('retry-after')) > 0);
  });
});
