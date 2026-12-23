const REPO = process.env.REPO || require('path').resolve(__dirname, '../..');
const sharp = require(REPO + '/node_modules/sharp'); const fs = require('fs');
const EN = process.env.IMG_LANG === 'en'; const S = `${__dirname}/screens/${EN ? 'en' : 'tr'}/`; const OUT = EN ? 'scr-en' : 'scr'; const W = 1170, H = 2532, B = 141;
// [screenshot, name used in scenes.py, clock when the page itself shows a time]
const only = process.argv.slice(2);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [src, out, clock = '13:42'] of [['r-rate5', 'rate5'], ['r-rate', 'rate'], ['r-low', 'low'], ['loyalty', 'loyalty'], ['menu-top', 'menu'], ['menu-mid', 'menu2'], ['survey', 'survey'], ['panel-inbox-m', 'inbox'], ['panel-home-m', 'home'], ['panel-analytics-m', 'analytics'], ['mesai', 'mesai', '10:36']]) {
    if (only.length && !only.includes(out)) continue;
    const f = S + src + '.webp'; if (!fs.existsSync(f)) { continue; }
    const { data } = await sharp(f).extract({ left: 6, top: 2, width: 1, height: 1 }).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const [r, g, b] = data; const dark = (r * .3 + g * .59 + b * .11) < 140; const c = dark ? '#fff' : '#0a0a0a';
    const bar = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${B}"><rect width="100%" height="100%" fill="rgb(${r},${g},${b})"/><text x="126" y="98" font-family="Inter,Helvetica,Arial" font-weight="600" font-size="50" fill="${c}">${clock}</text><g fill="${c}"><rect x="880" y="82" width="9" height="16" rx="3"/><rect x="895" y="75" width="9" height="23" rx="3"/><rect x="910" y="67" width="9" height="31" rx="3"/><rect x="925" y="58" width="9" height="40" rx="3"/></g><g fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round"><path d="M958 74a34 34 0 0 1 46 0M968 85a20 20 0 0 1 26 0"/></g><circle cx="981" cy="95" r="5" fill="${c}"/><rect x="1026" y="60" width="74" height="37" rx="11" fill="none" stroke="${c}" stroke-opacity=".5" stroke-width="4"/><rect x="1032" y="66" width="52" height="25" rx="6" fill="${c}"/><rect x="1104" y="72" width="5" height="13" rx="2.5" fill="${c}" fill-opacity=".5"/></svg>`);
    const page = await sharp(f).extract({ left: 0, top: 0, width: W, height: H - B }).toBuffer();
    await sharp({ create: { width: W, height: H, channels: 3, background: '#000' } }).composite([{ input: page, left: 0, top: B }, { input: bar, left: 0, top: 0 }]).png().toFile(`${OUT}/${out}.png`); console.log(out);
  }
  // latte surface
  const latte = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><defs><radialGradient id="g"><stop offset="0" stop-color="#b9793f"/><stop offset=".72" stop-color="#9a5a28"/><stop offset=".93" stop-color="#74401b"/><stop offset="1" stop-color="#4d2810"/></radialGradient><filter id="b"><feTurbulence baseFrequency=".012" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="26"/><feGaussianBlur stdDeviation="4"/></filter></defs><rect width="1024" height="1024" fill="url(#g)"/><g filter="url(#b)" fill="none" stroke="#f1e2cb" stroke-linecap="round"><path d="M512 800C360 700 250 590 262 470c10-94 130-126 250-22 120-104 240-72 250 22 12 120-98 230-250 330z" fill="#f3e6d2" stroke="none"/><path d="M512 720C420 650 340 570 348 496c8-56 88-66 164 12 76-78 156-68 164-12 8 74-72 154-164 224z" stroke="#a9682f" stroke-width="15" opacity=".75"/><path d="M512 650C456 606 410 558 416 520c6-28 52-26 96 22 44-48 90-50 96-22 6 38-40 86-96 130z" stroke="#a9682f" stroke-width="12" opacity=".7"/></g></svg>`);
  await sharp(latte).png().toFile(`${OUT}/latte.png`);
})();
