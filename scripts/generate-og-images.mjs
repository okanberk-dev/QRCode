#!/usr/bin/env node
// Renders one share picture (1200 × 630) per marketing page and language:
// graphite ground, the page's own H1 on the left with the lime pulse line
// under it, its photo in a rounded frame on the right.
//
//   public/images/og/{tr,en}/<key>.jpg
//   public/images/open-graph-{tr,en}.png         pages without their own picture
//   public/images/open-graph-rating-{tr,en}.jpg  shared rating links (/r/<slug>)
//   src/lib/seo/og-images.generated.json   keys that exist (read by ogImage())
//
// <key> is the path with dashes ("features/menu" → "features-menu"). Pages
// without a picture here keep the site-wide one (legal texts); blog posts
// share their cover photo.
//
// The titles are read from a running copy of the site, so the picture always
// says what the page says:
//   node scripts/generate-og-images.mjs [http://localhost:3000] [--only=pricing,faq]
// The last two kinds are named "site" and "rating" in --only.
//
// Clash Display is rendered into the picture by the browser from the site's
// own font file; the font file is not converted or embedded (CLAUDE.md §11).

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { walkPublicRoutes } from './generate-public-routes.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public/images/og');
const LIST = path.join(ROOT, 'src/lib/seo/og-images.generated.json');
const SITE = path.join(ROOT, 'public/images/site');

const args = process.argv.slice(2);
const base = (args.find((a) => !a.startsWith('--')) ?? 'http://localhost:3000').replace(/\/$/, '');
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');

// Photo for pages whose first registry picture is missing or fits worse.
const PHOTO = {
  '': 'masa-karti-kafe-dikey',
  blog: 'yorum-linki',
  // Five cards in a row do not fit the upright half of the picture.
  faq: 'yorum-telefon',
  'google-compliance': 'google-profil-2',
  features: 'qr-seti',
  glossary: 'pulse-ai-taslak',
  help: 'adisyon-kabi',
  'how-it-works': 'masa-karti-kafe-dikey',
  integrations: 'cok-platform',
  press: 'qr-seti',
  pricing: 'analitik-bloklar',
  roi: 'zaman',
  'help/category/getting-started': 'masa-karti-kafe-dikey',
  'help/category/qr-codes': 'qr-seti',
  'help/category/review-management': 'yorum-telefon',
  'help/category/integrations': 'cok-platform',
  'help/category/team-roles': 'subeler-maket',
  'help/category/billing': 'analitik-bloklar',
  'help/category/security-kvkk': 'zarf',
};

// Which part of a photo the almost square frame keeps; the rest is chosen by
// sharp ("attention"), which cuts these objects at the edge.
const CROP = {
  zarf: 'centre',
  'cok-platform': 'centre',
  'subeler-maket': 'centre',
  'google-profil-2': 'centre',
  'qr-seti': 'centre',
  'analitik-bloklar': 'right',
};

// Pictures that belong to no page.
const EXTRA = {
  site: {
    title: { tr: 'Google yorumlarınızı QR kodla toplayın', en: 'Collect Google reviews with a QR code' },
    photo: 'masa-karti-kafe',
    // Blog posts and old links hold this .png address.
    write: (shot, locale) => shot.png({ palette: true, colours: 256, dither: 0.9, compressionLevel: 9 }).toFile(path.join(ROOT, `public/images/open-graph-${locale}.png`)),
  },
  rating: {
    title: { tr: 'Bugünkü deneyimini puanla', en: 'Rate your visit today' },
    photo: 'masa-karti-kafe-dikey',
    write: (shot, locale) => jpeg(shot).toFile(path.join(ROOT, `public/images/open-graph-rating-${locale}.jpg`)),
  },
};

const images = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/lib/seo/page-images.generated.json'), 'utf8'));
const legal = new Set(
  walkPublicRoutes().filter((route) =>
    fs.readFileSync(path.join(ROOT, 'src/app/[locale]', route, 'page.tsx'), 'utf8').includes('legalRoute('),
  ),
);
const categories = [...fs.readFileSync(path.join(ROOT, 'src/lib/help-categories.ts'), 'utf8').matchAll(/^    slug: '([a-z-]+)'/gm)].map(
  (m) => `help/category/${m[1]}`,
);

const keyOf = (route) => route.replace(/\//g, '-') || 'home';
const routes = [...walkPublicRoutes().filter((route) => !legal.has(route)), ...categories].filter(
  (route) => !only || only.includes(keyOf(route)),
);

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
/** Heading HTML → plain text. Entities in one pass, so none is decoded twice. */
const decode = (text) =>
  text
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (match, hex, code, name) => {
      if (name) return NAMED[name.toLowerCase()] ?? match;
      return String.fromCodePoint(hex ? parseInt(hex, 16) : Number(code));
    })
    .replace(/\s+/g, ' ')
    .trim();

async function titleOf(locale, route) {
  const res = await fetch(`${base}/${locale}${route ? `/${route}` : ''}`, { redirect: 'manual' });
  if (res.status !== 200) throw new Error(`${locale}/${route}: HTTP ${res.status}`);
  const h1 = (await res.text()).match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  if (!h1) throw new Error(`${locale}/${route}: no H1`);
  return decode(h1[1]);
}

const jpeg = (picture) => picture.jpeg({ quality: 84, mozjpeg: true, chromaSubsampling: '4:4:4' });

function photoFor(locale, route) {
  const name = EXTRA[route]?.photo ?? PHOTO[route] ?? images[route]?.[0];
  if (!name) throw new Error(`${route}: no photo, add one to PHOTO`);
  const own = path.join(SITE, locale === 'en' ? 'en' : '', `${name}.jpg`);
  return fs.existsSync(own) ? own : path.join(SITE, `${name}.jpg`);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
// Any marketing page brings the site's fonts; its markup is then replaced.
await page.goto(`${base}/tr/kvkk`, { waitUntil: 'load' });
// The site reserves a scrollbar lane; in a picture it would be a white strip.
await page.addStyleTag({ content: 'html{scrollbar-gutter:auto!important;overflow:hidden!important}' });
await page.waitForTimeout(500);

const FRAME = { width: 568, height: 582 };

/** Draws one picture and returns it as a sharp image. */
async function draw(locale, route, title) {
  const source = photoFor(locale, route);
  const photo = await sharp(source)
    .resize(FRAME.width, FRAME.height, { fit: 'cover', position: CROP[path.basename(source, '.jpg')] ?? 'attention' })
    .jpeg({ quality: 92 })
    .toBuffer();
  await page.evaluate(
    ({ title, photo, frame }) => {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#0a0a0a;color:#fff;font-family:var(--font-inter)';
      wrap.innerHTML = `<img alt="" src="${photo}" style="position:absolute;right:24px;top:24px;width:${frame.width}px;height:${frame.height}px;border-radius:36px;display:block">
          <div style="position:absolute;left:60px;top:54px;display:flex;align-items:center;gap:13px;font-size:31px;font-weight:600;letter-spacing:-.01em">
            <svg width="46" height="46" viewBox="0 0 64 64" fill="none"><path d="M10 14Q10 8 16 8H48Q54 8 54 14V36Q54 42 48 42H30L22 52V42H16Q10 42 10 36Z" stroke="#fff" stroke-width="3.4" stroke-linejoin="round"/><path d="M15 26H22L25 18 30 34 34 22 38 28H49" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="54" cy="10" r="5" fill="#c6f24e"/></svg>Buaze</div>
          <p id="og-title" style="position:absolute;left:60px;bottom:150px;width:512px;margin:0;font-family:var(--font-clash-display);font-weight:500;line-height:1.05;letter-spacing:-.028em;text-wrap:balance"></p>
          <svg style="position:absolute;left:0;bottom:92px" width="608" height="44" viewBox="0 0 608 44" fill="none"><path d="M0 24H352l10-6 9 6h16l8 14 14-34 13 32 8-12h178" stroke="#c6f24e" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <p style="position:absolute;left:60px;bottom:46px;margin:0;font-size:24px;color:#a3a3a3">buaze.com</p>`;
      document.body.replaceChildren(wrap);
      const el = wrap.querySelector('#og-title');
      el.textContent = title;
      // Largest size that keeps the title inside its column.
      for (let size = 72; size >= 36; size -= 2) {
        el.style.fontSize = `${size}px`;
        if (el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().height <= 330) break;
      }
    },
    { title, photo: `data:image/jpeg;base64,${photo.toString('base64')}`, frame: FRAME },
  );
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
  });
  return sharp(await page.screenshot({ type: 'png' }));
}

const done = new Set(only ? JSON.parse(fs.readFileSync(LIST, 'utf8')) : []);
let bytes = 0;
for (const locale of ['tr', 'en']) {
  fs.mkdirSync(path.join(OUT, locale), { recursive: true });
  for (const [name, extra] of Object.entries(EXTRA)) {
    if (only && !only.includes(name)) continue;
    bytes += (await extra.write(await draw(locale, name, extra.title[locale]), locale)).size;
  }
  for (const route of routes) {
    const picture = await draw(locale, route, await titleOf(locale, route));
    bytes += (await jpeg(picture).toFile(path.join(OUT, locale, `${keyOf(route)}.jpg`))).size;
    done.add(keyOf(route));
  }
}
await browser.close();
fs.writeFileSync(LIST, `${JSON.stringify([...done].sort(), null, 2)}\n`);
console.log(`[generate-og-images] ${routes.length} pages × 2 languages, ${(bytes / 1e6).toFixed(1)} MB`);
