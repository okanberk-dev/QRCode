-- Owner panel notifications (CLAUDE.md §66): browsers / phones a panel user
-- turned notifications on. Additive only.
CREATE TABLE "panel_push_subscriptions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'tr',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_sent_at" TIMESTAMP(3),

    CONSTRAINT "panel_push_subscriptions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "panel_push_subscriptions_user_id_endpoint_key" ON "panel_push_subscriptions"("user_id", "endpoint");
CREATE INDEX "panel_push_subscriptions_endpoint_idx" ON "panel_push_subscriptions"("endpoint");

ALTER TABLE "panel_push_subscriptions" ADD CONSTRAINT "panel_push_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
