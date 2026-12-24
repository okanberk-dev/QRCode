import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  attachQrStats,
  buildQrPerformance,
  formatQrPercent,
  normalizeQrLabel,
  parseQrPerformanceDays,
  percentOfText,
  qrInsightText,
  qrPointLabel,
  qrTotalsText,
  sumQrTotals,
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

const code = (id: string, tableNumber: string | null, createdAt = '2026-12-01T10:00:00.000Z', restaurantId = 'r1') => ({
  id,
  restaurantId,
  tableNumber,
  createdAt,
});

test('attachQrStats: each code gets its label numbers, most scanned first', () => {
  const report = buildQrPerformance({
    ...empty,
    scans: [
      { label: 'Teras', count: 5, lastAt: null },
      { label: '4', count: 12, lastAt: null },
    ],
    ratings: [{ label: '4', count: 6, avg: 4.5 }],
  });
  const { rows, rest } = attachQrStats([code('a', ' Teras '), code('b', '4'), code('c', 'Bar')], { r1: report });
  assert.deepEqual(rows.map((r) => r.item.id), ['b', 'a', 'c']);
  assert.equal(rows[0].stats?.ratings, 6);
  assert.equal(rows[2].stats, null);
  assert.deepEqual(rest, []);
});

test('attachQrStats: two codes with one label are counted once, next to each other', () => {
  const report = buildQrPerformance({
    ...empty,
    scans: [
      { label: 'Kasa', count: 7, lastAt: null },
      { label: 'Bar', count: 7, lastAt: null },
    ],
  });
  const { rows } = attachQrStats(
    [
      code('old', 'Kasa', '2026-10-01T00:00:00.000Z'),
      code('bar', 'Bar', '2026-11-01T00:00:00.000Z'),
      code('new', 'Kasa', '2026-12-01T00:00:00.000Z'),
    ],
    { r1: report },
  );
  assert.deepEqual(rows.map((r) => [r.item.id, r.countedAbove]), [['bar', false], ['new', false], ['old', true]]);
});

test('attachQrStats: numbers without a saved code are kept, other businesses never mix', () => {
  const one = buildQrPerformance({ ...empty, scans: [{ label: 'Kasa', count: 3, lastAt: null }, { label: null, count: 2, lastAt: null }] });
  const two = buildQrPerformance({ ...empty, scans: [{ label: 'Kasa', count: 9, lastAt: null }], createdLabels: ['Bos'] });
  const { rows, rest } = attachQrStats([code('a', 'Kasa')], { r1: one, r2: two, r3: undefined });
  assert.equal(rows[0].stats?.scans, 3);
  assert.deepEqual(rest.map((r) => [r.restaurantId, r.stats.label, r.stats.scans]), [['r1', null, 2], ['r2', 'Kasa', 9]]);
});

test('sumQrTotals: weighted average and one overall rating rate', () => {
  const a = buildQrPerformance({ ...empty, scans: [{ label: 'x', count: 10, lastAt: null }], ratings: [{ label: 'x', count: 5, avg: 5 }] });
  const b = buildQrPerformance({ ...empty, scans: [{ label: 'y', count: 30, lastAt: null }], ratings: [{ label: 'y', count: 15, avg: 3 }] });
  const t = sumQrTotals([a.totals, b.totals]);
  assert.equal(t.scans, 40);
  assert.equal(t.avgRating, 3.5);
  assert.equal(t.conversion, 0.5);
  assert.equal(sumQrTotals([]).conversion, null);
});

test('the period in one line, with the Turkish ending of the percentage', () => {
  assert.equal(qrTotalsText({ scans: 1322, ratings: 118, conversion: 0.37 }, 'tr'), "1.322 okutma, 118 puan, %37'si puan verdi");
  assert.equal(qrTotalsText({ scans: 322, ratings: 118, conversion: 0.37 }, 'en'), '322 scans, 118 ratings, 37% left a rating');
  // Ratings without a scan (old links): no percentage rather than a made-up one.
  assert.equal(qrTotalsText({ scans: 0, ratings: 3, conversion: null }, 'tr'), '0 okutma, 3 puan');
  assert.equal(qrTotalsText({ scans: 1, ratings: 1, conversion: 1 }, 'en'), '1 scan, 1 rating, 100% left a rating');
  assert.deepEqual(
    [0, 1, 3, 6, 9, 10, 20, 40, 50, 60, 90, 100].map(percentOfText),
    ["%0'ı", "%1'i", "%3'ü", "%6'sı", "%9'u", "%10'u", "%20'si", "%40'ı", "%50'si", "%60'ı", "%90'ı", "%100'ü"],
  );
});
