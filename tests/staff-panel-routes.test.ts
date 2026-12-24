/**
 * The handlers under /personel/api (CLAUDE.md §69) against a real PostgreSQL:
 * who gets in, what a phone keeps afterwards, and that nobody reaches
 * somebody else's records. Skipped unless TEST_DATABASE_URL points at a
 * scratch database; refuses production.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes } from 'node:crypto';

const url = process.env.TEST_DATABASE_URL?.trim();
const liveRef = process.env.BILLING_LIVE_DB_REF?.trim();
const skip = !url ? 'TEST_DATABASE_URL not set' : liveRef && url.includes(liveRef) ? 'refusing the production database' : false;

const ROUTES = ['login', 'join', 'forgot', 'signout', 'switch', 'password', 'email', 'requests', 'requests/withdraw', 'phones', 'seen', 'language'] as const;
type Route = (typeof ROUTES)[number];
/** The cookies one browser holds. */
type Jar = Map<string, string>;

describe('staff panel handlers (route + database)', { skip }, () => {
  const suffix = randomBytes(5).toString('hex');
  const shops: string[] = [];
  /** Work the handlers left for after their answer. */
  const later: (() => unknown)[] = [];
  let prisma: import('@prisma/client').PrismaClient;
  let srv: typeof import('../src/lib/attendance-server');
  let account: typeof import('../src/lib/staff-account');
  let Req: typeof import('next/server').NextRequest;
  let work: { run: <T>(store: never, call: () => T) => T };
  const handlers = new Map<Route, (req: import('next/server').NextRequest) => Promise<Response>>();
  let today = '';
  let tomorrow = '';

  before(async () => {
    process.env.DATABASE_URL = url;
    process.env.DIRECT_URL = url;
    process.env.JWT_SECRET ??= 'test-secret';
    // Next takes it from here; its server sets it before anything else.
    Object.assign(globalThis, { AsyncLocalStorage });
    ({ prisma } = await import('../src/lib/prisma'));
    ({ NextRequest: Req } = await import('next/server'));
    ({ workAsyncStorage: work } = (await import('next/dist/server/app-render/work-async-storage.external')) as never);
    srv = await import('../src/lib/attendance-server');
    account = await import('../src/lib/staff-account');
    for (const name of ROUTES) handlers.set(name, (await import(`../src/app/personel/api/${name}/route`)).POST);
    const { dayKeyInZone, shiftDayKey } = await import('../src/lib/period-window');
    today = dayKeyInZone(new Date(), 'Europe/Istanbul');
    tomorrow = shiftDayKey(today, 1);
  });

  after(async () => {
    await prisma.restaurant.deleteMany({ where: { id: { in: shops } } });
    await prisma.$disconnect();
  });

  async function shop(person: Partial<import('../src/lib/attendance-server').NewStaff> = {}) {
    const slug = `personel-api-${shops.length}-${suffix}`;
    const { id } = await prisma.restaurant.create({ data: { name: `Kafe ${shops.length}`, slug }, select: { id: true } });
    shops.push(id);
    await srv.saveAttendanceSettings(id, {});
    const [staff] = await srv.addStaff(id, [{ name: 'Ayşe Yılmaz', title: 'Garson', startedOn: '2026-11-01', ...person }]);
    return { id, slug, staff };
  }
  type Shop = Awaited<ReturnType<typeof shop>>;

  let address = 0;
  async function call(route: Route, jar: Jar, body: unknown, headers: Record<string, string> = {}) {
    const req = new Req(`http://localhost/personel/api/${route}`, {
      method: 'POST',
      // Every call from another address, unless the test is about the limits.
      headers: { cookie: [...jar].map(([name, value]) => `${name}=${value}`).join('; '), 'x-forwarded-for': `10.0.${Math.floor((address += 1) / 250)}.${address % 250}`, 'user-agent': 'Mozilla/5.0 (Linux; Android 15) Chrome/131.0 Mobile', ...headers },
      body: JSON.stringify(body),
    });
    const res = await work.run({ afterContext: { after: (task: () => unknown) => void later.push(task) } } as never, () => handlers.get(route)!(req));
    const cookies = res.headers.getSetCookie();
    for (const line of cookies) {
      const [pair] = line.split(';');
      const [name, value] = [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)];
      if (value && !/max-age=0/i.test(line)) jar.set(name, value);
      else jar.delete(name);
    }
    assert.equal(res.headers.get('cache-control'), 'private, no-store', route);
    return { status: res.status, body: (await res.json()) as Record<string, unknown> & { code?: string }, cookies, retryAfter: res.headers.get('retry-after') };
  }

  const linkOf = async (cafe: Shop) => new URL((await account.inviteStaff(cafe.id, cafe.staff.id, 'link')).url).searchParams.get('t')!;
  /** Signs the person in on a new phone with an invitation. */
  async function enter(cafe: Shop, jar: Jar = new Map()): Promise<Jar> {
    const res = await call('join', jar, { token: await linkOf(cafe), password: null });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    return jar;
  }
  const sessionOf = async (jar: Jar) => account.loadStaffSessions(account.readStaffTokens(jar.get('buaze_staff')));

  it('an invitation: one cookie for the panel, one for the door, and once only', async () => {
    const cafe = await shop();
    const token = await linkOf(cafe);
    const jar: Jar = new Map();
    const res = await call('join', jar, { token, password: null });
    assert.equal(res.status, 200);
    const [panel] = res.cookies.filter((line) => line.startsWith('buaze_staff='));
    assert.match(panel, /; Path=\/personel;.*HttpOnly; SameSite=lax/i, 'the panel’s session is sent to the panel alone');
    const door = res.cookies.find((line) => line.startsWith(`bzm_${cafe.slug}=`))!;
    assert.match(door, new RegExp(`; Path=/mesai/${cafe.slug};.*HttpOnly`, 'i'));
    assert.equal(jar.get('buaze_staff'), jar.get(`bzm_${cafe.slug}`), 'the door knows the phone without a number');
    const again = await call('join', new Map(), { token, password: null });
    assert.deepEqual([again.status, again.body.code, again.cookies], [409, 'LINK_USED', []]);
    // Without a password the panel has nothing to ask them for later: they set one while signed in.
    assert.deepEqual((await sessionOf(jar)).map((s) => [s.staffId, s.hasPassword]), [[cafe.staff.id, false]]);
  });

  it('the button before the page’s script is there: the browser posts the form and gets a page', async () => {
    const cafe = await shop();
    const token = await linkOf(cafe);
    const post = async (fields: Record<string, string>, headers: Record<string, string> = {}) => {
      const body = new URLSearchParams(fields).toString();
      const req = new Req('http://localhost/personel/api/join', { method: 'POST', body, headers: { 'content-type': 'application/x-www-form-urlencoded', 'content-length': String(body.length), 'x-forwarded-for': '10.9.0.1', origin: 'null', 'sec-fetch-site': 'same-origin', ...headers } });
      const res = await work.run({ afterContext: { after: () => undefined } } as never, () => handlers.get('join')!(req));
      return [res.status, res.headers.get('location'), res.headers.getSetCookie().map((line) => line.split('=')[0])];
    };
    const back = `/personel/katil?t=${encodeURIComponent(token)}`;
    assert.deepEqual(await post({ token }, { 'sec-fetch-site': 'cross-site' }), [303, back, []], 'not from another site');
    assert.deepEqual(await post({ token }), [303, '/personel', ['buaze_staff', `bzm_${cafe.slug}`]]);
    assert.deepEqual(await post({ token }), [303, back, []], 'used: that page says so');
    assert.deepEqual(await post({}), [303, '/personel/katil?t=', []]);
  });

  it('a password: one answer for a wrong one and for somebody nobody knows, and an end to guessing', async () => {
    const cafe = await shop({ phone: `+90533${String(Number.parseInt(suffix.slice(0, 5), 16) % 10_000_000).padStart(7, '0')}` });
    await account.giveStaffPassword(cafe.id, cafe.staff.id, 'limon-kale-47');
    const phone = cafe.staff.phone!;
    const login = (who: string, password: string, slug: string | null = null, jar: Jar = new Map()) => call('login', jar, { who, password, slug });
    const [wrong, unknown] = [await login(phone, 'limon-kale-48'), await login('0533 000 00 01', 'limon-kale-47')];
    assert.deepEqual([wrong.status, wrong.body], [401, unknown.body]);
    assert.deepEqual([wrong.body.code, wrong.cookies], ['NO_MATCH', []]);
    assert.equal((await login('merhaba', 'x')).body.code, 'BAD_WHO');
    assert.equal((await login(cafe.staff.code, 'limon-kale-47')).body.code, 'NEED_PLACE', 'a number alone names nobody');

    const jar: Jar = new Map();
    assert.equal((await login(phone, 'Limon Kale 47', null, jar)).status, 200);
    assert.equal((await sessionOf(jar))[0].staffId, cafe.staff.id);
    assert.equal((await login(cafe.staff.code, 'limon-kale-47', cafe.slug)).status, 200);

    // Ten tries in a quarter of an hour, from wherever they come: two are spent above.
    const tries = await Promise.all(Array.from({ length: 10 }, (_, n) => login(phone, `yanlış-${n}`)));
    const stopped = tries.filter((res) => res.status === 429);
    assert.equal(stopped.length, 2);
    assert.ok(Number(stopped[0].retryAfter) > 0);
    assert.equal((await login(phone, 'limon-kale-47')).status, 429, 'not even the right one');
    assert.equal((await login(cafe.staff.code, 'limon-kale-47', cafe.slug)).status, 200, 'their number still works at their café');
  });

  it('another site cannot act for somebody, and nothing works signed out', async () => {
    const jar = await enter(await shop());
    const foreign = await call('signout', jar, { all: true }, { 'sec-fetch-site': 'cross-site', origin: 'https://kotu.example' });
    assert.deepEqual([foreign.status, foreign.body.code], [403, 'FORBIDDEN']);
    // The panel sends no referrer, so the browser writes "null" there: fine from our own pages.
    assert.equal((await call('language', jar, { lang: 'en' }, { 'sec-fetch-site': 'same-origin', origin: 'null' })).status, 200);
    assert.equal(jar.get('buaze_staff_lang'), 'en');
    const bodies: Partial<Record<Route, unknown>> = {
      signout: { all: false }, switch: { slug: 'x' }, password: { current: null, next: 'mor bisiklet 9' }, email: { email: null, password: null },
      requests: { kind: 'leave', from: tomorrow, to: tomorrow, shiftId: null, start: null, end: null, note: null },
      'requests/withdraw': { id: 'x' }, phones: { id: 'x' }, seen: { plan: true, answers: true },
    };
    for (const [route, body] of Object.entries(bodies)) {
      const res = await call(route as Route, new Map([['buaze_staff', 'a'.repeat(43)]]), body);
      assert.deepEqual([res.status, res.body.code], [401, 'SIGNED_OUT'], route);
      const extra = await call(route as Route, new Map(jar), { ...(body as object), staffId: 'x' });
      assert.deepEqual([extra.status, extra.body.code], [400, 'INVALID'], `${route}: nobody says who they are in the body`);
    }
  });

  it('two workplaces on one phone: opened one at a time, left one at a time', async () => {
    const [a, b] = [await shop(), await shop({ name: 'Ayşe Y.' })];
    const jar = await enter(b, await enter(a));
    assert.deepEqual((await sessionOf(jar)).map((s) => s.restaurant.slug), [b.slug, a.slug], 'the newest is open');
    assert.equal((await call('switch', jar, { slug: a.slug })).status, 200);
    assert.deepEqual((await sessionOf(jar)).map((s) => s.restaurant.slug), [a.slug, b.slug]);
    const elsewhere = await shop();
    assert.equal((await call('switch', jar, { slug: elsewhere.slug })).status, 401, 'not signed in there');
    const out = await call('signout', jar, { all: false });
    assert.deepEqual([out.status, out.body.left], [200, 1]);
    assert.deepEqual((await sessionOf(jar)).map((s) => s.restaurant.slug), [b.slug]);
    assert.deepEqual([jar.has(`bzm_${a.slug}`), jar.has(`bzm_${b.slug}`)], [false, true], 'the door of that café forgets the phone too');
    assert.equal((await call('signout', jar, { all: true })).body.left, 0);
    assert.deepEqual([jar.has('buaze_staff'), jar.has(`bzm_${b.slug}`)], [false, false]);
  });

  it('their password and phones: the old password first, their own phones only', async () => {
    const [mine, other] = [await shop(), await shop()];
    const [one, two] = [await enter(mine), await enter(mine)];
    const theirs = await enter(other);
    const [session] = await sessionOf(one);
    const [foreign] = await sessionOf(theirs);
    assert.deepEqual((await call('phones', one, { id: session.deviceId })).body.code, 'INVALID', 'this phone leaves with "sign out"');
    assert.equal((await call('phones', one, { id: foreign.deviceId })).status, 200);
    assert.equal((await sessionOf(theirs)).length, 1, 'a phone of somebody else stays');
    assert.equal((await call('password', one, { current: null, next: 'kısa' })).body.code, 'WEAK_PASSWORD');
    assert.equal((await call('password', one, { current: null, next: 'mor bisiklet 9' })).status, 200);
    assert.deepEqual([(await sessionOf(one)).length, (await sessionOf(two)).length], [1, 0]);
    assert.equal((await call('password', one, { current: 'mor bisiklet 8', next: 'yeşil bisiklet 9' })).body.code, 'WRONG_PASSWORD');
    // The address a new password goes to is worth as much as the password.
    assert.equal((await call('email', one, { email: `y-${suffix}@example.com`, password: null })).body.code, 'WRONG_PASSWORD');
    const saved = await call('email', one, { email: ` Y-${suffix}@Example.com `, password: 'mor bisiklet 9' });
    assert.deepEqual([saved.status, saved.body.email], [200, `y-${suffix}@example.com`]);
    assert.equal((await call('email', one, { email: 'olmaz', password: 'mor bisiklet 9' })).body.code, 'INVALID_EMAIL');
  });

  it('a request: for themselves, once, and only while the business takes them', async () => {
    const [cafe, other] = [await shop(), await shop()];
    const [jar, theirs] = [await enter(cafe), await enter(other)];
    const leave = { kind: 'leave', from: tomorrow, to: tomorrow, shiftId: null, start: null, end: null, note: '  Düğün\u0007  ' };
    later.length = 0;
    // Times have no place in a day off.
    const sent = await call('requests', jar, { ...leave, start: 540, end: 600 });
    const request = sent.body.request as { id: string; note: string; start: number | null };
    assert.deepEqual([sent.status, request.note, request.start, later.length], [200, 'Düğün', null, 1]);
    const again = await call('requests', jar, leave);
    assert.deepEqual([(again.body.request as { id: string }).id, later.length], [request.id, 1], 'a second tap: the same request, no second mail');
    await Promise.all(later.map((task) => task()));

    // Somebody else's record cannot be corrected, nor their request taken back.
    const { id: shiftId } = await prisma.staffShift.create({
      data: { restaurantId: other.id, staffId: other.staff.id, day: today, inAt: new Date(), inVia: 'qr' }, select: { id: true },
    });
    const wrong = await call('requests', jar, { kind: 'time', from: today, to: today, shiftId, start: 540, end: null, note: null });
    assert.deepEqual([wrong.status, wrong.body.code], [404, 'NOT_FOUND']);
    assert.equal((await call('requests/withdraw', theirs, { id: request.id })).body.code, 'ANSWERED');
    assert.equal((await call('requests/withdraw', jar, { id: request.id })).status, 200);

    await srv.saveAttendanceSettings(cafe.id, { requestsOpen: false });
    assert.deepEqual((await call('requests', jar, leave)).body.code, 'REQUESTS_OFF');
    await srv.saveAttendanceSettings(cafe.id, { requestsOpen: true });
    await prisma.restaurant.update({ where: { id: cafe.id }, data: { attendanceEnabled: false }, select: { id: true } });
    assert.deepEqual((await call('requests', jar, leave)).body.code, 'REQUESTS_OFF', 'the module is off');
  });

  it('looking at the plan makes its new days old', async () => {
    const cafe = await shop();
    const jar = await enter(cafe);
    const { countNewPlanDays } = await import('../src/lib/staff-panel-data');
    assert.equal(await countNewPlanDays(cafe.staff.id), 0, 'nothing is new to somebody who has never looked');
    await call('seen', jar, { plan: true, answers: false });
    await prisma.staffDayPlan.create({ data: { restaurantId: cafe.id, staffId: cafe.staff.id, day: tomorrow, start: 600, end: 1080, createdAt: new Date(Date.now() + 1000) }, select: { id: true } });
    assert.equal(await countNewPlanDays(cafe.staff.id), 1);
    await new Promise((done) => setTimeout(done, 1100));
    await call('seen', jar, { plan: true, answers: true });
    assert.equal(await countNewPlanDays(cafe.staff.id), 0);
  });

  it('asking for a new password says nothing about who is known', async () => {
    const cafe = await shop({ email: `unuttu-${suffix}@example.com` });
    later.length = 0;
    const [known, unknown] = [await call('forgot', new Map(), { email: cafe.staff.email!, lang: 'tr' }), await call('forgot', new Map(), { email: `yok-${suffix}@example.com`, lang: 'tr' })];
    assert.deepEqual([known.status, known.body], [unknown.status, unknown.body]);
    assert.equal(later.length, 2, 'the work is done after the answer, for both');
    assert.equal((await call('forgot', new Map(), { email: 'olmaz', lang: 'tr' })).body.code, 'INVALID_EMAIL');
  });
});
