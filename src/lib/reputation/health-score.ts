// CLAUDE.md §X — Reputation OS Suite (health score + recommendations).
//
// Pure functions, DB / Google API agnostic. Caller fetches metrics and
// passes the snapshot to these helpers. Test-friendly (no I/O).
//
// Health score (0-100) is a composite of three pillars:
//   - Profile completeness     (0-100) — Google profile + media count
//   - Responsiveness           (0-100) — % feedback + Q&A replied
//   - Reputation               (0-100) — Google rating × review count weight
//
// We deliberately avoid AI sentiment / Vision API analysis — deterministic
// rules are cheaper, predictable, and KVKK-safe (no PII fed to vendors).

import type { Locale } from '../translations';

export interface HealthSnapshotInput {
  // Google Business Profile metrics
  googleRating: number | null; // 0-5
  googleReviewCount: number | null;
  googleMediaCount: number | null;
  googleUnansweredQs: number | null;
  profileComplete: number | null; // 0-100 — title + address + categories
  // Feedback panel metrics (internal Buaze data)
  feedbackTotal: number | null;
  feedbackAvgRating: number | null; // 1-5
  feedbackLowRated: number | null; // 1-3★ count
  feedbackReplied: number | null;
  /**
   * Reply coverage over 1–3★ private feedback + Google reviews (§58). When
   * present it replaces feedbackReplied / feedbackTotal, which counted
   * redirect events (never replyable) and ignored Google.
   */
  replyable?: { total: number; replied: number } | null;
}

export interface HealthScoreBreakdown {
  profile: number; // 0-100
  responsiveness: number; // 0-100
  reputation: number; // 0-100
  overall: number; // 0-100, weighted composite
}

const CLAMP_0_100 = (v: number): number => Math.max(0, Math.min(100, Math.round(v)));

/**
 * Composite 0-100 health score from snapshot metrics.
 *
 * Weights chosen so a brand-new restaurant (no reviews, no feedback) lands
 * around 30-40 (room to grow) rather than 0 (depressing) or 100 (misleading).
 * As real data accumulates, weights shift toward actual performance.
 */
export function computeHealthScore(snapshot: HealthSnapshotInput): HealthScoreBreakdown {
  // ─── 1. Profile completeness (40% weight) ──────────────────────────────
  // Google Business Profile dolu mu + medya yeterli mi?
  const profileBase = snapshot.profileComplete ?? 0; // 0-100
  const mediaScore =
    snapshot.googleMediaCount == null
      ? 50 // unknown → orta seviye, kullanıcı görmedi sayma
      : snapshot.googleMediaCount >= 10
        ? 100
        : snapshot.googleMediaCount >= 4
          ? 70
          : snapshot.googleMediaCount >= 1
            ? 40
            : 0;
  const profile = CLAMP_0_100(profileBase * 0.6 + mediaScore * 0.4);

  // ─── 2. Responsiveness (30% weight) ────────────────────────────────────
  // Feedback'lere yanıt verme oranı + Google'da cevapsız soru yok mu?
  const feedbackResponsiveness = snapshot.replyable
    ? snapshot.replyable.total > 0
      ? (snapshot.replyable.replied / snapshot.replyable.total) * 100
      : 50
    : snapshot.feedbackTotal && snapshot.feedbackTotal > 0
      ? ((snapshot.feedbackReplied ?? 0) / snapshot.feedbackTotal) * 100
      : 50; // henüz feedback yok → neutral
  const questionsScore =
    snapshot.googleUnansweredQs == null
      ? 80 // Q&A API kapalıysa optimistic varsay
      : snapshot.googleUnansweredQs === 0
        ? 100
        : snapshot.googleUnansweredQs <= 2
          ? 70
          : snapshot.googleUnansweredQs <= 5
            ? 40
            : 10;
  const responsiveness = CLAMP_0_100(feedbackResponsiveness * 0.6 + questionsScore * 0.4);

  // ─── 3. Reputation (30% weight) ────────────────────────────────────────
  // Google ratingi + feedback ratingi karışımı. Az review/feedback varsa
  // güveni az → çekingen score.
  const googleConfidence =
    snapshot.googleReviewCount == null
      ? 0
      : snapshot.googleReviewCount >= 50
        ? 1
        : snapshot.googleReviewCount >= 10
          ? 0.7
          : snapshot.googleReviewCount >= 3
            ? 0.4
            : 0.1;
  const googleScore = snapshot.googleRating != null ? (snapshot.googleRating / 5) * 100 : 0;
  const feedbackConfidence =
    snapshot.feedbackTotal == null
      ? 0
      : snapshot.feedbackTotal >= 30
        ? 1
        : snapshot.feedbackTotal >= 10
          ? 0.7
          : snapshot.feedbackTotal >= 3
            ? 0.4
            : 0.1;
  const feedbackScore = snapshot.feedbackAvgRating != null ? (snapshot.feedbackAvgRating / 5) * 100 : 0;
  const totalConfidence = googleConfidence + feedbackConfidence;
  const reputation =
    totalConfidence === 0
      ? 35 // henüz veri yok → "büyümeye açık" neutral
      : CLAMP_0_100(
          (googleScore * googleConfidence + feedbackScore * feedbackConfidence) / totalConfidence,
        );

  // ─── Overall (weighted average) ────────────────────────────────────────
  const overall = CLAMP_0_100(profile * 0.4 + responsiveness * 0.3 + reputation * 0.3);

  return { profile, responsiveness, reputation, overall };
}

// ─── Deterministic profile recommendations ─────────────────────────────────
//
// Deterministik kurallar (KVKK güvenli, Vision API yok). Metinlerde Google'ın
// sıralamasına / güvenine dair doğrulanamaz iddia veya uydurma sayı YOK (§35.8).
// Her öneri "priority" sıralı — UI top 3-5 öner.

export type RecommendationSeverity = 'critical' | 'warn' | 'tip';

export interface ProfileRecommendation {
  id: string;
  severity: RecommendationSeverity;
  title: string;
  body: string;
  // Optional CTA — UI surface'ta link veya buton render eder.
  ctaLabel?: string;
  ctaHref?: string;
}

/**
 * Deterministik öneri generator. Metric'ler null ise o öneri atlanır
 * (sessiz kalır, "veri yok" mesajıyla rahatsız etmez). Sıralama priority:
 * critical → warn → tip. Caller en fazla 5 öner.
 */
export function getProfileRecommendations(
  snapshot: HealthSnapshotInput,
  locale: Locale = 'tr',
): ProfileRecommendation[] {
  const isTr = locale !== 'en';
  const recs: ProfileRecommendation[] = [];

  // CRITICAL — profil temel eksik
  if ((snapshot.profileComplete ?? 100) < 60) {
    recs.push({
      id: 'profile_incomplete',
      severity: 'critical',
      title: isTr ? 'Profilinizi tamamlayın' : 'Complete your profile',
      body: isTr
        ? 'Profilinizdeki temel bilgiler (ad, adres, kategori, çalışma saatleri, telefon) eksiksiz olduğunda müşteriler size doğrudan ulaşabilir.'
        : 'Customers can reach you directly when the basics on your profile (name, address, category, hours, phone) are complete.',
      ctaLabel: isTr ? 'Google\'da düzenle' : 'Edit on Google',
      ctaHref: 'https://business.google.com/locations',
    });
  }

  // CRITICAL — sıfır fotoğraf
  if (snapshot.googleMediaCount === 0) {
    recs.push({
      id: 'no_photos',
      severity: 'critical',
      title: isTr ? 'İlk fotoğraflarınızı yükleyin' : 'Add your first photos',
      body: isTr
        ? 'Henüz fotoğraf yok. En az 4 fotoğraf ekleyin: dış cephe, iç mekan, ürün ya da hizmet, ekip.'
        : 'No photos yet. Add at least 4 photos: exterior, interior, a product or service, your team.',
      ctaLabel: isTr ? 'Fotoğraf ekle' : 'Add photos',
      ctaHref: 'https://business.google.com/locations',
    });
  }

  // WARN — az fotoğraf
  if (snapshot.googleMediaCount != null && snapshot.googleMediaCount > 0 && snapshot.googleMediaCount < 4) {
    recs.push({
      id: 'few_photos',
      severity: 'warn',
      title: isTr ? `Daha fazla fotoğraf ekleyin (şu an ${snapshot.googleMediaCount})` : `Add more photos (${snapshot.googleMediaCount} so far)`,
      body: isTr
        ? 'Müşteriler mekanı fotoğraflardan tanır. En az 4 fotoğraf öneriyoruz: dış cephe, iç mekan, en sevilen iki ürün ya da hizmet, ekibiniz.'
        : 'Customers get to know a place from its photos. We suggest at least 4: exterior, interior, your two favourite products or services, your team.',
      ctaLabel: isTr ? 'Fotoğraf ekle' : 'Add photos',
      ctaHref: 'https://business.google.com/locations',
    });
  }

  // WARN — yanıtsız sorular
  if (snapshot.googleUnansweredQs != null && snapshot.googleUnansweredQs > 0) {
    recs.push({
      id: 'unanswered_questions',
      severity: 'warn',
      title: isTr
        ? `${snapshot.googleUnansweredQs} soru yanıt bekliyor`
        : `${snapshot.googleUnansweredQs} question${snapshot.googleUnansweredQs > 1 ? 's' : ''} awaiting reply`,
      body: isTr
        ? 'Google\'daki soru bölümünde yanıtsız sorular var. Hızlı yanıt, müşterinin merak ettiği şeyi öğrenmesini sağlar.'
        : 'There are unanswered questions in your Google Q&A. A quick answer lets customers find out what they wanted to know.',
      ctaLabel: isTr ? 'Sorulara git' : 'Open Q&A',
      ctaHref: 'https://business.google.com/locations',
    });
  }

  // WARN — yanıt oranı düşük
  const replyBase = snapshot.replyable
    ? snapshot.replyable
    : snapshot.feedbackTotal != null && snapshot.feedbackReplied != null
      ? { total: snapshot.feedbackTotal, replied: snapshot.feedbackReplied }
      : null;
  if (replyBase && replyBase.total > 0) {
    const replyRate = (replyBase.replied / replyBase.total) * 100;
    if (replyRate < 60) {
      recs.push({
        id: 'low_reply_rate',
        severity: 'warn',
        title: isTr
          ? `Yanıt oranınız düşük: %${Math.round(replyRate)}`
          : `Your reply rate is low: ${Math.round(replyRate)}%`,
        body: isTr
          ? '1–3 yıldızlı geri bildirimlerin ve Google yorumlarının en az %60\'ını yanıtlamayı hedefleyin. Pulse AI taslakları bu işi hızlandırır.'
          : 'Aim to answer at least 60% of 1–3 star feedback and Google reviews. Pulse AI drafts speed this up.',
        ctaLabel: isTr ? 'Yorumlara git' : 'Open reviews',
      });
    }
  }

  // WARN — az Google review
  if (snapshot.googleReviewCount != null && snapshot.googleReviewCount < 10) {
    recs.push({
      id: 'few_google_reviews',
      severity: 'warn',
      title: isTr
        ? `Sadece ${snapshot.googleReviewCount} Google yorumu`
        : `Only ${snapshot.googleReviewCount} Google reviews`,
      body: isTr
        ? 'Yorum sayınız az. QR kod, müşterilerinizin yorum bırakmasını kolaylaştırır.'
        : 'You have few reviews. A QR code makes it easy for customers to leave one.',
      ctaLabel: isTr ? 'QR oluştur' : 'Create QR',
      ctaHref: '/dashboard/qr',
    });
  }

  // TIP — pluck-low-rating sayısı yüksek
  if (
    snapshot.feedbackTotal != null &&
    snapshot.feedbackLowRated != null &&
    snapshot.feedbackTotal >= 10
  ) {
    const lowRate = (snapshot.feedbackLowRated / snapshot.feedbackTotal) * 100;
    if (lowRate > 25) {
      recs.push({
        id: 'high_low_rating_rate',
        severity: 'tip',
        title: isTr ? 'Düşük puanların payı yüksek' : 'Many low ratings',
        body: isTr
          ? `Son puanlarda 1–3 yıldızın payı %${Math.round(lowRate)}. Müşterilerin en çok hangi konuyu yazdığını Analitik sayfasında görebilirsiniz.`
          : `1–3 stars make up ${Math.round(lowRate)}% of recent ratings. The Analytics page shows which topics customers write about most.`,
        ctaLabel: isTr ? 'Analitiğe git' : 'Open analytics',
        ctaHref: '/dashboard/analytics',
      });
    }
  }

  // TIP — Pulse AI kapalı (caller bu bilgiyi ayrı sağlar; burada metric'ten
  // türetemiyoruz, snapshot'ta enableAiDraft yok. Caller ister opsiyonel
  // olarak ekleyebilir — şimdilik atla.)

  return recs;
}

// ─── Format helpers (UI side) ──────────────────────────────────────────────

/**
 * Tek skoru "Çok iyi / İyi / Orta / Geliştirilmeli" gibi label'a çevir.
 */
export function scoreLabel(score: number, locale: Locale = 'tr'): string {
  const isTr = locale !== 'en';
  if (score >= 85) return isTr ? 'Çok iyi' : 'Excellent';
  if (score >= 70) return isTr ? 'İyi' : 'Good';
  if (score >= 50) return isTr ? 'Orta' : 'Fair';
  if (score >= 30) return isTr ? 'Geliştirilmeli' : 'Needs work';
  return isTr ? 'Kritik' : 'Critical';
}

/**
 * Skor delta için renkli "yön" işareti.
 */
export function scoreDeltaSign(delta: number): { sign: '+' | '-' | '='; color: 'positive' | 'negative' | 'neutral' } {
  if (delta > 1) return { sign: '+', color: 'positive' };
  if (delta < -1) return { sign: '-', color: 'negative' };
  return { sign: '=', color: 'neutral' };
}
