import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  appendWhatsAppText,
  buildWhatsAppMessage,
  formatWhatsAppNumber,
  normalizeWhatsAppUrl,
} from '../src/lib/whatsapp';

const url = (input: string) => {
  const result = normalizeWhatsAppUrl(input);
  return result.ok ? result.url : result.reason;
};

test('whatsapp: a number written the Turkish way gets its country code', () => {
  assert.equal(url('0555 111 22 33'), 'https://wa.me/905551112233');
  assert.equal(url('555 111 22 33'), 'https://wa.me/905551112233');
  assert.equal(url('+90 (555) 111-22-33'), 'https://wa.me/905551112233');
  assert.equal(url('905551112233'), 'https://wa.me/905551112233');
});

test('whatsapp: other countries and links stay as typed', () => {
  assert.equal(url('+1 (415) 555-2671'), 'https://wa.me/14155552671');
  // "+55…" is Brazil, not a Turkish mobile without its zero.
  assert.equal(url('+5511987654321'), 'https://wa.me/5511987654321');
  assert.equal(url('https://wa.me/905551112233'), 'https://wa.me/905551112233');
  assert.equal(url('https://api.whatsapp.com/send?phone=905551112233'), 'https://wa.me/905551112233');
});

test('whatsapp: what cannot be a number is refused', () => {
  assert.equal(url(''), 'EMPTY');
  assert.equal(url('12345'), 'TOO_SHORT');
  assert.equal(url('whatsapp numaram'), 'INVALID');
  // A landline without its country code would open the wrong country.
  assert.equal(url('0216 555 44 33'), 'INVALID');
});

test('whatsapp: the message fills its placeholders and goes into the link', () => {
  const message = buildWhatsAppMessage({
    template: '{restaurant_name}: {rating} {stars} ({reference_number})',
    restaurantName: 'Örnek Kafe',
    rating: 2,
    referenceNumber: 'AB12',
    locale: 'tr',
  });
  assert.equal(message, 'Örnek Kafe: 2 ★★ (AB12)');
  assert.equal(appendWhatsAppText('https://wa.me/905551112233', 'Merhaba'), 'https://wa.me/905551112233?text=Merhaba');
});

test('whatsapp: a saved link is shown as a number and reads back the same', () => {
  assert.equal(formatWhatsAppNumber('https://wa.me/905551112233'), '+90 555 111 22 33');
  assert.equal(formatWhatsAppNumber('https://wa.me/14155552671'), '+14155552671');
  assert.equal(formatWhatsAppNumber(''), '');
  assert.equal(formatWhatsAppNumber('https://example.com/x'), 'https://example.com/x');
  assert.equal(url(formatWhatsAppNumber('https://wa.me/905551112233')), 'https://wa.me/905551112233');
});
