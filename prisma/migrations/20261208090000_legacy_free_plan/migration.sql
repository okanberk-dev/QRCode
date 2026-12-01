-- Legacy plan = 'free' owners go through the normal lapse flow (CLAUDE.md §15.2).
--
-- 'free' used to be a plain label: an admin could assign it (member create /
-- billing modal), the Dodo cancellation webhook wrote it, and the Stage 176
-- PayNKolay expiry wrote it until Stage 177 switched expiry to 'expired'. None
-- of these capped businesses or switched modules off. 'free' now means the
-- restricted free plan (one business, no paid modules, src/lib/free-tier.ts),
-- and an owner already on 'free' is never re-checked
-- (moveLapsedOwnerToFree returns 'already_free'). A legacy 'free' owner with
-- several businesses would keep paid modules on old businesses, get new ones
-- with every module off, and be capped at one business.
--
-- Marking them 'expired' sends them through the existing move: the panel gate
-- and the billing/lifecycle cron sweep (moveLapsedOwnersToFree) move an owner
-- with one business to the free plan with its modules off; an owner with more
-- businesses is sent to /pricing until a plan is chosen.
--
-- Owners with an active or past-due subscription are left alone. Before deploying, an
-- operator who wants a comped multi-business account to keep full access sets
-- it to a manual 'monthly' / 'yearly' plan (no business cap).
UPDATE "users" u
SET "plan" = 'expired'
WHERE u."role" = 'restaurant_owner'
  AND u."plan" = 'free'
  AND NOT EXISTS (
    SELECT 1 FROM "billing_subscriptions" s
    WHERE s."user_id" = u."id" AND s."status" IN ('active', 'past_due')
  );
