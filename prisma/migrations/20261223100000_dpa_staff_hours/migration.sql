-- Staff hours (CLAUDE.md §68): published legal documents now name the staff of a
-- business and the data kept about them, the cookie on a staff member's phone,
-- and where the module belongs in the packages. Only text that still matches the
-- old sentence is replaced; admin edits stay. The same sentences are in
-- src/lib/legal/templates (tests/legal-staff-hours.test.ts).

UPDATE "legal_documents"
SET "description" = replace("description",
  'arasında, müşteri verilerinin işlenmesine dair',
  'arasında, müşteri ve çalışan verilerinin işlenmesine dair')
WHERE "key" = 'veri-isleyici-sozlesmesi'
  AND position('arasında, müşteri verilerinin işlenmesine dair' in "description") > 0;

UPDATE "legal_documents"
SET "description" = replace("description",
  'regarding processing of customer data.',
  'regarding processing of customer and staff data.')
WHERE "key" = 'veri-isleyici-sozlesmesi'
  AND position('regarding processing of customer data.' in "description") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'Platforma kayıtlı, müşterilerinden geri bildirim toplayan restoran / işletme sahibi.',
  'Platforma kayıtlı, müşterilerinden geri bildirim toplayan ya da platformun diğer modüllerini kullanan restoran / işletme sahibi.')
WHERE "key" = 'veri-isleyici-sozlesmesi'
  AND position('Platforma kayıtlı, müşterilerinden geri bildirim toplayan restoran / işletme sahibi.' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- **Amaç:** İşletmenin müşterilerinden alınan geri bildirimlerin toplanması, raporlanması ve hizmetin sunulması.',
  '- **Amaç:** İşletmenin müşterilerinden alınan geri bildirimlerin toplanması ve raporlanması; İşletme mesai takibini kullanıyorsa çalışanlarının giriş ve çıkış saatlerinin kaydedilmesi ve raporlanması; hizmetin sunulması.' || E'\n' || '- **İlgili kişiler:** İşletmenin müşterileri ve mesai takibi kullanılıyorsa çalışanları.')
WHERE "key" = 'veri-isleyici-sozlesmesi'
  AND position('- **Amaç:** İşletmenin müşterilerinden alınan geri bildirimlerin toplanması, raporlanması ve hizmetin sunulması.' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- **Kapsam:** İşletmenin platforma yüklediği müşteri kimlik, iletişim, yorum ve teknik veriler.',
  '- **Kapsam (müşteriler):** İşletmenin platforma yüklediği müşteri kimlik, iletişim, yorum ve teknik veriler.' || E'\n' || '- **Kapsam (çalışanlar):** ad, soyad, görev ve personel numarası; İşletme eklediyse telefon numarası; giriş ve çıkış saatleri, planlanan mesai ve çalışma süresi; İşletmenin izinli ya da raporlu olarak işaretlediği günler; İşletmenin düzeltmeleri ve notları; giriş çıkış anında kapıya metre cinsinden uzaklık; telefonu tanımak için bırakılan rastgele çerez. Telefonun konumu yalnız o anda kapının konumuyla karşılaştırılır, koordinatları saklanmaz. Parmak izi, yüz ya da başka bir biyometrik veri işlenmez.')
WHERE "key" = 'veri-isleyici-sozlesmesi'
  AND position('- **Kapsam:** İşletmenin platforma yüklediği müşteri kimlik, iletişim, yorum ve teknik veriler.' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'KVKK Aydınlatma Metni m. 6''daki saklama süreleri çerçevesinde.',
  'KVKK Aydınlatma Metni m. 6''daki saklama süreleri çerçevesinde. Çalışanların mesai kayıtları, İşletme silene ya da hesabı kapanana kadar saklanır.')
WHERE "key" = 'veri-isleyici-sozlesmesi'
  AND position('KVKK Aydınlatma Metni m. 6''daki saklama süreleri çerçevesinde.' in "content") > 0
  AND position('KVKK Aydınlatma Metni m. 6''daki saklama süreleri çerçevesinde. Çalışanların mesai kayıtları, İşletme silene ya da hesabı kapanana kadar saklanır.' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- KVKK m. 10 kapsamında müşterilere aydınlatma yapmak,',
  '- KVKK m. 10 kapsamında müşterilere, mesai takibi kullanılıyorsa çalışanlara da aydınlatma yapmak (platformdaki hazır metin: [Personel Mesai Takibi Aydınlatma Metni](/mesai-aydinlatma)),')
WHERE "key" = 'veri-isleyici-sozlesmesi'
  AND position('- KVKK m. 10 kapsamında müşterilere aydınlatma yapmak,' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'The restaurant / business operator registered on the platform that collects feedback from its customers.',
  'The restaurant / business operator registered on the platform that collects feedback from its customers or uses the platform''s other modules.')
WHERE "key" = 'veri-isleyici-sozlesmesi'
  AND position('The restaurant / business operator registered on the platform that collects feedback from its customers.' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- **Purpose:** Collect, report and surface customer feedback for the Business.',
  '- **Purpose:** Collect, report and surface customer feedback for the Business; where the Business uses staff hours, record and report when its staff arrive and leave.' || E'\n' || '- **Data subjects:** The customers of the Business and, where staff hours is used, its staff.')
WHERE "key" = 'veri-isleyici-sozlesmesi'
  AND position('- **Purpose:** Collect, report and surface customer feedback for the Business.' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- **Scope:** Customer identity, contact, comment and technical data uploaded to the platform by the Business.',
  '- **Scope (customers):** Customer identity, contact, comment and technical data uploaded to the platform by the Business.' || E'\n' || '- **Scope (staff):** first and last name, job and staff number; phone number, if the Business added it; times of arrival and departure, planned hours and time worked; days the Business marked as a day off or sick leave; corrections and notes made by the Business; distance to the door in metres at check-in and check-out; a random cookie that recognises the phone. The position of the phone is compared with the location of the door only at that moment and its coordinates are not stored. No fingerprint, face or other biometric data is processed.')
WHERE "key" = 'veri-isleyici-sozlesmesi'
  AND position('- **Scope:** Customer identity, contact, comment and technical data uploaded to the platform by the Business.' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- **Duration:** During the active subscription and in line with the retention periods set out in Section 6 of the KVKK Privacy Notice.',
  '- **Duration:** During the active subscription and in line with the retention periods set out in Section 6 of the KVKK Privacy Notice. Staff hours records are kept until the Business deletes them or its account is closed.')
WHERE "key" = 'veri-isleyici-sozlesmesi'
  AND position('- **Duration:** During the active subscription and in line with the retention periods set out in Section 6 of the KVKK Privacy Notice.' in "content") > 0
  AND position('- **Duration:** During the active subscription and in line with the retention periods set out in Section 6 of the KVKK Privacy Notice. Staff hours records are kept until the Business deletes them or its account is closed.' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- Inform customers as required by KVKK Art. 10.',
  '- Inform customers and, where staff hours is used, staff as required by KVKK Art. 10 (ready text on the platform: [Staff Hours Privacy Notice](/mesai-aydinlatma)).')
WHERE "key" = 'veri-isleyici-sozlesmesi'
  AND position('- Inform customers as required by KVKK Art. 10.' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '**Müşteri formlarından:** verdiğiniz puan, opsiyonel yorum metni, isim ve iletişim (paylaşmayı seçtiyseniz).',
  '**Müşteri formlarından:** verdiğiniz puan, opsiyonel yorum metni, isim ve iletişim (paylaşmayı seçtiyseniz).' || E'\n' || '' || E'\n' || '**İş yeriniz mesai takibini kullanıyorsa:** iş yerinizin eklediği ad, görev, personel numarası ve isteğe bağlı telefon numarası; giriş ve çıkış saatleriniz; kapıya metre cinsinden uzaklığınız; telefonunuzu tanıyan rastgele bir çerez. Konumunuz saklanmaz, biyometrik veri alınmaz.')
WHERE "key" = 'gizlilik-politikasi'
  AND position('**Müşteri formlarından:** verdiğiniz puan, opsiyonel yorum metni, isim ve iletişim (paylaşmayı seçtiyseniz).' in "content") > 0
  AND position('**Müşteri formlarından:** verdiğiniz puan, opsiyonel yorum metni, isim ve iletişim (paylaşmayı seçtiyseniz).' || E'\n' || '' || E'\n' || '**İş yeriniz mesai takibini kullanıyorsa:** iş yerinizin eklediği ad, görev, personel numarası ve isteğe bağlı telefon numarası; giriş ve çıkış saatleriniz; kapıya metre cinsinden uzaklığınız; telefonunuzu tanıyan rastgele bir çerez. Konumunuz saklanmaz, biyometrik veri alınmaz.' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'İşletme, son müşteriye karşı KVKK m. 10 aydınlatma yükümlülüğünü kendi adına yerine getirir.',
  'İşletme, son müşteriye karşı KVKK m. 10 aydınlatma yükümlülüğünü kendi adına yerine getirir.' || E'\n' || '' || E'\n' || '**İşletmenin çalışanları (mesai takibi) için:** Veri sorumlusu çalışılan **işletmedir**; Buaze giriş çıkış kayıtlarını işletme adına veri işleyen sıfatıyla tutar. Ayrıntılar: [Personel Mesai Takibi Aydınlatma Metni](/mesai-aydinlatma).')
WHERE "key" = 'gizlilik-politikasi'
  AND position('İşletme, son müşteriye karşı KVKK m. 10 aydınlatma yükümlülüğünü kendi adına yerine getirir.' in "content") > 0
  AND position('İşletme, son müşteriye karşı KVKK m. 10 aydınlatma yükümlülüğünü kendi adına yerine getirir.' || E'\n' || '' || E'\n' || '**İşletmenin çalışanları (mesai takibi) için:** Veri sorumlusu çalışılan **işletmedir**; Buaze giriş çıkış kayıtlarını işletme adına veri işleyen sıfatıyla tutar. Ayrıntılar: [Personel Mesai Takibi Aydınlatma Metni](/mesai-aydinlatma).' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '**From customer feedback forms:** rating, optional comment text, name and contact (if you choose to share).',
  '**From customer feedback forms:** rating, optional comment text, name and contact (if you choose to share).' || E'\n' || '' || E'\n' || '**If your workplace uses staff hours:** the name, job, staff number and optional phone number your workplace added; the times you arrive and leave; your distance to the door in metres; a random cookie that recognises your phone. Your location is not stored and no biometric data is taken.')
WHERE "key" = 'gizlilik-politikasi'
  AND position('**From customer feedback forms:** rating, optional comment text, name and contact (if you choose to share).' in "content") > 0
  AND position('**From customer feedback forms:** rating, optional comment text, name and contact (if you choose to share).' || E'\n' || '' || E'\n' || '**If your workplace uses staff hours:** the name, job, staff number and optional phone number your workplace added; the times you arrive and leave; your distance to the door in metres; a random cookie that recognises your phone. Your location is not stored and no biometric data is taken.' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'The controller is responsible for fulfilling the GDPR Art. 13/14 information obligation toward end-customers in its own name.',
  'The controller is responsible for fulfilling the GDPR Art. 13/14 information obligation toward end-customers in its own name.' || E'\n' || '' || E'\n' || '**For the staff of a business (staff hours):** the **business they work for is the controller**; Buaze keeps the records of arrivals and departures on its behalf, in the role of **processor**. Details: [Staff Hours Privacy Notice](/mesai-aydinlatma).')
WHERE "key" = 'gizlilik-politikasi'
  AND position('The controller is responsible for fulfilling the GDPR Art. 13/14 information obligation toward end-customers in its own name.' in "content") > 0
  AND position('The controller is responsible for fulfilling the GDPR Art. 13/14 information obligation toward end-customers in its own name.' || E'\n' || '' || E'\n' || '**For the staff of a business (staff hours):** the **business they work for is the controller**; Buaze keeps the records of arrivals and departures on its behalf, in the role of **processor**. Details: [Staff Hours Privacy Notice](/mesai-aydinlatma).' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- Pazarlama verisi (ayrıca açık rıza ile): iletişim tercihleri, kampanya etkileşim verileri',
  '- Pazarlama verisi (ayrıca açık rıza ile): iletişim tercihleri, kampanya etkileşim verileri' || E'\n' || '' || E'\n' || 'Bir iş yerinin mesai takibinde tutulan çalışan kayıtlarının veri sorumlusu o iş yeridir; Buaze bu kayıtlarda veri işleyendir. Hangi verilerin işlendiği [Personel Mesai Takibi Aydınlatma Metni](/mesai-aydinlatma) içinde açıklanır.')
WHERE "key" = 'kvkk-aydinlatma'
  AND position('- Pazarlama verisi (ayrıca açık rıza ile): iletişim tercihleri, kampanya etkileşim verileri' in "content") > 0
  AND position('- Pazarlama verisi (ayrıca açık rıza ile): iletişim tercihleri, kampanya etkileşim verileri' || E'\n' || '' || E'\n' || 'Bir iş yerinin mesai takibinde tutulan çalışan kayıtlarının veri sorumlusu o iş yeridir; Buaze bu kayıtlarda veri işleyendir. Hangi verilerin işlendiği [Personel Mesai Takibi Aydınlatma Metni](/mesai-aydinlatma) içinde açıklanır.' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- Marketing data (subject to separate explicit consent): communication preferences, campaign interactions',
  '- Marketing data (subject to separate explicit consent): communication preferences, campaign interactions' || E'\n' || '' || E'\n' || 'For staff records kept with staff hours, the workplace is the data controller and Buaze is its data processor. The data processed is described in the [Staff Hours Privacy Notice](/mesai-aydinlatma).')
WHERE "key" = 'kvkk-aydinlatma'
  AND position('- Marketing data (subject to separate explicit consent): communication preferences, campaign interactions' in "content") > 0
  AND position('- Marketing data (subject to separate explicit consent): communication preferences, campaign interactions' || E'\n' || '' || E'\n' || 'For staff records kept with staff hours, the workplace is the data controller and Buaze is its data processor. The data processed is described in the [Staff Hours Privacy Notice](/mesai-aydinlatma).' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- Çerez tercih kaydı — onayınızın hatırlanması için.',
  '- Çerez tercih kaydı — onayınızın hatırlanması için.' || E'\n' || '- Personel telefonu (''bzm_'' ve işletmenin sayfa adı) — iş yeriniz mesai takibini kullanıyorsa, kapıdaki kodu okutan çalışanın telefonunu tanır. Rastgele bir değerdir, yalnız o işletmenin mesai sayfalarına gönderilir ve sayfadaki betikler onu okuyamaz.' || E'\n' || '- Mesai tableti (''bzt_'' ve işletmenin sayfa adı) — kapıya konan tabletin giriş kodunu göstermesini sağlar. Yalnız o tabletin sayfasına gönderilir ve sayfadaki betikler onu okuyamaz.')
WHERE "key" = 'cerez-politikasi'
  AND position('- Çerez tercih kaydı — onayınızın hatırlanması için.' in "content") > 0
  AND position('- Çerez tercih kaydı — onayınızın hatırlanması için.' || E'\n' || '- Personel telefonu (''bzm_'' ve işletmenin sayfa adı) — iş yeriniz mesai takibini kullanıyorsa, kapıdaki kodu okutan çalışanın telefonunu tanır. Rastgele bir değerdir, yalnız o işletmenin mesai sayfalarına gönderilir ve sayfadaki betikler onu okuyamaz.' || E'\n' || '- Mesai tableti (''bzt_'' ve işletmenin sayfa adı) — kapıya konan tabletin giriş kodunu göstermesini sağlar. Yalnız o tabletin sayfasına gönderilir ve sayfadaki betikler onu okuyamaz.' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- Kalıcı çerezler: en fazla 12 ay (kullanım profiline göre kısalabilir).',
  '- Kalıcı çerezler: en fazla 12 ay (kullanım profiline göre kısalabilir).' || E'\n' || '- Personel telefonu çerezi: numara yazıldıktan sonra en fazla 400 gün; çalışan “Bu telefonda beni unut” dediğinde hemen silinir.' || E'\n' || '- Mesai tableti çerezi: tabletin son kullanımından sonra en fazla 400 gün.')
WHERE "key" = 'cerez-politikasi'
  AND position('- Kalıcı çerezler: en fazla 12 ay (kullanım profiline göre kısalabilir).' in "content") > 0
  AND position('- Kalıcı çerezler: en fazla 12 ay (kullanım profiline göre kısalabilir).' || E'\n' || '- Personel telefonu çerezi: numara yazıldıktan sonra en fazla 400 gün; çalışan “Bu telefonda beni unut” dediğinde hemen silinir.' || E'\n' || '- Mesai tableti çerezi: tabletin son kullanımından sonra en fazla 400 gün.' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- Cookie preference record — remembers your consent.',
  '- Cookie preference record — remembers your consent.' || E'\n' || '- Staff phone (''bzm_'' and the page name of the business) — if your workplace uses staff hours, it recognises the phone of a staff member who scans the code at the door. It is a random value, sent only to the staff pages of that business, and scripts on the page cannot read it.' || E'\n' || '- Door tablet (''bzt_'' and the page name of the business) — lets the tablet at the door show the check-in code. It is sent only to that tablet''s page, and scripts on the page cannot read it.')
WHERE "key" = 'cerez-politikasi'
  AND position('- Cookie preference record — remembers your consent.' in "content") > 0
  AND position('- Cookie preference record — remembers your consent.' || E'\n' || '- Staff phone (''bzm_'' and the page name of the business) — if your workplace uses staff hours, it recognises the phone of a staff member who scans the code at the door. It is a random value, sent only to the staff pages of that business, and scripts on the page cannot read it.' || E'\n' || '- Door tablet (''bzt_'' and the page name of the business) — lets the tablet at the door show the check-in code. It is sent only to that tablet''s page, and scripts on the page cannot read it.' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- Persistent cookies: up to 12 months (may be shorter depending on usage).',
  '- Persistent cookies: up to 12 months (may be shorter depending on usage).' || E'\n' || '- Staff phone cookie: up to 400 days after the number was typed; deleted at once when the staff member chooses “Forget me on this phone”.' || E'\n' || '- Door tablet cookie: up to 400 days after the tablet was last used.')
WHERE "key" = 'cerez-politikasi'
  AND position('- Persistent cookies: up to 12 months (may be shorter depending on usage).' in "content") > 0
  AND position('- Persistent cookies: up to 12 months (may be shorter depending on usage).' || E'\n' || '- Staff phone cookie: up to 400 days after the number was typed; deleted at once when the staff member chooses “Forget me on this phone”.' || E'\n' || '- Door tablet cookie: up to 400 days after the tablet was last used.' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- Ücretli modüller, ek işletmeler ve ücretli paketler seçilen döneme göre (aylık ya da yıllık), her dönem için ayrı ödenir.',
  '- Ücretli modüller, ek işletmeler ve ücretli paketler seçilen döneme göre (aylık ya da yıllık), her dönem için ayrı ödenir.' || E'\n' || '- Mesai takibi ayrı satılmaz: deneme süresince açıktır, ücretli her üyeliğe dahildir, ücretsiz Genel pakette kapalıdır. Kapandığında kayıtlar silinmez; Müşteri kayıtlarını indirebilir.')
WHERE "key" = 'kullanim-sozlesmesi'
  AND position('- Ücretli modüller, ek işletmeler ve ücretli paketler seçilen döneme göre (aylık ya da yıllık), her dönem için ayrı ödenir.' in "content") > 0
  AND position('- Ücretli modüller, ek işletmeler ve ücretli paketler seçilen döneme göre (aylık ya da yıllık), her dönem için ayrı ödenir.' || E'\n' || '- Mesai takibi ayrı satılmaz: deneme süresince açıktır, ücretli her üyeliğe dahildir, ücretsiz Genel pakette kapalıdır. Kapandığında kayıtlar silinmez; Müşteri kayıtlarını indirebilir.' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- Paid modules, extra businesses and paid plans are paid for the chosen period (monthly or yearly), separately for each period.',
  '- Paid modules, extra businesses and paid plans are paid for the chosen period (monthly or yearly), separately for each period.' || E'\n' || '- Staff hours is not sold separately: it is on during the trial, included in every paid membership and off on the free General plan. When it turns off, records are not deleted and the Customer can download them.')
WHERE "key" = 'kullanim-sozlesmesi'
  AND position('- Paid modules, extra businesses and paid plans are paid for the chosen period (monthly or yearly), separately for each period.' in "content") > 0
  AND position('- Paid modules, extra businesses and paid plans are paid for the chosen period (monthly or yearly), separately for each period.' || E'\n' || '- Staff hours is not sold separately: it is on during the trial, included in every paid membership and off on the free General plan. When it turns off, records are not deleted and the Customer can download them.' in "content") = 0;
