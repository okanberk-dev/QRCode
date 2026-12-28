/**
 * One place for panel metric definitions and their pure math (CLAUDE.md §58).
 *
 * Vocabulary (every panel page uses these words for these numbers):
 * - Puan (rating): every QR rating, whatever the customer did next. Average
 *   rating uses all of them.
 * - Notsuz puan: a rating without a private note. `Feedback.redirected` is
 *   true (the name is older than the meaning). An event, not a review: no
 *   text, not in the inbox by default, never sent to AI.
 * - Açılan yorum sayfası (redirect): a rating without a note whose customer
 *   opened a review page; `platform` says which (`openedReviewPage`). Without
 *   a platform the customer rated and left.
 * - Geri bildirim (feedback): a rating with a private note
 *   (`redirected = false`). These are the inbox rows.
 * - Yanıt bekleyen (pending): 1–3★ feedback with no reply where the customer
 *   left an e-mail, all time. Replies go out by e-mail only, so feedback
 *   without an e-mail can never be answered: no composer, no "needs reply"
 *   chip, not counted as pending and not in the reply-rate denominator.
 * Pure: no Prisma, no React — tests pin the math (tests/feedback-metrics.test.ts).
 */

/** A reply can be sent: the customer left an e-mail (replies go out by e-mail). */
export function hasReplyChannel(email: string | null | undefined): boolean {
  return typeof email === 'string' && email.trim() !== '';
}

/** Ratings at or below this are "low": the only feedback that gets a reply. */
export const LOW_RATING_MAX = 3;

/** 1–3★, not replied yet, and the customer left an e-mail. */
export function needsReply(f: {
  rating: number;
  isReplied?: boolean | null;
  customerEmail?: string | null;
}): boolean {
  return f.rating <= LOW_RATING_MAX && f.isReplied !== true && hasReplyChannel(f.customerEmail);
}

type EmailClause = { email: { not: null } } | { NOT: { email: string } };

/**
 * Prisma `where` fragment: the customer left a usable e-mail. Its single
 * `AND` key must not be spread into a where that has its own `AND`.
 */
export const HAS_EMAIL: { AND: EmailClause[] } = {
  AND: [{ email: { not: null } }, { NOT: { email: '' } }],
};

/** Prisma `where` fragment: low feedback that can and should get a reply. */
export const NEEDS_REPLY: {
  rating: { lte: number };
  replies: { none: Record<string, never> };
  AND: EmailClause[];
} = {
  rating: { lte: LOW_RATING_MAX },
  replies: { none: {} },
  ...HAS_EMAIL,
};

/**
 * From here on the customer screen promises that a note is read only by the
 * business. The website widget may show older notes, never one written after.
 */
export const NOTES_PRIVATE_SINCE = new Date('2026-12-28T15:00:00Z');

/** Prisma `where` fragment: rated without a note and opened a review page. */
export const OPENED_REVIEW_PAGE = { redirected: true, platform: { not: null } } as const;

/** Same rule for a row that is already read. */
export function openedReviewPage(f: { redirected?: boolean | null; platform?: string | null }): boolean {
  return f.redirected === true && Boolean(f.platform?.trim());
}

/** Reviews older than this when they get their first reply are a backlog reply. */
export const BACKLOG_REPLY_DAYS = 30;

export type MetricKey =
  | 'ratings'
  | 'avgRating'
  | 'feedback'
  | 'redirects'
  | 'pending'
  | 'lowReplyRate'
  | 'replyTime'
  | 'newCustomers'
  | 'googleReviews'
  | 'googleUnreplied'
  | 'googleReplyRate'
  | 'customers'
  | 'segment'
  | 'returning'
  | 'satisfaction'
  | 'atRisk';

export const METRICS: Record<MetricKey, { tr: string; en: string; infoTr: string; infoEn: string }> = {
  ratings: {
    tr: 'Puan',
    en: 'Ratings',
    infoTr: 'QR ile puan veren müşteri sayısı. Not yazmadan ayrılanlar da sayılır.',
    infoEn: 'Customers who rated through the QR, including those who left without a note.',
  },
  avgRating: {
    tr: 'Ortalama puan',
    en: 'Average rating',
    infoTr: 'Seçili dönemdeki tüm QR puanlarının ortalaması (1–5).',
    infoEn: 'Average of every QR rating in the selected period (1–5).',
  },
  feedback: {
    tr: 'Geri bildirim',
    en: 'Feedback',
    infoTr: 'Müşterinin size not yazdığı puanlar. Yorumlar sayfasında listelenir.',
    infoEn: 'Ratings where the customer wrote you a note. Listed on the Reviews page.',
  },
  redirects: {
    tr: 'Açılan yorum sayfası',
    en: 'Review page opened',
    infoTr: 'Puan verdikten sonra Google gibi bir platformun yorum sayfasını açan müşteri. Yorum yazıp yazmadığını o platform bilir. Size not da yazan müşteri geri bildirim olarak sayılır.',
    infoEn: 'Customers who opened a review page such as Google after rating. Whether they wrote a review is known only there. A customer who also wrote you a note counts as feedback.',
  },
  pending: {
    tr: 'Yanıt bekleyen',
    en: 'Awaiting reply',
    infoTr: 'Müşterinin e-posta bıraktığı, henüz yanıt verilmemiş 1–3 yıldızlı geri bildirimler (tüm zamanlar). E-posta bırakmayan müşteriye yanıt gönderilemediği için sayılmaz.',
    infoEn: '1–3 star feedback with no reply yet where the customer left an e-mail (all time). Feedback without an e-mail cannot be answered, so it is not counted.',
  },
  lowReplyRate: {
    tr: 'Yanıt oranı',
    en: 'Reply rate',
    infoTr: 'Seçili dönemde gelen ve müşterinin e-posta bıraktığı 1–3 yıldızlı geri bildirimlerden yanıtlananların oranı.',
    infoEn: 'Share of 1–3 star feedback in the selected period, where the customer left an e-mail, that got a reply.',
  },
  replyTime: {
    tr: 'Yanıt süresi',
    en: 'Reply time',
    infoTr: 'Dönemde gelen ve yanıtlanan geri bildirimlerde ilk yanıta kadar geçen sürenin medyanı. 30 günden eski yorumlara sonradan verilen yanıtlar ayrı sayılır.',
    infoEn: 'Median time to the first reply for feedback that arrived in the period. Replies to reviews older than 30 days are counted separately.',
  },
  newCustomers: {
    tr: 'Yeni müşteri',
    en: 'New customers',
    infoTr: 'Dönemde iletişim bilgisi bırakan ve KVKK onayı veren farklı müşteri sayısı.',
    infoEn: 'Distinct customers in the period who left contact details and gave privacy consent.',
  },
  googleReviews: {
    tr: 'Google yorumu',
    en: 'Google reviews',
    infoTr: 'Google’dan son senkronda alınan yorum sayısı.',
    infoEn: 'Reviews received from Google in the last sync.',
  },
  googleUnreplied: {
    tr: 'Yanıtsız',
    en: 'Unreplied',
    infoTr: 'Google’da işletme yanıtı olmayan yorumlar.',
    infoEn: 'Google reviews without an owner reply.',
  },
  googleReplyRate: {
    tr: 'Yanıt oranı',
    en: 'Reply rate',
    infoTr: 'İşletme yanıtı olan Google yorumlarının oranı.',
    infoEn: 'Share of Google reviews with an owner reply.',
  },
  customers: {
    tr: 'Müşteri',
    en: 'Customers',
    infoTr: 'E-posta ya da telefon bırakan, KVKK onaylı farklı kişiler. Aynı kişinin tekrar gelen geri bildirimleri tek kişi sayılır.',
    infoEn: 'Distinct people who left an email or phone and gave privacy consent. Repeat feedback from one person counts once.',
  },
  segment: {
    tr: 'Müşteri grubu',
    en: 'Customer group',
    infoTr: 'VIP: 5+ değerlendirme, ortalama 4★ ve üstü. Risk: 3+ değerlendirme, ortalama 3★ altı. Kayıp: 2+ değerlendirme, 90 günden uzun süredir gelmedi.',
    infoEn: 'VIP: 5+ ratings, average 4★ or more. At risk: 3+ ratings, average below 3★. Lost: 2+ ratings, not back for over 90 days.',
  },
  // Plain-language stand-in for "NPS" (2026-11-28): 5★ share minus 1–3★ share.
  satisfaction: {
    tr: 'Memnuniyet farkı',
    en: 'Happy vs unhappy',
    infoTr: '5★ veren müşterilerin oranından 1–3★ verenlerin oranı çıkarılır. Artıdaysa memnun müşteri daha fazladır; 4★ iki tarafa da sayılmaz. −100 ile +100 arasındadır.',
    infoEn: 'The share of 5★ ratings minus the share of 1–3★ ratings. Above zero means more happy customers than unhappy ones; 4★ counts for neither. Ranges from −100 to +100.',
  },
  returning: {
    tr: 'Tekrar gelen',
    en: 'Returning',
    infoTr: 'Birden fazla geri bildirim bırakan müşterilerin oranı.',
    infoEn: 'Share of customers who left more than one piece of feedback.',
  },
  atRisk: {
    tr: 'Risk',
    en: 'At risk',
    infoTr: '3+ değerlendirme ve ortalama 3★ altı olan müşteriler.',
    infoEn: 'Customers with 3+ ratings and an average below 3★.',
  },
};

export function metricLabel(key: MetricKey, isTr: boolean): string {
  return isTr ? METRICS[key].tr : METRICS[key].en;
}

export function metricInfo(key: MetricKey, isTr: boolean): string {
  return isTr ? METRICS[key].infoTr : METRICS[key].infoEn;
}

export type ChangeTone = 'good' | 'bad' | 'neutral';

export interface ChangeText {
  /** "Değişim yok", "+12%", "3 kat", "Yeni" … */
  text: string;
  /** ↑ / ↓ or '' when unchanged. */
  arrow: '↑' | '↓' | '';
  tone: ChangeTone;
}

/**
 * Period-over-period change for a count or duration.
 * - equal (incl. 0 → 0): "Değişim yok"
 * - previous 0: "Yeni"
 * - twice as much or more: "3 kat" / "3×" — no "%999+"
 * - else rounded percent; a fall is always a percent ("%57", never "2,3 kat").
 * `lowerIsBetter` (durations) flips the tone: shorter = good (green ↓).
 */
export function describeChange(
  current: number,
  previous: number,
  opts: { isTr: boolean; lowerIsBetter?: boolean },
): ChangeText {
  const { isTr, lowerIsBetter = false } = opts;
  if (current === previous) return { text: isTr ? 'Değişim yok' : 'No change', arrow: '', tone: 'neutral' };
  const up = current > previous;
  const arrow = up ? '↑' : '↓';
  const tone: ChangeTone = up !== lowerIsBetter ? 'good' : 'bad';
  if (previous === 0) return { text: isTr ? 'Yeni' : 'New', arrow, tone };
  if (current === 0) return { text: isTr ? 'Sıfıra indi' : 'Down to zero', arrow, tone };
  // Only growth reads as "3 kat": a fall is always a share of what there was.
  const ratio = up ? current / previous : 1;
  if (ratio >= 2) {
    const n = ratio >= 10 ? Math.round(ratio) : Math.round(ratio * 10) / 10;
    const nText = String(n).replace('.', isTr ? ',' : '.');
    return { text: isTr ? `${nText} kat` : `${nText}×`, arrow, tone };
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return { text: isTr ? 'Değişim yok' : 'No change', arrow: '', tone: 'neutral' };
  // Something is left, so a fall never reads as 100%.
  const shown = up ? pct : Math.min(99, Math.abs(pct));
  return { text: isTr ? `%${shown}` : `${shown}%`, arrow, tone };
}

/**
 * The average next to the owner's target, compared as they are shown: an
 * average written as 5,00 has reached a target of 5,0, it is not above it.
 */
export function ratingTargetText(average: number, target: number, isTr: boolean): string {
  const goal = isTr ? target.toFixed(1).replace('.', ',') : target.toFixed(1);
  const diff = Math.round(average * 100) - Math.round(target * 10) * 10;
  if (diff === 0) return isTr ? `Hedefinize (${goal}) ulaştınız` : `You reached your target of ${goal}`;
  if (diff > 0) return isTr ? `Hedefinizin (${goal}) üstünde` : `Above your target of ${goal}`;
  return isTr ? `Hedefinizin (${goal}) altında` : `Below your target of ${goal}`;
}

/** Rating change (absolute, one decimal). 0.0 → "Değişim yok". */
export function describeRatingChange(current: number | null, previous: number | null, isTr: boolean): ChangeText | null {
  if (current === null || previous === null || current <= 0 || previous <= 0) return null;
  const diff = Math.round((current - previous) * 10) / 10;
  if (diff === 0) return { text: isTr ? 'Değişim yok' : 'No change', arrow: '', tone: 'neutral' };
  const abs = Math.abs(diff).toFixed(1);
  return {
    text: isTr ? abs.replace('.', ',') : abs,
    arrow: diff > 0 ? '↑' : '↓',
    tone: diff > 0 ? 'good' : 'bad',
  };
}

export interface ReplyTiming {
  createdAt: Date;
  /** First reply time, or null when unreplied. */
  firstReplyAt: Date | null;
}

export interface ReplyTimeStats {
  /** Median reply time (ms) of reviews created in the period; null if none. */
  medianMs: number | null;
  /** Reviews created in the period that got a reply (median sample size). */
  answered: number;
  /** Replies in the period to reviews older than BACKLOG_REPLY_DAYS at reply time. */
  backlogReplies: number;
}

/** Median of a non-empty list (ms). */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function computeReplyTimes(
  items: ReplyTiming[],
  period: { start: Date; end: Date },
): ReplyTimeStats {
  const backlogMs = BACKLOG_REPLY_DAYS * 86_400_000;
  const lags: number[] = [];
  let backlogReplies = 0;
  for (const item of items) {
    if (!item.firstReplyAt) continue;
    const lag = item.firstReplyAt.getTime() - item.createdAt.getTime();
    if (lag < 0) continue;
    const createdIn = item.createdAt >= period.start && item.createdAt < period.end;
    const repliedIn = item.firstReplyAt >= period.start && item.firstReplyAt < period.end;
    if (lag > backlogMs) {
      if (repliedIn) backlogReplies += 1;
      continue;
    }
    if (createdIn) lags.push(lag);
  }
  return { medianMs: median(lags), answered: lags.length, backlogReplies };
}

/** "45 dk", "1 sa 15 dk", "3 gün" (en: "45 min", "1 h 15 min", "3 days"). */
export function formatDuration(ms: number, isTr: boolean): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return isTr ? `${minutes} dk` : `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours < 24) {
    if (rest === 0) return isTr ? `${hours} sa` : `${hours} h`;
    return isTr ? `${hours} sa ${rest} dk` : `${hours} h ${rest} min`;
  }
  const days = Math.round(hours / 24);
  return isTr ? `${days} gün` : `${days} ${days === 1 ? 'day' : 'days'}`;
}

/** Reply rate over feedback + Google reviews, weighted by volume. */
export function combinedReplyRate(parts: Array<{ replied: number; total: number }>): number | null {
  const total = parts.reduce((a, p) => a + p.total, 0);
  if (total === 0) return null;
  const replied = parts.reduce((a, p) => a + Math.min(p.replied, p.total), 0);
  return (replied / total) * 100;
}

/** "%0 olumlu, %100 olumsuz" style text for topic sentiment. */
export function topicSentimentText(pos: number, neg: number, isTr: boolean): string {
  return isTr ? `%${pos} olumlu, %${neg} olumsuz` : `${pos}% positive, ${neg}% negative`;
}

/** Topics mentioned fewer times than this are shown faded as "az veri". */
export const TOPIC_MIN_MENTIONS = 3;

const PLATFORM_NAMES: Record<string, string> = {
  google: 'Google',
  yemeksepeti: 'Yemeksepeti',
  getir: 'Getir',
  trendyol_go: 'Uber Eats Trendyol Go',
  tripadvisor: 'Tripadvisor',
  airbnb: 'Airbnb',
  booking: 'Booking',
  yandex: 'Yandex',
  yelp: 'Yelp',
  foursquare: 'Foursquare',
};

/**
 * What a rating without a note did next: "Google yorum sayfasını açtı", or
 * only rated.
 */
export function redirectBadgeLabel(platform: string | null | undefined, isTr: boolean): string {
  const key = (platform || '').toLowerCase();
  const name = PLATFORM_NAMES[key];
  if (!name) return isTr ? 'Yalnız puan verdi' : 'Rated only';
  return isTr ? `${name} yorum sayfasını açtı` : `Opened the ${name} review page`;
}

