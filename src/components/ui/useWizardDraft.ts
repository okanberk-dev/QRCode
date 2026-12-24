'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { draftKey, packDraft, unpackDraft } from '@/lib/wizard-draft';

const WRITE_AFTER_MS = 400;

/**
 * A half-finished wizard is still there after a phone call, a closed tab or a dead battery.
 * Kept in this browser for a week; never put a password or a secret link in `value`.
 *
 *   const kept = useWizardDraft({ name: `survey:${restaurantId}`, version: 1, value: form,
 *     active: dirty, restore: setForm });
 *   {kept.restored && <WizardDraftNote locale={locale} onRestart={() => { kept.clear(); setForm(EMPTY); }} />}
 *   …after saving: kept.clear();
 *
 * `restore` checks what it gets: the shape may be from an older page.
 */
export function useWizardDraft<T>({
  name,
  version,
  value,
  active,
  restore,
}: {
  name: string;
  version: number;
  value: T;
  /** Something was typed. An untouched form is not written. */
  active: boolean;
  /** Return false to refuse what was kept. */
  restore: (value: T) => boolean | void;
}): { restored: boolean; clear: () => void } {
  const [restored, setRestored] = useState(false);
  const key = draftKey(name);
  const restoreRef = useRef(restore);
  restoreRef.current = restore;
  /** Finished or started over: nothing more is written until something is typed again. */
  const cleared = useRef<T | null>(null);

  // After the first paint: the server does not know this browser's storage.
  useEffect(() => {
    let kept: T | null = null;
    try {
      kept = unpackDraft<T>(window.localStorage.getItem(key), version);
    } catch {
      return;
    }
    if (kept !== null && restoreRef.current(kept) !== false) setRestored(true);
  }, [key, version]);

  useEffect(() => {
    if (!active || cleared.current === value) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(key, packDraft(value, version));
      } catch {
        // Private window or full storage: the wizard works without it.
      }
    }, WRITE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [active, key, value, version]);

  const latest = useRef(value);
  latest.current = value;
  const clear = useCallback(() => {
    cleared.current = latest.current;
    setRestored(false);
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Nothing was kept.
    }
  }, [key]);

  return { restored, clear };
}
