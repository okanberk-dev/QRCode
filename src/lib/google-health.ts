/**
 * "Google işletme sağlığı" (Google business health) — pure helpers shared by
 * `POST /api/restaurants/[id]/google/health` and the owner's Google Business
 * Profile page (`GoogleHealthCard`).
 *
 * What goes in (numbers, booleans and enums only — never review text):
 *   - `places`: the live Places profile, reduced in the browser to a few
 *     booleans and counts. Nothing derived from Places is stored anywhere
 *     (CLAUDE.md §5.1.2); the route uses it for one response and forgets it.
 *   - `google`: aggregates of the business's own Business Profile reviews
 *     (`google_reviews` table, §54), when the reply feature is set up.
 *   - `qr`: Buaze QR ratings of the last 90 days (§58 rules: redirects are
 *     ratings, not reviews; a reply is possible only for 1–3★ private
 *     feedback with an e-mail).
 *   - `failingLinks`: review platform links whose latest check failed.
 *
 * What comes out: the 0–100 score of `computeHealthScore` (§43), three
 * pillars, at most five recommendations (formal Turkish "siz" / English), the
 * AI prompt for the "AI ile analiz et" button, a defensive parser for its
 * answer, and the deterministic analysis used when AI is not available.
 *
 * No I/O here: no Prisma, no fetch, no Sentry — unit-tested in
 * `tests/google-health.test.ts`.
 */

import {
  computeHealthScore,
  getProfileRecommendations,
  scoreLabel,
  type HealthSnapshotInput,
  type RecommendationSeverity,
} from './reputation/health-score';

export type HealthLocale = 'tr' | 'en';

// ─────────────────────────────────────────────────────────────────────────
// Facts
// ─────────────────────────────────────────────────────────────────────────

export const HEALTH_BUSINESS_STATUSES = [
  'OPERATIONAL',
  'CLOSED_TEMPORARILY',
  'CLOSED_PERMANENTLY',
  'UNKNOWN',
] as const;
export type HealthBusinessStatus = (typeof HEALTH_BUSINESS_STATUSES)[number];

/** The Places profile, reduced to what the score needs (sent by the browser). */
export interface PlacesHealthFacts {
  /** 0–5, null when Google shows no rating. */
  rating: number | null;
  /** Public review count on Google; null = Google sent none (= no reviews). */
  ratingCount: number | null;
  hasPhone: boolean;
  hasWebsite: boolean;
  hasOpeningHours: boolean;
  /** 0–10 (Google returns at most 10). */
  photoCount: number;
  businessStatus: HealthBusinessStatus;
  hasCategory: boolean;
}

/** Aggregates of the business's own Business Profile reviews (`google_reviews`). */
export interface GoogleReviewFacts {
  total: number;
  /** Average over rows with a star rating; null when there is none. */
  average: number | null;
  /** Count per star, index 0 = 1★ … index 4 = 5★. */
  distribution: [number, number, number, number, number];
  unanswered: number;
  last30: number;
  prev30: number;
  last30Average: number | null;
  prev30Average: number | null;
}

/** Buaze QR ratings of the last 90 days (§58). */
export interface QrFeedbackFacts {
  /** Every QR rating, redirects included. */
  ratings: number;
  average: number | null;
  /** 1–3★ ratings. */
  lowRated: number;
  /** 1–3★ private feedback with an e-mail (the only ones a reply can reach). */
  answerable: number;
  /** …of which already answered. */
  answered: number;
}

export interface HealthFacts {
  places: PlacesHealthFacts | null;
  google: GoogleReviewFacts | null;
  qr: QrFeedbackFacts;
  failingLinks: number;
}

/** Structural subset of `PlacesProfile` (google-places.ts) the reducer reads. */
export interface PlacesProfileLike {
  rating: number | null;
  ratingCount: number | null;
  phone: string | null;
  website: string | null;
  hasOpeningHours: boolean;
  photoCount: number;
  businessStatus: string;
  category: string | null;
}

function clampInt(value: unknown, min: number, max: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : min;
  return Math.max(min, Math.min(max, n));
}

/**
 * Browser side: Places profile → the facts the route accepts. Only booleans
 * and counts leave the page; names, address, phone number, website and review
 * text never do.
 */
export function placesFactsFromProfile(profile: PlacesProfileLike): PlacesHealthFacts {
  const status = HEALTH_BUSINESS_STATUSES.includes(profile.businessStatus as HealthBusinessStatus)
    ? (profile.businessStatus as HealthBusinessStatus)
    : 'UNKNOWN';
  const rating =
    typeof profile.rating === 'number' && Number.isFinite(profile.rating) && profile.rating >= 0 && profile.rating <= 5
      ? Math.round(profile.rating * 10) / 10
      : null;
  return {
    rating,
    ratingCount:
      typeof profile.ratingCount === 'number' && Number.isFinite(profile.ratingCount) && profile.ratingCount >= 0
        ? Math.floor(profile.ratingCount)
        : null,
    hasPhone: typeof profile.phone === 'string' && profile.phone.trim() !== '',
    hasWebsite: typeof profile.website === 'string' && profile.website.trim() !== '',
    hasOpeningHours: profile.hasOpeningHours === true,
    photoCount: clampInt(profile.photoCount, 0, 10),
    businessStatus: status,
    hasCategory: typeof profile.category === 'string' && profile.category.trim() !== '',
  };
}

// ─────────────────────────────────────────────────────────────────────────
// Score
// ─────────────────────────────────────────────────────────────────────────

export type ProfileGap = 'phone' | 'website' | 'hours' | 'category' | 'status';

/** Missing basics of the Places profile, in checklist order. */
export function profileGaps(places: PlacesHealthFacts): ProfileGap[] {
  const gaps: ProfileGap[] = [];
  if (!places.hasPhone) gaps.push('phone');
  if (!places.hasWebsite) gaps.push('website');
  if (!places.hasOpeningHours) gaps.push('hours');
  if (!places.hasCategory) gaps.push('category');
  if (places.businessStatus === 'CLOSED_TEMPORARILY' || places.businessStatus === 'CLOSED_PERMANENTLY') {
    gaps.push('status');
  }
  return gaps;
}

/**
 * 0–100 share of the profile basics that are in place: phone, website,
 * opening hours, category and an "open" status. An unknown status is left out
 * of the count (the checklist does the same). Photos are scored separately.
 */
export function profileCompleteness(places: PlacesHealthFacts): number {
  const checks = [places.hasPhone, places.hasWebsite, places.hasOpeningHours, places.hasCategory];
  if (places.businessStatus !== 'UNKNOWN') checks.push(places.businessStatus === 'OPERATIONAL');
  const done = checks.filter(Boolean).length;
  return Math.round((done / checks.length) * 100);
}

/**
 * Facts → `HealthSnapshotInput` of the §43 formula. Empty QR data is passed
 * as null (not 0): the formula reads 0 ratings as "a 0★ average with a little
 * confidence" and would pull the score down for a business that simply has no
 * QR ratings yet.
 */
export function buildHealthSnapshot(facts: HealthFacts): HealthSnapshotInput {
  const { places, google, qr } = facts;
  const hasQr = qr.ratings > 0;
  const googleReplied = google ? Math.max(0, google.total - google.unanswered) : 0;
  return {
    googleRating: places?.rating ?? google?.average ?? null,
    // Google omits the count when a place has no ratings: absent = 0.
    googleReviewCount: places ? (places.ratingCount ?? 0) : google ? google.total : null,
    googleMediaCount: places ? places.photoCount : null,
    // Q&A is not read (no API access): the formula treats null as neutral.
    googleUnansweredQs: null,
    profileComplete: places ? profileCompleteness(places) : null,
    feedbackTotal: hasQr ? qr.ratings : null,
    feedbackAvgRating: hasQr ? qr.average : null,
    feedbackLowRated: hasQr ? qr.lowRated : null,
    feedbackReplied: hasQr ? qr.answered : null,
    replyable: {
      total: qr.answerable + (google?.total ?? 0),
      replied: qr.answered + googleReplied,
    },
  };
}

export interface HealthPillars {
  /** Null when the Places profile could not be read (unknown, not zero). */
  profile: number | null;
  responsiveness: number;
  reputation: number;
}

export interface HealthRecommendation {
  id: string;
  severity: RecommendationSeverity;
  title: string;
  body: string;
  ctaLabel?: string;
  ctaHref?: string;
  /** The CTA opens a Google page (new tab). */
  external?: boolean;
}

export interface HealthResult {
  score: number;
  label: string;
  breakdown: HealthPillars;
  recommendations: HealthRecommendation[];
}

export interface HealthLinkContext {
  locale: HealthLocale;
  restaurantId: string;
}

/**
 * Score + pillars + recommendations. Without the Places profile the profile
 * pillar is unknown, so the overall score is the average of the other two
 * (they carry equal weight in the §43 formula) instead of counting the
 * profile as empty.
 */
export function computeGoogleHealth(facts: HealthFacts, ctx: HealthLinkContext): HealthResult {
  const snapshot = buildHealthSnapshot(facts);
  const breakdown = computeHealthScore(snapshot);
  const profileKnown = facts.places !== null;
  const score = profileKnown
    ? breakdown.overall
    : Math.round((breakdown.responsiveness + breakdown.reputation) / 2);
  return {
    score,
    label: scoreLabel(score, ctx.locale),
    breakdown: {
      profile: profileKnown ? breakdown.profile : null,
      responsiveness: breakdown.responsiveness,
      reputation: breakdown.reputation,
    },
    recommendations: buildHealthRecommendations(facts, snapshot, ctx),
  };
}

// ─────────────────────────────────────────────────────────────────────────
// Recommendations (formal "siz"; numbers only from the facts)
// ─────────────────────────────────────────────────────────────────────────

const SEVERITY_ORDER: Record<RecommendationSeverity, number> = { critical: 0, warn: 1, tip: 2 };

export const MAX_HEALTH_RECOMMENDATIONS = 5;

/** Google's own place to edit a Business Profile. */
export const GOOGLE_PROFILE_EDIT_URL = 'https://business.google.com/';

const GAP_LABEL: Record<HealthLocale, Record<ProfileGap, string>> = {
  tr: {
    phone: 'telefon',
    website: 'web sitesi',
    hours: 'çalışma saatleri',
    category: 'kategori',
    status: 'açık durumu',
  },
  en: {
    phone: 'phone',
    website: 'website',
    hours: 'opening hours',
    category: 'category',
    status: 'open status',
  },
};

export function formatHealthNumber(value: number, locale: HealthLocale, fractionDigits = 0): string {
  return value.toLocaleString(locale === 'en' ? 'en-US' : 'tr-TR', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

function percent(value: number, locale: HealthLocale): string {
  const n = formatHealthNumber(Math.round(value), locale);
  return locale === 'en' ? `${n}%` : `%${n}`;
}

function dashboardHref(ctx: HealthLinkContext, path: string): string {
  const base = `/${ctx.locale}/dashboard${path}`;
  return `${base}?restaurantId=${encodeURIComponent(ctx.restaurantId)}`;
}

/** Combined reply rate (0–100) of the answerable QR feedback + Google reviews, or null. */
export function replyRatePercent(facts: HealthFacts): number | null {
  const snapshot = buildHealthSnapshot(facts);
  const r = snapshot.replyable;
  if (!r || r.total <= 0) return null;
  return (r.replied / r.total) * 100;
}

/** Rating of the last 30 days vs the 30 before, when both have enough reviews to compare. */
export function googleRatingTrend(google: GoogleReviewFacts | null): 'down' | 'up' | 'flat' | null {
  if (!google || google.last30Average === null || google.prev30Average === null) return null;
  if (google.last30 < 3 || google.prev30 < 3) return null;
  const diff = google.last30Average - google.prev30Average;
  if (diff <= -0.3) return 'down';
  if (diff >= 0.3) return 'up';
  return 'flat';
}

export function buildHealthRecommendations(
  facts: HealthFacts,
  snapshot: HealthSnapshotInput,
  ctx: HealthLinkContext,
): HealthRecommendation[] {
  const tr = ctx.locale !== 'en';
  const { places, google, qr } = facts;
  const recs: HealthRecommendation[] = [];
  const gaps = places ? profileGaps(places).filter((g) => g !== 'status') : [];
  const gapList = gaps.map((g) => GAP_LABEL[ctx.locale][g]).join(', ');
  const editCta = {
    ctaLabel: tr ? "Google'da düzenle" : 'Edit on Google',
    ctaHref: GOOGLE_PROFILE_EDIT_URL,
    external: true,
  };
  const replyRate = replyRatePercent(facts);
  const qrUnanswered = Math.max(0, qr.answerable - qr.answered);
  const googleUnanswered = google?.unanswered ?? 0;

  // Status first: a wrong "closed" status hurts more than anything else.
  if (places?.businessStatus === 'CLOSED_TEMPORARILY') {
    recs.push({
      id: 'closed_temporarily',
      severity: 'critical',
      title: tr ? "Google'da geçici olarak kapalı görünüyorsunuz" : 'Google shows you as temporarily closed',
      body: tr
        ? 'Açıksanız durumu Google profilinizden güncelleyin; aksi halde müşteriler kapalı olduğunuzu düşünebilir.'
        : "If you are open, update the status on your Google profile; otherwise customers may think you're closed.",
      ...editCta,
    });
  } else if (places?.businessStatus === 'CLOSED_PERMANENTLY') {
    recs.push({
      id: 'closed_permanently',
      severity: 'critical',
      title: tr ? "Google'da kalıcı olarak kapandı görünüyorsunuz" : 'Google shows you as permanently closed',
      body: tr
        ? "Bu yanlışsa profilinizin durumunu Google'da hemen düzeltin."
        : 'If this is wrong, correct the status on your Google profile right away.',
      ...editCta,
    });
  }

  // §43 rules decide which of the shared recommendations apply; the text is
  // written here (formal Turkish, links with the active business).
  const shared = getProfileRecommendations(snapshot, ctx.locale);
  for (const rec of shared) {
    switch (rec.id) {
      case 'profile_incomplete':
        if (gaps.length === 0) break;
        recs.push({
          id: 'profile_incomplete',
          severity: 'critical',
          title: tr ? 'Google profilinizi tamamlayın' : 'Complete your Google profile',
          body: tr
            ? `Eksik bilgiler: ${gapList}. Bunları Google profilinizden ekleyebilirsiniz.`
            : `Missing: ${gapList}. You can add them on your Google profile.`,
          ...editCta,
        });
        break;
      case 'no_photos':
        recs.push({
          id: 'no_photos',
          severity: 'critical',
          title: tr ? 'İlk fotoğraflarınızı ekleyin' : 'Add your first photos',
          body: tr
            ? 'Profilinizde fotoğraf yok. Dış cephe, iç mekân ve ürün ya da hizmetlerinizden en az 4 fotoğraf ekleyin.'
            : 'Your profile has no photos. Add at least 4: the outside, the inside and your products or services.',
          ...editCta,
        });
        break;
      case 'few_photos': {
        const n = places?.photoCount ?? 0;
        recs.push({
          id: 'few_photos',
          severity: 'warn',
          title: tr ? 'Fotoğraf sayınızı artırın' : 'Add more photos',
          body: tr
            ? `Profilinizde ${n} fotoğraf görünüyor. En az 4 fotoğraf öneriyoruz: dış cephe, iç mekân, ürün ya da hizmet, ekip.`
            : `Your profile shows ${n} photo${n === 1 ? '' : 's'}. We suggest at least 4: the outside, the inside, a product or service, the team.`,
          ...editCta,
        });
        break;
      }
      case 'low_reply_rate': {
        if (replyRate === null) break;
        const toGoogle = googleUnanswered >= qrUnanswered && googleUnanswered > 0;
        recs.push({
          id: 'low_reply_rate',
          severity: 'warn',
          title: tr ? `Yanıt oranınız düşük: ${percent(replyRate, 'tr')}` : `Low reply rate: ${percent(replyRate, 'en')}`,
          body: tr
            ? '1–3 yıldızlı geri bildirimlerin ve Google yorumlarının çoğunu yanıtlamanızı öneririz. Kısa ve kişisel bir yanıt yeterlidir.'
            : 'We suggest replying to most 1–3 star feedback and Google reviews. A short, personal reply is enough.',
          ctaLabel: tr ? 'Yanıtlara git' : 'Go to replies',
          ctaHref: dashboardHref(ctx, toGoogle ? '/google-reviews' : '/feedbacks'),
        });
        break;
      }
      case 'few_google_reviews': {
        const n = snapshot.googleReviewCount ?? 0;
        recs.push({
          id: 'few_google_reviews',
          severity: 'warn',
          title: tr ? `Google'da ${n} yorumunuz var` : `${n} review${n === 1 ? '' : 's'} on Google`,
          body: tr
            ? 'Yorum sayınız az. Müşterilerin göreceği bir yere koyduğunuz QR kod, yorum bırakmayı kolaylaştırır.'
            : 'You have few reviews. A QR code placed where customers see it makes leaving one easy.',
          ctaLabel: tr ? 'QR oluştur' : 'Create a QR code',
          ctaHref: dashboardHref(ctx, '/qr'),
        });
        break;
      }
      case 'high_low_rating_rate': {
        if (qr.ratings <= 0) break;
        const share = (qr.lowRated / qr.ratings) * 100;
        recs.push({
          id: 'high_low_rating_rate',
          severity: 'tip',
          title: tr ? 'Düşük puan payı yüksek' : 'High share of low ratings',
          body: tr
            ? `Son 90 günde 1–3 yıldızlı QR puanlarının payı ${percent(share, 'tr')}. Hangi konuların öne çıktığını Analitik sayfasında görebilirsiniz.`
            : `In the last 90 days ${percent(share, 'en')} of your QR ratings were 1–3 stars. Analytics shows which topics come up most.`,
          ctaLabel: tr ? 'Analitiğe git' : 'Open analytics',
          ctaHref: dashboardHref(ctx, '/analytics'),
        });
        break;
      }
      default:
        // Rules without text here (e.g. Q&A, which is not read) are skipped.
        break;
    }
  }

  // Small profile gaps the §43 threshold does not flag.
  if (gaps.length > 0 && !recs.some((r) => r.id === 'profile_incomplete')) {
    recs.push({
      id: 'profile_gaps',
      severity: 'tip',
      title: tr ? 'Profilde küçük bir eksik var' : 'A small gap in your profile',
      body: tr
        ? `Eksik: ${gapList}. Google profilinizden ekleyebilirsiniz.`
        : `Missing: ${gapList}. You can add it on your Google profile.`,
      ...editCta,
    });
  }

  if (googleUnanswered > 0 && !recs.some((r) => r.id === 'low_reply_rate')) {
    recs.push({
      id: 'google_unanswered',
      severity: 'warn',
      title: tr
        ? `${formatHealthNumber(googleUnanswered, 'tr')} Google yorumu yanıt bekliyor`
        : `${formatHealthNumber(googleUnanswered, 'en')} Google review${googleUnanswered === 1 ? '' : 's'} awaiting a reply`,
      body: tr
        ? 'Yanıtsız yorumlara kısa ve kişisel yanıtlar yazın.'
        : 'Write short, personal replies to the reviews that have none yet.',
      ctaLabel: tr ? 'Google yorumlarına git' : 'Open Google reviews',
      ctaHref: dashboardHref(ctx, '/google-reviews'),
    });
  }

  if (facts.failingLinks > 0) {
    const n = facts.failingLinks;
    recs.push({
      id: 'broken_links',
      severity: 'warn',
      title: tr
        ? `${formatHealthNumber(n, 'tr')} platform bağlantısında sorun var`
        : `${formatHealthNumber(n, 'en')} platform link${n === 1 ? ' has' : 's have'} a problem`,
      body: tr
        ? 'Müşterinin açtığı yorum sayfası çalışmıyor olabilir. Bağlantıyı kontrol edip düzeltin.'
        : 'The review page your customers open may not work. Check the link and fix it.',
      ctaLabel: tr ? 'Bağlantılara git' : 'Open platform links',
      ctaHref: dashboardHref(ctx, '/platforms'),
    });
  }

  if (googleRatingTrend(google) === 'down' && google?.last30Average != null && google.prev30Average != null) {
    recs.push({
      id: 'rating_trend_down',
      severity: 'warn',
      title: tr ? 'Google puan ortalamanız düştü' : 'Your Google average has dropped',
      body: tr
        ? `Son 30 günün yorum ortalaması ${formatHealthNumber(google.last30Average, 'tr', 1)}, önceki 30 günün ${formatHealthNumber(google.prev30Average, 'tr', 1)}. Son yorumlardaki ortak konulara bakın.`
        : `The last 30 days average ${formatHealthNumber(google.last30Average, 'en', 1)}, the 30 days before ${formatHealthNumber(google.prev30Average, 'en', 1)}. Look for common topics in recent reviews.`,
      ctaLabel: tr ? 'Google yorumlarına git' : 'Open Google reviews',
      ctaHref: dashboardHref(ctx, '/google-reviews'),
    });
  }

  return recs
    .map((rec, index) => ({ rec, index }))
    .sort((a, b) => SEVERITY_ORDER[a.rec.severity] - SEVERITY_ORDER[b.rec.severity] || a.index - b.index)
    .map(({ rec }) => rec)
    .slice(0, MAX_HEALTH_RECOMMENDATIONS);
}

// ─────────────────────────────────────────────────────────────────────────
// Analysis (AI or rules)
// ─────────────────────────────────────────────────────────────────────────

export type HealthActionPriority = 'high' | 'medium' | 'low';

export interface HealthAction {
  title: string;
  body: string;
  priority: HealthActionPriority;
}

export interface HealthAnalysis {
  source: 'ai' | 'rules';
  summary: string;
  strengths: string[];
  risks: string[];
  actions: HealthAction[];
}

export const HEALTH_ACTIONS_MIN = 3;
export const HEALTH_ACTIONS_MAX = 5;
const LIST_MAX = 3;
const SUMMARY_MAX = 320;
const ITEM_MAX = 180;
const TITLE_MAX = 80;
const BODY_MAX = 240;

const PRIORITY_BY_SEVERITY: Record<RecommendationSeverity, HealthActionPriority> = {
  critical: 'high',
  warn: 'medium',
  tip: 'low',
};

function pillarName(key: keyof HealthPillars, locale: HealthLocale): string {
  const tr = locale !== 'en';
  if (key === 'profile') return tr ? 'Google profiliniz' : 'your Google profile';
  if (key === 'responsiveness') return tr ? 'yorumlara yanıt' : 'replying to reviews';
  return tr ? 'itibarınız' : 'your reputation';
}

/** Generic, always-true good practice used to reach three actions. */
function genericActions(locale: HealthLocale): HealthAction[] {
  const tr = locale !== 'en';
  return [
    {
      title: tr ? 'QR kodunuzu görünür yere koyun' : 'Put your QR code where people see it',
      body: tr
        ? 'Kasada, masada ya da teslim paketinde müşterinin göreceği bir yere yerleştirin.'
        : 'Place it at the till, on tables or in delivery bags where customers notice it.',
      priority: 'medium',
    },
    {
      title: tr ? 'Yorumlara düzenli yanıt verin' : 'Reply to reviews regularly',
      body: tr
        ? 'Haftada en az bir kez yanıt kutusuna bakın ve yanıtsız yorum bırakmayın.'
        : 'Check the reply inbox at least once a week and leave no review without a reply.',
      priority: 'low',
    },
    {
      title: tr ? 'Fotoğraflarınızı güncel tutun' : 'Keep your photos up to date',
      body: tr
        ? 'Menü, mekân ya da hizmetleriniz değiştiğinde Google profilinize yeni fotoğraf ekleyin.'
        : 'Add new photos to your Google profile when your menu, place or services change.',
      priority: 'low',
    },
  ];
}

/** Deterministic analysis (no AI): the fallback, and what non-AI plans see on request. */
export function buildRulesAnalysis(
  facts: HealthFacts,
  result: HealthResult,
  locale: HealthLocale,
): HealthAnalysis {
  const tr = locale !== 'en';
  const { places, google, qr } = facts;
  const pillars = (Object.entries(result.breakdown) as Array<[keyof HealthPillars, number | null]>).filter(
    (entry): entry is [keyof HealthPillars, number] => entry[1] !== null,
  );
  const best = pillars.reduce((a, b) => (b[1] > a[1] ? b : a));
  const worst = pillars.reduce((a, b) => (b[1] < a[1] ? b : a));

  const scoreText = `${formatHealthNumber(result.score, locale)}/100`;
  let summary = tr
    ? `Google işletme sağlığınız ${scoreText}: ${result.label}.`
    : `Your Google business health is ${scoreText}: ${result.label.toLowerCase()}.`;
  if (best[0] !== worst[0] && best[1] - worst[1] >= 10) {
    summary += tr
      ? ` En güçlü alanınız ${pillarName(best[0], 'tr')}; en çok ${pillarName(worst[0], 'tr')} tarafında geliştirme fırsatı var.`
      : ` Your strongest area is ${pillarName(best[0], 'en')}; the most room to grow is in ${pillarName(worst[0], 'en')}.`;
  }

  const rating = places?.rating ?? google?.average ?? null;
  const reviewCount = places ? (places.ratingCount ?? 0) : (google?.total ?? null);
  const replyRate = replyRatePercent(facts);
  const trend = googleRatingTrend(google);

  const strengths: string[] = [];
  if (rating !== null && rating >= 4.5 && (reviewCount ?? 0) >= 10) {
    strengths.push(
      tr
        ? `Google puanınız yüksek: ${formatHealthNumber(rating, 'tr', 1)}.`
        : `Your Google rating is high: ${formatHealthNumber(rating, 'en', 1)}.`,
    );
  }
  if (places && profileGaps(places).length === 0) {
    strengths.push(tr ? 'Profil bilgileriniz eksiksiz.' : 'Your profile details are complete.');
  }
  if (places && places.photoCount >= 4) {
    strengths.push(tr ? 'Profilinizde yeterli fotoğraf var.' : 'Your profile has enough photos.');
  }
  if (replyRate !== null && replyRate >= 80) {
    strengths.push(
      tr
        ? `Yorumların çoğuna yanıt veriyorsunuz (${percent(replyRate, 'tr')}).`
        : `You reply to most reviews (${percent(replyRate, 'en')}).`,
    );
  }
  if (trend === 'up') {
    strengths.push(
      tr ? 'Son 30 günün Google puan ortalaması yükseldi.' : 'Your Google average rose over the last 30 days.',
    );
  }
  if (qr.ratings > 0 && qr.average !== null && qr.average >= 4.5) {
    strengths.push(
      tr
        ? `QR ile gelen puanların ortalaması ${formatHealthNumber(qr.average, 'tr', 1)}.`
        : `Your QR ratings average ${formatHealthNumber(qr.average, 'en', 1)}.`,
    );
  }

  const risks: string[] = [];
  if (places?.businessStatus === 'CLOSED_TEMPORARILY' || places?.businessStatus === 'CLOSED_PERMANENTLY') {
    risks.push(
      tr ? "Google'da kapalı görünüyorsunuz." : 'Google shows your business as closed.',
    );
  }
  if (rating !== null && rating < 4) {
    risks.push(
      tr
        ? `Google puanınız ${formatHealthNumber(rating, 'tr', 1)}; 4'ün altında.`
        : `Your Google rating is ${formatHealthNumber(rating, 'en', 1)}, below 4.`,
    );
  }
  if (replyRate !== null && replyRate < 60) {
    risks.push(
      tr
        ? `Yanıt oranınız ${percent(replyRate, 'tr')}.`
        : `Your reply rate is ${percent(replyRate, 'en')}.`,
    );
  }
  if (trend === 'down') {
    risks.push(
      tr ? 'Son 30 günün Google puan ortalaması düştü.' : 'Your Google average fell over the last 30 days.',
    );
  }
  if (facts.failingLinks > 0) {
    risks.push(
      tr
        ? `${formatHealthNumber(facts.failingLinks, 'tr')} yorum bağlantısı çalışmıyor olabilir.`
        : `${formatHealthNumber(facts.failingLinks, 'en')} review link${facts.failingLinks === 1 ? '' : 's'} may not work.`,
    );
  }
  if (reviewCount !== null && reviewCount < 10) {
    risks.push(
      tr
        ? `Google'da yalnız ${formatHealthNumber(reviewCount, 'tr')} yorumunuz var.`
        : `You have only ${formatHealthNumber(reviewCount, 'en')} review${reviewCount === 1 ? '' : 's'} on Google.`,
    );
  }

  const actions: HealthAction[] = result.recommendations.map((rec) => ({
    title: rec.title,
    body: rec.body,
    priority: PRIORITY_BY_SEVERITY[rec.severity],
  }));
  for (const extra of genericActions(locale)) {
    if (actions.length >= HEALTH_ACTIONS_MIN) break;
    actions.push(extra);
  }

  return {
    source: 'rules',
    summary,
    strengths: strengths.slice(0, LIST_MAX),
    risks: risks.slice(0, LIST_MAX),
    actions: actions.slice(0, HEALTH_ACTIONS_MAX),
  };
}

// ─────────────────────────────────────────────────────────────────────────
// AI prompt + parser
// ─────────────────────────────────────────────────────────────────────────

/** Shape of `ChatMessage` in openai.ts (kept structural so this file has no I/O imports). */
export interface HealthChatMessage {
  role: 'system' | 'user';
  content: string;
}

/**
 * The facts as the model sees them: numbers and booleans only. From the
 * Google Maps (Places) profile only yes/no gaps go out — never its rating,
 * review count, photo count, texts or names (CLAUDE.md §5.1.2: Places content
 * is shown live, not handed to a sub-processor); the computed score and
 * pillars already reflect the rest.
 */
export function healthFactsForPrompt(facts: HealthFacts, result: HealthResult): Record<string, unknown> {
  const { places, google, qr } = facts;
  const replyRate = replyRatePercent(facts);
  return {
    healthScore: result.score,
    pillars: {
      profile: result.breakdown.profile,
      replying: result.breakdown.responsiveness,
      reputation: result.breakdown.reputation,
    },
    // true = missing / a problem on the Google profile.
    googleProfileGaps: places
      ? {
          missingPhone: !places.hasPhone,
          missingWebsite: !places.hasWebsite,
          missingOpeningHours: !places.hasOpeningHours,
          missingCategory: !places.hasCategory,
          noPhotos: places.photoCount === 0,
          fewPhotos: places.photoCount > 0 && places.photoCount < 4,
          noGoogleRatingYet: places.rating === null,
          markedClosedTemporarily: places.businessStatus === 'CLOSED_TEMPORARILY',
          markedClosedPermanently: places.businessStatus === 'CLOSED_PERMANENTLY',
        }
      : null,
    googleReviewsInBuaze: google
      ? {
          total: google.total,
          average: google.average === null ? null : Math.round(google.average * 10) / 10,
          starCounts: {
            one: google.distribution[0],
            two: google.distribution[1],
            three: google.distribution[2],
            four: google.distribution[3],
            five: google.distribution[4],
          },
          withoutReply: google.unanswered,
          last30Days: google.last30,
          previous30Days: google.prev30,
          last30DaysAverage: google.last30Average === null ? null : Math.round(google.last30Average * 10) / 10,
          previous30DaysAverage: google.prev30Average === null ? null : Math.round(google.prev30Average * 10) / 10,
        }
      : null,
    qrRatingsLast90Days: {
      total: qr.ratings,
      average: qr.average === null ? null : Math.round(qr.average * 10) / 10,
      oneToThreeStars: qr.lowRated,
      replyablePrivateFeedback: qr.answerable,
      replied: qr.answered,
    },
    replyRatePercent: replyRate === null ? null : Math.round(replyRate),
    brokenReviewLinks: facts.failingLinks,
  };
}

export function buildHealthAiMessages(
  facts: HealthFacts,
  result: HealthResult,
  locale: HealthLocale,
): HealthChatMessage[] {
  const language =
    locale === 'en'
      ? 'English'
      : 'Turkish, addressing the owner formally with "siz" (e.g. "ekleyin", "yanıtlayın")';
  const system = [
    'You are a reputation advisor for a small local business (a restaurant, café, salon, clinic or shop).',
    'You receive only a computed health score, yes/no gaps of its Google profile and aggregated numbers about its Google reviews and the customer ratings it collects with Buaze QR codes.',
    `Write a short health analysis for the business owner in ${language}.`,
    'Rules:',
    '- Use only the facts given. Never invent numbers, percentages, rankings, benchmarks or outcomes.',
    '- Do not promise more reviews, a higher rating, more visibility or more customers.',
    '- Never suggest asking only happy customers for reviews, offering anything in return for a review, or writing reviews for the business. These break Google policy.',
    '- Recommend only things the owner can do on their Google profile, in daily operations, or with these Buaze tools: QR codes, the reply inbox, platform links, analytics.',
    '- In googleProfileGaps, true means the item is missing or a problem; false means it is fine. "fewPhotos" means fewer than 4 photos.',
    '- Plain, short sentences. No jargon, no emoji, no markdown, no links.',
    'Return ONLY a JSON object, nothing else:',
    '{"summary": string (at most 2 sentences), "strengths": string[] (0-3 items), "risks": string[] (0-3 items), "actions": [{"title": string (at most 8 words), "body": string (one sentence), "priority": "high" | "medium" | "low"}] (3-5 items, most important first)}',
  ].join('\n');
  const user = `Facts (JSON):\n${JSON.stringify(healthFactsForPrompt(facts, result))}`;
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

/**
 * Review-incentive / gating advice the model must never put in front of an
 * owner (Google policy): an incentive word and a review word in the same
 * sentence (either order), "in return" wording, or fake / happy-only reviews.
 */
// Bare "karşılık" is left out on purpose: "yorumlara karşılık verin" means
// "reply to reviews" and is good advice.
const INCENTIVE_RE =
  /indirim|ikram|hediye|kupon|ödül|bedava|ücretsiz|çekiliş|promosyon|teşvik|karşılığı|karşılık olarak|bonus|puan kazan|discount|reward|gift|coupon|\bfree\b|incentiv|giveaway|raffle|prize|\bperks?\b/;
const REVIEW_RE = /yorum|review|puan|rating|yıldız|star/;
const POLICY_ALWAYS_RE = /karşılığında|in exchange|in return|sahte|fake|only happy|yalnızca memnun|sadece memnun/;

export function violatesReviewPolicy(text: string): boolean {
  const lower = text.toLocaleLowerCase('tr-TR');
  if (POLICY_ALWAYS_RE.test(lower)) return true;
  return lower.split(/[.!?;]/).some((sentence) => INCENTIVE_RE.test(sentence) && REVIEW_RE.test(sentence));
}

const LINK_RE = /https?:\/\/|www\./i;

/** Control, zero-width and bidi characters become spaces. */
function stripInvisible(value: string): string {
  let out = '';
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0;
    const invisible =
      code < 0x20 ||
      code === 0x7f ||
      (code >= 0x200b && code <= 0x200f) ||
      (code >= 0x202a && code <= 0x202e) ||
      (code >= 0x2066 && code <= 0x2069);
    out += invisible ? ' ' : ch;
  }
  return out;
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  // Drop control characters, markdown markers and list bullets; collapse spaces.
  let text = stripInvisible(value)
    .replace(/[*_`#>]/g, '')
    .replace(/^\s*(?:[-•]|\d+[.)])\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text || LINK_RE.test(text) || violatesReviewPolicy(text)) return null;
  if (text.length > max) {
    const cut = text.slice(0, max - 1);
    const space = cut.lastIndexOf(' ');
    text = `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, '')}…`;
  }
  return text;
}

function cleanList(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    const text = cleanText(item, ITEM_MAX);
    if (text && !out.includes(text)) out.push(text);
    if (out.length >= max) break;
  }
  return out;
}

function extractJsonObject(raw: string): unknown {
  const fenced = raw.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
  const start = fenced.indexOf('{');
  const end = fenced.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(fenced.slice(start, end + 1));
  } catch {
    return null;
  }
}

/**
 * Model answer → analysis, or null when it is unusable (the caller then uses
 * `buildRulesAnalysis`). Never throws. Items that carry a link or review-
 * incentive wording are dropped. Fewer than three valid actions are topped up
 * from `fallbackActions` (the rules' own actions), never invented.
 */
export function parseHealthAiAnswer(
  raw: string | null | undefined,
  fallbackActions: readonly HealthAction[] = [],
): HealthAnalysis | null {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  const parsed = extractJsonObject(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;

  const summary = cleanText(obj.summary, SUMMARY_MAX);
  if (!summary) return null;

  const actions: HealthAction[] = [];
  if (Array.isArray(obj.actions)) {
    for (const item of obj.actions) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const title = cleanText(rec.title, TITLE_MAX);
      const body = cleanText(rec.body, BODY_MAX);
      if (!title || !body) continue;
      const priority: HealthActionPriority =
        rec.priority === 'high' || rec.priority === 'medium' || rec.priority === 'low' ? rec.priority : 'medium';
      if (actions.some((a) => a.title === title)) continue;
      actions.push({ title, body, priority });
      if (actions.length >= HEALTH_ACTIONS_MAX) break;
    }
  }
  if (actions.length === 0) return null;
  for (const extra of fallbackActions) {
    if (actions.length >= HEALTH_ACTIONS_MIN) break;
    if (!actions.some((a) => a.title === extra.title)) actions.push(extra);
  }

  return {
    source: 'ai',
    summary,
    strengths: cleanList(obj.strengths, LIST_MAX),
    risks: cleanList(obj.risks, LIST_MAX),
    actions,
  };
}
