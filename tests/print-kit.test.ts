import { test } from 'node:test';
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import {
  A4,
  PRINT_KIT_FORMATS,
  PRINT_KIT_FORMAT_ORDER,
  escapeWifiValue,
  kitSheets,
  printKitWordingIssue,
  qrMatrixPath,
  readPrintKit,
  sheetMargins,
  validateWifi,
  wifiQrPayload,
} from '../src/lib/print-kit';

test('every format fits on an A4 sheet', () => {
  for (const id of PRINT_KIT_FORMAT_ORDER) {
    const f = PRINT_KIT_FORMATS[id];
    assert.ok(f.cols * f.cellW <= A4.w + 0.01, `${id} width`);
    assert.ok(f.rows * f.cellH <= A4.h + 0.01, `${id} height`);
    const m = sheetMargins(id);
    assert.ok(m.x >= 0 && m.y >= 0);
    if (id !== 'table_tent') assert.equal(f.perSheet, f.cols * f.rows);
  }
});

test('one code fills its sheet, several are printed once each', () => {
  assert.deepEqual(kitSheets('stand_card', 1), [[0, 0, 0, 0]]);
  assert.deepEqual(kitSheets('table_tent', 1), [[0]]);
  assert.deepEqual(kitSheets('stand_card', 6), [[0, 1, 2, 3], [4, 5]]);
  assert.deepEqual(kitSheets('table_tent', 3), [[0], [1], [2]]);
  assert.equal(kitSheets('sticker', 60).length, 5);
  assert.deepEqual(kitSheets('check_card', 0), []);
  for (const id of PRINT_KIT_FORMAT_ORDER) {
    const flat = kitSheets(id, 23).flat();
    assert.deepEqual(flat, Array.from({ length: 23 }, (_, i) => i), `${id}: every code exactly once`);
  }
});

test('Wi-Fi: special characters escaped, payload in the WIFI: format', () => {
  assert.equal(escapeWifiValue('a;b,c:d"e\\f'), 'a\\;b\\,c\\:d\\"e\\\\f');
  assert.equal(
    wifiQrPayload({ ssid: 'Kafe;Misafir', password: 'p:ass', security: 'WPA', hidden: false }),
    'WIFI:T:WPA;S:Kafe\\;Misafir;P:p\\:ass;;',
  );
  assert.equal(wifiQrPayload({ ssid: 'Açık', password: 'x', security: 'nopass', hidden: true }), 'WIFI:T:nopass;S:Açık;H:true;;');
});

test('Wi-Fi validation', () => {
  const ok = { ssid: 'Kafe', password: '12345678', security: 'WPA' as const, hidden: false };
  assert.equal(validateWifi(ok), null);
  assert.equal(validateWifi({ ...ok, ssid: '  ' }), 'ssid_missing');
  assert.equal(validateWifi({ ...ok, password: '123' }), 'password_wpa');
  assert.equal(validateWifi({ ...ok, password: '' }), 'password_missing');
  assert.equal(validateWifi({ ...ok, security: 'WEP', password: '1234' }), 'password_wep');
  assert.equal(validateWifi({ ...ok, security: 'nopass', password: '' }), null);
  assert.equal(validateWifi({ ...ok, ssid: 'ş'.repeat(20) }), 'ssid_long');
});

test('card wording: no star counts, no reward for a rating', () => {
  assert.equal(printKitWordingIssue('Deneyiminizi puanlayın'), null);
  assert.equal(printKitWordingIssue('Ücretsiz Wi-Fi için okutun'), null);
  assert.equal(printKitWordingIssue('Bize 5 yıldız verin'), 'stars');
  assert.equal(printKitWordingIssue('Give us five-star'), 'stars');
  assert.equal(printKitWordingIssue('Puan verene tatlı ikram'), 'reward');
  assert.equal(printKitWordingIssue('Leave a review, get a discount'), 'reward');
});

test('saved settings are read defensively', () => {
  const base = readPrintKit(null, 'tr');
  assert.equal(base.format, 'stand_card');
  assert.equal(readPrintKit('{not json', 'tr').format, 'stand_card');
  const v = readPrintKit(JSON.stringify({ format: 'nope', headline: 'x'.repeat(200), wifi: { security: 'ROT13', ssid: 5 } }), 'en');
  assert.equal(v.format, 'stand_card');
  assert.equal(v.headline.length, 40);
  assert.equal(v.wifi.security, 'WPA');
  assert.equal(v.wifi.ssid, '');
});

test('QR path: real QR codes become one path with merged runs and a quiet zone', () => {
  const qr = QRCode.create('https://www.buaze.com/r/ornek-kafe?source=qr', { errorCorrectionLevel: 'M' });
  const { d, size } = qrMatrixPath(qr.modules);
  assert.equal(size, qr.modules.size + 4);
  assert.match(d, /^M\d+ \d+h\d+v1h-\d+z/);
  // Every dark module is covered exactly once by the runs.
  let dark = 0;
  for (let r = 0; r < qr.modules.size; r++) for (let c = 0; c < qr.modules.size; c++) if (qr.modules.get(r, c)) dark++;
  const covered = [...d.matchAll(/h(\d+)v1/g)].reduce((sum, m) => sum + Number(m[1]), 0);
  assert.equal(covered, dark);
});
