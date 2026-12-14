// g4 — lifecycle & onboarding mails (welcome, trial-ending, upgrade-suggestion,
// plan-ending-reminder, free-plan-started, qr-not-downloaded, first-feedback-tips,
// first-qr-ready, week1-return).
import { renderWelcome } from '../../../src/lib/email/templates/welcome';
import { renderTrialEnding } from '../../../src/lib/email/templates/trial-ending';
import { renderUpgradeSuggestion } from '../../../src/lib/email/templates/upgrade-suggestion';
import { renderPlanEndingReminder } from '../../../src/lib/email/templates/plan-ending-reminder';
import { planEndingRenewUrl } from '../../../src/lib/plan-ending-rules';
import { renderFreePlanStarted } from '../../../src/lib/email/templates/free-plan-started';
import { renderQrNotDownloaded } from '../../../src/lib/email/templates/qr-not-downloaded';
import { renderFirstFeedbackTips } from '../../../src/lib/email/templates/first-feedback-tips';
import { renderFirstQrReady } from '../../../src/lib/email/templates/first-qr-ready';
import { renderWeek1Return } from '../../../src/lib/email/templates/week1-return';
import { PLAN_CATALOG } from '../../../src/lib/plan-catalog';
import { pickUpgradeOffer, type MailPlan } from '../../../src/lib/email/plan-offer-mail';
import { APP_URL, LONG_NAME, LONG_URL, LONG_WORD, type MailFixture } from './_env';

const DASHBOARD_URL = `${APP_URL}/tr/dashboard`;
const QR_URL = `${APP_URL}/tr/dashboard/qr`;
const PRICING_URL = `${APP_URL}/tr/dashboard/account?section=billing`;
const MAIL_PLANS = (tl: boolean): MailPlan[] =>
  PLAN_CATALOG.map((p) => ({
    id: p.key,
    name: p.nameTr,
    moduleKeys: p.moduleKeys,
    maxBusinesses: p.maxBusinesses,
    sortOrder: p.sortOrder,
    priceMonthly: p.priceUsd,
    tryPrices: tl
      ? { monthly: p.priceTry, listMonthly: p.priceTry, yearlyTotal: p.priceYearlyTry, yearlyMonthly: Math.round(p.priceYearlyTry / 12) }
      : null,
    discount: { active: false, type: null, value: null, label: '', discountedMonthly: p.priceUsd },
    features: p.featuresTr,
    isFeatured: p.isFeatured,
  }));
const RESTAURANT = 'Kahve Dükkanı Moda';

export const FIXTURES_G4: MailFixture[] = [
  // ── welcome ──────────────────────────────────────────────────────────
  {
    id: 'welcome',
    template: 'welcome',
    render: (locale) => renderWelcome({ firstName: 'Mert', dashboardUrl: DASHBOARD_URL }, locale),
  },
  {
    id: 'welcome:stress',
    template: 'welcome',
    stress: true,
    render: (locale) =>
      renderWelcome({ firstName: LONG_WORD, dashboardUrl: `${APP_URL}/tr/dashboard?next=${LONG_WORD}` }, locale),
  },
  {
    id: 'welcome:no-name',
    template: 'welcome',
    render: (locale) => renderWelcome({ firstName: null, dashboardUrl: DASHBOARD_URL }, locale),
  },

  // ── trial-ending ─────────────────────────────────────────────────────
  {
    id: 'trial-ending',
    template: 'trial-ending',
    render: (locale) =>
      renderTrialEnding(
        {
          firstName: 'Mert',
          daysLeft: 3,
          usage: { reviews: 128, avgRating: 4.6, aiReplies: 37, growthPct: 24 },
          upgradeUrl: PRICING_URL,
          plans: MAIL_PLANS(true),
        },
        locale,
      ),
  },
  {
    id: 'trial-ending:one-day',
    template: 'trial-ending',
    render: (locale) =>
      renderTrialEnding(
        {
          firstName: 'Ayşe',
          daysLeft: 1,
          usage: { reviews: 41, avgRating: 4.2, aiReplies: 9, growthPct: -6 },
          upgradeUrl: PRICING_URL,
          comparisonUrl: `${APP_URL}/tr/pricing`,
        },
        locale,
      ),
  },
  {
    id: 'trial-ending:no-data',
    template: 'trial-ending',
    render: (locale) =>
      renderTrialEnding(
        {
          firstName: null,
          daysLeft: 3,
          usage: { reviews: null, avgRating: null, aiReplies: null, growthPct: null },
          upgradeUrl: PRICING_URL,
        },
        locale,
      ),
  },
  {
    id: 'trial-ending:usd-prices',
    template: 'trial-ending',
    render: (locale) =>
      renderTrialEnding(
        {
          firstName: 'Deniz',
          daysLeft: 2,
          usage: { reviews: 312, avgRating: 4.8, aiReplies: 120, growthPct: 63 },
          upgradeUrl: PRICING_URL,
          plans: MAIL_PLANS(false),
        },
        locale,
      ),
  },
  {
    id: 'trial-ending:stress',
    template: 'trial-ending',
    stress: true,
    render: (locale) =>
      renderTrialEnding(
        {
          firstName: LONG_NAME,
          daysLeft: 14,
          usage: { reviews: 1234567, avgRating: 4.7, aiReplies: 9876543, growthPct: 1234 },
          upgradeUrl: LONG_URL,
          comparisonUrl: LONG_URL,
          plans: MAIL_PLANS(true).map((p) => ({ ...p, name: LONG_NAME, features: [LONG_WORD, ...p.features] })),
        },
        locale,
      ),
  },

  // ── upgrade-suggestion ───────────────────────────────────────────────
  {
    id: 'upgrade-suggestion',
    template: 'upgrade-suggestion',
    render: (locale) =>
      renderUpgradeSuggestion(
        { firstName: 'Mert', restaurantName: RESTAURANT, feedbackCount: 124, pricingUrl: PRICING_URL, offer: pickUpgradeOffer(MAIL_PLANS(true), 'starter', 1, 'tr') },
        locale,
      ),
  },
  {
    id: 'upgrade-suggestion:no-name',
    template: 'upgrade-suggestion',
    render: (locale) =>
      renderUpgradeSuggestion(
        { firstName: null, restaurantName: RESTAURANT, feedbackCount: 1204, pricingUrl: PRICING_URL, offer: pickUpgradeOffer(MAIL_PLANS(true), 'starter', 1, 'tr') },
        locale,
      ),
  },
  {
    id: 'upgrade-suggestion:stress',
    template: 'upgrade-suggestion',
    stress: true,
    render: (locale) =>
      renderUpgradeSuggestion(
        { firstName: LONG_WORD, restaurantName: LONG_NAME, feedbackCount: 1234567, pricingUrl: LONG_URL, offer: { planId: 'g', name: LONG_NAME, price: '₺124.499,90', maxBusinesses: 3, gains: [LONG_WORD, LONG_NAME] } },
        locale,
      ),
  },

  // ── plan-ending-reminder ─────────────────────────────────────────────
  {
    id: 'plan-ending-reminder',
    template: 'plan-ending-reminder',
    render: (locale) =>
      renderPlanEndingReminder(
        {
          firstName: 'Mert',
          planName: 'Büyüme',
          periodEnd: new Date('2026-12-08T09:30:00Z'),
          daysLeft: 7,
          cycle: 'monthly',
          renewUrl: planEndingRenewUrl({ appUrl: APP_URL, locale, planId: 'growth', cycle: 'monthly', purchasable: true }),
          businessCount: 1,
          variant: '7d',
        },
        locale,
      ),
  },
  {
    id: 'plan-ending-reminder:last-call',
    template: 'plan-ending-reminder',
    render: (locale) =>
      renderPlanEndingReminder(
        {
          firstName: null,
          planName: 'Zincir',
          periodEnd: new Date('2026-12-02T21:00:00Z'),
          daysLeft: 1,
          cycle: 'yearly',
          renewUrl: planEndingRenewUrl({ appUrl: APP_URL, locale, planId: 'scale', cycle: 'yearly', extraBusinesses: 2, purchasable: true }),
          businessCount: 12,
          variant: '1d',
        },
        locale,
      ),
  },
  {
    id: 'plan-ending-reminder:stress',
    template: 'plan-ending-reminder',
    stress: true,
    render: (locale) =>
      renderPlanEndingReminder(
        {
          firstName: LONG_WORD,
          planName: LONG_NAME,
          periodEnd: new Date('2026-12-31T23:59:00Z'),
          daysLeft: 6,
          cycle: 'yearly',
          renewUrl: LONG_URL,
          businessCount: 3,
          variant: '7d',
        },
        locale,
      ),
  },

  // ── free-plan-started ────────────────────────────────────────────────
  {
    id: 'free-plan-started',
    template: 'free-plan-started',
    render: (locale) =>
      renderFreePlanStarted({ firstName: 'Mert', reason: 'trial', pricingUrl: `${APP_URL}/${locale}/pricing` }, locale),
  },
  {
    id: 'free-plan-started:plan-no-name',
    template: 'free-plan-started',
    render: (locale) =>
      renderFreePlanStarted({ firstName: null, reason: 'plan', pricingUrl: `${APP_URL}/${locale}/pricing` }, locale),
  },
  {
    id: 'free-plan-started:stress',
    template: 'free-plan-started',
    stress: true,
    render: (locale) => renderFreePlanStarted({ firstName: LONG_WORD, reason: 'plan', pricingUrl: LONG_URL }, locale),
  },

  // ── qr-not-downloaded ────────────────────────────────────────────────
  {
    id: 'qr-not-downloaded',
    template: 'qr-not-downloaded',
    render: (locale) =>
      renderQrNotDownloaded({ firstName: 'Mert', restaurantName: RESTAURANT, qrUrl: QR_URL }, locale),
  },
  {
    id: 'qr-not-downloaded:no-name',
    template: 'qr-not-downloaded',
    render: (locale) =>
      renderQrNotDownloaded({ firstName: null, restaurantName: RESTAURANT, qrUrl: QR_URL }, locale),
  },
  {
    id: 'qr-not-downloaded:stress',
    template: 'qr-not-downloaded',
    stress: true,
    render: (locale) =>
      renderQrNotDownloaded({ firstName: LONG_WORD, restaurantName: LONG_NAME, qrUrl: LONG_URL }, locale),
  },

  // ── first-feedback-tips ──────────────────────────────────────────────
  {
    id: 'first-feedback-tips',
    template: 'first-feedback-tips',
    render: (locale) =>
      renderFirstFeedbackTips({ firstName: 'Mert', restaurantName: RESTAURANT, dashboardUrl: DASHBOARD_URL }, locale),
  },
  {
    id: 'first-feedback-tips:no-name',
    template: 'first-feedback-tips',
    render: (locale) =>
      renderFirstFeedbackTips({ firstName: null, restaurantName: RESTAURANT, dashboardUrl: DASHBOARD_URL }, locale),
  },
  {
    id: 'first-feedback-tips:stress',
    template: 'first-feedback-tips',
    stress: true,
    render: (locale) =>
      renderFirstFeedbackTips({ firstName: LONG_WORD, restaurantName: LONG_NAME, dashboardUrl: LONG_URL }, locale),
  },
  // ── first-qr-ready (onboarding, render-only) ─────────────────────────
  {
    id: 'first-qr-ready',
    template: 'first-qr-ready',
    render: async (locale) =>
      renderFirstQrReady(
        { firstName: 'Mert', restaurantName: RESTAURANT, qrPageUrl: QR_URL, platformsUrl: `${APP_URL}/tr/dashboard/platforms`, hasGoogleLink: true },
        locale,
      ),
  },
  {
    id: 'first-qr-ready:no-google',
    template: 'first-qr-ready',
    render: async (locale) =>
      renderFirstQrReady(
        { firstName: null, restaurantName: RESTAURANT, qrPageUrl: QR_URL, platformsUrl: `${APP_URL}/tr/dashboard/platforms`, hasGoogleLink: false },
        locale,
      ),
  },
  {
    id: 'first-qr-ready:stress',
    template: 'first-qr-ready',
    stress: true,
    render: async (locale) =>
      renderFirstQrReady(
        { firstName: LONG_WORD, restaurantName: LONG_NAME, qrPageUrl: LONG_URL, platformsUrl: LONG_URL, hasGoogleLink: false },
        locale,
      ),
  },
  // ── week1-return (first-week reminder, render-only) ──────────────────
  {
    id: 'week1-return:setup',
    template: 'week1-return',
    render: async (locale) =>
      renderWeek1Return({ firstName: 'Mert', variant: 'setup', restaurantName: null, ratings: 0, ctaUrl: `${APP_URL}/tr/onboarding` }, locale),
  },
  {
    id: 'week1-return:qr',
    template: 'week1-return',
    render: async (locale) =>
      renderWeek1Return({ firstName: null, variant: 'qr', restaurantName: RESTAURANT, ratings: 0, ctaUrl: QR_URL }, locale),
  },
  {
    id: 'week1-return:ratings',
    template: 'week1-return',
    render: async (locale) =>
      renderWeek1Return({ firstName: 'Mert', variant: 'ratings', restaurantName: RESTAURANT, ratings: 7, ctaUrl: DASHBOARD_URL }, locale),
  },
  {
    id: 'week1-return:stress',
    template: 'week1-return',
    stress: true,
    render: async (locale) =>
      renderWeek1Return({ firstName: LONG_WORD, variant: 'ratings', restaurantName: LONG_NAME, ratings: 1234567, ctaUrl: LONG_URL }, locale),
  },
];
