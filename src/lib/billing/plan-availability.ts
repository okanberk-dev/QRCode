/**
 * Which plan an owner may pay for by card (CLAUDE.md §15.2, 2026-12-14).
 * Pure, client-safe.
 *
 * An active plan is on sale to everyone. A plan taken off sale (Başlangıç and
 * Büyüme, src/lib/plan-catalog.ts RETIRED_PLAN_MATCH_NAMES) stays payable for
 * the owner whose subscription is on it, so they renew or extend at their own
 * price instead of being moved to Genel + modules. Once the period has ended
 * (canceled / expired) the plan is gone for them too: they continue on Genel.
 */
export function planCheckoutAllowed(
  plan: { id: string; isActive: boolean },
  sub: { subscriptionPlanId: string | null; status: string } | null | undefined,
): boolean {
  if (plan.isActive) return true;
  return (
    !!sub &&
    sub.subscriptionPlanId === plan.id &&
    (sub.status === 'active' || sub.status === 'past_due')
  );
}
