/**
 * First-touch sign-up attribution (CLAUDE.md §31.6): browser touch parsing,
 * server normalisation (Zod + labels) and the admin "Kayıt kaynakları" table.
 *
 * Run: node --import tsx --test tests/signup-source.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  hostLabel,
  normalizeHost,
  normalizeLabel,
  normalizeLandingPath,
  parseStoredTouch,
  pathLabel,
  resolveSignupAttribution,
  serializeTouch,
  SIGNUP_SOURCE_TTL_MS,
  touchFromLocation,
} from '../src/lib/signup-source';
import { signupAttributionFromBody } from '../src/lib/signup-attribution';
import { buildSignupSources, signupSourceLabel } from '../src/lib/signup-sources-report';

const root = join(__dirname, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

describe('signup source labels', () => {
  it('normalises utm values to short slugs', () => {
    assert.equal(normalizeLabel('  Instagram Story '), 'instagram-story');
    assert.equal(normalizeLabel('Yaz_Kampanyası 2026!'), 'yaz_kampanyas-2026');
    assert.equal(normalizeLabel('x'.repeat(200))!.length, 64);
    assert.equal(normalizeLabel('   '), null);
    assert.equal(normalizeLabel(42), null);
  });

  it('keeps host only, no IPs, ports, paths or credentials', () => {
    assert.equal(normalizeHost('https://user:pw@www.Google.com.tr:443/search?q=a'), 'www.google.com.tr');
    assert.equal(normalizeHost('instagram.com/p/abc'), 'instagram.com');
    assert.equal(normalizeHost('http://192.168.1.1/'), null);
    assert.equal(normalizeHost('localhost'), null);
    assert.equal(normalizeHost('not a host'), null);
  });

  it('maps referrer hosts to labels', () => {
    assert.equal(hostLabel('www.google.com.tr'), 'google');
    assert.equal(hostLabel('l.instagram.com'), 'instagram');
    assert.equal(hostLabel('lm.facebook.com'), 'facebook');
    assert.equal(hostLabel('t.co'), 'x');
    assert.equal(hostLabel('chatgpt.com'), 'chatgpt');
    assert.equal(hostLabel('www.someblog.example'), 'someblog.example');
  });

  it('accepts only public-site landing paths', () => {
    assert.equal(normalizeLandingPath('/tr/blog/post?utm_source=x#top'), '/tr/blog/post');
    assert.equal(normalizeLandingPath('/en/'), '/en');
    assert.equal(normalizeLandingPath('/'), '/');
    assert.equal(normalizeLandingPath('/l/kafe/k/secret-token'), null);
    assert.equal(normalizeLandingPath('/tr/dashboard/feedbacks'), null);
    assert.equal(normalizeLandingPath('//evil.com/tr'), null);
    assert.equal(normalizeLandingPath('https://www.buaze.com/tr'), null);
    assert.equal(normalizeLandingPath('/tr/' + 'a'.repeat(400))!.length, 200);
  });

  it('recognises our own QR generator and blog pages', () => {
    assert.equal(pathLabel('/tr/solutions/qr-generator'), 'qr-generator');
    assert.equal(pathLabel('/en/blog/how-to-get-a-google-review-link'), 'blog');
    assert.equal(pathLabel('/tr/blog'), 'blog');
    assert.equal(pathLabel('/tr/pricing'), null);
  });
});

describe('resolveSignupAttribution', () => {
  it('utm_source wins, then our landing page, then the referrer, else direct', () => {
    assert.equal(
      resolveSignupAttribution({ source: 'Newsletter', landingPath: '/tr/blog/x', referrerHost: 'google.com' }).signupSource,
      'newsletter',
    );
    assert.equal(
      resolveSignupAttribution({ landingPath: '/tr/solutions/qr-generator', referrerHost: 'google.com' }).signupSource,
      'qr-generator',
    );
    assert.equal(resolveSignupAttribution({ landingPath: '/tr/pricing', referrerHost: 'www.google.com' }).signupSource, 'google');
    assert.equal(resolveSignupAttribution({ landingPath: '/tr' }).signupSource, 'direct');
    assert.equal(resolveSignupAttribution(null).signupSource, 'direct');
    assert.equal(resolveSignupAttribution({ source: 'instagram.com' }).signupSource, 'instagram');
  });

  it('drops our own host as a referrer', () => {
    const a = resolveSignupAttribution({ referrerHost: 'www.buaze.com', landingPath: '/en/pricing' });
    assert.equal(a.signupReferrerHost, null);
    assert.equal(a.signupSource, 'direct');
    const b = resolveSignupAttribution({ referrerHost: 'preview.example.app' }, ['preview.example.app:3000']);
    assert.equal(b.signupReferrerHost, null);
  });

  it('fills medium, campaign, host and path', () => {
    assert.deepEqual(
      resolveSignupAttribution({
        source: 'google',
        medium: 'CPC',
        campaign: 'Kafe Yaz',
        referrerHost: 'www.google.com',
        landingPath: '/tr/solutions/restaurants?gclid=abc',
      }),
      {
        signupSource: 'google',
        signupMedium: 'cpc',
        signupCampaign: 'kafe-yaz',
        signupReferrerHost: 'www.google.com',
        signupLandingPath: '/tr/solutions/restaurants',
      },
    );
  });
});

describe('server body parsing (Zod)', () => {
  it('drops unknown keys and invalid fields, never throws', () => {
    const a = signupAttributionFromBody({ source: 'ig', email: 'a@b.com', ip: '1.2.3.4', medium: 12 });
    assert.equal(a.signupSource, 'ig');
    assert.equal(a.signupMedium, null);
    assert.ok(!JSON.stringify(a).includes('a@b.com'));
    assert.ok(!JSON.stringify(a).includes('1.2.3.4'));
    assert.equal(signupAttributionFromBody('nonsense').signupSource, 'direct');
    assert.equal(signupAttributionFromBody(undefined).signupSource, 'direct');
    assert.equal(signupAttributionFromBody({ source: 'y'.repeat(10_000) }).signupSource, 'direct');
  });
});

describe('browser touch', () => {
  it('reads utm values, external referrer host and path', () => {
    assert.deepEqual(
      touchFromLocation({
        search: '?utm_source=instagram&utm_medium=social&utm_campaign=yaz&fbclid=x',
        pathname: '/tr/features/loyalty',
        referrer: 'https://l.instagram.com/?u=https%3A%2F%2Fwww.buaze.com',
        ownHost: 'www.buaze.com',
      }),
      {
        source: 'instagram',
        medium: 'social',
        campaign: 'yaz',
        referrerHost: 'l.instagram.com',
        landingPath: '/tr/features/loyalty',
      },
    );
    assert.deepEqual(
      touchFromLocation({ search: '', pathname: '/tr/pricing', referrer: 'https://www.buaze.com/tr', ownHost: 'www.buaze.com' }),
      { landingPath: '/tr/pricing' },
    );
  });

  it('stored touch expires after 30 days and survives a round trip', () => {
    const now = Date.UTC(2026, 11, 1);
    const raw = serializeTouch({ source: 'blog', landingPath: '/tr/blog' }, now);
    assert.deepEqual(parseStoredTouch(raw, now + 1000), { source: 'blog', landingPath: '/tr/blog' });
    assert.equal(parseStoredTouch(raw, now + SIGNUP_SOURCE_TTL_MS + 1), null);
    assert.equal(parseStoredTouch('{bad', now), null);
    assert.equal(parseStoredTouch(JSON.stringify({ v: 2, at: now }), now), null);
  });

  it('stores only with analytics or marketing consent', () => {
    const src = read('src/components/marketing/SignupSourceCapture.tsx');
    assert.match(src, /signupConsentAllows\(/);
    assert.match(src, /bz:cookie-consent-changed/);
    assert.match(src, /else forgetFirstTouch\(\)/, 'withdrawing consent deletes the stored touch');
    const lib = read('src/lib/signup-source.ts');
    assert.match(lib, /consent\.analytics \|\| consent\.marketing/);
    assert.match(lib, /signupTouchForRegister\(consentAllows = signupConsentAllows\(\)\)/, 'the stored touch is sent only with consent');
    const layout = read('src/app/[locale]/layout.tsx');
    assert.match(layout, /<SignupSourceCapture \/>/);
    assert.ok(!/await\s+(headers|cookies)\(/.test(layout), 'marketing layout stays static');
  });
});

describe('Kayıt kaynakları table', () => {
  it('counts signups, first QR, first rating and paid by source; top N + other', () => {
    const owners = [
      { id: 'u1', signupSource: 'google' },
      { id: 'u2', signupSource: 'google' },
      { id: 'u3', signupSource: 'blog' },
      { id: 'u4', signupSource: null },
      { id: 'u5', signupSource: 'instagram' },
    ];
    const rows = buildSignupSources({
      owners,
      restaurants: [
        { id: 'r1', userId: 'u1' },
        { id: 'r2', userId: 'u1' },
        { id: 'r3', userId: 'u3' },
      ],
      qrRestaurantIds: ['r1', 'r2', 'r3'],
      feedbackRestaurantIds: ['r2'],
      paidOwnerIds: ['u1', 'u5'],
      top: 2,
    });
    assert.deepEqual(rows, [
      { source: 'google', signups: 2, withQr: 1, withRating: 1, paid: 1 },
      { source: 'instagram', signups: 1, withQr: 0, withRating: 0, paid: 1 },
      { source: 'other', signups: 2, withQr: 1, withRating: 0, paid: 0 },
    ]);
    assert.equal(signupSourceLabel('unknown', 'tr'), 'Bilinmiyor');
    assert.equal(signupSourceLabel('other', 'en'), 'Other');
    assert.equal(signupSourceLabel('qr-generator', 'tr'), 'QR oluşturucu');
    assert.equal(signupSourceLabel('instagram', 'tr'), 'instagram');
  });

  it('is in the BI CSV export', () => {
    const src = read('src/lib/admin-bi.ts');
    assert.match(src, /# KAYIT KAYNAKLARI/);
  });
});

describe('signupConsentAllows', () => {
  it('needs analytics or marketing consent', async () => {
    const { signupConsentAllows } = await import('../src/lib/signup-source');
    const base = { version: 2, essential: true as const, personalization: false, decidedAt: '2026-12-01T00:00:00Z' };
    assert.equal(signupConsentAllows(null), false);
    assert.equal(signupConsentAllows({ ...base, analytics: false, marketing: false }), false);
    assert.equal(signupConsentAllows({ ...base, analytics: true, marketing: false }), true);
    assert.equal(signupConsentAllows({ ...base, analytics: false, marketing: true }), true);
  });
});
