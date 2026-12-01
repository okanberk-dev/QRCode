-- Team members' panel access follows the workspace owner (src/lib/workspace-access.ts).
-- Invited members used to get a 14-day trial of their own: they were locked out
-- after 14 days even when the owner was paying, and received the owner's
-- trial-ending upsell mail. A member's own plan is now 'team' with no trial window.
UPDATE "users"
SET "plan" = 'team',
    "trial_ends_at" = NULL
WHERE "role" = 'team_member';
