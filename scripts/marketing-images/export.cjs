// final renders (or previews while they are missing) -> public/images/site/*.jpg
// usage: node export.cjs [name...] [--all]     every registered picture when no name is given
const REPO = process.env.REPO || require('path').resolve(__dirname, '../..');
const sharp = require(REPO + '/node_modules/sharp'); const fs = require('fs'); const path = require('path');
const OUT = REPO + '/public/images/site';
const only = process.argv.slice(2).filter((a) => a !== '--all');
const src = fs.readFileSync(REPO + '/src/components/marketing/ritim/media.ts', 'utf8');
const names = [...src.matchAll(/^  '?([a-z0-9-]+)'?: \{\n    w: (\d+),\n    h: (\d+),(\n    en: true,)?/gm)].map((m) => ({ n: m[1], w: +m[2], h: +m[3], en: !!m[4] })).filter(({ n }) => !only.length || only.includes(n));
(async () => {
  fs.mkdirSync(OUT + '/en', { recursive: true }); let done = [], prev = [];
  for (const { n, w, h, en } of names) for (const lang of en ? ['tr', 'en'] : ['tr']) {
    const f = lang === 'en' ? `final-en/${n}.png` : `final/${n}.png`; const p = `prev/${n}.png`; const out = `${OUT}/${lang === 'en' ? 'en/' : ''}${n}.jpg`;
    const from = fs.existsSync(f) ? f : fs.existsSync(`final/${n}.png`) ? `final/${n}.png` : p; if (!fs.existsSync(from)) { console.log('missing', n); continue; }
    (from === f ? done : prev).push(lang + ':' + n);
    if (fs.existsSync(out) && fs.statSync(out).mtimeMs > fs.statSync(from).mtimeMs && !process.argv.includes('--all')) continue;
    // gentle finishing: a little contrast and sharpening after the denoiser
    let img = sharp(from).resize(w, h, { fit: 'cover' }).linear(1.045, -4); if (from !== p) img = img.sharpen({ sigma: .7, m1: .4, m2: 1.1 });
    await img.jpeg({ quality: 82, mozjpeg: true, chromaSubsampling: '4:4:4' }).toFile(out);
  }
  console.log('final', done.length, 'preview', prev.length); const sz = fs.readdirSync(OUT).filter((f) => f.endsWith('.jpg')).map((f) => fs.statSync(path.join(OUT, f)).size); console.log('total MB', (sz.reduce((a, b) => a + b, 0) / 1e6).toFixed(1));
})();
