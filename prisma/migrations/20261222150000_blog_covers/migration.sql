-- Blog covers: pictures from the marketing image set (docs/design/MARKETING_IMAGES.md)
-- instead of stock photos and one picture hot-linked from another company's site.
-- Only covers that came from the seeds are replaced; a cover an admin uploaded
-- (data URL, /files/...) stays. updated_at is left alone: the article text did
-- not change, so the visible date and the sitemap lastmod must not move.
UPDATE "blog_posts" AS b
SET "cover_image" = v.cover
FROM (VALUES
  ('tr', 'restoran-yorumlari-nasil-artirilir', '/images/site/sektor-restoran.jpg'),
  ('en', 'how-to-increase-restaurant-reviews', '/images/site/en/sektor-restoran.jpg'),
  ('tr', 'google-isletmeniz-icin-daha-fazla-5-yildiz-nasil-alinir', '/images/site/adisyon-kabi.jpg'),
  ('en', 'how-to-get-5-stars-on-google', '/images/site/en/adisyon-kabi.jpg'),
  ('tr', 'cok-platformlu-yorum-yonetimi', '/images/site/cok-platform.jpg'),
  ('tr', 'qr-kod-ile-musteri-geri-bildirimi-toplama-rehberi', '/images/site/qr-seti.jpg'),
  ('tr', 'dijital-itibar-yonetimi-stratejileri', '/images/site/analitik-bloklar.jpg'),
  ('en', 'professional-digital-reputation-strategies', '/images/site/analitik-bloklar.jpg'),
  ('tr', 'yerel-isletmeler-icin-google-yorumlari-neden-onemli', '/images/site/google-profil.jpg'),
  ('en', 'why-google-reviews-matter-for-local-businesses', '/images/site/google-profil.jpg'),
  ('tr', 'oteller-icin-google-yorumlarinin-gucu', '/images/site/sektor-otel.jpg'),
  ('en', 'the-power-of-google-reviews-for-hotels', '/images/site/en/sektor-otel.jpg'),
  ('tr', 'olumsuz-musteri-yorumlarini-yonetme', '/images/site/olumsuz-yorum.jpg'),
  ('en', 'handling-negative-customer-reviews', '/images/site/olumsuz-yorum.jpg'),
  ('tr', 'online-itibar-yonetimi-nedir', '/images/site/yorum-telefon.jpg'),
  ('tr', 'dijital-sadakat-karti-nasil-kurulur', '/images/site/sadakat-karti.jpg'),
  ('en', 'digital-loyalty-card-guide', '/images/site/en/sadakat-karti.jpg'),
  ('tr', 'qr-menu-nasil-hazirlanir', '/images/site/qr-menu.jpg'),
  ('en', 'how-to-create-a-qr-code-menu', '/images/site/en/qr-menu.jpg'),
  ('tr', 'cok-subeli-isletmelerde-yorum-yonetimi', '/images/site/subeler-maket.jpg'),
  ('en', 'review-management-for-multi-location-businesses', '/images/site/subeler-maket.jpg'),
  ('tr', 'musteri-memnuniyeti-anketi-nasil-hazirlanir', '/images/site/anket-telefon.jpg'),
  ('en', 'customer-satisfaction-survey-questions', '/images/site/en/anket-telefon.jpg'),
  ('tr', 'google-isletme-profili-nasil-optimize-edilir', '/images/site/google-profil-2.jpg'),
  ('en', 'google-business-profile-optimization-checklist', '/images/site/google-profil-2.jpg'),
  ('tr', 'yapay-zeka-ile-yorum-yaniti-nasil-yazilir', '/images/site/pulse-ai-taslak.jpg'),
  ('en', 'how-to-reply-to-reviews-with-ai', '/images/site/en/pulse-ai-taslak.jpg'),
  ('tr', 'google-yorum-linki-nasil-alinir', '/images/site/yorum-linki.jpg'),
  ('en', 'how-to-get-a-google-review-link', '/images/site/yorum-linki.jpg')
) AS v(locale, slug, cover)
WHERE b."locale" = v.locale
  AND b."slug" = v.slug
  AND (
    b."cover_image" IS NULL
    OR b."cover_image" = ''
    OR b."cover_image" LIKE '/images/%'
    OR b."cover_image" LIKE 'https://images.unsplash.com/%'
  );
