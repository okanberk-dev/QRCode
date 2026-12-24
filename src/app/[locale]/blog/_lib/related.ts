import { figurePlacementsFor, type BlogFigureKey } from '@/lib/blog-figures';
import type { FeatureId } from '../../features/_components/feature-catalog';

/** The product page that belongs to each sample screen. */
const FIGURE_FEATURE: Record<BlogFigureKey, FeatureId> = {
  'qr-flow': 'qr-codes',
  'reply-inbox': 'review-management',
  'google-profile': 'google-reviews',
  'platform-links': 'platform-links',
  'loyalty-card': 'loyalty',
  'staff-hours': 'attendance',
  'staff-panel': 'attendance',
  'qr-menu': 'menu',
  'menu-analytics': 'menu',
  survey: 'surveys',
  'recommend-score': 'surveys',
  audit: 'audit-center',
  'rating-analytics': 'analytics-reports',
  'branch-report': 'multi-location',
  'qr-report': 'qr-codes',
  'phone-alert': 'review-management',
};

/** Posts whose subject is not the product page of their first screen. */
const POST_FEATURE: Record<string, FeatureId> = {
  'yapay-zeka-ile-yorum-yaniti-nasil-yazilir': 'pulse-ai',
  'how-to-reply-to-reviews-with-ai': 'pulse-ai',
  'cok-subeli-isletmelerde-yorum-yonetimi': 'multi-location',
  'review-management-for-multi-location-businesses': 'multi-location',
};

/** The one product page a post links to at its end. */
export function featureForPost(slug: string): FeatureId {
  const figure = figurePlacementsFor(slug)[0]?.figure;
  return POST_FEATURE[slug] ?? (figure ? FIGURE_FEATURE[figure] : 'review-management');
}

/** Posts closest to this one: shared tags first, then the newest. */
export function pickRelated<T extends { tags: string[] | null }>(tags: readonly string[], posts: readonly T[], count = 3): T[] {
  const own = new Set(tags.map((t) => t.toLocaleLowerCase('tr-TR')));
  return posts
    .map((post, i) => ({ post, i, shared: (post.tags ?? []).filter((t) => own.has(t.toLocaleLowerCase('tr-TR'))).length }))
    .sort((a, b) => b.shared - a.shared || a.i - b.i)
    .slice(0, count)
    .map((entry) => entry.post);
}
