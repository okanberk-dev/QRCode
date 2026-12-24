/**
 * The staff panel's accounts and requests against a real PostgreSQL
 * (CLAUDE.md §69). Skipped unless TEST_DATABASE_URL points at a scratch
 * database; refuses production.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

const url = process.env.TEST_DATABASE_URL?.trim();
const liveRef = process.env.BILLING_LIVE_DB_REF?.trim();
const skip = !url ? 'TEST_DATABASE_URL not set' : liveRef && url.includes(liveRef) ? 'refusing the production database' : false;

const at = (day: string, clock: string) => new Date(`${day}T${clock}:00+03:00`);
const NOW = at('2026-12-24', '10:00');
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';

describe('staff panel accounts (database)', { skip }, () => {
  const suffix = randomBytes(5).toString('hex');
  let prisma: import('@prisma/client').PrismaClient;
  let srv: typeof import('../src/lib/attendance-server');
  let door: typeof import('../src/lib/attendance-door');
  let account: typeof import('../src/lib/staff-account');
  let requests: typeof import('../src/lib/staff-requests');
  const shops: string[] = [];

  /** A business with its hours set and one person. */
  async function shop(person: Partial<import('../src/lib/attendance-server').NewStaff> = {}) {
    const slug = `personel-${shops.length}-${suffix}`;
    const { id } = await prisma.restaurant.create({ data: { name: `Kafe ${shops.length}`, slug }, select: { id: true } });
    shops.push(id);
    const settings = await srv.saveAttendanceSettings(id, {}, at('2026-12-01', '09:00'));
    const [staff] = await srv.addStaff(id, [{ name: 'Ayşe Yılmaz', title: 'Garson', ...person }], at('2026-12-01', '09:00'));
    return { id, slug, settings, staff };
  }
  type Shop = Awaited<ReturnType<typeof shop>>;

  const signIn = (typed: string, password: string, over: { slug?: string | null; tokens?: string[]; now?: Date } = {}) =>
    import('../src/lib/staff-access').then(({ readStaffIdentity }) =>
      account.signInStaff({ identity: readStaffIdentity(typed)!, password, slug: null, tokens: [], userAgent: IPHONE, now: NOW, ...over }),
    );
  const tokenOf = (link: string) => new URL(link).searchParams.get('t')!;
  const use = (token: string, password: string | null = null, tokens: string[] = [], now = NOW) =>
    account.acceptStaffLink({ token, password, tokens, userAgent: IPHONE, now });
  const stateOf = async ({ id, staff }: Shop, now = NOW) => (await account.loadStaffAccess(id, now, [staff.id])).get(staff.id)!;
  const refuses = (code: string) => (err: unknown) => {
    assert.equal((err as { code?: string }).code, code, String(err));
    return true;
  };

  before(async () => {
    process.env.DATABASE_URL = url;
    process.env.DIRECT_URL = url;
    process.env.JWT_SECRET ??= 'test-secret';
    ({ prisma } = await import('../src/lib/prisma'));
    srv = await import('../src/lib/attendance-server');
    door = await import('../src/lib/attendance-door');
    account = await import('../src/lib/staff-account');
    requests = await import('../src/lib/staff-requests');
  });

  after(async () => {
    await prisma.restaurant.deleteMany({ where: { id: { in: shops } } });
    await prisma.$disconnect();
  });

  // ── links ──────────────────────────────────────────────────────────────

  it('an invitation lets one phone in, once, and ends the other links', async () => {
    const cafe = await shop({ phone: '+905321234567' });
    const first = await account.inviteStaff(cafe.id, cafe.staff.id, 'link', NOW);
    const second = await account.inviteStaff(cafe.id, cafe.staff.id, 'qr', NOW);
    assert.match(first.url, /\/personel\/katil\?t=j/);
    assert.equal((await stateOf(cafe)).state, 'none', 'a link that was only made is not on its way');
    await account.markInvited(cafe.id, cafe.staff.id, 'link', NOW);
    assert.deepEqual([(await stateOf(cafe)).state, (await stateOf(cafe)).via], ['invited', 'link']);
    assert.equal(second.expiresAt.getTime() - NOW.getTime(), 15 * 60_000, 'the code on the screen is short-lived');

    const opened = await account.openStaffLink(tokenOf(first.url), NOW);
    assert.ok(opened.state === 'ok' && opened.person.name === 'Ayşe Yılmaz' && opened.person.identity === 'phone');
    assert.equal((await account.openStaffLink(tokenOf(first.url), NOW)).state, 'ok', 'opening it (a chat preview) uses nothing up');

    const phone = await use(tokenOf(second.url));
    assert.equal(phone.slug, cafe.slug);
    const [session] = await account.loadStaffSessions([phone.token], NOW);
    assert.deepEqual([session.name, session.restaurant.id, session.hasPassword], ['Ayşe Yılmaz', cafe.id, false]);
    assert.deepEqual([(await stateOf(cafe)).state, (await stateOf(cafe)).phones], ['in', 1]);

    await assert.rejects(use(tokenOf(second.url)), refuses('LINK_USED'));
    await assert.rejects(use(tokenOf(first.url)), refuses('LINK_USED'), 'the other link ended with it');
    assert.equal((await account.openStaffLink(tokenOf(first.url), NOW)).state, 'used');
    // Two taps at the same moment: one gets in.
    const third = tokenOf((await account.inviteStaff(cafe.id, cafe.staff.id, 'link', NOW)).url);
    const both = await Promise.allSettled([use(third), use(third)]);
    assert.deepEqual(both.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
  });

  it('it ends after a week, and a made-up one is worth nothing', async () => {
    const cafe = await shop();
    const token = tokenOf((await account.inviteStaff(cafe.id, cafe.staff.id, 'link', NOW)).url);
    await account.markInvited(cafe.id, cafe.staff.id, 'link', NOW);
    const later = at('2026-12-31', '10:00');
    assert.equal((await account.openStaffLink(token, later)).state, 'expired');
    assert.equal((await stateOf(cafe, later)).state, 'expired');
    await assert.rejects(use(token, null, [], later), refuses('LINK_EXPIRED'));
    assert.equal((await account.openStaffLink(`${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`, NOW)).state, 'bad');
    await assert.rejects(use('jabc'), refuses('LINK_BAD'));
  });

  it('a mail needs an address, and the address belongs to one person of the business', async () => {
    const cafe = await shop();
    await assert.rejects(account.inviteStaff(cafe.id, cafe.staff.id, 'mail', NOW), refuses('NO_EMAIL'));
    await srv.updateStaff(cafe.id, cafe.staff.id, { email: 'ayse@example.com' }, NOW);
    const token = tokenOf((await account.inviteStaff(cafe.id, cafe.staff.id, 'mail', NOW)).url);
    await assert.rejects(srv.addStaff(cafe.id, [{ name: 'Can', title: null, email: 'ayse@example.com' }], NOW), refuses('EMAIL_TAKEN'));
    // A typo is put right: whoever got the first mail cannot use it.
    await srv.updateStaff(cafe.id, cafe.staff.id, { email: 'ayse.y@example.com' }, NOW);
    assert.equal((await account.openStaffLink(token, NOW)).state, 'used');
    // Two at once with one address: one is added.
    const twice = await Promise.allSettled([1, 2].map((n) => srv.addStaff(cafe.id, [{ name: `Can ${n}`, title: null, email: 'can@example.com' }], NOW)));
    assert.deepEqual(twice.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
  });

  it('nobody invites the staff of another business', async () => {
    const [a, b] = [await shop(), await shop()];
    for (const act of [
      () => account.inviteStaff(b.id, a.staff.id, 'link', NOW),
      () => account.giveStaffPassword(b.id, a.staff.id, 'limon-kale-47', NOW),
      () => account.closeStaffAccess(b.id, a.staff.id),
      () => account.markInvited(b.id, a.staff.id, 'mail', NOW),
    ]) {
      await assert.rejects(act(), refuses('NOT_FOUND'));
    }
  });

  // ── passwords ──────────────────────────────────────────────────────────

  it('a password from the business works with phone, address or number, as people type it', async () => {
    const cafe = await shop({ phone: '+905329990011', email: `a-${suffix}@example.com` });
    await account.giveStaffPassword(cafe.id, cafe.staff.id, 'limon-kale-47', NOW);
    assert.equal((await stateOf(cafe)).state, 'given');
    for (const [typed, password, slug] of [
      ['0532 999 00 11', 'limon-kale-47', null],
      [`A-${suffix}@Example.com`, 'Limon kale 47 ', null],
      [cafe.staff.code, 'limonkale47', cafe.slug],
    ] as const) {
      const opened = await signIn(typed, password, { slug });
      assert.equal(opened?.[0].staffId, cafe.staff.id, `${typed} / ${password}`);
    }
    assert.equal(await signIn(cafe.staff.code, 'limon-kale-47'), null, 'a number without the business names nobody');
    assert.equal(await signIn('0532 999 00 11', 'limon-kale-48'), null);
    assert.equal((await stateOf(cafe)).state, 'in');
    await assert.rejects(account.giveStaffPassword(cafe.id, cafe.staff.id, '12345678', NOW), refuses('WEAK_PASSWORD'));
  });

  it('their own password: the old one first, other phones out', async () => {
    const cafe = await shop({ phone: '+905329990022' });
    await account.giveStaffPassword(cafe.id, cafe.staff.id, 'limon-kale-47', NOW);
    const [one] = (await signIn('05329990022', 'limon-kale-47'))!;
    const [two] = (await signIn('05329990022', 'limon-kale-47'))!;
    const [session] = await account.loadStaffSessions([one.token], NOW);
    await assert.rejects(account.changeStaffPassword(session, 'yanlış şifre', 'mor bisiklet 9', NOW), refuses('WRONG_PASSWORD'));
    await assert.rejects(account.changeStaffPassword(session, 'limon-kale-47', '05329990022', NOW), refuses('WEAK_PASSWORD'));
    await account.changeStaffPassword(session, 'Limon Kale 47', 'mor bisiklet 9', NOW);
    assert.equal((await account.loadStaffSessions([one.token], NOW)).length, 1);
    assert.equal((await account.loadStaffSessions([two.token], NOW)).length, 0);
    // Their own is taken exactly as they wrote it.
    assert.equal(await signIn('05329990022', 'morbisiklet9'), null);
    assert.ok(await signIn('05329990022', 'mor bisiklet 9'));
  });

  it('two workplaces: the same password opens both, another one only its own', async () => {
    const email = `cok-${suffix}@example.com`;
    const [a, b, c] = [await shop({ email }), await shop({ email }), await shop({ email })];
    await account.giveStaffPassword(a.id, a.staff.id, 'limon-kale-47', NOW);
    await account.giveStaffPassword(b.id, b.staff.id, 'limon-kale-47', NOW);
    await account.giveStaffPassword(c.id, c.staff.id, 'elma-deniz-12', NOW);
    const opened = (await signIn(email, 'limon-kale-47', { slug: a.slug }))!;
    assert.deepEqual(opened.map((phone) => phone.slug), [a.slug, b.slug], 'the workplace whose page was opened comes first');
    const tokens = account.tokensAfter([], opened);
    const more = (await signIn(email, 'elma-deniz-12', { tokens }))!;
    const all = account.tokensAfter(tokens, more);
    assert.deepEqual((await account.loadStaffSessions(all, NOW)).map((s) => s.restaurant.id), [c.id, a.id, b.id]);
    // Signing in again on this phone replaces the old token instead of adding a phone.
    const again = (await signIn(email, 'elma-deniz-12', { tokens: all }))!;
    assert.equal(account.tokensAfter(all, again).length, 3);
    assert.equal((await stateOf(c)).phones, 1);
  });

  it('asking for a new password: every workplace with the address, one hour, once', async () => {
    const email = `unutan-${suffix}@example.com`;
    const cafe = await shop({ email });
    await account.giveStaffPassword(cafe.id, cafe.staff.id, 'limon-kale-47', NOW);
    const [phone] = (await signIn(email, 'limon-kale-47'))!;
    const [mail] = await account.peopleForReset(email, NOW);
    assert.equal(mail.business, 'Kafe ' + (shops.length - 1));
    const token = tokenOf(mail.url);
    assert.equal((await account.openStaffLink(token, at('2026-12-24', '11:01'))).state, 'expired');
    await assert.rejects(use(token), refuses('WEAK_PASSWORD'));
    await use(token, 'mor bisiklet 9');
    assert.equal((await account.loadStaffSessions([phone.token], NOW)).length, 0, 'whoever knew the old one is out');
    assert.equal(await signIn(email, 'limon-kale-47'), null);
    assert.deepEqual(await account.peopleForReset('kimse@example.com', NOW), []);
  });

  it('the address can only be changed by whoever knows the password', async () => {
    const cafe = await shop({ phone: '+905329990033' });
    await srv.addStaff(cafe.id, [{ name: 'Can', title: null, email: `can-${suffix}@example.com` }], NOW);
    await account.giveStaffPassword(cafe.id, cafe.staff.id, 'limon-kale-47', NOW);
    const [phone] = (await signIn('05329990033', 'limon-kale-47'))!;
    const [session] = await account.loadStaffSessions([phone.token], NOW);
    await assert.rejects(account.changeStaffEmail(session, 'yeni@example.com', null), refuses('WRONG_PASSWORD'));
    await assert.rejects(account.changeStaffEmail(session, `can-${suffix}@example.com`, 'limon-kale-47'), (err: unknown) => {
      const { code, data } = err as { code: string; data: object };
      assert.deepEqual([code, data], ['EMAIL_TAKEN', {}], 'and does not learn whose it is');
      return true;
    });
    await account.changeStaffEmail(session, `yeni-${suffix}@example.com`, 'limon-kale-47');
    assert.ok(await signIn(`yeni-${suffix}@example.com`, 'limon-kale-47'));
  });

  // ── the door ───────────────────────────────────────────────────────────

  it('a number typed at the door never opens or takes over a panel', async () => {
    const cafe = await shop({ phone: '+905329990044' });
    const [can] = await srv.addStaff(cafe.id, [{ name: 'Can Demir', title: null }], at('2026-12-01', '09:00'));
    const phone = await use(tokenOf((await account.inviteStaff(cafe.id, cafe.staff.id, 'link', NOW)).url));

    // The door knows her by the same token, without a number and without a first scan.
    const known = (await srv.findPhone(cafe.id, door.phoneTokenHash(phone.token)))!;
    assert.deepEqual([known.staff.id, known.signedIn], [cafe.staff.id, true]);

    // Can types his number on her phone.
    const claim = await srv.claimPhoneToken(cafe.id, can.id, phone.token);
    assert.notEqual(claim.token, phone.token);
    await srv.rememberPhone(cafe.id, can.id, door.phoneTokenHash(claim.token), claim.phoneId);
    const his = (await srv.findPhone(cafe.id, door.phoneTokenHash(claim.token)))!;
    assert.deepEqual([his.staff.id, his.signedIn], [can.id, false]);
    assert.equal((await account.loadStaffSessions([claim.token], NOW)).length, 0, 'his number opens no panel');
    assert.equal((await account.loadStaffSessions([phone.token], NOW))[0].staffId, cafe.staff.id, 'she is still signed in');

    // One phone for two people on one day is still seen.
    assert.equal(his.deviceId, known.deviceId);
    const scan = (staffId: string, who: typeof known, clock: string) =>
      srv.recordScan({ settings: cafe.settings, staffId, intent: 'in', via: 'qr', deviceId: who.deviceId, signedIn: who.signedIn, distance: null, unclearPlace: false, now: at('2026-12-24', clock) });
    await scan(cafe.staff.id, known, '09:00');
    await scan(can.id, his, '09:01');
    const report = await srv.loadAttendanceReport(cafe.id, cafe.settings, { from: '2026-12-24', to: '2026-12-24' }, NOW);
    assert.deepEqual(report.shared.get(`${can.id}|2026-12-24`), [cafe.staff.id]);

    // Even handed the token itself, a number signs its owner out instead of opening the panel for him.
    await srv.rememberPhone(cafe.id, can.id, door.phoneTokenHash(phone.token));
    assert.equal((await account.loadStaffSessions([phone.token], NOW)).length, 0);
  });

  it('another phone is only worth a remark when nobody signed in on it', async () => {
    const cafe = await shop();
    const scan = (deviceId: string, signedIn: boolean, clock: string, intent: 'in' | 'out') =>
      srv.recordScan({ settings: cafe.settings, staffId: cafe.staff.id, intent, via: 'qr', deviceId, signedIn, distance: null, unclearPlace: false, now: at('2026-12-23', clock) });
    const old = await srv.rememberPhone(cafe.id, cafe.staff.id, door.phoneTokenHash(door.newPhoneToken()));
    await scan(old, false, '09:00', 'in');
    const phone = await use(tokenOf((await account.inviteStaff(cafe.id, cafe.staff.id, 'link', NOW)).url));
    const signedIn = (await srv.findPhone(cafe.id, door.phoneTokenHash(phone.token)))!;
    await scan(signedIn.deviceId, true, '12:00', 'out');
    const other = await srv.rememberPhone(cafe.id, cafe.staff.id, door.phoneTokenHash(door.newPhoneToken()));
    await scan(other, false, '13:00', 'in');
    const shifts = await prisma.staffShift.findMany({ where: { staffId: cafe.staff.id }, orderBy: { inAt: 'asc' }, select: { flags: true } });
    assert.deepEqual(shifts.map((shift) => shift.flags), [[], ['new_phone']]);
  });

  // ── the end ────────────────────────────────────────────────────────────

  it('whoever leaves is signed out everywhere and gets back in only when they are back', async () => {
    const cafe = await shop({ phone: '+905329990055' });
    await account.giveStaffPassword(cafe.id, cafe.staff.id, 'limon-kale-47', NOW);
    const [phone] = (await signIn('05329990055', 'limon-kale-47'))!;
    const token = tokenOf((await account.inviteStaff(cafe.id, cafe.staff.id, 'link', NOW)).url);
    await srv.markLeft(cafe.id, cafe.staff.id, null, 'owner', NOW);
    assert.equal((await account.loadStaffSessions([phone.token], NOW)).length, 0);
    assert.equal((await account.openStaffLink(token, NOW)).state, 'used');
    assert.equal(await signIn('05329990055', 'limon-kale-47'), null);
    await assert.rejects(account.inviteStaff(cafe.id, cafe.staff.id, 'link', NOW), refuses('NOT_FOUND'));
    assert.deepEqual(await account.peopleForReset('x@example.com', NOW), []);
    await srv.bringBack(cafe.id, cafe.staff.id, NOW);
    assert.equal((await account.loadStaffSessions([phone.token], NOW)).length, 0, 'not by themselves');
    assert.ok(await signIn('05329990055', 'limon-kale-47'));
  });

  it('the business can close the panel; the door still knows the phone', async () => {
    const cafe = await shop();
    const phone = await use(tokenOf((await account.inviteStaff(cafe.id, cafe.staff.id, 'link', NOW)).url), 'mor bisiklet 9');
    assert.equal((await account.listStaffPhones(cafe.staff.id))[0].label, 'iPhone, Safari');
    await account.closeStaffAccess(cafe.id, cafe.staff.id);
    assert.equal((await stateOf(cafe)).state, 'none');
    assert.equal((await account.loadStaffSessions([phone.token], NOW)).length, 0);
    assert.equal((await srv.findPhone(cafe.id, door.phoneTokenHash(phone.token)))?.signedIn, false);
  });

  it('a phone nobody has used for half a year signs in again', async () => {
    const cafe = await shop();
    const phone = await use(tokenOf((await account.inviteStaff(cafe.id, cafe.staff.id, 'link', NOW)).url));
    assert.equal((await account.loadStaffSessions([phone.token], at('2027-06-21', '10:00'))).length, 1);
    assert.equal((await account.loadStaffSessions([phone.token], at('2027-06-24', '10:00'))).length, 0);
  });

  // ── requests ───────────────────────────────────────────────────────────

  const ask = async (cafe: Shop, over: Partial<import('../src/lib/staff-request-rules').NewRequest>, now = NOW) =>
    (await requests.sendStaffRequest(cafe.settings, cafe.staff.id, { kind: 'leave', from: '2026-12-28', to: '2026-12-30', shiftId: null, start: null, end: null, note: null, ...over }, now)).request;
  const decide = (cafe: Shop, id: string, over: Partial<import('../src/lib/staff-requests').RequestDecision> = {}, now = NOW) =>
    requests.decideStaffRequest(cafe.id, id, { approve: true, answer: null, seen: null, ...over }, 'owner', now);

  it('days off: asked for, approved, in the plan', async () => {
    const cafe = await shop();
    const sent = await ask(cafe, { note: 'Düğün' });
    assert.equal((await ask(cafe, { note: 'Düğün' })).id, sent.id, 'a second tap is the same request');
    assert.deepEqual((await requests.listOpenRequests(cafe.id)).map((r) => [r.name, r.from, r.to, r.note]), [['Ayşe Yılmaz', '2026-12-28', '2026-12-30', 'Düğün']]);
    assert.equal(await requests.countOpenRequests([cafe.id]), 1);
    await decide(cafe, sent.id);
    assert.deepEqual((await prisma.staffLeave.findMany({ where: { staffId: cafe.staff.id }, orderBy: { day: 'asc' }, select: { day: true, kind: true } })).map((l) => `${l.day} ${l.kind}`), [
      '2026-12-28 leave',
      '2026-12-29 leave',
      '2026-12-30 leave',
    ]);
    await assert.rejects(decide(cafe, sent.id, { approve: false }), refuses('ANSWERED'));
    assert.deepEqual((await requests.listFreshAnswers(cafe.staff.id)).map((r) => r.status), ['approved']);
    await requests.markAnswersSeen(cafe.staff.id, NOW);
    assert.equal((await requests.listFreshAnswers(cafe.staff.id)).length, 0);
  });

  it('a missing way out: the time is written, unless the record changed', async () => {
    const cafe = await shop();
    const inAt = at('2026-12-22', '09:02');
    const { id: shiftId } = await prisma.staffShift.create({ data: { restaurantId: cafe.id, staffId: cafe.staff.id, day: '2026-12-22', inAt, flags: ['no_out'] }, select: { id: true } });
    const sent = await ask(cafe, { kind: 'time', from: '2026-12-22', to: '2026-12-22', shiftId, start: 542, end: 1085 });
    const [open] = await requests.listOpenRequests(cafe.id);
    assert.deepEqual(open.recorded, { start: 542, end: null });
    await assert.rejects(decide(cafe, sent.id, { seen: { start: 540, end: null } }), refuses('CHANGED'));
    assert.equal((await requests.listOpenRequests(cafe.id)).length, 1, 'it still waits for an answer');
    await decide(cafe, sent.id, { seen: open.recorded });
    const row = await prisma.staffShift.findUniqueOrThrow({ where: { id: shiftId }, select: { inAt: true, outAt: true, editedBy: true, flags: true } });
    assert.deepEqual([row.inAt, row.outAt, row.editedBy, row.flags], [inAt, at('2026-12-22', '18:05'), 'owner', []]);
    // A day without any record.
    const missing = await ask(cafe, { kind: 'time', from: '2026-12-23', to: '2026-12-23', start: 540, end: 1080 });
    await decide(cafe, missing.id);
    assert.equal(await prisma.staffShift.count({ where: { staffId: cafe.staff.id, day: '2026-12-23' } }), 1);
  });

  it('what does not fit is refused, and nobody else can answer', async () => {
    const [cafe, other] = [await shop(), await shop()];
    for (const [over, code] of [
      [{ from: '2026-12-20', to: '2026-12-21' }, 'BAD_DAY'],
      [{ from: '2026-12-30', to: '2026-12-28' }, 'BAD_DAY'],
      [{ from: '2027-01-01', to: '2027-04-01' }, 'TOO_LONG'],
      [{ kind: 'sick', from: '2026-12-01', to: '2026-12-05' }, 'BAD_DAY'],
      [{ kind: 'time', from: '2026-12-25', to: '2026-12-25', start: 540, end: 1080 }, 'BAD_DAY'],
      [{ kind: 'time', from: '2026-12-22', to: '2026-12-22', start: 540, end: null }, 'BAD_TIMES'],
      [{ kind: 'time', from: '2026-12-22', to: '2026-12-22', start: 540, end: 540 }, 'BAD_TIMES'],
      [{ kind: 'time', from: '2026-12-22', to: '2026-12-22', start: 540, end: 1080, shiftId: 'cmy0nlq8r00047d0ha9hzt79j' }, 'NOT_FOUND'],
    ] as const) {
      await assert.rejects(ask(cafe, over), refuses(code), JSON.stringify(over));
    }
    const sent = await ask(cafe, {});
    await assert.rejects(decide(other, sent.id), refuses('NOT_FOUND'));
    await assert.rejects(requests.withdrawStaffRequest(other.staff.id, sent.id, NOW), refuses('ANSWERED'));
    assert.equal((await requests.listOpenRequests(cafe.id)).length, 1);
    await requests.withdrawStaffRequest(cafe.staff.id, sent.id, NOW);
    await assert.rejects(decide(cafe, sent.id), refuses('ANSWERED'));
    assert.deepEqual(await requests.listOwnRequests(cafe.staff.id), []);
    const closed = await srv.saveAttendanceSettings(cafe.id, { requestsOpen: false }, NOW);
    await assert.rejects(ask({ ...cafe, settings: closed }, {}), refuses('REQUESTS_OFF'));
  });
});
