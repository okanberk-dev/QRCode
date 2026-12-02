/**
 * Google işletme sağlığı (src/lib/google-health.ts): facts → score,
 * recommendations, AI prompt and the defensive AI answer parser.
 *
 * Run: node --import tsx --test tests/google-health.test.ts
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  HEALTH_ACTIONS_MAX,
  HEALTH_ACTIONS_MIN,
  MAX_HEALTH_RECOMMENDATIONS,
  buildHealthAiMessages,
  buildHealthSnapshot,
  buildRulesAnalysis,
  computeGoogleHealth,
  googleRatingTrend,
  healthFactsForPrompt,
  parseHealthAiAnswer,
  placesFactsFromProfile,
  profileCompleteness,
  profileGaps,
  violatesReviewPolicy,
  type GoogleReviewFacts,
  type HealthFacts,
  type PlacesHealthFacts,
  type QrFeedbackFacts,
} from '../src/lib/google-health';

const PLACES_FULL: PlacesHealthFacts = {
  rating: 4.6,
  ratingCount: 120,
  hasPhone: true,
  hasWebsite: true,
  hasOpeningHours: true,
  photoCount: 10,
  businessStatus: 'OPERATIONAL',
  hasCategory: true,
};

const QR_EMPTY: QrFeedbackFacts = { ratings: 0, average: null, lowRated: 0, answerable: 0, answered: 0 };

const GOOGLE_BASE: GoogleReviewFacts = {
  total: 40,
  average: 4.4,
  distribution: [2, 1, 3, 10, 24],
  unanswered: 0,
  last30: 6,
  prev30: 5,
  last30Average: 4.5,
  prev30Average: 4.4,
};

function facts(overrides: Partial<HealthFacts> = {}): HealthFacts {
  return { places: PLACES_FULL, google: null, qr: QR_EMPTY, failingLinks: 0, ...overrides };
}

const CTX = { locale: 'tr' as const, restaurantId: 'r_1' };
const CTX_EN = { locale: 'en' as const, restaurantId: 'r_1' };

/** The unsourced-claim words of tests/health-score-copy.test.ts, plus informal "sen" imperatives. */
const FORBIDDEN = /ranking|\brank\b|sıralama|güvenilir|trust|algoritma|algorithm|kohort|cohort|garanti|guarantee/i;
const INFORMAL_TR = /\b(ekle|yükle|yanıtla|düzelt|güncelle|kontrol et|bak)\b[.!]?$/;

describe('placesFactsFromProfile', () => {
  it('keeps only booleans, counts and the status enum', () => {
    const f = placesFactsFromProfile({
      rating: 4.56,
      ratingCount: 87.9,
      phone: '+90 212 000 00 00',
      website: 'https://ornek.com',
      hasOpeningHours: true,
      photoCount: 14,
      businessStatus: 'OPERATIONAL',
      category: 'Restoran',
    });
    assert.deepEqual(f, {
      rating: 4.6,
      ratingCount: 87,
      hasPhone: true,
      hasWebsite: true,
      hasOpeningHours: true,
      photoCount: 10,
      businessStatus: 'OPERATIONAL',
      hasCategory: true,
    });
    // No string from the profile leaks through.
    assert.ok(!JSON.stringify(f).includes('ornek'));
    assert.ok(!JSON.stringify(f).includes('212'));
  });

  it('treats blank fields as missing and unknown statuses as UNKNOWN', () => {
    const f = placesFactsFromProfile({
      rating: null,
      ratingCount: null,
      phone: '  ',
      website: null,
      hasOpeningHours: false,
      photoCount: -3,
      businessStatus: 'SOMETHING_NEW',
      category: '',
    });
    assert.equal(f.hasPhone, false);
    assert.equal(f.hasWebsite, false);
    assert.equal(f.hasCategory, false);
    assert.equal(f.photoCount, 0);
    assert.equal(f.businessStatus, 'UNKNOWN');
    assert.equal(f.rating, null);
  });
});

describe('profile completeness', () => {
  it('is 100 for a complete, open profile', () => {
    assert.equal(profileCompleteness(PLACES_FULL), 100);
    assert.deepEqual(profileGaps(PLACES_FULL), []);
  });

  it('leaves an unknown status out of the count', () => {
    const p = { ...PLACES_FULL, businessStatus: 'UNKNOWN' as const, hasWebsite: false };
    assert.equal(profileCompleteness(p), 75);
  });

  it('counts a closed status as a gap', () => {
    const p = { ...PLACES_FULL, businessStatus: 'CLOSED_TEMPORARILY' as const };
    assert.equal(profileCompleteness(p), 80);
    assert.deepEqual(profileGaps(p), ['status']);
  });
});

describe('buildHealthSnapshot', () => {
  it('passes empty QR data as null, not as a zero average', () => {
    const s = buildHealthSnapshot(facts());
    assert.equal(s.feedbackTotal, null);
    assert.equal(s.feedbackAvgRating, null);
    assert.equal(s.googleUnansweredQs, null);
  });

  it('combines answerable QR feedback and Google reviews for the reply rate', () => {
    const s = buildHealthSnapshot(
      facts({
        qr: { ratings: 30, average: 4.2, lowRated: 6, answerable: 4, answered: 1 },
        google: { ...GOOGLE_BASE, total: 10, unanswered: 4 },
      }),
    );
    assert.deepEqual(s.replyable, { total: 14, replied: 7 });
  });

  it('reads an absent Places count as zero reviews', () => {
    const s = buildHealthSnapshot(facts({ places: { ...PLACES_FULL, rating: null, ratingCount: null } }));
    assert.equal(s.googleReviewCount, 0);
  });

  it('falls back to Business Profile data without Places', () => {
    const s = buildHealthSnapshot(facts({ places: null, google: GOOGLE_BASE }));
    assert.equal(s.googleRating, 4.4);
    assert.equal(s.googleReviewCount, 40);
    assert.equal(s.profileComplete, null);
    assert.equal(s.googleMediaCount, null);
  });
});

describe('computeGoogleHealth', () => {
  it('scores a strong business high', () => {
    const r = computeGoogleHealth(
      facts({
        google: GOOGLE_BASE,
        qr: { ratings: 60, average: 4.7, lowRated: 4, answerable: 3, answered: 3 },
      }),
      CTX,
    );
    assert.ok(r.score >= 80, `score ${r.score}`);
    assert.equal(r.breakdown.profile, 100);
    assert.ok(r.label.length > 0);
    assert.equal(r.recommendations.length, 0);
  });

  it('marks the profile pillar unknown without Places instead of zero', () => {
    const r = computeGoogleHealth(facts({ places: null, google: GOOGLE_BASE }), CTX);
    assert.equal(r.breakdown.profile, null);
    assert.equal(r.score, Math.round((r.breakdown.responsiveness + r.breakdown.reputation) / 2));
  });

  it('orders recommendations critical → warn → tip and caps them', () => {
    const r = computeGoogleHealth(
      facts({
        places: {
          ...PLACES_FULL,
          hasPhone: false,
          hasWebsite: false,
          hasOpeningHours: false,
          photoCount: 0,
          businessStatus: 'CLOSED_TEMPORARILY',
          ratingCount: 3,
          rating: 3.2,
        },
        google: { ...GOOGLE_BASE, unanswered: 30, last30Average: 3.1, prev30Average: 4.2 },
        qr: { ratings: 40, average: 3.1, lowRated: 20, answerable: 10, answered: 0 },
        failingLinks: 2,
      }),
      CTX,
    );
    assert.ok(r.recommendations.length <= MAX_HEALTH_RECOMMENDATIONS);
    assert.equal(r.recommendations[0].id, 'closed_temporarily');
    const order = { critical: 0, warn: 1, tip: 2 } as const;
    for (let i = 1; i < r.recommendations.length; i += 1) {
      assert.ok(order[r.recommendations[i - 1].severity] <= order[r.recommendations[i].severity]);
    }
    const ids = r.recommendations.map((x) => x.id);
    assert.ok(ids.includes('profile_incomplete'));
    assert.ok(ids.includes('no_photos'));
  });

  it('lists the missing basics and links inside the dashboard with the business', () => {
    const r = computeGoogleHealth(
      facts({
        places: { ...PLACES_FULL, hasPhone: false, hasOpeningHours: false, hasCategory: false },
        failingLinks: 1,
      }),
      CTX,
    );
    const incomplete = r.recommendations.find((x) => x.id === 'profile_incomplete');
    assert.ok(incomplete);
    assert.match(incomplete.body, /telefon, çalışma saatleri, kategori/);
    assert.equal(incomplete.external, true);
    const links = r.recommendations.find((x) => x.id === 'broken_links');
    assert.equal(links?.ctaHref, '/tr/dashboard/platforms?restaurantId=r_1');
  });

  it('flags a single small gap as a tip', () => {
    const r = computeGoogleHealth(facts({ places: { ...PLACES_FULL, hasWebsite: false } }), CTX_EN);
    const gap = r.recommendations.find((x) => x.id === 'profile_gaps');
    assert.ok(gap);
    assert.equal(gap.severity, 'tip');
    assert.match(gap.body, /website/);
  });

  it('suggests answering Google reviews when they are waiting', () => {
    const r = computeGoogleHealth(facts({ google: { ...GOOGLE_BASE, unanswered: 3, total: 40 } }), CTX);
    const rec = r.recommendations.find((x) => x.id === 'google_unanswered');
    assert.ok(rec);
    assert.equal(rec.ctaHref, '/tr/dashboard/google-reviews?restaurantId=r_1');
  });

  it('writes formal Turkish and no unsourced claims', () => {
    const heavy = facts({
      places: { ...PLACES_FULL, hasPhone: false, photoCount: 2, ratingCount: 4, businessStatus: 'CLOSED_PERMANENTLY' },
      google: { ...GOOGLE_BASE, unanswered: 20, last30Average: 3, prev30Average: 4.5 },
      qr: { ratings: 20, average: 3, lowRated: 10, answerable: 8, answered: 0 },
      failingLinks: 1,
    });
    for (const ctx of [CTX, CTX_EN]) {
      const r = computeGoogleHealth(heavy, ctx);
      const rules = buildRulesAnalysis(heavy, r, ctx.locale);
      const texts = [
        ...r.recommendations.flatMap((x) => [x.title, x.body, x.ctaLabel ?? '']),
        rules.summary,
        ...rules.strengths,
        ...rules.risks,
        ...rules.actions.flatMap((a) => [a.title, a.body]),
      ];
      for (const t of texts) {
        assert.ok(!FORBIDDEN.test(t), `forbidden claim: ${t}`);
        if (ctx.locale === 'tr') assert.ok(!INFORMAL_TR.test(t), `informal imperative: ${t}`);
      }
    }
  });
});

describe('googleRatingTrend', () => {
  it('needs at least three reviews on both sides', () => {
    assert.equal(googleRatingTrend({ ...GOOGLE_BASE, last30: 2, last30Average: 2 }), null);
    assert.equal(googleRatingTrend(null), null);
  });

  it('detects a drop and a rise', () => {
    assert.equal(googleRatingTrend({ ...GOOGLE_BASE, last30Average: 3.9, prev30Average: 4.5 }), 'down');
    assert.equal(googleRatingTrend({ ...GOOGLE_BASE, last30Average: 4.8, prev30Average: 4.1 }), 'up');
    assert.equal(googleRatingTrend({ ...GOOGLE_BASE, last30Average: 4.4, prev30Average: 4.3 }), 'flat');
  });
});

describe('buildRulesAnalysis', () => {
  it('always returns 3–5 actions and a summary', () => {
    for (const f of [facts(), facts({ places: null }), facts({ google: GOOGLE_BASE })]) {
      const r = computeGoogleHealth(f, CTX);
      const a = buildRulesAnalysis(f, r, 'tr');
      assert.equal(a.source, 'rules');
      assert.ok(a.summary.includes(`${r.score}/100`));
      assert.ok(a.actions.length >= HEALTH_ACTIONS_MIN && a.actions.length <= HEALTH_ACTIONS_MAX);
    }
  });

  it('names real strengths and risks from the numbers', () => {
    const f = facts({
      places: { ...PLACES_FULL, rating: 3.6, ratingCount: 6 },
      failingLinks: 2,
    });
    const r = computeGoogleHealth(f, CTX_EN);
    const a = buildRulesAnalysis(f, r, 'en');
    assert.ok(a.risks.some((x) => x.includes('3.6')));
    assert.ok(a.risks.some((x) => x.includes('2 review links')));
    assert.ok(a.strengths.some((x) => /complete/.test(x)));
  });
});

describe('AI prompt', () => {
  it('sends numbers and booleans only', () => {
    const f = facts({ google: GOOGLE_BASE, qr: { ratings: 10, average: 4.1, lowRated: 2, answerable: 1, answered: 1 } });
    const r = computeGoogleHealth(f, CTX);
    const payload = healthFactsForPrompt(f, r);
    const walk = (value: unknown): void => {
      if (value === null) return;
      if (typeof value === 'object') {
        for (const v of Object.values(value as Record<string, unknown>)) walk(v);
        return;
      }
      assert.ok(typeof value === 'number' || typeof value === 'boolean', `unexpected ${typeof value}: ${String(value)}`);
    };
    walk(payload);
  });

  it('sends only yes/no gaps from the Google Maps profile, never its rating or counts', () => {
    const f = facts({ places: { ...PLACES_FULL, hasPhone: false, photoCount: 2, businessStatus: 'CLOSED_TEMPORARILY' } });
    const payload = healthFactsForPrompt(f, computeGoogleHealth(f, CTX)) as Record<string, unknown>;
    assert.equal('googleProfile' in payload, false);
    const gaps = payload.googleProfileGaps as Record<string, unknown>;
    for (const v of Object.values(gaps)) assert.equal(typeof v, 'boolean');
    assert.equal(gaps.missingPhone, true);
    assert.equal(gaps.fewPhotos, true);
    assert.equal(gaps.noPhotos, false);
    assert.equal(gaps.markedClosedTemporarily, true);
    const text = JSON.stringify(payload);
    assert.ok(!/"rating"|"reviewCount"|"photoCount"/.test(text), text);
  });

  it('asks for formal Turkish and forbids review incentives', () => {
    const f = facts();
    const messages = buildHealthAiMessages(f, computeGoogleHealth(f, CTX), 'tr');
    assert.equal(messages[0].role, 'system');
    assert.match(messages[0].content, /siz/);
    assert.match(messages[0].content, /in return for a review/);
    assert.match(messages[1].content, /^Facts \(JSON\):/);
    const en = buildHealthAiMessages(f, computeGoogleHealth(f, CTX_EN), 'en');
    assert.match(en[0].content, /in English/);
  });
});

describe('parseHealthAiAnswer', () => {
  const FALLBACK = [
    { title: 'A', body: 'Bir.', priority: 'high' as const },
    { title: 'B', body: 'İki.', priority: 'low' as const },
    { title: 'C', body: 'Üç.', priority: 'low' as const },
  ];

  it('reads a fenced JSON answer', () => {
    const raw =
      '```json\n{"summary":"Profiliniz iyi durumda.","strengths":["Puan yüksek."],"risks":[],"actions":[{"title":"Fotoğraf ekleyin","body":"Yeni fotoğraf ekleyin.","priority":"high"},{"title":"Yanıt verin","body":"Yorumlara yanıt verin.","priority":"medium"},{"title":"QR koyun","body":"QR kodunu masaya koyun.","priority":"low"}]}\n```';
    const a = parseHealthAiAnswer(raw, FALLBACK);
    assert.ok(a);
    assert.equal(a.source, 'ai');
    assert.equal(a.actions.length, 3);
    assert.equal(a.actions[0].priority, 'high');
  });

  it('returns null for unusable answers', () => {
    assert.equal(parseHealthAiAnswer(null), null);
    assert.equal(parseHealthAiAnswer('not json'), null);
    assert.equal(parseHealthAiAnswer('{"summary":"x","actions":[]}'), null);
    assert.equal(parseHealthAiAnswer('{"actions":[{"title":"a","body":"b"}]}'), null);
  });

  it('drops links and review-incentive advice, and tops up to three actions', () => {
    const raw = JSON.stringify({
      summary: 'Özet.',
      strengths: ['Detay için https://example.com', 'Puanınız iyi.'],
      risks: [],
      actions: [
        { title: 'İndirim verin', body: 'Yorum yazana indirim verin.', priority: 'high' },
        { title: 'Fotoğraf ekleyin', body: 'Profilinize fotoğraf ekleyin.', priority: 'weird' },
      ],
    });
    const a = parseHealthAiAnswer(raw, FALLBACK);
    assert.ok(a);
    assert.deepEqual(a.strengths, ['Puanınız iyi.']);
    assert.equal(a.actions[0].title, 'Fotoğraf ekleyin');
    assert.equal(a.actions[0].priority, 'medium');
    assert.equal(a.actions.length, 3);
    assert.ok(!a.actions.some((x) => /İndirim/.test(x.title)));
  });

  it('caps lengths and strips markdown and invisible characters', () => {
    const raw = JSON.stringify({
      summary: `**Özet** ${'uzun '.repeat(200)}`,
      actions: [{ title: '- Adım​ bir', body: 'Kısa.', priority: 'low' }],
    });
    const a = parseHealthAiAnswer(raw);
    assert.ok(a);
    assert.ok(a.summary.length <= 320);
    assert.ok(a.summary.endsWith('…'));
    assert.ok(!a.summary.includes('*'));
    assert.equal(a.actions[0].title, 'Adım bir');
  });
});

describe('violatesReviewPolicy', () => {
  it('flags incentives tied to reviews in either order, in Turkish and English', () => {
    for (const text of [
      'Yorum yazana indirim verin.',
      'İndirim karşılığında yorum isteyin.',
      '5 yıldız verene ikram yapın.',
      'Offer a discount for a review.',
      'Give a free coffee to guests who leave a 5-star rating.',
      'Ask only happy customers.',
      'Sahte yorumlardan kaçının.',
      'Yorum bırakana ücretsiz tatlı verin.',
      'Yorum yazanlar arasında çekiliş yapın.',
      'Google yorumu için promosyon düzenleyin.',
      'Müşterileri yorum karşılığı kahveyle teşvik edin.',
      'Yorum yapan her müşteri bonus puan kazansın.',
      'Run a giveaway for everyone who leaves a review.',
      'Enter reviewers into a raffle for a prize.',
      'Offer small perks to guests who post a rating.',
    ]) {
      assert.equal(violatesReviewPolicy(text), true, text);
    }
  });

  it('lets ordinary advice through', () => {
    for (const text of [
      'Yorumlara kısa ve kişisel yanıtlar yazın.',
      'Profilinize yeni fotoğraf ekleyin. Menüde indirim varsa duyurun.',
      'Reply to your reviews every week.',
      'Put your QR code on the tables.',
      'Olumsuz yorumlara hızlıca karşılık verin.',
      'Ücretsiz Google profilinizde çalışma saatlerini güncelleyin.',
    ]) {
      assert.equal(violatesReviewPolicy(text), false, text);
    }
  });
});
