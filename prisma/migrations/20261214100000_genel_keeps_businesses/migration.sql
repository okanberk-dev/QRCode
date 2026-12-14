-- Every owner whose trial or card period ends continues on the free Genel
-- plan with the businesses they have (2026-12-14, CLAUDE.md §15.2). Published
-- copy that still says the panel closes for several businesses is replaced;
-- admin edits stay.

-- Terms of use §4.
UPDATE "legal_documents"
SET "content" = replace(replace("content",
  '- Deneme bitiminde otomatik ödeme alınmaz. Tek işletmeli hesap, kapsamı {{PRICING_PAGE_URL}} adresinde duyurulan ücretsiz Genel pakette devam eder; modüller ve ek işletmeler ayrıca, seçilen dönem için ödenir. Birden çok işletmeli hesapta panel, ek işletmeler ödenene kadar kapanır. Veriler bu nedenle silinmez.',
  '- Deneme bitiminde otomatik ödeme alınmaz. Hesap, kapsamı {{PRICING_PAGE_URL}} adresinde duyurulan ücretsiz Genel pakette, mevcut işletmeleriyle devam eder; modüller ve yeni eklenen işletmeler ayrıca, seçilen dönem için ödenir. Veriler bu nedenle silinmez.'),
  '- No payment is taken automatically when the trial ends. An account with one business continues on the free General plan described at {{PRICING_PAGE_URL}}; modules and extra businesses are paid for separately, for the chosen period. For an account with more businesses the panel closes until the extra businesses are paid for. Data is not deleted for this reason.',
  '- No payment is taken automatically when the trial ends. The account continues, with its existing businesses, on the free General plan described at {{PRICING_PAGE_URL}}; modules and newly added businesses are paid for separately, for the chosen period. Data is not deleted for this reason.')
WHERE "key" = 'kullanim-sozlesmesi';

-- trial-ending mail: a stored data note that is still the previous default is
-- removed, so the code default (above wording) shows.
UPDATE "mail_templates" SET "content" = "content" - 'dataNote'
WHERE "key" = 'trial-ending'
  AND "content"->>'dataNote' IN ('Deneme bitince tek işletmeli hesap ücretsiz Genel pakette (yalnız Google) devam eder; eklemediğiniz modüller kapanır. Birden çok işletmede panel, ek işletmeleri ödeyene kadar kapanır. Verileriniz silinmez.', 'After the trial, a one-business account continues on the free General plan (Google only); modules you have not added turn off. With more businesses the panel closes until you pay for the extra ones. Your data is kept.');
