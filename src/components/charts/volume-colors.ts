/**
 * Bar colours of the rating volume chart, shared by the chart, its legend and
 * the home card whose numbers carry the colour dot. A plain module: server
 * components read it too (a value exported from a client component would
 * arrive there as a reference).
 */
export const VOLUME_SERIES_COLOR = { feedback: '#111110', redirects: '#C6F24E' } as const;
