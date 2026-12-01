-- 2026-12 package refresh (CLAUDE.md §15.2, src/lib/plan-catalog.ts).
--
-- 1) Bring the three public tiers to the current catalog: Başlangıç now
--    includes the digital menu, Büyüme adds the loyalty card and branch tools,
--    USD reference prices follow the TL prices. Rows are updated in place
--    (matched by English name, same rule as 20261119120000_plan_lineup_max_businesses),
--    so subscription links keep their plan id. Only catalog-owned fields are
--    written; discount, button, is_active, payment_provider, is_featured and
--    sort_order keep the admin's values. Missing tiers are NOT inserted (the
--    2026-11 migration already created them; an admin may have removed one).
--    Generated from src/lib/plan-catalog.ts; tests/plan-catalog-migration.test.ts
--    fails if the two drift.
--
-- 2) Module switches for owners already paying for a plan: only the ON
--    direction is synced here (Başlangıç gained the menu). Switching a module
--    OFF also unpublishes menus and deletes pending AI drafts, so it is left to
--    src/lib/plan-modules.ts (next payment, plan edit or "Önerilen yapıyı uygula").

-- Starter
UPDATE "subscription_plans" SET
  "nameTr" = 'Başlangıç', "nameEn" = 'Starter',
  "descriptionTr" = 'Tek işletme için QR geri bildirim, yorum yönlendirme ve dijital menü.',
  "descriptionEn" = 'QR feedback, review links and a digital menu for one business.',
  "price_try" = 499, "price_yearly_try" = 4990,
  "price_usd" = 10, "price_yearly_usd" = 100,
  "features_tr" = '["Sınırsız QR kod, masa etiketi ve ekip üyesi","10 yorum platformuna yönlendirme, bağlantılar her gün kontrol edilir","Düşük puanda anında e-posta uyarısı ve haftalık özet","Geri bildirim kutusu, e-postayla yanıt ve yanıt şablonları","Google profil analizi ve müşteri listesi","Analitik raporlar ve CSV dışa aktarma","Dijital QR menü (12 stil) ve menü analitiği"]'::JSONB,
  "features_en" = '["Unlimited QR codes, table labels and team members","Links to 10 review platforms, checked every day","Instant e-mail alert for low ratings and a weekly summary","Feedback inbox, e-mail replies and reply templates","Google profile check and customer list","Analytics reports and CSV export","Digital QR menu (12 styles) and menu analytics"]'::JSONB,
  "module_keys" = ARRAY['externalPlatforms', 'menu']::TEXT[], "modules_managed" = TRUE,
  "max_businesses" = 1, "updated_at" = NOW()
WHERE lower(trim("nameEn")) IN ('starter');

-- Growth
UPDATE "subscription_plans" SET
  "nameTr" = 'Büyüme', "nameEn" = 'Growth',
  "descriptionTr" = 'Yapay zekâ, sadakat kartı ve anketlerle 3 işletmeye kadar.',
  "descriptionEn" = 'AI, a loyalty card and surveys for up to 3 businesses.',
  "price_try" = 999, "price_yearly_try" = 9990,
  "price_usd" = 20, "price_yearly_usd" = 200,
  "features_tr" = '["Başlangıç paketindeki her şey","Pulse AI yanıt taslakları","Yapay zekâyla yorum temaları ve haftalık içgörü","Dijital sadakat kartı: damga veya puan, kasa ekranı, NFC","Müşteri anketleri","Şubeler arası geçiş, şube raporu ve ortak sadakat kartı"]'::JSONB,
  "features_en" = '["Everything in Starter","Pulse AI reply drafts","AI review themes and a weekly insight","Digital loyalty card: stamps or points, counter screen, NFC","Customer surveys","Switching between branches, branch report and a shared loyalty card"]'::JSONB,
  "module_keys" = ARRAY['externalPlatforms', 'pulseAi', 'aiAnalytics', 'menu', 'surveys', 'loyalty']::TEXT[], "modules_managed" = TRUE,
  "max_businesses" = 3, "updated_at" = NOW()
WHERE lower(trim("nameEn")) IN ('growth');

-- Scale (older rows may still be named Pro)
UPDATE "subscription_plans" SET
  "nameTr" = 'Zincir', "nameEn" = 'Scale',
  "descriptionTr" = 'Şube sayısı artan zincirler ve gruplar için, 10 işletmeye kadar.',
  "descriptionEn" = 'For growing chains and groups, up to 10 businesses.',
  "price_try" = 2499, "price_yearly_try" = 24990,
  "price_usd" = 50, "price_yearly_usd" = 500,
  "features_tr" = '["Büyüme paketindeki her şey","Google yorumlarına panelden yanıt (Google erişimi açıldığında)","Öncelikli destek"]'::JSONB,
  "features_en" = '["Everything in Growth","Reply to Google reviews from the panel (once Google opens access)","Priority support"]'::JSONB,
  "module_keys" = ARRAY['externalPlatforms', 'pulseAi', 'aiAnalytics', 'menu', 'surveys', 'loyalty', 'googleReviews']::TEXT[], "modules_managed" = TRUE,
  "max_businesses" = 10, "updated_at" = NOW()
WHERE lower(trim("nameEn")) IN ('scale', 'pro');

-- Menu ON for every business of an owner with an active subscription to a
-- managed plan that includes the menu. menu_published is left as it is: the
-- owner decides when the menu goes live.
UPDATE "restaurants" AS r
SET "menu_enabled" = TRUE, "updated_at" = NOW()
FROM "billing_subscriptions" AS s
JOIN "subscription_plans" AS p ON p."id" = s."subscription_plan_id"
WHERE r."user_id" = s."user_id"
  AND s."status" = 'active'
  AND p."modules_managed" = TRUE
  AND 'menu' = ANY(p."module_keys")
  AND r."menu_enabled" = FALSE;
