# Buaze pazarlama stratejisi

Son güncelleme: 2026-12-24. Fiyatlar koddaki varsayılanlardır
(`src/lib/plan-catalog.ts`, kurallar CLAUDE.md §15.2); yönetici `/admin/plans`'ta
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
  bağlantısı, dijital menü, sadakat kartı, anket ve mesai takibi; Türkçe
  arayüz ve destek; kart istemeyen 14 günlük deneme, ardından iki açık paket
  (Standart 600 TL, Premium 900 TL).

## 2. İdeal müşteri

| Segment | Tetikleyici | İlk değer | Uygun paket |
|---|---|---|---|
| Tek şubeli kafe / restoran | Google puanı düştü, rakip daha görünür | QR akışı + düşük puan e-postası + menü | Standart |
| Kuaför / güzellik | Randevu öncesi müşteri yorumlara bakıyor | Google profil sağlığı + yorum bağlantısı | Standart; sadakat kartı isterse Premium |
| Klinik | Hasta adres, saat ve yorumu Google'da arıyor | Profil kontrol listesi + özel geri bildirim | Standart |
| 2–3 şubeli işletme | Şubeler arasında fark görmek istiyor | İşletmeler tablosu, şube raporu, ortak sadakat kartı | Premium + ek işletme |
| 10+ şubeli zincir / grup | Merkezden takip, şube bazlı yetki | Tüm işletmelerde platform matrisi, ekip yetkileri | Franchise (görüşme) |

Karar veren: işletme sahibi ya da işletme müdürü. Satın alma kararı genelde
tek kişidedir; bu yüzden ürün kendi kendine kurulmalı, satış görüşmesi
gerektirmemelidir.

## 3. Huni

1. **Keşif**: blog rehberleri (Google yorum linki, Google İşletme Profili,
   QR menü, sadakat kartı), sektör sayfaları, **ücretsiz QR oluşturucu**
   (`/solutions/qr-generator`) ve **ücretsiz Google profil analizi**
   (`/solutions/google-profile-check`; ikisi de hesap istemez). Profil
   analizinden "Ücretsiz başlayın" kayda gider ve onboarding o Google kaydı
   seçili açılır.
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
   çekim yok). Ödeme yapılmazsa hesap kapanmaz: işletmeler ve QR kodları
   açık kalır, yorumlar yalnız Google'a gider, paketlerin açtığı her şey
   durur. Veriler silinmez. Bu ücretsiz kullanım bir paket değildir ve fiyat
   sayfasında kartı yoktur.
6. **Genişleme**: ek işletme, Standart'tan Premium'a geçiş ya da Franchise
   görüşmesi.

## 4. Fiyat mantığı (2026-12-24)

| Paket | Aylık | Yıllık (10 ay) | Dahil işletme | Ek işletme |
|---|---|---|---|---|
| Standart | 600 TL ($12) | 6.000 TL ($120) | 1 | 500 TL ($10)/ay |
| Premium (öne çıkan) | 900 TL ($18) | 9.000 TL ($180) | 1 | 500 TL ($10)/ay |
| Franchise | Görüşme | Görüşme | Sınırsız | — |

- **Taban 600 TL** (kullanıcı kararı): altında paket satılmaz, modül tek
  başına satılmaz. Seçim ikiye iner: "Standart yeter mi, Premium mu?"
- **Standart**: dijital menü, anket, Google dışındaki 9 platform, mesai
  takibi ve personel paneli. **Premium**: üstüne sadakat kartı, Pulse AI ve
  AI analitik; denemede açık olan her şey. Aradaki 300 TL, en çok istenen
  iki özelliğin (sadakat kartı, yanıt taslağı) bedelidir ve kart Premium'u
  öne çıkarır.
- **Dolar fiyatı** yalnız İngilizce sayfada görünür, tahsilat TL'dir. 600 TL
  23 Aralık 2026 kuruyla (≈ 51,5 TL/$) 11,65 $ eder; 12 $ yuvarlaktır ve
  kurdaki küçük oynamaya pay bırakır. Kur %10'dan fazla oynarsa dolar
  fiyatını gözden geçir; TL fiyatı değişmez.
- Yıllık ödeme = 10 ay ("2 ay ücretsiz"), ek işletmeler dahil. Kartla en çok
  10 işletme; üstü Franchise görüşmesidir.
- Mesaj: "14 gün ücretsiz deneyin, sonra ayda 600 TL'den başlar." Deneme
  sonu e-postası ve panel, denemenin kapatacağı özellikleri adıyla sayar ve
  onları açan paketi gösterir.
- Genel, Başlangıç ve Büyüme satıştan kalktı. O paketlerde ödeyenler aynı
  fiyata devam eder; dönem bitince bugünkü paketlerden seçer.
- Dönem ortasında paket ya da ek işletme değişirse kalan günlerin değeri
  yeni seçime gün olarak aktarılır.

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
- Fiyatı yazacaksan veriden oku (`getActivePlans`); sabit fiyatı yalnız bu
  belge taşır.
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
- Deneme → ilk ödeme dönüşümünü incele: Standart mı Premium mu seçiliyor,
  ödemeyenler denemede hangi özelliği kullanıyordu.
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
| Ücretsiz kullanıma düşen hesaplar | `users.plan = 'free'` sayısı |
| Premium payı | Aktif aboneliklerin pakete göre dağılımı (`/admin/billing`) |
| Ek işletme alımı | `billing_subscriptions.extra_businesses` |
| Organik görünürlük | Google Search Console: hedef sorgularda gösterim ve tıklama |

Kaydın kaynağı (QR oluşturucu, blog, reklam) da ölçülür: çerez izni
verenlerde `utm_*`, gelinen site ve ilk sayfa kayıtta saklanır; İş zekası
"Kayıt kaynakları" kartında görünür (CLAUDE.md §38.294).
