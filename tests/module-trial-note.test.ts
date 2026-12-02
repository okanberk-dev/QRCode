import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  lockedBuyRoute,
  trialNoteContent,
  wantsLockedBuyRoute,
} from '../src/components/dashboard/plan/module-notes';
import type { ModuleOverview, ModuleOverviewRow } from '../src/lib/module-overview';

function row(over: Partial<ModuleOverviewRow> = {}): ModuleOverviewRow {
  return {
    key: 'loyalty',
    name: 'Sadakat kartı',
    description: 'Damga ya da puan kartı.',
    pageHref: '/tr/dashboard/loyalty',
    status: 'trial',
    monthlyTry: 299,
    yearlyTry: 2990,
    monthlyUsd: 6,
    priceLabel: '₺299/ay',
    includedIn: ['Büyüme', 'Zincir'],
    note: 'Deneme bitince Büyüme paketinde ya da Başlangıç paketine aylık ₺299 ile eklenerek kullanılır.',
    cta: { label: 'Başlangıç + Sadakat kartı · ₺798/ay', href: '/api/billing/paynkolay/checkout?planId=p1&modules=loyalty', kind: 'buy' },
    ...over,
  };
}

function overview(over: Partial<ModuleOverview> = {}, rows: ModuleOverviewRow[] = [row()]): ModuleOverview {
  return { role: 'owner', isTrial: true, trialDaysLeft: 9, planName: null, rows, ...over };
}

test('trial note: owner sees the note, the module list and the buy link', () => {
  const c = trialNoteContent(overview(), 'loyalty', 'tr');
  assert.ok(c);
  assert.equal(
    c.text,
    'Sadakat kartı deneme süresince açık. Deneme bitince Büyüme paketinde ya da Başlangıç paketine aylık ₺299 ile eklenerek kullanılır.',
  );
  assert.equal(c.modulesHref, '/tr/dashboard/modules');
  assert.equal(c.modulesLabel, 'Modülleri görün');
  assert.deepEqual(c.buy, { label: 'Başlangıç + Sadakat kartı · ₺798/ay', href: '/api/billing/paynkolay/checkout?planId=p1&modules=loyalty' });
});

test('trial note: English wording and module link', () => {
  const c = trialNoteContent(
    overview({}, [row({ name: 'Loyalty card', note: 'After the trial it comes with Growth, or $6/mo on Starter.' })]),
    'loyalty',
    'en',
  );
  assert.ok(c);
  assert.equal(c.text, 'Loyalty card: included in your free trial. After the trial it comes with Growth, or $6/mo on Starter.');
  assert.equal(c.modulesHref, '/en/dashboard/modules');
  assert.equal(c.modulesLabel, 'See modules');
});

test('trial note: team members get the note without the buy link; viewers get nothing', () => {
  const team = trialNoteContent(overview({ role: 'team' }, [row({ cta: null })]), 'loyalty', 'tr');
  assert.ok(team);
  assert.equal(team.buy, null);
  // Even if a cta slipped through, only the owner can pay.
  const teamWithCta = trialNoteContent(overview({ role: 'team' }), 'loyalty', 'tr');
  assert.equal(teamWithCta?.buy, null);
  assert.equal(trialNoteContent(overview({ role: 'viewer' }), 'loyalty', 'tr'), null);
});

test('trial note: nothing outside the trial, for other statuses, missing rows or no data', () => {
  assert.equal(trialNoteContent(undefined, 'loyalty', 'tr'), null);
  assert.equal(trialNoteContent(overview({ isTrial: false }), 'loyalty', 'tr'), null);
  for (const status of ['included', 'addon', 'available', 'locked', 'not_sold', 'access_gated'] as const) {
    assert.equal(trialNoteContent(overview({}, [row({ status })]), 'loyalty', 'tr'), null, status);
  }
  assert.equal(trialNoteContent(overview(), 'surveys', 'tr'), null);
});

test('trial note: falls back to a price sentence when the server sends no note', () => {
  const withPrice = trialNoteContent(overview({}, [row({ note: null })]), 'loyalty', 'tr');
  assert.equal(withPrice?.text, 'Sadakat kartı deneme süresince açık. Deneme bitince ücretlidir: bir paketin içinde ya da ek modül olarak ₺299/ay.');
  const noPrice = trialNoteContent(overview({}, [row({ note: '  ', priceLabel: null })]), 'loyalty', 'en');
  assert.equal(noPrice?.text, 'Sadakat kartı: included in your free trial. After the trial it comes with a paid plan.');
});

test('trial note: a non-buy or empty cta is not shown as a buy link', () => {
  for (const kind of ['plans', 'contact', 'manage'] as const) {
    const c = trialNoteContent(overview({}, [row({ cta: { label: 'Paketler', href: '/tr/pricing', kind } })]), 'loyalty', 'tr');
    assert.equal(c?.buy, null, kind);
  }
  const empty = trialNoteContent(overview({}, [row({ cta: { label: 'Al', href: '', kind: 'buy' } })]), 'loyalty', 'tr');
  assert.equal(empty?.buy, null);
});

test('locked buy route: only owners without an active package (upgrade / contact locks)', () => {
  assert.equal(wantsLockedBuyRoute({ lockKind: 'upgrade', isTrial: false, planStatus: null }), true);
  assert.equal(wantsLockedBuyRoute({ lockKind: 'upgrade', isTrial: false, planStatus: 'expired' }), true);
  assert.equal(wantsLockedBuyRoute({ lockKind: 'contact', isTrial: false, planStatus: 'past_due' }), true);
  assert.equal(wantsLockedBuyRoute({ lockKind: 'upgrade', isTrial: true, planStatus: null }), true);
  // An active package (card or manual) keeps its answer.
  assert.equal(wantsLockedBuyRoute({ lockKind: 'upgrade', isTrial: false, planStatus: 'active' }), false);
  assert.equal(wantsLockedBuyRoute({ lockKind: 'contact', isTrial: false, planStatus: 'active' }), false);
  // Card owners' add-on path, team members, viewers.
  for (const lockKind of ['add_module', 'ask_owner', 'hidden', 'none']) {
    assert.equal(wantsLockedBuyRoute({ lockKind, isTrial: false, planStatus: null }), false, lockKind);
  }
});

test('locked buy route: takes the overview buy cta for that module', () => {
  const ov = overview({ isTrial: false }, [row({ status: 'locked' })]);
  const cta = lockedBuyRoute({ module: 'loyalty', lockKind: 'upgrade', isTrial: false, planStatus: 'expired', overview: ov });
  assert.deepEqual(cta, {
    label: 'Başlangıç + Sadakat kartı · ₺798/ay',
    href: '/api/billing/paynkolay/checkout?planId=p1&modules=loyalty',
    kind: 'buy',
  });
  // Another module's row does not count.
  assert.equal(
    lockedBuyRoute({ module: 'surveys', lockKind: 'upgrade', isTrial: false, planStatus: null, overview: ov }),
    null,
  );
});

test('locked buy route: null without data, for non-owners, non-buy ctas and paid or unsold rows', () => {
  const base = { module: 'loyalty', lockKind: 'upgrade', isTrial: false, planStatus: null } as const;
  assert.equal(lockedBuyRoute({ ...base, overview: undefined }), null);
  assert.equal(lockedBuyRoute({ ...base, overview: overview({ role: 'team' }, [row({ status: 'locked' })]) }), null);
  assert.equal(
    lockedBuyRoute({ ...base, overview: overview({}, [row({ status: 'locked', cta: { label: 'Paketler', href: '/x', kind: 'plans' } })]) }),
    null,
  );
  for (const status of ['included', 'addon', 'not_sold'] as const) {
    assert.equal(lockedBuyRoute({ ...base, overview: overview({}, [row({ status })]) }), null, status);
  }
  assert.equal(
    lockedBuyRoute({ ...base, planStatus: 'active', overview: overview({}, [row({ status: 'locked' })]) }),
    null,
  );
});
