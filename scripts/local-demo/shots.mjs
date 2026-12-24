// node shots.mjs --as owner --out dir [--vp 390,1440] [--fold] [--base url] path[=name] ...
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const flag = (k) => { const i = args.indexOf(`--${k}`); if (i < 0) return false; args.splice(i, 1); return true; };
const as = opt('as', 'none'), out = opt('out', 'shots'), vps = opt('vp', '390,1440').split(','), base = opt('base', 'http://localhost:3000'), conc = Number(opt('j', '4')), wait = Number(opt('wait', '700'));
const fold = flag('fold');
const S = path.join(os.tmpdir(), 'buaze-local');
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(S, { recursive: true });
const USERS = { owner: ['owner@test.local', '/api/auth/login'], single: ['tek@test.local', '/api/auth/login'], fresh: ['yeni@test.local', '/api/auth/login'], team: ['sef@test.local', '/api/auth/login'], customer: ['musteri@test.local', '/api/customer/auth/login'], newcustomer: ['bos@test.local', '/api/customer/auth/login'], staff: ['0532 111 00 02', '/personel/api/login'], admin: ['yerel', '/api/admin/login'] };
const browser = await chromium.launch();
let storageState;
if (as !== 'none') {
  const file = `${S}/state-${as}.json`;
  const fresh = fs.existsSync(file) && Date.now() - fs.statSync(file).mtimeMs < 6 * 3600_000;
  if (!fresh) {
    const ctx = await browser.newContext({ baseURL: base });
    const [email, url] = USERS[as];
    const res = await ctx.request.post(url, { data: as === 'admin' ? { username: email, password: 'Test1234!' } : as === 'staff' ? { who: email, password: 'Limon Kale 47', slug: 'demo-moda' } : { email, password: 'Test1234!' }, headers: { Origin: base } });
    if (!res.ok()) { console.error('login failed', res.status(), await res.text()); process.exit(1); }
    await ctx.storageState({ path: file });
    await ctx.close();
  }
  storageState = file;
}
const jobs = args.flatMap((a) => { const [p, name] = a.split('='.repeat(2)); return vps.map((vp) => ({ p, vp, name: name || p.replace(/^\/(tr|en)\/?/, '').replace(/[/?&=]+/g, '-').replace(/^-|-$/g, '') || 'home' })); });
const problems = [];
async function run({ p, vp, name }) {
  const w = Number(vp); const mobile = w < 700;
  const ctx = await browser.newContext({ baseURL: base, storageState, viewport: { width: w, height: mobile ? 844 : 900 }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', userAgent: mobile ? devices['iPhone 13'].userAgent : undefined });
  await ctx.addInitScript(() => { try { localStorage.setItem('bz_cookie_consent', JSON.stringify({ version: 2, essential: true, analytics: false, marketing: false, personalization: false, decidedAt: '2026-12-24T00:00:00Z' })); } catch {} });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 220)); });
  page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message.slice(0, 220)));
  try {
    const res = await page.goto(p, { waitUntil: 'load', timeout: 90_000 });
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(wait);
    const m = await page.evaluate(() => { const el = document.querySelector('#panel-main-content'); let sc = el; while (sc && getComputedStyle(sc).overflowY !== 'auto') sc = sc.parentElement; return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: sc ? sc.scrollHeight : 0, ch: sc ? sc.clientHeight : 0 }; });
    if (m.sw > m.cw + 1) errs.push(`OVERFLOW-X ${m.sw} > ${m.cw}`);
    if (!fold && !mobile && m.sh > m.ch + 4) { await page.setViewportSize({ width: w, height: Math.min(6000, 900 + (m.sh - m.ch)) }); await page.waitForTimeout(350); }
    await page.screenshot({ path: path.join(out, `${name}-${vp}.png`), fullPage: !fold });
    if (res && res.status() >= 400) errs.push(`HTTP ${res.status()}`);
  } catch (e) { errs.push('FAILED ' + e.message.slice(0, 200)); }
  if (errs.length) problems.push({ p, vp, errs: [...new Set(errs)].slice(0, 5) });
  await ctx.close();
}
const queue = [...jobs];
await Promise.all(Array.from({ length: conc }, async () => { while (queue.length) await run(queue.shift()); }));
await browser.close();
console.log(`${jobs.length} shots → ${out}`);
if (problems.length) console.log(JSON.stringify(problems, null, 1));
