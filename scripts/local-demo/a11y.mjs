// node a11y.mjs [--as owner] [--vp 390] [--j 2] "path==name" … : text contrast, touch areas and sideways scroll per page
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const L = path.join(os.tmpdir(), 'buaze-local'), B = 'http://localhost:3000';
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args.splice(i, 2)[1]; };
const as = opt('as', 'owner'), vps = opt('vp', '390').split(',').map(Number), jobs = Number(opt('j', '2'));
const browser = await chromium.launch();
const audit = () => {
  const parse = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return null; const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r, g, b, a }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
  const bgOf = (el) => { const stack = []; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.backgroundImage !== 'none' && /url|gradient/.test(s.backgroundImage)) return null; const c = parse(s.backgroundColor); if (c && c.a > 0) { stack.push(c); if (c.a === 1) break; } } let base = { r: 255, g: 255, b: 255, a: 1 }; for (const c of stack.reverse()) base = over(c, base); return base; };
  const seen = new Map(), small = new Map();
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const text = n.textContent.trim(); const el = n.parentElement; if (!text || !el || el.closest("nextjs-portal, .tsqd-parent-container, script, style, noscript, .pn-dock-tab, .pn-nav-item")) continue;
    const r = document.createRange(); r.selectNodeContents(n); const box = r.getBoundingClientRect(); if (box.width < 2 || box.height < 2) continue;
    const s = getComputedStyle(el); if (s.visibility !== 'visible' || Number(s.opacity) === 0) continue;
    if (el.closest(':disabled,[aria-disabled="true"]')) continue;
    const c = parse(s.color); const bg = bgOf(el); if (!c || !bg) continue;
    const fg = over(c, bg); const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x); const ratio = (a + 0.05) / (b + 0.05);
    const size = parseFloat(s.fontSize), large = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5) - 0.02) { const key = `${s.color} on rgb(${[bg.r, bg.g, bg.b].map(Math.round)})`; if (!seen.has(key)) seen.set(key, { ratio: ratio.toFixed(2), n: 0, text: text.slice(0, 40), cls: String(el.className?.baseVal ?? el.className).slice(0, 90) }); seen.get(key).n += 1; }
    if (size < 12) { const key = `${size}px`; small.set(key, `${small.get(key)?.split(' ×')[0] ?? text.slice(0, 24)}`); }
  }
  const touch = [];
  if (innerWidth < 700) for (const el of document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=tab], [role=radio], [role=switch]')) {
    if (el.closest('nextjs-portal, .tsqd-parent-container')) continue;
    const b = el.getBoundingClientRect(); const s = getComputedStyle(el); if (b.width < 2 || b.height < 2 || s.visibility !== 'visible' || s.pointerEvents === 'none') continue;
    if (el.tagName === 'A' && s.display === 'inline') continue;
    let h = b.height, w = b.width; for (const p of ['::before', '::after']) { const q = getComputedStyle(el, p); if (q.content !== 'none' && q.position === 'absolute') { const num = (v) => parseFloat(v) || 0; h = Math.max(h, b.height - num(q.top) - num(q.bottom)); w = Math.max(w, b.width - num(q.left) - num(q.right)); } }
    const label = el.closest('label')?.getBoundingClientRect(); if (label) { h = Math.max(h, label.height); w = Math.max(w, label.width); }
    if (h < 43 || w < 43) touch.push(`${Math.round(w)}x${Math.round(h)} ${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 32)}"`);
  }
  return { wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, contrast: [...seen].map(([k, v]) => `${v.ratio} ×${v.n} ${k} "${v.text}" .${v.cls}`), small: [...small].map(([k, v]) => `${k} "${v}"`), touch: [...new Set(touch)].slice(0, 14) };
};
const work = vps.flatMap((vp) => args.map((a) => ({ vp, path: a.split('==')[0], name: a.split('==')[1] ?? a })));
const run = async () => { for (let job = work.shift(); job; job = work.shift()) {
  const ctx = await browser.newContext({ baseURL: B, storageState: as === 'none' ? undefined : `${L}/state-${as}.json`, viewport: { width: job.vp, height: job.vp < 700 ? 844 : 900 }, isMobile: job.vp < 700, hasTouch: job.vp < 700, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', reducedMotion: 'reduce' });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
  try { const res = await page.goto(job.path, { waitUntil: 'load', timeout: 90_000 }); await page.waitForTimeout(1800); const r = await page.evaluate(audit);
    console.log(`\n## ${job.name} @${job.vp} ${res?.status()}${r.wide > 0 ? ` SIDEWAYS ${r.wide}px` : ''}${errs.length ? ` ERR ${errs[0]}` : ''}`); r.contrast.forEach((x) => console.log('  contrast', x)); r.small.forEach((x) => console.log('  small', x)); r.touch.forEach((x) => console.log('  touch', x));
  } catch (e) { console.log(`\n## ${job.name} @${job.vp} FAILED ${e.message.slice(0, 120)}`); }
  await ctx.close(); } };
await Promise.all(Array.from({ length: jobs }, run)); await browser.close();
