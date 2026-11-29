# Kalan işler

Bu dosya yarım kalan işleri tutar. Bir iş bitince satırını sil; yeni iş çıkarsa ekle. Her madde tek başına alınabilecek kadar küçük yazılır.

Son güncelleme: 2026-11-29

## Devam eden plan (2026-11-29 oturumu)

Kullanıcı isteği: pazarlama sayfaları, paneller ve kalan her şey incelensin; tanıtım bölümleri estetik olarak ince ayarlansın; tanıtılmayan özellikler için sayfa açılsın; site Google dostu olsun; gereksiz ve ölü kod silinsin. Her parça ayrı PR olarak main'e gider.

- [x] **PR 1 — Ölü kod + içerik doğruluğu.** Silinen dosya ve sınıflar CLAUDE.md §34.5 (2026-11-29). Düzeltilen iddialar: e-postasız geri bildirime yanıt yazılamaz (eskiden "panelde kayıt olarak kalır" yazıyordu), menü 7 tema değil 12 stil, CSV dışa aktarma 90 günle sınırlı değil, müşteri formunda kampanya izni yok.
- [x] **PR 2 — Tanıtılmayan özellikler için sayfalar.** `/features/qr-codes`, `/features/google-reviews`, `/features/multi-location`; katalog, menü, alt bilgi, ana sayfa ürün kartları (3 sekme), `llms.txt`, site haritası.
  - [ ] İsteğe bağlı: `/features/customers` (müşteri listesi, müşteri grupları, CSV). Bugün yorum yönetimi sayfasında bir kart olarak anlatılıyor; ayrı sayfa için arama hacmi düşük.
- [ ] **PR 3 — Tanıtım bölümlerinde estetik ince ayar.** Ana sayfa bölümleri, `FeaturePageLayout`, özellik maketleri (`features/_components/mocks.tsx`), sektör şablonu. 1440 ve 390 px ekran görüntüsüyle kontrol.
- [ ] **PR 4 — Google dostu kontrol.** Site haritası, canonical, hreflang, JSON-LD, başlık/açıklama uzunlukları, iç bağlantılar, kırık bağlantı taraması (üretim derlemesiyle).

## Bilinen ama bu planın dışında kalanlar

- Analitik sayfasındaki AI içgörüleri önbellekten otomatik üretiliyor (AI yalnız istekle kuralının dışında, §15). Ürün kararı bekliyor.
- Tablo/kolon kaldırma: şemadan çıkmış `subscription_plans.dodo_product_id`, `dodo_webhook_events` ve kampanya modelleri için ayrı DROP migration'ı (onay gerekir).
- Supabase ve Upstash geri dönüş penceresi bitince (Supabase 2026-12-08, Upstash 2026-12-09) env'ler, `@supabase/supabase-js`, `@upstash/*` paketleri ve `src/lib/legal/subprocessors.ts` `TRANSITION` kaldırılır.
- Sunucu dışı yedek (R2 / B2) kullanıcının hesabını bekliyor.
