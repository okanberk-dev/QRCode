/**
 * Bar colours of the rating volume chart, shared by the chart, its legend and
 * the home card whose numbers carry the colour dot. A plain module: server
 * components read it too (a value exported from a client component would
 * arrive there as a reference).
 */
export const VOLUME_SERIES_COLOR = { feedback: '#111110', redirects: '#C6F24E', ratingOnly: '#C4C4C8' } as const;
export type VolumeSeriesKey = keyof typeof VOLUME_SERIES_COLOR;

/** What a rating turned into, in the words of the legend and the tooltip (§58). */
export const VOLUME_SERIES_LABEL: Record<VolumeSeriesKey, { tr: string; en: string }> = {
  feedback: { tr: 'Geri bildirim', en: 'Feedback' },
  redirects: { tr: 'Açılan yorum sayfası', en: 'Review page opened' },
  ratingOnly: { tr: 'Yalnız puan', en: 'Rating only' },
};

/** Bottom of the bar first. */
export const VOLUME_SERIES: readonly VolumeSeriesKey[] = ['feedback', 'redirects', 'ratingOnly'];
