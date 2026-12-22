// Owner home: four small counts read in ONE raw SQL statement instead of one
// round trip each (see dashboard/page.tsx). This module maps that row to the
// numbers the page renders. Pure, no imports, so tests can pin the mapping
// (tests/dashboard-home-feedback-stats.test.ts).

/** Column names of the raw stats row (snake_case, as Postgres returns them). */
export interface HomeFeedbackStatsRow {
  /** 1–3★ private feedback with a customer e-mail and no reply, all time. */
  unreplied_count: bigint | number | null;
  /** Customers in the "Kayıp" group (2+ ratings, over 90 days since the last), archived ones left out. */
  churned_customers: bigint | number | null;
  /** QR codes generated for the setup-checklist business. */
  activation_qr_count: bigint | number | null;
  /** Newest failing Google link check in the last 24 h; NULL when none. */
  google_failing_check_at: Date | null;
}

export interface HomeFeedbackStats {
  unrepliedCount: number;
  churnedCustomers: number;
  activationQrCount: number;
  googleFailingCheckAt: Date | null;
}

function toCount(value: bigint | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return Number(value);
}

/** `row` is undefined when the account has no business in scope: all zero. */
export function mapHomeFeedbackStats(row: HomeFeedbackStatsRow | undefined): HomeFeedbackStats {
  return {
    unrepliedCount: toCount(row?.unreplied_count),
    churnedCustomers: toCount(row?.churned_customers),
    activationQrCount: toCount(row?.activation_qr_count),
    googleFailingCheckAt: row?.google_failing_check_at ?? null,
  };
}
