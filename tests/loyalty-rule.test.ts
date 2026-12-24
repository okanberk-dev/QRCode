// The card's rule as the owner reads it (CLAUDE.md §60).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOYALTY_TEMPLATES } from '../src/lib/loyalty';
import {
  cooldownLabel,
  expiryLabel,
  programProblems,
  ruleComplete,
  ruleHeadline,
  ruleSentence,
  tiersLabel,
  welcomeLabel,
} from '../src/lib/loyalty-rule';

const stamps = { kind: 'stamps', pointsPerVisit: 0, pointsPerSpend: 0, spendStep: 0 };

test('stamp card: the rule can be read out as one sentence', () => {
  const rewards = [
    { title: 'Bir dilim cheesecake', cost: 10 },
    { title: 'Ücretsiz filtre kahve', cost: 6 },
    { title: 'Eski ödül', cost: 3, isActive: false },
    { title: ' ', cost: 4 },
  ];
  assert.equal(ruleSentence({ ...stamps, rewards }, 'tr'), 'Her ziyarete 1 damga. 6 damgaya ücretsiz filtre kahve, 10 damgaya bir dilim cheesecake.');
  assert.equal(
    ruleSentence({ ...stamps, rewards: [{ title: 'Free coffee', cost: 1 }, { title: 'Cake', cost: 9 }] }, 'en'),
    '1 stamp for every visit. Free coffee for 1 stamp, Cake for 9 stamps.',
  );
});

test('points card: only the rules that are used are said', () => {
  const rewards = [{ title: 'Türk kahvesi', cost: 1500 }];
  const both = { kind: 'points', pointsPerVisit: 20, pointsPerSpend: 1, spendStep: 10, rewards };
  assert.equal(ruleSentence(both, 'tr'), 'Her ziyarete 20 puan, her 10 TL harcamaya 1 puan. 1.500 puana Türk kahvesi.');
  assert.equal(ruleSentence({ ...both, pointsPerVisit: 0 }, 'tr'), 'Her 10 TL harcamaya 1 puan. 1.500 puana Türk kahvesi.');
  assert.equal(ruleSentence({ ...both, spendStep: 0, rewards: [] }, 'en'), '20 points for every visit.');
  assert.equal(ruleSentence({ ...both, pointsPerVisit: 0, spendStep: 0, rewards: [] }, 'tr'), '');
});

test('folded settings show their value in words', () => {
  assert.equal(cooldownLabel(0, 'tr'), 'Bekleme yok');
  assert.equal(cooldownLabel(30, 'tr'), '30 dakika');
  assert.equal(cooldownLabel(1440, 'en'), '24 hours');
  assert.equal(expiryLabel(null, 'tr'), 'Süresiz');
  assert.equal(expiryLabel(180, 'tr'), '180 gün');
  assert.equal(expiryLabel(365, 'tr'), '1 yıl');
  assert.equal(expiryLabel(730, 'en'), '2 years');
  assert.equal(welcomeLabel('stamps', 0, 'tr'), 'Yok');
  assert.equal(welcomeLabel('points', 50, 'tr'), '50 puan');
  assert.equal(tiersLabel([{ name: 'Gümüş' }, { name: ' ' }, { name: 'Altın' }], 'tr'), 'Gümüş, Altın');
  assert.equal(tiersLabel([], 'en'), 'None');
});

test('what is missing is named at its own field', () => {
  const empty = programProblems({ ...stamps, kind: 'points', name: ' ', rewards: [{ title: '', cost: 5 }, { title: 'Çay', cost: 3, isActive: false }] }, 'tr');
  assert.equal(empty.name, 'Kartın adını yazın.');
  assert.equal(empty.earn, 'Ziyarete ya da harcamaya puan yazın.');
  assert.deepEqual(empty.rewards, { 0: 'Ödülün adını yazın.' });
  assert.equal(empty.noReward, undefined);
  assert.equal(ruleComplete(empty), false);
  const closed = programProblems({ ...stamps, name: 'Kart', rewards: [{ title: 'Çay', cost: 3, isActive: false }] }, 'tr');
  assert.equal(closed.noReward, 'En az bir ödül açık olmalı.');
});

test('every ready card is complete and has a sentence', () => {
  for (const t of LOYALTY_TEMPLATES) {
    for (const locale of ['tr', 'en'] as const) {
      const draft = { ...t, name: t.name[locale], rewards: t.rewards.map((r) => ({ title: r.title[locale], cost: r.cost })) };
      assert.ok(ruleComplete(programProblems(draft, locale)), `${t.key} ${locale}`);
      assert.match(ruleSentence(draft, locale), /^\S.*\. \S.*\.$/, `${t.key} ${locale}`);
    }
  }
});

test('as a heading the number stays on the line of its unit', () => {
  const text = ruleHeadline({ kind: 'stamps', pointsPerVisit: 0, pointsPerSpend: 0, spendStep: 0, rewards: [{ title: 'Ücretsiz kahve', cost: 6 }] }, 'tr');
  assert.equal(text, 'Her ziyarete 1\u00a0damga. 6\u00a0damgaya ücretsiz kahve.');
});
