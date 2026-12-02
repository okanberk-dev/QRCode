-- 2026-12 per-business pricing + Franchise contact plan (CLAUDE.md §15.2).
--
-- 1) contact_sales: a plan with no public price; the pricing card asks for a
--    meeting and there is no card checkout (Franchise). Defaulted FALSE.
-- 2) Growth subscribers keep their business capacity: Growth used to include
--    3 businesses and now includes 1 (each further business costs the plan
--    price), so active / past-due Growth subscriptions get 2 more extra
--    businesses (capped at the new maximum of 9). Runs before the plan update.
-- 3) The three public tiers: Başlangıç and Büyüme priced per business (extra
--    business price = plan price, up to 10 businesses), Zincir/Scale renamed
--    Franchise, contact-sales, no list price, no business cap, billed by an
--    admin. Rows matched by English name; only catalog-owned fields (and the
--    Franchise button / payment provider) are written.
--    Generated from src/lib/plan-catalog.ts; tests/plan-catalog-migration.test.ts
--    fails if the two drift.

ALTER TABLE "subscription_plans" ADD COLUMN "contact_sales" BOOLEAN NOT NULL DEFAULT false;

UPDATE "billing_subscriptions" SET
  "extra_businesses" = LEAST("extra_businesses" + 2, 9),
  "updated_at" = NOW()
WHERE "status" IN ('active', 'past_due')
  AND "subscription_plan_id" IN (
    SELECT "id" FROM "subscription_plans" WHERE lower(trim("nameEn")) IN ('growth') AND "max_businesses" = 3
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

