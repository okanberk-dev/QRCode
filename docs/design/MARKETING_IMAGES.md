# Pazarlama sitesi görselleri

Sitede stok fotoğraf yok. Görseller Buaze'nin kendi kartlarını ve ekranlarını
gösterir: baskı kitinden çıkan QR kartı, müşterinin gördüğü puan ekranı, panel,
sadakat kartı. Hepsi örnek veriyle ("Örnek Kafe") ve aynı ışık anlayışıyla
Blender'da çizildi. Üretim betikleri: `scripts/marketing-images/` (README orada).

2026-12-22'ye kadar kullanılan 45 Unsplash fotoğrafı kaldırıldı: aynı kareler
başka sitelerde de vardı ve hiçbiri ürünü göstermiyordu. Git geçmişinde duruyorlar.

## Kurallar

1. Görsel ürünü ya da ürünün kullanıldığı anı gösterir; dekor için görsel eklenmez.
2. İşletme ve kişi adları örnek olduğu belli adlardır ("Örnek Kafe", "Sample Café"). Başka bir firmanın logosu, tabelası, ambalajı görünmez.
3. QR'ların içeriği "örnek kart" metnidir; okutulunca bir siteye gitmez.
4. Üstünde okunur yazı olan görselin İngilizcesi de olur (`public/images/site/en/`, kayıtta `en: true`).
5. Her görselin alt metni `src/components/marketing/ritim/media.ts`'te bir kez yazılır; sayfa, site haritası ve yapılandırılmış veri aynı metni kullanır.
6. JPG, kalite 82; sayfada `next/image` / `SitePhoto` ile boyutlandırılır.

## Kayıt ve kullanım

Kayıt: `SITE_IMAGES` (`media.ts`). Özellik ve sektör sayfalarının görselleri
`FEATURE_IMAGE` ve `SECTOR_IMAGE`'dan gelir.

| Dosya | Boyut | Ne gösterir | Nerede |
|---|---|---|---|
| `masa-karti-kafe.jpg` + EN | 2400×1500 | Akşam restoranında ahşap masanın üzerinde QR kodlu puan kartı ve yanında yıldız verme ekranı açık bir telefon | Basın sayfası, paylaşım görseli |
| `masa-karti-kafe-dikey.jpg` + EN | 1200×1800 | Restoran masasında QR kodlu puan kartı ve yıldız verme ekranı açık telefon | Ana sayfa hero, "Nasıl çalışır" 1. adım, Özellikler sayfası |
| `kapanis.jpg` + EN | 2400×1200 | Boşalmış restoranda masanın üzerinde duran siyah QR puan kartı | Ana sayfa kapanış paneli |
| `qr-seti.jpg` + EN | 1600×1200 | Buaze baskı kitinden çıkan QR kodlu masa üçgeni, masa kartı, çıkartmalar ve adisyon kartı | QR kodları özelliği, Nasıl çalışır, ücretsiz QR oluşturucu |
| `yorum-telefon.jpg` + EN | 1600×1200 | Kahve fincanı ve kalemin yanında, Buaze geri bildirim kutusu açık bir telefon | Yorum yönetimi özelliği, "Nasıl çalışır" adımı |
| `bildirim-telefon.jpg` + EN | 1600×1200 | Kilit ekranında iki yıldızlık geri bildirim bildirimi görünen telefon | "Nasıl çalışır" adımı (düşük puan bildirimi) |
| `google-profil.jpg` | 1600×1200 | Beyaz sokak maketinde limon yeşili konum iğnesiyle işaretlenmiş siyah dükkân | Google yorumları özelliği |
| `google-profil-2.jpg` | 1600×1200 | Sokak maketinde önden görünen siyah dükkân ve üzerindeki konum iğnesi | Ücretsiz Google profil analizi |
| `pulse-ai-taslak.jpg` + EN | 1600×1200 | Güneş alan masada, üzerinde kalem ve not kâğıdı duran basılı yanıt taslağı | Pulse AI özelliği, sözlük paylaşım görseli |
| `analitik-bloklar.jpg` | 1600×1200 | Siyah ve limon yeşili bloklardan yapılmış, yükselen çizgili sütun grafik | Analitik özelliği, fiyat paylaşım görseli |
| `qr-menu.jpg` + EN | 1600×1200 | Kruvasan ve sütlü kahvenin arasında, dijital QR menü açık bir telefon | Dijital QR menü özelliği |
| `sadakat-karti.jpg` + EN | 1600×1200 | Kafe tezgâhında damgaları dolan dijital sadakat kartı açık bir telefon, QR kart ve NFC etiketi | Sadakat kartı özelliği |
| `anket-telefon.jpg` + EN | 1600×1200 | Saksı çiçeği ve kahvenin arasında, kısa müşteri anketi açık bir telefon | Anket özelliği |
| `denetim-listesi.jpg` + EN | 1600×1200 | Paslanmaz tezgâhta, maddeleri işaretlenmiş günlük açılış kontrol listesi | Denetim Merkezi özelliği |
| `mesai-kapi.jpg` + EN | 1600×1200 | Kafenin personel kapısının yanında, duvarda asılı “Girerken ve çıkarken okutun” yazan QR kodlu afiş ve üzerindeki NFC etiketi | Mesai takibi özelliği, fiyat sayfasındaki modül listesi |
| `mesai-telefon.jpg` + EN | 1600×1200 | Personelin haftalık giriş çıkış saatlerini gösteren mesai sayfası açık bir telefon | Özellikler sayfası, menü, ana sayfa özellik kartı |
| `subeler-maket.jpg` | 1600×1200 | Limon yeşili tenteli üç şube maketi ve önlerinden geçen nabız çizgisi | Çok şubeli işletmeler özelliği |
| `sektor-restoran.jpg` + EN | 1600×1200 | Restoran masasında tabak, su bardağı ve limonların yanında QR kodlu puan kartı | Restoranlar ve kafeler |
| `sektor-otel.jpg` + EN | 1600×1200 | Otel odasında, oda kartı ve vazonun yanında “Konaklamanızı puanlayın” yazan QR kart | Oteller |
| `sektor-klinik.jpg` + EN | 1600×1200 | Klinik danışma bankosunda saksı ve gözlüğün yanında beyaz QR puan kartı | Sağlık klinikleri |
| `sektor-kuafor.jpg` + EN | 1600×1200 | Kuaför tezgâhında bakım şişelerinin yanında siyah QR puan kartı, arkada berber koltuğu | Güzellik salonları |
| `sektor-magaza.jpg` + EN | 1600×1200 | Mağaza kasasında ödeme cihazı ve alışveriş çantasının yanında QR puan kartı | Perakende mağazalar |
| `sektor-paket.jpg` + EN | 1600×1200 | Üzerinde “Siparişinizi puanlayın” QR çıkartması olan paket servis çantası | Paket servis |
| `esit-baglanti.jpg` + EN (kullanılmıyor: akış artık her puanda bağlantı göstermez, §19.1.3) | 1600×1200 | Bir yıldızdan beş yıldıza beş kart; hepsinde aynı “Herkese açık yorum yaz” düğmesi var | Google uyumu sayfası (her puanda aynı bağlantı) |
| `dort-yontem.jpg` + EN | 1600×1200 | Ahşap masada kâğıt anket formu, basılı tablo, QR çıkartması ve Buaze paneli açık telefon | Karşılaştırma sayfası (kâğıt form, tablo, tek QR, Buaze) |
| `adisyon-kabi.jpg` + EN | 1600×1200 | Adisyon kabında fişin üzerinde duran QR kodlu “Yemeğiniz nasıldı?” kartı | "Nasıl çalışır" adımı, Çözümler sayfası |
| `hakkimizda.jpg` | 1600×1200 | Limon yeşili zeminde üç boyutlu Buaze logosu: içinde nabız çizgisi olan yorum balonu | Hakkımızda |
| `olumsuz-yorum.jpg` | 1600×1200 | İki yıldızlı siyah ve beş yıldızlı limon yeşili iki yorum balonu | Blog kapağı |
| `yorum-linki.jpg` | 1600×1200 | Ortasında tek bir limon yeşili halka olan siyah zincir | Blog kapağı ve blog paylaşım görseli |
| `cok-platform.jpg` | 1600×1200 | On küçük kutuya ince kablolarla bağlanan limon yeşili Buaze kutusu | Platform bağlantıları, Entegrasyonlar |
| `bos-stand.jpg` | 1600×1200 | Masada içinde kart olmayan ahşap kart standı | 404 ve hata sayfaları |
| `zarf.jpg` | 1600×1200 | Limon yeşili mühürlü siyah zarf | İletişim |
| `zaman.jpg` | 1600×1200 | Bir dilimi limon yeşiliyle işaretlenmiş siyah masa saati ve yanında üç blok | Zaman kazancı hesaplayıcı (ROI) |

`mesai-kapi` panelin yazdırdığı kapı afişini gösterir
(`dashboard/attendance/_components/DoorPoster.tsx`, A4, NFC yeri açık). Afişin
düzeni ya da metni değişirse `textures.cjs`'teki `mesai-poster` de değişir ve görsel
yeniden çizilir. `mesai-telefon` ekranı `/mesai/<işletme>` sayfasının kendisidir;
sayfa saati gösterdiği için durum çubuğunun saati `statusbar.cjs`'te aynı yazılır.

Yeni bir görsel eklemek: `scenes.py`'ye sahne → `render.sh <ad>` → `SITE_IMAGES`'a
kayıt → `node scripts/generate-page-facts.mjs`.

## Paylaşım görselleri

`public/images/og/{tr,en}/<sayfa>.jpg` (1200×630): solda sayfanın kendi başlığı,
sağda görseli. `node scripts/generate-og-images.mjs <çalışan site>` sayfaların
H1'ini okuyup hepsini yeniden üretir; başlık ya da görsel değişince çalıştırın.
Hangi sayfada özel görsel olduğu `src/lib/seo/og-images.generated.json`'da durur;
olmayan sayfa (hukuki metinler) site genelindeki görseli kullanır. Blog yazıları
kapak fotoğrafını paylaşır.

## 3B kaynaklar (Poly Haven, CC0)

Model, ışık ve dokular [Poly Haven](https://polyhaven.com/license) kütüphanesinden,
CC0 lisansıyla (atıf gerekmez, ticari kullanım serbest).

- Işık (HDRI): brown_photostudio_02, comfy_cafe, decor_shop, hospital_room, hotel_room, kiara_interior, photo_studio_loft_hall, relax_inn_seaview_suite, studio_small_09, warm_bar, warm_restaurant, warm_restaurant_night, white_studio_05, wooden_lounge
- Model: BarberShopChair_01, clipboard, croissant, food_lime_01, lemon, potted_plant_04, round_spectacles, wooden_bowl_01, wooden_cutting_board
- Doku: black_oak_veneer, brown_leather, rough_linen, smoked_walnut_veneer, terrazzo_tiles, walnut_veneer, white_oak_veneer, white_plaster_02

Kart standı, telefon, fincan, tabak, kalem, POS cihazı, poşet, bina maketi, zincir,
duvar karosu, kapı, önlük, anahtarlık ve katlı keten betiklerde bizim çizdiğimiz parçalardır.

## Platform logoları (`public/platforms/*.svg`)

Dosya adları sabittir: panel (`PlatformChip`, platform sayfaları) ve pazarlama (`PlatformLogo`) aynı dosyaları okur. Logolar elle çizilmez; resmi kaynaktan alınıp 40×40 kareye yerleştirilir (raster olanlar 96 px PNG olarak SVG içine gömülüdür). Üretim betiği: oturum içi `mklogos.cjs` (yeniden üretmek için aynı kaynakları kullanın).

| Dosya | Kaynak |
|---|---|
| `google.svg` | Google kimlik düğmesindeki resmi dört renkli "G" (vektör) |
| `yemeksepeti.svg` | yemeksepeti.com site ikonu (pembe zemin, beyaz "y") |
| `getir.svg` | Google Play "getir" uygulama ikonu |
| `trendyol-go.svg` | Google Play "Uber Eats Trendyol Go" uygulama ikonu (tgoyemek.com ile aynı) |
| `tripadvisor.svg` | Google Play Tripadvisor uygulama ikonu |
| `booking.svg` | Google Play Booking.com uygulama ikonu |
| `airbnb.svg` | Google Play Airbnb uygulama ikonu |
| `yandex.svg` | Wikimedia Commons `File:Yandex_icon.svg` (vektör) |
| `yelp.svg` | Google Play Yelp uygulama ikonu |
| `foursquare.svg` | Simple Icons (CC0) Foursquare işareti, marka rengi `#3333FF` |

Marka logoları yalnız "bu platformla çalışır" bilgisini göstermek için kullanılır; logo değiştirilmez, kırpılmaz, başka anlam yüklenmez.
