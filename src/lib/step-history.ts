/**
 * A wizard's steps as browser history, so the phone's back gesture goes one step back
 * instead of off the page. Every step after the first is one entry of the same address.
 * React side: `useStepHistory` (components/ui/useStepHistory.ts).
 */

export interface HistoryLike {
  readonly state: unknown;
  pushState(data: unknown, unused: string): void;
  replaceState(data: unknown, unused: string): void;
  go(delta: number): void;
}

const KEY = 'bzStep';

export function stepOf(state: unknown): number | null {
  const step = state && typeof state === 'object' ? (state as Record<string, unknown>)[KEY] : undefined;
  return typeof step === 'number' && Number.isInteger(step) && step >= 0 ? step : null;
}

export class StepHistory {
  /** The step of the entry the browser is on. */
  private at: number;
  /** The step the page opened on: its own entry carries no number. */
  private readonly base: number;
  /** Where `history.go` was asked to go, until the browser answers. */
  private travelling: number | null = null;
  private wanted: number;
  private over = false;
  private arrived: (() => void) | null = null;

  constructor(
    private readonly history: HistoryLike,
    step: number,
    /** The user went back or forward. */
    private readonly onStep: (step: number) => void,
  ) {
    this.base = step;
    this.wanted = step;
    // Coming back to the page lands on the entry it was left from.
    this.at = stepOf(history.state) ?? step;
  }

  /** The wizard shows `step`; bring the history there. */
  show(step: number): void {
    this.wanted = step;
    if (this.over || this.travelling !== null) return;
    if (step === this.at) {
      // `router.refresh()` writes the entry anew, without our number.
      if (step > this.base && stepOf(this.history.state) === null) {
        this.history.replaceState({ ...(this.history.state as object | null), [KEY]: step }, '');
      }
      return;
    }
    if (step > this.at) {
      for (let next = this.at + 1; next <= step; next += 1) this.history.pushState({ [KEY]: next }, '');
      this.at = step;
      return;
    }
    this.travel(step);
  }

  private travel(to: number): void {
    this.travelling = to;
    this.history.go(to - this.at);
  }

  /** `popstate`. A null state is a link to a heading, not one of our entries. */
  popped(state: unknown): void {
    if (state === null) return;
    if (this.travelling !== null) {
      this.at = stepOf(state) ?? this.travelling;
      this.travelling = null;
      this.arrived?.();
      this.arrived = null;
      this.show(this.wanted);
      return;
    }
    // An entry without a number: the first one, or one the router wrote anew. A gesture goes one back.
    this.at = stepOf(state) ?? Math.max(this.base, this.at - 1);
    if (!this.over && this.at !== this.wanted) this.onStep(this.at);
  }

  /** The wizard is finished: back must not open its steps again. Resolves on the first entry. */
  leave(): Promise<void> {
    this.over = true;
    if (this.at <= this.base && this.travelling === null) return Promise.resolve();
    const landed = new Promise<void>((resolve) => {
      this.arrived = resolve;
    });
    if (this.travelling === null) this.travel(this.base);
    return landed;
  }
}
