-- 2026-12-14 Modular pricing (CLAUDE.md §15.2 "Modüler fiyat", user decision).
--
-- The 14-day trial opens every module. When it ends the account continues on
-- Genel: the free core plan (one business, the review loop, Google only).
-- Every module is then bought one by one (module_addons prices); every further
-- business has a monthly price. Franchise stays contact-sales.
--
-- 1) Genel is inserted when missing (fixed id, matched by English name), then
--    its catalog-owned fields are written like every catalog tier.
-- 2) Başlangıç (Starter) and Büyüme (Growth) are no longer sold: inactive and
--    not featured. Rows stay (subscription links keep their plan id) and their
--    subscribers renew their own plan at their own price
--    (src/lib/billing/plan-availability.ts). No module switch changes here.
-- 3) Genel is the only featured plan.
--
-- Generated from src/lib/plan-catalog.ts; tests/plan-catalog-migration.test.ts
-- fails if the two drift.

INSERT INTO "subscription_plans" (
  "id", "nameTr", "nameEn", "descriptionTr", "descriptionEn",
  "price_try", "price_usd", "period", "price_yearly_try", "price_yearly_usd",
  "features_tr", "features_en",
  "button_text_tr", "button_text_en", "button_href",
  "is_active", "is_featured", "sort_order", "discount_active", "payment_provider",
  "module_keys", "modules_managed",
  "max_businesses", "extra_business_price_try", "extra_business_price_usd", "max_extra_businesses",
  "contact_sales", "created_at", "updated_at"
)
SELECT
  'bzplan_genel', 'Genel', 'General',
  'Yorum akışının çekirdeği ücretsiz. İhtiyacınız olan modülleri tek tek ekleyin.',
  'The core review flow is free. Add only the modules you need, one by one.',
  0, 0, 'month', 0, 0,
  '["Sınırsız QR kod, masa etiketi ve ekip üyesi","Google yorum sayfasına yönlendirme ve özel geri bildirim formu","Düşük puanda anında e-posta uyarısı ve haftalık özet","Geri bildirim kutusu, e-postayla yanıt ve yanıt şablonları","Google profil analizi ve müşteri listesi","Analitik raporlar ve CSV dışa aktarma"]'::JSONB,
  '["Unlimited QR codes, table labels and team members","Links to your Google review page and a private feedback form","Instant e-mail alert for low ratings and a weekly summary","Feedback inbox, e-mail replies and reply templates","Google profile check and customer list","Analytics reports and CSV export"]'::JSONB,
  'Ücretsiz başlayın', 'Start for free', '/auth/register',
  TRUE, TRUE, 10, FALSE, 'paynkolay',
  ARRAY[]::TEXT[], TRUE,
  1, 499, 10, 9,
  FALSE, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM "subscription_plans" WHERE lower(trim("nameEn")) IN ('general'));

-- General
UPDATE "subscription_plans" SET
  "nameTr" = 'Genel', "nameEn" = 'General',
  "descriptionTr" = 'Yorum akışının çekirdeği ücretsiz. İhtiyacınız olan modülleri tek tek ekleyin.',
  "descriptionEn" = 'The core review flow is free. Add only the modules you need, one by one.',
  "price_try" = 0, "price_yearly_try" = 0,
  "price_usd" = 0, "price_yearly_usd" = 0,
  "features_tr" = '["Sınırsız QR kod, masa etiketi ve ekip üyesi","Google yorum sayfasına yönlendirme ve özel geri bildirim formu","Düşük puanda anında e-posta uyarısı ve haftalık özet","Geri bildirim kutusu, e-postayla yanıt ve yanıt şablonları","Google profil analizi ve müşteri listesi","Analitik raporlar ve CSV dışa aktarma"]'::JSONB,
  "features_en" = '["Unlimited QR codes, table labels and team members","Links to your Google review page and a private feedback form","Instant e-mail alert for low ratings and a weekly summary","Feedback inbox, e-mail replies and reply templates","Google profile check and customer list","Analytics reports and CSV export"]'::JSONB,
  "module_keys" = ARRAY[]::TEXT[], "modules_managed" = TRUE,
  "max_businesses" = 1,
  "extra_business_price_try" = 499, "extra_business_price_usd" = 10,
  "max_extra_businesses" = 9,
  "contact_sales" = FALSE,
  "updated_at" = NOW()
WHERE lower(trim("nameEn")) IN ('general');

-- Franchise (older rows: Scale, Pro)
UPDATE "subscription_plans" SET
  "nameTr" = 'Franchise', "nameEn" = 'Franchise',
  "descriptionTr" = 'Franchise ve çok şubeli zincirler için: tüm modüller, sınırsız şube ve birebir kurulum.',
  "descriptionEn" = 'For franchises and multi-branch chains: every module, unlimited branches and one-to-one onboarding.',
  "price_try" = 0, "price_yearly_try" = 0,
  "price_usd" = 0, "price_yearly_usd" = 0,
  "features_tr" = '["Tüm modüller, sınırsız şube","Google yorumlarına panelden yanıt (Google erişimi açıldığında)","Kurulumda birebir destek ve öncelikli destek","Tüm şubeler tek hesapta, tek faturada"]'::JSONB,
  "features_en" = '["Every module, unlimited branches","Reply to Google reviews from the panel (once Google opens access)","One-to-one onboarding and priority support","All branches in one account, on one invoice"]'::JSONB,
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

-- Retired: Starter and Growth are no longer sold.
UPDATE "subscription_plans" SET
  "is_active" = FALSE, "is_featured" = FALSE, "updated_at" = NOW()
WHERE lower(trim("nameEn")) IN ('starter', 'growth');

-- Genel is the only featured plan.
UPDATE "subscription_plans" SET "is_featured" = (lower(trim("nameEn")) = 'general'), "updated_at" = NOW()
WHERE "is_featured" = TRUE OR lower(trim("nameEn")) = 'general';

-- "Hesabınız Genel pakette devam ediyor" mail (free-plan-started): stored copy
-- that still holds the old free-plan default is removed so the new Genel copy
-- shows; an admin's own wording survives. Data only.
UPDATE "mail_templates" SET "content" = "content" - 'eyebrow'
WHERE "key" = 'free-plan-started' AND "content"->>'eyebrow' IN ($q$ÜCRETSİZ PAKET$q$, $q$FREE PLAN$q$);
UPDATE "mail_templates" SET "content" = "content" - 'title'
WHERE "key" = 'free-plan-started' AND "content"->>'title' IN ($q$Merhaba ${firstName}, hesabınız ücretsiz pakete geçti$q$, $q$Hi ${firstName}, your account moved to the free plan$q$);
UPDATE "mail_templates" SET "content" = "content" - 'introTrial'
WHERE "key" = 'free-plan-started' AND "content"->>'introTrial' IN ($q$Deneme süreniz sona erdi. Hesabınız kapanmadı; ücretsiz pakette devam ediyor.$q$, $q$Your trial has ended. Your account is still open and continues on the free plan.$q$);
UPDATE "mail_templates" SET "content" = "content" - 'introPlan'
WHERE "key" = 'free-plan-started' AND "content"->>'introPlan' IN ($q$Ücretli paket döneminiz sona erdi. Hesabınız kapanmadı; ücretsiz pakette devam ediyor.$q$, $q$Your paid plan period has ended. Your account is still open and continues on the free plan.$q$);
UPDATE "mail_templates" SET "content" = "content" - 'includedTitle'
WHERE "key" = 'free-plan-started' AND "content"->>'includedTitle' IN ($q$Ücretsiz pakette olanlar$q$, $q$What the free plan includes$q$);
UPDATE "mail_templates" SET "content" = "content" - 'offTitle'
WHERE "key" = 'free-plan-started' AND "content"->>'offTitle' IN ($q$Kapanan özellikler$q$, $q$What turned off$q$);
UPDATE "mail_templates" SET "content" = "content" - 'dataNote'
WHERE "key" = 'free-plan-started' AND "content"->>'dataNote' LIKE $q$%Bir paket seçtiğinizde%$q$ OR ("key" = 'free-plan-started' AND "content"->>'dataNote' LIKE $q$%When you choose a plan%$q$);
UPDATE "mail_templates" SET "content" = "content" - 'cta'
WHERE "key" = 'free-plan-started' AND "content"->>'cta' IN ($q$Paketleri gör$q$, $q$See plans$q$);
UPDATE "mail_templates" SET "content" = "content" - 'footnote'
WHERE "key" = 'free-plan-started' AND "content"->>'footnote' IN ($q$Bu e-postayı hesabınız ücretsiz pakete geçtiğinde bir kez göndeririz.$q$, $q$We send this e-mail once, when your account moves to the free plan.$q$);

-- Terms of use §4: the account continues on the free Genel plan and modules /
-- extra businesses are paid for separately. Only text that still matches the
-- previous sentences is replaced; admin edits stay.
UPDATE "legal_documents"
SET "content" = replace(replace(replace(replace("content",
  '- Deneme bitiminde otomatik ödeme alınmaz. Müşteri ücretli bir paket seçip ödeyene kadar tek işletmeli hesap, kapsamı {{PRICING_PAGE_URL}} adresinde duyurulan ücretsiz pakette devam eder; birden çok işletmeli hesapta panel, paket seçilene kadar kapanır. Veriler bu nedenle silinmez.',
  '- Deneme bitiminde otomatik ödeme alınmaz. Tek işletmeli hesap, kapsamı {{PRICING_PAGE_URL}} adresinde duyurulan ücretsiz Genel pakette devam eder; modüller ve ek işletmeler ayrıca, seçilen dönem için ödenir. Birden çok işletmeli hesapta panel, ek işletmeler ödenene kadar kapanır. Veriler bu nedenle silinmez.'),
  '- Ücretli paketler seçilen döneme göre (aylık ya da yıllık), her dönem için ayrı ödenir.',
  '- Ücretli modüller, ek işletmeler ve ücretli paketler seçilen döneme göre (aylık ya da yıllık), her dönem için ayrı ödenir.'),
  '- No payment is taken automatically when the trial ends. Until the Customer chooses and pays for a paid plan, an account with one business continues on the free plan described at {{PRICING_PAGE_URL}}; for an account with more businesses the panel closes until a plan is chosen. Data is not deleted for this reason.',
  '- No payment is taken automatically when the trial ends. An account with one business continues on the free General plan described at {{PRICING_PAGE_URL}}; modules and extra businesses are paid for separately, for the chosen period. For an account with more businesses the panel closes until the extra businesses are paid for. Data is not deleted for this reason.'),
  '- Paid plans are paid for the chosen period (monthly or yearly), separately for each period.',
  '- Paid modules, extra businesses and paid plans are paid for the chosen period (monthly or yearly), separately for each period.')
WHERE "key" = 'kullanim-sozlesmesi';

-- trial-ending mail: module prices replace the plan cards. Stored copy that
-- still holds the previous default is removed so the new wording shows.
UPDATE "mail_templates" SET "content" = "content" - 'titleB'
WHERE "key" = 'trial-ending' AND "content"->>'titleB' IN ($q$Paketinizi seçin, kaldığınız yerden devam edin$q$, $q$Pick a plan and carry on where you left off$q$);
UPDATE "mail_templates" SET "content" = "content" - 'plansEyebrow'
WHERE "key" = 'trial-ending' AND "content"->>'plansEyebrow' IN ($q$Paketler$q$, $q$Plans$q$);
UPDATE "mail_templates" SET "content" = "content" - 'carryNote'
WHERE "key" = 'trial-ending' AND ("content"->>'carryNote' LIKE $q$Şimdi öderseniz kalan deneme günleriniz ücretli döneme eklenir%$q$ OR "content"->>'carryNote' LIKE $q$Pay now and your remaining trial days are added%$q$);
UPDATE "mail_templates" SET "content" = "content" - 'dataNote'
WHERE "key" = 'trial-ending' AND ("content"->>'dataNote' LIKE $q$Deneme bitince tek işletmeli hesap ücretsiz pakette%$q$ OR "content"->>'dataNote' LIKE $q$After the trial, a one-business account continues on the free plan%$q$);
UPDATE "mail_templates" SET "content" = "content" - 'cta'
WHERE "key" = 'trial-ending' AND "content"->>'cta' IN ($q$Paketimi seç →$q$, $q$Pick my plan →$q$);
UPDATE "mail_templates" SET "content" = "content" - 'comparisonLink'
WHERE "key" = 'trial-ending' AND "content"->>'comparisonLink' IN ($q$Paketleri karşılaştır$q$, $q$Compare plans$q$);

-- upgrade-suggestion mail: it now suggests one module (Genel model). Stored
-- copy that still holds the previous default is removed.
UPDATE "mail_templates" SET "content" = "content" - 'eyebrow'
WHERE "key" = 'upgrade-suggestion' AND "content"->>'eyebrow' IN ($q$PLAN ÖNERİSİ$q$, $q$PLAN SUGGESTION$q$);
UPDATE "mail_templates" SET "content" = "content" - 'intro'
WHERE "key" = 'upgrade-suggestion' AND ("content"->>'intro' LIKE $q$%Bu hacimde bir üst paket%$q$ OR "content"->>'intro' LIKE $q$%the next plan adds%$q$);
UPDATE "mail_templates" SET "content" = "content" - 'cta'
WHERE "key" = 'upgrade-suggestion' AND "content"->>'cta' IN ($q$Paketleri karşılaştırın$q$, $q$Compare plans$q$);
UPDATE "mail_templates" SET "content" = "content" - 'footnote'
WHERE "key" = 'upgrade-suggestion' AND ("content"->>'footnote' LIKE $q$%Mevcut paketinizde kalmak isterseniz%$q$ OR "content"->>'footnote' LIKE $q$%stay on your current plan%$q$);
