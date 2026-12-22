const TIME_UNITS = {
  minute: { tr: 'dakika', en: 'minute' },
  hour: { tr: 'saat', en: 'hour' },
  day: { tr: 'gün', en: 'day' },
  month: { tr: 'ay', en: 'month' },
  year: { tr: 'yıl', en: 'year' },
} as const;

/** "2 saat önce" / "2 hours ago", in whole words. */
export function formatRelativeTime(iso: string, locale: 'tr' | 'en', nowMs: number): string {
  const now = locale === 'tr' ? 'az önce' : 'just now';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return now;
  const mins = Math.floor((nowMs - ts) / 60000);
  if (mins < 1) return now;
  const ago = (n: number, unit: keyof typeof TIME_UNITS) =>
    locale === 'tr'
      ? `${n} ${TIME_UNITS[unit].tr} önce`
      : `${n} ${TIME_UNITS[unit].en}${n === 1 ? '' : 's'} ago`;
  if (mins < 60) return ago(mins, 'minute');
  const hours = Math.floor(mins / 60);
  if (hours < 24) return ago(hours, 'hour');
  const days = Math.floor(hours / 24);
  if (days < 60) return ago(days, 'day');
  if (days < 365) return ago(Math.floor(days / 30), 'month');
  return ago(Math.floor(days / 365), 'year');
}
