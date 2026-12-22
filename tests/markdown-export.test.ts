import { test } from 'node:test';
import assert from 'node:assert/strict';
import { helpBodyToMarkdown, htmlToMarkdown, markdownDocument, markdownHeaders } from '../src/lib/seo/markdown';
import { getStaticHelpArticles } from '../src/lib/help-articles';

test('article HTML becomes readable Markdown with absolute links', () => {
  const md = htmlToMarkdown(
    [
      '<p>Buaze&#039;de <strong> kısa </strong>bir <em>not</em> &amp; <code>g.page/r/</code>.</p>',
      '<h2>Başlık</h2>',
      '<p><a href="/tr/pricing">Fiyatlar</a> ve <a href="https://example.com/a">kaynak</a><br>ikinci satır</p>',
      '<ul><li>Bir</li><li>İki<ul><li>iç</li></ul></li></ul>',
      '<ol><li>Önce</li><li>Sonra</li></ol>',
      '<blockquote><p>Alıntı</p></blockquote>',
      '<p><img src="https://example.com/x.png" alt="ekran"></p>',
    ].join('\n'),
  );
  assert.equal(
    md,
    [
      "Buaze'de **kısa** bir *not* & `g.page/r/`.",
      '## Başlık',
      '[Fiyatlar](https://www.buaze.com/tr/pricing) ve [kaynak](https://example.com/a)\nikinci satır',
      '- Bir\n- İki\n  - iç',
      '1. Önce\n2. Sonra',
      '> Alıntı',
    ].join('\n\n'),
  );
});

test('figure markers and scripts are dropped, headings can be pushed down', () => {
  const md = htmlToMarkdown('<h2>Bir</h2><p>Metin [[figure:rating-flow]] devam.</p><script>alert(1)</script>', 2);
  assert.equal(md, '#### Bir\n\nMetin devam.');
});

test('comments, scripts, styles and drawings never reach the Markdown', () => {
  assert.equal(htmlToMarkdown('<p>Bir<!-- <b>gizli</b> --> iki</p><!-- sonu yok <p>kaybolur</p>'), 'Bir iki');
  assert.equal(
    htmlToMarkdown('<p>Bir</p><SCRIPT>if (a < b) { x("<p>hayır</p>") }</SCRIPT ><style>p{}</style><p>iki <svg><path/><text>x</text></svg>üç</p>'),
    'Bir\n\niki üç',
  );
  assert.doesNotMatch(htmlToMarkdown('<p>a</p><scr<script>x</script>ipt>alert(1)</script><p>b</p>'), /<script/i);
});

test('escaped angle brackets stay text', () => {
  assert.equal(htmlToMarkdown('<p>&lt;script&gt; yazın, 3 &lt; 5</p>'), '&lt;script> yazın, 3 < 5');
  assert.equal(htmlToMarkdown('<p><code>&lt;b&gt;</code></p>'), '`<b>`');
});

test('unclosed and stray tags do not lose text', () => {
  assert.equal(htmlToMarkdown('<p>Bir <strong>iki</p><p>üç</em></p>'), 'Bir **iki**\n\nüç');
  assert.equal(htmlToMarkdown('5 < 6 ve 7 > 2'), '5 < 6 ve 7 > 2');
});

test('every help article exports to Markdown without site-relative links', () => {
  for (const locale of ['tr', 'en'] as const) {
    for (const article of getStaticHelpArticles(locale)) {
      assert.ok(article.bodyStruct, article.slug);
      const md = helpBodyToMarkdown(article.bodyStruct, locale);
      assert.doesNotMatch(md, /\]\(\//, `${locale}/${article.slug} has a relative link`);
      assert.doesNotMatch(md, /undefined|<\/?[a-z]+>/, `${locale}/${article.slug} has leftovers`);
      for (const section of article.bodyStruct.sections) assert.ok(md.includes(`## ${section.title}`));
      for (const item of article.bodyStruct.faq) assert.ok(md.includes(`### ${item.q}`));
    }
  }
});

test('a Markdown file starts with the title and names its page', () => {
  const doc = markdownDocument({
    locale: 'tr',
    title: 'Hızlı kurulum',
    summary: 'Özet.',
    path: '/tr/help/quick-start',
    updated: new Date('2026-12-22T10:00:00Z'),
    body: 'Metin.',
  });
  assert.equal(
    doc,
    '# Hızlı kurulum\n\n> Özet.\n\n- Sayfa: https://www.buaze.com/tr/help/quick-start\n- Güncelleme: 2026-12-22\n- Yayıncı: Buaze (https://www.buaze.com)\n\nMetin.\n',
  );
});

test('the HTML page stays the canonical address', () => {
  assert.deepEqual(markdownHeaders('/en/blog/x'), {
    'Content-Type': 'text/markdown; charset=utf-8',
    Link: '<https://www.buaze.com/en/blog/x>; rel="canonical"',
  });
});
