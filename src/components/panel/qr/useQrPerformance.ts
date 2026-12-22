'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { QrPerformance, QrPerformanceDays } from '@/lib/qr-performance';

const REQUEST_TIMEOUT_MS = 15_000;

function isReport(value: unknown): value is QrPerformance {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<QrPerformance>;
  return Array.isArray(v.rows) && !!v.totals && Array.isArray(v.insights);
}

export interface QrPerformanceState {
  status: 'loading' | 'error' | 'ok';
  /** Reports that are in, per business id. */
  reports: Record<string, QrPerformance>;
  reload: () => void;
}

/**
 * Scans and ratings per QR label for one or more businesses. Answers are kept
 * per business + period while the page is open, so switching back is instant;
 * a failed load is not kept, so "Tekrar dene" always asks again.
 */
export function useQrPerformance(restaurantIds: string[], days: QrPerformanceDays, enabled = true): QrPerformanceState {
  const idsKey = restaurantIds.join(',');
  const [cache, setCache] = useState<Record<string, QrPerformance>>({});
  const [failed, setFailed] = useState<Record<string, true>>({});
  const cacheRef = useRef(cache);
  cacheRef.current = cache;
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled || !idsKey) return;
    const controller = new AbortController();
    let cancelled = false;
    const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const missing = idsKey.split(',').filter((id) => !cacheRef.current[`${id}:${days}`]);
    void Promise.all(
      missing.map(async (id) => {
        const key = `${id}:${days}`;
        try {
          const res = await fetch(`/api/restaurants/${id}/qr/performance?days=${days}`, {
            signal: controller.signal,
            cache: 'no-store',
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const body: unknown = await res.json();
          if (!isReport(body)) throw new Error('bad response');
          if (!cancelled) setCache((prev) => ({ ...prev, [key]: body }));
        } catch {
          // A timeout aborts too and counts as a failure; switching business
          // or period (cleanup) does not.
          if (!cancelled) setFailed((prev) => ({ ...prev, [key]: true }));
        }
      }),
    ).finally(() => window.clearTimeout(timer));
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [idsKey, days, enabled, tick]);

  const reload = useCallback(() => {
    setFailed({});
    setTick((n) => n + 1);
  }, []);

  return useMemo(() => {
    const ids = idsKey ? idsKey.split(',') : [];
    const reports: Record<string, QrPerformance> = {};
    let open = 0;
    let errors = 0;
    for (const id of ids) {
      const report = cache[`${id}:${days}`];
      if (report) reports[id] = report;
      else if (failed[`${id}:${days}`]) errors += 1;
      else open += 1;
    }
    return { status: open > 0 ? 'loading' : errors > 0 ? 'error' : 'ok', reports, reload };
  }, [idsKey, days, cache, failed, reload]);
}
