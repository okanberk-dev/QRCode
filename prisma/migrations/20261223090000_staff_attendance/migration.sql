-- Staff hours ("Mesai takibi", CLAUDE.md §68): people scan the QR code at the
-- door on the way in and out. Additive only.

-- Module switch: open in the trial and in every paid subscription.
ALTER TABLE "restaurants" ADD COLUMN "attendance_enabled" BOOLEAN NOT NULL DEFAULT true;

-- The free plan does not include it: closed for owners who are on it now
-- (src/lib/plan-modules-catalog.ts MEMBERSHIP_MODULES opens it with the first payment).
UPDATE "restaurants" SET "attendance_enabled" = false
WHERE "user_id" IN (
  SELECT u."id" FROM "users" u
  WHERE u."plan" IN ('free', 'expired')
    AND NOT EXISTS (
      SELECT 1 FROM "billing_subscriptions" s
      WHERE s."user_id" = u."id"
        -- An 'active' row without a package is what an admin leaves behind by setting an owner to the free plan.
        AND (s."status" = 'past_due' OR (s."status" = 'active' AND s."subscription_plan_id" IS NOT NULL))
    )
);

-- Not sold alone (src/lib/module-addons.ts MODULE_ADDON_CATALOG).
INSERT INTO "module_addons" ("key", "price_try", "price_usd", "is_active", "sort_order")
VALUES ('attendance', NULL, NULL, FALSE, 80)
ON CONFLICT ("key") DO NOTHING;

-- The mail about a planned account deletion names staff hours now. A stored
-- copy of the old default would hide that; an admin's own wording stays.
UPDATE "mail_templates" SET "content" = "content" - 'note'
WHERE "key" = 'account-deletion-scheduled' AND "content"->>'note' IN (
  $q$Süre dolduğunda restoran kayıtları, yorumlar, QR'lar ve abonelik geçmişin kalıcı olarak silinir. KVKK m.7 gereği mali kayıtlar anonim biçimde 10 yıl saklanır.$q$,
  $q$When the window closes, your restaurant records, reviews, QR codes and subscription history are permanently deleted. Per KVKK Article 7 financial records are retained anonymised for 10 years.$q$
);
UPDATE "mail_templates" SET "content" = "content" - 'intro'
WHERE "key" = 'account-deletion-scheduled' AND "content"->>'intro' IN (
  $q$Hesap silme talebini aldık. Aşağıdaki tarihte verin kalıcı olarak silinecek. İstediğin zaman vazgeçebilirsin.$q$,
  $q$We received your deletion request. Your data will be permanently removed on the date below — you can cancel any time.$q$
);

-- CreateTable
CREATE TABLE "attendance_settings" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "pauses" JSONB NOT NULL DEFAULT '[]',
    "door_key" TEXT NOT NULL,
    "door_mode" TEXT NOT NULL DEFAULT 'print',
    "screen_key" TEXT NOT NULL,
    "keypad" BOOLEAN NOT NULL DEFAULT false,
    "geo_check" BOOLEAN NOT NULL DEFAULT true,
    "geo_strict" BOOLEAN NOT NULL DEFAULT true,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "place_accuracy" INTEGER,
    "place_set_at" TIMESTAMP(3),
    "radius_meters" INTEGER NOT NULL DEFAULT 150,
    "grace_minutes" INTEGER NOT NULL DEFAULT 5,
    "hours" JSONB NOT NULL,
    "hours_history" JSONB NOT NULL DEFAULT '[]',
    "holidays" JSONB NOT NULL DEFAULT '[]',
    "weekly_report" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_members" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "title" TEXT,
    "phone" TEXT,
    "code" TEXT NOT NULL,
    "hours" JSONB,
    "hours_history" JSONB NOT NULL DEFAULT '[]',
    "started_on" TEXT NOT NULL,
    "ended_on" TEXT,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staff_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_shifts" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "in_at" TIMESTAMP(3) NOT NULL,
    "out_at" TIMESTAMP(3),
    "in_via" TEXT NOT NULL DEFAULT 'qr',
    "out_via" TEXT,
    "in_device_id" TEXT,
    "out_device_id" TEXT,
    "in_distance" INTEGER,
    "out_distance" INTEGER,
    "flags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "note" TEXT,
    "edited_at" TIMESTAMP(3),
    "edited_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staff_shifts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_leaves" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'leave',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_leaves_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_devices" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_devices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "attendance_settings_restaurant_id_key" ON "attendance_settings"("restaurant_id");

-- CreateIndex
CREATE INDEX "staff_members_restaurant_id_archived_at_idx" ON "staff_members"("restaurant_id", "archived_at");

-- CreateIndex
CREATE UNIQUE INDEX "staff_members_restaurant_id_code_key" ON "staff_members"("restaurant_id", "code");

-- CreateIndex
CREATE INDEX "staff_shifts_restaurant_id_day_idx" ON "staff_shifts"("restaurant_id", "day");

-- CreateIndex
CREATE INDEX "staff_shifts_staff_id_in_at_idx" ON "staff_shifts"("staff_id", "in_at");

-- CreateIndex
CREATE INDEX "staff_leaves_restaurant_id_day_idx" ON "staff_leaves"("restaurant_id", "day");

-- CreateIndex
CREATE UNIQUE INDEX "staff_leaves_staff_id_day_key" ON "staff_leaves"("staff_id", "day");

-- CreateIndex
CREATE UNIQUE INDEX "staff_devices_token_hash_key" ON "staff_devices"("token_hash");

-- CreateIndex
CREATE INDEX "staff_devices_staff_id_idx" ON "staff_devices"("staff_id");

-- CreateIndex
CREATE INDEX "staff_devices_restaurant_id_idx" ON "staff_devices"("restaurant_id");

-- AddForeignKey
ALTER TABLE "attendance_settings" ADD CONSTRAINT "attendance_settings_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_members" ADD CONSTRAINT "staff_members_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_shifts" ADD CONSTRAINT "staff_shifts_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_shifts" ADD CONSTRAINT "staff_shifts_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_leaves" ADD CONSTRAINT "staff_leaves_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_leaves" ADD CONSTRAINT "staff_leaves_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_devices" ADD CONSTRAINT "staff_devices_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_devices" ADD CONSTRAINT "staff_devices_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;
