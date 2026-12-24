-- Four guides on the blog still named the retired packages (Başlangıç, Büyüme,
-- Zincir / Starter, Growth, Scale). Only the exact old sentence is replaced, so
-- a post edited in the admin panel is left alone. Data only, no schema change.

UPDATE "blog_posts"
SET "content" = replace("content", $bz$Başlangıç paketi 1 işletme, Büyüme paketi 3 işletme, Zincir paketi 10 işletme içerir; daha fazla şube için bizimle iletişime geçin.$bz$, $bz$Standart ve Premium paketleri bir işletmeyi kapsar, her ek işletme aylık ücretle eklenir ve 10 işletmeye kadar kartla ödersiniz; daha fazla şube için Franchise paketinin fiyatını görüşmede belirleriz.$bz$),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "slug" = 'cok-subeli-isletmelerde-yorum-yonetimi' AND "locale" = 'tr' AND position($bz$Başlangıç paketi 1 işletme, Büyüme paketi 3 işletme, Zincir paketi 10 işletme içerir; daha fazla şube için bizimle iletişime geçin.$bz$ in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content", $bz$The Starter plan includes 1 business, Growth 3 businesses and Scale 10 businesses; for more locations, get in touch with us.$bz$, $bz$The Standard and Premium plans cover one business, each further one is added for a monthly price, and you can pay by card for up to 10 businesses; for more locations, the Franchise price is agreed in a meeting.$bz$),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "slug" = 'review-management-for-multi-location-businesses' AND "locale" = 'en' AND position($bz$The Starter plan includes 1 business, Growth 3 businesses and Scale 10 businesses; for more locations, get in touch with us.$bz$ in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content", $bz$Büyüme ve Zincir paketlerinde</a> yer alır. Başlangıç paketinde yanıt kutusu ve yanıt şablonları vardır:$bz$, $bz$Premium ve Franchise paketlerinde</a> yer alır. Yanıt kutusu ve yanıt şablonları bütün paketlerde vardır:$bz$),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "slug" = 'yapay-zeka-ile-yorum-yaniti-nasil-yazilir' AND "locale" = 'tr' AND position($bz$Büyüme ve Zincir paketlerinde</a> yer alır. Başlangıç paketinde yanıt kutusu ve yanıt şablonları vardır:$bz$ in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content", $bz$Growth and Scale plans</a>. The Starter plan has the reply box and reply templates:$bz$, $bz$Premium and Franchise plans</a>. Every plan has the reply box and reply templates:$bz$),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "slug" = 'how-to-reply-to-reviews-with-ai' AND "locale" = 'en' AND position($bz$Growth and Scale plans</a>. The Starter plan has the reply box and reply templates:$bz$ in "content") > 0;
