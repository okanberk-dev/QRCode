import { SYSTEM_FEEDBACK } from './constants';
import { hasReplyChannel } from '@/lib/feedback-metrics';
import {
  renderForgotPassword,
  renderWelcome,
  renderFormConfirmation,
  renderLowRatingAlert,
  renderNewReview,
  renderWeeklyReport,
  renderNewsletter,
  renderCustomerReply,
  renderTrialEnding,
  renderContactAdmin,
  renderTeamInvite,
  renderVerifyEmail,
  renderQrNotDownloaded,
  renderFirstFeedbackTips,
  renderUpgradeSuggestion,
  renderPlanEndingReminder,
  renderFreePlanStarted,
  renderWeeklyDigestSummary,
  renderAuditCompleted,
  renderMonthlyHealthReport,
  renderPasswordChanged,
  renderTeamMemberJoined,
  renderAccountDeletionScheduled,
  renderAccountDeletionCanceled,
  renderRatingDropAlert,
  renderDataExportConfirmation,
  renderImpersonationStart,
  renderBillingRenewalUpcoming,
  renderBillingPeriodEnded,
  renderBillingCardRetention,
  renderAttendanceWeekly,
  renderStaffAnswer,
  renderStaffInvite,
  renderStaffRequest,
  renderStaffReset,
  type AttendanceWeeklyParams,
  type BillingRenewalUpcomingParams,
  type BillingPeriodEndedParams,
  type BillingCardRetentionParams,
  type FormType,
  type NewsletterPost,
  type WeeklyReportParams,
  type WelcomeParams,
  type CustomerReplyParams,
  type TrialEndingParams,
  type ContactAdminParams,
  type TeamInviteParams,
  type QrNotDownloadedParams,
  type FirstFeedbackTipsParams,
  type UpgradeSuggestionParams,
  type PlanEndingReminderParams,
  type FreePlanStartedParams,
  type WeeklyDigestSummaryParams,
  type MonthlyHealthReportParams,
  // Wave B (CLAUDE.md §38.B) — type imports omitted; public senders below
  // inline their param objects, so the template-side `*Params` types are
  // not re-exported through email.ts.
} from './email/templates';
import { escapeHtml as _escapeHtml } from './email/escape';
import { sendResendEmail } from './email-internal';
import { notifyOpsOfMailFailure } from './email/ops-alert';

// Re-exported so existing imports of `escapeHtml` from this file keep working.
export const escapeHtml = _escapeHtml;

export async function sendMail(args: { to: string | string[]; subject: string; html: string; text: string; replyTo?: string; headers?: Record<string, string> }): Promise<boolean> {
  return sendResendEmail(args);
}

function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL || 'https://www.buaze.com';
}

// ─── Public utility ─────────────────────────────────────────────────────
// Newsletter unsubscribe URL builder. Used by templates and the admin
// trigger endpoint alike — keep the route shape in one place.
export function getUnsubscribeUrl(token: string): string {
  return `${appUrl()}/api/newsletter/unsubscribe?token=${encodeURIComponent(token)}`;
}

// ─── Feedback notifications ─────────────────────────────────────────────
// Branches by rating: ≤2 = low-rating-alert (red urgency), ≥4 = new-review
// (positive lime), 3 = low-rating-alert without the danger framing. The
// public NotificationParams interface is preserved so callers do not change.
export interface NotificationParams {
  rating: number;
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  comment?: string | null;
  branch?: string | null;
  tableNumber?: string | null;
  restaurantName?: string;
  toEmail?: string | null;
  aspects?: { food?: number; service?: number; atmosphere?: number } | null;
  feedbackId?: string;
  locale?: 'tr' | 'en';
  platform?: string | null;
  /** Where the review was left: the business's Buaze QR form (default) or
   *  Google. Decides the subject ("Google yorumu geldi" / "Buaze yorumu
   *  geldi"), the source chip and which inbox the link opens. */
  source?: 'buaze' | 'google';
  /** Yorumun bırakıldığı an (`Feedback.createdAt`). Mail damgası bunu
   *  kullanır; verilmezse render anı damgalanır (cron/retry'da yanıltıcı). */
  submittedAt?: Date | string | null;
  /** Gösterim saat dilimi (IANA). Default `Europe/Istanbul`. */
  timeZone?: string | null;
}

export async function sendFeedbackNotification(data: NotificationParams): Promise<boolean> {
  const recipientEmail = data.toEmail || process.env.NOTIFICATION_EMAIL || 'hello@buaze.com';
  if (!recipientEmail) return false;

  const restaurantName = data.restaurantName || 'Restoran';
  const locale = data.locale ?? 'tr';
  const source = data.source === 'google' ? 'google' : 'buaze';
  const reviewUrl = `${appUrl()}/${locale}/auth/login?redirect=${encodeURIComponent(
    source === 'google'
      ? `/${locale}/dashboard/google-reviews`
      : `/${locale}/dashboard/feedbacks` + (data.feedbackId ? `?highlight=${data.feedbackId}` : '')
  )}`;

  const safeComment = data.comment === SYSTEM_FEEDBACK.HIGH_RATING_REDIRECT ? null : data.comment ?? null;

  let rendered;
  if (data.rating >= 4) {
    rendered = await renderNewReview({
      rating: data.rating,
      restaurantName,
      customerName: data.name,
      comment: safeComment,
      branch: data.branch,
      platform: data.platform,
      reviewUrl,
      submittedAt: data.submittedAt ?? null,
      timeZone: data.timeZone ?? null,
      source,
    }, locale);
  } else {
    rendered = await renderLowRatingAlert({
      rating: data.rating,
      restaurantName,
      customerName: data.name,
      comment: safeComment,
      branch: data.branch,
      tableNumber: data.tableNumber,
      reviewUrl,
      submittedAt: data.submittedAt ?? null,
      timeZone: data.timeZone ?? null,
      source,
      // §58: Buaze feedback without a customer e-mail cannot be answered.
      canReply: source === 'google' || hasReplyChannel(data.email),
    }, locale);
  }

  const ok = await sendResendEmail({
    template: data.rating <= 3 ? 'low-rating-alert' : 'new-review',
    locale,
    to: recipientEmail,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    logMetadata: { rating: data.rating, feedbackId: data.feedbackId, source },
  });
  if (!ok) {
    // Phase 8: critical mail. Low-rating alert that doesn't reach the
    // owner means a complaint goes unanswered for hours; positive
    // 5-star notifications less urgent but still worth surfacing so
    // ops can check the recipient inbox / Resend dashboard.
    await notifyOpsOfMailFailure({
      template: data.rating >= 4 ? 'new-review' : 'low-rating-alert',
      recipient: recipientEmail,
      reason: 'sendResendEmail returned false (see app logs for HTTP status / network error)',
      metadata: {
        feedbackId: data.feedbackId,
        rating: data.rating,
        restaurantName,
        branch: data.branch,
      },
    });
  }
  return ok;
}

// ─── Weekly digest ──────────────────────────────────────────────────────

export interface WeeklyDigestParams {
  to: string;
  locale: 'tr' | 'en';
  restaurantName: string;
  period: { from: Date; to: Date };
  stats: WeeklyReportParams['stats'];
  /** Pulse AI çıkarımı (`extractWeeklyInsight()`) — boş ise mailde
   *  AI section'ı gizlenir. */
  aiInsight?: WeeklyReportParams['aiInsight'];
  /** Phase 8c+ (CLAUDE.md §38.21) — bu hafta yorum bırakan müşterilerin
   *  segment dağılımı. weekly-digest-runner deriveCustomerFields ile
   *  hesaplar; tüm değerler 0 ise mailde section gizlenir. */
  segmentCounts?: WeeklyReportParams['segmentCounts'];
}

export async function sendWeeklyDigest(params: WeeklyDigestParams): Promise<boolean> {
  const dashboardUrl = `${appUrl()}/${params.locale}/dashboard`;
  const rendered = await renderWeeklyReport(
    {
      restaurantName: params.restaurantName,
      period: params.period,
      stats: params.stats,
      dashboardUrl,
      aiInsight: params.aiInsight,
      segmentCounts: params.segmentCounts,
    },
    params.locale,
  );
  return sendResendEmail({
    template: 'weekly-report',
    locale: params.locale,
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
}

// ─── Weekly digest summary (ops mail to hello@buaze.com) ─────────────────

/**
 * Pazartesi 10:00 UTC'de hello@buaze.com'a haftalık digest gönderim
 * özetini iletir. CLAUDE.md §21.x — gönderim listesi + AI çalıştığı
 * restoranlar + skipped/failed sayıları.
 *
 * @returns true → mail Resend'e başarıyla gitti, false → fail.
 */
export async function sendWeeklyDigestSummary(args: {
  to: string;
  locale?: 'tr' | 'en';
  data: WeeklyDigestSummaryParams;
}): Promise<boolean> {
  const rendered = renderWeeklyDigestSummary(args.data, args.locale ?? 'tr');
  return sendResendEmail({
    template: 'weekly-digest-summary',
    locale: args.locale ?? 'tr',
    to: args.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
}

// ─── Forgot password ────────────────────────────────────────────────────

export async function sendPasswordResetEmail(params: {
  to: string;
  code: string;
  resetUrl: string;
  locale?: 'tr' | 'en';
  ip?: string | null;
  device?: string | null;
}): Promise<boolean> {
  const rendered = await renderForgotPassword(
    { code: params.code, resetUrl: params.resetUrl, ip: params.ip, device: params.device },
    params.locale ?? 'tr',
  );
  const ok = await sendResendEmail({
    template: 'forgot-password',
    locale: params.locale ?? 'tr',
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    logMetadata: { ip: params.ip ?? null, device: params.device ?? null },
  });
  if (!ok) {
    // Phase 8: a forgot-password mail that bounces locks the user out
    // of their account. Surface to ops so support can manually issue
    // a recovery code via the admin panel.
    await notifyOpsOfMailFailure({
      template: 'forgot-password',
      recipient: params.to,
      reason: 'sendResendEmail returned false',
      metadata: { ip: params.ip ?? undefined, device: params.device ?? undefined },
    });
  }
  return ok;
}

// ─── Welcome ────────────────────────────────────────────────────────────

export async function sendWelcomeEmail(params: {
  to: string;
  firstName?: string | null;
  locale?: 'tr' | 'en';
}): Promise<boolean> {
  const locale = params.locale ?? 'tr';
  const dashboardUrl = `${appUrl()}/${locale}/dashboard`;
  const rendered = await renderWelcome({ firstName: params.firstName, dashboardUrl } satisfies WelcomeParams, locale);
  return sendResendEmail({
    template: 'welcome',
    locale,
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
}

// ─── Stage A4 §38.96 — Impersonation start mail (KVKK transparency) ─────

/**
 * Owner'a "Hesabınıza X yönetici Y nedeniyle eriştir, Z dakika boyunca aktif"
 * mailı gönderir. KVKK §13.9 transparency disipline + audit complementary.
 *
 * HTML: Pulse `impersonation-start` render-only template (security notice
 * look). recipient + reason CRLF strip (CLAUDE.md §37.2 H + §37.7).
 */
function stripCtl(value: unknown, max = 1000): string | null {
  if (typeof value !== 'string') return null;
  return value.replace(/[\r\n\t]/g, ' ').trim().slice(0, max) || null;
}

export async function sendImpersonationStartEmail(params: {
  recipient: string;
  recipientName: string | null;
  adminUsername: string;
  reason: string;
  endsAt: Date;
  locale: 'tr' | 'en';
}): Promise<boolean> {
  const recipient = stripCtl(params.recipient, 256);
  if (!recipient) return false;
  // stripCtl removes CRLF/tab (header-injection defense). These stay RAW:
  // the plain-text body uses them as-is and renderImpersonationStart escapes
  // them for the HTML body, so an admin-supplied reason/username can't inject
  // markup into the recipient's mail client (§21.1 / §37.6 escape discipline).
  const adminUsername = stripCtl(params.adminUsername, 80) ?? 'Yönetici';
  const reason = stripCtl(params.reason, 500) ?? '(belirtilmemiş)';
  const recipientName = stripCtl(params.recipientName, 100);

  const subject =
    params.locale === 'en'
      ? `[Buaze] An admin opened a support session on your account`
      : `[Buaze] Hesabınıza destek erişimi açıldı`;

  // HTML and plain text come from the same render so the two bodies can't drift
  // (§46 — the "session ends at" time is shown in the business display time
  // zone, not the server's UTC).
  const { html, text } = renderImpersonationStart(
    { recipientName, adminUsername, reason, endsAt: params.endsAt },
    params.locale === 'en' ? 'en' : 'tr',
  );

  return sendResendEmail({
    template: 'impersonation-start',
    locale: params.locale ?? 'tr',
    to: recipient,
    subject,
    html,
    text,
    logMetadata: { adminUsername },
    headers: {
      // No marketing tracking for transactional security mail.
      'X-Buaze-Mail-Type': 'impersonation-start',
    },
  });
}

// ─── Team invite (Faz 4) ────────────────────────────────────────────────

/**
 * Section 5 — Team davet maili. POST /api/team + resend-invite endpoint'leri
 * tarafından çağrılır. Token URL'inde inviteToken olur, expiresInDays default 7.
 */
export async function sendTeamInviteEmail(params: TeamInviteParams & {
  to: string;
  locale?: 'tr' | 'en';
}): Promise<boolean> {
  const { to, locale, ...rest } = params;
  const rendered = renderTeamInvite(rest, locale ?? 'tr');
  return sendResendEmail({
    template: 'team-invite',
    locale: locale ?? 'tr',
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
}

// ─── Verify email (§22 davet akışı) ─────────────────────────────────────

/**
 * §22 — E-posta onay maili. Davet kabul + register sonrası ZORUNLU gate.
 * Login akışı emailVerified=false ise 403 + check-email yönlendirir; bu mail
 * o gate'i açan tek-kullanımlık linki taşır (24 saat geçerli).
 *
 * Kritik mail: notifyOpsOfMailFailure ile wire'lı (CLAUDE.md §21.33). Resend
 * çakılırsa ops alert mailbox'una düşer; gönderilmediğinde kullanıcı hesabı
 * locked kalır → manuel müdahale gerekir.
 */
export async function sendVerifyEmail(params: {
  to: string;
  firstName?: string | null;
  verifyUrl: string;
  locale?: 'tr' | 'en';
}): Promise<boolean> {
  const locale = params.locale ?? 'tr';
  const rendered = await renderVerifyEmail(
    { firstName: params.firstName, verifyUrl: params.verifyUrl },
    locale,
  );
  const ok = await sendResendEmail({
    template: 'verify-email',
    locale,
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
  if (!ok) {
    await notifyOpsOfMailFailure({
      template: 'verify-email',
      recipient: params.to,
      reason: 'send_failed',
      metadata: { locale },
    });
  }
  return ok;
}

// ─── Password changed confirmation (Wave B1, CLAUDE.md §38.B) ───────────
// Fires from /api/user/profile PUT whenever the owner saves a new password.
// Companion to forgot-password (reset flow). Same ops-alert wiring as
// forgot-password / verify-email — a missed delivery on a password change
// is a security observability gap, not just a UX hiccup.

export async function sendPasswordChangedEmail(params: {
  to: string;
  firstName?: string | null;
  resetUrl: string;
  ip?: string | null;
  device?: string | null;
  account?: string | null;
  changedAt?: Date;
  locale?: 'tr' | 'en';
}): Promise<boolean> {
  const locale = params.locale ?? 'tr';
  const rendered = await renderPasswordChanged(
    {
      firstName: params.firstName,
      resetUrl: params.resetUrl,
      ip: params.ip,
      device: params.device,
      account: params.account,
      changedAt: params.changedAt,
    },
    locale,
  );
  const ok = await sendResendEmail({
    template: 'password-changed',
    locale,
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    logMetadata: { account: params.account ?? null },
  });
  if (!ok) {
    await notifyOpsOfMailFailure({
      template: 'password-changed',
      recipient: params.to,
      reason: 'send_failed',
      userLocale: locale,
      metadata: { locale, account: params.account ?? null },
    });
  }
  return ok;
}

// ─── Team member joined (Wave B2, CLAUDE.md §38.B) ──────────────────────
// Mails the OWNER when an invitee accepts. Ops alert wired because team
// changes surface security context. (The "member removed" mail was retired
// in 2026-11: the owner had just removed the member themselves.)

export async function sendTeamMemberJoinedEmail(params: {
  to: string;
  ownerName?: string | null;
  memberName: string;
  roleLabel: string;
  locationNames: string[] | null;
  teamUrl: string;
  locale?: 'tr' | 'en';
}): Promise<boolean> {
  const locale = params.locale ?? 'tr';
  const rendered = await renderTeamMemberJoined(
    {
      ownerName: params.ownerName,
      memberName: params.memberName,
      roleLabel: params.roleLabel,
      locationNames: params.locationNames,
      teamUrl: params.teamUrl,
    },
    locale,
  );
  const ok = await sendResendEmail({
    template: 'team-member-joined',
    locale,
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    logMetadata: { memberName: params.memberName, role: params.roleLabel },
  });
  if (!ok) {
    await notifyOpsOfMailFailure({
      template: 'team-member-joined',
      recipient: params.to,
      reason: 'send_failed',
      userLocale: locale,
      metadata: { memberName: params.memberName, role: params.roleLabel },
    });
  }
  return ok;
}

// ─── Account deletion lifecycle (Wave B4, CLAUDE.md §38.B + §38.193) ────
// Owner-initiated soft-delete with a 30-day grace window. One mail fires
// when the deletion is scheduled (carries the cancel link); a second
// fires when the cancel is exercised. Hard-delete itself is executed by
// /api/cron/process-scheduled-deletions — no separate "deleted" mail
// because the inbox would be unreachable at that point.

export async function sendAccountDeletionScheduledEmail(params: {
  to: string;
  firstName?: string | null;
  accountEmail: string;
  scheduledFor: Date;
  daysRemaining: number;
  cancelUrl: string;
  locale?: 'tr' | 'en';
}): Promise<boolean> {
  const locale = params.locale ?? 'tr';
  const rendered = await renderAccountDeletionScheduled(
    {
      firstName: params.firstName,
      accountEmail: params.accountEmail,
      scheduledFor: params.scheduledFor,
      daysRemaining: params.daysRemaining,
      cancelUrl: params.cancelUrl,
    },
    locale,
  );
  const ok = await sendResendEmail({
    template: 'account-deletion-scheduled',
    locale,
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    logMetadata: { account: params.accountEmail, daysRemaining: params.daysRemaining },
  });
  if (!ok) {
    await notifyOpsOfMailFailure({
      template: 'account-deletion-scheduled',
      recipient: params.to,
      reason: 'send_failed',
      userLocale: locale,
      metadata: { account: params.accountEmail, daysRemaining: params.daysRemaining },
    });
  }
  return ok;
}

export async function sendAccountDeletionCanceledEmail(params: {
  to: string;
  firstName?: string | null;
  accountEmail: string;
  dashboardUrl: string;
  locale?: 'tr' | 'en';
}): Promise<boolean> {
  const locale = params.locale ?? 'tr';
  const rendered = await renderAccountDeletionCanceled(
    {
      firstName: params.firstName,
      accountEmail: params.accountEmail,
      dashboardUrl: params.dashboardUrl,
    },
    locale,
  );
  const ok = await sendResendEmail({
    template: 'account-deletion-canceled',
    locale,
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    logMetadata: { account: params.accountEmail },
  });
  if (!ok) {
    await notifyOpsOfMailFailure({
      template: 'account-deletion-canceled',
      recipient: params.to,
      reason: 'send_failed',
      userLocale: locale,
      metadata: { account: params.accountEmail },
    });
  }
  return ok;
}

// ─── Rating drop alert + data export confirmation ───────────────────────
// Both ops-alert wired. The weekly rating-drop cron gates its sender with a
// LifecycleEmailLog cooldown; the export confirmation fires once per export.

export async function sendRatingDropAlertEmail(params: {
  to: string;
  firstName?: string | null;
  restaurantName: string;
  currentAvg: number;
  baselineAvg: number;
  delta: number;
  reviewCount: number;
  inboxUrl: string;
  locale?: 'tr' | 'en';
}): Promise<boolean> {
  const locale = params.locale ?? 'tr';
  const rendered = await renderRatingDropAlert(
    {
      firstName: params.firstName, restaurantName: params.restaurantName,
      currentAvg: params.currentAvg, baselineAvg: params.baselineAvg,
      delta: params.delta, reviewCount: params.reviewCount, inboxUrl: params.inboxUrl,
    },
    locale,
  );
  const ok = await sendResendEmail({
    template: 'rating-drop-alert',
    locale,
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    logMetadata: {
      restaurantName: params.restaurantName,
      currentAvg: params.currentAvg,
      baselineAvg: params.baselineAvg,
      delta: params.delta,
    },
  });
  if (!ok) {
    await notifyOpsOfMailFailure({
      template: 'rating-drop-alert', recipient: params.to, reason: 'send_failed', userLocale: locale,
      metadata: { restaurantName: params.restaurantName, currentAvg: params.currentAvg, baselineAvg: params.baselineAvg, delta: params.delta },
    });
  }
  return ok;
}

export async function sendDataExportConfirmationEmail(params: {
  to: string;
  firstName?: string | null;
  accountEmail: string;
  ip?: string | null;
  device?: string | null;
  exportedAt?: Date;
  locale?: 'tr' | 'en';
}): Promise<boolean> {
  const locale = params.locale ?? 'tr';
  const rendered = await renderDataExportConfirmation(
    { firstName: params.firstName, accountEmail: params.accountEmail, ip: params.ip, device: params.device, exportedAt: params.exportedAt },
    locale,
  );
  const ok = await sendResendEmail({
    template: 'data-export-confirmation',
    locale,
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    logMetadata: { account: params.accountEmail },
  });
  if (!ok) {
    await notifyOpsOfMailFailure({
      template: 'data-export-confirmation', recipient: params.to, reason: 'send_failed', userLocale: locale,
      metadata: { account: params.accountEmail },
    });
  }
  return ok;
}

// ─── Form confirmation (contact / career / roi / newsletter) ────────────

export async function sendFormConfirmationEmail(params: {
  to: string;
  formType: FormType;
  name?: string | null;
  details?: Array<{ label: string; value: string }>;
  followUpUrl?: string;
  locale?: 'tr' | 'en';
  /** Opsiyonel ekler — örn. ROI lead'leri için generated PDF rapor.
   *  Resend HTTP attachments sözleşmesiyle birebir uyumlu (base64 content). */
  attachments?: Array<{ filename: string; content: string; contentType?: string }>;
}): Promise<boolean> {
  const rendered = await renderFormConfirmation(
    { formType: params.formType, name: params.name, details: params.details, followUpUrl: params.followUpUrl },
    params.locale ?? 'tr',
  );
  return sendResendEmail({
    template: `form-confirmation:${params.formType}`,
    locale: params.locale ?? 'tr',
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    attachments: params.attachments,
    logMetadata: { formType: params.formType },
  });
}

// ─── Contact form (admin notification) ──────────────────────────────────
// Fires when a user submits the public contact form. Sender helper is
// sync-rendering (no DB-driven copy) — the inline copy in the template is
// the source of truth for now. See CLAUDE.md §21.26 if you want to lift
// this into the MailTemplate CMS later.
export async function sendContactAdminEmail(params: ContactAdminParams & { to: string | string[]; replyTo?: string; locale?: 'tr' | 'en' }): Promise<boolean> {
  const { to, replyTo, locale, ...rest } = params;
  const rendered = renderContactAdmin(rest, locale ?? 'tr');
  return sendResendEmail({
    template: 'contact-admin',
    locale: locale ?? 'tr',
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    replyTo,
  });
}

// ─── Customer reply (low rating → customer) ─────────────────────────────

export async function sendCustomerReplyEmail(params: CustomerReplyParams & { to: string; locale?: 'tr' | 'en'; replyTo?: string }): Promise<boolean> {
  const { to, locale, replyTo, ...rest } = params;
  const rendered = await renderCustomerReply(rest, locale ?? 'tr');
  const ok = await sendResendEmail({
    template: 'customer-reply',
    locale: locale ?? 'tr',
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    replyTo,
    logMetadata: { restaurantName: params.restaurantName },
  });
  if (!ok) {
    // Phase 8: a customer-reply mail that doesn't land means a low-
    // rating customer never hears back from the owner — direct hit on
    // the customer relationship. Owner should be told manually.
    await notifyOpsOfMailFailure({
      template: 'customer-reply',
      recipient: to,
      reason: 'sendResendEmail returned false',
      metadata: { restaurantName: params.restaurantName, customerName: params.customerName ?? undefined },
    });
  }
  return ok;
}

// ─── Trial ending ───────────────────────────────────────────────────────

export async function sendTrialEndingEmail(params: TrialEndingParams & { to: string; locale?: 'tr' | 'en' }): Promise<boolean> {
  const { to, locale, ...rest } = params;
  // The plan cards come from the live plan list (same names and prices as
  // /pricing). A failed read sends the mail without cards rather than not at all.
  let plans = rest.plans;
  if (!plans) {
    try {
      const { getActivePlans } = await import('@/lib/subscription-plans');
      plans = await getActivePlans(locale ?? 'tr');
    } catch (err) {
      console.error('[TRIAL_ENDING] plan list unavailable', { errName: err instanceof Error ? err.name : 'unknown' });
      plans = [];
    }
  }
  // Module prices (Genel model, CLAUDE.md §15.2): the mail lists what each module costs after the trial.
  let modules = rest.modules;
  if (!modules) {
    try {
      const [{ getModuleAddonRows }, { moduleAddonPrices }, { formatAddonPrice }, { moduleName }] = await Promise.all([
        import('@/lib/module-addons-server'),
        import('@/lib/module-addons'),
        import('@/lib/plan-offer'),
        import('@/lib/module-addon-copy'),
      ]);
      const loc = locale ?? 'tr';
      const closing = rest.closingModules ? new Set(rest.closingModules) : null;
      modules = moduleAddonPrices(await getModuleAddonRows())
        .filter((m) => !closing || closing.has(m.key))
        .map((m) => ({
        name: moduleName(m.key, loc),
        price: formatAddonPrice(m, loc),
      }));
    } catch (err) {
      console.error('[TRIAL_ENDING] module prices unavailable', { errName: err instanceof Error ? err.name : 'unknown' });
      modules = [];
    }
  }
  const rendered = await renderTrialEnding({ ...rest, plans, modules }, locale ?? 'tr');
  return sendResendEmail({
    template: 'trial-ending',
    locale: locale ?? 'tr',
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    logMetadata: { daysLeft: params.daysLeft },
  });
}

// ─── Wave B lifecycle senders (CLAUDE.md §21.34) ────────────────────────
// LifecycleEmailLog idempotency cron tarafında uygulanır; bu sender'lar
// stateless, çağıran sorumlu.

export async function sendQrNotDownloadedEmail(
  params: QrNotDownloadedParams & { to: string; locale?: 'tr' | 'en' },
): Promise<boolean> {
  const { to, locale, ...rest } = params;
  const loc = locale ?? 'tr';
  const rendered = await renderQrNotDownloaded(rest, loc);
  return sendResendEmail({
    template: 'qr-not-downloaded',
    locale: loc,
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
}

export async function sendFirstFeedbackTipsEmail(
  params: FirstFeedbackTipsParams & { to: string; locale?: 'tr' | 'en' },
): Promise<boolean> {
  const { to, locale, ...rest } = params;
  const loc = locale ?? 'tr';
  const rendered = await renderFirstFeedbackTips(rest, loc);
  return sendResendEmail({
    template: 'first-feedback-tips',
    locale: loc,
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
}

export async function sendUpgradeSuggestionEmail(
  params: UpgradeSuggestionParams & { to: string; locale?: 'tr' | 'en' },
): Promise<boolean> {
  const { to, locale, ...rest } = params;
  const loc = locale ?? 'tr';
  const rendered = await renderUpgradeSuggestion(rest, loc);
  return sendResendEmail({
    template: 'upgrade-suggestion',
    locale: loc,
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
}

/**
 * "Paket süreniz doluyor" — a paid card period ends in about a week / a day
 * (CLAUDE.md §44, no automatic charge). Sent by runPlanEndingReminders.
 * Returns true only when Resend accepted the message.
 */
export async function sendPlanEndingReminderEmail(
  params: PlanEndingReminderParams & { to: string; locale?: 'tr' | 'en' },
): Promise<boolean> {
  const { to, locale, ...rest } = params;
  const loc = locale ?? 'tr';
  const rendered = await renderPlanEndingReminder(rest, loc);
  return sendResendEmail({
    template: 'plan-ending-reminder',
    locale: loc,
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    logMetadata: { variant: rest.variant, cycle: rest.cycle },
  });
}

/**
 * "Hesabınız ücretsiz pakete geçti" — a lapsed owner moved to the
 * free plan (CLAUDE.md §15.2). Sent by sendFreePlanStartedNotice
 * (src/lib/free-plan-notice.ts). True only when Resend accepted the message.
 */
export async function sendFreePlanStartedEmail(
  params: FreePlanStartedParams & { to: string; locale?: 'tr' | 'en'; catchUp?: boolean },
): Promise<boolean> {
  const { to, locale, catchUp, ...rest } = params;
  const loc = locale ?? 'tr';
  const rendered = await renderFreePlanStarted(rest, loc);
  return sendResendEmail({
    template: 'free-plan-started',
    locale: loc,
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    // A failed send is retried from this row (src/lib/free-plan-notice.ts): it needs the
    // reason and the modules that turned off; `catchUp` marks the retry itself. `lapse`
    // repeats the reason because a failed row's `reason` is overwritten with the send error.
    logMetadata: {
      reason: rest.reason,
      lapse: rest.reason,
      offModules: rest.offModules == null ? undefined : rest.offModules.join(','),
      catchUp: catchUp ? 1 : undefined,
    },
  });
}

// ─── Billing (saved cards, billing spec §13.4) ──────────────────────────
// Sent by the renewal engine (reminder mode, lapse, card retention). Each
// returns true only when Resend accepted the message: a reminder whose send
// failed is released and retried on the next tick.

export async function sendBillingRenewalUpcomingEmail(
  params: BillingRenewalUpcomingParams & { to: string; locale?: 'tr' | 'en' },
): Promise<boolean> {
  const { to, locale, ...rest } = params;
  const loc = locale ?? 'tr';
  const rendered = await renderBillingRenewalUpcoming(rest, loc);
  return sendResendEmail({
    template: 'billing-renewal-upcoming',
    locale: loc,
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    logMetadata: { variant: params.variant },
  });
}

export async function sendBillingPeriodEndedEmail(
  params: BillingPeriodEndedParams & { to: string; locale?: 'tr' | 'en' },
): Promise<boolean> {
  const { to, locale, ...rest } = params;
  const loc = locale ?? 'tr';
  const rendered = await renderBillingPeriodEnded(rest, loc);
  return sendResendEmail({ template: 'billing-period-ended', locale: loc, to, subject: rendered.subject, html: rendered.html, text: rendered.text });
}

export async function sendBillingCardRetentionEmail(
  params: BillingCardRetentionParams & { to: string; locale?: 'tr' | 'en' },
): Promise<boolean> {
  const { to, locale, ...rest } = params;
  const loc = locale ?? 'tr';
  const rendered = await renderBillingCardRetention(rest, loc);
  return sendResendEmail({ template: 'billing-card-retention', locale: loc, to, subject: rendered.subject, html: rendered.html, text: rendered.text });
}

// ─── Newsletter (monthly cron) ──────────────────────────────────────────

export async function sendNewsletterEmail(params: {
  to: string;
  posts: NewsletterPost[];
  unsubscribeUrl: string;
  issueNumber?: number;
  locale?: 'tr' | 'en';
  /** Optional NewsletterCampaign overrides. When set the cron uses authored
   *  copy instead of the static "Sessiz misafiri…" hero / Pulse default. */
  title?: string | null;
  intro?: string | null;
  subject?: string | null;
}): Promise<boolean> {
  const rendered = await renderNewsletter(
    {
      posts: params.posts,
      unsubscribeUrl: params.unsubscribeUrl,
      issueNumber: params.issueNumber,
      customTitle: params.title,
      customIntro: params.intro,
      customSubject: params.subject,
    },
    params.locale ?? 'tr',
  );
  // RFC 2369 + RFC 8058 (Gmail/Yahoo Feb-2024 bulk sender requirements):
  //   - List-Unsubscribe: <https-link>, <mailto:link>
  //   - List-Unsubscribe-Post: List-Unsubscribe=One-Click
  // The HTTPS link is our token-based GET endpoint (idempotent, no auth);
  // the mailto: route is a fallback some clients prefer. The Post header
  // tells Gmail/Yahoo/Apple Mail's "Unsubscribe" button to fire a one-click
  // POST to the same URL — no extra confirmation page, which is required
  // for senders >5K mails/day.
  const mailtoUnsub = process.env.RESEND_REPLY_TO?.trim()
    || process.env.NOTIFICATION_EMAIL?.trim()
    || 'unsubscribe@buaze.com';
  return sendResendEmail({
    template: 'newsletter',
    locale: params.locale ?? 'tr',
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    headers: {
      'List-Unsubscribe': `<${params.unsubscribeUrl}>, <mailto:${mailtoUnsub}?subject=Unsubscribe>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      'Precedence': 'bulk',
    },
    logMetadata: { issueNumber: params.issueNumber ?? null },
  });
}

/**
 * CLAUDE.md §42 Phase 3 — Audit yanıtı sorunluysa (veya denetim bir testse)
 * owner'a bildirim. Best-effort sender; submit endpoint catch'le çağırır (mail
 * fail → submit yine başarılı dönsün).
 *
 * `score` `null` olabilir (puanlanabilir soru yok): konu satırı "/100" taşımaz,
 * skor bloğu "Puanlanmıyor" etiketi gösterir. `attentionCount > 0` ise "N madde
 * sorunlu" satırı eklenir.
 */
export async function sendAuditCompletedEmail(params: {
  to: string;
  restaurantName: string;
  auditTitle: string;
  respondentName?: string | null;
  score: number | null;
  passed: boolean | null;
  passingScore: number | null;
  attentionCount?: number | null;
  panelUrl: string;
  locale?: 'tr' | 'en';
}): Promise<boolean> {
  const locale = params.locale ?? 'tr';
  const rendered = await renderAuditCompleted(
    {
      restaurantName: params.restaurantName,
      auditTitle: params.auditTitle,
      respondentName: params.respondentName ?? null,
      score: params.score,
      passed: params.passed,
      passingScore: params.passingScore,
      attentionCount: params.attentionCount ?? null,
      panelUrl: params.panelUrl,
    },
    locale,
  );
  return sendResendEmail({
    template: 'audit-completed',
    locale,
    to: params.to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    logMetadata: { auditTitle: params.auditTitle, score: params.score },
  });
}

// ─── Monthly health report (Reputation OS Suite) ───────────────────────────
// Her ayın 1'i 09:00 UTC, owner'a aylık sağlık skoru + delta + öneriler.
// CLAUDE.md §X.

export async function sendMonthlyHealthReportEmail(
  params: MonthlyHealthReportParams & { to: string; locale?: 'tr' | 'en' },
): Promise<boolean> {
  const { to, locale, ...rest } = params;
  const loc = locale ?? 'tr';
  const rendered = renderMonthlyHealthReport(rest, loc);
  return sendResendEmail({
    template: 'monthly-health-report',
    locale: loc,
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    logMetadata: { restaurantName: params.restaurantName, latestScore: params.latest?.score ?? null },
  });
}

// ─── Weekly staff hours (CLAUDE.md §68) ────────────────────────────────────
// Who gets it and when: src/lib/attendance-weekly.ts (Monday, weekly-digest cron).

export async function sendAttendanceWeeklyEmail(params: {
  to: string;
  locale: 'tr' | 'en';
  restaurantId: string;
  report: AttendanceWeeklyParams;
}): Promise<boolean> {
  const { to, locale, restaurantId, report } = params;
  const rendered = renderAttendanceWeekly(report, locale);
  return sendResendEmail({
    template: 'attendance-weekly',
    locale,
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    logMetadata: { restaurantId, week: report.from },
  });
}

// ─── Staff panel (CLAUDE.md §69) ───────────────────────────────────────────
// Who may be written to, and how often: src/lib/staff-mails.ts.

type StaffMail =
  | { template: 'staff-invite'; params: Parameters<typeof renderStaffInvite>[0] }
  | { template: 'staff-reset'; params: Parameters<typeof renderStaffReset>[0] }
  | { template: 'staff-request'; params: Parameters<typeof renderStaffRequest>[0] }
  | { template: 'staff-answer'; params: Parameters<typeof renderStaffAnswer>[0] };

export async function sendStaffPanelEmail(mail: StaffMail & { to: string; locale: 'tr' | 'en'; replyTo?: string; restaurantId?: string }): Promise<boolean> {
  const { to, locale, replyTo, restaurantId } = mail;
  const rendered =
    mail.template === 'staff-invite'
      ? renderStaffInvite(mail.params, locale)
      : mail.template === 'staff-reset'
        ? renderStaffReset(mail.params, locale)
        : mail.template === 'staff-request'
          ? renderStaffRequest(mail.params, locale)
          : renderStaffAnswer(mail.params, locale);
  return sendResendEmail({
    template: mail.template,
    locale,
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    ...(replyTo ? { replyTo } : {}),
    ...(restaurantId ? { logMetadata: { restaurantId } } : {}),
  });
}
