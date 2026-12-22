// The clipboard model carries a made-up brand name on its clip; paint it over. Safe to run twice.
const REPO = process.env.REPO || require('path').resolve(__dirname, '../..');
const sharp = require(REPO + '/node_modules/sharp'); const fs = require('fs');
(async () => {
  const patch = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2=".15"><stop offset="0" stop-color="rgb(7,5,3)"/><stop offset="1" stop-color="rgb(4,2,1)"/></linearGradient><filter id="b" color-interpolation-filters="sRGB" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="1.1"/></filter></defs><polygon points="857,272 969,289 967,311 857,294" fill="url(#g)" filter="url(#b)"/></svg>');
  for (const dir of ['final', 'final-en']) { const f = `${dir}/denetim-listesi.png`; if (!fs.existsSync(f)) continue; const out = await sharp(f).composite([{ input: patch }]).png().toBuffer(); fs.writeFileSync(f, out); console.log('retouched', f); }
})();
