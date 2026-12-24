/** The admin plan form (src/lib/plan-form.ts): lira first, a year is ten months, plans on and off sale. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { AdminPlanRow } from '../src/lib/subscription-plans';
import {
  EMPTY_PLAN_FORM,
  movedPlan,
  planFormBody,
  planFormProblem,
  planToForm,
  plansBySale,
  yearFollowsMonth,
  yearOfTen,
  type PlanFormState,
} from '../src/lib/plan-form';

const standard: AdminPlanRow = {
  id: 'std',
  nameTr: 'Standart',
  nameEn: 'Standard',
  descriptionTr: 'a',
  descriptionEn: 'b',
  priceTry: 600,
  priceUsd: 12,
  priceYearlyTry: 6000,
  priceYearlyUsd: 120,
  period: 'month',
  featuresTr: ['bir', 'iki'],
  featuresEn: ['one', 'two'],
  buttonTextTr: 'Ücretsiz deneyin',
  buttonTextEn: 'Start free trial',
  buttonHref: '/auth/register',
  isActive: true,
  isFeatured: false,
  sortOrder: 10,
  discountActive: false,
  discountType: null,
  discountValue: null,
  discountLabelTr: null,
  discountLabelEn: null,
  paymentProvider: 'paynkolay',
  moduleKeys: ['externalPlatforms', 'menu', 'surveys'],
  modulesManaged: true,
  maxBusinesses: 1,
  extraBusinessPriceTry: 500,
  extraBusinessPriceUsd: 10,
  maxExtraBusinesses: 9,
  contactSales: false,
  createdAt: new Date('2026-12-24T10:00:00Z'),
  updatedAt: new Date('2026-12-24T10:00:00Z'),
};
const form = (patch: Partial<PlanFormState> = {}): PlanFormState => ({ ...planToForm(standard), ...patch });

test('a saved plan comes back unchanged', () => {
  const body = planFormBody(form());
  for (const key of [
    'nameTr', 'nameEn', 'priceTry', 'priceYearlyTry', 'priceUsd', 'priceYearlyUsd', 'maxBusinesses',
    'extraBusinessPriceTry', 'extraBusinessPriceUsd', 'maxExtraBusinesses', 'paymentProvider', 'contactSales',
    'modulesManaged', 'isActive', 'isFeatured', 'featuresTr', 'featuresEn', 'period',
  ] as const) {
    assert.deepEqual(body[key], standard[key], key);
  }
  assert.deepEqual([...(body.moduleKeys as string[])].sort(), [...standard.moduleKeys].sort());
  assert.equal(planFormProblem(form()), null);
});

test('a year is ten months until somebody writes another price', () => {
  assert.equal(yearOfTen('600'), '6000');
  assert.equal(yearOfTen(''), '');
  assert.equal(yearOfTen('altı yüz'), '');
  assert.equal(yearFollowsMonth('600', '6000'), true);
  assert.equal(yearFollowsMonth('600', ''), true);
  assert.equal(yearFollowsMonth('600', '5400'), false);
});

test('a plan with a price needs lira and dollars; a meeting needs neither', () => {
  assert.match(planFormProblem(form({ priceTry: '' })) ?? '', /TL/);
  assert.match(planFormProblem(form({ priceTry: '0' })) ?? '', /TL/);
  assert.match(planFormProblem(form({ priceUsd: '' })) ?? '', /dolar/);
  assert.match(planFormProblem(form({ extraBusinessPriceTry: '49,90' })) ?? '', /tam sayı/);
  assert.equal(planFormProblem(form({ sale: 'meeting', priceTry: '', priceUsd: '' })), null);
});

test('a plan sold by meeting is never charged by card and keeps no price', () => {
  const body = planFormBody(form({ sale: 'meeting' }));
  assert.equal(body.contactSales, true);
  assert.equal(body.paymentProvider, 'manual');
  assert.deepEqual([body.priceTry, body.priceUsd, body.priceYearlyTry, body.priceYearlyUsd], [0, 0, 0, 0]);
  assert.equal(body.maxExtraBusinesses, null);
  assert.equal(planToForm({ ...standard, contactSales: true, paymentProvider: 'manual' }).sale, 'meeting');
  assert.equal(planToForm({ ...standard, paymentProvider: 'manual' }).sale, 'manual');
});

test('a discount is a percentage, written only while it is on', () => {
  assert.equal(planFormBody(form({ discountPercent: '30' })).discountValue, null);
  assert.match(planFormProblem(form({ discountActive: true })) ?? '', /yüzdesini/);
  assert.match(planFormProblem(form({ discountActive: true, discountPercent: '100' })) ?? '', /100/);
  const saved = planFormBody(form({ discountActive: true, discountPercent: '20' }));
  assert.deepEqual([saved.discountType, saved.discountValue], ['percent', 20]);
  // An amount off would leave the dollar price at zero: the percentage has to be written anew.
  assert.equal(planToForm({ ...standard, discountActive: true, discountType: 'fixed', discountValue: 100 }).discountPercent, '');
});

test('a new plan starts as one business paid by card', () => {
  assert.equal(EMPTY_PLAN_FORM.sale, 'card');
  assert.equal(EMPTY_PLAN_FORM.maxBusinesses, '1');
  assert.notEqual(planFormProblem(EMPTY_PLAN_FORM), null);
});

const row = (id: string, sortOrder: number, isActive: boolean, createdAt: string) => ({ id, sortOrder, isActive, createdAt });

test('plans off sale stand apart; equal order numbers go by time in every time zone', () => {
  const plans = [
    row('general', 10, false, '2026-12-14T22:30:00Z'),
    row('starter', 10, false, '2026-05-03T00:00:00Z'),
    row('premium', 20, true, '2026-12-24T00:00:00Z'),
    row('standard', 10, true, '2026-12-24T00:00:00Z'),
  ];
  const { onSale, offSale } = plansBySale(plans);
  assert.deepEqual(onSale.map((p) => p.id), ['standard', 'premium']);
  assert.deepEqual(offSale.map((p) => p.id), ['starter', 'general']);
});

test('moving a plan writes only the numbers that change, also out of a tie', () => {
  const onSale = [row('a', 10, true, '2026-01-01'), row('b', 20, true, '2026-01-02'), row('c', 30, true, '2026-01-03')];
  assert.deepEqual(movedPlan(onSale, 'b', -1), [{ id: 'b', sortOrder: 10 }, { id: 'a', sortOrder: 20 }]);
  assert.deepEqual(movedPlan(onSale, 'a', -1), []);
  assert.deepEqual(movedPlan(onSale, 'c', 1), []);
  const tie = [row('a', 10, true, '2026-01-01'), row('b', 10, true, '2026-01-02')];
  assert.deepEqual(movedPlan(tie, 'b', -1), [{ id: 'a', sortOrder: 20 }]);
});
