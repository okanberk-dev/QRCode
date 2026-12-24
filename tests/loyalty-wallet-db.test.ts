/**
 * Loyalty card against a real PostgreSQL (CLAUDE.md §60, §61): the stamp
 * shape a business picked, and what the wallet gets for one card. Skipped
 * unless TEST_DATABASE_URL points at a scratch database; refuses production.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

const url = process.env.TEST_DATABASE_URL?.trim();
const liveRef = process.env.BILLING_LIVE_DB_REF?.trim();
const skip = !url ? 'TEST_DATABASE_URL not set' : liveRef && url.includes(liveRef) ? 'refusing the production database' : false;

describe('loyalty card: stamp shape and wallet (database)', { skip }, () => {
  const suffix = randomBytes(5).toString('hex');
  let restaurantId = '';
  let accountId = '';
  let prisma: import('@prisma/client').PrismaClient;
  let srv: typeof import('../src/lib/loyalty-server');
  let account: typeof import('../src/lib/customer-account');

  const input = {
    name: 'Kahve kartı',
    kind: 'stamps' as const,
    pointsPerVisit: 0,
    pointsPerSpend: 0,
    spendStep: 0,
    welcomeBonus: 1,
    visitCooldownMinutes: 0,
    expiryDays: 90,
    birthdayReward: null,
    tiers: [],
    accentColor: '#1F4D3A',
    terms: null,
    template: 'cafe',
    isActive: true,
    rewards: [{ title: 'Ücretsiz kahve', cost: 9 }],
  };

  before(async () => {
    process.env.DATABASE_URL = url;
    process.env.DIRECT_URL = url;
    process.env.JWT_SECRET ??= 'test-secret';
    ({ prisma } = await import('../src/lib/prisma'));
    srv = await import('../src/lib/loyalty-server');
    account = await import('../src/lib/customer-account');
    restaurantId = (await prisma.restaurant.create({ data: { name: 'Moda Kahve', slug: `cuzdan-${suffix}` }, select: { id: true } })).id;
    accountId = (
      await prisma.customerAccount.create({
        data: { email: `cuzdan-${suffix}@example.test`, firstName: 'Ayşe', lastName: 'Yılmaz' },
        select: { id: true },
      })
    ).id;
  });

  after(async () => {
    await prisma.restaurant.delete({ where: { id: restaurantId } });
    await prisma.customerAccount.delete({ where: { id: accountId } });
    await prisma.$disconnect();
  });

  it('the shape is kept, survives a save that does not mention it, and the tick is stored as nothing', async () => {
    const shape = async () => (await prisma.loyaltyProgram.findUniqueOrThrow({ where: { restaurantId }, select: { stampShape: true } })).stampShape;
    assert.equal(srv.toProgramDto(await srv.saveLoyaltyProgram(restaurantId, input)).stampShape, 'tick');
    assert.equal(srv.toProgramDto(await srv.saveLoyaltyProgram(restaurantId, { ...input, stampShape: 'cup' })).stampShape, 'cup');
    await srv.saveLoyaltyProgram(restaurantId, input);
    assert.equal(await shape(), 'cup');
    await srv.saveLoyaltyProgram(restaurantId, { ...input, stampShape: 'tick' });
    assert.equal(await shape(), null);
    await srv.saveLoyaltyProgram(restaurantId, { ...input, stampShape: 'cup' });
  });

  it('a wallet card has all a till needs and never a lapsed balance; the link alone gives the same card', async () => {
    const program = (await srv.loadLoyaltyProgram(restaurantId))!;
    const member = await srv.createLoyaltyMember(program, {
      firstName: 'Ayşe',
      lastName: 'Yılmaz',
      phone: '+905321234567',
      email: 'ayse@example.test',
      birthMonth: null,
      birthDay: null,
      marketingConsent: false,
      joinedVia: 'account',
      customerAccountId: accountId,
    });
    const [card] = await account.listCustomerCards(accountId);
    assert.equal(card.balance, 1);
    assert.equal(card.available, true);
    assert.equal(card.inAccount, true);
    assert.equal(card.lastEvent?.type, 'join');
    assert.equal(card.program.stampShape, 'cup');
    assert.equal(card.cardPath, `/l/cuzdan-${suffix}/k/${member.cardToken}`);
    assert.match(card.qr, /^data:image\/svg\+xml;base64,/);
    assert.deepEqual(await srv.loadWalletCard(member.cardToken), card);
    assert.doesNotMatch(JSON.stringify(card), /532123|ayse@|Yılmaz/);

    await prisma.loyaltyMember.update({ where: { id: member.id }, data: { lastVisitAt: new Date(Date.now() - 100 * 86_400_000) } });
    assert.equal((await account.listCustomerCards(accountId))[0].balance, 0);
    assert.equal(await srv.loadWalletCard('x'.repeat(32)), null);
  });

  it('signing out names the cards this phone has to forget, and clears their cookies', async () => {
    const { NextRequest } = await import('next/server');
    const auth = await import('../src/lib/customer-auth');
    const { POST } = await import('../src/app/api/customer/auth/logout/route');
    const [card] = await account.listCustomerCards(accountId);
    const leave = (cookie: string) =>
      POST(new NextRequest('http://localhost/api/customer/auth/logout', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{"all":true}' }));

    const session = `${auth.CUSTOMER_COOKIE}=${await auth.signCustomerSession({ id: accountId, tokenVersion: 0 })}`;
    const res = await leave(session);
    assert.deepEqual(await res.json(), { ok: true, cards: [card.token] });
    assert.ok(res.headers.getSetCookie().some((c) => c.startsWith(`bzc_cuzdan-${suffix}=;`) && c.includes(`Path=/l/cuzdan-${suffix}`)));
    // "All devices": the same session is worth nothing any more, so it names no cards.
    assert.deepEqual(await (await leave(session)).json(), { ok: true, cards: [] });
  });
});
