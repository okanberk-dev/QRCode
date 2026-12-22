import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  QR_BATCH_MAX,
  QR_LABEL_MAX,
  cleanQrLabelInput,
  isValidQrLabel,
  normalizeQrLabelText,
  qrBatchIssue,
  qrBatchLabels,
  qrLabelKey,
} from '../src/lib/qr-labels';
import { reviewQrUrl } from '../src/lib/qr-link';
import { qrCodeName } from '../src/components/panel/qr/qr-shared';
import { isValidTableIdentifier } from '../src/lib/validations';

test('a label keeps what the owner typed, Turkish letters and spaces included', () => {
  assert.equal(cleanQrLabelInput('Bahçe 4'), 'Bahçe 4');
  assert.equal(cleanQrLabelInput('Şömine yanı'), 'Şömine yanı');
  assert.equal(cleanQrLabelInput('Teras '), 'Teras ', 'the space stays while the next word is typed');
  assert.equal(cleanQrLabelInput('Kat 2/Oda 4'), 'Kat 2-Oda 4');
  assert.equal(cleanQrLabelInput('<b>Kasa</b>'), 'bKasa-b');
  assert.equal(cleanQrLabelInput('🍕 Fırın'), 'Fırın');
  assert.equal(cleanQrLabelInput('x'.repeat(50)).length, QR_LABEL_MAX);
});

test('"Masa 4", "Table 4" and "4" are one table', () => {
  assert.equal(normalizeQrLabelText('Masa 4'), '4');
  assert.equal(normalizeQrLabelText('masa  4 '), '4');
  assert.equal(normalizeQrLabelText('Table 4'), '4');
  assert.equal(normalizeQrLabelText('4'), '4');
  assert.equal(normalizeQrLabelText('Teras 4'), 'Teras 4');
  assert.equal(normalizeQrLabelText('Masa-4'), 'Masa-4', 'older labels keep their name');
  assert.equal(normalizeQrLabelText('   '), null);
  assert.equal(normalizeQrLabelText(null), null);
  assert.equal(qrCodeName({ tableNumber: normalizeQrLabelText('Masa 4') }, 'tr'), 'Masa 4');
  assert.equal(qrCodeName({ tableNumber: normalizeQrLabelText('Masa 4') }, 'en'), 'Table 4');
});

test('the server accepts old and new labels, nothing that could break the link', () => {
  for (const ok of ['A1', 'VIP-3', '-1', 'Oda_204', 'Bahçe 4', 'ŞEF MASASI']) assert.ok(isValidQrLabel(ok), ok);
  for (const bad of ['', '  ', 'a&b=1', 'x'.repeat(21), 'a/b', 'a"b', 'a\nb']) assert.ok(!isValidQrLabel(bad), bad);
  assert.ok(isValidTableIdentifier(null));
  assert.ok(isValidTableIdentifier(''));
  assert.ok(isValidTableIdentifier('Bahçe 4'));
  assert.ok(!isValidTableIdentifier('a&platform=google'));
});

test('a row of tables: numbers for tables, the name for anything else', () => {
  assert.deepEqual(qrBatchLabels({ prefix: 'Masa', from: 1, to: 3 }), ['1', '2', '3']);
  assert.deepEqual(qrBatchLabels({ prefix: '', from: 9, to: 11 }), ['9', '10', '11']);
  assert.deepEqual(qrBatchLabels({ prefix: 'Teras ', from: 1, to: 2 }), ['Teras 1', 'Teras 2']);
  assert.deepEqual(qrBatchLabels({ prefix: 'Oda', from: 201, to: 203 }), ['Oda 201', 'Oda 202', 'Oda 203']);
  for (const label of qrBatchLabels({ prefix: 'Bahçe', from: 1, to: QR_BATCH_MAX })) assert.ok(isValidQrLabel(label), label);
});

test('a row of tables says what is wrong with it', () => {
  assert.equal(qrBatchIssue({ prefix: 'Masa', from: 1, to: 20 }), null);
  assert.equal(qrBatchIssue({ prefix: 'Masa', from: 0, to: 20 }), 'numbers');
  assert.equal(qrBatchIssue({ prefix: 'Masa', from: Number(''), to: 20 }), 'numbers');
  assert.equal(qrBatchIssue({ prefix: 'Masa', from: 5, to: 4 }), 'order');
  assert.equal(qrBatchIssue({ prefix: 'Masa', from: 1, to: QR_BATCH_MAX + 1 }), 'too_many');
  assert.equal(qrBatchIssue({ prefix: 'Bahçe yanı salon', from: 1, to: 2 }), null);
  assert.equal(qrBatchIssue({ prefix: 'Bahçe yanı salonlar', from: 1, to: 20 }), 'too_long');
  assert.deepEqual(qrBatchLabels({ prefix: 'Masa', from: 5, to: 4 }), []);
});

test('the link of a code survives a round trip', () => {
  const url = reviewQrUrl('https://www.buaze.com', 'ornek-kafe', { table: 'Bahçe 4', platform: 'google' });
  assert.equal(url, 'https://www.buaze.com/r/ornek-kafe?source=qr&table=Bah%C3%A7e%204&platform=google');
  assert.equal(new URL(url).searchParams.get('table'), 'Bahçe 4');
  assert.equal(reviewQrUrl('https://www.buaze.com', 'x'), 'https://www.buaze.com/r/x?source=qr');
});

test('an older "Masa-4" and a new "Masa 4" are the same spot', () => {
  for (const same of ['Masa-4', 'masa 4', 'Masa4', '4', 'Table 4']) assert.equal(qrLabelKey(same), '4', same);
  assert.equal(qrLabelKey('Teras-2'), 'teras-2');
  assert.notEqual(qrLabelKey('Teras 2'), qrLabelKey('Teras 3'));
  assert.equal(qrLabelKey(null), '');
});
