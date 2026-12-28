import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

/**
 * The rating screen (/r/[slug]), CLAUDE.md §19.1.3: a rating at or above the
 * owner's threshold opens the review page; below it the customer only sees
 * the private form. The site describes exactly that and never promises the
 * review link at every rating.
 */
const client = readFileSync('src/app/r/[slug]/ReviewClient.tsx', 'utf8');

describe('rating screen', () => {
  it('opens the review page only at or above the threshold', () => {
    assert.match(client, /if \(star >= redirectMinRating && !redirecting\) \{\s*setTimeout\(\(\) => triggerHighRedirect\(star\)/);
    // The one use of the review page address on the screen is the hand-off.
    assert.doesNotMatch(client, /href=\{targetPlatformUrl\}/);
  });

  it('never invites a customer below the threshold to a review page', () => {
    assert.doesNotMatch(client, /yorum yaz`|Write a review on|Google\\?'da paylaş|Share it on Google/);
    assert.match(client, /\{\(\(\) => \{\s*if \(isLow\) return null;\s*const externalEnabled/);
  });

  it('the site does not promise the review link at every rating', () => {
    const files = execFileSync('git', ['ls-files', 'src/app/[locale]', 'src/components', 'src/lib', 'public/llms.txt'], { encoding: 'utf8' })
      .split('\n')
      .filter((f) => /\.tsx?$/.test(f));
    const promise =
      /(yorum bağlantısı|yorum linki)[^.'"`]{0,20} (aynı ekranda|her puanda)|her müşteri [^.'"`]{0,30}yorum bağlantı|review link[^.'"`]{0,30}(on the same screen|at every rating|for every rating)|every customer sees [^.'"`]{0,20}review link/i;
    for (const file of files) {
      const hit = promise.exec(readFileSync(file, 'utf8'));
      assert.equal(hit, null, `${file}: ${hit?.[0]}`);
    }
  });
});
