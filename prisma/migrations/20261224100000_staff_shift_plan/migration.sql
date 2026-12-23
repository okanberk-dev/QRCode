-- Staff hours: the shift plan (single days that differ from the usual week),
-- ready shifts, and what counts as overtime. Additive.
ALTER TABLE "attendance_settings"
  ADD COLUMN "shift_types" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "overtime_hours" INTEGER NOT NULL DEFAULT 45,
  ADD COLUMN "overtime_breaks" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "staff_day_plans" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "start" INTEGER,
    "end" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_day_plans_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "staff_day_plans_restaurant_id_day_idx" ON "staff_day_plans"("restaurant_id", "day");
CREATE UNIQUE INDEX "staff_day_plans_staff_id_day_key" ON "staff_day_plans"("staff_id", "day");

ALTER TABLE "staff_day_plans" ADD CONSTRAINT "staff_day_plans_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "staff_day_plans" ADD CONSTRAINT "staff_day_plans_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;
