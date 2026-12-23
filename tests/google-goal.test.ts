import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GOAL_MAX, goalOptions, planGoal, readRatingGoal } from '../src/lib/google-goal';

test('the number of reviews really lifts the average to the goal, and one fewer does not', () => {
  for (const now of [
    { average: 4.3, count: 100 },
    { average: 3.87, count: 23 },
    { average: 4.44, count: 512 },
    { average: 1, count: 1 },
  ]) {
    for (const { goal, reviewsNeeded } of goalOptions(now)) {
      const after = (k: number) => (now.average * now.count + 5 * k) / (now.count + k);
      assert.ok(after(reviewsNeeded) >= goal - 1e-9, `${now.average}/${now.count} → ${goal}`);
      if (reviewsNeeded > 1) assert.ok(after(reviewsNeeded - 1) < goal, `${now.average}/${now.count} → ${goal} is one too many`);
    }
  }
  assert.equal(planGoal(4.5, { average: 4.3, count: 100 }, null).reviewsNeeded, 40);
});

test('a goal counts as reached once Google shows it', () => {
  assert.equal(planGoal(4.5, { average: 4.46, count: 80 }, null).reached, true);
  assert.equal(planGoal(4.5, { average: 4.44, count: 80 }, null).reached, false);
});

test('the pace uses the recent average, not five stars', () => {
  const now = { average: 4.3, count: 100 };
  // 0.2 × 100 / (4.7 − 4.5) = 100 reviews at 10 a month.
  assert.deepEqual(planGoal(4.5, now, { count: 30, average: 4.7 }).pace, { kind: 'months', months: 10 });
  assert.deepEqual(planGoal(4.5, now, { count: 30, average: 4.5 }).pace, { kind: 'away' });
  assert.deepEqual(planGoal(4.5, now, { count: 30, average: 4.1 }).pace, { kind: 'away' });
  assert.equal(planGoal(4.5, now, { count: 4, average: 5 }).pace, null);
  assert.equal(planGoal(4.5, now, { count: 0, average: null }).pace, null);
});

test('options start one step above the shown rating and stop at 4.9', () => {
  assert.deepEqual(goalOptions({ average: 4.3, count: 100 }).map((o) => o.goal), [4.4, 4.5, 4.6, 4.7, 4.8]);
  assert.deepEqual(goalOptions({ average: 4.78, count: 100 }).map((o) => o.goal), [4.9]);
  assert.deepEqual(goalOptions({ average: 4.9, count: 100 }), []);
  assert.deepEqual(goalOptions({ average: 5, count: 3 }), []);
  assert.equal(goalOptions({ average: 1.2, count: 5 })[0].goal, 3);
});

test('only a goal between 3.0 and 4.9 is accepted', () => {
  assert.equal(readRatingGoal(4.5), 4.5);
  assert.equal(readRatingGoal(4.4500001), 4.5);
  assert.equal(readRatingGoal(GOAL_MAX), 4.9);
  for (const bad of [5, 2.9, 0, -1, Number.NaN, Number.POSITIVE_INFINITY, '4.5', null, undefined]) assert.equal(readRatingGoal(bad), null);
});
