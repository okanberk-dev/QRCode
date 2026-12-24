import { useEffect, useState } from 'react';

/**
 * A layer that is closed by its parent (`open` turns false) but still needs
 * a moment to move out. `shown`: draw it; `leaving`: it is on its way out.
 */
export function useLeaving(open: boolean, ms: number): { shown: boolean; leaving: boolean } {
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
  useEffect(() => {
    if (open || !shown) return;
    const timer = window.setTimeout(() => setShown(false), ms);
    return () => window.clearTimeout(timer);
  }, [ms, open, shown]);
  return { shown, leaving: shown && !open };
}
