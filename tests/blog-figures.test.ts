import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOG_FIGURE_KEYS,
  figureMarker,
  figurePlacementsFor,
  hasFigureMarkers,
  insertDefaultFigures,
  splitFigureContent,
  stripFigureMarkers,
} from '../src/lib/blog-figures';

const html = '<p>Giriş</p><h2 id="a">A</h2><p>a</p><h2 id="b">B</h2><p>b</p><h2>C</h2><p>c</p>';

test('unknown slug keeps content unchanged', () => {
  assert.equal(insertDefaultFigures(html, 'yok-boyle-bir-yazi'), html);
});

test('figures follow the opening paragraph of the n-th section, 0 = before the first heading', () => {
  // online-itibar-yonetimi-nedir → reply-inbox in the 3rd section
  const out = insertDefaultFigures(html, 'online-itibar-yonetimi-nedir');
  assert.ok(out.endsWith(`<h2>C</h2><p>c</p>${figureMarker('reply-inbox')}`));
  // A section that opens with a list (no paragraph) gets the figure under its heading.
  const listFirst = '<h2>A</h2><p>a</p><h2>B</h2><p>b</p><h2>C</h2><ul><li>x</li></ul><p>y</p>';
  assert.ok(insertDefaultFigures(listFirst, 'online-itibar-yonetimi-nedir').includes(`<h2>C</h2>${figureMarker('reply-inbox')}<ul>`));
  // google-isletme-profili… → google-profile at 0, qr-flow after the 10th (missing → skipped)
  const gbp = insertDefaultFigures(html, 'google-isletme-profili-nasil-optimize-edilir');
  assert.ok(gbp.startsWith(`<p>Giriş</p>${figureMarker('google-profile')}<h2 id="a">`));
  assert.equal(gbp.match(/\[\[figure:/g)?.length, 1);
});

test('two placements in one post keep their order', () => {
  const out = insertDefaultFigures(html, 'cok-platformlu-yorum-yonetimi'); // platform-links@3, qr-flow@4 (missing)
  assert.equal(out.match(/\[\[figure:/g)?.length, 1);
  const twice = insertDefaultFigures(html, 'qr-kod-ile-musteri-geri-bildirimi-toplama-rehberi'); // qr-flow@3, reply-inbox@6
  assert.equal(twice.match(/\[\[figure:/g)?.length, 1);
  const many = '<h2>1</h2><h2>2</h2><h2>3</h2><h2>4</h2><h2>5</h2><h2>6</h2>';
  const both = insertDefaultFigures(many, 'qr-kod-ile-musteri-geri-bildirimi-toplama-rehberi');
  assert.ok(both.indexOf('qr-flow') < both.indexOf('reply-inbox'));
  assert.ok(both.includes(`<h2>3</h2>${figureMarker('qr-flow')}<h2>4</h2>`));
  assert.ok(both.endsWith(`<h2>6</h2>${figureMarker('reply-inbox')}`));
});

test('hand-placed markers turn the defaults off', () => {
  const manual = `<p>x</p>${figureMarker('survey')}<h2>A</h2><h2>B</h2><h2>C</h2>`;
  assert.ok(hasFigureMarkers(manual));
  assert.equal(insertDefaultFigures(manual, 'online-itibar-yonetimi-nedir'), manual);
});

test('TR and EN versions of a post share placements', () => {
  assert.deepEqual(
    figurePlacementsFor('dijital-sadakat-karti-nasil-kurulur'),
    figurePlacementsFor('digital-loyalty-card-guide'),
  );
  for (const key of ['qr-menu-nasil-hazirlanir', 'how-to-create-a-qr-code-menu']) {
    for (const { figure } of figurePlacementsFor(key)) assert.ok(BLOG_FIGURE_KEYS.includes(figure));
  }
});

test('split keeps html around figures and drops unknown keys', () => {
  const segs = splitFigureContent(`<p>a</p><p> [[figure:qr-flow]] </p><p>b</p><p>[[figure:nope]]</p><p>c</p>`);
  assert.deepEqual(segs, [
    { kind: 'html', html: '<p>a</p>' },
    { kind: 'figure', figure: 'qr-flow' },
    { kind: 'html', html: '<p>b</p>' },
    { kind: 'html', html: '<p>c</p>' },
  ]);
  assert.deepEqual(splitFigureContent('<p>yalnız metin</p>'), [{ kind: 'html', html: '<p>yalnız metin</p>' }]);
  assert.deepEqual(splitFigureContent(figureMarker('survey')), [{ kind: 'figure', figure: 'survey' }]);
});

test('markers are removed from plain text', () => {
  assert.equal(stripFigureMarkers('bir [[figure:qr-menu]] iki').replace(/\s+/g, ' '), 'bir iki');
});

test('every scene has TR and EN copy', async () => {
  const { SCENE_COPY } = await import('../src/components/product-scenes/scene-copy');
  for (const key of BLOG_FIGURE_KEYS) {
    for (const lang of ['tr', 'en'] as const) {
      const text = SCENE_COPY[key][lang];
      assert.ok(text.title.trim().length > 0, `${key}/${lang} title`);
      assert.ok(text.body.trim().length > 20, `${key}/${lang} body`);
    }
  }
});
