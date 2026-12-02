# Buaze pazarlama stratejisi

Son güncelleme: 2026-12-02. Fiyatlar ve modüller koddaki varsayılanlardır
(`src/lib/plan-catalog.ts`, `src/lib/module-addons.ts`); yönetici `/admin/plans`'ta
değiştirebilir, sitede her zaman veritabanındaki güncel değer görünür. Metin
kuralları CLAUDE.md §51'dedir; bu belge onları özetler, değiştirmez.

## 1. Konumlandırma

**Buaze, Google'da daha görünür olmak isteyen yerel işletmelerin müşteri
geri bildirimini QR kodla toplamasını, Google profilini düzenli tutmasını ve
yorumlara düzenli yanıt vermesini sağlar.**

- Kime: kafe ve restoran, kuaför ve güzellik salonu, klinik, otel, mağaza ve
  paket servis yapan işletmeler.
- Neyi çözer: müşteri memnun ya da memnun değil, işletme bunu ancak Google'da
  okuyunca öğreniyor; profil eksik kalıyor; yorumlar yanıtsız birikiyor.
- Nasıl: masadaki QR kodu → puan → eşik ve üzerinde yorum sayfası, eşiğin
  altında önce işletmeye özel geri bildirim (herkese açık bağlantı aynı
  ekranda) → tek gelen kutusu, düşük puanda anında e-posta → istendiğinde
  Pulse AI yanıt taslağı. Panelde Google İşletme Profili sayfası profili ve
  "Google işletme sağlığı" skorunu gösterir.
- Rakiplerden farkı: tek ürün içinde QR geri bildirim, 10 yorum platformu
  bağlantısı, dijital menü, sadakat kartı ve anket; Türkçe arayüz ve destek;
  kart istemeyen 14 günlük deneme ve süresi biten tek işletmeye ücretsiz paket.

## 2. İdeal müşteri

| Segment | Tetikleyici | İlk değer | Uygun paket |
|---|---|---|---|
| Tek şubeli kafe / restoran | Google puanı düştü, rakip daha görünür | QR akışı + düşük puan e-postası + menü | Başlangıç |
| Kuaför / güzellik | Randevu öncesi müşteri yorumlara bakıyor | Google profil sağlığı + yorum bağlantısı | Başlangıç, sadakat isterse modül |
| Klinik | Hasta adres, saat ve yorumu Google'da arıyor | Profil kontrol listesi + özel geri bildirim | Başlangıç |
| 2–3 şubeli işletme | Şubeler arasında fark görmek istiyor | İşletmeler tablosu, şube raporu, ortak sadakat kartı | Büyüme |
| 4–30 şubeli zincir / grup | Merkezden takip, şube bazlı yetki | Tüm işletmelerde platform matrisi, ekip yetkileri | Büyüme + ek işletme ya da Zincir |

Karar veren: işletme sahibi ya da işletme müdürü. Satın alma kararı genelde
tek kişidedir; bu yüzden ürün kendi kendine kurulmalı, satış görüşmesi
gerektirmemelidir.

## 3. Huni

1. **Keşif**: blog rehberleri (Google yorum linki, Google İşletme Profili,
   QR menü, sadakat kartı), sektör sayfaları ve **ücretsiz QR oluşturucu**
   (`/solutions/qr-generator`, hesap istemez).
2. **Kayıt**: "14 gün ücretsiz deneyin · Kredi kartı gerekmez". Deneme
   süresince Google yorum yanıtı dışındaki tüm modüller açıktır. Formda
   yalnız ad, e-posta, şifre ve yasal onaylar var; Google ile kayıt tek
   dokunuş.
3. **Kurulum**: panel ana sayfasındaki kurulum listesi (profil → Google
   bağlantısı → QR indirme → QR'ı basma → ilk puan). Hedef: ilk gün QR
   indirilsin, ilk hafta ilk puan gelsin.
4. **İlk değer anı**: ilk düşük puan e-postası ya da ilk yönlendirme. Bu an
   gelmezse `first-feedback-tips` ve `qr-not-downloaded` e-postaları devreye
   girer.
5. **Ödeme**: deneme bitmeden paket seçimi (kartla, Türk lirası, otomatik
   çekim yok). Ödeme yapılmazsa tek işletmeli hesap **ücretsiz pakette**
   devam eder (tek işletme, yalnız Google yönlendirmesi); birden çok
   işletmede panel paket seçilene kadar kapanır. Veriler silinmez.
6. **Genişleme**: ek işletme, modül eklentisi ya da bir üst paket.

## 4. Fiyat mantığı

| Paket | Aylık | Dahil işletme | Ek işletme | En çok |
|---|---|---|---|---|
| Başlangıç | 499 TL ($10) | 1 | 500 TL/ay | 3 |
| Büyüme | 999 TL ($20) | 3 | 500 TL/ay | 9 |
| Zincir | 2.499 TL ($50) | 10 | 500 TL/ay | 30 |

- Yıllık ödeme = 10 ay ("2 ay ücretsiz"). Ek işletme yılda 5.000 TL.
- **Modül eklentileri** (yalnız kartla ödenmiş pakete, aylık, hesabın tüm
  işletmelerinde açılır): Pulse AI 249 TL, AI analitik 199 TL, sadakat
  kartı 299 TL, anket 149 TL, dijital menü 149 TL, Google dışı yorum
  platformları 99 TL. Google yorum yanıtı satılmaz (Google erişimine bağlı).
  Pratikte eklenti yalnız **Başlangıç** için anlamlıdır: Büyüme ve Zincir
  satılan modüllerin hepsini zaten içerir.
- Basamaklar bilinçli: Başlangıç + 1 ek işletme = 999 TL = Büyüme (3 işletme
  ve tüm AI modülleri). Başlangıç + 2 modül (ör. Pulse AI + sadakat) = 1.047
  TL > Büyüme. Büyüme + 3 ek işletme = 2.499 TL = Zincir (10 işletme).
  Mesaj: "Bir modül yetiyorsa ekleyin; ikinci modül ya da ikinci işletmede
  Büyüme daha avantajlı." Fiyat sayfası ve panel bu karşılaştırmayı
  göstermeli.
- Deneme 14 gün, kart yok, Google yorum yanıtı dışındaki tüm modüller
  açık. Ücretsiz paket, denemeyi ödemeye çeviremediğimiz tek işletmeleri
  kaybetmememiz içindir: Google yönlendirmesi çalışmaya devam eder, paket
  seçince modüller geri gelir.
- Dönem ortasında paket, ek işletme ya da modül değişirse kalan günlerin
  değeri yeni pakete gün olarak aktarılır.

## 5. Kanallar

1. **SEO içerik** (asıl kaldıraç, §35.11): ayda en az 2 Türkçe rehber.
   Öncelik "Google İşletme Profili nasıl düzenlenir", "Google yorum linki",
   "QR menü", "müşteri memnuniyeti anketi" gibi arama niyeti olan konular.
   Her yazı ilgili özellik sayfasına ve kayda bağlanır.
2. **Ücretsiz QR oluşturucu**: hesap istemeyen araç trafik getirir; indirme
   sonrası "QR kodunuz müşteriyi puan sayfasına götürsün" kartı kayda çağırır.
3. **Google İşletme Profili rehberleri**: panelin yeni "Google işletme
   sağlığı" skoru, blogdaki kontrol listesiyle aynı maddeleri kullanır.
   İçerik → kayıt → skor → eksikleri tamamla döngüsü kurulur.
4. **Yerel sosyal medya**: Instagram'da 15–30 saniyelik kısa videolar (QR'ı
   okut, puan ver, işletme e-postayı alır); LinkedIn'de çok şubeli işletme
   yöneticilerine şube raporu ve ekip yetkileri.
5. **Ortaklıklar**: menü tasarımcıları, POS bayileri ve matbaalar (masa
   kartı, adisyon kabı, paket etiketi basanlar). Teklif: müşterilerine
   ücretsiz QR oluşturucuyu ve 14 günlük denemeyi önermeleri; ortak için
   ücret paylaşımı ayrı bir ürün kararıdır, bugün yoktur.
6. **Tavsiye**: memnun işletmelerden komşu işletmelere ağızdan ağıza. Bugün
   tavsiye programı yok; ileride işletmeden işletmeye ek gün gibi bir model
   düşünülebilir. Müşteriye yorum karşılığı ödül **asla** yoktur.

## 6. Mesaj kuralları

**Yap**
- Akışı tek doğru biçimde anlat: eşik ve üzerinde yorum sayfası; eşiğin
  altında önce işletmeye özel geri bildirim, herkese açık bağlantı aynı
  ekranda.
- Davranışı yaz: "Buaze yorum silmez, gizlemez, değiştirmez; yorum karşılığı
  ödül vermez."
- Doğrulanabilir bilgiler: 10 yorum platformu, 14 gün deneme, kredi kartı
  gerekmez, otomatik çekim yok, TR + EN, 3 ton Pulse AI.
- Fiyatı yazacaksan veriden oku (`getActivePlans`, `getModuleAddonRows`);
  sabit fiyatı yalnız `llms.txt` ve bu belge taşır.
- CTA her yerde aynı: "Ücretsiz deneyin" + "14 gün ücretsiz · Kredi kartı
  gerekmez" (`TRIAL_FACTS`).

**Yapma**
- "Düşük puanları filtreler / Google'a sızdırmaz" ya da yıldıza göre
  otomatik karar gibi anlatım.
- Uydurma rakam: "%184 artış", "2.400 işletme", "5 dakikada kurulum",
  puan artışı vaadi, isimli müşteri alıntısı.
- "Tam uyum", mühür, rozet.
- "İstediğiniz zaman iptal" (otomatik çekim olmadığı için iptal gerekmez).
- Google yorum yanıtını genel kullanıma açık gibi sunma (erişim onayına
  bağlı).

## 7. 30 / 60 / 90 gün planı

**İlk 30 gün**
- Sitede tutarlı deneme mesajı (ana sayfa, menü, kayıt sayfası, QR
  oluşturucu) ve kayıt sayfasında denemenin içeriği.
- Google Search Console'da site haritasını yeniden gönder; hedef sayfalar
  için "URL denetimi" iste.
- Haftalık KPI tablosunu başlat (bölüm 8).
- İstanbul'da 20 işletmeye doğrudan ulaş (kafe, kuaför, klinik), kurulumu
  birlikte yap, nerede takıldıklarını not et.

**31–60 gün**
- 4 yeni rehber (Google İşletme Profili sağlığı, yorum yanıt örnekleri, QR
  yerleşimi, çok şubeli işletmeler).
- 3 matbaa / menü tasarımcısıyla ortaklık denemesi.
- Instagram'da haftada 2 kısa video.
- Kurulum hunisinde en çok düşülen adımı bul; o adımın e-postasını ve
  panel metnini düzelt.

**61–90 gün**
- Deneme → ücretli dönüşümünü pakete göre incele; Başlangıç'ta modül
  eklentisi alanlarla Büyüme'ye geçenleri karşılaştır.
- İzinli ve gerçek bir müşteriyle ilk vaka çalışması (yalnız işletmenin kendi
  verisi, kohort ve dönem belirtilerek, §35.8).
- Yıllık ödeme oranına bak; düşükse yenileme e-postalarında yıllık
  seçeneğini öne çıkar.

## 8. Bugün ölçülebilen KPI'lar

| KPI | Nereden |
|---|---|
| Haftalık yeni kayıt | `/admin/analytics` → İş zekası → Kurulum hunisi (30/90/365 gün) |
| Kayıt → ilk işletme → ilk QR → ilk puan oranları | Aynı kart ve BI CSV'sinin 5. bölümü (§31.6) |
| Deneme → ücretli dönüşüm | `/admin/billing`, `billing_payments` (başarılı ilk ödeme) |
| Ücretsiz pakete düşen hesaplar | `users.plan = 'free'` sayısı |
| Modül eklentisi alımı | Aktif aboneliklerde eklenti modülleri |
| Ek işletme alımı | `billing_subscriptions.extra_businesses` |
| Organik görünürlük | Google Search Console: hedef sorgularda gösterim ve tıklama |

**Bugün ölçülemeyen**: kaydın kaynağı (QR oluşturucu, blog, reklam). Vercel
Web Analytics kapalı ve kayıtta kaynak saklanmıyor. Kaynak ölçümü
istenirse kayıtta `utm_*` / ilk sayfa bilgisini saklamak ayrı bir ürün
işidir.
