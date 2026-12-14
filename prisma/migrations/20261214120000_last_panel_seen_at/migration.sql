-- Owner panel activity signal for the first-week return reminder (CLAUDE.md §19.5).
-- Written by the dashboard layout at most once an hour per user.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "last_panel_seen_at" TIMESTAMP(3);

-- Backfill from the latest sign-in so accounts that already came back are not
-- treated as "never returned".
UPDATE "users" AS u
SET "last_panel_seen_at" = s."last_login"
FROM (
  SELECT "user_id", MAX("created_at") AS "last_login"
  FROM "user_sessions"
  GROUP BY "user_id"
) AS s
WHERE s."user_id" = u."id" AND u."last_panel_seen_at" IS NULL;
