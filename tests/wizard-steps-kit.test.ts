import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { StepHistory, stepOf } from '../src/lib/step-history';
import { DRAFT_DAYS, packDraft, unpackDraft } from '../src/lib/wizard-draft';
import { initialOf } from '../src/lib/initial';

/** A browser's entry list: `go` answers later, like the real one. */
function browser(before: unknown[] = [{ page: 'home' }], own: unknown = { page: 'wizard' }) {
  const entries: unknown[] = [...before, own];
  let index = entries.length - 1;
  let listener: ((state: unknown) => void) | null = null;
  const waiting: number[] = [];
  return {
    history: {
      get state() {
        return entries[index];
      },
      pushState(data: unknown) {
        entries.splice(index + 1);
        entries.push(data);
        index += 1;
      },
      replaceState(data: unknown) {
        entries[index] = data;
      },
      go(delta: number) {
        waiting.push(delta);
      },
    },
    /** What `router.refresh()` does to the entry the browser is on. */
    wipe() {
      entries[index] = { page: 'wizard' };
    },
    listen(fn: (state: unknown) => void) {
      listener = fn;
    },
    /** Let the browser do what was asked. */
    settle() {
      while (waiting.length) {
        index += waiting.shift()!;
        listener?.(entries[index]);
      }
    },
    /** The user's own back or forward. */
    move(delta: number) {
      index += delta;
      listener?.(entries[index]);
    },
    get index() {
      return index;
    },
    get length() {
      return entries.length;
    },
  };
}

function wizard(b: ReturnType<typeof browser>, start = 0) {
  const w = { step: start, refuse: false };
  const own: StepHistory = new StepHistory(b.history, start, (to) => {
    if (!w.refuse) w.step = to;
    own.show(w.step);
  });
  b.listen((state) => own.popped(state));
  return {
    w,
    own,
    to(step: number) {
      w.step = step;
      own.show(step);
      b.settle();
    },
  };
}

describe('wizard steps in the browser history', () => {
  it('back goes one step back, and off the page from the first step', () => {
    const b = browser();
    const { w, to } = wizard(b);
    to(1);
    to(2);
    assert.equal(b.length, 4);
    b.move(-1);
    assert.equal(w.step, 1);
    b.move(-1);
    assert.equal(w.step, 0);
    assert.deepEqual(b.history.state, { page: 'wizard' });
  });

  it('the page’s own back button and a jump in the stepper leave no extra entries', () => {
    const b = browser();
    const { w, to } = wizard(b);
    to(1);
    to(2);
    to(3);
    to(1);
    assert.equal(b.index, 2);
    b.move(-1);
    assert.equal(w.step, 0);
    b.move(1);
    assert.equal(w.step, 1);
  });

  it('a step chosen while the browser is still moving is not lost', () => {
    const b = browser();
    const { own, w } = wizard(b);
    own.show(1);
    own.show(2);
    own.show(1);
    own.show(3);
    w.step = 3;
    b.settle();
    assert.equal(stepOf(b.history.state), 3);
    b.move(-1);
    assert.equal(w.step, 2);
  });

  it('a refused step keeps the history where the wizard is', () => {
    const b = browser();
    const { w, to } = wizard(b);
    to(1);
    to(2);
    w.refuse = true;
    b.move(-1);
    b.settle();
    assert.equal(w.step, 2);
    assert.equal(stepOf(b.history.state), 2);
  });

  it('a finished wizard is not opened again by going back', async () => {
    const b = browser();
    const { own, to, w } = wizard(b);
    to(1);
    to(2);
    const left = own.leave();
    b.settle();
    await left;
    assert.deepEqual(b.history.state, { page: 'wizard' });
    own.show(2);
    b.settle();
    assert.equal(b.index, 1);
    b.move(1);
    assert.equal(w.step, 2);
  });

  it('nothing to leave on the first step', async () => {
    const b = browser();
    const { own } = wizard(b);
    await own.leave();
    assert.equal(b.index, 1);
  });

  it('coming back to a page that starts over goes to its first entry', () => {
    const b = browser([{ page: 'home' }, { page: 'wizard' }, { bzStep: 1 }], { bzStep: 2 });
    const { own } = wizard(b, 0);
    own.show(0);
    b.settle();
    assert.equal(b.index, 1);
  });

  it('a link to a heading is not a step', () => {
    const b = browser();
    const { own, to, w } = wizard(b);
    to(1);
    own.popped(null);
    assert.equal(w.step, 1);
  });

  it('a refreshed page wipes the number: the next pass writes it back', () => {
    const b = browser();
    const { own, to, w } = wizard(b);
    to(1);
    b.wipe();
    own.show(1);
    assert.deepEqual(b.history.state, { page: 'wizard', bzStep: 1 });
    to(2);
    b.move(-1);
    assert.equal(w.step, 1);
  });

  it('an entry without a number is one step back, not the first step', () => {
    const b = browser();
    const { to, w } = wizard(b);
    to(1);
    b.wipe();
    to(2);
    b.move(-1);
    assert.equal(w.step, 1);
    b.move(-1);
    assert.equal(w.step, 0);
  });

  it('leaving over a wiped entry still lands on the first one', async () => {
    const b = browser();
    const { own, to } = wizard(b);
    to(1);
    b.wipe();
    to(2);
    const left = own.leave();
    b.settle();
    await left;
    assert.equal(b.index, 1);
  });

  it('reads only its own number', () => {
    assert.equal(stepOf({ bzStep: 2 }), 2);
    assert.equal(stepOf({ bzStep: '2' }), null);
    assert.equal(stepOf(undefined), null);
  });
});

describe('a wizard draft', () => {
  const day = 86_400_000;
  it('comes back for a week, and only for the version that wrote it', () => {
    const raw = packDraft({ name: 'Kahve' }, 2, 1000);
    assert.deepEqual(unpackDraft(raw, 2, 1000 + day), { name: 'Kahve' });
    assert.equal(unpackDraft(raw, 1, 1000), null);
    assert.equal(unpackDraft(raw, 2, 1000 + (DRAFT_DAYS + 1) * day), null);
    assert.equal(unpackDraft(raw, 2, 500), null);
  });
  it('a broken value is no draft', () => {
    for (const raw of [null, '', '{', 'null', '[]', '{"v":1}']) assert.equal(unpackDraft(raw, 1), null);
  });
});

describe('the letter in a name circle', () => {
  it('is Turkish', () => {
    assert.equal(initialOf('ilkay'), 'İ');
    assert.equal(initialOf(' ışık'), 'I');
    assert.equal(initialOf('şule'), 'Ş');
    assert.equal(initialOf(''), '?');
    assert.equal(initialOf(null, '·'), '·');
    assert.equal(initialOf('🍕 Pizza'), '🍕');
  });
});
