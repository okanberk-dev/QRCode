-- Conversion mails now name the real plans (src/lib/email/plan-offer-mail.ts).
-- `scripts/seed-mail-templates.ts` copies the inline defaults into
-- mail_templates, and a stored value overrides the code default. Rows seeded
-- with the old copy would keep advertising plans and offers that do not exist
-- ("Pulse Starter ₺499 / Pulse Pro ₺1.299", 5 branches, "İlk ay %50",
-- "Buaze Pro"). Data only, no schema change.
--
-- Keys the templates no longer read are removed; changed keys are removed only
-- while they still hold the old default, so an admin's own wording survives.

-- trial-ending: plan cards come from the plan list now; the growth stat is gone.
UPDATE "mail_templates"
SET "content" = "content" - ARRAY['starterTitle', 'starterBody', 'proTitle', 'proBody', 'proBadge', 'statGrowth']
WHERE "key" = 'trial-ending';

UPDATE "mail_templates" SET "content" = "content" - 'titleA'
WHERE "key" = 'trial-ending' AND "content"->>'titleA' IN ($q$14 gündür birlikteyiz.$q$, $q$We've been at it for 14 days.$q$);

UPDATE "mail_templates" SET "content" = "content" - 'titleB'
WHERE "key" = 'trial-ending' AND "content"->>'titleB' IN ($q$Devam edelim mi?$q$, $q$Keep going?$q$);

UPDATE "mail_templates" SET "content" = "content" - 'usageEyebrow'
WHERE "key" = 'trial-ending' AND "content"->>'usageEyebrow' IN ($q$Bu 14 günde Buaze'de$q$, $q$In your 14 days on Buaze$q$);

UPDATE "mail_templates" SET "content" = "content" - 'plansEyebrow'
WHERE "key" = 'trial-ending' AND "content"->>'plansEyebrow' IN ($q$Plan seç · İlk ay %50$q$, $q$Pick a plan · 50% off month one$q$);

UPDATE "mail_templates" SET "content" = "content" - 'statReviews'
WHERE "key" = 'trial-ending' AND "content"->>'statReviews' IN ($q$yorum aldın$q$, $q$reviews handled$q$);

UPDATE "mail_templates" SET "content" = "content" - 'cta'
WHERE "key" = 'trial-ending' AND "content"->>'cta' IN ($q$Planımı seç →$q$, $q$Pick my plan →$q$);

UPDATE "mail_templates" SET "content" = "content" - 'comparisonLink'
WHERE "key" = 'trial-ending' AND "content"->>'comparisonLink' IN ($q$Detaylı karşılaştırma$q$, $q$Detailed comparison$q$);

-- upgrade-suggestion: the plan's own bullets replace feature1..4; the old intro pitched "Buaze Pro".
UPDATE "mail_templates"
SET "content" = "content" - ARRAY['feature1', 'feature2', 'feature3', 'feature4']
WHERE "key" = 'upgrade-suggestion';

UPDATE "mail_templates" SET "content" = "content" - 'intro'
WHERE "key" = 'upgrade-suggestion'
  AND "content"->>'intro' IN (
    $q$${restaurantName} için ${feedbackCount} yorum topladınız. Bu hacimde yorumu manuel takip etmek yorucu olabilir — Buaze Pro size birkaç önemli alan açıyor:$q$,
    $q$You've collected ${feedbackCount} reviews for ${restaurantName}. At this volume, manual tracking gets tiring — Buaze Pro opens up several useful areas:$q$
  );

-- roi-customer-report: the third reassurance label no longer promises "cancel anytime" (there is no auto-charge).
UPDATE "mail_templates" SET "content" = "content" - 'riskFree3'
WHERE "key" = 'roi-customer-report' AND "content"->>'riskFree3' IN ($q$İstediğiniz zaman iptal$q$, $q$Cancel anytime$q$);
