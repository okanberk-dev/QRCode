import { NextRequest, NextResponse } from 'next/server';
import { withCronGuard } from '@/lib/cron-guard';
import { runLifecycleEmails } from '@/lib/lifecycle-email-rules';
import { runTrialReminders } from '@/lib/trial-reminders';
import { expireLapsedPaynkolayPeriods } from '@/lib/billing/paynkolay-billing';
import { moveLapsedOwnersToFree } from '@/lib/free-tier-server';
import { runPlanEndingReminders } from '@/lib/plan-ending-reminders';
import { applyModulesAfterPaidTrials } from '@/lib/plan-modules';
import { isCatchUpDay, runAttendanceWeekly } from '@/lib/attendance-weekly';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

// Daily owner mail cron (CLAUDE.md §21.34 + §21.11), `0 8 * * *` UTC.
//
// One invocation runs both owner-facing daily mail jobs:
//   1. lifecycle rules — qr_not_downloaded (lifetime), first_feedback_tips
//      (lifetime), upgrade_suggestion (30-day cooldown); idempotent through
//      LifecycleEmailLog
//   2. trial reminders — 3 days and 1 day before the trial ends
// On Tuesdays also the weekly staff hours mails Monday's run did not get out.
// The trial reminders used to be a separate cron an hour later.
//
// Each job is isolated: if one throws, the other still runs and the error is
// reported in the response (withCronGuard turns a 5xx into 200 + Sentry so
// Vercel does not send "cron run failed" mail, §21.12).

async function handleCron(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const errors: string[] = [];
  const lifecycle = await runLifecycleEmails().catch((err) => {
    console.error('[lifecycle-emails cron] lifecycle failed', err);
    errors.push('lifecycle');
    return null;
  });
  const trialReminders = await runTrialReminders().catch((err) => {
    console.error('[lifecycle-emails cron] trial reminders failed', err);
    errors.push('trial_reminders');
    return null;
  });

  // Card periods never renew automatically: remind the owner 7 days and 1 day
  // before the end (src/lib/plan-ending-reminders.ts).
  const planEnding = await runPlanEndingReminders().catch((err) => {
    console.error('[lifecycle-emails cron] plan ending reminders failed', err);
    errors.push('plan_ending');
    return null;
  });

  // Card (PayNKolay) periods are never renewed automatically (CLAUDE.md §44).
  const lapsedCardPeriods = await expireLapsedPaynkolayPeriods().catch((err) => {
    console.error('[lifecycle-emails cron] card period expiry failed', err);
    errors.push('card_period_expiry');
    return null;
  });

  // Ended trials and card periods: every owner continues on the
  // free plan (CLAUDE.md §15.2, src/lib/free-tier-server.ts).
  const freePlan = await moveLapsedOwnersToFree().catch((err) => {
    console.error('[lifecycle-emails cron] free plan sweep failed', err);
    errors.push('free_plan');
    return null;
  });

  // Owners who paid during the trial keep every module until the trial end;
  // then their package and paid add-ons apply (src/lib/plan-modules.ts).
  const paidTrialModules = await applyModulesAfterPaidTrials().catch((err) => {
    console.error('[lifecycle-emails cron] paid trial modules failed', { code: err instanceof Error ? err.name : 'unknown' });
    errors.push('paid_trial_modules');
    return null;
  });

  const attendance = isCatchUpDay(new Date())
    ? await runAttendanceWeekly({ deadline: Date.now() + 60_000 }).catch((err) => {
        console.error('[lifecycle-emails cron] staff hours mails failed', { code: err instanceof Error ? err.name : 'unknown' });
        errors.push('attendance_weekly');
        return null;
      })
    : null;

  // Everything that runs every day has failed.
  if (errors.filter((step) => step !== 'attendance_weekly').length === 6) {
    return NextResponse.json({ error: 'cron_failed', failed: errors }, { status: 500 });
  }
  return NextResponse.json({ ok: errors.length === 0, lifecycle, trialReminders, planEnding, lapsedCardPeriods, freePlan, paidTrialModules, attendance, failed: errors });
}

export const GET = withCronGuard('/api/cron/lifecycle-emails', handleCron);
