-- The Google rating the owner wants to reach (their own number, 3.0-4.9). Additive.
ALTER TABLE "restaurants" ADD COLUMN IF NOT EXISTS "google_rating_goal" DOUBLE PRECISION;
