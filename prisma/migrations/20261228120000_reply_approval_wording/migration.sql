-- The privacy policy said a reply is never sent to Google until the owner presses
-- send, and six blog guides said nothing is sent without approval. Google
-- auto-reply (CLAUDE.md §54) sends on its own once the owner turns it on. Only
-- the exact old sentence is replaced; text edited in the admin panel stays.
-- Data only, no schema change. The same sentences are in src/lib/legal/templates
-- and scripts/seed-blog-pillar-posts.ts (tests/reply-approval-claim.test.ts).

UPDATE "legal_documents"
SET "content" = replace("content",
  'Yanıt, siz gönder düğmesine basmadan Google''a gönderilmez.',
  'Yanıt, siz gönder düğmesine basmadan Google''a gönderilmez; tek istisna, sorumluluğunu onaylayarak kendinizin açtığı otomatik yanıttır. Otomatik yanıt açıkken, açtığınız andan sonra yazılan yorumlara hazırlanan yanıtlar işletmeniz adına kendiliğinden gönderilir; bu ayarı istediğiniz an kapatabilirsiniz.')
WHERE "key" = 'gizlilik-politikasi'
  AND position('Yanıt, siz gönder düğmesine basmadan Google''a gönderilmez.' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'A reply is never sent to Google until you press send.',
  'A reply is not sent to Google until you press send; the only exception is automatic replies, which you turn on yourself after accepting responsibility for them. While they are on, replies prepared for reviews written after you turned them on are sent in your business''s name on their own; you can turn this off at any time.')
WHERE "key" = 'gizlilik-politikasi'
  AND position('A reply is never sent to Google until you press send.' in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content",
  'Pulse AI yanıt için bir taslak hazırlar ve siz onaylamadan hiçbir şey gönderilmez.',
  'Pulse AI yanıt için bir taslak hazırlar, taslak siz göndermeden gitmez.'),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "slug" = 'google-isletmeniz-icin-daha-fazla-5-yildiz-nasil-alinir' AND "locale" = 'tr'
  AND position('Pulse AI yanıt için bir taslak hazırlar ve siz onaylamadan hiçbir şey gönderilmez.' in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content",
  'Pulse AI yanıt için bir taslak hazırlar; siz onaylamadan hiçbir şey gönderilmez ve Buaze,',
  'Pulse AI yanıt için bir taslak hazırlar; taslak siz göndermeden gitmez ve Buaze,'),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "slug" = 'olumsuz-musteri-yorumlarini-yonetme' AND "locale" = 'tr'
  AND position('Pulse AI yanıt için bir taslak hazırlar; siz onaylamadan hiçbir şey gönderilmez ve Buaze,' in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content",
  'Pulse AI yanıt için bir taslak hazırlar; siz metni görüp onaylamadan hiçbir şey gönderilmez.',
  'Pulse AI yanıt için bir taslak hazırlar; taslak siz göndermeden gitmez.'),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "slug" = 'qr-kod-ile-musteri-geri-bildirimi-toplama-rehberi' AND "locale" = 'tr'
  AND position('Pulse AI yanıt için bir taslak hazırlar; siz metni görüp onaylamadan hiçbir şey gönderilmez.' in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content",
  'Pulse AI ile yanıt taslağı hazırlar; siz onaylamadan hiçbir şey gönderilmez.',
  'Pulse AI ile yanıt taslağı hazırlar; taslak siz göndermeden gitmez.'),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "slug" = 'cok-platformlu-yorum-yonetimi' AND "locale" = 'tr'
  AND position('Pulse AI ile yanıt taslağı hazırlar; siz onaylamadan hiçbir şey gönderilmez.' in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content",
  'Pulse AI drafts a reply, and nothing is sent until you approve it.',
  'Pulse AI drafts a reply, and the draft goes nowhere until you send it.'),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "slug" = 'how-to-get-5-stars-on-google' AND "locale" = 'en'
  AND position('Pulse AI drafts a reply, and nothing is sent until you approve it.' in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content",
  'Pulse AI drafts a reply; nothing is sent until you approve it, and Buaze',
  'Pulse AI drafts a reply; it goes nowhere until you send it, and Buaze'),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "slug" = 'handling-negative-customer-reviews' AND "locale" = 'en'
  AND position('Pulse AI drafts a reply; nothing is sent until you approve it, and Buaze' in "content") > 0;
