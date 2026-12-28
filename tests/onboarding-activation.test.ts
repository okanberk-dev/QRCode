/**
 * Onboarding activation (CLAUDE.md §19.5): Google prefill, first QR files and
 * mail, the first-week return reminder.
 *
 * Run: npm test
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { cityFromAddress, guessSectorFromCategory } from '../src/lib/onboarding/place-prefill';
import { defaultQrUrl, qrAppUrl, qrFileStem, qrFooterHost } from '../src/lib/onboarding/first-qr';
import { renderFirstQrReady } from '../src/lib/email/templates/first-qr-ready';
import { renderWeek1Return } from '../src/lib/email/templates/week1-return';
import {
  WEEK1_RULE_SINCE,
  isWeek1Candidate,
  returnedAfterFirstDay,
  runWeek1Reminders,
  week1CtaPath,
  week1Variant,
} from '../src/lib/week1-return';

describe('cityFromAddress', () => {
  it('reads the city of a Turkish Google address', () => {
    assert.equal(cityFromAddress('Caferağa, Moda Cd. No:265, 34710 Kadıköy/İstanbul, Türkiye'), 'İstanbul');
    assert.equal(cityFromAddress('Kızılay, Atatürk Blv. No:1, 06420 Çankaya/Ankara, Turkey'), 'Ankara');
    assert.equal(cityFromAddress('Alsancak, 1453. Sk. No:10, 35220 Konak/İzmir'), 'İzmir');
  });

  it('returns null for other formats', () => {
    assert.equal(cityFromAddress('221B Baker St, London NW1 6XE, UK'), null);
    assert.equal(cityFromAddress(''), null);
    assert.equal(cityFromAddress(null), null);
  });
});

describe('guessSectorFromCategory', () => {
  const cases: Array<[string, string | null]> = [
    ['Kafe', 'restoran'],
    ['Restoran', 'restoran'],
    ['Balık Restoranı', 'restoran'],
    ['Coffee shop', 'restoran'],
    ['Otel', 'otel'],
    ['Butik otel', 'otel'],
    ['Diş Kliniği', 'klinik'],
    ['Veteriner', 'klinik'],
    ['Avukat', 'hukuk'],
    ['Kuaför', 'spa'],
    ['Barber shop', 'spa'],
    ['Spor Salonu', 'fitness'],
    ['Giyim mağazası', 'perakende'],
    ['Dil kursu', 'egitim'],
    ['Otopark', null],
    ['', null],
  ];
  for (const [category, expected] of cases) {
    it(`${category || '(empty)'} → ${expected}`, () => {
      assert.equal(guessSectorFromCategory(category), expected);
    });
  }
});

describe('first QR', () => {
  it('uses the public app URL and never localhost', () => {
    assert.equal(qrAppUrl({ NEXT_PUBLIC_APP_URL: 'https://www.buaze.com/' }), 'https://www.buaze.com');
    assert.equal(qrAppUrl({ NEXT_PUBLIC_APP_URL: 'http://localhost:3000' }), 'https://www.buaze.com');
    assert.equal(qrAppUrl({}), 'https://www.buaze.com');
  });

  it('builds the same link as the QR route and the card footer line', () => {
    const url = defaultQrUrl('moda-kahvecisi', 'https://www.buaze.com');
    assert.equal(url, 'https://www.buaze.com/r/moda-kahvecisi?source=qr');
    assert.equal(qrFooterHost(url), 'buaze.com/r/moda-kahvecisi');
    assert.equal(qrFileStem('moda-kahvecisi'), 'qr-moda-kahvecisi');
    assert.equal(qrFileStem('../x'), 'qr-x');
  });

  it('first-QR mail: TR/EN, escapes the name, explains the flow, warns when Google is not linked', () => {
    const base = {
      firstName: 'Ayşe Yılmaz',
      restaurantName: '<Moda> & Co',
      qrPageUrl: 'https://www.buaze.com/tr/dashboard/qr?restaurantId=r1',
      platformsUrl: 'https://www.buaze.com/tr/dashboard/platforms?restaurantId=r1',
    };
    const linked = renderFirstQrReady({ ...base, hasGoogleLink: true }, 'tr');
    assert.match(linked.subject, /QR kodunuz hazır/);
    assert.match(linked.html, /&lt;Moda&gt; &amp; Co/);
    assert.doesNotMatch(linked.html, /<Moda>/);
    assert.match(linked.html, /Ayşe, QR kodunuz hazır/);
    assert.match(linked.text, /Puan ne olursa olsun sonraki ekran aynıdır: Google yorum düğmesi ve size özel not alanı/);
    assert.doesNotMatch(linked.text, /henüz bağlı değil/);
    const unlinked = renderFirstQrReady({ ...base, hasGoogleLink: false }, 'en');
    assert.match(unlinked.text, /not linked yet/);
    assert.match(unlinked.subject, /Your QR code is ready/);
  });
});

describe('week1 return reminder', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const created = new Date(WEEK1_RULE_SINCE.getTime() + 2 * DAY);

  it('returnedAfterFirstDay', () => {
    assert.equal(returnedAfterFirstDay(created, null), false);
    assert.equal(returnedAfterFirstDay(created, new Date(created.getTime() + 3 * 60 * 60 * 1000)), false);
    assert.equal(returnedAfterFirstDay(created, new Date(created.getTime() + DAY + 1)), true);
  });

  it('window: 3–8 days, after the rule start, not back since day one', () => {
    const at = (days: number) => new Date(created.getTime() + days * DAY);
    assert.equal(isWeek1Candidate({ createdAt: created, lastPanelSeenAt: null }, at(2)), false);
    assert.equal(isWeek1Candidate({ createdAt: created, lastPanelSeenAt: null }, at(3)), true);
    assert.equal(isWeek1Candidate({ createdAt: created, lastPanelSeenAt: created }, at(5)), true);
    assert.equal(isWeek1Candidate({ createdAt: created, lastPanelSeenAt: at(2) }, at(5)), false);
    assert.equal(isWeek1Candidate({ createdAt: created, lastPanelSeenAt: null }, at(9)), false);
    const before = new Date(WEEK1_RULE_SINCE.getTime() - DAY);
    assert.equal(isWeek1Candidate({ createdAt: before, lastPanelSeenAt: null }, new Date(before.getTime() + 4 * DAY)), false);
  });

  it('variant and link follow where the owner stopped', () => {
    assert.equal(week1Variant(false, 0), 'setup');
    assert.equal(week1Variant(true, 0), 'qr');
    assert.equal(week1Variant(true, 3), 'ratings');
    assert.equal(week1CtaPath('setup', 'tr', null), '/tr/onboarding');
    assert.equal(week1CtaPath('qr', 'en', 'r1'), '/en/dashboard/qr?restaurantId=r1');
    assert.equal(week1CtaPath('ratings', 'tr', 'r1'), '/tr/dashboard/feedbacks?restaurantId=r1');
  });

  it('mails: no time promises, singular/plural, escaped', () => {
    for (const variant of ['setup', 'qr', 'ratings'] as const) {
      for (const locale of ['tr', 'en'] as const) {
        const m = renderWeek1Return({ firstName: 'Mert', variant, restaurantName: 'A&B', ratings: 3, ctaUrl: 'https://x/y' }, locale);
        assert.doesNotMatch(m.text, /dakika|minute/i, `${variant}/${locale}`);
        assert.ok(m.subject.length > 0);
        if (variant !== 'setup') assert.match(m.html, /A&amp;B/);
      }
    }
    assert.match(renderWeek1Return({ variant: 'ratings', restaurantName: 'X', ratings: 1, ctaUrl: 'u' }, 'tr').text, /İlk müşteri puanınız/);
    assert.match(renderWeek1Return({ variant: 'ratings', restaurantName: 'X', ratings: 1, ctaUrl: 'u' }, 'en').subject, /1 rating for/);
  });

  it('runner does nothing before the rule window opens', async () => {
    let sends = 0;
    const summary = await runWeek1Reminders({
      now: new Date(WEEK1_RULE_SINCE.getTime() + DAY),
      io: { send: async () => { sends++; return true; } },
    });
    assert.deepEqual(summary, { candidates: 0, sent: 0, skipped: 0, failures: 0 });
    assert.equal(sends, 0);
  });
});
