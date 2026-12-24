-- Staff panel (CLAUDE.md §69): published legal documents now name what the
-- panel of a staff member keeps: an e-mail address, a password hash, signed-in
-- phones, requests, and its cookies. Only text that still matches the old
-- sentence is replaced; admin edits stay. The same sentences are in
-- src/lib/legal/templates (tests/legal-staff-hours.test.ts).

UPDATE "legal_documents"
SET "content" = replace("content",
  '- **İletişim:** (İşletme eklediyse) cep telefonu numaranız',
  '- **İletişim:** (İşletme eklediyse) cep telefonu numaranız; İşletmenin ya da sizin eklediğiniz e-posta adresiniz')
WHERE "key" = 'mesai-aydinlatma'
  AND position('- **İletişim:** (İşletme eklediyse) cep telefonu numaranız' in "content") > 0
  AND position('- **İletişim:** (İşletme eklediyse) cep telefonu numaranız; İşletmenin ya da sizin eklediğiniz e-posta adresiniz' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'yöneticinin düzelttiği saatler ve yazdığı not',
  'yöneticinin düzelttiği saatler, bu saatlerin ilk okutulan hali ve yazdığı not')
WHERE "key" = 'mesai-aydinlatma'
  AND position('yöneticinin düzelttiği saatler ve yazdığı not' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'bir yönetici sizi listeye eklediğinde ya da saatinizi, izinli gününüzü veya bilgilerinizi değiştirdiğinde ya da sildiğinde',
  'bir yönetici sizi listeye eklediğinde, isteğinizi yanıtladığında, panel girişinizi açtığında ya da kapattığında, saatinizi, izinli gününüzü veya bilgilerinizi değiştirdiğinde ya da sildiğinde')
WHERE "key" = 'mesai-aydinlatma'
  AND position('bir yönetici sizi listeye eklediğinde ya da saatinizi, izinli gününüzü veya bilgilerinizi değiştirdiğinde ya da sildiğinde' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- **Telefon:** sizi bir sonraki okutmada tanımak için telefonunuza bırakılan rastgele bir çerez; yeni bir telefondan okutup okutmadığınız ve aynı telefonun aynı gün iki kişi için kullanılıp kullanılmadığı',
  '- **Telefon:** sizi bir sonraki okutmada tanımak ve panelinizi açık tutmak için telefonunuza bırakılan rastgele çerezler; yeni bir telefondan okutup okutmadığınız ve aynı telefonun aynı gün iki kişi için kullanılıp kullanılmadığı' || E'\n' || '- **Personel paneli (kullanıyorsanız):** davetin gönderildiği ve panelin ilk açıldığı zaman; şifrenizin geri çevrilemeyen özeti; girişi açık telefonların türü (örneğin "iPhone, Safari"), giriş ve son kullanım zamanı; izin, rapor ve saat düzeltme istekleriniz, yazdığınız not ve yöneticinizin yanıtı')
WHERE "key" = 'mesai-aydinlatma'
  AND position('- **Telefon:** sizi bir sonraki okutmada tanımak için telefonunuza bırakılan rastgele bir çerez; yeni bir telefondan okutup okutmadığınız ve aynı telefonun aynı gün iki kişi için kullanılıp kullanılmadığı' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '| Girişlerin işletmede ve kişinin kendisi tarafından yapıldığının kontrol edilmesi | İşletmenin meşru menfaati (m. 5/2-f) |',
  '| Girişlerin işletmede ve kişinin kendisi tarafından yapıldığının kontrol edilmesi | İşletmenin meşru menfaati (m. 5/2-f) |' || E'\n' || '| Kendi vardiyanızı ve kayıtlarınızı görmeniz, izin, rapor ve düzeltme isteği göndermeniz (personel paneli) | İş sözleşmesinin ifası (m. 5/2-c), İşletmenin meşru menfaati (m. 5/2-f); rapor bildirimleri için istihdam alanındaki hukuki yükümlülükler (m. 6/3) |')
WHERE "key" = 'mesai-aydinlatma'
  AND position('| Girişlerin işletmede ve kişinin kendisi tarafından yapıldığının kontrol edilmesi | İşletmenin meşru menfaati (m. 5/2-f) |' in "content") > 0
  AND position('| Girişlerin işletmede ve kişinin kendisi tarafından yapıldığının kontrol edilmesi | İşletmenin meşru menfaati (m. 5/2-f) |' || E'\n' || '| Kendi vardiyanızı ve kayıtlarınızı görmeniz, izin, rapor ve düzeltme isteği göndermeniz (personel paneli) | İş sözleşmesinin ifası (m. 5/2-c), İşletmenin meşru menfaati (m. 5/2-f); rapor bildirimleri için istihdam alanındaki hukuki yükümlülükler (m. 6/3) |' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'kapıdaki ekrana personel numaranızı yazdığınızda ya da yöneticiniz panelden saat eklediğinde',
  'kapıdaki ekrana personel numaranızı yazdığınızda, personel panelinizi kullandığınızda ya da yöneticiniz kendi panelinden saat eklediğinde')
WHERE "key" = 'mesai-aydinlatma'
  AND position('kapıdaki ekrana personel numaranızı yazdığınızda ya da yöneticiniz panelden saat eklediğinde' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'İşletmenin haftalık mesai raporu, e-posta hizmeti sağlayıcısı Resend (ABD) üzerinden gönderilir.',
  'İşletmenin haftalık mesai raporu, size gönderilen panel daveti ve şifre bağlantısı ile isteklerle ilgili bildirimler, e-posta hizmeti sağlayıcısı Resend (ABD) üzerinden gönderilir.')
WHERE "key" = 'mesai-aydinlatma'
  AND position('İşletmenin haftalık mesai raporu, e-posta hizmeti sağlayıcısı Resend (ABD) üzerinden gönderilir.' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'İşletme sizi personel listesinden sildiğinde bütün kayıtlarınızla birlikte etkinlik günlüğündeki adınız ve saatleriniz de silinir.',
  'İşten ayrıldığınız kaydedildiğinde paneliniz kapanır. İşletme sizi personel listesinden sildiğinde bütün kayıtlarınız, istekleriniz ve panel girişinizle birlikte etkinlik günlüğündeki adınız ve saatleriniz de silinir.')
WHERE "key" = 'mesai-aydinlatma'
  AND position('İşletme sizi personel listesinden sildiğinde bütün kayıtlarınızla birlikte etkinlik günlüğündeki adınız ve saatleriniz de silinir.' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'Bu haftaki giriş çıkış kayıtlarınızı telefonunuzdan görebilir, daha eskilerini İşletmeden isteyebilirsiniz.',
  'Personel panelinizde bütün giriş çıkış kayıtlarınızı görebilir ve yanlış bir saatin düzeltilmesini isteyebilirsiniz. Paneliniz yoksa bu haftaki kayıtlarınızı kapıdaki kodu okutunca görebilir, daha eskilerini İşletmeden isteyebilirsiniz.')
WHERE "key" = 'mesai-aydinlatma'
  AND position('Bu haftaki giriş çıkış kayıtlarınızı telefonunuzdan görebilir, daha eskilerini İşletmeden isteyebilirsiniz.' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- **Contact:** your mobile number, if the Business added it',
  '- **Contact:** your mobile number, if the Business added it; the e-mail address that you or the Business added')
WHERE "key" = 'mesai-aydinlatma'
  AND position('- **Contact:** your mobile number, if the Business added it' in "content") > 0
  AND position('- **Contact:** your mobile number, if the Business added it; the e-mail address that you or the Business added' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'times corrected by a manager and their note',
  'times corrected by a manager, what those times were when first scanned, and their note')
WHERE "key" = 'mesai-aydinlatma'
  AND position('times corrected by a manager and their note' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'when a manager adds you to the list or changes or deletes your times, days off or details,',
  'when a manager adds you to the list, answers your request, opens or closes your panel, or changes or deletes your times, days off or details,')
WHERE "key" = 'mesai-aydinlatma'
  AND position('when a manager adds you to the list or changes or deletes your times, days off or details,' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- **Phone:** a random cookie left on your phone so that it is recognised at the next scan; whether you scanned with a new phone and whether one phone was used for two people on the same day',
  '- **Phone:** random cookies left on your phone so that it is recognised at the next scan and your panel stays open; whether you scanned with a new phone and whether one phone was used for two people on the same day' || E'\n' || '- **Staff panel (if you use it):** when you were invited and when the panel was first opened; an irreversible hash of your password; the kind of each phone that is signed in (for example "iPhone, Safari"), when it signed in and was last used; your requests for time off, sick leave and corrected times, your note and the answer of your manager')
WHERE "key" = 'mesai-aydinlatma'
  AND position('- **Phone:** a random cookie left on your phone so that it is recognised at the next scan; whether you scanned with a new phone and whether one phone was used for two people on the same day' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '| Checking that a person checks in at the business and by themselves | Legitimate interest of the Business (Art. 5/2-f) |',
  '| Checking that a person checks in at the business and by themselves | Legitimate interest of the Business (Art. 5/2-f) |' || E'\n' || '| Showing you your own shifts and records and taking your requests for time off, sick leave and corrections (staff panel) | Performance of the employment contract (Art. 5/2-c), legitimate interest of the Business (Art. 5/2-f); for sick leave, legal obligations in the field of employment (Art. 6/3) |')
WHERE "key" = 'mesai-aydinlatma'
  AND position('| Checking that a person checks in at the business and by themselves | Legitimate interest of the Business (Art. 5/2-f) |' in "content") > 0
  AND position('| Checking that a person checks in at the business and by themselves | Legitimate interest of the Business (Art. 5/2-f) |' || E'\n' || '| Showing you your own shifts and records and taking your requests for time off, sick leave and corrections (staff panel) | Performance of the employment contract (Art. 5/2-c), legitimate interest of the Business (Art. 5/2-f); for sick leave, legal obligations in the field of employment (Art. 6/3) |' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'type your staff number on the screen at the door, or when a manager adds a time in the panel.',
  'type your staff number on the screen at the door, use your staff panel, or when a manager adds a time in theirs.')
WHERE "key" = 'mesai-aydinlatma'
  AND position('type your staff number on the screen at the door, or when a manager adds a time in the panel.' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'The weekly staff hours report of the Business is sent through the e-mail provider Resend (USA).',
  'The weekly staff hours report of the Business, the invitation and password links sent to you and the notices about requests are sent through the e-mail provider Resend (USA).')
WHERE "key" = 'mesai-aydinlatma'
  AND position('The weekly staff hours report of the Business is sent through the e-mail provider Resend (USA).' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'When the Business deletes you from its staff list, all your records go, and with them your name and times in the activity log.',
  'Your panel closes when the Business records that you have left. When the Business deletes you from its staff list, all your records, requests and your access to the panel go, and with them your name and times in the activity log.')
WHERE "key" = 'mesai-aydinlatma'
  AND position('When the Business deletes you from its staff list, all your records go, and with them your name and times in the activity log.' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'You can see this week''s arrival and departure records on your phone and ask the Business for older ones.',
  'In your staff panel you can see all your arrival and departure records and ask for a wrong time to be corrected. Without a panel you see this week''s records when you scan the code at the door and can ask the Business for older ones.')
WHERE "key" = 'mesai-aydinlatma'
  AND position('You can see this week''s arrival and departure records on your phone and ask the Business for older ones.' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'İşletme eklediyse telefon numarası; giriş ve çıkış saatleri,',
  'İşletme eklediyse telefon numarası ve e-posta adresi; giriş ve çıkış saatleri,')
WHERE "key" = 'veri-isleyici-sozlesmesi'
  AND position('İşletme eklediyse telefon numarası; giriş ve çıkış saatleri,' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'telefonu tanımak için bırakılan rastgele çerez.',
  'telefonu tanımak için bırakılan rastgele çerez; çalışan kendi panelini kullanıyorsa şifresinin geri çevrilemeyen özeti, girişi açık telefonlarının türü ve son kullanım zamanı, izin, rapor ve saat düzeltme istekleri.')
WHERE "key" = 'veri-isleyici-sozlesmesi'
  AND position('telefonu tanımak için bırakılan rastgele çerez.' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'phone number, if the Business added it; times of arrival and departure,',
  'phone number and e-mail address, if the Business added them; times of arrival and departure,')
WHERE "key" = 'veri-isleyici-sozlesmesi'
  AND position('phone number, if the Business added it; times of arrival and departure,' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'a random cookie that recognises the phone.',
  'a random cookie that recognises the phone; where a staff member uses their own panel, an irreversible hash of their password, the kind of phones that are signed in and when they were last used, and requests for time off, sick leave and corrected times.')
WHERE "key" = 'veri-isleyici-sozlesmesi'
  AND position('a random cookie that recognises the phone.' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'iş yerinizin eklediği ad, görev, personel numarası ve isteğe bağlı telefon numarası; giriş ve çıkış saatleriniz; kapıya metre cinsinden uzaklığınız; telefonunuzu tanıyan rastgele bir çerez.',
  'iş yerinizin eklediği ad, görev, personel numarası ve isteğe bağlı telefon numarası ile e-posta adresi; giriş ve çıkış saatleriniz; kapıya metre cinsinden uzaklığınız; telefonunuzu tanıyan rastgele bir çerez; personel panelinizi kullanıyorsanız istekleriniz ve girişi açık telefonlarınız.')
WHERE "key" = 'gizlilik-politikasi'
  AND position('iş yerinizin eklediği ad, görev, personel numarası ve isteğe bağlı telefon numarası; giriş ve çıkış saatleriniz; kapıya metre cinsinden uzaklığınız; telefonunuzu tanıyan rastgele bir çerez.' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'the name, job, staff number and optional phone number your workplace added; the times you arrive and leave; your distance to the door in metres; a random cookie that recognises your phone.',
  'the name, job, staff number and optional phone number and e-mail address your workplace added; the times you arrive and leave; your distance to the door in metres; a random cookie that recognises your phone; if you use your staff panel, your requests and the phones that are signed in.')
WHERE "key" = 'gizlilik-politikasi'
  AND position('the name, job, staff number and optional phone number your workplace added; the times you arrive and leave; your distance to the door in metres; a random cookie that recognises your phone.' in "content") > 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'Rastgele bir değerdir, yalnız o işletmenin mesai sayfalarına gönderilir ve sayfadaki betikler onu okuyamaz.',
  'Rastgele bir değerdir, yalnız o işletmenin mesai sayfalarına gönderilir ve sayfadaki betikler onu okuyamaz.' || E'\n' || '- Personel paneli (''buaze_staff'', ''buaze_staff_lang'') — personel paneline giren çalışanın oturumunu ve seçtiği dili tutar. Yalnız personel paneline gönderilir.')
WHERE "key" = 'cerez-politikasi'
  AND position('Rastgele bir değerdir, yalnız o işletmenin mesai sayfalarına gönderilir ve sayfadaki betikler onu okuyamaz.' in "content") > 0
  AND position('Rastgele bir değerdir, yalnız o işletmenin mesai sayfalarına gönderilir ve sayfadaki betikler onu okuyamaz.' || E'\n' || '- Personel paneli (''buaze_staff'', ''buaze_staff_lang'') — personel paneline giren çalışanın oturumunu ve seçtiği dili tutar. Yalnız personel paneline gönderilir.' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- Personel telefonu çerezi: numara yazıldıktan sonra en fazla 400 gün; çalışan “Bu telefonda beni unut” dediğinde hemen silinir.',
  '- Personel telefonu çerezi: numara yazıldıktan sonra en fazla 400 gün; çalışan “Bu telefonda beni unut” dediğinde hemen silinir.' || E'\n' || '- Personel paneli çerezleri: son kullanımdan sonra en fazla 400 gün; oturum çerezi çıkış yapıldığında hemen silinir.')
WHERE "key" = 'cerez-politikasi'
  AND position('- Personel telefonu çerezi: numara yazıldıktan sonra en fazla 400 gün; çalışan “Bu telefonda beni unut” dediğinde hemen silinir.' in "content") > 0
  AND position('- Personel telefonu çerezi: numara yazıldıktan sonra en fazla 400 gün; çalışan “Bu telefonda beni unut” dediğinde hemen silinir.' || E'\n' || '- Personel paneli çerezleri: son kullanımdan sonra en fazla 400 gün; oturum çerezi çıkış yapıldığında hemen silinir.' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  'It is a random value, sent only to the staff pages of that business, and scripts on the page cannot read it.',
  'It is a random value, sent only to the staff pages of that business, and scripts on the page cannot read it.' || E'\n' || '- Staff panel (''buaze_staff'', ''buaze_staff_lang'') — keeps a staff member signed in to the staff panel and remembers the language they chose. Sent only to the staff panel.')
WHERE "key" = 'cerez-politikasi'
  AND position('It is a random value, sent only to the staff pages of that business, and scripts on the page cannot read it.' in "content") > 0
  AND position('It is a random value, sent only to the staff pages of that business, and scripts on the page cannot read it.' || E'\n' || '- Staff panel (''buaze_staff'', ''buaze_staff_lang'') — keeps a staff member signed in to the staff panel and remembers the language they chose. Sent only to the staff panel.' in "content") = 0;

UPDATE "legal_documents"
SET "content" = replace("content",
  '- Staff phone cookie: up to 400 days after the number was typed; deleted at once when the staff member chooses “Forget me on this phone”.',
  '- Staff phone cookie: up to 400 days after the number was typed; deleted at once when the staff member chooses “Forget me on this phone”.' || E'\n' || '- Staff panel cookies: up to 400 days after the last use; the sign-in cookie is deleted at once when the person signs out.')
WHERE "key" = 'cerez-politikasi'
  AND position('- Staff phone cookie: up to 400 days after the number was typed; deleted at once when the staff member chooses “Forget me on this phone”.' in "content") > 0
  AND position('- Staff phone cookie: up to 400 days after the number was typed; deleted at once when the staff member chooses “Forget me on this phone”.' || E'\n' || '- Staff panel cookies: up to 400 days after the last use; the sign-in cookie is deleted at once when the person signs out.' in "content") = 0;
