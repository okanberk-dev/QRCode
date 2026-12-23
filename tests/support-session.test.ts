/**
 * A support token ("Owner gibi gör") is worth something only while its
 * support session runs, on server-rendered pages exactly like in the API
 * (CLAUDE.md §40.4 A). Against a real PostgreSQL: skipped unless
 * TEST_DATABASE_URL points at a scratch database; refuses production.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

const url = process.env.TEST_DATABASE_URL?.trim();
const liveRef = process.env.BILLING_LIVE_DB_REF?.trim();
const skip = !url ? 'TEST_DATABASE_URL not set' : liveRef && url.includes(liveRef) ? 'refusing the production database' : false;

describe('support sessions (database)', { skip }, () => {
  const suffix = randomBytes(5).toString('hex');
  let prisma: import('@prisma/client').PrismaClient;
  let auth: typeof import('../src/lib/auth');
  let adminId = '';
  let owner = { id: '', email: '' };
  let otherId = '';

  before(async () => {
    process.env.DATABASE_URL = url;
    process.env.DIRECT_URL = url;
    process.env.JWT_SECRET ??= 'test-secret';
    ({ prisma } = await import('../src/lib/prisma'));
    auth = await import('../src/lib/auth');
    adminId = (await prisma.adminUser.create({ data: { username: `support-${suffix}`, passwordHash: 'x' }, select: { id: true } })).id;
    const user = (n: string) => prisma.user.create({ data: { email: `support-${n}-${suffix}@example.test`, passwordHash: 'x' }, select: { id: true, email: true } });
    owner = await user('a');
    otherId = (await user('b')).id;
  });

  after(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [owner.id, otherId] } } });
    await prisma.adminUser.deleteMany({ where: { id: adminId } });
    await prisma.$disconnect();
  });

  /** What the page and the API say to a token of this support session. */
  async function ask(session: { targetUserId?: string; endedAt?: Date; endsAt?: Date }) {
    const { hashToken } = await import('../src/lib/session-hash');
    const { NextRequest } = await import('next/server');
    const { id } = await prisma.impersonationSession.create({
      data: { adminId, targetUserId: owner.id, reason: 'test', endsAt: new Date(Date.now() + 60_000), ...session },
      select: { id: true },
    });
    const token = await auth.signJwt({ userId: owner.id, role: 'restaurant_owner', email: owner.email, impersonating: { adminId, sessionId: id } });
    await prisma.userSession.create({ data: { userId: owner.id, tokenHash: hashToken(token) }, select: { id: true } });
    const page = await auth.verifyUserTokenForLayout(token);
    const actor = await auth.getPanelActorFromRequest(new NextRequest('http://localhost/api/feedback', { headers: { cookie: `user_token=${token}` } }));
    return { page: page?.userId ?? null, api: actor?.id ?? null, admin: actor?.realAdminId ?? null };
  }

  it('running: the owner’s view, with the admin behind it', async () => {
    assert.deepEqual(await ask({}), { page: owner.id, api: owner.id, admin: adminId });
  });

  it('ended, over or made for somebody else: nothing, on pages and in the API', async () => {
    const nothing = { page: null, api: null, admin: null };
    assert.deepEqual(await ask({ endedAt: new Date() }), nothing);
    assert.deepEqual(await ask({ endsAt: new Date(Date.now() - 1000) }), nothing);
    assert.deepEqual(await ask({ targetUserId: otherId }), nothing);
  });
});
