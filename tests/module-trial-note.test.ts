import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trialNoteContent } from '../src/components/dashboard/plan/module-notes';
import type { ModuleOverview, ModuleOverviewRow } from '../src/lib/module-overview';

function row(over: Partial<ModuleOverviewRow> = {}): ModuleOverviewRow {
  return {
    key: 'loyalty',
    name: 'Sadakat kartı',
    description: 'Damga ya da puan kartı.',
    pageHref: '/tr/dashboard/loyalty',
    status: 'trial',
    priceLabel: null,
    includedIn: ['Premium'],
    everyPlan: false,
    note: 'Deneme bitince Premium paketinde açık kalır.',
    cta: null,
    ...over,
  };
}

function overview(over: Partial<ModuleOverview> = {}, rows: ModuleOverviewRow[] = [row()]): ModuleOverview {
  return { role: 'owner', account: 'trial', isTrial: true, trialDaysLeft: 9, planName: null, planManagesModules: false, rows, basket: null, ...over };
}

test('trial note: owner sees the note and the module list, never a buy link', () => {
  const c = trialNoteContent(overview(), 'loyalty', 'tr');
  assert.ok(c);
  assert.equal(c.text, 'Sadakat kartı deneme süresince açık. Deneme bitince Premium paketinde açık kalır.');
  assert.equal(c.modulesHref, '/tr/dashboard/modules');
  assert.equal(c.modulesLabel, 'Paketleri gör');
});

test('trial note: English wording and module link', () => {
  const c = trialNoteContent(
    overview({}, [row({ name: 'Loyalty card', note: 'After the trial it stays on in the Premium plan.' })]),
    'loyalty',
    'en',
  );
  assert.ok(c);
  assert.equal(c.text, 'Loyalty card: included in your free trial. After the trial it stays on in the Premium plan.');
  assert.equal(c.modulesHref, '/en/dashboard/modules');
  assert.equal(c.modulesLabel, 'See plans');
});

test('trial note: team members get the note; viewers get nothing', () => {
  const team = trialNoteContent(overview({ role: 'team' }, [row()]), 'loyalty', 'tr');
  assert.ok(team);
  assert.equal(team.modulesHref, '/tr/dashboard/modules');
  assert.equal(trialNoteContent(overview({ role: 'viewer' }), 'loyalty', 'tr'), null);
});

test('trial note: nothing outside the trial, for other statuses, missing rows or no data', () => {
  assert.equal(trialNoteContent(undefined, 'loyalty', 'tr'), null);
  assert.equal(trialNoteContent(overview({ isTrial: false }), 'loyalty', 'tr'), null);
  for (const status of ['included', 'addon', 'locked', 'not_sold', 'access_gated'] as const) {
    assert.equal(trialNoteContent(overview({}, [row({ status })]), 'loyalty', 'tr'), null, status);
  }
  assert.equal(trialNoteContent(overview(), 'surveys', 'tr'), null);
});

test('trial note: nothing without a note from the server', () => {
  assert.equal(trialNoteContent(overview({}, [row({ note: null })]), 'loyalty', 'tr'), null);
});

test('trial note: a package paid during the trial uses the row note without repeating the trial', () => {
  const c = trialNoteContent(
    overview({ planName: 'Standart' }, [row({ note: 'Deneme sonuna kadar açık; sonra Premium paketinde var.' })]),
    'loyalty',
    'tr',
  );
  assert.equal(c?.text, 'Sadakat kartı deneme sonuna kadar açık; sonra Premium paketinde var.');
  const en = trialNoteContent(
    overview({ planName: 'Standard' }, [row({ name: 'Loyalty card', note: 'On until the trial ends; after that it is included in the Premium plan.' })]),
    'loyalty',
    'en',
  );
  assert.equal(en?.text, 'Loyalty card: on until the trial ends; after that it is included in the Premium plan.');
});
