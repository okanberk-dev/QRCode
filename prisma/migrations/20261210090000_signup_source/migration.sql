-- First-touch sign-up attribution on owner accounts (CLAUDE.md §31.6).
-- Additive, nullable, no default: existing rows stay NULL ("unknown").
ALTER TABLE "users" ADD COLUMN "signup_source" TEXT;
ALTER TABLE "users" ADD COLUMN "signup_medium" TEXT;
ALTER TABLE "users" ADD COLUMN "signup_campaign" TEXT;
ALTER TABLE "users" ADD COLUMN "signup_referrer_host" TEXT;
ALTER TABLE "users" ADD COLUMN "signup_landing_path" TEXT;
