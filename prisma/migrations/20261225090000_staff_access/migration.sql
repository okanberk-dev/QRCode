-- Staff can open their own panel (/personel, CLAUDE.md §69): an invitation or
-- a password for a person on the staff list, phones that are signed in, and
-- what they ask for (days off, a corrected time). Additive only.
ALTER TABLE "staff_members"
  ADD COLUMN "email" TEXT,
  ADD COLUMN "password_hash" TEXT,
  ADD COLUMN "password_at" TIMESTAMP(3),
  ADD COLUMN "password_given" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "link_version" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "invited_at" TIMESTAMP(3),
  ADD COLUMN "invited_via" TEXT,
  ADD COLUMN "joined_at" TIMESTAMP(3),
  ADD COLUMN "plan_seen_at" TIMESTAMP(3);

CREATE INDEX "staff_members_email_idx" ON "staff_members"("email");
CREATE INDEX "staff_members_phone_idx" ON "staff_members"("phone");

ALTER TABLE "staff_devices"
  ADD COLUMN "signed_in_at" TIMESTAMP(3),
  ADD COLUMN "label" TEXT,
  ADD COLUMN "phone_id" TEXT;

ALTER TABLE "staff_shifts"
  ADD COLUMN "first_in_at" TIMESTAMP(3),
  ADD COLUMN "first_out_at" TIMESTAMP(3);

ALTER TABLE "attendance_settings"
  ADD COLUMN "requests_open" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "request_mails" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "staff_requests" (
    "id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "from" TEXT NOT NULL,
    "to" TEXT NOT NULL,
    "shift_id" TEXT,
    "start" INTEGER,
    "end" INTEGER,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "answer" TEXT,
    "decided_at" TIMESTAMP(3),
    "decided_by" TEXT,
    "seen_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_requests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "staff_requests_restaurant_id_status_idx" ON "staff_requests"("restaurant_id", "status");
CREATE INDEX "staff_requests_staff_id_created_at_idx" ON "staff_requests"("staff_id", "created_at");

ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;
