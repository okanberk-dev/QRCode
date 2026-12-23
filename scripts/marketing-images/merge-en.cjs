// final/<name>.png (Turkish) + part-en/<name>.png (localized region) → final-en/<name>.png, soft edge
// usage: node merge-en.cjs [name...]
const REPO = process.env.REPO || require('path').resolve(__dirname, '../..');
const sharp = require(REPO + '/node_modules/sharp'); const fs = require('fs');
(async () => { fs.mkdirSync('final-en', { recursive: true }); for (const f of fs.readdirSync('part-en').filter((x) => x.endsWith('.png') && (process.argv.length < 3 || process.argv.includes(x.slice(0, -4))))) { const n = f.slice(0, -4); if (!fs.existsSync(`final/${n}.png`)) continue; const { w, h, box } = JSON.parse(fs.readFileSync(`part-en/${n}.json`)); const F = 14;
  const x0 = Math.round(box[0] * w) + (box[0] > 0 ? 2 : -F), x1 = Math.round(box[2] * w) - (box[2] < 1 ? 2 : -F), y0 = Math.round((1 - box[3]) * h) + (box[3] < 1 ? 2 : -F), y1 = Math.round((1 - box[1]) * h) - (box[1] > 0 ? 2 : -F);
  const mask = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect x="${x0 + F}" y="${y0 + F}" width="${x1 - x0 - 2 * F}" height="${y1 - y0 - 2 * F}" rx="10" fill="#fff"/></svg>`)).blur(F / 2.4).extractChannel('alpha').toBuffer();
  const rgb = await sharp(`part-en/${f}`).removeAlpha().png().toBuffer(); // on its own: sharp drops alpha after joining channels
  const part = await sharp(rgb).joinChannel(mask).png().toBuffer();
  await sharp(`final/${n}.png`).removeAlpha().composite([{ input: part }]).png().toFile(`final-en/${n}.png`); console.log('merged', n); } })();
