/**
 * The database fold (src/lib/text-search.ts) finds the same rows as the
 * browser fold (src/lib/search-fold.ts), in the asked businesses only.
 *
 * Runs against a real PostgreSQL. Skipped unless TEST_DATABASE_URL points at a
 * scratch database; refuses the live one. Its rows are deleted afterwards.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const url = process.env.TEST_DATABASE_URL?.trim();
const liveRef = process.env.BILLING_LIVE_DB_REF?.trim();
const skip = !url ? 'TEST_DATABASE_URL not set' : liveRef && url.includes(liveRef) ? 'live database refused' : false;

describe('text search in the database', { skip }, () => {
  const run = randomUUID().slice(0, 8);
  const mine = `ts-a-${run}`;
  const other = `ts-b-${run}`;
  const comments: Record<string, string> = {
    guzel: 'Kahve güzel ama servis yavaştı.',
    bekledim: 'Çok BEKLEDİM, ılık çorba geldi.',
    isik: 'IŞIK loş, Café gibi.',
    percent: '%50 indirim_var dediler',
  };
  const at = (key: string) => `ts-${run}-${key}`;
  let prisma: typeof import('../src/lib/prisma').prisma;
  let search: typeof import('../src/lib/text-search');
  let fold: typeof import('../src/lib/search-fold');

  before(async () => {
    process.env.DATABASE_URL = url;
    process.env.DIRECT_URL = url;
    ({ prisma } = await import('../src/lib/prisma'));
    search = await import('../src/lib/text-search');
    fold = await import('../src/lib/search-fold');
    for (const id of [mine, other]) await prisma.restaurant.create({ data: { id, slug: id, name: id } });
    for (const [key, comment] of Object.entries(comments)) {
      await prisma.feedback.create({ data: { id: at(key), restaurantId: mine, rating: 2, comment, name: key === 'isik' ? 'Işıl Çağ' : null, email: key === 'guzel' ? 'Ayse@Example.com' : null } });
    }
    await prisma.feedback.create({ data: { id: at('other'), restaurantId: other, rating: 2, comment: 'güzel' } });
    await prisma.googleReview.create({
      data: { restaurantId: mine, reviewId: at('g'), reviewName: at('g'), reviewerName: 'Örnek Kişi', originalText: 'Mekân ŞAHANE', replyComment: 'Teşekkürler', lastSeenAt: new Date() },
    });
  });

  after(async () => {
    await prisma.restaurant.deleteMany({ where: { id: { in: [mine, other] } } });
    await prisma.$disconnect();
  });

  it('agrees with the browser for every spelling', async () => {
    for (const q of ['güzel', 'guzel', 'GÜZEL', 'BEKLEDIM', 'bekledim', 'ILIK', 'ılık', 'ilik', 'isik', 'ışık', 'cafe', 'CAFÉ', 'corba', 'yok böyle', '%50', 'indirim_', '%']) {
      const browser = Object.entries(comments)
        .filter(([, comment]) => fold.foldedIncludes([comment], q))
        .map(([key]) => at(key))
        .sort();
      assert.deepEqual((await search.searchFeedbackIds([mine], q)).sort(), browser, q);
    }
  });

  it('also reads the customer name and e-mail', async () => {
    assert.deepEqual(await search.searchFeedbackIds([mine], 'isil cag'), [at('isik')]);
    assert.deepEqual(await search.searchFeedbackIds([mine], 'ayse@example'), [at('guzel')]);
  });

  it('never leaves the asked businesses', async () => {
    assert.deepEqual(await search.searchFeedbackIds([other], 'guzel'), [at('other')]);
    assert.deepEqual(await search.searchFeedbackIds([], 'guzel'), []);
    assert.deepEqual(await search.searchFeedbackIds([mine], '   '), []);
  });

  it('finds Google reviews by reviewer, text and reply', async () => {
    for (const q of ['sahane', 'mekan', 'ornek kisi', 'TESEKKURLER']) {
      assert.equal((await search.searchGoogleReviewIds(mine, q)).length, 1, q);
    }
    assert.equal((await search.searchGoogleReviewIds(other, 'sahane')).length, 0);
  });
});

describe('restaurantIdsOf', () => {
  it('keeps the scope of the list query', async () => {
    const { restaurantIdsOf } = await import('../src/lib/text-search');
    assert.equal(restaurantIdsOf(undefined), null);
    assert.deepEqual(restaurantIdsOf('r1'), ['r1']);
    assert.deepEqual(restaurantIdsOf({ in: ['r1', 'r2'] }), ['r1', 'r2']);
    // An unknown filter never widens to every business.
    assert.deepEqual(restaurantIdsOf({ not: 'r1' }), []);
  });
});
