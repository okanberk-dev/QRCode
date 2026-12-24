/**
 * The setup checklist of the owner home (src/lib/activation.ts): which steps
 * count as done, and that a business whose customers already rate through the
 * QR is not asked whether it printed the QR.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeActivation, QR_IS_OUT_AT, type ActivationInput, type ActivationStep } from '../src/lib/activation';

const input = (over: Partial<ActivationInput> = {}): ActivationInput => ({
  restaurant: {
    name: 'Örnek Kafe',
    category: 'cafe',
    googleReviewUrl: 'https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4',
    googleEnabled: true,
  },
  state: null,
  qrGenerationCount: 1,
  feedbackCount: 0,
  ...over,
});
const done = (i: ActivationInput, step: ActivationStep) => computeActivation(i).steps.find((s) => s.step === step)?.done;

test('a business that just opened still has to print its QR and get a rating', () => {
  const result = computeActivation(input());
  assert.deepEqual(result.steps.filter((s) => !s.done).map((s) => s.step), ['qr_printed_shared', 'first_feedback']);
  assert.equal(result.isComplete, false);
  assert.equal(result.percentage, 60);
});

test('the print step is done when the owner says so, or when ratings keep coming in', () => {
  assert.equal(done(input({ feedbackCount: QR_IS_OUT_AT - 1 }), 'qr_printed_shared'), false);
  assert.equal(done(input({ feedbackCount: QR_IS_OUT_AT }), 'qr_printed_shared'), true);
  assert.equal(done(input({ state: { qrPrintedSharedAt: new Date(), dismissedAt: null } }), 'qr_printed_shared'), true);
  assert.equal(computeActivation(input({ feedbackCount: QR_IS_OUT_AT })).isComplete, true);
});

test('a missing or broken Google link stays open however many ratings there are', () => {
  const restaurant = { ...input().restaurant, googleReviewUrl: null };
  assert.equal(done(input({ restaurant, feedbackCount: 200 }), 'google_link'), false);
  assert.equal(done(input({ restaurant: { ...restaurant, googleReviewUrl: 'https://example.com/x' } }), 'google_link'), false);
});
