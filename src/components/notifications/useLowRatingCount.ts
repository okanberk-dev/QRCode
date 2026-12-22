'use client';

import { useEffect, useState } from 'react';

/**
 * Unread low ratings, as the notification bell last counted them
 * (`buaze:notification-count`). The menus show the same number beside
 * "Yorumlar" without a request of their own; `base` keeps the owner and the
 * admin panel apart when both are open in one browser.
 */
export function useLowRatingCount(base: string): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const onCount = (event: Event) => {
      const detail = (event as CustomEvent<{ base?: string; low?: number }>).detail;
      if (detail?.base === base && typeof detail.low === 'number') setCount(detail.low);
    };
    window.addEventListener('buaze:notification-count', onCount);
    return () => window.removeEventListener('buaze:notification-count', onCount);
  }, [base]);
  return count;
}

/** The number on a menu entry ("5", "99+") with what it means. */
export function lowRatingBadge(count: number, locale: 'tr' | 'en'): { badge?: string; badgeLabel?: string } {
  if (count <= 0) return {};
  return {
    badge: count > 99 ? '99+' : String(count),
    badgeLabel:
      locale === 'tr' ? `${count} okunmamış düşük puan` : `${count} unread low ${count === 1 ? 'rating' : 'ratings'}`,
  };
}
