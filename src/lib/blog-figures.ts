/**
 * Animated sample screens inside blog posts.
 *
 * A post's HTML is split at figure markers — a paragraph that contains only
 * `[[figure:<key>]]` — and each marker renders a code-built, animated copy of
 * a Buaze screen (src/components/blog/figures). Admins can type a marker in
 * the editor; posts without markers get their figures from PLACEMENTS: after
 * the opening paragraph of the n-th <h2> section (0 = before the first
 * heading). A heading that does not exist simply skips its figure.
 *
 * Pure: no React, no Prisma (tests/blog-figures.test.ts).
 */

export const BLOG_FIGURE_KEYS = [
  'qr-flow',
  'reply-inbox',
  'google-profile',
  'platform-links',
  'loyalty-card',
  'qr-menu',
  'menu-analytics',
  'survey',
  'recommend-score',
  'audit',
  'rating-analytics',
  'branch-report',
  'qr-report',
  'phone-alert',
  'staff-hours',
  'staff-panel',
] as const;

export type BlogFigureKey = (typeof BLOG_FIGURE_KEYS)[number];

export function isBlogFigureKey(value: string): value is BlogFigureKey {
  return (BLOG_FIGURE_KEYS as readonly string[]).includes(value);
}

export interface FigurePlacement {
  figure: BlogFigureKey;
  /** Section of the n-th <h2> (after its first paragraph); 0 = before the first <h2>. */
  afterHeading: number;
}

const p = (figure: BlogFigureKey, afterHeading: number): FigurePlacement => ({ figure, afterHeading });

/** TR and EN slugs of the same post share placements (same heading order). */
const PLACEMENT_GROUPS: Array<{ slugs: string[]; figures: FigurePlacement[] }> = [
  {
    slugs: ['dijital-sadakat-karti-nasil-kurulur', 'digital-loyalty-card-guide'],
    figures: [p('loyalty-card', 3)],
  },
  {
    slugs: ['qr-menu-nasil-hazirlanir', 'how-to-create-a-qr-code-menu'],
    figures: [p('qr-menu', 1), p('menu-analytics', 8)],
  },
  {
    slugs: ['musteri-memnuniyeti-anketi-nasil-hazirlanir', 'customer-satisfaction-survey-questions'],
    figures: [p('survey', 2), p('recommend-score', 3)],
  },
  {
    slugs: ['google-isletme-profili-nasil-optimize-edilir', 'google-business-profile-optimization-checklist'],
    figures: [p('google-profile', 0), p('qr-flow', 10)],
  },
  {
    slugs: ['yapay-zeka-ile-yorum-yaniti-nasil-yazilir', 'how-to-reply-to-reviews-with-ai'],
    figures: [p('reply-inbox', 2)],
  },
  {
    slugs: ['cok-subeli-isletmelerde-yorum-yonetimi', 'review-management-for-multi-location-businesses'],
    figures: [p('qr-flow', 2), p('platform-links', 6), p('branch-report', 7)],
  },
  {
    slugs: ['google-yorum-linki-nasil-alinir', 'how-to-get-a-google-review-link'],
    figures: [p('google-profile', 4), p('qr-flow', 6), p('platform-links', 7)],
  },
  {
    slugs: ['cok-platformlu-yorum-yonetimi'],
    figures: [p('platform-links', 3), p('qr-flow', 4)],
  },
  {
    slugs: ['online-itibar-yonetimi-nedir'],
    figures: [p('reply-inbox', 3)],
  },
  {
    slugs: ['qr-kod-ile-musteri-geri-bildirimi-toplama-rehberi'],
    figures: [p('qr-flow', 3), p('qr-report', 4), p('reply-inbox', 6)],
  },
  {
    slugs: ['yerel-isletmeler-icin-google-yorumlari-neden-onemli', 'why-google-reviews-matter-for-local-businesses'],
    figures: [p('google-profile', 1)],
  },
  {
    slugs: ['oteller-icin-google-yorumlarinin-gucu', 'the-power-of-google-reviews-for-hotels'],
    figures: [p('qr-flow', 2)],
  },
  {
    slugs: ['olumsuz-musteri-yorumlarini-yonetme', 'handling-negative-customer-reviews'],
    figures: [p('reply-inbox', 1)],
  },
  {
    slugs: ['restoran-yorumlari-nasil-artirilir', 'how-to-increase-restaurant-reviews'],
    figures: [p('qr-flow', 4)],
  },
  {
    slugs: ['google-isletmeniz-icin-daha-fazla-5-yildiz-nasil-alinir', 'how-to-get-5-stars-on-google'],
    figures: [p('qr-flow', 3), p('reply-inbox', 4)],
  },
  {
    slugs: ['dijital-itibar-yonetimi-stratejileri', 'professional-digital-reputation-strategies'],
    figures: [p('reply-inbox', 3)],
  },
];

const PLACEMENTS = new Map<string, FigurePlacement[]>(
  PLACEMENT_GROUPS.flatMap((g) => g.slugs.map((slug) => [slug, g.figures] as const)),
);

export function figurePlacementsFor(slug: string): FigurePlacement[] {
  return PLACEMENTS.get(slug) ?? [];
}

const MARKER_TEXT = /\[\[figure:([a-z0-9-]+)\]\]/;
const MARKER_PARAGRAPH = /<p>\s*\[\[figure:([a-z0-9-]+)\]\]\s*<\/p>/gi;

export function figureMarker(key: BlogFigureKey): string {
  return `<p>[[figure:${key}]]</p>`;
}

export function hasFigureMarkers(html: string): boolean {
  return MARKER_TEXT.test(html);
}

/**
 * Adds the default figures of a post. Content that already carries a marker
 * is left alone (the author placed figures by hand).
 */
export function insertDefaultFigures(html: string, slug: string): string {
  const placements = figurePlacementsFor(slug);
  if (placements.length === 0 || hasFigureMarkers(html)) return html;

  const ends: number[] = [];
  const headingClose = /<\/h2>/gi;
  for (let m = headingClose.exec(html); m; m = headingClose.exec(html)) {
    ends.push(m.index + m[0].length);
  }
  const firstHeading = html.search(/<h2[\s>]/i);

  const inserts: Array<{ at: number; marker: string }> = [];
  for (const { figure, afterHeading } of placements) {
    const at = afterHeading === 0 ? firstHeading : afterFirstParagraph(html, ends[afterHeading - 1]);
    if (at === undefined || at < 0) continue;
    inserts.push({ at, marker: figureMarker(figure) });
  }
  // Insert from the end so earlier offsets stay valid.
  inserts.sort((a, b) => b.at - a.at);
  let out = html;
  for (const { at, marker } of inserts) {
    out = out.slice(0, at) + marker + out.slice(at);
  }
  return out;
}

/**
 * The figure follows the section's opening paragraph when there is one
 * (heading → paragraph → figure reads better than a figure under a heading).
 */
function afterFirstParagraph(html: string, headingEnd: number | undefined): number | undefined {
  if (headingEnd === undefined) return undefined;
  const rest = html.slice(headingEnd);
  const nextHeading = rest.search(/<h[23][\s>]/i);
  const section = nextHeading < 0 ? rest : rest.slice(0, nextHeading);
  if (!/^\s*<p[\s>]/i.test(section)) return headingEnd;
  const close = section.search(/<\/p>/i);
  return close < 0 ? headingEnd : headingEnd + close + '</p>'.length;
}

export type ContentSegment =
  | { kind: 'html'; html: string }
  | { kind: 'figure'; figure: BlogFigureKey };

/** Splits article HTML at figure markers; unknown keys are dropped. */
export function splitFigureContent(html: string): ContentSegment[] {
  const segments: ContentSegment[] = [];
  let last = 0;
  const re = new RegExp(MARKER_PARAGRAPH.source, 'gi');
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const before = html.slice(last, m.index);
    if (before.trim()) segments.push({ kind: 'html', html: before });
    const key = m[1].toLowerCase();
    if (isBlogFigureKey(key)) segments.push({ kind: 'figure', figure: key });
    last = m.index + m[0].length;
  }
  const rest = html.slice(last);
  if (rest.trim()) segments.push({ kind: 'html', html: rest });
  return segments;
}

/** Plain text without markers (word counts, excerpts). */
export function stripFigureMarkers(text: string): string {
  return text.replace(/\[\[figure:[a-z0-9-]+\]\]/gi, ' ');
}
