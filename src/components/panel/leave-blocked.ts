/**
 * A form with unsaved work holds a link back and asks first
 * (`useUnsavedGuard` of the audits and of the surveys). Sent just before the
 * question opens: a menu the link was tapped in closes, or it would cover it.
 */
const EVENT = 'buaze:leave-blocked';

export function announceBlockedLeave(): void {
  window.dispatchEvent(new Event(EVENT));
}

export function onBlockedLeave(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
