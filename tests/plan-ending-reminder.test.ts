import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  daysLeftUntil,
  planEndingLogType,
  planEndingReminderDue,
  planEndingRenewUrl,
  reminderAlreadySent,
} from '../src/lib/plan-ending-rules';
import { planEndingDaysLabel, renderPlanEndingReminder } from '../src/lib/email/templates/plan-ending-reminder';
import { afterLapseSentence } from '../src/lib/free-tier';
import { setMailCopyDraft } from '../src/lib/email/copy-loader';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NOW = new Date('2026-12-01T08:30:00Z');
const at = (ms: number) => new Date(NOW.getTime() + ms);

before(() => {
  // Use the inline copy; never touch the database.
  setMailCopyDraft('plan-ending-reminder', 'tr', {});
  setMailCopyDraft('plan-ending-reminder', 'en', {});
});

test('no reminder after the end or more than 7 days before it', () => {
  assert.equal(planEndingReminderDue(at(-HOUR), NOW), null);
  assert.equal(planEndingReminderDue(NOW, NOW), null);
  assert.equal(planEndingReminderDue(at(7 * DAY + 1), NOW), null);
  assert.equal(planEndingReminderDue(at(30 * DAY), NOW), null);
});

test('7d reminder when the end is 2-7 days away, 1d in the last 2 days', () => {
  assert.equal(planEndingReminderDue(at(7 * DAY), NOW), '7d');
  assert.equal(planEndingReminderDue(at(3 * DAY), NOW), '7d');
  assert.equal(planEndingReminderDue(at(2 * DAY + 1), NOW), '7d');
  assert.equal(planEndingReminderDue(at(2 * DAY), NOW), '1d');
  assert.equal(planEndingReminderDue(at(20 * HOUR), NOW), '1d');
  assert.equal(planEndingReminderDue(at(1), NOW), '1d');
});

test('log types are distinct per reminder', () => {
  assert.equal(planEndingLogType('7d'), 'plan_ending_7d');
  assert.equal(planEndingLogType('1d'), 'plan_ending_1d');
});

test('days left are rounded up and never below one', () => {
  assert.equal(daysLeftUntil(at(7 * DAY), NOW), 7);
  assert.equal(daysLeftUntil(at(6 * DAY + HOUR), NOW), 7);
  assert.equal(daysLeftUntil(at(30 * HOUR), NOW), 2);
  assert.equal(daysLeftUntil(at(2 * HOUR), NOW), 1);
  assert.equal(daysLeftUntil(at(-HOUR), NOW), 1);
});

test('a reminder counts as sent only for the same type and the same period end', () => {
  const end = at(5 * DAY);
  const logs = [
    { type: 'plan_ending_7d', metadata: { periodEnd: end.toISOString() } },
    { type: 'plan_ending_1d', metadata: { periodEnd: at(-25 * DAY).toISOString() } },
    { type: 'plan_ending_1d', metadata: null },
  ];
  assert.equal(reminderAlreadySent(logs, 'plan_ending_7d', end), true);
  // The same reminder for the next period is still due.
  assert.equal(reminderAlreadySent(logs, 'plan_ending_7d', at(35 * DAY)), false);
  assert.equal(reminderAlreadySent(logs, 'plan_ending_1d', end), false);
  assert.equal(reminderAlreadySent([], 'plan_ending_1d', end), false);
});

test('renew link: checkout for the same plan, cycle and extra businesses', () => {
  const url = planEndingRenewUrl({
    appUrl: 'https://www.buaze.com/',
    locale: 'tr',
    planId: 'plan_123',
    cycle: 'yearly',
    extraBusinesses: 2,
    purchasable: true,
  });
  assert.equal(url, 'https://www.buaze.com/api/billing/paynkolay/checkout?planId=plan_123&cycle=yearly&locale=tr&extra=2');
  const noExtra = planEndingRenewUrl({
    appUrl: 'https://www.buaze.com',
    locale: 'en',
    planId: 'plan_123',
    cycle: 'monthly',
    extraBusinesses: 0,
    purchasable: true,
  });
  assert.equal(noExtra, 'https://www.buaze.com/api/billing/paynkolay/checkout?planId=plan_123&cycle=monthly&locale=en');
});

test('renew link: a plan that can no longer be bought by card opens the pricing page', () => {
  const url = planEndingRenewUrl({
    appUrl: 'https://www.buaze.com',
    locale: 'tr',
    planId: 'plan_123',
    cycle: 'monthly',
    extraBusinesses: 3,
    purchasable: false,
  });
  assert.equal(url, 'https://www.buaze.com/tr/pricing');
});

test('days label', () => {
  assert.equal(planEndingDaysLabel(3, 'tr'), '3 gün');
  assert.equal(planEndingDaysLabel(1, 'en'), '1 day');
  assert.equal(planEndingDaysLabel(5, 'en'), '5 days');
});

test('mail names the plan, the end date, the renew link and what happens without payment', async () => {
  const renewUrl = 'https://www.buaze.com/api/billing/paynkolay/checkout?planId=p1&cycle=monthly&locale=tr&extra=1';
  const { subject, html, text } = await renderPlanEndingReminder(
    {
      firstName: 'Ayşe',
      planName: 'Büyüme',
      periodEnd: new Date('2026-12-08T09:30:00Z'),
      daysLeft: 7,
      cycle: 'monthly',
      renewUrl,
      businessCount: 1,
      variant: '7d',
    },
    'tr',
  );
  assert.equal(subject, 'Paket süreniz doluyor: 7 gün kaldı');
  assert.match(text, /Merhaba Ayşe, paketinizin bitmesine 7 gün kaldı/);
  assert.match(text, /Büyüme paketinizin süresi 8 Aralık 2026 12:30 tarihinde doluyor/);
  assert.ok(text.includes('Otomatik çekim yapılmaz; süreyi uzatmak için ödeme sayfasında kartınızla ödersiniz.'));
  assert.ok(text.includes(afterLapseSentence(1, 'tr')));
  assert.ok(text.includes(`Süreyi uzat: ${renewUrl}`));
  assert.ok(html.includes(renewUrl.replace(/&/g, '&amp;')));
  assert.ok(!/indirim|discount/i.test(text));
});

test('last-call mail in English for an owner with several businesses, without a name', async () => {
  const { subject, text } = await renderPlanEndingReminder(
    {
      firstName: null,
      planName: 'Scale',
      periodEnd: new Date('2026-12-02T21:00:00Z'),
      daysLeft: 1,
      cycle: 'yearly',
      renewUrl: 'https://www.buaze.com/en/pricing',
      businessCount: 4,
      variant: '1d',
    },
    'en',
  );
  assert.equal(subject, 'Your plan ends in 1 day');
  assert.match(text, /^YOUR PLAN ENDS SOON/);
  assert.ok(text.includes('Your plan ends in 1 day'));
  assert.ok(!text.includes('${firstName}'));
  assert.ok(text.includes(afterLapseSentence(4, 'en')));
  assert.ok(text.includes('Billing period: Yearly'));
});
