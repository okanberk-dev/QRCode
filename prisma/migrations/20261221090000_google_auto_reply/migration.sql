-- Google auto-reply (CLAUDE.md §54). Additive only.
ALTER TABLE "restaurants"
  ADD COLUMN "google_auto_reply_since" TIMESTAMP(3),
  ADD COLUMN "google_auto_reply_scope" VARCHAR(16) NOT NULL DEFAULT 'positive',
  ADD COLUMN "google_auto_reply_by" TEXT,
  ADD COLUMN "google_auto_reply_confirmed_at" TIMESTAMP(3);

ALTER TABLE "google_reviews"
  ADD COLUMN "auto_reply_status" VARCHAR(16),
  ADD COLUMN "auto_reply_at" TIMESTAMP(3),
  ADD COLUMN "auto_reply_code" VARCHAR(40);

ALTER TABLE "google_reply_jobs"
  ADD COLUMN "kind" VARCHAR(8) NOT NULL DEFAULT 'bulk';

ALTER TABLE "google_review_caches"
  ADD COLUMN "full_fetched_at" TIMESTAMP(3);

-- Existing caches: the last success is the best estimate of the last full pass.
UPDATE "google_review_caches" SET "full_fetched_at" = "fetched_at" WHERE "fetched_at" IS NOT NULL;
