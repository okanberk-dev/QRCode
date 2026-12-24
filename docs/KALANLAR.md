# Kalan işler

Bu dosya yarım kalan işleri tutar. Bir iş bitince satırını sil; yeni iş çıkarsa ekle. Her madde tek başına alınabilecek kadar küçük yazılır.

Son güncelleme: 2026-12-24

## Süren iş: owner sayfalarının ikinci turu (2026-12-24)

**Main'de ve canlıda** (`3d035d8`): fiyatlar (Standart 600 TL, Premium 900 TL, Franchise), personel tanımlama ve personel paneli, müşteri paneli, tek sol menü (owner ve yönetim), ana sayfa, mesai takibi ekranları, Abonelikler sayfası ve TL gelir, tek ekranlık ilk kurulum (CLAUDE.md §38.314–318).

**Yalnız `claude/modest-darwin-pc2l5k` dalında**: geri kalan bütün owner sayfaları yeni düzende yazıldı (Yorumlar, Google yorumları, Google İşletme Profili, Analitik, Müşteriler, QR kodları, Platform bağlantıları, İşletmeler + oluşturma + şube raporu, işletme ayarları, Hesabım, Modüller, Duyurular, Sadakat kartı, Anketler, Menü stüdyosu + kurulum, Denetim Merkezi, Kılavuz). Tip, lint ve testler temiz; main'e gitmeden önce sırayla:

- [ ] **1. Görünüş kontrolü.** Bütün sayfalar yan yana, 320 / 390 / 1440 px, TR + EN. Araçlar: `scripts/local-demo` (kurulum, ekran görüntüsü, kontrast ve dokunma alanı). Özellikle bakılmayanlar: otomatik yanıt, toplu yanıt ve yanıt ayarları pencerelerinin alt çubuğu ile Places kartları 390 / 320'de; `restaurants/[id]/menu/analytics` yeni sayı kartlarıyla; QR, Duyurular, Hesabım listesi, Pulse AI, faturalama, ekip, yasal ve işletme ayarları 390'da erişilebilirlik betiğiyle; kapalı modül notu (`PlanLockedNotice surface="white"`) menü ve anketlerde.
- [ ] **2. Akış kontrolü.** Her düğme ve sihirbaz baştan sona. Hiç denenmeyenler: gerçek Google yanıtı gönderme, müşteri grubu ve arşivi, özel dönem penceresi, `?tab` / `?hasReply` bağlantıları, salt okunur ekip üyesi, geri çağırma maili anahtarı, şube bağlama, doğum günü hediyesi, bakiye düzeltme, anket kopyalama.
- [ ] **3. Küçük düzeltmeler.**
  - `/admin/reviews` listesi, ayrıntısı ve `AdminReviewsChrome` iskeleti eski görünümde; `/admin/analytics` ortalama kartında iki gri satır var.
  - Sadakat kasa modu (`StaffCounterView`) eski görünümde ve "X dk önce" konsola hidrasyon uyarısı düşürüyor; iPhone kullanan sahip NFC bölümünü görmüyor.
  - `ErrorState` pembe kutu; anahtarların (`APSwitch`) dokunma yüksekliği 30–34 px, renk seçicinin 36 px; "Menü" adı alt menüde 11 px; `GoogleReviewsHub` içinde elle yazılmış renkler; `describeLinkSummary` yalnız testte kullanılıyor.
  - Duyurular masaüstünde diğer sayfalarla aynı sol çizgide başlamıyor. Google İşletme Profili, Google'dan yanıt verme hesaba açık değilken de "30 Google yorumu yanıt bekliyor" önerip yanıt kutusuna gönderiyor; öneri yalnız yanıt açıkken çıkmalı.
  - Puan kartında "27 puan" iki kez yazıyor; indirilen QR kartındaki "QR'I OKUT" yazısı yerelde sağdaki noktaya değiyor (canlıdaki yazı tipiyle kontrol et).
- [ ] **4. Yardım metinleri yeni ekranlara uymalı** (`src/lib/help-articles.ts`): anketlerde "Senin için önerilenler" / "Boş anketle başla" yerine "Olduğu gibi yayınla" / "Düzenle" / "Boş başla"; sadakatte "Kampanyalar" yerine "Duyurular", "Yayına al" yerine "Kartı yayınla"; "AI taslakları", "Tabloyu indir" ve "Raporu indir" telefonda başlıktaki "…" menüsünde; bağlantı kontrolü "Şimdi kontrol et" ve son kontrol zamanı yalnız o platformun sayfasında; "Verilerimi indir" KVKK ve yasal bölümünde.
- [ ] **5. Belgeler**: CLAUDE.md §49, §54, §58, §60, §61, §63, §66 ve `docs/design/DASHBOARD_DESIGN.md` §5.7 bu sayfaların eski düzenini anlatıyor; yeni §38.319 kaydı yazılmalı.
- [ ] **6. Test, derleme, main.** Main'e gönderme kullanıcı isteyince.

Bu turda verilen iki karar: Müşteriler sayfası işletme seçilmeden açılınca bütün işletmeleri değil ilk aktif işletmeyi gösterir. İşletme ayarlarındaki slogan, sekme simgesi, kapak, ikinci renk, vurgu yazı tipi ve "Kısa açıklama" kaydediliyor ama müşteriye hiçbir yerde görünmüyor; kaldırılacak mı, kullanılacak mı karar bekliyor.

## Paneller, personel paneli ve fiyatlar (2026-12-24, CLAUDE.md §38.314–318)

- [ ] **Yayından sonra bak**: paket başına aktif abone sayısı (yönetim → Abonelikler). Genel, Başlangıç ve Büyüme aboneleri kendi fiyatıyla kalmalı. Göçler yayından önce, canlı sürümün boş veritabanı + varsayılan metinleri + örnek abonelerle denendi: abonelikler ve modül şalterleri değişmedi, 38 hukuki metnin hepsi yeni metinle aynı oldu (yönetimden düzenlenmiş metne göç dokunmaz).
- [ ] Kartla ödemeyi canlıda bir kez dene (Standart aylık, Premium yıllık, 1 ek işletme). Yerelde PayNKolay ayarı olmadığı için yalnız ödeme sayfasına kadar denendi.
- [ ] Gerçek telefonla dene: personel davetini WhatsApp ve e-postadan açma, sahibin ekranındaki QR ile giriş, panelden "Kapıdaki kodu okut"; `/hesap` ve `/l`'de Google ile giriş (yerelde Firebase anahtarı yok), "Kasada göster" açıkken ekranın sönmemesi, kart bildirimleri ve sesler.
- [ ] İlk kurulumu canlıda yeni bir hesapla bir kez dene: Google araması yerelde taklit edildi.
- [ ] **Karar**: KVKK Kurulu'nun 2026/266 sayılı kararı (uyum için son tarih 28.02.2027), sadakat kartının kasada yalnız telefon numarasıyla kullanılmasında ek doğrulama ister. Seçenekler: kasada yalnız QR / kart kodu, ya da telefonla aramaya müşterinin ayrıca izin vermesi. Bugün telefonla arama açık; değişiklik yapılmadı.
- [ ] Personel paneli aydınlatma metninin yeni cümlelerini (giriş bilgileri, izin ve rapor istekleri) avukat okusun; Mesai takibi maddesiyle birlikte gösterilebilir.
- [ ] CLAUDE.md 6.500 satıra yaklaştı (kendi kuralı 5.000'de sadeleştirme ister, §41.3); eski aşama kayıtları kısaltılabilir.

## Site yenilemesi (2026-12-22, CLAUDE.md §62, §67, §38.309)

Tüm pazarlama, hukuki, giriş, müşteri hesabı ve hata sayfaları yeni tasarıma geçti; stok fotoğrafların yerini Buaze'nin kendi kartlarını ve ekranlarını gösteren çizimler aldı; arama ve cevap motorları için sözlük, `llms-full.txt`, Markdown kopyaları, gerçek tarihler ve sayfa başına paylaşım görseli eklendi.

- [ ] Google Search Console'da `sitemap.xml`'i bir kez yeniden gönder; Site denetiminde `/tr/glossary` ve birkaç özellik sayfası için dizine ekleme iste (kullanıcı hesabı gerekir).
- [ ] `buaze.com` → `www.buaze.com` yönlendirmesi iki adımlı ve geçici (302). Coolify / alan adı ayarında tek adımlı 301 yapılırsa eski bağlantıların değeri tam aktarılır. Ayar değişikliği olduğu için dokunulmadı.

## Devam eden plan (2026-11-29 oturumu)

Kullanıcı isteği: pazarlama sayfaları, paneller ve kalan her şey incelensin; tanıtım bölümleri estetik olarak ince ayarlansın; tanıtılmayan özellikler için sayfa açılsın; site Google dostu olsun; gereksiz ve ölü kod silinsin. Her parça ayrı PR olarak main'e gider.

- [x] **PR 1 — Ölü kod + içerik doğruluğu.** Silinen dosya ve sınıflar CLAUDE.md §34.5 (2026-11-29). Düzeltilen iddialar: e-postasız geri bildirime yanıt yazılamaz (eskiden "panelde kayıt olarak kalır" yazıyordu), menü 7 tema değil 12 stil, CSV dışa aktarma 90 günle sınırlı değil, müşteri formunda kampanya izni yok.
- [x] **PR 2 — Tanıtılmayan özellikler için sayfalar.** `/features/qr-codes`, `/features/google-reviews`, `/features/multi-location`; katalog, menü, alt bilgi, ana sayfa ürün kartları (3 sekme), `llms.txt`, site haritası.
  - Yapılmadı (karar): `/features/customers`. Müşteri listesi yalnız özel geri bildirim formunda iletişim bırakanlardan oluşur; form yalnız eşiğin altındaki puanda açıldığı için liste çoğunlukla memnun olmayan müşterilerdir. Ayrı sayfa özelliği olduğundan büyük gösterirdi; yorum yönetimi sayfasındaki kart yeterli.
- [x] **PR 3 — Tanıtım bölümlerinde estetik ince ayar + Google dostu kontrol.** Ana sayfa Pulse AI bölümü Pulse renklerine çekildi, telefonda ürün kartları yatay kayar, sohbet balonu hero düğmesini kapatmıyor, çapa hedefleri sabit menünün altında kalmıyor; Pulse AI, KVKK ve güvenlik metinleri ürünle eşitlendi; başlık/açıklama uzunlukları; 102 adreslik telefon taraması temiz.
- [x] **PR 4 — Kalan ince ayarlar (2026-11-30).** SSS cevapları hiç açılmıyordu (ana sayfa, tüm özellik ve sektör sayfaları; düğme `<h3>` içine alınınca CSS kardeş seçicisi kırılmıştı). "Nasıl çalışır" bölümü numaralı ve sıkı (masaüstünde 2496 → 1755 px), başlık "üç adım" yerine "nasıl işler" (beş madde var), telefonda tüm adımlar tam renkte. Blog kenar çubuğundaki bülten kartında onay bağlantıları görünmüyordu (koyu zeminde koyu yazı); kart açık zemine alındı. Alt bilgide telefonda/tablette logo açıklaması tam satır. "Hesap sümeni" → "Adisyon kabı"; pazarlamada "segment" → "müşteri grubu" (panelle aynı).

- [x] **İçerik (2026-11-30).** Dört yeni blog rehberi, TR + EN: dijital sadakat kartı, QR menü, müşteri memnuniyeti anketi, Google İşletme Profili kontrol listesi (CLAUDE.md §38.284). Sonraki aday konular: Pulse AI ile yorum yanıtı yazma, şube/zincir işletmelerde yorum yönetimi, işletme denetimi (denetim merkezi) kontrol listesi.

- [x] **Blog görselleri (2026-11-30).** Blog yazılarına kodla çizilmiş hareketli Buaze ekranları (9 sahne) ve desteklenen 10 platformun logoları (CLAUDE.md §38.285, §51). Sonraki adaylar: Pulse AI taslak ekranı için ayrı sahne, şube raporu sahnesi; yeni blog yazısı eklenince `src/lib/blog-figures.ts`'e yerleşimi.

- [x] **Ürün ekranları, logolar, sektör fotoğrafları (2026-11-30).** Ana sayfa, özellik, sektör ve entegrasyon sayfalarında hareketli ürün ekranları; resmi platform logoları; Uber Eats Trendyol Go adı; otel/klinik/kuaför fotoğrafları (CLAUDE.md §38.286).
- [x] **Giriş ekranı: işletme / müşteri girişi** (2026-11-30). Sekmeli giriş, iki form aynı görünüm, seçime göre değişen sağ panel (CLAUDE.md §38.287).
- [x] **Canlıdaki React #418 hidrasyon hatası** (2026-11-30). Ana sayfa, Denetim Merkezi ve sadakat sayfasında ara sıra sayfanın tamamı istemcide yeniden çiziliyordu; Next 15.5'in React kopyasındaki hata, derleme zamanı düzeltmesiyle kapatıldı (CLAUDE.md §65). Next 16'ya geçişte loader kaldırılır.
- [x] **Alt sayfaların tek tek denetimi** (2026-11-30). TR + EN pazarlama sayfaları canlıda tarandı (taşma, konsol, görsel, H1, bağlantılar); analitik raporlar ve çok şubeli işletmeler sayfalarına yeni ürün ekranları, Google uyumu sayfasına akış ekranı (CLAUDE.md §38.290).
- [x] **Ürünü anlatan yeni blog yazıları** (2026-11-30). Üç rehber TR + EN: yapay zekâ ile yorum yanıtı, çok şubeli işletmelerde yorum yönetimi, Google yorum linki (CLAUDE.md §38.289). Denetim kontrol listesi yazılmadı: Denetim Merkezi menüde yalnız verisi olan hesaplara görünüyor (§57).
- [ ] Açık PR'lar: #748 ve #752 eski depo geçmişinde, kapatılabilir; #781 (Claude review workflow) Anthropic kredisi/anahtarı olmadan çalışmıyor — kullanıcı kararı.

## Mesai takibi (2026-12-23, CLAUDE.md §68)

- [ ] Gerçek telefonla dene: iPhone (Safari) ve Android'de kapıda okutma, konum izni, "yaklaşık konum" uyarısı; Android Chrome'da NFC etiketine yazma; afişi ve numara fişlerini kâğıda basma. Otomasyon tarayıcısında hepsi denendi, gerçek cihaz ve yazıcı denenmedi.
- [ ] Personel aydınlatma metni ile Veri İşleyici Sözleşmesi'ne, gizlilik ve çerez politikasına eklenen cümleleri bir avukat okusun (özellikle raporlu günler: sağlık verisi).
- [ ] Sadakat üyesi ve müşteri hesabı aydınlatma metinleri, bu verileri almayan servisleri de (yapay zekâ, analitik) alıcı olarak sayıyor. Yayındaki metin olduğu için dokunulmadı; değişiklik hukuki karar.
- [ ] Çerez politikasında sadakat kartı çerezi (`bzc_<işletme>`, 400 gün) yazmıyor.
- Önerilip yapılmayanlar: geç kalma için anlık bildirim, mesai takibini tek başına satma (fiyat kararı ister), personelin kendi arasında vardiya değişmesi.

## Owner paneli yenilemesi (2026-12-22, CLAUDE.md §38.310)

- Önerilip yapılmayanlar: yanıtsız düşük puan için ertesi gün hatırlatma, telefona haftalık özet, garsona özel QR, çok dilli menü, fiyat listesi PDF'i.

## İşletme araçları (2026-12-20, CLAUDE.md §66)

- [ ] Panel telefon bildirimlerini gerçek cihazda dene: Android Chrome'da Hesabım → Bildirimler → "Bu cihazda bildirimleri aç" → "Test bildirimi gönder"; iPhone'da önce paneli ana ekrana ekle. Otomasyon tarayıcısı push servisine abone olamadığı için yalnız sunucu tarafı ve arayüz denendi.
- [ ] Yakındaki işletmeler kartını canlıda bir kez dene (gerçek Places yanıtı; yerelde Google yanıtı taklit edildi). Tür eşleşmesi yoksa kart "karşılaştırma yapılamıyor" der; gerekirse `COMPETITOR_TYPES`'a tür eklenir.

## Bilinen ama bu planın dışında kalanlar

- Analitik sayfasındaki AI içgörüleri önbellekten otomatik üretiliyor (AI yalnız istekle kuralının dışında, §15). Ürün kararı bekliyor.
- Tablo/kolon kaldırma: şemadan çıkmış `subscription_plans.dodo_product_id`, `dodo_webhook_events` ve kampanya modelleri için ayrı DROP migration'ı (onay gerekir).
- Supabase ve Upstash geri dönüş penceresi bitince (Supabase 2026-12-08, Upstash 2026-12-09) env'ler, `@supabase/supabase-js`, `@upstash/*` paketleri ve `src/lib/legal/subprocessors.ts` `TRANSITION` kaldırılır.
- Günlük platform bağlantısı testi bir çalışmada en çok 25 işletmeyi kontrol eder (`platform-link-retest` `BATCH_SIZE`). Site "bağlantılar her gün kontrol edilir" diyor; 26. aktif işletmeden önce sınır artırılmalı ya da test birkaç tura bölünmeli.
- Veritabanı yedeği her gece 03:30 UTC'de alınıyor (2026-12-24 başarılı); Coolify'da sunucu dışı (S3) kopya da açık. Kopyanın gerçekten karşı tarafa ulaştığı depo hesabından görülmeli, geri yükleme bir kez geçici bir veritabanında denenmeli.
- DoorDash, Deliveroo vb. Buaze'nin yorum platformu değil; logoları `public/platforms`'ta duruyor ama pazarlamada gösterilmez. (Uber Eats Türkiye'de Trendyol Go ile birleşti: "Uber Eats Trendyol Go", platform anahtarı `trendyol_go`.)
