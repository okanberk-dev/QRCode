import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReviewLocale, submitErrorMessage } from '../src/app/r/[slug]/review-locale';

test('?hl= and the browser language are read the same way', () => {
  assert.equal(parseReviewLocale('en'), 'en');
  assert.equal(parseReviewLocale('en-GB'), 'en');
  assert.equal(parseReviewLocale('TR'), 'tr');
  assert.equal(parseReviewLocale('de-DE'), null);
  assert.equal(parseReviewLocale(''), null);
  assert.equal(parseReviewLocale(null), null);
});

test('a refused submission is explained in the language of the page', () => {
  const turkish = /[ğışçöüĞİŞÇÖÜ]/;
  for (const code of ['RATE_LIMIT_EXCEEDED', 'INVALID_EMAIL', 'RECAPTCHA_FAILED', 'SOMETHING_NEW', undefined]) {
    assert.doesNotMatch(submitErrorMessage(code, 'en'), turkish);
    assert.notEqual(submitErrorMessage(code, 'en'), submitErrorMessage(code, 'tr'));
  }
  assert.notEqual(submitErrorMessage('INVALID_EMAIL', 'en'), submitErrorMessage(undefined, 'en'));
});
