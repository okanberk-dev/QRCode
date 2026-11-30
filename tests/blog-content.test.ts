import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeBlogContent } from '../src/lib/blog-content';

test('inline code survives sanitizing without attributes', () => {
  assert.equal(
    sanitizeBlogContent('<p>Link: <code onclick="alert(1)" class="x">https://example.com/?a=1</code></p>'),
    '<p>Link: <code>https://example.com/?a=1</code></p>',
  );
});

test('tags outside the allow-list are still removed', () => {
  assert.equal(sanitizeBlogContent('<p>a<script>alert(1)</script>b</p>'), '<p>ab</p>');
});
