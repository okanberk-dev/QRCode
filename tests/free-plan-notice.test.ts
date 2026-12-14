import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FREE_PLAN_NOTICE_COOLDOWN_DAYS,
  freePlanNoticeEligible,
  freePlanPricingUrl,
  runFreePlanStartedNotice,
  type FreePlanNoticeDeps,
  type FreePlanNoticeUser,
} from '../src/lib/free-plan-notice';
import {
  FREE_PLAN_OFF_ITEMS,
  freePlanIncludedItems,
  renderFreePlanStarted,
} from '../src/lib/email/templates/free-plan-started';
import { FREE_TIER } from '../src/lib/free-tier';
import { setMailCopyDraft } from '../src/lib/email/copy-loader';

before(() => {
  // Use the inline copy; never touch the database.
  setMailCopyDraft('free-plan-started', 'tr', {});
  setMailCopyDraft('free-plan-started', 'en', {});
});

function owner(over: Partial<FreePlanNoticeUser> = {}): FreePlanNoticeUser {
  return {
    id: 'u1',
    email: 'owner@example.com',
    name: 'Ayşe',
    locale: 'tr',
    isActive: true,
    role: 'restaurant_owner',
    plan: 'free',
    deactivatedAt: null,
    scheduledDeletionAt: null,
    ...over,
  };
}

function deps(user: FreePlanNoticeUser | null, over: Partial<FreePlanNoticeDeps> = {}) {
  const calls = { sent: [] as unknown[], recorded: [] as unknown[], checked: [] as unknown[] };
  const d: FreePlanNoticeDeps = {
    loadUser: async () => user,
    alreadySent: async (p) => {
      calls.checked.push(p);
      return false;
    },
    send: async (p) => {
      calls.sent.push(p);
      return true;
    },
    recordSent: async (p) => {
      calls.recorded.push(p);
    },
    appUrl: 'https://www.buaze.com/',
    sleep: async () => {},
    ...over,
  };
  return { d, calls };
}

test('only an active restaurant owner who is on the free plan gets the notice', () => {
  assert.equal(freePlanNoticeEligible(owner()), true);
  assert.equal(freePlanNoticeEligible(null), false);
  assert.equal(freePlanNoticeEligible(owner({ isActive: false })), false);
  assert.equal(freePlanNoticeEligible(owner({ deactivatedAt: new Date() })), false);
  assert.equal(freePlanNoticeEligible(owner({ scheduledDeletionAt: new Date() })), false);
  assert.equal(freePlanNoticeEligible(owner({ role: 'team_member' })), false);
  // A payment settled in between: the owner is on a paid plan again.
  assert.equal(freePlanNoticeEligible(owner({ plan: 'monthly' })), false);
});

test('pricing link follows the owner language', () => {
  assert.equal(freePlanPricingUrl('https://www.buaze.com/', 'tr'), 'https://www.buaze.com/tr/pricing');
  assert.equal(freePlanPricingUrl('https://www.buaze.com', 'en'), 'https://www.buaze.com/en/pricing');
});

test('sends, then records the log with the reason', async () => {
  const { d, calls } = deps(owner({ locale: 'en' }));
  assert.equal(await runFreePlanStartedNotice('u1', 'plan', d), 'sent');
  assert.deepEqual(calls.checked, [{ userId: 'u1', type: 'free_plan_started', cooldownDays: FREE_PLAN_NOTICE_COOLDOWN_DAYS }]);
  assert.deepEqual(calls.sent, [
    { to: 'owner@example.com', locale: 'en', firstName: 'Ayşe', reason: 'plan', pricingUrl: 'https://www.buaze.com/en/pricing' },
  ]);
  assert.deepEqual(calls.recorded, [{ userId: 'u1', type: 'free_plan_started', metadata: { reason: 'plan' } }]);
  assert.equal(FREE_PLAN_NOTICE_COOLDOWN_DAYS, 20);
});

test('skips within the cooldown and for owners who should not get it', async () => {
  const cooled = deps(owner(), { alreadySent: async () => true });
  assert.equal(await runFreePlanStartedNotice('u1', 'trial', cooled.d), 'skipped');
  assert.equal(cooled.calls.sent.length, 0);

  const missing = deps(null);
  assert.equal(await runFreePlanStartedNotice('u1', 'trial', missing.d), 'skipped');
  assert.equal(missing.calls.sent.length, 0);

  const paid = deps(owner({ plan: 'yearly' }));
  assert.equal(await runFreePlanStartedNotice('u1', 'trial', paid.d), 'skipped');
});

test('a failed send is not recorded, and errors never escape', async () => {
  let attempts = 0;
  const failed = deps(owner(), {
    send: async () => {
      attempts += 1;
      return false;
    },
  });
  assert.equal(await runFreePlanStartedNotice('u1', 'trial', failed.d), 'failed');
  assert.equal(attempts, 2, 'one retry after a refused send');
  assert.equal(failed.calls.recorded.length, 0);

  const thrown = deps(owner(), {
    loadUser: async () => {
      throw new Error('db down');
    },
  });
  assert.equal(await runFreePlanStartedNotice('u1', 'trial', thrown.d), 'failed');
});

test('mail (tr, trial): why, what is included, what turned off, data kept, pricing button', async () => {
  const pricingUrl = 'https://www.buaze.com/tr/pricing';
  const { subject, html, text } = await renderFreePlanStarted({ firstName: 'Ayşe', reason: 'trial', pricingUrl }, 'tr');
  assert.equal(subject, 'Hesabınız ücretsiz Genel pakette devam ediyor');
  assert.ok(text.includes('Merhaba Ayşe, hesabınız Genel pakette devam ediyor'));
  assert.ok(text.includes('Deneme süreniz sona erdi.'));
  for (const item of FREE_TIER.featuresTr.slice(1)) assert.ok(text.includes(`• ${item}`), item);
  // Every business the owner had stays open (2026-12-14): no "1 işletme dahil" cut in the mail.
  assert.ok(text.includes('• İşletmeleriniz açık kalır (yeni işletme eklemek ücretlidir)'));
  assert.ok(!text.includes('• 1 işletme dahil'));
  for (const item of FREE_PLAN_OFF_ITEMS.tr) assert.ok(text.includes(`• ${item}`), item);
  assert.ok(text.includes('menünüz müşterilere artık gösterilmiyor'));
  assert.ok(text.includes('yalnız Google yorum sayfası'));
  assert.ok(text.includes('Verileriniz silinmez'));
  assert.ok(text.includes(`Modülleri ve fiyatları gör: ${pricingUrl}`));
  assert.ok(html.includes(pricingUrl));
  assert.ok(!/indirim|discount|son şans|hemen|acele/i.test(text));
});

test('mail (en, plan, no name): paid period reason and no leftover token', async () => {
  const { subject, text } = await renderFreePlanStarted(
    { firstName: null, reason: 'plan', pricingUrl: 'https://www.buaze.com/en/pricing' },
    'en',
  );
  assert.equal(subject, 'Your account continues on the free General plan');
  assert.ok(text.includes('Your account continues on the General plan'));
  assert.ok(!text.includes('${firstName}'));
  assert.ok(text.includes('Your paid period has ended.'));
  assert.deepEqual(freePlanIncludedItems('en'), ['Your businesses stay open (adding a new one is paid)', ...FREE_TIER.featuresEn.slice(1)]);
  assert.ok(text.includes('Your data is not deleted.'));
});
