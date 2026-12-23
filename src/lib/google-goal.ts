// Google puan hedefi (saf; tests/google-goal.test.ts).
//
// Sahip ulaşmak istediği Google puanını seçer, Buaze kalan yolu hesaplar:
// - `reviewsNeeded`: gelen her yorum 5 yıldız olursa gereken en az yeni yorum.
//   Hedef "ortalama gerçekten bu sayı olur" diye alınır; Google yuvarlayarak
//   daha erken gösterebilir, bu yüzden verilen sayı iyimser değildir.
// - `pace`: son 90 günde gelen yorumların kendi ortalamasıyla ne kadar sürer.
//   Yalnız saklanan yorumlar varsa (Business Profile). Yeni yorumlar hedefin
//   altındaysa hedefe varılmaz ve bu açıkça söylenir.
//
// Places'ten okunan puan ve yorum sayısı saklanmaz (§5.1.2); yalnız ekranda
// hesaba girer. Saklanan tek şey sahibin seçtiği hedeftir.

export const GOAL_MIN = 3;
export const GOAL_MAX = 4.9;
/** Bundan az yorumla "bu gidişle" hesabı yapılmaz. */
export const PACE_MIN_REVIEWS = 5;
export const PACE_WINDOW_DAYS = 90;
const MONTHS_IN_WINDOW = 3;
const OPTION_COUNT = 5;

const round1 = (v: number) => Math.round(v * 10) / 10;

/** Saklanan ya da gönderilen hedef: 3,0–4,9 arası, tek ondalık; değilse null. */
export function readRatingGoal(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const goal = round1(value);
  return goal >= GOAL_MIN && goal <= GOAL_MAX ? goal : null;
}

export type GoogleStanding = { average: number; count: number };
export type RecentReviews = { count: number; average: number | null };

export type GoalPace =
  | { kind: 'months'; months: number }
  /** Yeni yorumların ortalaması hedefin altında (ya da ona eşit). */
  | { kind: 'away' }
  | null;

export type GoalPlan = { goal: number; reached: boolean; reviewsNeeded: number; pace: GoalPace };

/** Ortalaması `perReview` olan kaç yeni yorum ortalamayı hedefe çıkarır. */
function reviewsTo(goal: number, now: GoogleStanding, perReview: number): number {
  return Math.max(1, Math.ceil((now.count * (goal - now.average)) / (perReview - goal) - 1e-9));
}

export function planGoal(goal: number, now: GoogleStanding, recent: RecentReviews | null): GoalPlan {
  // Google tek ondalık gösterir: ekranda hedefi gören sahip hedefe ulaşmıştır.
  if (round1(now.average) >= goal) return { goal, reached: true, reviewsNeeded: 0, pace: null };
  let pace: GoalPace = null;
  if (recent && recent.average !== null && recent.count >= PACE_MIN_REVIEWS) {
    if (recent.average <= goal) pace = { kind: 'away' };
    else {
      const months = reviewsTo(goal, now, recent.average) / (recent.count / MONTHS_IN_WINDOW);
      pace = { kind: 'months', months: Math.max(1, Math.ceil(months - 1e-9)) };
    }
  }
  return { goal, reached: false, reviewsNeeded: reviewsTo(goal, now, 5), pace };
}

/** Seçilebilecek hedefler: şimdiki puanın bir üstünden başlayarak en çok beş tane. */
export function goalOptions(now: GoogleStanding): Array<{ goal: number; reviewsNeeded: number }> {
  const out: Array<{ goal: number; reviewsNeeded: number }> = [];
  for (let goal = Math.max(GOAL_MIN, round1(now.average + 0.1)); goal <= GOAL_MAX + 1e-9 && out.length < OPTION_COUNT; goal = round1(goal + 0.1)) {
    const plan = planGoal(goal, now, null);
    if (!plan.reached) out.push({ goal, reviewsNeeded: plan.reviewsNeeded });
  }
  return out;
}

/** GET /api/restaurants/[id]/google/goal */
export type GoalResponse = {
  goal: number | null;
  /** Business Profile'dan saklanan yorumlar; bağlı değilse null (ekran Places'i okur). */
  stored: (GoogleStanding & { recent: RecentReviews }) | null;
  /** Son 30 günde Google yorum sayfası açılan müşteri. */
  sent30: number;
};
