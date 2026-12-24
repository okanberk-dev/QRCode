import { test } from 'node:test';
import assert from 'node:assert/strict';
import nextConfig from '../next.config';

// Response headers from next.config.ts (CLAUDE.md §37.8). A browser feature a
// first-party page uses must be allowed for this origin, or the browser
// refuses it without asking: the loyalty counter's "QR okut" could not open
// the camera on the live site because the policy said `camera=()`. Staff
// check-in (/mesai) asks for the position at the door the same way.

type HeaderRule = { source: string; headers: { key: string; value: string }[] };

async function rules(): Promise<HeaderRule[]> {
  const config = nextConfig as { headers?: () => Promise<HeaderRule[]> };
  assert.ok(config.headers, 'next.config exports headers()');
  return config.headers();
}

test('the camera and the position are allowed for our own pages and for nobody else', async () => {
  const policies = (await rules()).flatMap((rule) =>
    rule.headers.filter((h) => h.key === 'Permissions-Policy').map((h) => ({ source: rule.source, value: h.value })),
  );
  const site = policies.find((p) => p.source === '/:path*');
  assert.ok(site, 'the site-wide rule sets a Permissions-Policy');
  for (const feature of ['camera', 'geolocation']) {
    assert.match(site.value, new RegExp(`(^|, )${feature}=\\(self\\)(,|$)`), `${feature} is ours to ask for`);
  }
  for (const feature of ['microphone', 'payment', 'usb', 'serial']) {
    assert.match(site.value, new RegExp(`(^|, )${feature}=\\(\\)(,|$)`), `${feature} stays off`);
  }
});

test('pages that carry a secret in their address send no referrer and stay out of search', async () => {
  const all = await rules();
  for (const source of ['/l/:path*', '/hesap/:path*', '/mesai/:path*', '/personel', '/personel/:path*']) {
    const headers = new Map(all.filter((r) => r.source === source).flatMap((r) => r.headers.map((h) => [h.key, h.value] as const)));
    assert.equal(headers.get('Referrer-Policy'), 'no-referrer', source);
    assert.match(headers.get('X-Robots-Tag') ?? '', /noindex/, source);
  }
});
