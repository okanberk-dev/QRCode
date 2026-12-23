import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AUDIT_SECTORS } from '../src/lib/audits/types';
import { findSuggestion, questionFromSuggestion, suggestedGroups } from '../src/lib/audits/suggested-items';
import { validateBuilder } from '../src/components/audits/builder-state';
import { containsProfanity } from '../src/lib/profanity';

const KINDS = ['checklist', 'quiz'] as const;
const all = AUDIT_SECTORS.flatMap((sector) => KINDS.map((kind) => ({ sector, kind, groups: suggestedGroups(sector, kind) })));

test('every sector offers ready items for a checklist and a quiz, in both languages', () => {
  for (const { sector, kind, groups } of all) {
    const where = `${sector}/${kind}`;
    assert.ok(groups.length >= 2, where);
    const ids = groups.flatMap((g) => g.items.map((i) => i.id));
    assert.equal(new Set(ids).size, ids.length, `${where}: ids repeat`);
    const prompts = groups.flatMap((g) => g.items.map((i) => i.text.tr));
    assert.equal(new Set(prompts).size, prompts.length, `${where}: an item appears twice`);
    for (const g of groups) {
      assert.ok(g.items.length >= 3, `${where}/${g.id}`);
      for (const item of g.items) {
        for (const lang of ['tr', 'en'] as const) {
          assert.ok(item.text[lang].length > 3 && item.text[lang].length <= 90, `${item.id} ${lang}`);
          assert.equal(containsProfanity(item.text[lang]), false, item.id);
        }
        assert.notEqual(item.text.tr, item.text.en, item.id);
      }
    }
  }
});

test('ready items never ask staff to collect stars, and never offer a reward', () => {
  for (const { groups } of all) {
    for (const item of groups.flatMap((g) => g.items)) {
      const words = `${item.text.tr} ${item.text.en}`.toLowerCase();
      assert.doesNotMatch(words, /yıldız|google|5 star|yorum yap|review/, item.id);
    }
  }
});

test('a checklist holds no question with a right option, a quiz item always has one', () => {
  for (const { kind, groups } of all) {
    for (const item of groups.flatMap((g) => g.items)) {
      if (kind === 'checklist') assert.notEqual(item.type, 'single', item.id);
      else {
        assert.equal(item.type, 'single', item.id);
        assert.equal(item.options?.length, 3, item.id);
        assert.ok(item.options?.[item.correct ?? -1], item.id);
      }
    }
  }
});

test('the right answer of a quiz is not always the first option', () => {
  for (const { sector, kind, groups } of all) {
    if (kind !== 'quiz') continue;
    const places = new Set(groups.flatMap((g) => g.items.map((i) => i.correct)));
    assert.ok(places.size > 1, sector);
  }
});

test('an added item is an ordinary question the wizard accepts', () => {
  for (const { sector, kind, groups } of all) {
    for (const lang of ['tr', 'en'] as const) {
      const questions = groups.flatMap((g) => g.items).map((item, i) => questionFromSuggestion(item, lang, (i + 1) * 10));
      const checked = validateBuilder({
        uiLocale: 'tr',
        kind,
        title: 'Deneme',
        questions,
        auditLocale: lang,
        passingScoreInput: '',
        hasScorable: true,
        scoringMode: 'percentage',
      });
      assert.equal(checked.ok, true);
      assert.deepEqual(checked.questionErrors, {}, `${sector}/${kind}/${lang}`);
    }
  }
});

test('an item is recognised in the list whichever language it was added in', () => {
  const item = suggestedGroups('food', 'checklist')[0].items[0];
  for (const lang of ['tr', 'en'] as const) {
    const q = questionFromSuggestion(item, lang, 10);
    assert.equal(findSuggestion(item, [q])?.clientKey, q.clientKey);
  }
  assert.equal(findSuggestion(item, [{ prompt: 'Başka bir madde' }]), null);
});
