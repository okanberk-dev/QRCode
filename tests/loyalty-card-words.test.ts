// What a loyalty card says and shows (CLAUDE.md §60, §61): the one status
// sentence, history lines, the order of the wallet, stamp shapes, colours.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  cardStatus,
  groupWallet,
  historyWords,
  LOYALTY_STAMP_SHAPES,
  LOYALTY_TEMPLATES,
  readStampShape,
  STAMP_SHAPE_LABELS,
} from '../src/lib/loyalty';
import { cardColors, contrast } from '../src/components/loyalty/portal-colors';

const now = new Date('2026-12-24T10:00:00Z');
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString();
const coffee = [{ title: 'Ücretsiz filtre kahve', cost: 10 }];
const say = (
  balance: number,
  over: Partial<{ kind: 'stamps' | 'points'; expiryDays: number | null; rewards: Array<{ title: string; cost: number }>; lastVisitAt: string | null }> = {},
  locale: 'tr' | 'en' = 'tr',
) =>
  cardStatus(
    { kind: over.kind ?? 'stamps', expiryDays: over.expiryDays ?? null, rewards: over.rewards ?? coffee },
    { balance, lastVisitAt: over.lastVisitAt ?? daysAgo(1), createdAt: daysAgo(400) },
    now,
    locale,
  ).text;

describe('cardStatus', () => {
  it('names the smaller number: collected up to half of the card, missing after it', () => {
    assert.equal(say(3), '3 damganız oldu');
    assert.equal(say(5), '5 damganız oldu');
    assert.equal(say(6), '4 damga kaldı');
    assert.equal(say(9), 'Bir ziyaret daha: ücretsiz filtre kahve');
    assert.equal(say(0), '10 damga: Ücretsiz filtre kahve');
  });

  it('keeps a name the owner wrote with a capital', () => {
    assert.equal(say(9, { rewards: [{ title: 'Türk kahvesi', cost: 10 }] }), 'Bir ziyaret daha: Türk kahvesi');
  });

  it('a ready reward comes first, the one reached last', () => {
    const two = [...coffee, { title: 'Bir dilim cheesecake', cost: 6 }];
    assert.equal(say(7, { rewards: two }), 'Bir dilim cheesecake hazır');
    assert.equal(say(10, { rewards: two, expiryDays: 90, lastVisitAt: daysAgo(85) }), 'Ücretsiz filtre kahve hazır');
  });

  it('speaks about lapsing only in the last 30 days', () => {
    assert.equal(say(6, { expiryDays: 90, lastVisitAt: daysAgo(59) }), '4 damga kaldı');
    assert.equal(say(6, { expiryDays: 90, lastVisitAt: daysAgo(78) }), 'Damgalarınız için 12 gün kaldı');
    assert.equal(say(6, { expiryDays: 90, lastVisitAt: daysAgo(89.5) }), 'Damgalarınız için son gün');
    assert.equal(say(60, { kind: 'points', expiryDays: 90, lastVisitAt: daysAgo(80), rewards: [{ title: 'Tatlı', cost: 100 }] }), 'Puanlarınız için 10 gün kaldı');
  });

  it('points never promise "one more visit": a visit has no fixed worth', () => {
    const cake = [{ title: 'Tatlı', cost: 200 }];
    assert.equal(say(199, { kind: 'points', rewards: cake }), '1 puan kaldı');
    assert.equal(say(80, { kind: 'points', rewards: cake }), '80 puanınız oldu');
  });

  it('English', () => {
    const free = [{ title: 'Free coffee', cost: 10 }];
    assert.equal(say(1, { rewards: free }, 'en'), 'You have 1 stamp');
    assert.equal(say(8, { rewards: free }, 'en'), '2 stamps to go');
    assert.equal(say(9, { rewards: free }, 'en'), 'One more visit: free coffee');
    assert.equal(say(10, { rewards: free }, 'en'), 'Free coffee is ready');
    assert.equal(say(6, { rewards: free, expiryDays: 90, lastVisitAt: daysAgo(78) }, 'en'), '12 days left for your stamps');
  });
});

describe('historyWords', () => {
  it('a used reward is something the customer got, never a minus', () => {
    assert.deepEqual(historyWords({ type: 'redeem', amount: -6, rewardTitle: 'Ücretsiz filtre kahve' }, 'stamps', 'tr'), {
      text: 'Ücretsiz filtre kahve aldınız',
      chip: { tone: 'used', text: 'Kullanıldı' },
    });
  });

  it('visits, corrections and lapsed balances', () => {
    assert.deepEqual(historyWords({ type: 'earn', amount: 2 }, 'stamps', 'tr'), { text: 'Ziyaret', chip: { tone: 'plus', text: '+2' } });
    assert.deepEqual(historyWords({ type: 'adjust', amount: -1 }, 'stamps', 'tr'), { text: 'Düzeltme', chip: { tone: 'minus', text: '−1' } });
    assert.deepEqual(historyWords({ type: 'expire', amount: -4 }, 'stamps', 'tr'), { text: 'Süresi dolan 4 damga silindi', chip: null });
    assert.deepEqual(historyWords({ type: 'join', amount: 0 }, 'stamps', 'tr'), { text: 'Kartınız açıldı', chip: null });
    assert.equal(historyWords({ type: 'birthday', amount: 0, rewardTitle: 'Bir dilim pasta' }, 'stamps', 'tr').text, 'Doğum günü hediyesi: Bir dilim pasta');
  });
});

describe('groupWallet', () => {
  const card = (id: string, last: number | null, opened = 300, available = true) => ({
    id,
    lastVisitAt: last === null ? null : daysAgo(last),
    createdAt: daysAgo(opened),
    available,
  });
  const ids = (cards: Array<{ id: string }>) => cards.map((c) => c.id).join(' ');

  it('used last on top, half a year without a visit folded', () => {
    const w = groupWallet([card('old', 200), card('b', 9), card('a', 2), card('new', null, 5)], now);
    assert.equal(w.first?.id, 'a');
    assert.equal(ids(w.others), 'new b');
    assert.equal(ids(w.rarely), 'old');
  });

  it('there is always a card on top, and a paused one only when nothing else is left', () => {
    assert.equal(groupWallet([card('old', 400), card('older', 500)], now).first?.id, 'old');
    assert.equal(groupWallet([card('paused', 1, 300, false), card('open', 20)], now).first?.id, 'open');
    assert.deepEqual(groupWallet([], now), { first: null, others: [], rarely: [] });
  });
});

describe('stamp shapes', () => {
  it('every shape has a name; nothing that looks like a rating', () => {
    for (const shape of LOYALTY_STAMP_SHAPES) assert.ok(STAMP_SHAPE_LABELS[shape].tr && STAMP_SHAPE_LABELS[shape].en);
    assert.ok(!(LOYALTY_STAMP_SHAPES as readonly string[]).includes('star'));
  });

  it('an unknown or empty value is the tick', () => {
    assert.equal(readStampShape(null), 'tick');
    assert.equal(readStampShape('star'), 'tick');
    assert.equal(readStampShape('cup'), 'cup');
  });

  it('templates come with the shape of their trade', () => {
    assert.deepEqual(
      Object.fromEntries(LOYALTY_TEMPLATES.map((t) => [t.key, t.stampShape])),
      { cafe: 'cup', restaurant: 'cutlery', barber: 'scissors', beauty: 'flower', bakery: 'croissant', general: 'tick' },
    );
  });
});

describe('cardColors', () => {
  // 4.3 is the most any text can have on the worst mid tones (#111110 or white).
  it('text and stamps read on any colour a business picks', () => {
    const steps = ['00', '33', '66', '99', 'CC', 'FF'];
    const over = (text: string, bg: string) => {
      const m = /rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/.exec(text)!;
      const mixed = [1, 2, 3].map((i) => Math.round(Number(m[i]) * Number(m[4]) + parseInt(bg.slice(i * 2 - 1, i * 2 + 1), 16) * (1 - Number(m[4]))));
      return `#${mixed.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    };
    for (const r of steps) for (const g of steps) for (const b of steps) {
      const c = cardColors(`#${r}${g}${b}`);
      for (const stop of c.background.match(/#[0-9A-Fa-f]{6}/g)!) {
        assert.ok(contrast(c.ink, stop) >= 4.3, `ink on ${stop} of #${r}${g}${b}: ${contrast(c.ink, stop)}`);
        assert.ok(contrast(over(c.muted, stop), stop) >= 4.3, `muted on ${stop} of #${r}${g}${b}: ${contrast(over(c.muted, stop), stop)}`);
      }
      assert.ok(contrast(c.stamp, c.onStamp) >= 4.3);
    }
  });
});
