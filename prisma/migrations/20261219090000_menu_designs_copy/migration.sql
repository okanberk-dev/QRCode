-- Menu designs (2026-12-19): the 12 menu presets were retired and every menu
-- renders the design chosen in Menu Studio (src/lib/menu-design.ts). Copy
-- that still counts "12 styles" is corrected. No schema change: menu_theme
-- stays (no longer read) and old menu_design v1 rows are read as the default
-- design, keeping their tagline.

UPDATE "blog_posts"
SET "content" = replace("content", '12 menü stili, ürün fotoğrafları', 'Hazır menü tasarımı, ürün fotoğrafları')
WHERE "slug" = 'qr-menu-nasil-hazirlanir' AND "locale" = 'tr' AND "content" LIKE '%12 menü stili, ürün fotoğrafları%';

UPDATE "blog_posts"
SET "content" = replace("content", 'There are 12 menu styles, product photos', 'There is a ready-made menu design, product photos')
WHERE "slug" = 'how-to-create-a-qr-code-menu' AND "locale" = 'en' AND "content" LIKE '%There are 12 menu styles, product photos%';

UPDATE "subscription_plans"
SET "features_tr" = replace("features_tr"::text, 'Dijital QR menü (12 stil)', 'Dijital QR menü')::jsonb,
    "features_en" = replace("features_en"::text, 'Digital QR menu (12 styles)', 'Digital QR menu')::jsonb
WHERE "features_tr"::text LIKE '%(12 stil)%' OR "features_en"::text LIKE '%(12 styles)%';
