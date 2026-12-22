/**
 * Loads the browser error-tracking SDK when it is needed instead of with the
 * first script of every page: it weighs about as much as the rest of a
 * marketing page's JavaScript, and none of it helps the visitor see or use
 * the page. `instrumentation-client.ts` decides when; error boundaries ask
 * for it at once. Nothing is loaded without NEXT_PUBLIC_SENTRY_DSN.
 */
type SentryBrowser = typeof import('./sentry-browser');

let loading: Promise<SentryBrowser | null> | null = null;
let ready: SentryBrowser | null = null;

export function loadSentry(): Promise<SentryBrowser | null> {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN || typeof window === 'undefined') return Promise.resolve(null);
  loading ??= import('./sentry-browser')
    .then((sentry) => {
      sentry.initSentry();
      ready = sentry;
      return sentry;
    })
    .catch(() => {
      // Offline or blocked: the next caller may try again.
      loading = null;
      return null;
    });
  return loading;
}

/** The SDK if it is already running, without starting it. */
export function runningSentry(): SentryBrowser | null {
  return ready;
}
