-- Blog guides said the public review link stays on the same screen below the
-- owner's threshold. Since 28 December 2026 only the private form opens there
-- (CLAUDE.md §19.1.3). Only the exact old sentence is replaced; text edited in
-- the admin panel stays. Data only, no schema change.

UPDATE "blog_posts"
SET "content" = replace("content",
  'seçtiğiniz platformun yorum sayfası açılır; eşiğin altında müşteri önce size özel geri bildirim yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur.',
  'seçtiğiniz platformun yorum sayfası açılır; eşiğin altında müşteri size özel geri bildirim yazar.'),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'tr'
  AND position('seçtiğiniz platformun yorum sayfası açılır; eşiğin altında müşteri önce size özel geri bildirim yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur.' in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content",
  'your chosen platform''s review page opens; below it, the customer can first write private feedback to you, and the public review link stays on the same screen.',
  'your chosen platform''s review page opens; below it, the customer writes to you privately.'),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'en'
  AND position('your chosen platform''s review page opens; below it, the customer can first write private feedback to you, and the public review link stays on the same screen.' in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content",
  'belirlediğiniz eşik ve üzerindeki puanda Google yorum sayfanız açılır; eşiğin altında müşteri önce size özel geri bildirim yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur.',
  'belirlediğiniz eşik ve üzerindeki puanda Google yorum sayfanız açılır; eşiğin altında müşteri size özel geri bildirim yazar.'),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'tr'
  AND position('belirlediğiniz eşik ve üzerindeki puanda Google yorum sayfanız açılır; eşiğin altında müşteri önce size özel geri bildirim yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur.' in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content",
  'şubenin seçtiğiniz platformdaki yorum sayfası açılır; eşiğin altında müşteri önce size özel geri bildirim yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur.',
  'şubenin seçtiğiniz platformdaki yorum sayfası açılır; eşiğin altında müşteri size özel geri bildirim yazar.'),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'tr'
  AND position('şubenin seçtiğiniz platformdaki yorum sayfası açılır; eşiğin altında müşteri önce size özel geri bildirim yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur.' in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content",
  'your Google review page opens; below it, the customer can first write private feedback to you, and the public review link stays on the same screen.',
  'your Google review page opens; below it, the customer writes to you privately.'),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'en'
  AND position('your Google review page opens; below it, the customer can first write private feedback to you, and the public review link stays on the same screen.' in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content",
  'the location''s review page on the platform you chose opens; below it, the customer can first write private feedback to you, and the public review link stays on the same screen.',
  'the location''s review page on the platform you chose opens; below it, the customer writes to you privately.'),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'en'
  AND position('the location''s review page on the platform you chose opens; below it, the customer can first write private feedback to you, and the public review link stays on the same screen.' in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content",
  'your Google review page opens, and below it the customer can write to you first, with the public review link on the same screen.',
  'your Google review page opens, and below it the customer writes to you privately.'),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'en'
  AND position('your Google review page opens, and below it the customer can write to you first, with the public review link on the same screen.' in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content",
  'Google yorum sayfanız açılır; eşiğin altında müşteri önce size yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur.',
  'Google yorum sayfanız açılır; eşiğin altında müşteri size özel geri bildirim yazar.'),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'tr'
  AND position('Google yorum sayfanız açılır; eşiğin altında müşteri önce size yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur.' in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content",
  'Below the threshold you set, the customer can first write private feedback to you, and the public review link stays on the same screen.',
  'Below the threshold you set, the customer writes to you privately.'),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'en'
  AND position('Below the threshold you set, the customer can first write private feedback to you, and the public review link stays on the same screen.' in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content",
  'Belirlediğiniz eşiğin altında kalan müşteri önce size özel geri bildirim yazabilir; herkese açık yorum bağlantısı aynı ekranda durur.',
  'Belirlediğiniz eşiğin altında kalan müşteri size özel geri bildirim yazar.'),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'tr'
  AND position('Belirlediğiniz eşiğin altında kalan müşteri önce size özel geri bildirim yazabilir; herkese açık yorum bağlantısı aynı ekranda durur.' in "content") > 0;

UPDATE "blog_posts"
SET "content" = replace("content",
  'müşteri seçtiğiniz platformun yorum sayfasına geçer; eşiğin altında önce size özel geri bildirim yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur. Her müşteri herkese açık yorum bağlantısını görür; Buaze',
  'müşteri seçtiğiniz platformun yorum sayfasına geçer; eşiğin altında size özel geri bildirim yazar. Buaze'),
    "updated_at" = CURRENT_TIMESTAMP
WHERE "locale" = 'tr'
  AND position('müşteri seçtiğiniz platformun yorum sayfasına geçer; eşiğin altında önce size özel geri bildirim yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur. Her müşteri herkese açık yorum bağlantısını görür; Buaze' in "content") > 0;
