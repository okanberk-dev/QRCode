#!/usr/bin/env node
// Renders one share picture (1200 × 630) per marketing page and language:
// the page's own H1 on the left, its photo on the right.
//
//   public/images/og/{tr,en}/<key>.jpg
//   src/lib/seo/og-images.generated.json   keys that exist (read by ogImage())
//
// <key> is the path with dashes ("features/menu" → "features-menu"). Pages
// without a picture here keep the site-wide one (legal texts); blog posts
// share their cover photo.
//
// The titles are read from a running copy of the site, so the picture always
// says what the page says:
//   node scripts/generate-og-images.mjs [http://localhost:3000] [--only=pricing,faq]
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

function photoFor(locale, route) {
  const name = PHOTO[route] ?? images[route]?.[0];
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

const done = new Set(only ? JSON.parse(fs.readFileSync(LIST, 'utf8')) : []);
let bytes = 0;
for (const locale of ['tr', 'en']) {
  fs.mkdirSync(path.join(OUT, locale), { recursive: true });
  for (const route of routes) {
    const title = await titleOf(locale, route);
    const photo = await sharp(photoFor(locale, route)).resize(540, 630, { fit: 'cover', position: 'attention' }).jpeg({ quality: 92 }).toBuffer();
    await page.evaluate(
      ({ title, photo }) => {
        const wrap = document.createElement('div');
        wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#fff;color:#0a0a0a;display:grid;grid-template-columns:660px 540px;font-family:var(--font-inter)';
        wrap.innerHTML = `<div style="padding:56px 48px 52px 64px;display:flex;flex-direction:column;min-width:0">
            <div style="display:flex;align-items:center;gap:14px;font-size:32px;font-weight:600;letter-spacing:-.01em">
              <svg width="46" height="46" viewBox="0 0 64 64" fill="none"><path d="M10 14Q10 8 16 8H48Q54 8 54 14V36Q54 42 48 42H30L22 52V42H16Q10 42 10 36Z" stroke="#0a0a0a" stroke-width="3.4" stroke-linejoin="round"/><path d="M15 26H22L25 18 30 34 34 22 38 28H49" stroke="#0a0a0a" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="54" cy="10" r="5" fill="#c6f24e"/></svg>Buaze</div>
            <p id="og-title" style="margin:auto 0 0;font-family:var(--font-clash-display);font-weight:500;line-height:1.06;letter-spacing:-.025em;text-wrap:balance"></p>
            <p style="margin:26px 0 0;font-size:25px;color:#525252">buaze.com</p>
          </div><img alt="" src="${photo}" style="width:540px;height:630px;display:block">`;
        document.body.replaceChildren(wrap);
        const el = wrap.querySelector('#og-title');
        el.textContent = title;
        // Largest size that keeps the title inside its column.
        for (let size = 70; size >= 38; size -= 2) {
          el.style.fontSize = `${size}px`;
          if (el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().height <= 340) break;
        }
      },
      { title, photo: `data:image/jpeg;base64,${photo.toString('base64')}` },
    );
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
    });
    const shot = await page.screenshot({ type: 'png' });
    const file = path.join(OUT, locale, `${keyOf(route)}.jpg`);
    await sharp(shot).jpeg({ quality: 80, mozjpeg: true, chromaSubsampling: '4:4:4' }).toFile(file);
    bytes += fs.statSync(file).size;
    done.add(keyOf(route));
  }
}
await browser.close();
fs.writeFileSync(LIST, `${JSON.stringify([...done].sort(), null, 2)}\n`);
console.log(`[generate-og-images] ${routes.length} pages × 2 languages, ${(bytes / 1e6).toFixed(1)} MB`);
