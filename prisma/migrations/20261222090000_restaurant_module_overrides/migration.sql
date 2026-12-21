-- Module switches an admin pinned by hand; plans and the free plan move keep them.
ALTER TABLE "restaurants" ADD COLUMN "module_overrides" JSONB;
