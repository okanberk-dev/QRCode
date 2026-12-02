-- 2026-12 per-business pricing + Franchise contact plan (CLAUDE.md §15.2).
--
-- 1) contact_sales: a plan with no public price; the pricing card asks for a
--    meeting and there is no card checkout (Franchise). Defaulted FALSE.
-- 2) Growth subscribers keep the businesses they use (see below); old
--    Zincir/Scale subscribers become admin-managed. Runs before the plan update.
-- 3) The three public tiers: Başlangıç and Büyüme priced per business (extra
--    business price = plan price, up to 10 businesses), Zincir/Scale renamed
--    Franchise, contact-sales, no list price, no business cap, billed by an
--    admin. Rows matched by English name; only catalog-owned fields (and the
--    Franchise button / payment provider) are written.
--    Generated from src/lib/plan-catalog.ts; tests/plan-catalog-migration.test.ts
--    fails if the two drift.

ALTER TABLE "subscription_plans" ADD COLUMN "contact_sales" BOOLEAN NOT NULL DEFAULT false;

-- Growth subscribers: the plan used to include 3 businesses and now
-- includes 1. Keep what the owner uses, not the old allowance: extras =
-- max(current extras, businesses - 1), capped at 9. An owner with one
-- business keeps renewing at the plan price (no forced extras); an owner
-- with three gets 2 extras. Open (pending / failed) Growth payments made
-- before this deploy get the same number, so a late settle stacks on the
-- subscription instead of reading as a plan change.
UPDATE "billing_subscriptions" AS s SET
  "extra_businesses" = LEAST(9, GREATEST(s."extra_businesses",
    (SELECT count(*)::int FROM "restaurants" r WHERE r."user_id" = s."user_id") - 1)),
  "updated_at" = NOW()
WHERE s."status" IN ('active', 'past_due')
  AND s."subscription_plan_id" IN (
    SELECT "id" FROM "subscription_plans" WHERE lower(trim("nameEn")) IN ('growth') AND "max_businesses" = 3
  );

UPDATE "billing_payments" AS p SET
  "extra_businesses" = LEAST(9, GREATEST(p."extra_businesses",
    (SELECT count(*)::int FROM "restaurants" r WHERE r."user_id" = p."user_id") - 1))
WHERE p."status" IN ('pending', 'failed')
  AND p."subscription_plan_id" IN (
    SELECT "id" FROM "subscription_plans" WHERE lower(trim("nameEn")) IN ('growth') AND "max_businesses" = 3
  );

-- Old Zincir / Scale card subscribers move to Franchise, which has no card
-- checkout. Their period becomes admin-managed (source manual, no auto
-- renew), so the card renewal button is not offered and the period-end
-- expiry for card periods does not lock them out; an admin renews them.
UPDATE "billing_subscriptions" SET
  "source" = 'manual',
  "auto_renew" = false,
  "updated_at" = NOW()
WHERE "status" IN ('active', 'past_due')
  AND "subscription_plan_id" IN (
    SELECT "id" FROM "subscription_plans" WHERE lower(trim("nameEn")) IN ('franchise', 'scale', 'pro')
  );

-- Starter
UPDATE "subscription_plans" SET
  "nameTr" = 'Başlangıç', "nameEn" = 'Starter',
  "descriptionTr" = 'QR geri bildirim, yorum yönlendirme ve dijital menü. Fiyat işletme başınadır.',
  "descriptionEn" = 'QR feedback, review links and a digital menu. Priced per business.',
  "price_try" = 499, "price_yearly_try" = 4990,
  "price_usd" = 10, "price_yearly_usd" = 100,
  "features_tr" = '["Sınırsız QR kod, masa etiketi ve ekip üyesi","10 yorum platformuna yönlendirme, bağlantılar her gün kontrol edilir","Düşük puanda anında e-posta uyarısı ve haftalık özet","Geri bildirim kutusu, e-postayla yanıt ve yanıt şablonları","Google profil analizi ve müşteri listesi","Analitik raporlar ve CSV dışa aktarma","Dijital QR menü (12 stil) ve menü analitiği"]'::JSONB,
  "features_en" = '["Unlimited QR codes, table labels and team members","Links to 10 review platforms, checked every day","Instant e-mail alert for low ratings and a weekly summary","Feedback inbox, e-mail replies and reply templates","Google profile check and customer list","Analytics reports and CSV export","Digital QR menu (12 styles) and menu analytics"]'::JSONB,
  "module_keys" = ARRAY['externalPlatforms', 'menu']::TEXT[], "modules_managed" = TRUE,
  "max_businesses" = 1,
  "extra_business_price_try" = 499, "extra_business_price_usd" = 10,
  "max_extra_businesses" = 9,
  "contact_sales" = FALSE,
  "updated_at" = NOW()
WHERE lower(trim("nameEn")) IN ('starter');

-- Growth
UPDATE "subscription_plans" SET
  "nameTr" = 'Büyüme', "nameEn" = 'Growth',
  "descriptionTr" = 'Yapay zekâ, sadakat kartı ve anketler. Fiyat işletme başınadır.',
  "descriptionEn" = 'AI, a loyalty card and surveys. Priced per business.',
  "price_try" = 999, "price_yearly_try" = 9990,
  "price_usd" = 20, "price_yearly_usd" = 200,
  "features_tr" = '["Başlangıç paketindeki her şey","Pulse AI yanıt taslakları","Yapay zekâyla yorum temaları ve haftalık içgörü","Dijital sadakat kartı: damga veya puan, kasa ekranı, NFC","Müşteri anketleri","Şubelerde ortak sadakat kartı"]'::JSONB,
  "features_en" = '["Everything in Starter","Pulse AI reply drafts","AI review themes and a weekly insight","Digital loyalty card: stamps or points, counter screen, NFC","Customer surveys","One loyalty card across your branches"]'::JSONB,
  "module_keys" = ARRAY['externalPlatforms', 'pulseAi', 'aiAnalytics', 'menu', 'surveys', 'loyalty']::TEXT[], "modules_managed" = TRUE,
  "max_businesses" = 1,
  "extra_business_price_try" = 999, "extra_business_price_usd" = 20,
  "max_extra_businesses" = 9,
  "contact_sales" = FALSE,
  "updated_at" = NOW()
WHERE lower(trim("nameEn")) IN ('growth');

-- Franchise (older rows: Scale, Pro)
UPDATE "subscription_plans" SET
  "nameTr" = 'Franchise', "nameEn" = 'Franchise',
  "descriptionTr" = 'Franchise ve çok şubeli zincirler için: tüm modüller, sınırsız şube ve birebir kurulum.',
  "descriptionEn" = 'For franchises and multi-branch chains: every module, unlimited branches and one-to-one onboarding.',
  "price_try" = 0, "price_yearly_try" = 0,
  "price_usd" = 0, "price_yearly_usd" = 0,
  "features_tr" = '["Büyüme paketindeki her şey, sınırsız şube","Google yorumlarına panelden yanıt (Google erişimi açıldığında)","Kurulumda birebir destek ve öncelikli destek","Tüm şubeler tek hesapta, tek faturada"]'::JSONB,
  "features_en" = '["Everything in Growth, unlimited branches","Reply to Google reviews from the panel (once Google opens access)","One-to-one onboarding and priority support","All branches in one account, on one invoice"]'::JSONB,
  "module_keys" = ARRAY['externalPlatforms', 'pulseAi', 'aiAnalytics', 'menu', 'surveys', 'loyalty', 'googleReviews']::TEXT[], "modules_managed" = TRUE,
  "max_businesses" = NULL,
  "extra_business_price_try" = NULL, "extra_business_price_usd" = NULL,
  "max_extra_businesses" = NULL,
  "contact_sales" = TRUE,
  "payment_provider" = 'manual',
  "button_text_tr" = 'Görüşme planlayın', "button_text_en" = 'Book a meeting',
  "button_href" = '/contact?konu=franchise',
  "updated_at" = NOW()
WHERE lower(trim("nameEn")) IN ('franchise', 'scale', 'pro');

