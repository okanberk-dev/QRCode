import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joinLine } from '../src/lib/loyalty';
import { cardMoment, momentWords, type CardReading } from '../src/lib/loyalty-moment';

const REWARDS = [
  { title: 'Ücretsiz filtre kahve', cost: 6 },
  { title: 'Bir dilim cheesecake', cost: 10 },
];
const at = (balance: number, id: string, type: string, rewardTitle: string | null = null): CardReading => ({ balance, lastEvent: { id, type, rewardTitle } });

test('nothing happened: the same event, a lapse, a correction downwards', () => {
  const before = at(3, 'a', 'earn');
  assert.equal(cardMoment(before, at(3, 'a', 'earn'), REWARDS), null);
  assert.equal(cardMoment(before, at(0, 'b', 'expire'), REWARDS), null);
  assert.equal(cardMoment(before, at(2, 'b', 'adjust'), REWARDS), null);
  assert.equal(cardMoment({ balance: 0, lastEvent: null }, { balance: 0, lastEvent: null }, REWARDS), null);
});

test('stamps count from the last reading, also when two came at once', () => {
  assert.deepEqual(cardMoment(at(3, 'a', 'earn'), at(5, 'c', 'earn'), REWARDS), { kind: 'earn', from: 3, gained: 2, rewardReady: false });
  assert.deepEqual(cardMoment(at(3, 'a', 'earn'), at(4, 'b', 'adjust'), REWARDS), { kind: 'earn', from: 3, gained: 1, rewardReady: false });
});

test('a reward becomes ready once, not again on the next stamp', () => {
  const ready = cardMoment(at(5, 'a', 'earn'), at(6, 'b', 'earn'), REWARDS);
  assert.ok(ready?.kind === 'earn' && ready.rewardReady);
  const after = cardMoment(at(6, 'b', 'earn'), at(7, 'c', 'earn'), REWARDS);
  assert.ok(after?.kind === 'earn' && !after.rewardReady);
  const second = cardMoment(at(9, 'c', 'earn'), at(10, 'd', 'earn'), REWARDS);
  assert.ok(second?.kind === 'earn' && second.rewardReady);
});

test('words of a stamp and of a ready reward', () => {
  assert.deepEqual(momentWords({ kind: 'earn', from: 3, gained: 1, rewardReady: false }, 'stamps', 'cup', 'tr'), { title: '1 damga eklendi', confetti: false });
  assert.equal(momentWords({ kind: 'earn', from: 3, gained: 2, rewardReady: false }, 'stamps', 'cup', 'en').title, '2 stamps added');
  assert.deepEqual(momentWords({ kind: 'earn', from: 5, gained: 1, rewardReady: true }, 'stamps', 'cup', 'tr'), {
    title: 'Ödülünüz hazır',
    body: 'Kasada isteyin',
    confetti: true,
  });
});

test('a used reward starts the next card; points have no next card', () => {
  const empty = cardMoment(at(6, 'a', 'earn'), at(0, 'b', 'redeem', 'Ücretsiz filtre kahve'), REWARDS);
  assert.deepEqual(momentWords(empty!, 'stamps', 'cup', 'tr'), { title: 'Afiyet olsun!', body: 'Yeni kartınız başladı', confetti: true });
  assert.equal(momentWords({ kind: 'redeem', left: 1 }, 'stamps', 'cup', 'tr').body, 'Yeni kartınız 1 damgayla başladı');
  assert.equal(momentWords({ kind: 'redeem', left: 60 }, 'points', 'tick', 'tr').body, '60 puanınız kaldı');
});

test('a haircut is not a meal', () => {
  assert.equal(momentWords({ kind: 'redeem', left: 0 }, 'stamps', 'scissors', 'tr').title, 'Sıhhatler olsun!');
  assert.equal(momentWords({ kind: 'redeem', left: 0 }, 'stamps', 'paw', 'tr').title, 'Güle güle kullanın!');
});

test('a birthday names the gift', () => {
  const m = cardMoment(at(3, 'a', 'earn'), at(3, 'b', 'birthday', 'Bir dilim pasta'), REWARDS);
  assert.deepEqual(momentWords(m!, 'stamps', 'cup', 'tr'), { title: 'İyi ki doğdunuz!', body: 'Bir dilim pasta', confetti: true });
});

test('join line: the first reward and the gift for joining', () => {
  assert.equal(joinLine({ kind: 'stamps', welcomeBonus: 0, rewards: REWARDS }, 'tr'), '6 damgaya ücretsiz filtre kahve');
  assert.equal(joinLine({ kind: 'stamps', welcomeBonus: 1, rewards: REWARDS }, 'tr'), '6 damgaya ücretsiz filtre kahve. İlk damganız bizden.');
  assert.equal(joinLine({ kind: 'points', welcomeBonus: 50, rewards: [{ title: 'Tatlı ikramı', cost: 1250 }] }, 'tr'), '1.250 puana Tatlı ikramı. İlk 50 puanınız bizden.');
  assert.equal(joinLine({ kind: 'stamps', welcomeBonus: 2, rewards: [{ title: 'Free coffee', cost: 9 }] }, 'en'), 'Free coffee for 9 stamps. Your first 2 stamps are on us.');
  assert.equal(joinLine({ kind: 'stamps', welcomeBonus: 1, rewards: [] }, 'tr'), null);
});
