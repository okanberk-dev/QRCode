-- 2026-12 site description (CLAUDE.md §51): the stored admin value said
-- "Google yorumlarınızı büyütün" (an outcome promise). Remove it only while it
-- still carries that old wording, so the code default in
-- src/lib/site-settings.ts (what the product does, no promise) is used. An
-- admin-written description with other wording is kept.
DELETE FROM "settings"
WHERE "key" IN ('site.description_tr', 'site.description_en')
  AND ("value" ILIKE '%yorumlarınızı büyütün%' OR "value" ILIKE '%grow your google reviews%');
