-- 2026-12-24 Standart and Premium (CLAUDE.md §15.2, user decision): the smallest
-- membership is 600 TL a month.
--
-- 1) Standart and Premium are inserted when missing (fixed ids, matched by
--    English name), then the catalog-owned fields of every tier are written.
-- 2) Genel (General) goes off sale like Başlangıç and Büyüme before it:
--    inactive and not featured. The rows stay: a subscriber renews their own
--    plan, modules and extra businesses at the same price
--    (src/lib/billing/plan-availability.ts, src/lib/module-addons.ts).
-- 3) Premium is the only featured plan.
-- 4) Stored mail copy and the terms of use change only where they still hold
--    the old default wording; admin edits stay.
--
-- No module switch, menu, add-on price or subscription changes here.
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
  'bzplan_standard', 'Standart', 'Standard',
  'Menünüz, personel giriş çıkışınız ve müşteri yorumlarınız tek pakette.',
  'Your menu, staff hours and customer reviews in one package.',
  600, 12, 'month', 6000, 120,
  '["Mesai takibi: kapıdaki QR kodla personel giriş çıkışı, vardiya planı ve haftalık rapor","Dijital QR menü: elinizdeki menünün fotoğrafından kurulur, fiyat değişince QR kod aynı kalır","Google dışında 9 platformdaki yorum sayfanıza yönlendirme: Yemeksepeti, Getir, Booking.com ve diğerleri","Müşteri anketleri: hazır şablonlar, QR kodla paylaşım, sonuçlar panelde","QR ile puan ve özel geri bildirim, düşük puanda anında uyarı, e-postayla yanıt","Analitik raporlar, müşteri listesi ve Google profil analizi","Sınırsız QR kod ve ekip üyesi"]'::JSONB,
  '["Staff hours: staff check in and out with the QR code at the door, with a shift plan and a weekly report","Digital QR menu: set up from a photo of your menu; when a price changes, the QR code stays the same","Links to your review pages on 9 platforms besides Google: Tripadvisor, Booking.com, Airbnb and others","Customer surveys: ready-made templates, shared by QR code, results in the panel","QR ratings and private feedback, instant alerts for low ratings, replies by e-mail","Analytics reports, a customer list and a Google profile check","Unlimited QR codes and team members"]'::JSONB,
  'Ücretsiz deneyin', 'Start free trial', '/auth/register',
  TRUE, FALSE, 10, FALSE, 'paynkolay',
  ARRAY['externalPlatforms', 'menu', 'surveys']::TEXT[], TRUE,
  1, 500, 10, 9,
  FALSE, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM "subscription_plans" WHERE lower(trim("nameEn")) IN ('standard'));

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
  'bzplan_premium', 'Premium', 'Premium',
  'Müşterisini sadakat kartıyla tutan, geri bildirimlere yapay zekâ desteğiyle yanıt veren işletmeler için.',
  'For businesses that keep customers with a loyalty card and answer feedback with the help of AI.',
  900, 18, 'month', 9000, 180,
  '["Standart paketindeki her şey","Dijital sadakat kartı: damga ya da puan; müşteriniz uygulama indirmez","Bütün şubelerinizde geçen tek sadakat kartı","Pulse AI: geri bildirimlere yanıt taslağı; siz onaylamadan gönderilmez","AI analitik: yorumlarda öne çıkan konular ve haftalık içgörü","Google işletme profiliniz için yapay zekâ analizi"]'::JSONB,
  '["Everything in Standard","Digital loyalty card: stamps or points; your customers install no app","One loyalty card that works in all your branches","Pulse AI: reply drafts for feedback; nothing is sent without your approval","AI analytics: the topics that come up in reviews and a weekly insight","An AI check of your Google Business Profile"]'::JSONB,
  'Ücretsiz deneyin', 'Start free trial', '/auth/register',
  TRUE, TRUE, 20, FALSE, 'paynkolay',
  ARRAY['externalPlatforms', 'menu', 'surveys', 'loyalty', 'pulseAi', 'aiAnalytics']::TEXT[], TRUE,
  1, 500, 10, 9,
  FALSE, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM "subscription_plans" WHERE lower(trim("nameEn")) IN ('premium'));

-- Standard
UPDATE "subscription_plans" SET
  "nameTr" = 'Standart', "nameEn" = 'Standard',
  "descriptionTr" = 'Menünüz, personel giriş çıkışınız ve müşteri yorumlarınız tek pakette.',
  "descriptionEn" = 'Your menu, staff hours and customer reviews in one package.',
  "price_try" = 600, "price_yearly_try" = 6000,
  "price_usd" = 12, "price_yearly_usd" = 120,
  "features_tr" = '["Mesai takibi: kapıdaki QR kodla personel giriş çıkışı, vardiya planı ve haftalık rapor","Dijital QR menü: elinizdeki menünün fotoğrafından kurulur, fiyat değişince QR kod aynı kalır","Google dışında 9 platformdaki yorum sayfanıza yönlendirme: Yemeksepeti, Getir, Booking.com ve diğerleri","Müşteri anketleri: hazır şablonlar, QR kodla paylaşım, sonuçlar panelde","QR ile puan ve özel geri bildirim, düşük puanda anında uyarı, e-postayla yanıt","Analitik raporlar, müşteri listesi ve Google profil analizi","Sınırsız QR kod ve ekip üyesi"]'::JSONB,
  "features_en" = '["Staff hours: staff check in and out with the QR code at the door, with a shift plan and a weekly report","Digital QR menu: set up from a photo of your menu; when a price changes, the QR code stays the same","Links to your review pages on 9 platforms besides Google: Tripadvisor, Booking.com, Airbnb and others","Customer surveys: ready-made templates, shared by QR code, results in the panel","QR ratings and private feedback, instant alerts for low ratings, replies by e-mail","Analytics reports, a customer list and a Google profile check","Unlimited QR codes and team members"]'::JSONB,
  "module_keys" = ARRAY['externalPlatforms', 'menu', 'surveys']::TEXT[], "modules_managed" = TRUE,
  "max_businesses" = 1,
  "extra_business_price_try" = 500, "extra_business_price_usd" = 10,
  "max_extra_businesses" = 9,
  "contact_sales" = FALSE,
  "updated_at" = NOW()
WHERE lower(trim("nameEn")) IN ('standard');

-- Premium
UPDATE "subscription_plans" SET
  "nameTr" = 'Premium', "nameEn" = 'Premium',
  "descriptionTr" = 'Müşterisini sadakat kartıyla tutan, geri bildirimlere yapay zekâ desteğiyle yanıt veren işletmeler için.',
  "descriptionEn" = 'For businesses that keep customers with a loyalty card and answer feedback with the help of AI.',
  "price_try" = 900, "price_yearly_try" = 9000,
  "price_usd" = 18, "price_yearly_usd" = 180,
  "features_tr" = '["Standart paketindeki her şey","Dijital sadakat kartı: damga ya da puan; müşteriniz uygulama indirmez","Bütün şubelerinizde geçen tek sadakat kartı","Pulse AI: geri bildirimlere yanıt taslağı; siz onaylamadan gönderilmez","AI analitik: yorumlarda öne çıkan konular ve haftalık içgörü","Google işletme profiliniz için yapay zekâ analizi"]'::JSONB,
  "features_en" = '["Everything in Standard","Digital loyalty card: stamps or points; your customers install no app","One loyalty card that works in all your branches","Pulse AI: reply drafts for feedback; nothing is sent without your approval","AI analytics: the topics that come up in reviews and a weekly insight","An AI check of your Google Business Profile"]'::JSONB,
  "module_keys" = ARRAY['externalPlatforms', 'menu', 'surveys', 'loyalty', 'pulseAi', 'aiAnalytics']::TEXT[], "modules_managed" = TRUE,
  "max_businesses" = 1,
  "extra_business_price_try" = 500, "extra_business_price_usd" = 10,
  "max_extra_businesses" = 9,
  "contact_sales" = FALSE,
  "updated_at" = NOW()
WHERE lower(trim("nameEn")) IN ('premium');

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

-- Off sale: Starter, Growth and General. Their subscribers keep renewing them.
UPDATE "subscription_plans" SET
  "is_active" = FALSE, "is_featured" = FALSE, "updated_at" = NOW()
WHERE lower(trim("nameEn")) IN ('starter', 'growth', 'general');

-- Premium is the only featured plan.
UPDATE "subscription_plans" SET "is_featured" = (lower(trim("nameEn")) = 'premium'), "updated_at" = NOW()
WHERE "is_featured" = TRUE OR lower(trim("nameEn")) = 'premium';

-- Mail copy: a stored field that still holds the old default is removed, so the
-- new default in the code shows.
UPDATE "mail_templates" SET "content" = "content" - 'titleB'
WHERE "key" = 'trial-ending' AND "content"->>'titleB' IN ($q$Kullandığınız modülleri ekleyin, kaldığınız yerden devam edin$q$, $q$Add the modules you use and carry on where you left off$q$);
UPDATE "mail_templates" SET "content" = "content" - 'plansEyebrow'
WHERE "key" = 'trial-ending' AND "content"->>'plansEyebrow' IN ($q$Modül fiyatları (aylık)$q$, $q$Module prices (monthly)$q$);
UPDATE "mail_templates" SET "content" = "content" - 'carryNote'
WHERE "key" = 'trial-ending' AND "content"->>'carryNote' IN ($q$Şimdi öderseniz kalan deneme günleriniz kaybolmaz: deneme sonuna kadar tüm modüller açık kalır, seçtiğiniz modüllerin dönemi deneme bitince başlar.$q$, $q$Şimdi öderseniz kalan deneme günleriniz kaybolmaz: açık modülleriniz deneme sonuna kadar açık kalır, seçtiğiniz modüllerin dönemi deneme bitince başlar.$q$, $q$Pay now and you keep your remaining trial days: every module stays on until the trial ends, and the period of the modules you pick starts then.$q$, $q$Pay now and you keep your remaining trial days: the modules you have on stay on until the trial ends, and the period of the modules you pick starts then.$q$);
UPDATE "mail_templates" SET "content" = "content" - 'dataNote'
WHERE "key" = 'trial-ending' AND "content"->>'dataNote' IN ($q$Deneme bitince hesabınız ücretsiz Genel pakette (yalnız Google) tüm işletmelerinizle devam eder; eklemediğiniz modüller kapanır. Verileriniz silinmez.$q$, $q$After the trial, your account continues on the free General plan (Google only) with all your businesses; modules you have not added turn off. Your data is kept.$q$);
UPDATE "mail_templates" SET "content" = "content" - 'cta'
WHERE "key" = 'trial-ending' AND "content"->>'cta' IN ($q$Modülleri seç →$q$, $q$Pick modules →$q$);
UPDATE "mail_templates" SET "content" = "content" - 'comparisonLink'
WHERE "key" = 'trial-ending' AND "content"->>'comparisonLink' IN ($q$Fiyatları gör$q$, $q$See prices$q$);
UPDATE "mail_templates" SET "content" = "content" - 'eyebrow'
WHERE "key" = 'trial-ending' AND "content"->>'eyebrow' IN ($q$Deneme · ${daysLeft} gün kaldı$q$, $q$Trial · ${daysLeft} days left$q$);
UPDATE "mail_templates" SET "content" = "content" - 'featuredBadge'
WHERE "key" = 'trial-ending' AND "content"->>'featuredBadge' IN ($q$Önerilen$q$, $q$Recommended$q$);
UPDATE "mail_templates" SET "content" = "content" - 'eyebrow'
WHERE "key" = 'upgrade-suggestion' AND "content"->>'eyebrow' IN ($q$Modül önerisi$q$, $q$Module suggestion$q$);
UPDATE "mail_templates" SET "content" = "content" - 'intro'
WHERE "key" = 'upgrade-suggestion' AND "content"->>'intro' IN ($q$${restaurantName} için ${feedbackCount} müşteri puanı topladınız. Bu hacimde şu modül işinizi kolaylaştırır; tek başına, aylık ücretle eklenir:$q$, $q$You've collected ${feedbackCount} customer ratings for ${restaurantName}. At this volume this module makes the work easier; you add it on its own for a monthly price:$q$);
UPDATE "mail_templates" SET "content" = "content" - 'cta'
WHERE "key" = 'upgrade-suggestion' AND "content"->>'cta' IN ($q$Modülü ekleyin$q$, $q$Add the module$q$);
UPDATE "mail_templates" SET "content" = "content" - 'footnote'
WHERE "key" = 'upgrade-suggestion' AND "content"->>'footnote' IN ($q$Bu öneri en fazla ayda bir gönderilir. Eklemek istemezseniz bir şey yapmanız gerekmez.$q$, $q$We send this suggestion at most once a month. If you do not want to add it, you do not need to do anything.$q$);
UPDATE "mail_templates" SET "content" = "content" - 'eyebrow'
WHERE "key" = 'free-plan-started' AND "content"->>'eyebrow' IN ($q$Genel paket$q$, $q$General plan$q$);
UPDATE "mail_templates" SET "content" = "content" - 'title'
WHERE "key" = 'free-plan-started' AND "content"->>'title' IN ($q$Merhaba ${firstName}, hesabınız Genel pakette devam ediyor$q$, $q$Hi ${firstName}, your account continues on the General plan$q$);
UPDATE "mail_templates" SET "content" = "content" - 'introTrial'
WHERE "key" = 'free-plan-started' AND "content"->>'introTrial' IN ($q$Deneme süreniz sona erdi. Hesabınız kapanmadı; ücretsiz Genel pakette devam ediyor. İstediğiniz modülü tek tek ekleyebilirsiniz.$q$, $q$Your trial has ended. Your account is still open and continues on the free General plan. You can add any module one by one.$q$);
UPDATE "mail_templates" SET "content" = "content" - 'introPlan'
WHERE "key" = 'free-plan-started' AND "content"->>'introPlan' IN ($q$Ödediğiniz dönem sona erdi. Hesabınız kapanmadı; ücretsiz Genel pakette devam ediyor. İstediğiniz modülü tek tek ekleyebilirsiniz.$q$, $q$Your paid period has ended. Your account is still open and continues on the free General plan. You can add any module one by one.$q$);
UPDATE "mail_templates" SET "content" = "content" - 'includedTitle'
WHERE "key" = 'free-plan-started' AND "content"->>'includedTitle' IN ($q$Genel pakette olanlar$q$, $q$What the General plan includes$q$);
UPDATE "mail_templates" SET "content" = "content" - 'offTitle'
WHERE "key" = 'free-plan-started' AND "content"->>'offTitle' IN ($q$Kapanan modüller$q$, $q$Modules that turned off$q$);
UPDATE "mail_templates" SET "content" = "content" - 'dataNote'
WHERE "key" = 'free-plan-started' AND "content"->>'dataNote' IN ($q$Verileriniz silinmez. Bir modülü eklediğinizde yeniden açılır; menünüzü müşterilere yeniden göstermek için menü sayfasından yayına almanız yeterli.$q$, $q$Your data is not deleted. A module turns back on when you add it; to show your menu to customers again, publish it from the menu page.$q$);
UPDATE "mail_templates" SET "content" = "content" - 'cta'
WHERE "key" = 'free-plan-started' AND "content"->>'cta' IN ($q$Modülleri ve fiyatları gör$q$, $q$See modules and prices$q$);
UPDATE "mail_templates" SET "content" = "content" - 'footnote'
WHERE "key" = 'free-plan-started' AND "content"->>'footnote' IN ($q$Bu e-postayı hesabınız Genel pakete geçtiğinde bir kez göndeririz.$q$, $q$We send this e-mail once, when your account moves to the General plan.$q$);
UPDATE "mail_templates" SET "content" = "content" - 'footnote'
WHERE "key" = 'billing-renewal-upcoming' AND "content"->>'footnote' IN ($q$Yenilemezseniz panel erişiminiz dönem sonunda durur; verileriniz silinmez.$q$, $q$If you don't renew, dashboard access stops at the end of the period; your data is not deleted.$q$);
UPDATE "mail_templates" SET "content" = "content" - 'intro'
WHERE "key" = 'billing-period-ended' AND "content"->>'intro' IN ($q$${planName} döneminiz sona erdi ve panel erişiminiz durdu. Verileriniz yerinde duruyor; bir paket seçip ödediğinizde kaldığınız yerden devam edersiniz.$q$, $q$Your ${planName} period has ended and dashboard access has stopped. Your data is still here; pick a plan and pay to continue where you left off.$q$);

-- Terms of use §4: free use instead of the free General plan, plans instead of
-- single modules.
UPDATE "legal_documents"
SET "content" = replace("content",
  '- Deneme bitiminde otomatik ödeme alınmaz. Hesap, kapsamı {{PRICING_PAGE_URL}} adresinde duyurulan ücretsiz Genel pakette, mevcut işletmeleriyle devam eder; modüller ve yeni eklenen işletmeler ayrıca, seçilen dönem için ödenir. Veriler bu nedenle silinmez.',
  '- Deneme bitiminde otomatik ödeme alınmaz. Hesap, kapsamı {{PRICING_PAGE_URL}} adresinde duyurulan ücretsiz kullanımda, mevcut işletmeleriyle açık kalır; ücretli özellikler ve yeni eklenen işletmeler için Müşteri bir paket seçer ve seçtiği dönem için öder. Veriler bu nedenle silinmez.')
WHERE "key" = 'kullanim-sozlesmesi'
  AND position('- Deneme bitiminde otomatik ödeme alınmaz. Hesap, kapsamı {{PRICING_PAGE_URL}} adresinde duyurulan ücretsiz Genel pakette, mevcut işletmeleriyle devam eder; modüller ve yeni eklenen işletmeler ayrıca, seçilen dönem için ödenir. Veriler bu nedenle silinmez.' in "content") > 0;
UPDATE "legal_documents"
SET "content" = replace("content",
  '- Ücretli modüller, ek işletmeler ve ücretli paketler seçilen döneme göre (aylık ya da yıllık), her dönem için ayrı ödenir.',
  '- Ücretli paketler ve ek işletmeler seçilen döneme göre (aylık ya da yıllık), her dönem için ayrı ödenir. Daha önce tek tek alınmış modüller, üyelik uzatılırken yenilenebilir.')
WHERE "key" = 'kullanim-sozlesmesi'
  AND position('- Ücretli modüller, ek işletmeler ve ücretli paketler seçilen döneme göre (aylık ya da yıllık), her dönem için ayrı ödenir.' in "content") > 0;
UPDATE "legal_documents"
SET "content" = replace("content",
  '- Mesai takibi ayrı satılmaz: deneme süresince açıktır, ücretli her üyeliğe dahildir, ücretsiz Genel pakette kapalıdır. Kapandığında kayıtlar silinmez; Müşteri kayıtlarını indirebilir.',
  '- Mesai takibi ayrı satılmaz: deneme süresince açıktır, ücretli her üyeliğe dahildir, ücretsiz kullanımda kapalıdır. Kapandığında kayıtlar silinmez; Müşteri kayıtlarını indirebilir.')
WHERE "key" = 'kullanim-sozlesmesi'
  AND position('- Mesai takibi ayrı satılmaz: deneme süresince açıktır, ücretli her üyeliğe dahildir, ücretsiz Genel pakette kapalıdır. Kapandığında kayıtlar silinmez; Müşteri kayıtlarını indirebilir.' in "content") > 0;
UPDATE "legal_documents"
SET "content" = replace("content",
  '- No payment is taken automatically when the trial ends. The account continues, with its existing businesses, on the free General plan described at {{PRICING_PAGE_URL}}; modules and newly added businesses are paid for separately, for the chosen period. Data is not deleted for this reason.',
  '- No payment is taken automatically when the trial ends. The account stays open, with its existing businesses, on the free use described at {{PRICING_PAGE_URL}}; for paid features and newly added businesses the Customer chooses a plan and pays for the chosen period. Data is not deleted for this reason.')
WHERE "key" = 'kullanim-sozlesmesi'
  AND position('- No payment is taken automatically when the trial ends. The account continues, with its existing businesses, on the free General plan described at {{PRICING_PAGE_URL}}; modules and newly added businesses are paid for separately, for the chosen period. Data is not deleted for this reason.' in "content") > 0;
UPDATE "legal_documents"
SET "content" = replace("content",
  '- Paid modules, extra businesses and paid plans are paid for the chosen period (monthly or yearly), separately for each period.',
  '- Paid plans and extra businesses are paid for the chosen period (monthly or yearly), separately for each period. Modules bought one by one earlier can be renewed when the membership is extended.')
WHERE "key" = 'kullanim-sozlesmesi'
  AND position('- Paid modules, extra businesses and paid plans are paid for the chosen period (monthly or yearly), separately for each period.' in "content") > 0;
UPDATE "legal_documents"
SET "content" = replace("content",
  '- Staff hours is not sold separately: it is on during the trial, included in every paid membership and off on the free General plan. When it turns off, records are not deleted and the Customer can download them.',
  '- Staff hours is not sold separately: it is on during the trial, included in every paid membership and off on free use. When it turns off, records are not deleted and the Customer can download them.')
WHERE "key" = 'kullanim-sozlesmesi'
  AND position('- Staff hours is not sold separately: it is on during the trial, included in every paid membership and off on the free General plan. When it turns off, records are not deleted and the Customer can download them.' in "content") > 0;
