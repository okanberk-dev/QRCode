/**
 * Staff hours privacy notice (CLAUDE.md §68).
 *
 * The employer (the business) is the DATA CONTROLLER of its staff's records;
 * {{COMPANY_NAME}} (Buaze) provides the software and is its DATA PROCESSOR.
 * Every staff member can open the notice with their business's details at
 * /mesai/<slug>/aydinlatma; the general page fills {{ISLETME_*}} with a
 * neutral phrase (src/lib/legal/loyalty-legal.ts).
 *
 * Only what the product really records is listed here: a change to
 * src/lib/attendance-server.ts that stores something new changes this text too.
 */
import { HOSTING } from '../subprocessors';

export const MESAI_AYDINLATMA_TR = {
  title: 'Personel Mesai Takibi Aydınlatma Metni',
  description:
    '{{ISLETME_ADI}} çalışanlarının giriş çıkış kayıtlarının 6698 sayılı KVKK m. 10 uyarınca nasıl işlendiğine ilişkin bilgilendirme.',
  effectiveLabel: 'Yürürlük tarihi',
  content: `## 1. Veri sorumlusu

Giriş çıkış kayıtlarınız, veri sorumlusu sıfatıyla **{{ISLETME_ADI}}** ("İşletme") tarafından işlenir.

- Adres: {{ISLETME_ADRESI}}
- İletişim: {{ISLETME_ILETISIM}}

Mesai takibinin yazılımı, İşletme adına veri işleyen sıfatıyla {{COMPANY_NAME}} ("Buaze") tarafından sağlanır.

## 2. İşlenen kişisel veriler

- **Kimlik:** ad, soyad, görev ve personel numaranız
- **İletişim:** (İşletme eklediyse) cep telefonu numaranız
- **Çalışma kaydı:** işe başladığınız ve ayrıldığınız gün, giriş ve çıkış saatleri, planlanan mesai, çalışma süresi, geç kalma ve erken çıkış, izinli ya da raporlu olduğunuz günler, yöneticinin düzelttiği saatler ve yazdığı not
- **Değişiklik kaydı:** bir yönetici sizi listeye eklediğinde ya da saatinizi, izinli gününüzü veya bilgilerinizi değiştirdiğinde ya da sildiğinde, İşletme hesabının etkinlik günlüğüne değişikliği kimin ne zaman yaptığı, adınız, ilgili gün ve önceki ve yeni saatler yazılır
- **Telefon:** sizi bir sonraki okutmada tanımak için telefonunuza bırakılan rastgele bir çerez; yeni bir telefondan okutup okutmadığınız ve aynı telefonun aynı gün iki kişi için kullanılıp kullanılmadığı
- **Uzaklık:** İşletme konum kontrolü kullanıyorsa, giriş ya da çıkış anında telefonunuzun kapıya metre cinsinden uzaklığı

**Parmak izi, yüz ya da başka bir biyometrik veri alınmaz.** Konumunuz izlenmez: yalnız "Giriş yap" ya da "Çıkış yap" düğmesine dokunduğunuzda bir kez okunur, kapının konumuyla karşılaştırılır ve kaydedilmez; yalnız aradaki uzaklık yazılır.

## 3. İşleme amaçları ve hukuki sebepler

| Amaç | Hukuki sebep |
|---|---|
| Çalışma sürelerinin belgelenmesi, ücret ve fazla çalışmanın hesaplanması | Kanunlarda öngörülmesi ve hukuki yükümlülük (KVKK m. 5/2-a ve ç; 4857 sayılı İş Kanunu ve ilgili yönetmelikler), iş sözleşmesinin ifası (m. 5/2-c) |
| İzinli ve raporlu günlerin mesaiden ayrılması | İş sözleşmesinin ifası (m. 5/2-c); raporlu günler için istihdam alanındaki hukuki yükümlülükler (m. 6/3) |
| Girişlerin işletmede ve kişinin kendisi tarafından yapıldığının kontrol edilmesi | İşletmenin meşru menfaati (m. 5/2-f) |

## 4. Toplama yöntemi

Kayıtlar, kapıdaki QR kodu telefonunuzla okuttuğunuzda ya da telefonunuzu kapıdaki NFC etiketine yaklaştırdığınızda, kapıdaki ekrana personel numaranızı yazdığınızda ya da yöneticiniz panelden saat eklediğinde elektronik ortamda oluşur.

## 5. Aktarım

- Kayıtlar, yazılım hizmeti için veri işleyen sıfatıyla Buaze'ye aktarılır. Buaze'nin kullandığı sunucuda saklanır: ${HOSTING.provider}, ${HOSTING.region.tr}. İşletmenin haftalık mesai raporu, e-posta hizmeti sağlayıcısı Resend (ABD) üzerinden gönderilir. Kayıtlar yapay zekâ hizmetlerine gönderilmez. Yurt dışına aktarım KVKK m. 9'daki güvencelere uygun yapılır.
- İşletme, kayıtları muhasebe ve bordro hizmeti aldığı kişilerle, kanunen yetkili kurumlarla ve iş uyuşmazlığında yargı mercileriyle paylaşabilir.
- Kayıtlarınız başka işletmelerle paylaşılmaz ve satılmaz.

## 6. Saklama süresi

Kayıtlar iş ilişkisi boyunca ve sonrasında, iş hukukundan doğan alacaklar için öngörülen zamanaşımı süresince (kural olarak 5 yıl) saklanabilir. İşletme kayıtları daha önce de silebilir. İşletme sizi personel listesinden sildiğinde bütün kayıtlarınızla birlikte etkinlik günlüğündeki adınız ve saatleriniz de silinir.

## 7. Haklarınız (KVKK m. 11)

Bu haftaki giriş çıkış kayıtlarınızı telefonunuzdan görebilir, daha eskilerini İşletmeden isteyebilirsiniz. Kişisel verilerinizin işlenip işlenmediğini öğrenme, bilgi talep etme, aktarıldığı üçüncü kişileri bilme, eksik veya yanlış kayıtların düzeltilmesini, silinmesini veya yok edilmesini isteme, münhasıran otomatik sistemlerle analiz sonucu aleyhinize bir sonuç çıkmasına itiraz etme ve kanuna aykırı işleme nedeniyle uğradığınız zararın giderilmesini talep etme haklarına sahipsiniz.

Başvurularınızı İşletmeye ({{ISLETME_ILETISIM}}) iletebilirsiniz. Başvurular en geç 30 gün içinde ücretsiz sonuçlandırılır.`,
};

export const MESAI_AYDINLATMA_EN = {
  title: 'Staff Hours Privacy Notice',
  description: 'How {{ISLETME_ADI}} processes the times its staff arrive and leave (KVKK Art. 10).',
  effectiveLabel: 'Effective date',
  content: `## 1. Data controller

Your arrival and departure records are processed by **{{ISLETME_ADI}}** (the "Business") as data controller. Address: {{ISLETME_ADRESI}}. Contact: {{ISLETME_ILETISIM}}. The software is provided by {{COMPANY_NAME}} ("Buaze") as data processor on behalf of the Business.

## 2. Data processed

- **Identity:** your first and last name, job and staff number
- **Contact:** your mobile number, if the Business added it
- **Work records:** your first and last day at the Business, the times you arrive and leave, planned hours, time worked, late arrivals and early departures, days off and sick days, times corrected by a manager and their note
- **Changes:** when a manager adds you to the list or changes or deletes your times, days off or details, the activity log of the Business's account notes who did it and when, your name, the day, and the old and new times
- **Phone:** a random cookie left on your phone so that it is recognised at the next scan; whether you scanned with a new phone and whether one phone was used for two people on the same day
- **Distance:** if the Business uses the location check, how many metres your phone was from the door when you checked in or out

**No fingerprint, face or other biometric data is taken.** Your location is not tracked: it is read once, only when you tap "Check in" or "Check out", compared with the location of the door and not stored; only the distance between them is noted.

## 3. Purposes and legal grounds

| Purpose | Legal ground |
|---|---|
| Documenting working time, calculating pay and overtime | Provided for by law and legal obligation (KVKK Art. 5/2-a and ç; Labour Act no. 4857 and its regulations), performance of the employment contract (Art. 5/2-c) |
| Separating days off and sick days from working time | Performance of the employment contract (Art. 5/2-c); for sick days, legal obligations in the field of employment (Art. 6/3) |
| Checking that a person checks in at the business and by themselves | Legitimate interest of the Business (Art. 5/2-f) |

## 4. How it is collected

A record is made electronically when you scan the QR code at the door with your phone or hold your phone to the NFC tag at the door, type your staff number on the screen at the door, or when a manager adds a time in the panel.

## 5. Transfers

- Records are transferred to Buaze as processor and kept on the server it uses: ${HOSTING.provider}, ${HOSTING.region.en}. The weekly staff hours report of the Business is sent through the e-mail provider Resend (USA). Records are not sent to artificial intelligence services. Transfers abroad follow the safeguards of KVKK Art. 9.
- The Business may share records with its accounting and payroll providers, with authorities entitled by law and with courts in an employment dispute.
- Your records are never shared with other businesses or sold.

## 6. Retention

Records may be kept during the employment and afterwards for the limitation period of employment claims (as a rule 5 years). The Business may delete them earlier. When the Business deletes you from its staff list, all your records go, and with them your name and times in the activity log.

## 7. Your rights (KVKK Art. 11)

You can see this week's arrival and departure records on your phone and ask the Business for older ones. You may learn whether your data is processed, ask for information, know the third parties it is transferred to, ask for incomplete or wrong records to be corrected, deleted or destroyed, object to a result against you that arises solely from automated analysis, and claim compensation for damage caused by unlawful processing.

Send your request to the Business ({{ISLETME_ILETISIM}}). Requests are answered free of charge within 30 days.`,
};
