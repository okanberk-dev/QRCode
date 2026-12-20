import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildQrPerformance,
  formatQrPercent,
  normalizeQrLabel,
  parseQrPerformanceDays,
  qrInsightText,
  qrPointLabel,
} from '../src/lib/qr-performance';

const empty = { scans: [], ratings: [], redirects: [], lows: [], createdLabels: [] };

test('days: only 7 / 30 / 90, anything else falls back to 30', () => {
  assert.equal(parseQrPerformanceDays('7'), 7);
  assert.equal(parseQrPerformanceDays('90'), 90);
  assert.equal(parseQrPerformanceDays('365'), 30);
  assert.equal(parseQrPerformanceDays(null), 30);
  assert.equal(parseQrPerformanceDays('abc'), 30);
});

test('labels normalise like the scan recorder (trim, empty → null)', () => {
  assert.equal(normalizeQrLabel('  kasa '), 'kasa');
  assert.equal(normalizeQrLabel('   '), null);
  assert.equal(normalizeQrLabel(null), null);
});

test('rows merge scans, ratings, redirects and low ratings per label', () => {
  const report = buildQrPerformance({
    scans: [
      { label: 'kasa', count: 40, lastAt: '2026-12-18T10:00:00Z' },
      { label: '3', count: 10, lastAt: '2026-12-17T10:00:00Z' },
      { label: null, count: 5, lastAt: null },
    ],
    ratings: [
      { label: 'kasa', count: 8, avg: 4.5 },
      { label: '3', count: 4, avg: 3 },
    ],
    redirects: [{ label: 'kasa', count: 6 }],
    lows: [{ label: '3', count: 2 }],
    createdLabels: ['kasa', '3', 'teras'],
  });
  assert.deepEqual(
    report.rows.map((r) => r.label),
    ['kasa', '3', null, 'teras'],
  );
  const kasa = report.rows[0];
  assert.equal(kasa.scans, 40);
  assert.equal(kasa.ratings, 8);
  assert.equal(kasa.redirects, 6);
  assert.equal(kasa.privateFeedback, 2);
  assert.equal(kasa.conversion, 0.2);
  assert.equal(kasa.avgRating, 4.5);
  assert.equal(kasa.hasQr, true);
  const teras = report.rows.find((r) => r.label === 'teras');
  assert.ok(teras);
  assert.equal(teras.scans, 0);
  assert.equal(teras.conversion, null);

  assert.equal(report.totals.scans, 55);
  assert.equal(report.totals.ratings, 12);
  // (8 × 4.5 + 4 × 3) / 12 = 4.0
  assert.equal(report.totals.avgRating, 4);
});

test('conversion is capped at 100 % (ratings can outnumber deduped scans)', () => {
  const report = buildQrPerformance({
    ...empty,
    scans: [{ label: 'kasa', count: 2, lastAt: null }],
    ratings: [{ label: 'kasa', count: 5, avg: 5 }],
  });
  assert.equal(report.rows[0].conversion, 1);
  assert.equal(report.totals.conversion, 1);
});

test('two raw labels that normalise to one are merged with a weighted average', () => {
  const report = buildQrPerformance({
    ...empty,
    ratings: [
      { label: '5', count: 1, avg: 1 },
      { label: ' 5 ', count: 3, avg: 5 },
    ],
  });
  assert.equal(report.rows.length, 1);
  assert.equal(report.rows[0].ratings, 4);
  assert.equal(report.rows[0].avgRating, 4);
});

test('insights: unscanned QR, top point, low rating rate, low average', () => {
  const report = buildQrPerformance({
    scans: [
      { label: 'kasa', count: 50, lastAt: null },
      { label: 'bahce', count: 25, lastAt: null },
    ],
    ratings: [
      { label: 'kasa', count: 3, avg: 4.7 },
      { label: 'bahce', count: 10, avg: 2.9 },
    ],
    redirects: [],
    lows: [],
    createdLabels: ['kasa', 'bahce', '12'],
  });
  const kinds = report.insights.map((i) => i.kind);
  assert.deepEqual(kinds, ['unscanned', 'top', 'low_conversion', 'low_rating']);
  const texts = report.insights.map((i) => qrInsightText(i, 'tr'));
  assert.match(texts[0], /Masa 12 bu dönemde hiç okutulmadı/);
  assert.match(texts[1], /kasa \(50 okutma\)/);
  assert.match(texts[2], /kasa çok okutuluyor ama puan verme oranı düşük \(%6\)/);
  assert.match(texts[3], /bahce noktasından gelen puanlar düşük \(ortalama 2,9/);
});

test('no insight noise on small numbers', () => {
  const report = buildQrPerformance({
    ...empty,
    scans: [{ label: 'kasa', count: 5, lastAt: null }],
    ratings: [{ label: 'kasa', count: 2, avg: 1 }],
  });
  assert.deepEqual(report.insights, []);
});

test('copy: numeric labels read as tables, the unlabelled bucket is named', () => {
  assert.equal(qrPointLabel('7', 'tr'), 'Masa 7');
  assert.equal(qrPointLabel('kasa', 'tr'), 'kasa');
  assert.equal(qrPointLabel(null, 'tr'), 'Etiketsiz QR ve bağlantı');
  assert.equal(qrPointLabel('7', 'en'), 'Table 7');
  assert.equal(formatQrPercent(0.256, 'tr'), '%26');
  assert.equal(formatQrPercent(0.256, 'en'), '26%');
  assert.equal(formatQrPercent(null, 'tr'), '—');
});
