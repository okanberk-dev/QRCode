import { useEffect, useRef } from 'react';

const POLL_MS = 8_000;
/** After this long on the page the customer is probably no longer at the till. */
const AT_THE_TILL_MS = 5 * 60_000;

/**
 * Calls `onChange` when the till may have changed the card: at once over the
 * card's event stream, on a timer while there is no stream, and whenever the
 * page comes back to the front. `token` null: listens to nothing.
 */
export function useCardLive(token: string | null, onChange: () => void): void {
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!token) return;
    const since = Date.now();
    let stream: EventSource | null = null;
    let timer = 0;

    const listen = () => {
      stream = new EventSource(`/api/public/loyalty/card/${token}/events`);
      stream.addEventListener('change', () => latest.current());
    };
    const poll = () => {
      timer = window.setTimeout(
        () => {
          if (document.visibilityState === 'visible' && stream?.readyState !== EventSource.OPEN) latest.current();
          poll();
        },
        Date.now() - since < AT_THE_TILL_MS ? POLL_MS : POLL_MS * 3,
      );
    };
    const onVisibility = () => {
      stream?.close();
      if (document.visibilityState !== 'visible') return;
      listen();
      latest.current();
    };

    if (document.visibilityState === 'visible') listen();
    poll();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearTimeout(timer);
      stream?.close();
    };
  }, [token]);
}
