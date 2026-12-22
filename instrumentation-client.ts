import { loadSentry, runningSentry } from './src/lib/sentry-loader';

/**
 * When browser error tracking starts. The panels start it at once: their
 * errors and traces are the ones people act on. Every other page starts it
 * after it has loaded and gone idle, so the SDK does not compete with the
 * page itself; what breaks before that is kept and reported afterwards.
 * Options and filters: src/lib/sentry-browser.ts.
 */
const PANEL = /^\/(?:admin|(?:tr|en)\/dashboard)(?:\/|$)/;
const MAX_EARLY_ERRORS = 10;

if (process.env.NEXT_PUBLIC_SENTRY_DSN && typeof window !== 'undefined') {
  const early: unknown[] = [];
  const keep = (error: unknown) => {
    if (early.length < MAX_EARLY_ERRORS) early.push(error);
  };
  const onError = (event: ErrorEvent) => keep(event.error ?? new Error(event.message));
  const onRejection = (event: PromiseRejectionEvent) => keep(event.reason);
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);

  const start = () => {
    void loadSentry().then((sentry) => {
      if (!sentry) return;
      // From here on the SDK's own handlers listen.
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      for (const error of early.splice(0)) {
        sentry.captureException(error, { mechanism: { handled: false, type: 'early' } });
      }
    });
  };
  const startWhenIdle = () => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(start, { timeout: 4000 });
    else setTimeout(start, 1500);
  };

  if (PANEL.test(window.location.pathname)) start();
  else if (document.readyState === 'complete') startWhenIdle();
  else window.addEventListener('load', startWhenIdle, { once: true });
}

/** Required by Next.js 15.3+ for router transition traces. */
export function onRouterTransitionStart(href: string, navigationType: string): void {
  runningSentry()?.captureRouterTransitionStart(href, navigationType);
}
