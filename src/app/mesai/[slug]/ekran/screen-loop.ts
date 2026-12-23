/**
 * What the tablet at the door shows, and when it asks again (CLAUDE.md §68).
 * The tablet hangs there for months: the Wi-Fi drops, it sleeps, our server
 * restarts, the owner stops the scans and starts them again. So there is one
 * timer and one request at a time, no state is final, and the page is never
 * reloaded: a reload during an outage would end on the browser's error page.
 */
export type ScreenState = { kind: 'code'; code: string; leftMs: number } | { kind: 'offline' | 'closed' | 'old' };

/** A request that takes longer than this counts as no connection. */
export const ASK_LIMIT_MS = 8_000;
/** Without a connection staff are waiting at the door. */
export const RETRY_MS = 4_000;
/** Scans stopped or the link renewed: nothing to hurry for. */
export const QUIET_MS = 30_000;
/** Room for a timer that fires late without the tablet having slept. */
const LATE_MS = 5_000;

export interface ScreenLoop {
  /** The tablet woke up or the connection is back: ask now. */
  wake: () => void;
  stop: () => void;
}

export function startScreenLoop({
  first,
  firstMs,
  ask,
  show,
}: {
  /** What the page was opened with. */
  first: ScreenState;
  /** When to ask for the first time. */
  firstMs: number;
  /** Has to end by itself; no answer is `offline`. */
  ask: (signal: AbortSignal) => Promise<ScreenState>;
  show: (state: ScreenState) => void;
}): ScreenLoop {
  let shown = first;
  let endsAt = 0;
  let request = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const put = (state: ScreenState) => {
    shown = state;
    endsAt = state.kind === 'code' ? Date.now() + state.leftMs : 0;
    show(state);
  };

  const load = async () => {
    clearTimeout(timer);
    request.abort();
    const mine = (request = new AbortController());
    const askedAt = Date.now();
    // The tablet slept: the code on it was worth something hours ago.
    if (shown.kind === 'code' && askedAt > endsAt + LATE_MS) put({ kind: 'offline' });
    let next = await ask(mine.signal);
    if (mine.signal.aborted) return;
    // Slept while the answer was on its way: that code is as old as the sleep.
    if (Date.now() - askedAt > ASK_LIMIT_MS + LATE_MS) next = { kind: 'offline' };
    // A connection that drops says nothing about scans that were stopped.
    const quiet = shown.kind === 'closed' || shown.kind === 'old';
    if (next.kind !== 'offline' || !quiet) put(next);
    timer = setTimeout(load, next.kind === 'code' ? next.leftMs + 150 : next.kind === 'offline' && !quiet ? RETRY_MS : QUIET_MS);
  };

  if (first.kind === 'code') endsAt = Date.now() + first.leftMs;
  timer = setTimeout(load, firstMs);
  return {
    wake: () => void load(),
    stop: () => {
      clearTimeout(timer);
      request.abort();
    },
  };
}
