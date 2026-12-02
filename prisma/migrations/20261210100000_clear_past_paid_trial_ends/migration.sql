-- Owners who paid after their trial (old settle applied the plan modules at
-- once and kept the past trial end). The paid-trial sweep and the dashboard
-- layout now apply plan modules when a paid owner's trial end has passed;
-- without this they would re-apply them once for every existing paid owner
-- (resetting switches an admin turned on by hand). Data only, additive.
UPDATE "users"
SET "trial_ends_at" = NULL
WHERE "plan" IN ('monthly', 'yearly', 'enterprise')
  AND "trial_ends_at" IS NOT NULL
  AND "trial_ends_at" <= now();
