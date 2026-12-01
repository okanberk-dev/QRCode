import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  TEAM_MEMBER_PLAN,
  panelAccess,
  planLapse,
  refusesSignIn,
  teamLapseMessage,
} from '../src/lib/workspace-access';
import { handleOAuthSignIn, handleTokenRefresh, type OAuthUserRecord } from '../src/lib/oauth';
import { signJwt, verifyJwt } from '../src/lib/auth';

const NOW = new Date('2026-12-01T12:00:00.000Z');
const PAST = new Date('2026-11-20T12:00:00.000Z');
const FUTURE = new Date('2026-12-10T12:00:00.000Z');

describe('planLapse', () => {
  it('a running trial or a paid plan is open', () => {
    assert.equal(planLapse({ plan: 'trial', trialEndsAt: FUTURE }, NOW), null);
    assert.equal(planLapse({ plan: 'monthly', trialEndsAt: PAST }, NOW), null);
    assert.equal(planLapse({ plan: 'trial', trialEndsAt: null }, NOW), null);
  });
  it('an ended trial and an expired card period lapse', () => {
    assert.equal(planLapse({ plan: 'trial', trialEndsAt: PAST }, NOW), 'trial');
    assert.equal(planLapse({ plan: 'expired', trialEndsAt: null }, NOW), 'plan');
  });
});

describe('panelAccess', () => {
  it('an owner follows their own plan', () => {
    assert.deepEqual(panelAccess({ role: 'restaurant_owner', plan: 'trial', trialEndsAt: FUTURE }, null, NOW), {
      open: true,
    });
    assert.deepEqual(panelAccess({ role: 'restaurant_owner', plan: 'trial', trialEndsAt: PAST }, null, NOW), {
      open: false,
      who: 'owner',
      reason: 'trial',
    });
    assert.deepEqual(panelAccess({ role: 'restaurant_owner', plan: 'expired', trialEndsAt: null }, null, NOW), {
      open: false,
      who: 'owner',
      reason: 'plan',
    });
  });

  it('a team member follows the workspace owner, not their own row', () => {
    // Legacy member row with its own ended trial, owner paying → open.
    const legacyMember = { role: 'team_member', plan: 'trial', trialEndsAt: PAST };
    assert.deepEqual(panelAccess(legacyMember, { plan: 'yearly', trialEndsAt: null }, NOW), { open: true });

    const member = { role: 'team_member', plan: TEAM_MEMBER_PLAN, trialEndsAt: null };
    assert.deepEqual(panelAccess(member, { plan: 'trial', trialEndsAt: FUTURE }, NOW), { open: true });
    assert.deepEqual(panelAccess(member, { plan: 'trial', trialEndsAt: PAST }, NOW), {
      open: false,
      who: 'team',
      reason: 'trial',
    });
    assert.deepEqual(panelAccess(member, { plan: 'expired', trialEndsAt: null }, NOW), {
      open: false,
      who: 'team',
      reason: 'plan',
    });
    // No resolvable owner (revoked seat, deactivated owner): the team scope
    // already shows an empty panel; not a plan lapse.
    assert.deepEqual(panelAccess(member, null, NOW), { open: true });
  });

  it('only a lapsed team member is refused sign-in', () => {
    assert.equal(refusesSignIn({ open: true }), false);
    assert.equal(refusesSignIn({ open: false, who: 'owner', reason: 'trial' }), false);
    assert.equal(refusesSignIn({ open: false, who: 'team', reason: 'plan' }), true);
  });

  it('the member message is formal and names who can reopen the panel', () => {
    assert.match(teamLapseMessage('trial'), /işletme sahibi bir paket seçtiğinde/);
    assert.match(teamLapseMessage('plan'), /işletme sahibi paketi yenilediğinde/);
    assert.match(teamLapseMessage('plan', 'en'), /owner renews/);
  });
});

function user(overrides: Partial<OAuthUserRecord>): OAuthUserRecord {
  return {
    id: 'u1',
    email: 'jane@example.com',
    name: 'Jane',
    role: 'restaurant_owner',
    plan: 'trial',
    isActive: true,
    trialEndsAt: FUTURE,
    ...overrides,
  };
}

function oauthDeps(existing: OAuthUserRecord, owner: { plan: string; trialEndsAt: Date | null } | null) {
  return {
    verifyToken: async () => ({ sub: 's', email: existing.email, email_verified: true, name: 'Jane' }),
    findUser: async () => existing,
    createUser: async () => existing,
    signToken: async (payload: Record<string, unknown>) => `signed:${JSON.stringify(payload)}`,
    now: () => NOW,
    findWorkspaceOwnerPlan: async () => owner,
  };
}

describe('Google sign-in gate', () => {
  it('an owner whose trial ended signs in (the panel sends them to pricing)', async () => {
    const result = await handleOAuthSignIn(
      { idToken: 'good' },
      oauthDeps(user({ plan: 'trial', trialEndsAt: PAST }), null),
    );
    assert.equal(result.ok, true);
  });

  it('a team member of a lapsed workspace is refused with 402', async () => {
    const result = await handleOAuthSignIn(
      { idToken: 'good' },
      oauthDeps(user({ role: 'team_member', plan: TEAM_MEMBER_PLAN, trialEndsAt: null }), {
        plan: 'trial',
        trialEndsAt: PAST,
      }),
    );
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.status, 402);
    assert.equal(result.workspaceLapsed, true);
    assert.equal(result.trialExpired, undefined);
  });

  it('a team member of a paying workspace signs in even with an old trial row', async () => {
    const result = await handleOAuthSignIn(
      { idToken: 'good' },
      oauthDeps(user({ role: 'team_member', plan: 'trial', trialEndsAt: PAST }), {
        plan: 'monthly',
        trialEndsAt: null,
      }),
    );
    assert.equal(result.ok, true);
  });
});

describe('Token refresh gate', () => {
  async function refresh(record: OAuthUserRecord, owner: { plan: string; trialEndsAt: Date | null } | null) {
    const token = await signJwt({ userId: record.id, email: record.email, role: record.role, plan: record.plan });
    return handleTokenRefresh(
      { token },
      {
        verifyToken: verifyJwt,
        findUserById: async (id) => (id === record.id ? record : null),
        signToken: signJwt,
        now: () => NOW,
        findWorkspaceOwnerPlan: async () => owner,
      },
    );
  }

  it('an owner with an expired card period still refreshes', async () => {
    const result = await refresh(user({ plan: 'expired', trialEndsAt: null }), null);
    assert.equal(result.ok, true);
  });

  it('a team member of a workspace whose plan expired gets 402', async () => {
    const result = await refresh(
      user({ role: 'team_member', plan: TEAM_MEMBER_PLAN, trialEndsAt: null }),
      { plan: 'expired', trialEndsAt: null },
    );
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.status, 402);
    assert.equal(result.workspaceLapsed, true);
  });
});
