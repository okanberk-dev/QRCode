-- Team members' panel access follows the workspace owner (src/lib/workspace-access.ts).
-- Invited members used to get a 14-day trial of their own: they were locked out
-- after 14 days even when the owner was paying, and received the owner's
-- trial-ending upsell mail. A member's own plan is now 'team' with no trial window.
UPDATE "users"
SET "plan" = 'team',
    "trial_ends_at" = NULL
WHERE "role" = 'team_member';

-- Invitees who signed up through the old /auth/register?inviteToken= path
-- were created as restaurant_owner with their own trial, then given an active
-- seat. Convert only the unambiguous ones (active seat, no business of their
-- own, no subscription) and sign them out so the next session carries the
-- team_member role.
WITH legacy AS (
  SELECT u."id"
  FROM "users" u
  WHERE u."role" = 'restaurant_owner'
    AND EXISTS (
      SELECT 1 FROM "team_members" t
      WHERE lower(t."email") = lower(u."email") AND t."status" = 'active' AND t."owner_user_id" <> u."id"
    )
    AND NOT EXISTS (SELECT 1 FROM "restaurants" r WHERE r."user_id" = u."id")
    AND NOT EXISTS (SELECT 1 FROM "billing_subscriptions" s WHERE s."user_id" = u."id")
), converted AS (
  UPDATE "users" u
  SET "role" = 'team_member', "plan" = 'team', "trial_ends_at" = NULL
  FROM legacy
  WHERE u."id" = legacy."id"
  RETURNING u."id"
)
UPDATE "user_sessions" us
SET "revoked_at" = NOW()
FROM converted
WHERE us."user_id" = converted."id" AND us."revoked_at" IS NULL;
