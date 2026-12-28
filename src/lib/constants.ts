/**
 * System-generated feedback comments and marker strings.
 * Centralizing these helps avoid magic string errors and simplifies maintenance.
 */
export const SYSTEM_FEEDBACK = {
  /**
   * Marker comment of ratings without a note, sent by review pages cached
   * before `Feedback.redirected` existed (CLAUDE.md §58).
   */
  HIGH_RATING_REDIRECT: 'High Rating Redirect',
} as const;

/**
 * Type-safe feedback comment types
 */
export type SystemFeedbackType = typeof SYSTEM_FEEDBACK[keyof typeof SYSTEM_FEEDBACK];

/**
 * Monthly feedback-ingest quota per plan.
 * `enterprise` is effectively unlimited; we expose a high ceiling so
 * the UI progress bar stays sensible without special-casing Infinity.
 */
export const PLAN_QUOTA: Record<string, number> = {
  trial: 500,
  monthly: 2000,
  yearly: 50000,
  enterprise: 999999,
};

export const PLAN_LABELS: Record<string, { tr: string; en: string }> = {
  trial: { tr: 'Deneme', en: 'Trial' },
  monthly: { tr: 'Aylık', en: 'Monthly' },
  yearly: { tr: 'Yıllık', en: 'Yearly' },
  enterprise: { tr: 'Kurumsal', en: 'Enterprise' },
  expired: { tr: 'Süresi doldu', en: 'Expired' },
};
