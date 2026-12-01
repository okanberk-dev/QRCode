-- Terms of use §4 (CLAUDE.md §15.2, 2026-12): the trial never moved anyone to a
-- paid plan automatically (card payments are per period, no automatic charge),
-- and an account with one business now continues on the free plan. Only text
-- that still matches the old sentence is replaced; admin edits stay.
UPDATE "legal_documents"
SET "content" = replace(replace("content",
  '- Deneme bitiminde ücretli plana geçilir; faturalandırma {{BILLING_CYCLE}} bazda yapılır.',
  '- Deneme bitiminde otomatik ödeme alınmaz. Müşteri ücretli bir paket seçip ödeyene kadar tek işletmeli hesap, kapsamı {{PRICING_PAGE_URL}} adresinde duyurulan ücretsiz pakette devam eder; birden çok işletmeli hesapta panel, paket seçilene kadar kapanır. Veriler bu nedenle silinmez.' || E'\n' || '- Ücretli paketler seçilen döneme göre (aylık ya da yıllık), her dönem için ayrı ödenir.'),
  '- After the trial, the Customer is moved to the paid plan; billing is {{BILLING_CYCLE}}.',
  '- No payment is taken automatically when the trial ends. Until the Customer chooses and pays for a paid plan, an account with one business continues on the free plan described at {{PRICING_PAGE_URL}}; for an account with more businesses the panel closes until a plan is chosen. Data is not deleted for this reason.' || E'\n' || '- Paid plans are paid for the chosen period (monthly or yearly), separately for each period.')
WHERE "key" = 'kullanim-sozlesmesi';
