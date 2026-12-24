'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

const EVERY_MS = 60_000;
/** Back from the door page or another app: new after a few seconds. */
const STALE_MS = 5_000;

/** The time card is current whenever somebody looks at it. */
export default function KeepFresh() {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const refresh = () => {
      // Somebody is filling in a sheet: the page behind it can wait.
      if (document.visibilityState !== 'visible' || document.querySelector('dialog[open]')) return;
      last = Date.now();
      router.refresh();
    };
    const back = () => {
      if (Date.now() - last >= STALE_MS) refresh();
    };
    const timer = window.setInterval(refresh, EVERY_MS);
    document.addEventListener('visibilitychange', back);
    window.addEventListener('pageshow', back);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('pageshow', back);
    };
  }, [router]);
  return null;
}
