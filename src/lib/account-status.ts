/**
 * What the workspace owner's account stands on right now (CLAUDE.md §15.2).
 * One answer for every page that says it: Modüller, Faturalama, the locked
 * module notice, Hesabım and the pricing page. Pure and client-safe
 * (tests/account-status.test.ts).
 *
 * `User.plan` is a label, not a package: an admin could set "Yıllık" on an
 * account that never had a package, and one page then said "Yıllık, etkin"
 * while another said "no active plan". Only a subscription row linked to a
 * package is a package; a paid label (or an active row) without one is
 * `unassigned`: our team opened the account by hand.
 *
 * This describes the account. It gives no right and takes none away: a module
 * works when its switch is on in the business (`Restaurant.*Enabled`).
 */
import { FREE_PLAN } from '@/lib/free-tier';

export type AccountStatus =
  /** The free trial runs. */
  | 'trial'
  /** Free use, after a trial or a period that ended. */
  | 'free'
  /** A package paid by card, period running. */
  | 'card'
  /** A card payment failed; the grace period runs. */
  | 'past_due'
  /** A package our team bills. */
  | 'contract'
  /** Opened by our team without a package. */
  | 'unassigned'
  /** Nothing running: an ended trial, a cancelled or expired period, a team seat. */
  | 'none';

export interface AccountStatusInput {
  user: { plan: string | null; trialEndsAt: Date | string | null } | null;
  subscription: {
    /** Lifecycle bucket ('trial' | 'monthly' | 'yearly' | 'enterprise' | 'free'). */
    plan: string | null;
    status: string | null;
    source: string | null;
    subscriptionPlanId: string | null;
    trialEndsAt?: Date | string | null;
  } | null;
  now?: Date;
}

export interface AccountStanding {
  status: AccountStatus;
  /** Trial end, for a running or an ended trial; null otherwise. */
  trialEnd: Date | null;
}

/** `User.plan` values that open nothing by themselves: a lapsed plan and a team seat. */
const NOT_OPEN: readonly string[] = ['expired', 'team'];

function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function accountStanding({ user, subscription: sub, now = new Date() }: AccountStatusInput): AccountStanding {
  const label = user?.plan ?? null;
  // The subscription row wins once present, the user's own label otherwise;
  // free use wins over a row that no longer runs.
  const plan = label === FREE_PLAN && sub?.status !== 'active' ? FREE_PLAN : (sub?.plan ?? label ?? 'trial');
  if (plan === FREE_PLAN && !(sub?.status === 'active' && sub.subscriptionPlanId)) {
    return { status: 'free', trialEnd: null };
  }
  if (plan === 'trial') {
    const trialEnd = toDate(sub?.trialEndsAt ?? user?.trialEndsAt ?? null);
    // No end date stored: still the onboarding trial (the panel keeps it open).
    return { status: !trialEnd || trialEnd.getTime() > now.getTime() ? 'trial' : 'none', trialEnd };
  }

  if (sub) {
    if (sub.status !== 'active' && sub.status !== 'past_due') return { status: 'none', trialEnd: null };
    if (sub.source === 'paynkolay') return { status: sub.status === 'past_due' ? 'past_due' : 'card', trialEnd: null };
    return { status: sub.subscriptionPlanId ? 'contract' : 'unassigned', trialEnd: null };
  }
  return { status: NOT_OPEN.includes(plan) ? 'none' : 'unassigned', trialEnd: null };
}

/** What "Paketiniz" reads on an account our team opened without a package. */
export const UNASSIGNED_PLAN: Record<'tr' | 'en', string> = {
  tr: 'Paket atanmamış',
  en: 'No plan assigned',
};
