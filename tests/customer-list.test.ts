/**
 * Customer groups and the list's period (src/lib/customers.ts,
 * src/lib/customer-list.ts). Pure parts only: no database.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CUSTOMER_GROUPS, computeSegment, customerGroupLabel, isCustomerSegment } from '../src/lib/customers';
import { parseCustomerPeriod } from '../src/lib/customer-list';
import { feedbackPointText } from '../src/lib/qr-performance';
import { parseSurveyRange, surveyRangeStart } from '../src/lib/survey-range';

test('every group has a name and a rule in both languages, once', () => {
  assert.deepEqual(CUSTOMER_GROUPS.map((g) => g.key), ['vip', 'loyal', 'new', 'risk', 'churned']);
  for (const g of CUSTOMER_GROUPS) {
    for (const text of [g.tr, g.en, g.ruleTr, g.ruleEn]) assert.ok(text.trim().length > 1);
    assert.equal(customerGroupLabel(g.key, 'tr'), g.tr);
    assert.equal(customerGroupLabel(g.key, 'en'), g.en);
    assert.ok(isCustomerSegment(g.key));
  }
  for (const other of ['all', '', 'VIP', null, undefined]) assert.equal(isCustomerSegment(other), false);
});

test('the rules on screen describe computeSegment', () => {
  const group = (visits: number, avgRating: number, daysSinceLastVisit: number) =>
    computeSegment({ visits, avgRating, daysSinceLastVisit });
  // "En az 5 kez puan vermiş, ortalaması 4 ve üstü"
  assert.equal(group(5, 4, 1), 'vip');
  assert.equal(group(4, 5, 1), 'loyal');
  assert.equal(group(5, 3.9, 1), 'loyal');
  // "En az 3 kez puan vermiş, gelmeye devam eden"
  assert.equal(group(3, 3, 90), 'loyal');
  // "Bir ya da iki kez puan vermiş": two bad ratings are still "Yeni"
  assert.equal(group(1, 1, 1), 'new');
  assert.equal(group(2, 1, 1), 'new');
  // "En az 3 kez puan vermiş, ortalaması 3’ün altında"
  assert.equal(group(3, 2.9, 1), 'risk');
  // "Birden çok kez puan vermiş ama 90 günden uzun süredir gelmeyen"
  assert.equal(group(2, 5, 91), 'churned');
  assert.equal(group(1, 5, 400), 'new');
});

test('the list opens with everyone; an unknown period is not a filter', () => {
  assert.equal(parseCustomerPeriod(undefined), 'all');
  assert.equal(parseCustomerPeriod('all'), 'all');
  assert.equal(parseCustomerPeriod('365d'), 'all');
  assert.equal(parseCustomerPeriod('30d'), '30d');
});

test('the QR point of one rating', () => {
  assert.equal(feedbackPointText('4', 'tr'), 'Masa 4');
  assert.equal(feedbackPointText('4', 'en'), 'Table 4');
  assert.equal(feedbackPointText(' Kasa ', 'tr'), 'Kasa');
  assert.equal(feedbackPointText('', 'tr'), null);
  assert.equal(feedbackPointText(null, 'tr'), null);
});

test('a survey period covers whole days in the business time zone', () => {
  const now = new Date('2026-12-22T19:30:00Z');
  assert.equal(surveyRangeStart('all', now), null);
  assert.equal(surveyRangeStart('7d', now)?.toISOString(), '2026-12-15T21:00:00.000Z');
  assert.equal(parseSurveyRange('90d', 'all'), '90d');
  assert.equal(parseSurveyRange('x', 'all'), 'all');
  assert.equal(parseSurveyRange(null, '30d'), '30d');
});
