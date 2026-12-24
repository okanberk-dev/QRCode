'use client';

import { useCallback, useEffect, useRef } from 'react';
import { StepHistory } from '@/lib/step-history';

/** The browser answers `history.go` in a few milliseconds; never wait longer than this. */
const LEAVE_MS = 400;

/**
 * The phone's back gesture (and the browser's back button) goes one wizard step back.
 *
 *   const { leave } = useStepHistory({ step, goTo: setStep });
 *   …after the last step is saved: `await leave(); router.push(next);`
 *
 * `goTo` may refuse a step (while saving, say): the history follows what `step` says.
 * Off (`active: false`) for forms whose steps are free to visit, like editing.
 */
export function useStepHistory({
  step,
  goTo,
  active = true,
}: {
  step: number;
  goTo: (step: number) => void;
  active?: boolean;
}): { leave: () => Promise<void> } {
  const steps = useRef<StepHistory | null>(null);
  const latest = useRef({ step, goTo });
  latest.current = { step, goTo };

  useEffect(() => {
    if (!active) return;
    const own = new StepHistory(window.history, latest.current.step, (to) => {
      latest.current.goTo(to);
      // Refused: put the entry back.
      window.setTimeout(() => own.show(latest.current.step), 0);
    });
    steps.current = own;
    const onPop = (e: PopStateEvent) => own.popped(e.state);
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      steps.current = null;
    };
  }, [active]);

  // On every pass, not only when the step changes: a refreshed page wipes the entry's number.
  useEffect(() => {
    // After this pass: a restored draft may move to its step in the same moment.
    const timer = window.setTimeout(() => steps.current?.show(step), 0);
    return () => window.clearTimeout(timer);
  });

  const leave = useCallback(async () => {
    const own = steps.current;
    if (!own) return;
    await Promise.race([own.leave(), new Promise((resolve) => window.setTimeout(resolve, LEAVE_MS))]);
  }, []);

  return { leave };
}
