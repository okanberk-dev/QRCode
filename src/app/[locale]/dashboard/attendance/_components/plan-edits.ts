'use client';

// The shift plan saves itself: a tap shows at once, is sent a moment later
// together with the taps around it, and stays on the screen until the page
// has read it back. What could not be sent is kept and tried again.
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { PanelLocale, PlanHours, PlanPerson } from '@/lib/attendance-panel';
import { attendanceErrorText, attendanceRequest } from './attendance-client';

export interface PlanEdit {
  staffId: string;
  day: string;
  /** Null = back to the usual hours. */
  hours: PlanHours | null;
}

interface Pending {
  hours: PlanHours | null;
  sent: boolean;
}

/** By business, so that a week, a tab or the page can be left before the answer is there. */
const PENDING = new Map<string, Map<string, Pending>>();
const SEND_AFTER_MS = 600;
const keyOf = (staffId: string, day: string) => `${staffId}|${day}`;

export function samePlan(a: PlanHours | null, b: PlanHours | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export type PlanStatus = 'idle' | 'saving' | 'saved' | { error: string };

export function usePlanEdits(restaurantId: string, locale: PanelLocale) {
  const router = useRouter();
  const [, redraw] = useState(0);
  const [status, setStatus] = useState<PlanStatus>('idle');
  const [reading, startReading] = useTransition();
  const timer = useRef(0);
  const running = useRef(false);
  const mounted = useRef(true);
  const pending = useMemo(() => {
    const known = PENDING.get(restaurantId) ?? new Map<string, Pending>();
    PENDING.set(restaurantId, known);
    return known;
  }, [restaurantId]);

  const flush = useCallback(
    async (leaving = false) => {
      window.clearTimeout(timer.current);
      if (running.current && !leaving) return;
      const batch = [...pending].filter(([, edit]) => !edit.sent);
      if (batch.length === 0) return;
      running.current = true;
      if (mounted.current) setStatus('saving');
      try {
        await attendanceRequest(restaurantId, 'plan', {
          method: 'PUT',
          body: { changes: batch.map(([key, { hours }]) => ({ staffId: key.slice(0, key.lastIndexOf('|')), day: key.slice(key.lastIndexOf('|') + 1), hours })) },
          keepalive: leaving,
        });
        // One that was tapped again in the meantime is a new object and still has to go.
        for (const [key, edit] of batch) if (pending.get(key) === edit) edit.sent = true;
        running.current = false;
        if (!mounted.current) return;
        if ([...pending.values()].some((edit) => !edit.sent)) return void flush();
        setStatus('saved');
        startReading(() => router.refresh());
      } catch (err) {
        running.current = false;
        if (mounted.current) setStatus({ error: attendanceErrorText(err, locale) });
      }
    },
    [pending, restaurantId, locale, router],
  );

  // The page has read the saved days: from here on its own data counts.
  useEffect(() => {
    if (reading) return;
    let gone = false;
    for (const [key, edit] of pending) {
      if (!edit.sent) continue;
      pending.delete(key);
      gone = true;
    }
    if (gone) redraw((n) => n + 1);
  }, [reading, pending]);

  useEffect(() => {
    mounted.current = true;
    const leave = () => void flush(true);
    window.addEventListener('pagehide', leave);
    // What could not be sent when this tab was left the last time.
    if ([...pending.values()].some((edit) => !edit.sent)) timer.current = window.setTimeout(() => void flush(), SEND_AFTER_MS);
    return () => {
      mounted.current = false;
      window.removeEventListener('pagehide', leave);
      void flush(true);
    };
  }, [flush, pending]);

  const change = useCallback(
    (edits: readonly PlanEdit[]) => {
      for (const { staffId, day, hours } of edits) pending.set(keyOf(staffId, day), { hours, sent: false });
      redraw((n) => n + 1);
      setStatus('saving');
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), SEND_AFTER_MS);
    },
    [pending, flush],
  );

  /** What is planned for this day alone, with what was tapped but not read back yet. */
  const setOn = (person: PlanPerson, index: number): PlanHours | null => {
    const edit = pending.get(keyOf(person.id, person.days[index].day));
    return edit ? edit.hours : person.days[index].set;
  };
  const hoursOf = (person: PlanPerson, index: number): PlanHours => setOn(person, index) ?? person.days[index].usual;

  return { change, setOn, hoursOf, status, retry: () => void flush() };
}
