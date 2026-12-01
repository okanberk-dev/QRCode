-- 2026-12 extra businesses + catalog refresh (CLAUDE.md §15.2, src/lib/plan-catalog.ts).
--
-- 1) New columns: per-plan extra-business add-on (monthly price TL / USD and
--    how many may be added), and the number of extra businesses on a
--    subscription and on a payment. All nullable or defaulted: older code
--    keeps working during the deploy.
-- 2) The three public tiers get the add-on and the Zincir description. Rows
--    are updated in place, matched by English name (same rule as
--    20261206090000_plan_catalog_refresh); only catalog-owned fields are
--    written. Generated from src/lib/plan-catalog.ts;
--    tests/plan-catalog-migration.test.ts fails if the two drift.

ALTER TABLE "subscription_plans" ADD COLUMN "extra_business_price_try" INTEGER;
ALTER TABLE "subscription_plans" ADD COLUMN "extra_business_price_usd" INTEGER;
ALTER TABLE "subscription_plans" ADD COLUMN "max_extra_businesses" INTEGER;
ALTER TABLE "billing_subscriptions" ADD COLUMN "extra_businesses" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "billing_payments" ADD COLUMN "extra_businesses" INTEGER NOT NULL DEFAULT 0;

-- Starter
UPDATE "subscription_plans" SET
  "nameTr" = 'Başlangıç', "nameEn" = 'Starter',
  "descriptionTr" = 'QR geri bildirim, yorum yönlendirme ve dijital menü; 1 işletme dahil, ek işletmeyle 3 işletmeye kadar.',
  "descriptionEn" = 'QR feedback, review links and a digital menu: 1 business included, up to 3 with extra businesses.',
  "price_try" = 499, "price_yearly_try" = 4990,
  "price_usd" = 10, "price_yearly_usd" = 100,
  "features_tr" = '["Sınırsız QR kod, masa etiketi ve ekip üyesi","10 yorum platformuna yönlendirme, bağlantılar her gün kontrol edilir","Düşük puanda anında e-posta uyarısı ve haftalık özet","Geri bildirim kutusu, e-postayla yanıt ve yanıt şablonları","Google profil analizi ve müşteri listesi","Analitik raporlar ve CSV dışa aktarma","Dijital QR menü (12 stil) ve menü analitiği"]'::JSONB,
  "features_en" = '["Unlimited QR codes, table labels and team members","Links to 10 review platforms, checked every day","Instant e-mail alert for low ratings and a weekly summary","Feedback inbox, e-mail replies and reply templates","Google profile check and customer list","Analytics reports and CSV export","Digital QR menu (12 styles) and menu analytics"]'::JSONB,
  "module_keys" = ARRAY['externalPlatforms', 'menu']::TEXT[], "modules_managed" = TRUE,
  "max_businesses" = 1,
  "extra_business_price_try" = 249, "extra_business_price_usd" = 5,
  "max_extra_businesses" = 2, "updated_at" = NOW()
WHERE lower(trim("nameEn")) IN ('starter');

-- Growth
UPDATE "subscription_plans" SET
  "nameTr" = 'Büyüme', "nameEn" = 'Growth',
  "descriptionTr" = 'Yapay zekâ, sadakat kartı ve anketler; 3 işletme dahil, ek işletmeyle 9 işletmeye kadar.',
  "descriptionEn" = 'AI, a loyalty card and surveys: 3 businesses included, up to 9 with extra businesses.',
  "price_try" = 999, "price_yearly_try" = 9990,
  "price_usd" = 20, "price_yearly_usd" = 200,
  "features_tr" = '["Başlangıç paketindeki her şey","Pulse AI yanıt taslakları","Yapay zekâyla yorum temaları ve haftalık içgörü","Dijital sadakat kartı: damga veya puan, kasa ekranı, NFC","Müşteri anketleri","Şubeler arası geçiş, şube raporu ve ortak sadakat kartı"]'::JSONB,
  "features_en" = '["Everything in Starter","Pulse AI reply drafts","AI review themes and a weekly insight","Digital loyalty card: stamps or points, counter screen, NFC","Customer surveys","Switching between branches, branch report and a shared loyalty card"]'::JSONB,
  "module_keys" = ARRAY['externalPlatforms', 'pulseAi', 'aiAnalytics', 'menu', 'surveys', 'loyalty']::TEXT[], "modules_managed" = TRUE,
  "max_businesses" = 3,
  "extra_business_price_try" = 249, "extra_business_price_usd" = 5,
  "max_extra_businesses" = 6, "updated_at" = NOW()
WHERE lower(trim("nameEn")) IN ('growth');

-- Scale (older rows may still be named Pro)
UPDATE "subscription_plans" SET
  "nameTr" = 'Zincir', "nameEn" = 'Scale',
  "descriptionTr" = 'Şube sayısı artan zincirler ve gruplar için: 10 işletme dahil, ek işletmeyle 30 işletmeye kadar.',
  "descriptionEn" = 'For growing chains and groups: 10 businesses included, up to 30 with extra businesses.',
  "price_try" = 2499, "price_yearly_try" = 24990,
  "price_usd" = 50, "price_yearly_usd" = 500,
  "features_tr" = '["Büyüme paketindeki her şey","Google yorumlarına panelden yanıt (Google erişimi açıldığında)","Öncelikli destek"]'::JSONB,
  "features_en" = '["Everything in Growth","Reply to Google reviews from the panel (once Google opens access)","Priority support"]'::JSONB,
  "module_keys" = ARRAY['externalPlatforms', 'pulseAi', 'aiAnalytics', 'menu', 'surveys', 'loyalty', 'googleReviews']::TEXT[], "modules_managed" = TRUE,
  "max_businesses" = 10,
  "extra_business_price_try" = 199, "extra_business_price_usd" = 4,
  "max_extra_businesses" = 20, "updated_at" = NOW()
WHERE lower(trim("nameEn")) IN ('scale', 'pro');
