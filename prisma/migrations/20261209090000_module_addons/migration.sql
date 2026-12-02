-- 2026-12 paid add-on modules + one extra-business price (CLAUDE.md §5.2, §15.2).
--
-- 1) module_addons: monthly price of each module an owner can buy on top of
--    their package (yearly = 10 months). Default rows from
--    src/lib/module-addons.ts MODULE_ADDON_CATALOG; existing rows are kept
--    (ON CONFLICT DO NOTHING), so an edited price is never overwritten.
-- 2) The add-on modules bought with a payment and held by a subscription.
--    Defaulted: older code keeps working during the deploy.
-- 3) One extra-business price in every package: 500 TL / 10 USD a month.
--    Rows are matched by English name (same rule as
--    20261207090000_plan_extra_businesses); only the two price columns are
--    written. Generated from src/lib/plan-catalog.ts;
--    tests/plan-catalog-migration.test.ts fails if the two drift.

CREATE TABLE "module_addons" (
    "key" TEXT NOT NULL,
    "price_try" INTEGER,
    "price_usd" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "module_addons_pkey" PRIMARY KEY ("key")
);

INSERT INTO "module_addons" ("key", "price_try", "price_usd", "is_active", "sort_order") VALUES
  ('googleReviews', NULL, NULL, FALSE, 10),
  ('pulseAi', 249, 5, TRUE, 20),
  ('aiAnalytics', 199, 4, TRUE, 30),
  ('menu', 149, 3, TRUE, 40),
  ('surveys', 149, 3, TRUE, 50),
  ('loyalty', 299, 6, TRUE, 60),
  ('externalPlatforms', 99, 2, TRUE, 70)
ON CONFLICT ("key") DO NOTHING;

ALTER TABLE "billing_subscriptions" ADD COLUMN "addon_modules" TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE "billing_payments" ADD COLUMN "addon_modules" TEXT[] NOT NULL DEFAULT '{}';

-- Starter
UPDATE "subscription_plans" SET
  "extra_business_price_try" = 500, "extra_business_price_usd" = 10,
  "updated_at" = NOW()
WHERE lower(trim("nameEn")) IN ('starter');

-- Growth
UPDATE "subscription_plans" SET
  "extra_business_price_try" = 500, "extra_business_price_usd" = 10,
  "updated_at" = NOW()
WHERE lower(trim("nameEn")) IN ('growth');

-- Scale (older rows may still be named Pro)
UPDATE "subscription_plans" SET
  "extra_business_price_try" = 500, "extra_business_price_usd" = 10,
  "updated_at" = NOW()
WHERE lower(trim("nameEn")) IN ('scale', 'pro');
