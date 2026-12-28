# CLAUDE.md — Proje Referans & AI Rehberi

Bu dosya, gelecek AI oturumlarının (Claude veya başka) bu projeyi **doğru varsayımlarla** geliştirebilmesi için hazırlanmıştır. Yeni bir göreve başlamadan önce ilgili bölümü oku.

> **TR/EN notu:** Ürün kullanıcıları TR. Kod & yorum EN+TR karışık. UI metinleri genelde TR; `locale` parametresi destekliyorsa EN yedeği var.

---

## 1. Proje Kimliği

**Buaze QR Feedback & Restaurant Reputation Management SaaS** — Restoranların müşterilerinden QR kod üzerinden geri bildirim toplamasını, düşük puanları filtreleyip yüksek puanları Google Maps / Yemeksepeti / Getir / Trendyol GO gibi platformlara yönlendirmesini sağlayan çok kiracılı bir platform.

### Ana akış
1. Müşteri masada QR'ı okutur → `/r/:slug?table=...&platform=...`
2. Puan verir (+ opsiyonel açıklama)
3. Eşik ve üzeri (varsayılan 5★, isteğe bağlı 4★) → seçilen platforma yönlendirilir (Google/Yemeksepeti/Getir/Trendyol)
4. Eşiğin altı → yalnız dahili form, yorum sayfası bağlantısı gösterilmez; restoran sahibi panelinde görür (§19.1.3)

---

## 2. Tech Stack (hızlı bakış)

| Alan | Seçim | Not |
|---|---|---|
| Framework | Next.js 15 (App Router, `src/app`) | Vercel Deployment |
| Dil | TypeScript (strict, ama `ignoreBuildErrors: true` — dikkat) | |
| DB | PostgreSQL 17, **Coolify'da uygulamayla aynı sunucu** (2026-11-24, §55; önce Supabase) | `DATABASE_URL` + `DIRECT_URL` iç ağ adresi (`buaze-postgres`) |
| ORM | Prisma 6 | Vercel build'de `prisma migrate deploy`; `npm run db:push` sadece lokal scratch DB |
| Auth | Custom JWT (`jose`) + httpOnly cookie | `src/lib/auth.ts` — edge compatible |
| Auth (Google Sign-in) | Firebase Web SDK (`firebase`) | `src/lib/firebase-client.ts` + `firebase-admin.ts` — sadece Google OAuth için, primary auth değil. `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=www.buaze.com` (2026-11): giriş penceresi `/__/auth/*` proxy'si ile kendi alan adımızda açılır; `buaze-c9039.firebaseapp.com` olursa iPhone'da "missing initial state" hatası çıkar (Safari/Chrome iOS üçüncü taraf depolamayı ayırır). `https://www.buaze.com/__/auth/handler` OAuth istemcisinde kayıtlı. |
| UI | Tailwind v4 (PostCSS) + lucide-react (ikonlar) | Elle yazılmış bileşenler + Radix UI primitive'leri (`@radix-ui/react-dialog`, `dropdown-menu`, `tabs`, `tooltip`, `popover`, `select`) headless infrastructure |
| Server-state | `@tanstack/react-query` | Admin/dashboard fetch dağınıklığı için cache + dedup + retry. `<QueryProvider>` panel layout'unda (`src/app/[locale]/dashboard/layout.tsx`, CLAUDE.md §27) |
| Charts | recharts | |
| Görsel işleme | sharp (WebP dönüşüm + resize) | |
| QR | qrcode | `/api/restaurants/[id]/qr` |
| Mail | Resend HTTP API | `src/lib/email.ts` — SMTP yok, fetch tabanlı |
| Hata izleme | `@sentry/nextjs` | env-gated; `instrumentation.ts` + `instrumentation-client.ts` (CLAUDE.md §26) |
| i18n | `src/app/[locale]/...` + `src/lib/translations.ts` | tr / en |
| Deploy | Vercel (Production) | Otomatik Git entegrasyonu |

---

## 3. Depolama Mimarisi (2026-04 güncellendi)

| Veri | Nerede | Not |
|---|---|---|
| Veritabanı | PostgreSQL 17, Coolify'da uygulamayla aynı sunucu (§55; 2026-11-25'e kadar Supabase) | Kalıcı (tüm ana veri), günlük yedek |
| Menü ürün görselleri | **Postgres TEXT kolonu** (`menu_items.image_url`) | Base64 data URL (`data:image/webp;base64,...`) — Vercel ephemeral FS riskini atlatır. Şemada `@db.Text` ile zorlanır (2026-04 audit fix). |
| Menü logosu | **Postgres TEXT kolonu** (`restaurants.menu_logo_url`) | Aynı şekilde base64 data URL. `@db.Text` zorunlu. |
| Menü kapağı | **Postgres TEXT kolonu** (`restaurants.menu_cover_url`) + `menu_cover_version` | Raster data URL, en çok 520.000 karakter (`CoverWrite`; SVG / http yok). Herkese açık menüde yalnız `/api/menu/[slug]/img/cover?v=<menu_cover_version>` üzerinden servis edilir; sürüm, kapakla birlikte yazılan sha1 önekidir, böylece sayfa blob'u hiç yüklemez. |
| Menü tasarımı | **JSONB** (`restaurants.menu_design`) | v2: `{ v: 2, design, options?, tagline? }` (tasarım kimliği + o tasarımın seçenekleri + slogan). `readMenuDesign` ile okunur (hiç fırlatmaz; eski v1 stil satırları varsayılan tasarım olur, sloganı korunur), yalnız `MenuDesignWriteSchema` ile yazılır, kayıtta normalize edilir. SQL `NULL` = varsayılan tasarım; NULL yazarken `Prisma.DbNull` (asla `JsonNull`). `menu_theme` kolonu artık okunmaz (§12.2). |
| Site ayarları görselleri (logo, favicon, paylaşım) | **Postgres `stored_files` (bytea)** → `GET /files/[...path]` | `src/app/api/admin/site-settings/upload` → `saveFile` (`src/lib/file-store.ts`), §55 |

### Görsel işleme akışı (menü)
- Endpoint: `POST /api/restaurants/[id]/menu/upload` (scoped, IDOR-safe, `requireRestaurantAccess` ile korunur)
- `sharp` ile resize + WebP dönüşüm: ürün görseli **720px** max (kalite 72 → 55, tavan **90 KB**), logo 512x512 cover, kapak 1600x900
- Hata kodları: `IMAGE_TOO_LARGE` / `IMAGE_UNPROCESSABLE` (UI ham sunucu metnini göstermez, `mapMenuApiError`)
- Response: `{ url: 'data:image/webp;base64,...', bytes, kind }`
- İstemci bu data URL'i `imageUrl` / `menuLogoUrl` alanına doğrudan kaydeder
- **Herkese açık menü** data URL'i HTML/RSC yükünde taşımaz: görseller `GET /api/menu/[slug]/img/[itemId]` (`itemId=logo` dahil, uzun public immutable cache, yayında olmayan menü ve http(s) olarak saklanan değer 404 no-store — yönlendirme yok, `?v=` cache buster) üzerinden servis edilir; JSON-LD'de de data URL yok

### Validation
- `src/lib/validations.ts` — `imageUrl` hem `http(s)://` URL'i hem `data:image/` prefix'li data URL kabul eder
- `data:image/` için max 300 KB (base64), diğer URL'ler max 1000 karakter
- `/api/restaurants/[id]/theme` — `menuLogoUrl` aynı kuralları uygular
- **Önemli:** Şemada `@db.Text` ile saklama bütçesi `VARCHAR(255)`'ten `TEXT`'e çıkarıldı; aksi halde 300 KB validation geçerken save sırasında sessizce kesiliyordu. Geçmiş truncated kayıtlar tespit için: `SELECT id FROM menu_items WHERE octet_length(image_url) >= 254;`

### Niçin base64-in-DB?
- Vercel serverless FS yok → diske yazamıyoruz
- Supabase Storage geçişi ayrı scope (önerilir ama şimdilik prematüre)
- Base64 bloat: 1200px WebP ≈ 100 KB binary → ~135 KB base64 → satır başına ~140 KB. 1000 ürün = ~140 MB TEXT — kabul edilir
- CDN ve cache yoksa page load daha ağır; gelecekte Storage/Blob geçişi yapılırsa data URL'ler yeniden URL'e migrate edilebilir (küçük script)

---

## 4. Kimlik Doğrulama & Roller

Üç identity tipi:
1. **Superadmin** — `AdminUser` tablosu, `role='superadmin'`. Global erişim.
2. **Manager** — `AdminUser` tablosu, `role='manager'`. `restaurantId` kadar kapsam.
3. **Restaurant Owner** — `User` tablosu, `role='restaurant_owner'`. Kendi restoranlarına erişim.

### IDOR koruması
`getPanelActorFromRequest()` `src/lib/auth.ts`'te (auth + JWT verify); `getScopedRestaurantIds()` + `canAccessRestaurant()` `src/lib/panel-access.ts`'te (route'a bağımsız scope helper'ları). Bu üçünü **her yeni API route'unda** kullan. `/api/feedback/*` ve `/api/restaurants/*` için zorunlu.

Örnek pattern (`src/app/api/feedback/counts/route.ts`'e bak):
```ts
import { getPanelActorFromRequest } from '@/lib/auth';
import { getScopedRestaurantIds } from '@/lib/panel-access';

const actor = await getPanelActorFromRequest(req);
if (!actor) return NextResponse.json({ error: 'Yetkisiz' }, { status: 401 });
const scopedIds = await getScopedRestaurantIds(actor);
where.restaurantId = { in: scopedIds };
```

### JWT fallback
`src/lib/auth.ts:getSecret()` artık production'da `JWT_SECRET` set edilmemişse **throw eder** (Adım 1 audit fix, PR #345 — §37). Dev fallback hâlâ var (lokal `npm run dev` için), ama Vercel deployment'larında env yokken auth route'ları 500 dönecek. **Operatör notu (2026-05)**: `JWT_SECRET` Vercel project env'inde Production + Preview + Development scope'larında zaten set; bu fix sadece "env unutulmuş bir deploy"u kapatır, mevcut deploy'ları etkilemez.

---

## 4.5 Admin Terminoloji (Kanonik)

Stripe/Linear/Vercel disiplini — her entity için tek terim. **"Üyeler" süperadmin tarafında ASLA kullanılmaz** (muğlak: User mu, TeamMember mı, AdminUser mı?).

| Sidebar | URL | Kaynak tablo | Anlam |
|---|---|---|---|
| **İşletmeler** | `/admin/members` | `User` (`role='restaurant_owner'`) | SaaS müşterileri (ödeyen/trial restoran sahipleri) |
| **Yöneticiler** | `/admin/users` | `AdminUser` (`role='manager'\|'superadmin'`) | Buaze iç ekibi + restoran operatör hesapları |
| **Müşteriler** | `/admin/customers` | `Feedback` (KVKK-onaylı, dedupe) | İşletmelerin son-müşterileri — QR'dan form dolduranlar |

> **Owner panelindeki ekip ayarları** (`/dashboard/account`, Ekip bölümü) ayrı scope: işletme sahibinin kendi ekibi (`TeamMember`). Sidebar label **Ekip**, "Üye davet et" butonu burada doğru.

**API URL'leri değişmedi** (backward compat):
- `/api/admin/members` → User CRUD
- `/api/admin/users` → AdminUser CRUD
- `/api/admin/customers` (+ `/export`) → Feedback-derived; `restaurantId/range/search/hasEmail/hasPhone/hasComment/page/limit` query, `{ data, meta, summary }` response, IDOR `getScopedRestaurantIds`
- **Müşteri dedupe:** `(restaurant_id, COALESCE(lower(email), phone))` — anonim (email+phone null) feedback listede yer almaz

`translations.ts` key'leri: `businesses`, `admins`, `customers` (kanonik) + `users` (legacy backward-compat).

---

## 5. Platform Sistemi (Yorumları Ayrıştırma)

Müşteri QR'dan gelirken URL'de `platform` parametresi taşıyor: **10 yorum platformu** — `google | yemeksepeti | getir | trendyol_go | tripadvisor | airbnb | booking | yandex | yelp | foursquare` (§38.52 closure'da Yelp + Foursquare eklendi, NA/EU pazarları için). Konaklama segmenti (otel) için `tripadvisor | airbnb | booking`, TR pazarı arama alternatifi için `yandex`, US/CA için `yelp`, geo-check-in için `foursquare` desteklenir. Bu değer:
- `Feedback.platform` sütununa yazılır
- İstatistiklerde `groupBy({ by: ['platform'] })` ile ayrıştırılır
- QR oluştururken `QrGeneration.platform` olarak da kaydedilir (history için)
- CSV exportta "Platform" sütununda pretty label ile görünür

Renkler & label haritası şu dosyalarda tekrarlanıyor (ortak modüle çıkarma kararı: **hayır** — abstraction kaçınma ilkesi):
- `src/components/admin/FeedbackTable.tsx` → `PLATFORM_CONFIG`
- `src/components/panel/qr/qr-shared.ts` → `QR_PLATFORM_TO_CHIP` + `QR_PLATFORM_LABELS` (QR kartı + owner/admin QR listesi, 10 platform)
- `src/app/admin/qr/page.tsx` → `PLATFORM_BADGE`

Yeni bir platform eklemek gerekirse (CLAUDE.md §19.4.3 paterni): `PROVIDER_DOMAINS` + `PROVIDER_LABELS` + `PROVIDER_MAP` + `PLATFORM_ID_TO_PROVIDER` + `PROVIDER_FIELDS` + (varsa) `PATH_RULES` + `VALID_PROVIDERS` + `qr-shared.ts QR_PLATFORM_LABELS/TO_CHIP` + `SECTOR_PLATFORMS` + `prisma/schema.prisma` `Restaurant.{provider}Url`/`{provider}Enabled` field + QR public akışına (`/r/[slug]`).

### 5.1 Google Maps / Business Profile entegrasyonu (2026-05)

Owner panel `Platform Bağlantıları` sekmesinde iki Google katmanı var:

1. **Places API (New)** — işletme arama + `placeId` seçimi. Env: `GOOGLE_MAPS_API_KEY` (server-only, `NEXT_PUBLIC_` yok). Key Google Cloud'da sadece **Places API (New)** ile restrict edilmeli. Seçim sonrası `Restaurant.googlePlaceId` ve `Restaurant.googleReviewUrl = https://search.google.com/local/writereview?placeid=...` kaydedilir.
2. **Google Business Profile OAuth** — gerçek Google yorumlarını çekme ve yorumlara cevap yazma. Env: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`; scope `https://www.googleapis.com/auth/business.manage`. Token `GoogleIntegration` modelinde user/workspace seviyesinde saklanır; restoran→Google location eşleşmesi schema değiştirmemek için `GoogleIntegration.locationsJson.restaurantLocations[restaurantId]` altında tutulur.

Admin gate:
- `Restaurant.googleReviewManagementEnabled` (`google_review_management_enabled`, default `false`) işletme bazlı ana şalterdir.
- Places araması / review link üretimi bu flag'den bağımsız kalır.
- Google Business Profile konum senkronu, yorum listeleme, **AI ile cevap ver** taslağı ve Google'a public reply gönderme bu flag kapalıyken API seviyesinde `GOOGLE_REVIEW_MANAGEMENT_DISABLED` döner.
- Admin detay ekranı `/admin/restaurants/[id]` içindeki "Google yorum yönetimi" toggle'ı bu alanı yönetir.

Endpoint'ler:
- `POST /api/restaurants/[id]/google/places/search` — Places Text Search (Zod + canWriteRestaurant + rate limit)
- `POST /api/restaurants/[id]/google/places/select` — `placeId` → review URL kaydı
- `GET /api/restaurants/[id]/google/business/status` — config/connection/selected location
- `GET /api/restaurants/[id]/google/business/locations` — Business Profile account/location sync (CLAUDE.md §5.1.1 quota strategy: 30 sn TTL + `?force=true` bypass + per-restaurant rate limit 6/dk + empty-cache 429 → 200+warning graceful degrade + UI auto-retry on countdown)
- `POST /api/restaurants/[id]/google/business/locations/select` — restoranı GBP location'a eşler
- `GET /api/restaurants/[id]/google/business/reviews` — seçili verified location yorumlarını listeler
- `POST /api/restaurants/[id]/google/business/reviews/reply` — Google review reply update
- `POST /api/restaurants/[id]/google/business/reviews/draft` — mevcut Pulse AI draft helper'ıyla cevap taslağı

Notlar:
- Places API sadece arama / link üretimi içindir; Google yorumlarını çekmek veya cevaplamak için yetmez.
- Reviews API yalnızca ilgili Google hesabının owner/manager olduğu **verified** Business Profile location'larda çalışır.
- Google review reply public alana gider; owner metni görüp gönderir ya da kendisi açtığı otomatik yanıtla (§54 "Otomatik yanıt") gider.
- **Mimari Not (2026-05):** Google yorumları karmaşıklığı nedeniyle `Ayarlar > Platform Bağlantıları` panelinden çıkarılıp tamamen müstakil bir **`/[locale]/dashboard/google-reviews`** sayfasına taşınmıştır. İşletme sahipleri, birden fazla restoranı varsa bu yeni sayfada restoran seçebilir, yorumları tek bir listede analiz edip (AI desteğiyle) cevaplayabilir. Ayarlar sekmesinde sadece eşleştirme (bağlantı ve lokasyon seçimi) bulunur.

### 5.1.1 Google API quota strategy (2026-05)

Google'ın varsayılan kotaları çok dar ve **proje-geneli** (TÜM Buaze kullanıcıları aynı projeyi paylaşır):
- `accounts.list` → **1 istek/dakika/proje**
- `locations.list` → 10 istek/dakika/proje
- `reviews/media/Q&A` → tipik 60-300/dakika/proje

Eski akış tek "konum seç" işleminde **5-6 quota birim** yakıyordu (locations refresh + select endpoint'in `listGoogleReviews` çağrısı + sayfa mount'taki tekrar fetch + media + Q&A). 2-3 owner aynı dakikada işlem yapınca kota patlıyordu.

**Şu anki strateji (4 katman, `/api/restaurants/[id]/google/business/locations/route.ts`):**

1. **Server-side TTL (30 sn)**: `?force=true` query yoksa cache son 30 sn'den taze ve `accounts.length > 0` ise Google'a hiç gidilmez, DB cache döner. Otomatik mount fetch + sub-component remount + status polling Google quota yakmaz.
2. **`?force=true` bypass**: Sadece kullanıcı bilinçli "Konumları yenile" butonu/tekrar dene butonu basınca query'ye eklenir. Otomatik mount fetch'i (page mount + `loadInlineLocations()` auto-call from `selectedLocation === null` effect) cache kullanır.
3. **Per-restaurant rate limit (6 force/dk)**: Upstash sliding-window. Rapid click veya parallel sub-component mount'tan kotaya basmayı önler. Limit aşılırsa cache varsa stale data + `warning: 'CLIENT_THROTTLED'` dön, yoksa 429 + retry-after.
4. **Soft 429 fallback**: Google 429 dönerse (cache var ya da yok) endpoint **hep 200 + `warning: 'GOOGLE_RATE_LIMITED'` + boş/stale arrays + `retryAfterSeconds`** döner. UI sarı banner + countdown + tek-seferlik auto-retry gösterir (kırmızı hard error yerine).

> **Operatör runbook'u:** Kota `quota_limit_value: "0"` dönüyorsa (API
> etkin ama Google sıfır kota vermiş) bu bir kod sorunu değildir —
> `docs/GOOGLE_API_QUOTA_RUNBOOK.md` adım adım erişim başvurusu sürecini
> anlatır. Onay gelene kadar hiçbir owner konum göremez.

**Bonus**: `/api/restaurants/[id]/google/business/locations/select` POST artık `listGoogleReviews()` çağrısını **sadece `initialGoogleRating === null && currentGoogleRating === null`** olduğunda yapar. Rating zaten varsa quota yakmadan geçer; google-reviews sayfası mount olunca `/business/reviews` doğal olarak fresh rating'i getirir. Eski davranış her seçim için 1 quota burn ediyordu.

**UI tarafı**:
- `loadInlineLocations(force)` / `loadLocations(force)` — false default, manuel butonlar `true` geçer
- Countdown 0'a düşünce `autoRetryFiredRef` guard'lı tek-seferlik auto-retry
- "Son senkron: 2 dk önce · Önbellek" rozeti listenin üstünde — kullanıcı kaybolan kontrol hissini transparency ile geri kazanır

**Yapma:**
- Yeni Google API çağıran endpoint eklerken cache TTL'ı atlama — proje-geneli kotada her endpoint katkı yapar
- "Refresh" butonunu otomatik tetikleme (page mount, focus regain, interval polling) — her tetik bir force fetch → quota burn
- `locations/select` endpoint'inde tekrar `listGoogleReviews` veya başka quota-tüketen çağrı ekleme — happy path tek select için 0-1 quota olmalı
- Soft 429 fallback'ini "no cache" durumunda hard 429'a düşürme — UI sarı banner + auto-retry pattern kırılır

**Yap:**
- Yeni `googleBusinessFetch`-tabanlı endpoint eklerken aynı 4-katman desenini uygula (TTL + force + rate-limit + soft 429)
- Quota artışı gerekirse Google Cloud Console → "My Business Account Management API" + "My Business Business Information API" → Quotas → Request increase (24-48 saat onay)
- `cache.syncedAt` her başarılı sync'te güncel kalmalı — UI rozeti güvenilmezse owner refresh dürtüsü artar

### 5.1.2 Places profili — anında bağla + analiz (2026-10, §38.243)

**Tek sayfada tek iş (2026-12-28, §38.319)**: işletmeyi Google'da bulmak (Places, giriş gerekmez) **Google İşletme Profili** sayfasındadır; Google hesabını bağlamak (bütün yorumlar + yanıt) yalnız **Yorumlar → Google yorumları**'nda. Owner işletme adını yazar, sonuçtan birini seçer; Google puanı, yorum sayısı, en çok 5 gerçek yorum ve 6 maddelik profil kontrol listesi saniyeler içinde görünür. Business Profile (OAuth) ile yorum yanıtlama bölümü **opsiyonel** kalır, sayfanın altındadır; Business Profile kotası 0 iken (§5.1.1, §38.231) bağlan düğmesi gizlenir.

- **Yalnız Places API (New).** `googleReviewManagementEnabled` sadece yanıt özelliklerini kapatır; profil okuma her tenant için açıktır.
- **Endpoint'ler**: `GET /api/restaurants/[id]/google/places/profile` (her zaman 200; `state: ok|not_linked|unavailable|not_found|error`; `Cache-Control: private, no-store`), `POST …/places/select` (seçmeden önce ID'yi Google'a doğrulatır: 422 `PLACE_NOT_FOUND`, 503 `GOOGLE_UNAVAILABLE`; audit `owner|admin.google.place.select`), iki `places/search` route'u (sonuçta `category`; 429 `DAILY_LIMIT`, 503 `GOOGLE_PLACES_BUSY`; `GOOGLE_PLACES_NOT_CONFIGURED` HTTP 400 olarak kalır).
- **Places içeriği saklanmaz.** Kalıcı tek veri Place ID'dir (`googlePlaceId`, `googleReviewUrl`). Puan, yorum metni, yorumcu adı/fotoğrafı yalnız canlı gösterilir: tarayıcıda yalnız bellek içi 10 dk kopya; localStorage/sessionStorage/IndexedDB'ye içerik yazılmaz (sessionStorage'da yalnız "otomatik arama yapıldı" boolean'ı). Sunucuda snapshot tablosu yoktur; eklenmesi (Faz 3) yalnız operatörün Google şartları için yazılı onayından sonra yapılır.
- **Maliyet kapıları Postgres'te.** Her faturalı çağrı Google'a gitmeden `src/lib/google-places-budget.ts` `reservePlacesCall` ile `google_places_usage` sayacından tek atomik deyimle (`INSERT … ON CONFLICT … WHERE count < cap RETURNING`) rezerve edilir; DB hatası ya da geçersiz env değeri → reddet (fail-closed). Varsayılan günlük (UTC) tavanlar: Details 150 global / 30 işletme, Search 200 global / 20 işletme (`PLACES_DETAILS_DAILY_CAP`, `PLACES_DETAILS_RESTAURANT_DAILY_CAP`, `PLACES_SEARCH_DAILY_CAP`, `PLACES_SEARCH_RESTAURANT_DAILY_CAP`); en kötü durum ≈ $10/gün. `rateLimit()` (Upstash) burada yalnız yumuşak burst sınırıdır, tavan değildir (fail-open + instance-local, §14.2). Sayaç satırları günlük `platform-link-retest` cron'unun ilk adımında 7 gün sonra silinir.
- **Yanıt özelliği durumu.** `business/status` `replyAvailability` döner (`available|not_provisioned|disabled`); `Settings` anahtarı `google.business_api_state` (3 gün geçerli) kota-0 durumunu işaretler; operatör şalteri `GOOGLE_BUSINESS_REPLY_ENABLED=false`. Connect route'u kapatılmaz, gizleme yalnız arayüzdedir.
- **Owner metni jargonsuz.** Sunucu mesajları ve sağlık skoru metinleri `src/lib/google-owner-copy.ts` ve `google-business*.ts` içindedir; ham `error.message`, env adı, "kota / API / OAuth" owner'a gösterilmez (§38.233). Her Places kartında görünür "Google Maps" atfı zorunludur.
- **Sayfa yapısı (§38.319).** İki `page.tsx` ince sunucu bileşenidir (`loadGooglePageData`: düz `user_token` varsa işletmeler, `canWrite`, `placesConfigured`, Google durumu; yorum sayfasında gelen kutusunun ilk sayfası); admin / impersonation oturumunda istemci çeker. `GoogleReviewsClient` aktif işletmeyi (URL → localStorage → ilk) çözer. `PlacesProfileSection view="profile"`: `BusinessCard` (puan, Google'da aç, başka işletme seç, altında `GoogleAccountRow` = hesabın durumu ve tek bağlantı) + `ProfileChecklist` + `below` (hedef kartı); `view="reviews"`: tek satırlık `RatingStrip`. İşletme seçilmemişken iki sayfa da yalnız aramayı gösterir. Hesabın durumu tek saf fonksiyondan (`googleAccountState`, `src/lib/google-account-state.ts`): `ready | pick_location | connect | coming_soon | unavailable | plan_off | feature_off`; konum adımı tek bileşen (`GoogleLocationPicker`), seçili kayıtla aynı Place ID'li tek konum kendiliğinden seçilir. Platform bağlantıları → Google (`GoogleBusinessIntegrationPanel`) yalnız işletme seçer ve yorum linkini tutar; hesap bölümü yalnız admin görünümünde. Otomatik faturalı arama yalnız bu iki sayfada (`autoSearch={false}` diğerlerinde).
- **Ücretsiz profil analizi (2026-12-14, §38.299)**: `/[locale]/solutions/google-profile-check` hesapsız araç (`GoogleProfileCheck`): arama `POST /api/public/google-profile/search` (en çok 5 sonuç), analiz `POST …/check` (yorumsuz alan maskesi `PLACES_PUBLIC_CHECK_FIELD_MASK`, `fetchGooglePlaceSummary`; rapor `buildProfileCheckResult`, `src/lib/google-profile-check.ts`, resmi "siz" metni). Koruma `src/lib/google-profile-check-server.ts`: başka siteden istek 403, IP başına 8/10 dk + 30/gün, reCAPTCHA (`google_profile_search|check`), sonra `reservePublicPlacesCall` (önce `p` sayacı: `PLACES_PUBLIC_SEARCH_DAILY_CAP` 60, `PLACES_PUBLIC_DETAILS_DAILY_CAP` 40; sonra global). Sonuç yalnız React state'te; "Ücretsiz başlayın" yalnız Place ID'yi kayda taşır (`profileCheckSignupHref` → `register?next=/onboarding?place=&q=`, §19.5.1). Raporun altında Google yorum bağlantısı (kopyala + "Ücretsiz QR kartına çevirin" → `/solutions/qr-generator?review=<placeId>&name=`; `src/lib/google-review-link.ts`, QR oluşturucu yalnız Place ID okur, asla URL: başkasının sitesine QR bastıran bağlantı kurulamaz); kalıcı olarak kapanmış işletmede gösterilmez. Menü (Kaynaklar + Araçlar), alt bilgi, ana sayfa "Ücretsiz araçlar" kartı, llms.txt, site haritası, `/features/google-reviews` ikincil düğmesi.
- **Yapma**: Places içeriğini DB/log/Sentry/tarayıcı depolamaya yazma; Places çağrısını `reservePlacesCall` olmadan ekleme; kota doluyken otomatik yeniden deneme (§38.211); yorum metnine AI/NLP analizi ya da Google fotoğrafı gösterimi ekleme (şartlar).
- **Yayın kapıları (operatör)**: G1 Places şartları/saklama onayı; G2 GCP'de Places API (New) günlük kota tavanı + bütçe uyarısı; G3 gerçek Google yanıtlarıyla fixture kaydı (`tests/fixtures/google-places/` şu an sentetik; `attributions` ve `primaryTypeDisplayName` alan maskeleri doğrulanmadı); G4 Business Profile kotası onaylanana kadar `GOOGLE_BUSINESS_REPLY_ENABLED=false`.

### 5.1.3 Google İşletme Profili sayfası + "Google işletme sağlığı" (2026-12, §38.293)

`/[locale]/dashboard/google-profile`: kenar menüsünde "Yönetim" bölümünün ilk girişi (`BadgeCheck`, işletmeye bağlı link, Cmd+K). `GoogleReviewsClient variant="profile"`: Google'daki işletmeniz + profil kontrolü + puan hedefi, altında `GoogleHealthCard` ve yakındaki işletmeler (son üçü yalnız işletme seçiliyken). Yorum listesi, örnek yorumlar ve Google girişi burada yoktur; hesap satırı Yorumlar → Google yorumları'na götürür (OAuth dönüşü her zaman oraya).

- **Skor (herkese, modül gerekmez)**: `POST /api/restaurants/[id]/google/health` (Zod `.strict()`; gövde `{ ai?, places? }`, `places` yalnız sayı / boolean / enum; `?locale=en`; dakikada 60 okuma; `private, no-store`). Sunucu: Business Profile toplamları (`google_reviews`, sahibin kendi verisi), 90 günlük QR geri bildirim (§58 kuralları), bozuk platform bağlantıları → `computeHealthScore` + `getProfileRecommendations` (canlı girdi). Saf yardımcılar `src/lib/google-health.ts` (`tests/google-health.test.ts`).
- **"AI ile analiz et" (aiAnalytics modülü)**: yalnız düğmeyle (§15); modül kapalıysa `aiLocked: true` → `PlanLockedNotice module="aiAnalytics"`. İşletme başına 10 dk'da 6, `AI_QUOTAS.GOOGLE_HEALTH_WORKSPACE_DAY` 20 / `GOOGLE_HEALTH_GLOBAL_DAY` 400; hata / anahtar yok / kota → kural tabanlı metin (`source: 'rules'`). Yapay zekâya Places'ten yalnız boolean profil eksikleri gider (`googleProfileGaps`: telefon, web sitesi, saat, kategori, fotoğraf yok / az, henüz puan yok, kapalı işaretli); Google puanı, yorum sayısı, yorum metni ve iletişim bilgisi gitmez. AI çıktısı saklanmaz. Yorum karşılığı ödül öneren çıktı `violatesReviewPolicy` ile düşer.
- **Google puan hedefi** (2026-12-23, §38.312): işletme kartının altında `GoogleGoalCard`; kurallar `src/lib/google-goal.ts` (saf, testli). Gereken yorum = sayı × (hedef − puan) ÷ (5 − hedef), her yeni yorum 5★ sayılarak; "bu gidişle" süresi yalnız saklanan Business Profile yorumlarının son 90 günlük KENDİ ortalamasıyla (hedefin altındaysa "hedef uzak"). Saklanan tek şey sahibin sayısı (`restaurants.google_rating_goal`, 3,0–4,9); Places puanı sunucuya gönderilmez ve saklanmaz, kart sayfanın zaten okuduğu profili paylaşır (ek ücretli çağrı yok). `GET/PUT /api/restaurants/[id]/google/goal`; ana paneldeki "Buaze ile" kartı hedefi yazar. Kart 5 yıldız istemeye çağırmaz, kuralı açıkça söyler.
- **Yakındaki işletmeler** (2026-12-20): profil bölümünün altında, düğmeyle çalışan canlı karşılaştırma; kurallar §66.
- **Yapma**: Places yorum metnini ya da puanını AI'a gönderme; sağlık analizini sayfa açılışında çalıştırma; kart için ikinci faturalı Places çağrısı (önce `readProfileMemory`).

### 5.2 Paket & Özellik Erişimi (2026-05)

İşletme bazlı paket entitlement'ları admin tarafından yönetilir. Bu layer, ileride ücretli plan/paket sistemi otomatik atama yapana kadar superadmin'in her işletme için master şalterleri manuel yönetmesini sağlar.

- Kanonik admin endpoint: `PATCH /api/admin/restaurants/[id]/feature-access` (superadmin only). Response: `{ restaurant: { id, googleReviewManagementEnabled, pulseAiEnabled, menuEnabled, menuPublished, aiAnalyticsEnabled, externalPlatformsEnabled, updatedAt } }`.
- Master alanlar: `googleReviewManagementEnabled` (default `false`), `pulseAiEnabled`, `aiAnalyticsEnabled`, `externalPlatformsEnabled` (üçü de default `true`) + mevcut `menuEnabled/menuPublished`.
- Admin UI konumu: `/admin/restaurants/[id]` içindeki **Paket Özellikleri / Gelişmiş özellik yönetimi** kart grubu. Eski Google yorum ve menü kontrolleri burada toplanır; aynı ayar başka formda tekrar edilmez.
- `menuEnabled=false` olduğunda `menuPublished=false` yapılır ve owner menü oluşturma/düzenleme/publish API'leri server-side 403 döner. Public menü zaten `menuEnabled && menuPublished` ile görünür.
- `pulseAiEnabled=false` olduğunda owner Pulse AI ayarları kilitlenir; feedback draft/suggest-reply ve Google review draft endpoint'leri AI üretmez. Admin master kapatma anında bekleyen `FeedbackAiDraft` kayıtları temizlenir; owner tercih alanları (`enableAiDraft`, `googleAiEnabled`, `aiDraftTone`) silinmez.
- `aiAnalyticsEnabled=false` olduğunda owner analytics sayfası normal KPI/chart akışını korur; sadece AI tema çıkarımı / weekly AI insight çağrıları yapılmaz.
- `loyaltyEnabled=false` (default `true`, 2026-11, §60) olduğunda owner sadakat programını düzenleyemez, kasada damga/puan veremez (`LOYALTY_DISABLED` 403); `/l/[slug]` katılım ve kart sayfaları 404. Üyeler ve bakiyeler silinmez. Admin toggle Paket Özellikleri; plan modülü `loyalty` (Premium + Franchise).
- `attendanceEnabled=false` (default `true`, 2026-12, §68) olduğunda personel giriş çıkış yapamaz (`/mesai/<slug>` "kapalı" der), owner kayıt değiştiremez (`ATTENDANCE_DISABLED` 403) ama tabloyu indirebilir; kayıtlar silinmez. Üyelik modülüdür: her aktif abonelikte açılır, tek başına satılmaz.
- `surveysEnabled=false` (default `true`, 2026-10) olduğunda owner yeni anket oluşturamaz / yayınlayamaz / kopyalayamaz (`surveys_disabled` 403); yayındaki `/s/[slug]` linkleri 404 döner ve yanıt toplamaz. Mevcut anketler silinmez. Admin toggle `/admin/restaurants/[id]` → Paket Özellikleri.
- `suspendedByAdmin` (default `false`, 2026-10): superadmin işletmeyi duraklattığında (detay formu active→paused geçişi veya bulk "Duraklat") set edilir; owner `PUT isActive:true` → 403 `SUSPENDED_BY_ADMIN`. Superadmin yeniden etkinleştirince temizlenir. Owner'ın kendi duraklatması bu bayrağı set etmez.
- `externalPlatformsEnabled=false` olduğunda Google dışı review platformları (Yemeksepeti, Getir, Trendyol GO, Tripadvisor, Airbnb, Booking, Yandex, Yelp, Foursquare ve "Diğer") owner UI/API, QR üretimi, integration test/retest ve public `/r/[slug]` redirect resolver tarafında yok sayılır. Kayıtlı URL'ler ve owner platform tercihleri silinmez; gate tekrar açılınca kaldığı yerden kullanılabilir.
- **Plan modülleri (2026-11, §38.258)**: `SubscriptionPlan.modulesManaged` açık bir pakette `moduleKeys` (`googleReviews | pulseAi | aiAnalytics | menu | surveys | loyalty | externalPlatforms`, katalog `src/lib/plan-modules-catalog.ts`) sahibin TÜM işletmelerinde yukarıdaki şalterleri belirler: listede olan açılır, olmayan kapanır (menü kapanınca yayından kalkar, Pulse AI kapanınca bekleyen taslaklar silinir). Uygulama `applyPlanModulesForOwner` (`src/lib/plan-modules.ts`): kartla ödeme sonrası, admin fatura modalı kaydı, yeni işletme oluşturma ve paket düzenleme (`applyPlanModulesForPlan`) anlarında; yalnız aktif abonelikte. `modulesManaged=false` paketlerde şalterler eskisi gibi elle yönetilir. Admin `/admin/plans` → paket formunda modül kutuları. Dağılım (2026-12-24, §15.2): Standart `menu, surveys, externalPlatforms`; Premium bunlara ek `loyalty, pulseAi, aiAnalytics`; Franchise hepsi; satıştan kalkan paketlerin aboneleri kendi listesini korur. Kapalı modülde sahip `PlanLockedNotice` görür (hangi paketin açtığını ve fiyatını `plan-offer` ile söyler; ekip üyesine "sahibe sorun", paket zaten içeriyorsa "bize yazın"). **Ek modüller** artık satılmaz; eskiden almış kartlı abonede uygulanan liste `ownerModuleKeys(plan.moduleKeys, sub.addonModules)`; manuel abonelikte ek modül yoktur (§15.2).
- Vercel env notu: `.env.local` gitignore altında kalır. Production'da `JWT_SECRET` boş bırakılmamalı; Pulse AI gerçek model çağrısı için `OPENAI_API_KEY` Production/Preview scope'larında dolu olmalı.

### 5.3 2026-05-03 oturum notları

Bu oturumda yapılan kalıcı kararlar:
- Lokal `/Users/okanberkmanavoglu/Downloads/qrcode` checkout'u GitHub `riosenbeq/qrcode` ile commit `58ec5a6fea06bdcff150fca78dbb7752c4659f29` seviyesinde karşılaştırıldı; kod eşleşiyor.
- Sentry `SyntaxError Invalid character '\ufffd'` hatası `/tr/bilgi-guvenligi` için geldiği için public **Bilgi Güvenliği** sayfası tamamen kaldırıldı: route, legal template, footer linkleri, SEO override ve `llms.txt` referansı silindi.
- Google Maps / Business Profile MVP eklendi: Places API ile işletme arama + `placeId` seçimi, OAuth connect/callback, Business Profile konum seçimi, Google yorumlarını listeleme, AI cevap taslağı ve manuel Google reply gönderimi. Yorum yönetimi Ayarlar panelinden alınarak doğrudan sol menüde `Google Yorumları` sekmesine müstakil bir sayfa olarak yerleştirildi.
- Vercel project `qr-code` linklendi; Production + Preview env'lerinde `GOOGLE_MAPS_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` görüldü.
- Google Cloud tarafında Places API (New), My Business Account Management API ve My Business Business Information API etkinleştirildi; OAuth consent External/Testing, test users `berkokanm@gmail.com` + `hello@buaze.com`, scope `https://www.googleapis.com/auth/business.manage`.
- Güvenlik notu: Google API key server-only tutulur. OAuth client secret kullanıcı tarafından ekranda paylaşıldığı için ilk uygun zamanda rotate edilmesi önerilir.
- Sentry haftalık mailindeki `/admin/restaurants` hatası MetaMask tarayıcı eklentisi kaynaklı `app:///scripts/inpage.js` noise olarak sınıflandı; `instrumentation-client.ts` içinde MetaMask / browser-extension kaynaklı client event'leri `beforeSend` ile düşürülüyor.
- Bildirim tercihleri UI'ı Pulse toggle bileşenine taşındı; owner ve admin notification sayfalarında mobil uyumlu kart + switch düzeni kullanılır. `/api/notifications` PUT body artık Zod `.strict()` ile doğrulanır.
- Error-boundary mimarisi kalıcı hale getirildi: `src/app/global-error.tsx` artık markalı safe-mode fallback; `src/app/[locale]/dashboard/error.tsx` panel içi fallback; `src/lib/error-boundary.ts` tüm boundary'ler için Sentry tag'li raporlama + transient `network error`/`failed to fetch` otomatik tek retry helper'ı sağlar. Yeni app segment'i eklenirken global boundary'ye güvenmek yerine mümkünse segment-specific `error.tsx` ekle.
- Supabase pooler production'da `connection_limit=1` ile kullanıldığı için server-render sayfalarda aynı request içinde çoklu Prisma read batch'leri `Promise.all([...])` yerine `prisma.$transaction([...])` ile tek connection üstünden yürütülür. Owner dashboard, owner analytics, admin dashboard ve menü analytics API bu kurala geçirildi. Cron/outbound per-row isolation için `Promise.allSettled` kullanılmaya devam eder.
- Recharts `ResponsiveContainer` ölçüm uyarısı (`width(-1) height(-1)`) için `src/components/charts/MeasuredChart.tsx` eklendi. Yeni Recharts kullanımında önce pozitif `ResizeObserver` ölçümü al, sonra numeric `width/height` ile chart render et.
- Chrome DevTools'taki `chrome-extension://... content-script-start.js`, `runtime.lastError: Receiving end does not exist`, `inpage.js Failed to connect to MetaMask` satırları uygulama hatası değil; tarayıcı eklentisi gürültüsü. Ürün tarafında sadece gerçek app kaynaklı warning/error'lar fixlenir.
- Pulse AI owner auto-draft toggle'ı uçtan uca bağlandı: `enableAiDraft=false` iken yeni düşük puanlarda background draft yok, feedback seçimi otomatik suggestion üretmez, draft endpoint'i null döner ve toggle kapatılırken bekleyen `FeedbackAiDraft` kayıtları temizlenir. Manuel "Yeniden öner" bilinçli kullanıcı aksiyonu olarak çalışmaya devam eder.
- 2026-05-03 production Sentry audit: Vercel env listesinde `NEXT_PUBLIC_SENTRY_DSN` Production/Preview/Development scope'larında var, fakat `SENTRY_DSN` yok. Server/edge config artık `SENTRY_DSN || NEXT_PUBLIC_SENTRY_DSN` ile init olur; client config zaten public DSN kullanır. Bu sayede `instrumentation.ts` `onRequestError` hook'u production server hatalarını no-op bırakmaz. `GET /api/sentry-test` smoke endpoint'i bu iki DSN'den biriyle test edilir.
- 2026-05-03 Prisma deploy audit: Build script `prisma migrate deploy` akışına geçirildi; ilk baseline migration `prisma/migrations/20260503172000_init/migration.sql` mevcut schema'dan üretildi. Vercel Preview + Production DB schema diff'i boş doğrulandı ve baseline `20260503172000_init` migration metadata'sı applied olarak işaretlendi; bu işlem tablo/kolon/data değiştirmedi, yalnızca `_prisma_migrations` geçmişini başlattı.

### 5.4 2026-05-03 Production Hata Düzeltme Takip Planı

Tamamlanan PR serisi:
- PR #370: Admin **Paket & Özellik Erişimi** paneli ve owner-side entitlement gate'leri.
- PR #371: Marketing ürün linkleri düzeltildi; Yorum Yönetimi ve Analitik & Raporlar kendi detay sayfalarına ayrıldı.
- PR #372: Server/edge Sentry DSN fallback'i düzeltildi (`SENTRY_DSN || NEXT_PUBLIC_SENTRY_DSN`); Vercel Preview/GitHub CI yeşil.
- Task 2 branch `fix/prisma-migrate-deploy-build`: build script `prisma migrate deploy` kullanır, baseline migration commitlenir, Preview + Production migration status up-to-date doğrulanır.

Kalan production düzeltmeleri ayrı PR'larla, bu sırada ilerlemeli:
1. **Task 4 — Google Business retry + reauth**: `src/lib/google-business.ts` içinde tek wrapper (`googleBusinessFetch`) genişlet. 401 için refresh denemesi, rate-limit/network için 2 retry + exponential backoff, refresh başarısızsa tokenları güvenli biçimde geçersiz sayan `requiresReauth` response'u ekle. Endpoint'ler zincirleme 500 üretmemeli; Sentry event'i `tags: { integration: 'google-business' }` ile tek kez düşmeli.
2. **Task 3 — Dashboard polling azaltma**: Önce gerçek callsite'ları ölç. `NotificationBell` low-rating poll'u 60 sn; activation, integration checks ve Google status mount fetch seviyesinde. Yarı-statik endpoint'lerde owner-scoped olduğundan CDN public cache kullanma; bunun yerine client stale/refetch stratejisi veya server-side kısa private/no-store kararını explicit yaz. Hedef: aynı dashboard 5 dk açıkken API çağrı sayısını yarıya indirmek.
3. **Task 5 — `Invalid character '\ufffd'` bağlamlandırma**: Sentry issue stack/breadcrumb okunmadan kör refactor yapma. Önce issue URL'sinden failing URL/script context al; sonra yalnızca riskli `JSON.parse` yüzeylerine `try/catch + Sentry.captureException(..., extra.rawSnippet)` ekle. Secret/PII raw payload loglama.
4. **Task 6 — Sentry deprecation temizliği**: `next.config.ts` içindeki deprecated `disableLogger` ve `automaticVercelMonitors` seçeneklerini SDK 10 formatına taşı. Sadece build warning temizliği; runtime davranışı değişmemeli.
5. **Task 7 — reCAPTCHA assessment kararı**: Vercel env isimleri mevcut kodla `RECAPTCHA_ENTERPRISE_*` formatında uyumlu. Warning'in tam hata metnini structured logla; `RECAPTCHA_ENFORCE` monitor-mode kararını koru veya product kararıyla low-score reject'e geç. Bot sinyali PII içermeden loglanmalı.
6. **Task 8 — Prisma 7 upgrade**: En son ve ayrı major-version branch. Prisma 7 breaking-change rehberi okunmadan yapılmaz.

### Platform dağılımı nerede gösteriliyor?
- Analitikte "Açılan yorum sayfaları" (`src/components/dashboard/analytics/BreakdownCards.tsx`); platform başına durum ve açılma sayısı `/dashboard/platforms`'ta.

---

## 6. Dizin Haritası

```
src/
├── app/
│   ├── [locale]/              # i18n route'ları (tr/en) — marketing + dashboard
│   ├── admin/                 # Admin panel (superadmin/manager)
│   ├── api/                   # cron/, auth/, admin/, feedback/, menu/, restaurants/, newsletter/, sentry-test, dev/, ...
│   ├── r/[slug]/              # Public QR landing + feedback form
│   ├── menu/[slug]/           # Public restoran menüsü (SSR)
│   ├── global-error.tsx       # Branded safe-mode + Sentry error boundary
│   ├── global-not-found.tsx   # Unmatched URLs (no app/layout.tsx; one root layout per segment, §52)
│   ├── opengraph-image.tsx    # Dynamic 1200x630 OG image
│   ├── robots.ts + sitemap.ts # SEO
│   └── globals.css            # Pulse @theme + bz-* + pulse-* utility'leri
├── components/
│   ├── admin/                 # StatsCards, FeedbackTable, AdminSidebar, ...
│   ├── auth/                  # LoginForm, RegisterForm, ForgotPasswordForm, ResetPasswordForm
│   ├── dashboard/             # OwnerShell, RestaurantAnalyticsPanel, menu/*
│   ├── marketing/             # MarketingNavbar, MarketingFooter, MobileBottomNav, BuazeLogo, NewsletterSignup, ...
│   ├── menu/                  # PublicMenuView (tek renderer, 12 stil), parts/, menu-fonts, menu-labels, ProductDetailModal, MenuSplash
│   ├── notifications/         # In-app notification components
│   ├── panel/                 # Owner+admin paylaşılan shell parçaları
│   ├── providers/             # QueryProvider (React Query root)
│   ├── shared/                # Cross-surface küçük yardımcılar
│   └── ui/                    # bz-* primitive set: Modal, Tabs, Badge, StatCard, Field, ...
├── lib/
│   ├── auth.ts                # JWT (jose) + actor resolve + IDOR helpers
│   ├── prisma.ts              # Tek instance (HMR-safe)
│   ├── translations.ts        # tr/en string haritası
│   ├── validations.ts         # Elle validation helpers (legacy)
│   ├── menu-access.ts         # Menü erişim kontrolü
│   ├── api/                   # validate.ts (Zod helper, §28) + paylaşılan API yardımcıları
│   ├── email/                 # Pulse mail layout + templates/ + copy-loader + revisions (§21)
│   ├── email.ts + email-internal.ts  # Resend HTTP + public sender'lar
│   ├── legal/                 # KVKK / Terms / Cookie metin kaynakları
│   ├── roi/                   # ROI hesaplama yardımcıları
│   ├── seed/                  # Seed data (case-studies, blog vb. helper'ları)
│   ├── firebase-{client,admin}.ts    # Google Sign-in (sadece OAuth, §4)
│   ├── recaptcha{,-client}.ts # reCAPTCHA Enterprise score-based bot guard
│   ├── rate-limit.ts          # Upstash distributed (§14.2)
│   ├── openai.ts              # Pulse AI (§15)
│   ├── analytics-{session,heuristics}.ts  # Menu analytics (§13)
│   └── ...                    # client-image, format, help-articles, sectors, totp, vb.
├── hooks/                     # Paylaşılan React hooks
├── types/                     # Cross-cutting TypeScript types
└── middleware.ts              # Auth + locale + rate-limit gate
prisma/
├── schema.prisma              # Tüm modeller
└── seed-case-studies.ts       # Case-study seed (manuel runner)
scripts/
├── validate-env.js            # Build-time zorunlu env doğrulaması (§14.1)
├── seed-mail-templates.ts     # 40 row mail template seed (20 template × 2 locale, §21.26)
├── seed-legal-documents.ts    # Legal metinleri DB'ye seed
└── backfill-feedback-reply-source.ts  # FeedbackReply.source backfill (§21.20)
tests/
└── oauth.test.ts              # Node --test runner (§32)
```

---

## 7. Geliştirme Kuralları (bu projeye özgü)

Aşağıdakiler **bilinçli kararlar** — değiştirmek için güçlü sebep gerekir.

### ✅ Yap
- Her yeni DB sorgusunda **rol bazlı scoping** uygula (IDOR).
- Filtreleri **pure React state** ile yönet (URL searchParams değil — mevcut dashboard deseni bu).
- Client component'lerde fetch sonrası `setPage(1)` çağır (boş sayfa bug'ını önler).
- Tailwind yardımcı sınıflarını tekrarla — ortak "Button" component'i yazma (proje boyunca tutarlılık için).
- `format()` (date-fns) + `locale === 'tr' ? tr : undefined` pattern'ini kullan.
- Uzun dropdown / toolbar'larda mobilde `flex-col md:flex-row` + `w-full sm:w-auto`.
- Prisma schema değiştiriyorsan migration dosyasını commit et (`prisma/migrations/...`). Deploy migration history üzerinden yürür.

### ❌ Yapma
- Production/Preview schema değişikliği için `npm run db:push` kullanma. Bu script yalnızca lokal scratch DB içindir; kalıcı değişiklik migration olarak commitlenir.
- **Ortak abstraction'lar** (shared PLATFORM_CONFIG modülü gibi) **üç yerden fazla tekrar** olmadıkça yazma.
- **AI / otomasyon / rol refactor** ekleme — kullanıcının açıkça istediği scope'a sadık kal.
- **Disk'e yazma** — Vercel serverless ephemeral FS, `public/uploads/*` veya başka bir dizine runtime yazılmaz. Görsel/dosya akışı için §3 (base64-in-DB) veya `stored_files` (`saveFile`, §55).

### 📏 Scope disiplini
Kullanıcı genellikle **sade ve anlaşılır** ister ve "scope creep yapma" konusunda nettir. Bir görev tanımlandığında:
- Plan modunda önce onay al
- Yan temizlik (drive-by refactor) yapma
- "Belki faydalı olur" komponenti eklemeyin

---

## 8. Sık Karşılaşılan Tuzaklar

### Next.js body size limit (4MB default)
- Upload route'u dosyayı `file.arrayBuffer()` ile alıyor. 5MB client tarafı validasyonu var ama Next 15 App Router `Route Handler` default ~4MB. Gerekirse `next.config.ts` içinde experimental body size config.

### Prisma Client outdated
- Schema değiştirdin ama `prisma generate` yapmadın → TS hataları. `npx prisma generate` (Dockerfile zaten yapıyor).

### `DIRECT_URL` eksik
- `prisma migrate deploy` `DIRECT_URL` ile bağlanır; yoksa migration deploy başarısız. Coolify'da ikisi de `buaze-postgres` iç adresidir (§55), `DATABASE_URL` yalnız `?connection_limit=10&pool_timeout=20` taşır. psql bu iki parametreyi tanımaz: elle sorguda `DIRECT_URL` kullan.

---

## 9. Yeni Göreve Başlarken Checklist

- [ ] Kullanıcı dilini ayarla (mesaj TR gelirse TR cevapla).
- [ ] Hedeflenen route'u bul: `src/app/admin/...` (panel) vs `src/app/api/...` (API) vs `src/app/r/[slug]/` (public).
- [ ] IDOR scoping gerekli mi? → evet ise `getScopedRestaurantIds` kullan.
- [ ] Yeni DB alanı gerekli mi? → `schema.prisma`'da var mı kontrol et. Yoksa ekle + Prisma migration oluştur; `npm run db:push` sadece lokal scratch DB için.
- [ ] Platform ile ilgili mi? → 4 config haritasını güncellemeyi unutma.
- [ ] Dosya yükleme mi? → §3 depolama mimarisine göre davran.
- [ ] Mobil görünüm → `flex-col md:flex-row`, `w-full sm:w-auto`, `text-[10px] sm:text-xs`.
- [ ] Scope creep? → plan modu veya onay.

---

## 10. İletişim Stili (kullanıcı için)

- Kullanıcı **Türkçe** tercih ediyor. Kod konuşurken TR + teknik İngilizce karışık OK.
- **Kısa ve net** mesaj. Uzun dokümantasyon istemiyor.
- **Önemli**: Bir varsayım belirsizse sorma — önce **keşfet** (Explore/Grep), sonra ne bulduğunu söyle.
- Destructive action (force push, reset --hard, dependency kaldırma) → **önce sor**.
- Kullanıcı "iyileştir" dediğinde UI/UX açısından **sadeleştirme** bekler, özellik eklemeyi değil.


---

## 11. Marka Kimliği & Tasarım Sistemi (2026-04 Pulse)

> **2026-11-26 (§62):** pazarlama sitesi (üst menüsü `.rt-header` olan sayfalar) "Ritim" düzenine geçti. **2026-11-28:** renkler ve yazı tipleri yeniden Pulse (grafit + lime + beyaz; Clash Display + Inter + JetBrains Mono); Ritim düzeni ve ölçüleri kaldı.
> **2026-11-28 (§63, §64):** panel, `/r`, `/s`, `/l` ve `/hesap` siyah + Pulse lime paletinde: siyah `#111110` dolgu, lime `#C6F24E` vurgu, beyaz kart, `#F6F6F6` tuval; Plus Jakarta Sans, etiketli sol menü + üst hap sekmeler. 2026-11-27'de denenen mor palet ve bir gün süren Fintora yeşili (`#78FC90`) geri alındı. Pazarlama yeşil "Ritim" (§62); giriş/kayıt, onboarding ve e-postalar bu bölümdeki Pulse paletinde.

> **Özet:** 2026-04 Pulse redesign'ı ile v2 Gold/Navy/Ivory paleti **pure white + graphite + lime** sistemine geçti. Tasarım kaynağı: Claude Design'den gelen "Pulse" yönü (her yorum bir nabız).

### Renk Paleti

| Token | Hex | Kullanım |
|---|---|---|
| Pure | `#FFFFFF` | Ana yüzey (sayfa bg, kartlar) |
| Graphite | `#0A0A0A` | Ana mürekkep, text-main, sidebar, koyu butonlar |
| Lime | `#C6F24E` | Primary accent, butonlar, aktif nav, pulse vurgusu |
| Lime Deep | `#A8D62E` | Hover / pressed state |
| Lime Soft | `#EAF9B8` | Soft tint (badge bg, highlight) |
| N200 | `#EDEDED` | Border, neutral support |
| N500 | `#737373` | Muted body text |
| N800 | `#1A1A1A` | Dark secondary UI / navy replacement |

**CSS token'ları:** `globals.css` → `@theme {}` bloğunda tanımlı (`--color-brand-pure`, `--color-brand-graphite`, `--color-brand-lime`, vb.). Legacy alias'lar (`--color-brand-gold`, `--color-brand-navy`, ...) yeni palet değerlerine remap edildi — geriye dönük uyumluluk için var ama yeni kod **Pulse token'larını** kullanmalı.

**Tailwind:** Inline `bg-[#C6F24E]`, `text-[#0A0A0A]` gibi arbitrary value'lar kullanılıyor — shared PLATFORM_CONFIG modülü gibi abstraction yapılmadı (üç yerden fazla tekrar olunca değerlendirilir).

### Logo
- `src/components/marketing/BuazeLogo.tsx` — SVG bileşeni (API: `size`, `className`, `variant`: `'default' | 'on-dark' | 'on-lime'`).
- Şekil: **Yorum baloncuğu** (asimetrik, sol-alt kuyruk) + içinde **ECG nabız çizgisi** + sağ-üst köşede **lime accent kıvılcımı**. Eski lowercase `b` + checkmark tamamen değişti.
- Renk: Graphite `#0A0A0A` gövde + Lime `#C6F24E` kıvılcım (`on-dark` variant: beyaz gövde + lime; `on-lime` variant: tamamen graphite).
- **Kullanım alanları:** admin sidebar, user dashboard shell, marketing navbar & footer, auth (login/register), trial-expired. İmport'lara dokunma, sadece SVG içeriği ve variant değerleri değişti.
- `public/favicon.svg` — graphite kart içinde beyaz ECG + lime nokta.

### Font
- **Clash Display** (başlık) + **Inter** (metin) + **JetBrains Mono** (eyebrow / sayı / kod) — site geneli, owner + admin panelleri dahil (2026-11 kullanıcı kararı: seacon.gr tipografisi; Geist kaldırıldı). Hepsi `src/components/root/fonts.ts`'te, tüm kök düzenler `RootHtml` üzerinden kullanır (§52). **Türkçe harfler (2026-12-22)**: Ğ ğ İ Ş ş ve ₺ Inter'in `latin` dosyasında yoktur; `src/fonts/inter-turkish/InterTurkish.woff2`'den gelir (OFL Inter'den kesilmiş 3,4 KB; `--font-inter` = önce o, sonra Google Inter). Eskiden bu altı harf için her sayfa 85 KB `latin-ext` ön yüklüyordu. JetBrains Mono ön yüklenmez, pazarlama sayfaları hiç kullanmaz.
- **Clash Display lisansı (ITF Free Font License)**: kendi sitemizde ticari kullanım + kendi sunucumuzda barındırma serbest. **Yasak**: dosyaları değiştirmek (subset, format dönüşümü dahil), dağıtmak / herkese açık repoya koymak, fontu müşterilerin KENDİ içeriği için sunmak. Bu yüzden `src/fonts/clash-display/*.woff2` Fontshare'in resmi dosyalarıdır, bayt bayt (`next/font/local`, yalnız 500/600/700) ve repo private kalmalıdır.
- **Menü fontları (OFL whitelist, 2026-12 §38.301)**: restoran menüleri yalnız OFL ailelerini kullanır — gövde Inter (`fonts.ts`), ad yazısı `src/components/menu/menu-fonts.ts`'teki Instrument Serif (normal + italik; `preload: false`, `latin` + `latin-ext`, seçenekler literal — `next/font` spread kabul etmez). Yeni tasarım başka bir aile isterse yalnız OFL aile buraya ve `MENU_FONT_VARIABLES`'a eklenir, yığın tasarımın `src/lib/menu-designs/<id>.ts` dosyasında yazılır ve `MENU_FONT_STACKS`'e girer. Menü kökü (`data-menu-root`) `--font-menu-heading`'i yazar ve `--font-heading`'i ona çevirir; menü bileşenlerinde gövde yazısı açıkça `var(--m-font-body)` kullanır (h1..h6 aksi halde ad yazısı yazı tipini alır). Clash Display menü kapsamına asla girmez (`tests/menu-fonts.test.ts`, `tests/menu-design.test.ts`). Müşterinin içeriği olan yeni bir yüzey (menü, indirilebilir görsel / PDF, müşteri markalı sayfa) eklerken Clash Display KULLANMA.
- `globals.css` içinde `h1..h6` için CSS seçiciyle `--font-heading` + `font-weight: 500` + sıkı `letter-spacing: -0.025em` otomatik uygulanır (panelde 600, §49), body default Inter'dir.
- Clash Display weights: 500, 600, 700 (italic yok → italik başlık sentetik). Yalnız 500 ön yüklenir; 600/700 aynı ailede ayrı `localFont` çağrısıdır, kullanan sayfa indirir. Pazarlamada başlık her yerde 500. Space Grotesk weights: 400, 500, 700 (preload yok). Inter weights: 400, 500, 600, 700, 800. JetBrains Mono weights: 400, 500, 600.
- CSS variable'ları: `--font-heading` (Clash Display → Inter yedeği), `--font-menu-heading` (Space Grotesk), `--font-body` (Inter), `--font-mono` (JetBrains Mono).
- **Pulse eyebrow pattern**: `.pulse-eyebrow` utility class — JetBrains Mono, 11px, tracking 0.18em, uppercase. Küçük kategori/label chip'leri için.

### UI Stili
- **Neo-brutalist offset shadow'lar** kaldırıldı, yerine `shadow-sm/md/lg` + soft 20px offset koyu shadow'lar kullanılıyor.
- Kart border'ları `#EDEDED` (n200) olmalı; Graphite border'lar sadece buton ve high-contrast elemanlarda.
- Typography weight kademeleri: heading `font-medium` (500) veya `font-semibold` — Space Grotesk kendisi ince, bold aşırı kalın durur. Body `font-medium`/`font-semibold`. Aşırı `font-black` kullanımından kaçının.
- **Motion**: `.pulse-heartbeat` utility — 1.6s ease infinite scale(1→1.2→1). Logo accent dot, live status indicator vb. için.
- **Signature buton**: `bg-[#C6F24E] text-[#0A0A0A]` (lime CTA) veya `bg-[#0A0A0A] text-white` (koyu CTA); hover'da `bg-[#A8D62E]` / `bg-[#1A1A1A]`.

### Dokunulmayan platform brand hex'leri
`#4285F4` (Google), `#FA0050` (Yemeksepeti), `#5D3EBC` (Getir), `#06C167` (Uber Eats Trendyol Go; 2026-11'e kadar turuncu `#F27A1A` Trendyol GO) — `PlatformChip` (`src/components/ui/PlatformChip.tsx`) içinde resmi marka renkleri olarak korunur. Logo dosyaları `public/platforms/*.svg` resmi kaynaklardan (kaynak listesi `docs/design/MARKETING_IMAGES.md` → Platform logoları); dosya adları sabittir, panel ve pazarlama aynı dosyaları okur.

### Ses & Ton (Pulse Voice)
**Yap:** Net · Ölçülü · Güvenli · Doğrudan · Profesyonel Türkçe
**Yapma:** Havalı slogan · Korkutucu · Aşırı teknik · Emoji yığını
Örnek: *"Her yorum bir işarettir."* (❌ *"🚀 Yorumlarınızı devrimci şekilde yönetin!"*)

---

## 12. Menü Sistemi (2026-04 redesign)

Menü yapısı tek tip modern builder etrafında toplandı. Legacy `MenuEditor.tsx` + `MenuCategoryForm.tsx` + `MenuItemForm.tsx` **silindi**; eski admin rotası ve `/dashboard/menu` modern builder'a redirect yapıyor. `/dashboard/menu` işletme seçmez (kart ızgarası Stage 171'de kaldırıldı): `?restaurantId` ya da tek işletme → sunucu yönlendirmesi; aksi halde `MenuHubRedirect` panelin seçili işletmesini (shell → hatırlanan → ilk) çözüp builder'ı açar, bu arada builder iskeleti görünür. Shell'deki "Menü" linkleri doğrudan `/restaurants/<aktif>/menu`'ya gider.

### 12.1 Builder — Menu Studio (2026-11, §38.260)

**Rota:** `src/app/[locale]/dashboard/restaurants/[id]/menu/` — `page.tsx` (`'use client'`) `?preview=1` ise `CustomerPreviewScreen` (tam ekran müşteri görünümü, `disableAnalytics`, "Önizlemeden çık"), değilse `studio/MenuStudio`. `loading.tsx` default export `MenuBuilderSkeleton` (`dashboard/menu/loading.tsx` + `MenuHubRedirect` bu yolu import eder; yol değişmez), stüdyonun DOM'unu aynı sınıflarla kopyalar (satır geometrisi `outline/row-layout.ts`); stüdyo düzeni değişirse aynı commit'te güncellenir (§40.10). `error.tsx` `reportBoundaryError('menu-builder-error-boundary')` + `scheduleTransientRetry('menu-builder')`. Sayfa sarmalayıcı `max-w-[1600px]`.

**Klasör yapısı (`_components/`):**
- Saf modüller (node:test, React yok; testler yolları değiştirmeden import eder): `menu-merge` (yanıt birleştirme, geçici `tmp_` satırlar, taslak üst katmanı), `menu-item-form`, `menu-setup`, `menu-starter-data`, `menu-theme` (`ACCENT_SWATCHES`, ThemeSync, `themeDiff`/`isThemeDirty`), `menu-status` (Satışta/Tükendi/Gizli, tek bayraklı toplu yamalar, eksik bildirimleri), `menu-filter` (Türkçe katlamalı arama, filtre çipleri), `menu-paste`, `menu-undo` (20 kayıt, 29 dk), `menu-dnd`, `menu-bulk-price`, `menu-keys` (`e.key` tabanlı kısayollar), `menu-queue` (anahtar başına seri kuyruk + `runPool`), `menu-setup-preview`, `menu-i18n` (tek TR/EN metin modülü; `tests/menu-i18n.test.ts` eşlik testi), `menu-constants`, `menu-types`, `menu-ui` (medya sorgusu kancaları, dnd-kit sensörleri + TR duyurular, `afterMenuCloses`).
- `data/`: `menu-api` (`apiCall` + tipli uç noktalar, hatalar `mapMenuApiError`), `useMenuData` (React Query `['menu-builder', id]`, `gcTime: 0`), `useSerialQueue`, `useMenuActions` (her yazma: iyimser değişiklik → anahtar kuyruğu → API → yanıtı birleştir → geri al kaydı), `usePhotoUpload` (görsel hattı: `image/*` → `compressImage` ürün 960/0.8, logo 1024/0.85, kapak 1600/0.82 → >5 MB ret → `POST …/menu/upload` → data URL), `useThemeDraft`.
- `kit/` (Sheet, tek yuvalı Toaster + geri al yığını, SaveIndicator, storage, useMenuCopy, pencere dosya bırakma koruması), `studio/` (orkestratör, başlık, durum kartı, araç çubuğu, ViewSwitch/ModeSwitch, ContextBar, kısayollar), `outline/` (tek sürekli liste: kategori bölümleri, 3 kademeli container-query satırları, satır içi ad/fiyat, hızlı ekle, sürükle-bırak, seçim + toplu işlemler, liste yapıştır), `item/` (ürün paneli), `design/` (Görünüm), `share/` (QR), `preview/` (sağ sütun + telefon önizlemesi), `setup/` (boş menü kurulumu). `ThemeThumb.tsx` kökte kalır.

**Yayın ve geri alma modeli:** Taslak anlık görüntü yoktur — yayındaki menüde kaydedilen her değişiklik müşterilere hemen görünür; bunu durum kartı, "● Canlı" göstergesi, toast'lardaki lime nokta ve panel alt satırları söyler. Yayına al / Yayından kaldır yalnız durum kartındadır (`PATCH /menu/publish`; kaldırma tehlike onayı ister, geri alınmaz). Geri alınabilir her işlem bir geri al kaydı bırakır (oturumluk, en çok 20, 29 dk): satır içi ad/fiyat, hızlı ekle ve fotoğraf sessizdir (SaveIndicator "Kaydedildi · canlı" + kısa süreli "Geri al"), anahtarlar / silme / taşıma / toplu işlemler / yapıştırma / panel kaydı / Uygula "Geri al"lı toast gösterir; ⌘/Ctrl+Z ve araç çubuğundaki Geri al son kaydı çalıştırır. Silinen ürün ve kategoriler `POST /menu/restore` ile 30 dakika içinde döner (§12.4). Yazmalar anahtar başına seri kuyruktan geçer (`item:<id>`, `cat:<id>`, `append:<kategori>`, `order:…`, `theme`), böylece hızlı ardışık değişiklikler sunucuda doğru sırayla biter. Toplu işlemler N istek (`runPool`, 4 eşzamanlı) — atomik değildir: başarısızlar geri döner ve bildirilir, başarılılar tek geri al kaydıdır. `fetchAll` yalnız ilk yükleme, tekrar dene, kurulum sihirbazı sonrası, başarısız sıralama/taşıma ve oturum ortasında yetki kaybından sonra.

**Görünüm (tasarım, ayarlar, marka) — yerel taslak + Uygula (2026-12, §38.301):** panel üç sekmedir — **Tasarım** (katalogdaki tasarımlar, `MENU_DESIGN_ORDER`; her kart tasarımın kendi `Thumb`'ı ile sahibin adı ve taslak rengiyle çizilir; tasarım değişince o tasarımın ayarları varsayılana döner, slogan kalır, satır içi "Geri al" yalnız taslağı geri getirir), **Ayarlar** (renk: 12 adlı renk + özel renk + "Varsayılan" (null → tasarımın kendi rengi) + kontrast notu; ardından seçili tasarımın kendi seçenekleri `def.options`'tan genel `OptionGroup` ile çizilir, varsayılan nokta + "(varsayılan)" ile işaretli, varsayılan seçilince geçersiz kılma silinir; logo/kapak gerektiren seçenek o görsel yokken kapalıdır ve "Logo ekle" Marka sekmesine götürür; "Tasarımın varsayılanlarına dön"), **Marka** (logo, kapak, en çok 80 karakter slogan). Uygulanmamış değişiklik tutan sekmede nokta. Seçimler yalnız önizlemeyi değiştirir; **Uygula** yalnız değişen alanlarla tek `PATCH /theme` gönderir, toast "Geri al" önceki değerleri geri yazar (`theme` kuyruğu + ThemeSync). **ThemeSync 4 anahtar** tutar (`THEME_KEYS`: `menuAccentColor`, `menuLogoUrl`, `menuDesign`, `menuCoverUrl`; eksik anahtar asla onaylanmaz). Tasarımlar `designKey` (normalize, kanonik sıra) ile karşılaştırılır. Logo ya da kapak yüklenirken Uygula bekler. ≥1024 panel listenin yerine geçer, sağ sütun taslağı gösterir; <1024 alt sayfa. Uygulanmamış değişiklikle kapatma ve sayfadan ayrılma onay ister. Yalnız `menuEnabled && !viewer`. Admin `/admin/restaurants/[id]`: "{tasarım adı} · {n} özelleştirme" + onaylı "Tasarımı sıfırla" (`PATCH …/menu-theme { menuDesign: null }`); admin tasarım yapmaz.

**Düzenle / Servis / Önizle:** `mode: 'edit' | 'service'` izleyici başına saklanır (`buaze:menu:mode`). Servis görünümü yalnız satış durumunu gösterir (satır başına tek dokunuşla Satışta ⇄ Tükendi + Göster); ad/fiyat düzenleme, hızlı ekle, sürükleme, seçim, küçük resim yok. <1024 `ViewSwitch` (Düzenle · Servis · Önizle — Önizle telefon önizlemesini sayfada açar), ≥1024 araç çubuğunda `ModeSwitch`.

**Sağ sütun (≥1024):** müşterinin gördüğü telefon (`PublicMenuView`, bellekteki veriyle; kaydedilmemiş ürün taslağı ve uygulanmamış görünüm görünür; odaklanan ürün vurgulanır; önizlemede ürüne tıklamak onu açar; liste kaydırıldıkça bölümü izler; daraltılabilir). Bir ürün açıkken sütun `[Önizleme | Ürün]` sekmelerine döner: ürün paneli listeyi asla kapatmaz, başka satıra tıklamak o ürünü açar (kaydedilmemiş değişiklik varsa önce sorar — her kapatma yolunda). <1024 ürün paneli sağ (tablet) / alt (telefon) sayfadır, kendi `Düzenle / Önizle` sekmesiyle. **Kural:** `PublicMenuView` `document` üzerinde arama yaptığı için aynı anda yalnız BİR önizleme bağlanır (sağ sütun, ürün sayfası Önizle, Görünüm sayfası, telefon Önizle, kısa pencere sayfası).

**Boş menü:** düzenleyebilen kullanıcıya durum kartı ve araç çubuğu yerine kurulum açılır — Hazır şablonla başla (sektöre göre sıralı 9 şablon, ilk 4 görünür) / Fotoğraftan oluştur (aşağıda) / Listemi yapıştır (fiyatsız satırlar kategori olur) / Boş başla. Sihirbaz: [Tür | Yapıştır] → Kategoriler → Ürünler (isteğe bağlı) → "Menüyü oluştur" (kategoriler sırayla, her birinin ürünleri tek toplu istekte, ilk hatada durur, her zaman `fetchAll`). Yarım kurulum sekme oturumunda saklanır (`buaze:menu-setup:<id>`). Salt okunur + boş → "Bu işletmenin menüsü henüz boş."

**Fotoğraftan menü (2026-12-20, §38.305):** sahip basılı menünün en çok 4 fotoğrafını ya da en çok 8 sayfalık tek PDF'ini seçer; `POST /api/restaurants/[id]/menu/import` (multipart `files` + `locale`) menüyü Claude ile okur ve yapıştırma metni döner (`Kategori:` başlığı + `Ad fiyat` satırları). **Menüye hiçbir şey yazılmaz**: metin kurulumdaki "Listemi yapıştır" adımına (boş menü, "Fotoğraftan oluştur") ya da "Liste yapıştır" penceresine (dolu menü, başlık "Diğer" ve araç çubuğu "Ekle" menüsünde "Fotoğraftan ekle"; iki yerde de "Fotoğraftan oku" düğmesi, yeni okuma metnin altına eklenir) gider, sahip kontrol edip mevcut kategori + toplu ürün uçlarıyla onaylar. Saf kurallar `src/lib/menu-photo-import.ts` (şema `MENU_IMPORT_SCHEMA`, `normalizeImportedMenu`: adlar yazıldığı gibi, aynı adlı kategoriler birleşir, aynı satır bir kez, 30'dan uzun kategori "(2)" ile bölünür, en çok 20 kategori, fiyatsız ürünler eklenmez ama adlarıyla bildirilir, TL dışı para birimi uyarısı; `importedMenuToText` metni `parsePasteBlock` ile birebir geri okunur, testli), çağrı `src/lib/menu-photo-import-server.ts` (proje deseniyle `fetch`, model `MENU_IMPORT_MODEL` ya da `claude-opus-5-5`, efor `medium`, yapılandırılmış çıktı `output_config.format`, sunucu tarafı yedek model `fallbacks: 'default'` (API reddederse onsuz bir kez daha), dosyalar önce metin sonra; resimdeki talimatlara uyma kuralı istemde). Rota: `requireMenuModuleAccess` (yazma + menü modülü), işletme başına 10 dk'da 4, görseller sharp ile döndürülüp en çok 2576 px JPEG'e çevrilir (bozuk / HEIC açılmazsa `IMPORT_FILE_TYPE`), PDF `%PDF` imzası + sayfa sayımı, kota dosyalar geçerliyse (`AI_QUOTAS.MENU_IMPORT_WORKSPACE_DAY` 8, `MENU_IMPORT_GLOBAL_DAY` 120). Hata kodları `IMPORT_*` → `mapMenuApiError`. Arayüz `_components/import/` (`usePhotoImport`: gizli dosya girişi, `open()` dokunuşun içinde çağrılır, görseller tarayıcıda 2576 px'e küçültülür, iptal edilebilir; `PhotoImportPanel`: düğme, okuma / hata kutusu, sonuç notu). Dosyalar saklanmaz ve loglanmaz; alt işleyici amacı (`subprocessors.ts`) güncellendi. **Yapma**: okunan listeyi onaysız menüye yazma; okumayı sayfa açılışında ya da otomatik çalıştırma; açıklama / alerjen / rozet okuma vaadi (okunmaz).

**Değişmeyen sözleşmeler:** DnD `PointerSensor` 8 px + `TouchSensor` 150 ms/5 px + klavye; alternatifler ⋯ menüsü, Alt+↑/↓, dokunmatik "Sırala" modu, Kategorileri sırala sayfası. Sıralama `PATCH /menu/reorder` (`sortOrder = index`). Satır içi ve panel PATCH'leri yalnız değişen alanları gönderir; kategori değişen ürün hedefin sonuna iner (sunucu `MAX+1`). Salt okunur (`!menuEnabled || viewer`, rol yüklenene kadar iskelet): kontroller gizlenmez, devre dışı kalır. Modül kapalıyken durum kartı `PlanLockedNotice` gösterir (2026-12): menüyü gerçekten açan bir paket varsa adını ve aylık fiyatını yazar (`src/lib/plan-upsell.ts` `resolveModuleLock`), mevcut paket zaten içeriyorsa ya da hiçbir paket açmıyorsa destek e-postasına yönlendirir; ekip üyesine işletme sahibine sormasını söyler, görüntüleyiciye not göstermez. Dolu kategori silme: 409 `CATEGORY_NOT_EMPTY` + `itemCount`, onaydan sonra `?deleteItems=true`. `?edit=<itemId>` (yükleme + rol sonrası bir kez, bilinmeyen id yok sayılır) ve `?share=1` (`menuEnabled` iken bir kez) `router.replace(…, { scroll: false })` ile temizlenir. Menü QR `/menu/qr?format=png|svg` (önizleme svg 400, indirme png/svg 1200; bağlantı `X-Menu-Url` → `SITE_URL/menu/<slug>`, asla `window.location.origin`; `?source=qr` attribution; `X-Qr-Color-Adjusted` notu; `qr-colors.ts` `ensureScannableDark` kontrast tabanı 3.0). Tüm hata metinleri `mapMenuApiError`'dan geçer; ham sunucu metni gösterilmez.

### 12.2 Public menü: tasarım kataloğu (2026-12, §38.301)

**Model:** her menü tasarımı kendi çizimine sahip tam bir görünümdür; token preset'leri yoktur. 2026-12-19'da 12 eski stil (7 aile + `menu_theme`) sahibin isteğiyle tamamen silindi; yerine katalog geldi, ilk tasarım **Mavi** (`mavi`, Behance "Café Bleu" konseptinden düzen/renk/tipografi; konseptin adı, logosu, illüstrasyonu, metni kullanılmadı). Sahip yeni tasarım gönderdikçe aynı yolla eklenir.

**Dosyalar:**
- `src/lib/menu-designs/types.ts` — sözleşme: `MenuDesignDef` (etiket, kime uygun, özet, `defaultAccent`, `options[]`, saf `tokens({accent, options})` → renk rolleri + CSS değişkenleri + `themeColor` + `accentAdjusted`).
- `src/lib/menu-designs/<id>.ts` — tasarımın verisi (Mavi: `mavi.ts`).
- `src/lib/menu-design.ts` — katalog (`MENU_DESIGN_IDS`, `MENU_DESIGNS`, `MENU_DESIGN_ORDER`, `DEFAULT_MENU_DESIGN`), `readMenuDesign` (v2; v1 → varsayılan tasarım + slogan), `normalizeMenuDesign` (varsayılan seçenekler düşer, kanonik sıra, yalnız varsayılan tasarım → `null`), `designKey`, `countOverrides`, `resolveMenuDesign({ menuAccentColor, menuDesign, hasLogo, hasCover })` (logo/kapak isteyen seçenek görsel yoksa varsayılana düşer), `STYLE_VALUE_RE`, `MENU_FONT_STACKS`.
- `src/lib/menu-design-schema.ts` — `MenuDesignWriteSchema` (strict v2; tasarımın sunmadığı anahtar ya da değer 400).
- `src/lib/menu-palette.ts` — ortak renk hesabı (`mixHex`, `contrast`, `ensureAll`, `readableOn`).
- `src/components/menu/PublicMenuView.tsx` — ortak her şey (analitik, QR splash durumu, aktif kategori, ürün sayfasının açılıp kapanması ve odağın geri dönüşü) + `MENU_RENDERERS[d.designId]`'e çizim devri.
- `src/components/menu/designs/index.ts` — çizici kaydı (`Record<MenuDesignId, MenuRenderer>`; eksik tasarım derlemeyi kırar). Her tasarım klasörü `Document`, `Splash`, `Sheet`, `Thumb` verir (Mavi: `designs/mavi/`, kendi CSS'i `mavi.css`, `mv-` önekli).
- `src/components/menu/shared/` — `types.ts` (DOM sözleşmesi + çizici tipleri), `useSheetA11y` (kilit, ESC, Tab tuzağı), `useSplashDone` + `SPLASH_OUT_STYLE` (CSS solması JS olmadan da gizler), `useCategoryJump` (yalnız kendi kaydırıcısını kaydırır, önizlemede URL'e dokunmaz), `nav-jump.ts`.

**Mavi:** iki renk — sahibin rengi (varsayılan `#003FE1`) + kâğıt (`#FAFAFA` / krem / beyaz). Açılış rengin kendisi: üstte slogan (yoksa sektör) ve "İletişim" (tel:), ortada işletme adı büyük italik serif (Instrument Serif; uzunluğa göre `cqi` boyutu) ya da logo, kapak fotoğrafı, "Tam ekran"da altta kategori dizini; yapışkan kategori satırı açılıştaki dizin kaybolunca belirir (aynı adlar iki kez görünmez), etkin kategori soluk. Kategori başlığı büyük küçük harf grotesk; ürün adları sahibin yazdığı gibi (büyük harfe çevirmek `lang="tr"` altında "Flat White"ı "FLAT WHİTE" yapar; sahibin metnine `text-transform: uppercase` uygulama, yalnız sabit Türkçe etiketlere); kapak fotoğrafı ad ile dizin arasındaki boşlukta dikeyde ortalanır; fotoğraflı kategoriler kare renkli kartlar (yatay kaydırma), diğerleri şarap listesi gibi satırlar (masaüstünde bir satırın üstüne gelince diğerleri söner). Fotoğraflar "Tek renk" (gri + `screen` ile renge basılır) ya da "Doğal renk". Alt bilgide adres/iletişim/saat, "Powered by Buaze" ve dev ad yazısı. QR açılışında rengin üstünde ad + kâğıtla dolan bir bardak (kendi çizimimiz). Ürün sayfası "← geri", büyük ad, Fiyat / Açıklama / Özellikler / Alerjen bilgisi, altta fotoğraf. Seçenekler: zemin, ad yazısı (italik / düz serif / sade), açılışta ad ya da logo, açılış (tam ekran / kısa), ürünler (otomatik / liste / kartlar), fotoğraf tonu, başlıklar (küçük harf / yazıldığı gibi). Renk kuralı: kâğıt üstü yazı ≥ 4.5, soluk ≥ 3, renk üstü yazı ≥ 4.5 — açık renklerde renk üstü yazı koyu mürekkep olur, gerekirse renk biraz koyulaşır (Studio kontrast notu); `tests/menu-design.test.ts` 216 renk × 3 kâğıtta doğrular.

**Yeni tasarım eklemek:** (1) `src/lib/menu-designs/<id>.ts` (`MenuDesignDef`; OFL font gerekiyorsa `menu-fonts.ts` + `MENU_FONT_STACKS`), (2) `MENU_DESIGN_IDS` + `MENU_DESIGNS` + `MENU_DESIGN_ORDER`, (3) `src/components/menu/designs/<id>/` (`Document`, `Splash`, `Sheet`, `Thumb`, kendi önekli CSS'i) + `designs/index.ts`'e bir satır. Studio galerisi, Ayarlar sekmesi, kayıt şeması, admin özeti ve testler (`menu-render-smoke` her tasarımın her seçeneğini çizer) kendiliğinden kapsar. Referans tasarımın adı, logosu, illüstrasyonu, fotoğrafı ve metni kopyalanmaz; yerlerini işletmenin adı, logosu, kapağı ve fotoğrafları alır.

**Güvenlik:** sahipten CSS / HTML alınmaz: yalnız katalogdaki seçenek kimlikleri, normalize `#RRGGBB` ve düz metin slogan. DOM'a yazılan tek tasarım nesnesi `data-menu-root` `style`'ıdır; her değer `STYLE_VALUE_RE`'ye ya da `MENU_FONT_STACKS`'e uyar. Görseller yalnız `/api/menu/[slug]/img/[itemId|logo|cover]` üzerinden; HTML, RSC ve JSON-LD'de data URL yok.

**Yalnız container query.** `src/components/menu/**` viewport kırılımı (`sm:`/`md:`/…) kullanmaz, `@sm/menu:` … `@3xl/menu:` ve `cqi` kullanır; `${hex}AA` birleştirme, `animate-in`, `--font-heading` doğrudan kullanımı ve `dangerouslySetInnerHTML` yok (`tests/menu-components-guard.test.ts`).

**DOM sözleşmesi (her tasarım uyar; Studio ve analitik buna bağlı):** `section#cat-<id>[data-cat-id]` (tabIndex -1, yapışkan satırın altına `scroll-mt`), nav `a[href="#cat-<id>"][data-nav-id]`; `article[data-pid]` + `setProductRef` + tıklama → `onProductClick`, içinde tek `button` (odak ona döner); alerjenler her üründe kesilmeden; "Powered by Buaze"; splash ve ürün sayfası `@container` tuvalinin **kardeşidir**; kategori atlamaları `scrollIntoView` kullanmaz. `disableAnalytics` (Studio önizlemesi) analitiği ve splash'i kapatır.

### 12.2.1 Yan component'ler

- **Ürün sayfası (her tasarımın `Sheet`'i)** — ürün kartından açılır (mobilde alt sayfa, geniş ekranda merkez). Diyalog semantiği `useSheetA11y`: odak tuzağı, ESC + arka plan kapatır, kapanınca odak karta döner; açıkken tuval `inert` (yalnız mount sonrası — SSR HTML'de `inert` yok, JS çalışmazsa menü kullanılabilir kalır). Açılışta `menu_product_click`.
- **QR açılışı (her tasarımın `Splash`'i)** — `?source=qr` ile gelen müşteriye markalı splash, **overlay** olarak (tuvalin kardeşi), `useSplashDone` + `SPLASH_OUT_STYLE`. Sunucu `initialSplash` ile splash'i SSR HTML'e koyar (önce menü sonra splash yanıp sönmesi yok); istemci `replaceState` ile parametreyi siler, `initialSplash` yoksa yalnız istemci yedeği açar. Splash görünürken ürün görüntüleme sayılmaz, tuval `inert`. `prefers-reduced-motion: reduce` altında hiç splash yok.
- **`/r/[slug]/menu`** — eski magazin tarzı menü 2026-12'de silindi; `/menu/[slug]`'a kalıcı yönlendirir (sorgu parametreleri korunur).

### 12.4 Backend dikkat edilecek davranışlar

- **Item PATCH + kategori değişikliği:** Item farklı bir kategoriye taşındığında server tarafı otomatik olarak hedef kategorinin sonuna yerleştirir (`sortOrder = MAX + 1`). Aksi halde sortOrder eski değerinde kalır ve listede yanlış pozisyonda görünür. Bkz. `/api/restaurants/[id]/menu/items/[itemId]` PATCH.
- **sortOrder default:** Yeni item/kategori POST'unda `sortOrder = last + 10` kullanılır (10'luk boşluk manuel ince ayar için ama reorder sonrası `0,1,2...`'e sıkıştırılır). Small quirk, functional.
- **`parsePriceInput`:** TR (`1.234,56`), EN (`1,234.56`) ve basit formatları (`1,50` / `1.50` / `1000`) destekler. Comma varsa decimal, dotlar thousand separator; tersi de geçerli. Tek dot belirsizlik durumunda decimal kabul edilir. Bkz. `src/lib/format.ts`.
- **MenuCategory soft-delete (Sprint 3):** `deletedAt` kolonu ile mantıksal silme. `MenuItem.category onDelete: Restrict` korunur, `MenuCategory.items` cascade `deleteMany` sadece **restoran tamamen silindiğinde** çalışır (`/api/restaurants/[id]` DELETE). Tüm read sayfaları + reorder + item POST/PATCH `deletedAt: null` filtresi uygular; PATCH endpoint'i soft-deleted satırı 404 döner (zombie write koruması). **Geri alma (Menu Studio, 2026-11):** `POST /api/restaurants/[id]/menu/restore` silinen ürünleri (`{ itemIds }`, 1–100) ve kategorileri (`{ categoryId }`) **30 dakika** içinde geri getirir (`src/lib/menu-restore.ts` `MENU_RESTORE_WINDOW_MS` + `canRestore`). Kategori geri alınırken yalnızca onunla **aynı `deletedAt`** ile silinen ürünler (`?deleteItems=true` cascade'i) döner; daha önce tek başına silinmiş ürün silinmiş kalır. Süre dolduysa kategori 410 `RESTORE_EXPIRED`; ürün isteğinde geri gelmeyenler `skipped` listesinde (`NOT_FOUND` / `RESTORE_EXPIRED` / `CATEGORY_DELETED`). Gate `requireMenuModuleAccess` (viewer 403 `forbidden_role`, modül kapalı 403 `MENU_MODULE_DISABLED`), 60/dk rate limit, Zod `.strict()`, `touchMenuUpdated`. 30 dakikadan sonra soft-delete = arşivleme; geri çağırmak DB direct müdahale gerektirir. Route testi: `MENU_TEST_DATABASE_URL=<lokal db> npm test` (`tests/menu-restore-route.test.ts`; değişken yoksa atlanır).

---

## 13. Menu Analytics (2026-04)

Restoran paneline özel analitik sistemi. **Müşteriye görünmez** — tüm UI admin/owner paneli içindedir. KVKK/GDPR uyumlu (PII toplanmaz).

### 13.1 Data modeli

**Tablo:** `menu_analytics_events` (Prisma: `MenuAnalyticsEvent`)

Kolonlar: `id`, `restaurantId`, `categoryId?`, `productId?`, `eventType`, `sessionId`, `sourceType?`, `metadata?`, `createdAt`.

Index'ler (tümü `restaurantId` prefix'li):
- `[restaurantId, eventType, createdAt]` — genel groupBy
- `[restaurantId, categoryId, eventType, createdAt]` — kategori aggregates
- `[restaurantId, productId, eventType, createdAt]` — ürün aggregates
- `[restaurantId, sessionId, createdAt]` — dedupe lookup
- `[restaurantId, sourceType, createdAt]` — source filtresi

Daily rollup tabloları **yok** — ham event'ler + composite index yeterli. ~10K event/gün'e kadar raw query'ler hızlı.

### 13.2 Event türleri

| Tip | Ne zaman | Zorunlu alanlar |
|---|---|---|
| `menu_view` | Menü sayfası açıldığında | — (categoryId/productId null) |
| `menu_category_click` | Kategori nav'a tıklandığında | `categoryId` |
| `menu_product_view` | Ürün kartı viewport'a girdiğinde (IntersectionObserver, threshold 0.5) | `productId`, `categoryId` |
| `menu_product_click` | Ürün kartına tıklama / detay açılışı | `productId`, `categoryId` |
| `menu_upsell_click` | Upsell öğesine tıklama (ileride) | `metadata.relatedProductId`, `metadata.sourceProductId` |

### 13.3 Session & dedupe

- **Session ID:** `src/lib/analytics-session.ts` → `localStorage['buaze.menu.sid']` (UUID, 30 dk idle sonrası rotate). localStorage yoksa in-memory fallback (sayfa yenilenince yeni session — bu kabul edilir).
- **Client dedupe:** `useMenuAnalytics` hook `lastSentRef` Map'i + per-event window (`menu_view`: 2 dk, `category_click`: 30 sn, `product_view`: 5 dk, `product_click`: 1 dk).
- **Server dedupe:** Aynı `(restaurantId, sessionId, eventType, categoryId, productId)` tuple'ı window içinde yeniden gelirse skip edilir. Refresh abuse'a karşı.
- **Batch:** 25 event veya 4 sn delay. `pagehide`/`beforeunload`/`visibilitychange` olaylarında `sendBeacon` ile flush.

### 13.4 Attribution (sourceType)

`qr` | `direct` | `table` | `link` | `delivery`. Client tarafında `detectSourceType()` URL param önceliği ile set eder:
- `?source=qr` → `qr` (menü QR endpoint'i URL'ye ekler — `12.1` notuna bkz)
- `?table=X` → `table`
- Cross-origin referrer → `link`
- Yoksa → `direct`

### 13.5 API'ler

**Public ingestion:** `POST /api/menu/[slug]/analytics`
- Body: `{ sessionId, events[] }` — max 40 event/istek
- Rate limit: 300 event/dk/session
- **Geçersiz categoryId/productId sessizce null'a düşürülür** (phantom ID ile aggregate kirletme engeli)
- Inactive/disabled restoran → sessiz 200 (slug fingerprinting engeli)

**Admin aggregate:** `GET /api/restaurants/[id]/analytics/menu`
- IDOR: `requireRestaurantAccess` (CLAUDE.md §4)
- Query params: `range=7d|30d|90d|all`, `categoryId`, `sourceType`, `locale`
- **Category filter sadece scoped event'lere uygulanır** — `menu_view` her zaman global sayılır (aksi halde filtre aktifken 0 görünür).
- **Trend raw SQL de filtreleri respect eder** (önceki implementasyonda bug'dı, fix edildi).
- Previous-period karşılaştırması aynı filtrelerle.

### 13.6 Heuristikler

**Dosya:** `src/lib/analytics-heuristics.ts` — tüm eşikler bir yerde.

- **Low-interest:** ≥15 view + CTR ≤ %8 → status: `needs_review` (0 click), `check_description` (<%4), `low_interest` (<%8)
- **Upsell kuralları (deterministik):**
  - Beverage views / main views < %35 → "İçecekleri öne al"
  - Dessert views / main views < %35 → "Görsel/açıklama iyileştir"
  - Top 5 ürünün CTR'si düşükse → "Ürün sunumunu gözden geçir"
  - Lider ürün + zayıf beverage → "Ürüne içecek eşleştir"
- **Kategori sınıflandırma:** İsim içinde TR/EN keyword match (`içecek`, `beverage`, `tatlı`, `dessert`, `meze`…).

### 13.7 Entegrasyon noktaları

`PublicMenuView` (12 stil), `/r/[slug]/menu` (legacy), `/menu/[slug]` (SSR) — hepsi tracking'e bağlı. `disableAnalytics` prop'u admin preview'ı dışarda tutar.

### 13.8 Admin UI davranışları

**Dosya:** `src/app/[locale]/dashboard/restaurants/[id]/menu/analytics/page.tsx`

- **Window date display:** Header altında `window.start → window.end` tarih aralığı görünür (ISO → locale formatla).
- **Refresh butonu:** `fetchAnalytics()` tekrar çağırır — manuel yenileme isteyen kullanıcılar için.
- **Reset filters:** Kategori veya kaynak filtresi aktifken "Filtreleri temizle" butonu çıkar, tek tıkla ikisini de sıfırlar.
- **All-time trend:** `range=all` seçildiğinde trend chart yerine bilgilendirme kartı gösterilir (sonsuz aralık için gün bazlı seri bucket'lamak pahalı olduğundan server zaten `trend=[]` döner).
- **Mobile chart:**
  - AreaChart x-axis tick interval trend uzunluğuna göre (`≤7 gün: 0`, `≤30 gün: 5`, `>30: length/6`) — 375px ekranda etiketler çakışmaz.
  - BarChart Y-axis kategori etiketleri 14 karakterden uzunsa truncate edilir, tam ad tooltip'te görünür.

### 13.9 Retention politikası

| Veri sınıfı | Tablo | Retention | Mekanizma |
|---|---|---|---|
| Müşteri IP'si | `Feedback.ipAddress` | **90 gün** (KVKK data minimization) | `/api/cron/anonymize-ips` — `IP_RETENTION_DAYS` env override edilebilir |
| Menü analitik event'i | `menu_analytics_events` | **Süresiz** (şimdilik) | 10 restoran × 1K/gün = ~3.6M satır/yıl — ileride 90 gün raw + 180 gün rollup planı |
| Admin audit log | `admin_audit_logs` | **2 yıl** (legitimate interest) | Şu an cron yok; günde 1-2 işlem × 730 gün ≈ 1500 satır → manuel temizlik yeterli. Volume artarsa `/api/cron/prune-audit-logs` eklenir. |
| Yorum (Feedback) | `Feedback` | **Süresiz** (KVKK onaylı) | İşletmenin müşteri ilişkisi kaydı — silmek müşteri talebine bağlı |

**Cron path'leri:**
- `/api/cron/anonymize-ips` — canlı (Sprint 3)
- `/api/cron/weekly-digest` — canlı (haftalık özet)
- `/api/cron/analytics-compact` — örnek path, henüz yok
- `/api/cron/prune-audit-logs` — gerek olunca eklenecek

Tüm cron'lar `Authorization: Bearer ${CRON_SECRET}` zorunlu; Vercel Cron config ya da harici scheduler ile tetiklenir.

---

## 14. Vercel Deploy (2026-04 update)

### 14.1 Build script

`package.json`:
```json
"build": "node scripts/validate-env.js && prisma migrate deploy && next build"
```

3 adım:
1. **`scripts/validate-env.js`** — zorunlu env'leri (DATABASE_URL, DIRECT_URL, JWT_SECRET, NEXT_PUBLIC_APP_URL) doğrular; eksikse exit 1 → Vercel build başlamadan fail eder.
2. **`prisma migrate deploy`** — commitlenmiş migration history'yi uygular. Schema değişiklikleri `prisma/migrations/` altında görünür; production build sessiz data drop yapmaz.
3. **`next build`** — uygulama derlemesi.

**Defensive coding kuralı (Faz 6 sweep, 2026-04):** `prisma.X.findUnique({ where: ... })` çağrılarına **her zaman explicit `select`** ekle. Prisma'da select'siz findUnique tüm sütunları çeker; schema'da olup henüz DB'ye sync olmamış bir sütun (deploy race, manual SQL, preview env, dev branch) varsa `P2022` ile 500 atar. Explicit select ilgisiz sütunları sorgudan çıkardığı için drift'e bağışıklık sağlar.

**Faz 6'da süpürülen 11 callsite (8 dosya):**
- `admin/profile` (PUT) — `select: { passwordHash }`
- `admin/users` POST içi tx — 2 existence check, `select: { id }`
- `admin/blog/[id]` GET — tam alan listesi (admin edit form full read)
- `admin/mail-templates/[key]/[locale]` GET — tam alan listesi
- `admin/mail-templates/.../revisions/[id]/revert` — `{ templateKey, locale, content }`
- `admin/newsletters/campaigns/[id]` — GET tam alanlar; PATCH ve DELETE `{ status }` only
- `admin/login` — hotfix migration `{ id }`; auth fetch `{ id, passwordHash, role, restaurantId }`

Public path (`/api/restaurants?slug=`) zaten Faz 1'de süpürüldü (PR #118). Sweep'in dışında kalan callsite: `prisma.X.create()` — INSERT yolu zaten o anda schema↔DB ile yazıyor, SELECT-only drift senaryosu uygulanmaz.

**Yeni route eklerken:** `findUnique`'e `select: { ... }` ekle. Sonradan field eklersen `select`'i de güncelle. Lint kuralı bunu zorlamıyor; code review checklist.

**Server-render Prisma batch kuralı (2026-05-03):** Vercel/Supabase pooler `connection_limit=1` altında bir Server Component veya tek request'lik API çok sayıda Prisma read'i aynı anda başlatırsa (`Promise.all([...prisma...])`) pool queue/timeout riski artar. Sayfanın tek snapshot'ını üretmek için bağımsız read batch'lerinde `prisma.$transaction([...])` kullan; bu tek connection üstünden sıralı ve tutarlı çalışır. Gerçek paralellik gereken outbound HTTP, cron per-row isolation veya kullanıcı aksiyon batch'lerinde `Promise.allSettled` pattern'i korunur.

**Self-host bağlantı havuzu ve paralel okuma (2026-11, §38.263)**: production Coolify'da tek uzun ömürlü Node örneği ve `connection_limit=10`. **2026-11-24'ten beri veritabanı aynı sunucuda (§55), sorgu ~1 ms**; aşağısı Supabase dönemine (ve geri dönüş penceresine) ait: sunucu Frankfurt'ta (Vultr), veritabanı Supabase us-east-1'de: tur başına ~95 ms. 6543 + `pgbouncer=true` (işlem havuzu) Prisma'ya sorgu başına ~5 tur yaptırıyordu (~470 ms); 2026-11-24'ten beri `src/lib/database-url.ts` `resolveDatabaseUrl` saklı `DATABASE_URL`'den oturum havuzu adresini (5432, `pgbouncer` yok, `connection_limit` ≤ 5) üretir, sorgu başına tek tur (~95 ms, sunucuda ölçüldü). Geri alma: Coolify'da `DATABASE_POOL_MODE=transaction` + yeniden başlat (sırrı değiştirmeden). `next build` (çok işçili ön render) işlem havuzunda kalır: oturum havuzu en çok 15 istemci alır, işçiler bunu aşıp derlemeyi düşürdü (EMAXCONNSESSION). Prisma istemcisi üretimde de `global`'de tekil tutulur. Kalıcı çözüm veritabanını Frankfurt'a (eu-central-1) taşımak (tur ~1 ms). Array `$transaction([...])` okumaları sırayla + BEGIN/COMMIT çalıştırır (N+2 tur). Sıcak panel yollarında bağımsız okumalar `readAll([...])` (`src/lib/db-batch.ts`, en çok 5 eşzamanlı, Prisma sorguları tembel olduğu için gerçek sınır) ile çalışır; tutarlı tek anlık görüntü gereken okuma ve yazmalar `$transaction`'da kalır. Asıl kazanç yine sorgu sayısını azaltmaktır.

**Error boundary kuralı (2026-05-03):** Root `global-error.tsx` son güvenlik ağıdır; normal ürün akışları için segment bazlı `error.tsx` tercih edilir (`/[locale]/dashboard`, `/admin`, public QR/menu gibi). Tüm boundary'ler `reportBoundaryError(boundary, error)` ile Sentry'ye `boundary` tag'i yollar. Transient `TypeError: network error`, `failed to fetch`, `fetch failed`, `load failed` vakalarında `scheduleTransientRetry(...)` ile route başına 30 saniyede en fazla 1 otomatik retry yapılır; kalıcı hatada kullanıcıya `Tekrar dene` + güvenli dönüş CTA'sı gösterilir.

**Zorunlu Vercel env var'ları:**
- `DATABASE_URL` — Coolify Postgres iç adresi + `?connection_limit=10&pool_timeout=20` (§55)
- `DIRECT_URL` — aynı adres, parametresiz — Prisma migrations bunu kullanır. **Yoksa build fail eder.**
- `JWT_SECRET` — auth token signing
- `NEXT_PUBLIC_APP_URL` — QR URL'lerinde kullanılır

**Opsiyonel:**
- `OPENAI_API_KEY` — Pulse AI yanıt önerileri için (§15). Yoksa endpoint deterministik şablona düşer, UI çalışmaya devam eder.
- `OPENAI_MODEL` — Varsayılan `gpt-4o-mini`.
- `SENTRY_DSN` veya `NEXT_PUBLIC_SENTRY_DSN` — error tracking (§26). Server/edge runtime `SENTRY_DSN || NEXT_PUBLIC_SENTRY_DSN` ile init olur; client yalnızca `NEXT_PUBLIC_SENTRY_DSN` kullanır. Yoksa SDK no-op çalışır. Vercel Sentry Marketplace integration source-map upload için ayrıca `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` sağlayabilir.
- `NEXT_PUBLIC_FIREBASE_*` (4 env) — Google Sign-in için Firebase client config. Yoksa Google OAuth butonu disable, e-posta+şifre auth çalışmaya devam eder.
- `FIREBASE_AUTH_PROXY_TARGET` — `next.config.ts` rewrite hedefi (Firebase Auth proxy). `__/auth/*` ve `__/firebase/init.json` path'lerini Firebase'e yönlendirir. Boşsa rewrite eklenmez.
- `FIREBASE_ADMIN_PROJECT_ID` — server-side Firebase Admin SDK için.
- `RECAPTCHA_ENTERPRISE_API_KEY` + `RECAPTCHA_ENTERPRISE_SERVICE_ACCOUNT_JSON` + `RECAPTCHA_ENTERPRISE_PROJECT_ID` — reCAPTCHA Enterprise score-based bot koruması (`src/lib/recaptcha.ts`). `RECAPTCHA_ENFORCE='true'` set edilince düşük skorlu istek reddedilir; default `false` (sadece skor logla).

### 14.2 Rate limit (Upstash Redis + in-memory fallback)

`src/lib/rate-limit.ts` 2026-04 itibariyle **distributed**. Vercel Marketplace üzerinden Upstash Redis bağlandı (`KV_REST_API_URL` + `KV_REST_API_TOKEN` env'leri); env yoksa eski in-memory `Map` davranışına otomatik geri düşer (lokal dev intacta). Sliding-window algoritması (`@upstash/ratelimit` `Ratelimit.slidingWindow`) — fixed-bucket'ın "boundary'de iki kat istek" exploit'ini engeller. Ratelimit instance'ları `${max}:${windowMs}` key'iyle cache'lenir, RTT/maliyet düşürülür.

**Public API değişti:** `rateLimit(key, max, windowMs)` artık `Promise<RateLimitResult>` — tüm caller'lar `await` etmeli (mevcut 21+ caller toplu güncellendi). `blockKey` / `isBlocked` / `resetRateLimit` in-memory only kaldı (admin-login ve özel akışlar için yeterli).

**Fail-open:** Upstash 800ms timeout veya hata atarsa in-memory fallback'e düşer + console.error logu. Site'ı offline rate-limit backend kuyruğunda boğmamak için bilinçli karar.

**Wired endpoints (bu PR):** `/api/feedback` POST'a Upstash ön-katmanı eklendi (5/dk/IP — DB rate limit (3/10dk) hâlâ ikinci kat). `/api/contact` POST'una rate limit eklendi (3/10dk/IP — Resend mail spend kontrolü). Diğer mevcut caller'lar zaten in-memory kullanıyordu, otomatik distributed'a geçti.

**Yapma:** Upstash key'lerini istemci bundle'ına geçirme — server-only (env prefix `NEXT_PUBLIC_` yok). Read-only token (`KV_REST_API_READ_ONLY_TOKEN`) henüz consume edilmedi ama gelecek cache okumaları için Vercel integration tarafından provisioned, dokümante edildi.

**Yap:** Yeni public POST endpoint'i eklerken `await rateLimit('endpoint:ip:${ip}', N, windowMs)` ile en başta gate koy. Mail/SMS gibi side-effect'li akışlarda kapsayıcılık kritik (her istek = 1 Resend send credit).

---

## 15. Buaze Pulse AI (OpenAI)

Yorum yanıt taslağı için "Taslak oluştur" butonu (`/admin/reviews` + `/[locale]/dashboard/feedbacks`).

- **Helper:** `src/lib/openai.ts` — `hasOpenAIKey()` + `chatCompletion()`; `fetch` tabanlı, `openai` SDK dep YOK (§7).
- **Endpoint:** `POST /api/feedback/[id]/suggest-reply`
  - IDOR: `getPanelActorFromRequest` + `canAccessRestaurant`
  - Rate limit: **30 istek / dk / workspace owner** (`resolveOwnerUserId(actor)` ile keylenir — team member'lar bypass yapamaz)
  - Body: `{ locale?: 'tr' | 'en'; tone?: 'warm' | 'formal' | 'apologetic'; autoDraft?: boolean }`; diğer her şey Prisma'dan. `autoDraft:true` yalnız otomatik inbox fallback'i için kullanılır ve `enableAiDraft=false` ise `409 auto_draft_disabled` döner.
  - Response: `{ feedbackId, suggestion, source: 'openai' | 'template' | 'template-fallback' }`
- **Fallback:** `OPENAI_API_KEY` yok / API hata → `buildReplyTemplate()` tek satır + `[fill in]` placeholder döner. UI'da gri "ŞABLON" rozeti, lime "AI" rozeti.
- **Prompt:** Restoran itibar uzmanı, 2-4 cümle, max 80 kelime, ücretsiz ikram önerme, emoji yok. Model `gpt-4o-mini` default (env: `OPENAI_MODEL`).
- **Maliyet:** ~400 token / öneri ≈ $0.0001. 10K öneri/ay = $1.
- **Güvenlik:** Anahtar yalnız server-side (`process.env.OPENAI_API_KEY`); `NEXT_PUBLIC_` prefix yok, client bundle'a sızmaz.
- **Taslak yalnız istekle (2026-11-28, kullanıcı kararı):** yanıt taslağı yalnız owner istediğinde yazılır: "Taslak oluştur" / "Yeniden öner" / ton değişimi, toplu "AI taslakları", Google'da "AI ile yanıt". Yorum açmak AI çağırmaz: gelen kutusu yalnız kayıtlı taslağı okur (`GET /api/feedback/[id]/draft`, Pulse AI açıksa her zaman; `enableAiDraft`'a bakmaz). Elle üretilen AI taslağı `FeedbackAiDraft`'a kaydedilir, yoruma dönünce yeniden üretilmez. Arka plan yolları (yeni düşük puanda taslak, `feedback-autodraft` ve `google-reviews-autodraft` cron'ları, `suggest-reply` `autoDraft:true`) `autoDraftAllowed()` = `PULSE_AI_AUTO_DRAFT=on` olmadıkça çalışmaz (cron'lar `{ skipped: 'auto_draft_off' }` döner). Owner ayarlarındaki iki otomatik taslak anahtarı kaldırıldı; `enableAiDraft` / `googleAiEnabled` yalnız operatör bu bayrağı açarsa anlam taşır. Aynı kural yorum başına AI özeti için de geçerli: `AiSummaryCard` tek satır + "Özet çıkar" düğmesiyle başlar, `/api/feedback/[id]/summary` yalnız tıklanınca çağrılır. Yanıt kutusunun başlığındaki "AI taslağı" düğmesi kayıtlı taslağı kutuya aktarır, yoksa bir tane yazdırıp boş kutuya koyar (tek tık, en çok bir AI çağrısı); taslak kartı (`PulseAiSuggestionCard`) yalnız gösterecek taslak varken görünür.
- **Disable cleanup:** Owner `Pulse AI taslaklarını otomatik hazırla` toggle'ını kapattığında `/api/restaurants/[id]/ai-settings` ilgili restoranın bekleyen `FeedbackAiDraft` kayıtlarını temizler; böylece eski draft badge'leri ve otomatik prefill görünmez. (Anahtar 2026-11-28'de arayüzden kaldırıldı; API davranışı duruyor.)

### 15.1 AI Quota Guard (3-katmanlı koruma)

`src/lib/ai-quota.ts` — tüm AI çağrı yerlerine **layered daily/weekly cap**. Mevcut Upstash `rateLimit()` (CLAUDE.md §14.2) reuse, yeni dep yok. Cache miss'ten sonra çağrılır — cache hit'lerde quota harcanmaz.

**Üç katman:**
1. **Per-user/day** — sızdırılmış oturum hızlı abuse'u sınırlasın
2. **Per-workspace/day** — owner credentials sızıntısında ws-level cap
3. **Per-global/day** — site geneli "spend ceiling" (cost guard)

**Kanonik limitler** (`AI_QUOTAS` const, ai-quota.ts):
| Scope | Limit | Window |
|---|---|---|
| `SUGGEST_REPLY_USER_DAY` | 100 | 24h |
| `SUGGEST_REPLY_WORKSPACE_DAY` | 300 | 24h |
| `SUGGEST_REPLY_GLOBAL_DAY` | 2000 | 24h |
| `ANALYTICS_THEMES_WORKSPACE_DAY` | 50 | 24h |
| `ANALYTICS_THEMES_GLOBAL_DAY` | 500 | 24h |
| `WEEKLY_INSIGHT_WORKSPACE_WEEK` | 20 | 7d |
| `WEEKLY_INSIGHT_GLOBAL_WEEK` | 200 | 7d |
| `MENU_IMPORT_WORKSPACE_DAY` | 8 | 24h |
| `MENU_IMPORT_GLOBAL_DAY` | 120 | 24h |

**Kullanım pattern:**
```ts
const quota = await checkLayeredAiQuota([
  { scope: 'suggest-reply:user', identifier: actor.id, dailyLimit: AI_QUOTAS.SUGGEST_REPLY_USER_DAY },
  { scope: 'suggest-reply:ws', identifier: ownerKey, dailyLimit: AI_QUOTAS.SUGGEST_REPLY_WORKSPACE_DAY },
  { scope: 'suggest-reply:global', identifier: 'global', dailyLimit: AI_QUOTAS.SUGGEST_REPLY_GLOBAL_DAY },
]);
if (!quota.allowed) {
  // Fail-safe fallback (template/empty) — UI çalışmaya devam etsin, HTTP hata fırlatma
  return emptyResult('fallback');
}
```

**Wired callsites:**
- `/api/feedback/[id]/suggest-reply` (POST) — user + ws + global, fail durumu template fallback
- `extractThemes()` (`analytics-themes.ts`) — ws + global, fail durumu empty result (UI section gizli)
- `extractWeeklyInsight()` (`weekly-insight.ts`) — ws + global (weekly window), fail durumu empty result

**Quota aşımı yan etkileri:**
- Sentry `captureMessage` warning level — ops dashboard'da görünür
- UI graceful degrade (template / hide) — kullanıcı kırıklık yaşamaz, ertesi gün quota reset
- Rate limit (per-minute) burst protection için ayrı katman — quota daily long-tail koruması

**Yapma:**
- HTTP 429 fırlatma quota dolduğunda — UI'da AI yokken bile akış tamamlansın (fail-safe)
- Cache check'ten önce quota check etme — cache hit'te gereksiz Upstash çağrısı
- Public endpoint'lerde quota'yı atla — `/api/roi/save` (reCAPTCHA gated) gibi public AI akışlarına da global cap uygulanmalı (gelecek scope)

**Yap:**
- Yeni AI callsite eklerken: cache check → AI key check → quota check → API call sırasıyla
- Workspace identifier her zaman geçirilsin — `workspaceId` undefined ise sadece global cap uygulanır (fallback)
- AI maliyet planlama: `gpt-4o-mini` ~$0.0001-0.0005/call. Global day cap × maliyet = max günlük spend

### 15.2 Canonical billing parity (marketing /pricing ↔ admin ↔ owner)

`SubscriptionPlan` tablosu **tek source-of-truth**. Marketing `/pricing` kartları, admin `/admin/plans` editörü, admin `/admin/billing` özet kartı, owner `BillingReadOnlyCard` ve `MemberBillingModal` aynı kanonik veriden beslenir. §38.200'de canonical helper + tier FK eklendi.

**Paketler (2026-12-24, §38.314, kanonik)**: kaynak `src/lib/plan-catalog.ts`. Fiyatlar TL ve KDV dahil, yıllık = 10 ay ("2 ay ücretsiz"); kart yalnız TL çeker, dolar tutarı yalnız İngilizce sayfada görünen, kura göre yuvarlanmış fiyattır.

| Paket | Aylık | Modüller |
|---|---|---|
| **Standart** (`bzplan_standard`) | 600 TL / $12 | menü, anketler, Google dışındaki 9 platform |
| **Premium** (`bzplan_premium`, öne çıkan) | 900 TL / $18 | + sadakat kartı, Pulse AI, AI analitik (denemenin açtığı her şey) |
| **Franchise** (`contactSales`) | görüşmeyle | hepsi + Google yanıtı, sınırsız şube |

- **En düşük üyelik 600 TL** (kullanıcı kararı). Fiyat bir işletme içindir; her ek işletme 500 TL / $10, kartla en çok `SELF_SERVE_MAX_BUSINESSES` (10): `extraBusinessPriceTry/Usd`, `maxExtraBusinesses`, ödeme `?extra=N` (`clampExtraBusinesses`, `paynkolayCheckoutAmounts`), sınır = `maxBusinesses + extraBusinesses`, yenileme aynı sayıyı korur. Mesai takibi her pakettedir (`MEMBERSHIP_MODULES`, §68).
- **Tek tek modül satılmaz.** Kapalı bir modülün yolu onu açan pakettir. `module_addons` tablosu, `&modules=`, `addonModules` ve admin `ModuleAddonsManager` yalnız eskiden modül almış aboneler içindir: aynı fiyata yeniler, isterse çıkarırlar (`stillSoldAddons`, `renewalAddons`).
- **Ücretsiz kullanım paket değildir**: `FREE_TIER` (`src/lib/free-tier.ts`) tek kaynak, `subscription_plans`'ta satırı ve fiyat kartı yoktur. 14 günlük deneme bütün modülleri açar (Google yanıtı hariç). Deneme ya da ödenen dönem ödemesiz bitince hesap kapanmaz: `User.plan='free'`, bütün işletmeler açık kalır, modüller kapanır, yorumlar yalnız Google'a gider. Yeni işletme ya da modül için mevcut bütün işletmeleri kapsayan bir paket gerekir (`freeTierCoveredBusinesses`, `?payment=plan_too_small`).
- **Satıştan kalkanlar** (`RETIRED_PLAN_MATCH_NAMES`: starter, growth, general): aktif / gecikmiş abonesi kendi paketini aynı fiyatla uzatır (`planCheckoutAllowed`), dönem bitince satıştaki paketlerden seçer. Satır silinmez, `is_active=false`. Eski katalog testlerde `tests/fixtures/legacy-plan-catalog.ts`.
- **Franchise**: hiçbir yüzeyde fiyat (0 dahil) yok, kart ödemesi yok; düğme `FRANCHISE_CONTACT_PATH`. `plansByPrice` / `cheapestPlanFor` önermez, `plansFor` adını söylemek için içerir. Yönetici `MemberBillingModal` ile faturalar; bağlanınca `source='manual'`, özet ve gelir raporu fiyat türetmez.

**Geçişler (geçerli kurallar)**
- Ücretsiz kullanıma geçiş yalnız `free-tier-server.ts` `moveLapsedOwnerToFree`: panel girişi, panel API kapısı, ekip üyesi girişi, `lifecycle-emails` ve `billing-renewals` cron'ları. Sahip satırı `FOR UPDATE` kilitli tek işlem (kilit sırası abonelik → kullanıcı, settle ile aynı): araya giren ödeme kazanır, menü yayından kalkar, bekleyen Pulse AI taslakları silinir, sahibe bir kez `free-plan-started`. Yönetici aktif aboneliği olan sahibi 'free' yapamaz (`free_plan_refused`).
- Deneme sırasında ödeyen: dönem deneme bitişinde başlar, denemede açık modüller deneme sonuna kadar açık kalır (`applyModulesAfterPaidTrial`, `planChangePeriodStart`).
- Paket ya da ek işletme değişince kalan günlerin değeri yeni pakete gün olarak eklenir (`planChangeCreditDays`, en çok 365; settle ile ödeme sayfası aynı fonksiyon). Aynı paket + aynı sayı eskisi gibi üstüne eklenir.
- Bütün ödeme bağlantıları `paynkolayCheckoutHref` ile kurulur (mevcut ek işletme ve eski modülleri taşır). Oturumsuz "Kartla öde" → `/auth/register?next=` (`src/lib/safe-next.ts`).
- Ekip üyesi kendi denemesini almaz (`User.plan='team'`); erişimi sahibin durumunu izler (`src/lib/workspace-access.ts`). Süresi biten çalışma alanında panel API'leri `src/lib/plan-lapse-gate.ts` ile kapalıdır; yeni ödeme / hesap yolu eklerken izin listesine ekle. İşletme eklemede sınır `src/lib/plan-limits.ts` (403 `PLAN_BUSINESS_LIMIT`; admin ve deneme sınırsız).

**Modüllerin durumu**
- Hesabın durumu tek yerde: `accountStanding` (`src/lib/account-status.ts`: `trial | free | card | past_due | contract | unassigned | none`); Modüller, Faturalama, Hesabım ve admin aynı cevabı okur. `users.plan` paketli bir değer ama abonelik kaydı yoksa hesap `unassigned`'dır ("Paket atanmamış"): modüller açık kalır, sahip paket seçince kapanacak modülleri fiyat sayfasında görür. Yönetici sahibi paketsiz "aylık / yıllık" yapamaz (`PLAN_NEEDS_PACKAGE`).
- Karar tek yerde: `buildModuleOverview` (`src/lib/module-overview.ts`, veri `module-overview-server.ts`, `GET /api/billing/modules`). Durumlar: pakette, ek modül (eski), denemede açık, kullanılıyor (şalter elle açık), kapalı (paket açıyor ama şalter kapalı: `switched_off`, `offFrom`), kilitli, satılmıyor, erişim bekleniyor. Yüzeyler: `/dashboard/modules`, ana sayfa `ModulesHomeCard`, sayfa sonunda tek satır `ModuleTrialNote`, kapalı modülde `PlanLockedNotice`. Metin paketi adıyla söyler; "yönetici kapattı" ya da "paketinde kapalı" yazılmaz.
- **Sabitlenen şalter**: yöneticinin admin'de elle değiştirdiği modül `restaurants.module_overrides`'a yazılır, paket yeniden uygulanınca değişmez; "Pakete döndür" kaldırır (`src/lib/module-overrides.ts`). Şalteri toplu yazan her kod `applyModuleSwitchesInTx`'ten geçer.
- Deneme / dönem sonu metinleri yalnız gerçekten kapanacak modülleri yazar (`modulesClosingOn`, `afterLapseSentence`, plan seçicide `planFit`).

**Metin ve fiyat kaynağı**: "hangi paket?" sorusu `src/lib/plan-offer.ts`; deneme / ödeme sözü `TRIAL_FACTS` (14 gün ücretsiz · Kredi kartı gerekmez · Otomatik çekim yok). "İstediğiniz zaman iptal" yazma; metne sabit fiyat yazma. Paket verisi değişince katalog + yeni veri göçü (`20261226090000_standard_premium_plans` deseni) + `tests/plan-catalog-migration.test.ts` aynı commit'te. Admin "Önerilen yapıyı uygula" yalnız katalog alanlarını yazar (`catalogOwnedPlanData`); aktif abonesi olan paket silinemez (409 `PLAN_HAS_ACTIVE_SUBSCRIBERS`), kullanılan ek işletme sınırı düşürülemez (409 `PLAN_EXTRAS_IN_USE`); bütün paket yazmaları denetim kaydı bırakır.

**Yapma**: 600 TL altında paket ekleme; modülü ayrı satma ya da "modülü ekleyin" deme; ücretsiz kullanımı fiyat kartı gibi gösterme; satıştan kalkan paketi yeni sahibe önerme; Franchise için fiyat yazma. (Fiyat geçmişi: 2026-12-02 → 12-14 arasında Başlangıç 499 / Büyüme 999, sonra Genel + tek tek modül; ayrıntı §38.291–§38.313 ve git log.)

**Schema alanları (`SubscriptionPlan`)**: `priceTry` / `priceUsd` aylık liste fiyatı; `priceYearlyTry` / `priceYearlyUsd` yıllık **toplam** (boşsa formül). `toPublicPlan(row, locale)` ad, açıklama ve maddelerin dilini seçer; Türkçe yüzey TL, İngilizce yüzey USD gösterir.

**`PublicPlan` projeksiyonu (`src/lib/subscription-plans.ts`):**
- `priceMonthly`: aylık liste fiyatı (indirimsiz)
- `priceYearly`: **aylık-eşdeğer** yıllık fiyat (`Math.round(priceYearlyTotal / 12)`) — sadece kart başlığı "₺X/ay" için
- `priceYearlyTotal`: **canonical yıllık toplam** — admin override > formula `discountedMonthly × 12 × 0.8`. Marketing kartı "X TRY/yıl" satırı + billing summary tutar hesabı buradan beslenir
- `discount.discountedMonthly`: indirim sonrası aylık tutar

**Rounding disiplini (CRITICAL):**
- Yıllık toplam tutar gerektiğinde **her zaman `priceYearlyTotal`** kullan; `priceYearly × 12` **YASAK** — `Math.round(total / 12) × 12 ≠ total` rounding error'ı marketing × 12 ≠ admin'in yazdığı tutar bug'ına yol açar.

**Canonical resolver (`resolveBillingAmount(plan, billingCycle, currency)`):**
- Owner billing summary + admin member billing modal aynı helper'ı kullanır
- Input: `AdminPlanRow | null` + `'monthly' | 'yearly' | null` + `'TRY' | 'USD'`
- Output: `{ amount, amountYearlyTotal, amountMonthly, source: 'override' | 'formula' | 'none', tierName, cycle }`

**`BillingSubscription.subscriptionPlanId` FK (§38.200):**
- `String?` → `SubscriptionPlan.id`, `onDelete: SetNull` (audit history korunur)
- Nullable + backwards-compat: mevcut row'lar `null` kalır → legacy `plan` field'ı (lifecycle bucket) intact
- Migration: `prisma/migrations/20260524000000_billing_subscription_plan_link`

**Legacy `BillingSubscription.plan` field anlamı (rewrite):**
- `trial | monthly | yearly | enterprise | free` — **tier'ı değil**, cycle + lifecycle bucket'ını temsil eder
- Yeni billing flow'larında `subscriptionPlanId` (tier) + `billingCycle` (monthly/yearly) ikilisi canonical
- `plan` field'ı `PLAN_QUOTA` / `PLAN_QUOTA_AI_REPLIES` quota lookup için kalır

**Admin endpoint'leri:**
- `GET /api/admin/members/[id]/billing` → `{ user, subscription, catalog }`. `catalog` = aktif tier'lar + pre-computed `monthlyAmount` / `yearlyAmountTotal` / `yearlyAmountMonthly` (modal client-side resolver çalıştırmaz).
- `PUT` body: `subscriptionPlanId?: string | null` + `billingCycle` + manuel `amount` (override). Audit log payload'ında before/after.

**Owner endpoint:**
- `GET /api/billing/summary` → `{ ..., amount, yearlyTotal, currency, billingCycle, subscriptionPlanId, tier: { id, name, isFeatured } | null }`. Tier ismi locale-aware (TR/EN), `planLabel` öncelik sırası: tier name > `PLAN_LABELS[plan]` > raw key.

**Yönetim sayfası `/admin/plans` ("Abonelikler", 2026-12-24)** — sıra: dört sayı (aylık gelir TL, ödeyen, denemede, işletme sahibi), satıştaki paketler, satıştan kalkanlar, kim hangi pakette, son ödeyenler. Form `src/components/admin/plans/PlanForm.tsx`, kuralları `src/lib/plan-form.ts` (saf, testli): önce TL, yıllık 10 ay olarak kendiliğinden yazılır (elle yazılmışsa ay değişince oynamaz), satış yolu `Kartla | Faturayla | Görüşmeyle`, indirim yalnız yüzde (sabit tutar TL ve dolardan aynı sayıyı düşerdi). Kart üstünde fiyat düzenlenmez: ay, yılsız değişmez. Paket sırası zamana göre (`plansBySale`), tarihin yazısına göre değil (saat dilimi farkı hidrasyon hatası veriyordu). Gelir her yerde TL (`src/lib/admin-bi.ts` `subscriptionMonthlyTry`, `summarizeRevenue().mrrTry`, `formatTry`; CSV dahil): abonelikteki TL tutar (ek işletme ve eski modüller içinde), yoksa paketin fiyatı; tutarı yazılmamış Franchise sayılmaz. Eski modül fiyatları (`ModuleAddonsManager`) yalnız hâlâ tek modül ödeyen varken, kapalı bir bölümde görünür.

**MemberBillingModal (`src/components/admin/MemberBillingModal.tsx`)** — admin per-user billing edit:
- "Paket (marketing tier)" dropdown: `catalog` üzerinden DB-driven, boş = legacy/manuel akış
- "Plan (lifecycle bucket)" dropdown: trial/monthly/yearly/enterprise/free (cycle + lifecycle anlamında)
- Tier seçilince cycle default 'monthly', amount placeholder kanonik tutar; admin elle yazarsa override (`amountTouchedRef` flag, RotateCcw "Kanonik tutara dön" butonu)
- Tier+cycle birlikte set olduğunda "Marketing /pricing eşi" reassurance satırı: tier ismi · cycle · ₺X/ay (+ yıllık toplam)

**Yapma:**
- Public sayfada `priceYearly × 12` ile yıllık toplam üretme — `priceYearlyTotal` kullan (rounding-safe)
- Admin MemberBillingModal'da tier dropdown'unu hardcode etme — `catalog` field'ından gelen tier'ları kullan (DB-driven parity)
- `PLAN_LABELS[plan]` ile tier ismi türetme — eğer `subscription.tier?.name` doluysa onu öncelikle göster
- `BillingSubscription.plan` field'ını tier ismi gibi kullanma — sadece lifecycle/cycle bucket'ı (quota lookup için)
- Tier silinmiş subscription'larda hata atma — `onDelete: SetNull` sonrası `subscriptionPlanId` null'a düşer, legacy `plan` field'ı fallback

**Yap:**
- Yeni billing UI'ı yazarken `resolveBillingAmount()` helper'ından geç → marketing pricing ile parity garanti
- Yeni tier alanı eklerken hem `toPublicPlan` hem `resolveBillingAmount` döner — ikisi de aynı plan row'undan beslenir, drift yok
- Admin override için her zaman `amount` field'ı yaz (tier-derived'in üstüne); UI'da "override aktif" rozeti göster (sezonluk indirim vb. için)

### 15.3 ContactFloat — sağ alt sohbet baloncuğu form'u

`src/components/marketing/ContactFloat.tsx` — marketing surface'inde sticky lead-capture widget (chat-style bubble + inline form, `/contact` sayfasına gitmeden direkt `/api/contact` POST).

**Yükleme (2026-12-22)**: `LazyContactFloat` düğmeyi sayfa açıldıktan sonra yükler; form (`ContactFloatForm`) ayrı parçadır ve yalnız düğmeye basılınca iner. İkisi ilk JavaScript'e girmez. Form bir kez açılınca sayfada kalır (`hidden`): kapatıp açınca yazılan durur, gönderilince boşalır. İnemezse (çevrimdışı, yeni sürüm) hata ekranı değil "iletişim sayfasından yazın" bağlantısı çıkar.

**Mount koşulları:**
- `src/app/[locale]/layout.tsx:240` — `[locale]/*` tree'sinin tüm sayfalarında mount edilir (marketing + dashboard); component kendi içinde gizleme kararını verir.
- Component-içi gating — `auth/*`, `onboarding/*`, `dashboard/*` ve `/contact` (tam form zaten orada) path'lerinde **deterministik** gizli; ayrıca auth probe sonrası logged-in user'larda gizli. Sabit CTA şeridi silindiği için ofset mantığı (`buaze:sticky-cta-visibility`) da kaldırıldı; nabız ve "çevrimiçi" noktası yok. Çerez kartı açıkken düğme gizli (`html[data-cookie-card]`, ikisi aynı köşede). Telefonda (md altı) düğme sayfa yarım ekran kaydırılana kadar görünmez (hero'daki kayıt düğmesini kapatmasın); alt boşluk 16 px + güvenli alan (2026-11-29). Path-based dashboard gate kritik: async auth probe çözülene kadar (~50-200ms) baloncuk owner panelde flash etmez. **Homepage hariç değil** — ana conversion surface'ında baloncuk görünür.

**Bot guard parity:** `/contact` sayfasıyla aynı honeypot + dwell-time gate (`MIN_FILL_MS`).

**Yapma:**
- Homepage'de gizleme — eski exclusion (`current === base`) kullanıcı raporu gereği kaldırıldı. Marketing'in en kritik conversion sayfası, bubble orada görünür kalmalı.
- Logged-in kullanıcılar için ContactFloat mount etme — panel kullanıcılarının kendi support kanalları var, sağ alt widget gürültü.
- Bubble auto-show timing'i (6sn) düşürme — çok agresif, dismiss rate yükselir.

---

## 16. Claude Design Handoff — Referans

`.design/` klasörü Claude Design'dan gelen JSX prototipleri + canvas HTML + chat log içerir (22 dosya, git-tracked: root 3 + `pulse/` 6 + `site/` 13). Pulse marka kimliği (graphite/lime/pure white) + ~38 sayfalık site tasarımı kaynağıdır.

**Kritik kural:** `.design/*.jsx` **doğrudan `src/`'ye kopyalanmaz** — yalnız referans olarak okunur. Pulse token'lar zaten `globals.css` `@theme {}` bloğunda, font'lar `src/components/root/fonts.ts`'te yüklü, logo `src/components/marketing/BuazeLogo.tsx`. Uygulanan kararlar §11 (renk + typography) + §12 (menü temaları) + §15 (Pulse AI) + §17 (utility class'ları).

**Font drift notu:** `.design-pulse-2026/project/tokens.css` `--font-heading: "Inter Tight"` önerir; uygulama kodu (CLAUDE.md §11 + `globals.css`) bilinçli olarak **Space Grotesk** kullanır. Tasarım bundle'ındaki font değeri reference, **uygulanmaz**.

### `.design-pulse-2026/` ikinci handoff bundle (2026-04-27)

23 dosya, git-tracked. `README.md` + `chats/chat1.md` + `project/` (21 dosya). Önemli içerik:

| Dosya | İçerik | Uygulama §'sı |
|---|---|---|
| `tokens.css` | **Kanonik renk + tipo + radius + shadow + radii** token kaynağı (§23.1) | §23.1 |
| `primitives.jsx` | UI primitive prototipleri (Modal, Tabs, StatCard, ...) — `src/components/ui/`'a 1:1 indirildi | §23.3 |
| `shell.jsx` | Owner + admin shell layout taslağı | §23.5 |
| `admin-and-public.jsx` | Admin dashboard + public review prototipi | §23.7 (Phase 10.1, 11.4) |
| `owner-pages-{1,2,3}.jsx` | Owner panel ekran-ekran spec | §23.7 (Phase 11.5+) |
| `mobile-app.jsx` + `mobile-screens-{1,2}.jsx` + `ios-frame.jsx` | Responsive mobil ekranları (native değil — §25 web-only) | §25 |
| `social-kit.jsx` + `Buaze Social Kit.html` | Sosyal medya görseli kiti (henüz kullanılmıyor) | — |
| `app.jsx` + `canvas-view.jsx` + `data.jsx` + `tweaks-panel.jsx` | Prototype runtime (hash router + canvas) | — (sadece prototip, uygulanmaz) |
| `design-canvas.jsx` + `Buaze Pulse Workspace.html` + `screenshots/01-dashboard.png` | Studio canvas + workspace HTML + ekran görüntüsü referansları | — |
| `chats/chat1.md` | Tasarım iterasyonu transcript'i — niyet kaynağı | tüm Phase logları |

**Kural aynı:** Hiçbir dosya `src/`'ye kopyalanmaz. `tokens.css` token referansı, JSX'ler görsel referans. Native app **yok** — mobil tamamen responsive web (§25).

Pulse redesign faz log'u (8 phase, PR #39-#48) §38'de konsolide edildi; ayrı `design.md` 2026-05-12'de kaldırıldı, tarihsel ayrıntı `git log` üzerinden erişilebilir.

### `.design-owner-2026/` üçüncü handoff bundle (2026-05-04)

Claude Design `/v1/design/h/237b0j9_8BAp9h3YZqg08Q` bundle'ı git-tracked olarak eklendi (34 dosya, 612KB). §38.14 ve §38.15'teki tüm owner panel sweep'inin tasarım kaynağı.

| Klasör/Dosya | İçerik | Uygulama §'sı |
|---|---|---|
| `README.md` | "Coding agents read first" + bundle açıklama | — |
| `chats/chat1.md` | Tasarım iterasyonu transcript'i (niyet kaynağı) | §38.14 / §38.15 |
| `project/page-dashboard.jsx` | Dashboard 4 yeni section spec'i (BUGÜN BEKLEYEN, KANAL DAĞILIMI, SIK BAHSEDİLEN, CANLI AKIŞ) | §23.7 Phase 12 (PR #410, #415-#417) |
| `project/page-reviews.jsx` | Yorumlar 3-col layout (filter rail + list + AI Co-Pilot detail) | §23.7 Phase 5 (PR #418), §38.15 composer fix |
| `project/page-google.jsx` | Google Reviews dark hero + PROFİL SAĞLIĞI gauge + SIK GEÇEN KELİMELER | §23.7 Phase 12 (PR #410, #419) |
| `project/page-platforms.jsx` | 12 platform card grid (multi-restaurant aggregate) | DEFER — HIGH 4 (CLAUDE.md §38.14 backlog) |
| `project/page-account.jsx` | 220 nav | 1fr | 320 right rail layout | §23.7 Phase 12 (PR #413) |
| `project/page-analytics.jsx` | KPI sparkline + heatmap + AI insight dark card | (mevcut analytics ile uyumlu, drift küçük) |
| `project/page-customers.jsx` | CRM tablosu — segment / LTV / sentiment kolonları | PR #407, #420 (foundation), Phase 8c (segment) BACKLOG |
| `project/page-system.jsx` | System overview (palet + tipografi + bileşen anatomi) | §11 + §23.3 (zaten kullanılıyor) |
| `project/page-mobile.jsx` + `page-mobile-v2.jsx` | Mobile screen mockup'ları | §25 (responsive web) |
| `project/shell.jsx` | Sidebar collapse + user menu + plan progress + brand mark | §23.7 Phase 12 (PR #410, #411, #414) |
| `project/components/icons.jsx` | Lucide-style icon mapping | §23.4 (mevcut) |
| `project/components/mobile.jsx` | Mobile drawer + bottom bar | §25 (mevcut) |
| `project/components/page-{customers,feedbacks,google,analytics,platforms,account,shell}.jsx` | Component-level prototipler | reference |
| `project/styles/buaze.css` | Token + utility tanımları | §23.1 ile uyumlu |
| `project/tokens.css` | Renk + typography token kaynağı | §23.1 ile uyumlu |
| `project/assets/buaze-logo.svg` | SVG logo (mevcut `BuazeLogo.tsx` ile uyumlu) | §11 |
| `project/Owner Panel Pulse Redesign.html` | Canvas HTML (preview) | — (yalnız prototip) |
| `project/src/app/[locale]/dashboard/...` | Production code'un snapshot kopyaları (Claude Design GitHub'dan import) | reference, **`src/`'ye kopyalanmaz** |

**Kural aynı:** `.design-owner-2026/` da ilk iki bundle gibi `src/`'ye kopyalanmaz. JSX prototipleri ve HTML canvas görsel/spec referans. Token değerleri `tokens.css` ile cross-check edilir.

**Niçin git-tracked**: Sonraki AI session'lar (özellikle CRM segment + LTV + sentiment Phase 8c) bu bundle'ı `page-customers.jsx`'ten okuyabilsin. Local `/tmp/owner-redesign/` lifecycle kısa, kalıcı kayıt için repo'da olmalı.


---

## 17. Pulse Redesign — Kalıcı Çıktılar

Pulse design 15 draft PR'da uygulandı (PR #39 → #53). Tarihsel commit detayları için `git log`. Aşağıda **kalıcı kararlar** — tasarım kararları için §11, menü için §12, Pulse AI için §15.

22 dosya `.design/` altında (JSX prototipleri + canvas HTML + chat log). **Asla `src/`'ye kopyalanmaz** — yalnız referans. Pulse token'lar zaten `globals.css`, font'lar `layout.tsx`'te yüklü.

### Pulse utility class'ları (`src/app/globals.css`)

| Class | Kullanım |
|---|---|
| `.pulse-btn-primary` | Lime CTA (`#C6F24E`, hover `#A8D62E`, active `scale-0.98`) |
| `.pulse-btn-dark` | Graphite CTA (`#0A0A0A`, hover `#1A1A1A`) |
| `.pulse-btn-ghost` | Transparent → graphite border on hover |
| `.pulse-card-hover` | `translateY(-3px)` lift + soft shadow |
| `.pulse-eyebrow` | JetBrains Mono 11px tracking-0.18em uppercase |
| `.pulse-heartbeat` | 1.6s scale 1→1.2→1 — logo accent / live indicator |
| `.animate-slide-in` / `.animate-marquee` / `.bz-float` | Sticky CTA / logo strip / hero badge motion |
| `@keyframes ecgDraw` / `confettiFly` | Footer ECG line / onboarding finish burst |

Tüm motion `prefers-reduced-motion: reduce` altında devre dışı (globals.css blanket).

### Marketing component'leri (`src/components/marketing/`)

Güncel (2026-11-26, §62): `MarketingFooter` / `MarketingNavbar(Client)`, `ritim/` (`ritim.css`, `interactive.tsx`, `icons.tsx`, `media.ts`), `NewsletterSignup`, `ContactFloat`, `BuazeLogo`, `PlatformLogo`, `FeaturePageLayout`, `SolutionPageLayout`, klasörler `home/`, `commercial/`, `company/`, `footer/`, `heroes/`, `three/`. **Silindi, geri ekleme**: `AnimatedCounter`, `MarqueeRow`, `StickyCtaBar`, `SocialProofToast`, `VideoModal`, `WatchDemoButton`, `HomeIndustryTabs`, `LiveReviewTicker`, `HomeHeroDashboard`, `HomeHero`, `PulseIllustrations`, `FooterLiveTicker`, `PricingFaq`, hero varyantları (`HeroStarClimb`, `HeroParallax`, `HeroVariantPicker`, `NEXT_PUBLIC_HERO_VARIANT`) ve `src/components/animations/` klasörünün tamamı (§34.5); 2026-11-26'da `MobileBottomNav`, `heroes/HeroStage` + `hero-helpers` (+ testi), `three/FooterPulseHorizon`, `home/SectionHeader` (§62).

### Faz log'u

Pulse redesign 15 draft PR zincirinin tarihsel detayı `git log` üzerinden erişilebilir (eski `design.md` 2026-05-12 cleanup'ta kaldırıldı). Kalıcı kararlar §11 + §12 + §15'te.


---

## 18. E-posta + Storage Env'leri

> **Kanonik kaynak:** `.env.example` — tüm env'lerin tam listesi orada (build script `node scripts/validate-env.js` ile zorunluları doğrular). Aşağıdaki tablo seçilmiş highlight'tır; çatışma halinde `.env.example` baz alınır.

**Stratejik karar:** Yeni external provider eklenmiyor. Resend (mail) + Supabase Storage (dosya) + OpenAI (Pulse AI) + PayNKolay (kartla ödeme, §44; 2026-11'de Dodo Payments'ın yerine) yeterli.

| Env | Zorunluluk | Etki |
|---|---|---|
| `RESEND_API_KEY` | Opsiyonel | Eksikse `sendResendEmail` `false` döner; mail akışı sessizce kapanır ama gözlemlenebilir log basar |
| `RESEND_FROM_EMAIL` | Opsiyonel | Varsayılan `"Buaze <noreply@buaze.com>"`; domain Resend'de doğrulanmış olmalı |
| `NOTIFICATION_EMAIL` | Opsiyonel | Restoran `notification_email` set değilse default alıcı; ROI/contact/careers fallback |
| `CAREERS_INBOX_EMAIL` | Opsiyonel | HR ayrı kutu; yoksa `NOTIFICATION_EMAIL` fallback |
| `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` + `SUPABASE_STORAGE_BUCKET` | Geçici | Yalnız geri dönüş penceresi (2026-12-08'e kadar) ve taşıma betikleri; uygulama artık kullanmıyor. Site ayarı görselleri `stored_files`'ta (§55) |
| `CRON_SECRET` | Cron kullanılıyorsa | `/api/cron/*` endpoint'leri `Authorization: Bearer ${CRON_SECRET}` zorunlu |
| `IP_RETENTION_DAYS` | Opsiyonel | Default 90; KVKK IP anonimleştirme cron'u için |
| `PAYNKOLAY_ENV` + `PAYNKOLAY_SX` + `PAYNKOLAY_SX_LIST` + `PAYNKOLAY_MERCHANT_SECRET_KEY` + `PAYNKOLAY_MERCHANT_NO` + `PAYNKOLAY_BASE_URL` | Opsiyonel | PayNKolay kartla ödeme (§44). Eksikse kartla ödeme düğmesi `?payment=unavailable`'a düşer; admin manuel fatura akışı çalışır. `PAYNKOLAY_ENV` (`live` \| `test`) zorunlu ve varsayılan sunucu YOK: izinli iki host'tan birini seçer; `PAYNKOLAY_BASE_URL` opsiyonel, verilirse o host'a birebir eşit olmalı (aksi halde config `null`). Gizli değerler yalnız runtime (Coolify'da "Available at Buildtime" kapalı). Kayıtlı kart / otomatik yenileme env'leri (`PAYNKOLAY_CARD_STORAGE`, `BILLING_VAULT_KEY`, `BILLING_HMAC_KEY`, …) `.env.example`'da; hepsi varsayılan kapalı. |
| `NEXT_PUBLIC_FIREBASE_*` (apiKey, authDomain, projectId, appId) | Opsiyonel | Google Sign-in client config; eksikse OAuth butonu UI'da disable, e-posta+şifre flow intact |
| `FIREBASE_AUTH_PROXY_TARGET` | Opsiyonel | `__/auth/*` path'lerini Firebase'e proxy'ler (`next.config.ts:rewrites`); boşsa rewrite hiç eklenmez |
| `FIREBASE_ADMIN_PROJECT_ID` | Opsiyonel | Server-side Firebase Admin SDK için (token verify) |
| `RECAPTCHA_ENTERPRISE_API_KEY` + `RECAPTCHA_ENTERPRISE_SERVICE_ACCOUNT_JSON` + `RECAPTCHA_ENTERPRISE_PROJECT_ID` | Opsiyonel | reCAPTCHA Enterprise score-based bot guard (`src/lib/recaptcha.ts`); eksikse skor 1.0 varsayılır (geçer), `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY` client-side widget için |
| `RECAPTCHA_ENFORCE` | Opsiyonel | `'true'` ise düşük skorlu istek reddedilir; default `'false'` sadece logla — Stripe Radar / Cloudflare Turnstile rollout pattern |
| `SENTRY_DSN` + `NEXT_PUBLIC_SENTRY_DSN` | Opsiyonel | Hata izleme (§26). Vercel Sentry Marketplace integration set ederse `SENTRY_AUTH_TOKEN` + `SENTRY_ORG` + `SENTRY_PROJECT` source-map upload için ek olarak gelir |
| `OPS_EMAIL` | Opsiyonel | Kritik mail send fail'da operatöre uyarı (§21.33); yoksa `NOTIFICATION_EMAIL` fallback, hiçbiri yoksa sessiz log |

Tüm env'ler `.env.example`'da. Vercel production'da yüklü; local dev için manuel kopyalama. Build script `node scripts/validate-env.js` ile zorunlu env'leri doğrular (eksik → exit 1).


---

## 19. Reviews + Reply + Resilience Pattern

Yorum gelen kutusu (admin + owner) — kalıcı kararlar.

### Aksiyon endpoint'leri (hepsi `requireFeedbackAccess` IDOR'lu)

| Endpoint | İşlev | Davranış |
|---|---|---|
| `POST /api/feedback/[id]/reply` | Yanıt yaz | `channel: 'email'` flag'i + `feedback.email` doluysa Resend e-postası gönderilir; aksi halde "dahili kayıt". `FeedbackReply.status` `pending → sent / failed` (Resend response'una göre). `replyTo` = `restaurant.notificationEmail`. |
| `POST /api/feedback/[id]/flag` | Dikkat işaretle (toggle) | `FeedbackFlag` upsert / `DELETE` kaldırır |
| `POST /api/feedback/[id]/assign` | Birine ata | `FeedbackAssignment` upsert; `'self'` sentinel actor'a atar |
| `POST /api/feedback/[id]/suggest-reply` | AI taslak | §15'e bak; rate-limit workspace owner seviyesinde |

### Reply UI davranışı (`/admin/reviews` + `/[locale]/dashboard/feedbacks`)

- E-posta varsa: `☑ Müşteriye e-posta gönder` checkbox (default on) + buton "E-posta ile gönder" (Mail ikonu)
- E-posta yoksa: info satırı "Müşteri e-posta bırakmamış (yüksek puanlılar Google'a yönlendirildiği için bu beklenir)" + buton "Dahili kaydet" (Send ikonu)
- Post-send notice: `sent → lime`, `failed → kırmızı`, `skipped → lime "dahili kaydedildi"`

### Feedback list 3-tier resilience (`GET /api/feedback`)

Schema migration henüz uygulanmamış preview deploy'larında bazı join tabloları (`feedback_replies`, `feedback_flags`, `feedback_assignments`, `feedback_tags`) yoksa list endpoint çökmesin diye:

1. **Tier 1 (happy path):** Tüm join'ler — `flag + assignment + replies + tags`
2. **Tier 2:** Tags hariç tüm join'ler (sadece `FeedbackTag` eksikse `isReplied/isFlagged/isAssigned` korunur)
3. **Tier 3:** Hiç join yok — satırlar yine listelenir, action flag'leri `false`

Response `meta.degraded: { joins, tags } | null` döner. UI amber banner ile "DB sync bekleniyor" notice gösterir. `/api/feedback/counts` aynı pattern'i `replied` sayacında uygular.

### 19.1 Public review surface consent default kuralı (KVKK / GDPR)

`/r/[slug]` form kuralları (`ReviewClient.tsx`):

| Onay | Default | Sebep |
|---|---|---|
| **KVKK (`hasKvkkConsent`)** | `useState(true)` | Submit-gate olarak işlev görür; UI `disabled={!kvkk}` ile zaten engelliyor. "Action implies consent" — kullanıcı submit ediyorsa veri işleme rızası verilmiş sayılır. |
| **Marketing (`hasMarketingConsent`)** | **Formda yok, her zaman `false`** (2026-11-28) | Düşük puan formu sade tutuldu (kullanıcı kararı): şikâyet formunda kampanya izni kutusu yok. Geri eklenirse **`useState(false)` ZORUNLU** — KVKK Açık Rıza + GDPR Article 7, pre-checked onay ihlal sayılır. |

**Yapma:** Marketing default `true` ayarlama. UX trade-off değil, hukuki zorunluluk. PR #121'de yanlışlıkla pre-checked yapıldı, Faz 1 (PR TBD) düzeltti.

**Yap:** Marketing checkbox'a açıklayıcı label + açık link ile "İletişim iznini oku" modal — bilinçli onay görünür olsun.

**Düşük puan formu (2026-11-28, kullanıcı kararı)**: tek ekran — "Üzgünüz. Ne oldu?" başlığı (yorum kutusunun etiketi), tek yorum kutusu, ad (isteğe bağlı), e-posta (isteğe bağlı; "İşletme sana yalnızca bu adresten yanıt verebilir."), KVKK onayı, gönder, reCAPTCHA notu (herkese açık platform bağlantısı 2026-12-28'de kalktı, §19.1.3). Kaldırılanlar (geri ekleme): konu etiketleri (`aspectTags` hiçbir yerde okunmuyordu), hazır cümle çipleri, alıntılı "Söyle, neyi yanlış yaptık?" kartı, karakter sayacı, kampanya izni kutusu.

### 19.1.3 Hangi puanda hangi ekran (kanonik, 2026-12-28, kullanıcı kararı)

- **Eşik ve üzeri** (`restaurants.redirect_min_rating`: 5 varsayılan, isteğe bağlı 4): `RedirectingOverlay` → 1,5 sn sonra seçilen platformun yorum sayfası. Ekranda düğme yok.
- **Eşiğin altı**: yalnız "Üzgünüz. Ne oldu?" formu. Bu müşteriye hiçbir ekranda yorum sayfası bağlantısı ya da "Google'da paylaş" sözü gösterilmez (form, teşekkür ekranındaki Tripadvisor / Yandex kutusu, yıldız altı ipucu). Reddedilen alternatif ("her puandan sonra aynı ekran") `43579a6` ile geri alındı; istenirse o commit'i geri almak yeter.
- **Risk (kullanıcı biliyor)**: Google "yalnız olumlu yorumları seçerek istemeyi" yasaklar; `/r`'nin noindex olması bu kuralı değiştirmez. Bu bölüm §19.1.1 ve §22.4'teki "düşük puanı platformdan uzak tutma" yasağının ürün akışı için kullanıcı kararıyla kaldırılmasıdır.
- **Site gerçeği yazar**: hiçbir yerde "yorum bağlantısı her puanda gösterilir", "her müşteri bağlantıyı görür", "yıldıza göre ayrım yapmaz" ya da "Google kurallarına uyumlu" denmez. `/google-compliance` Google'ın kuralını ve eşiğin ne yaptığını olduğu gibi anlatır. `tests/rating-screen.test.ts` ekranı da metinleri de denetler.


### 19.1.1 Compliance copy parity (2026-05 audit fix)

`/google-compliance` sayfası "yorumları engellemez, gizlemez, yıldıza göre dallandırma yapmıyoruz" diyordu (Buaze pozisyonu net), ama marketing/onboarding/ROI copy'si **operasyonel gerçeği yansıtmıyordu** — "filter / filtreleme / 10x guarantee / 4★+ redirected" gibi review-gating-implying wording vardı. Audit (2026-05) 4 kritik bölgeyi tespit etti ve PR ile düzeltildi:

| Yer | Eski (riski) | Yeni (parity) |
|---|---|---|
| `/[locale]/roi/page.tsx` meta description | "Düşük puanların %85'i Buaze tarafından **filtrelenir**" | "Düşük puan veren müşteriler önce ekiple özel paylaşım yapabilir; her müşteri istediği yere yorum yazma hakkını korur" |
| `/[locale]/roi/page.tsx` keywords | "Google yorum filtreleme" / "Google review filtering" | "müşteri geri bildirim yönetimi" / "customer feedback management" |
| `/[locale]/roi/page.tsx` FAQ + How-it-works h + body (4 yer) | "Düşük puan filtreleme", "%85'i Google'a **sızmadan**", "leak to Google" | "Şahsi geri bildirim akışı", "ekibe özel iletişimi tercih eder", "private-first option" |
| `/[locale]/roi/page.tsx` trust strip stat | "%85 Düşük yorum filtrelendi" / "Low reviews filtered" | "%85 Şahsi paylaşım tercih oranı" / "Choose private feedback" |
| `/[locale]/onboarding/page.tsx:233-234` platform step subtext | "Müşteriler 4★ ve üstü verirse seçtiğiniz platforma yönlendirilir" / "Customers giving 4★+ are redirected" | "Müşterilerinize bu platformlardaki herkese açık yorum bağlantılarını sunarız. Her müşteri istediği yere yorum yazma hakkını korur..." (rating-based routing language elimine edildi) |
| `/[locale]/solutions/restaurants/page.tsx` (3 yer) | "ilk hafta Google yorumun **10 kat** artsın" / "**multiply 10x** in the first week" | "ilk 90 günde organik Google yorumlarınız ortalama %184 büyüyor (Buaze müşteri kohortu)" — guarantee claim yerine source-attributed cohort metric |

**Yapma:**
- "filter / filtreleme" wording — review platform context'inde Google review-gating tanımına yakın
- Yıldız-bazlı routing'i otomatik karar gibi sun ("4★+ → Google'a yönlendirilir") — müşteri tercihini gizler
- "X kat / Xx multiply" guarantee language — verifiable cohort data ile değiştir veya kaldır
- "leak to Google" / "sızmadan" — selektif erişim implying

**Yap:**
- Müşteri agency vurgusu: "her müşteri istediği yere yorum yazma hakkını korur"
- Tercih (preference) wording: "düşük puan veren müşterilerin %85'i ekibe özel iletişimi tercih eder"
- Source-attributed metrics: "Buaze müşteri kohortunda ilk 90 günde ortalama +%184" (cohort + window + average — guarantee değil)
- Compliance disclosure: "Buaze yorumları engellemez, gizlemez veya manipüle etmez; sadece müşteri tercihiyle yönlendirir"

**Mevcut iyi kullanımlar (template):** `/google-compliance/page.tsx` policy card + `/r/[slug]` low-rating form transparency. Yeni copy yazılırken bunlardan referans al.

### 19.1.2 NAP parity + şirket kimliği (footer + contact + JSON-LD + mail)

**Şirket (2026-11-20, kullanıcı kararı):** Buaze, **NEXTGEN YAZILIM EĞİTİM İNŞAAT SANAYİ VE TİCARET LİMİTED ŞİRKETİ** (NextGen Yazılım Ltd. Şti.) markasıdır — L'Affogato'yu işleten şirketle aynı. Tek kaynak `src/lib/legal/company-entity.ts` (`COMPANY_ENTITY`): unvan, Tuzla adresi, Tuzla V.D. vergi no, MERSİS, telefon; değerler laffogato reposundaki vergi levhasıyla doğrulanmış `src/lib/legal/entity.ts`'ten alındı. Şirket bilgisi değişirse **iki repoyu birlikte** güncelle.

- **Hukuki metinler** `{{COMPANY_NAME}}`, `{{COMPANY_ADDRESS}}`, `{{COMPANY_TAX_ID}}`, `{{COMPANY_PHONE}}` değişkenlerini kullanır (`src/lib/legal/variables.ts`); varsayılanları `COMPANY_ENTITY`'den gelir, canlı değerler `legal_variables` tablosunda (admin → Hukuki metinler → Değişkenler) ve `20261120090000_company_entity_nextgen` migration'ı ile bu değerlere çekildi. `tests/company-entity.test.ts` varsayılan ↔ migration ↔ mail altbilgisi eşliğini korur.
- **Yüzeyler** `getCompanyFacts()` üzerinden: footer `<address>` (unvan · adres · support@buaze.com + MERSİS / vergi satırı), /contact, /about ve /press "şirket bilgileri", locale layout Organization JSON-LD (`legalName`, `taxID`, MERSİS `identifier`, yapılandırılmış `PostalAddress`). Sicil numaraları yalnız admin'deki unvan `COMPANY_ENTITY.legalName` ile aynıyken basılır (`registry`).
- **E-posta altbilgisi** (`renderFooter`) her mailde gönderen kimliğini taşır: "Buaze, <unvan> markasıdır. <adres> · MERSİS <no>" (6563 sayılı Kanun, ticari elektronik ileti).

**Yapma:** `hello@`, `info@`, ad-hoc email'ler kullanma — tek public Buaze kutusu `support@buaze.com` (şirketin `info@nextgenlab.com.tr` adresi Buaze yüzeylerinde kullanılmaz). Unvanı kısaltıp hukuki metne yazma; kısa ad (`shortName`) yalnız dar alanlar içindir. "Buaze Bilişim A.Ş." / "Workinton Maslak" gibi eski yer tutucuları geri getirme — böyle bir tüzel kişi yok.

### 19.2 Default redirect platform — orphan default uyarısı

`Restaurant.defaultRedirectPlatform` set edilmiş ama o platformun URL'i (`yemekSepetiUrl` / `getirYemekUrl` / `trendyolYemekUrl` / `googleReviewUrl`) sonradan silinmiş olabilir. Bu durumda public review surface (`/r/[slug]`) sessizce Google'a düşer — owner için **görünmez bug**: ayar tutmuyor sanır.

**Frontend uyarısı** (`DefaultRedirectPicker.tsx`):
- `enabledPlatforms` array'i sadece URL'i dolu platformları içerir (parent `OwnerPlatforms` filtresi).
- `selected` (DB'deki stored default) `enabledPlatforms` içinde değilse → **orphan**.
- Picker'da amber `<AlertTriangle>` + 2-satırlık açıklama + "Varsayılanı temizle" buton render edilir.
- Temizle → `defaultRedirectPlatform: null` PUT → orphan kaybolur, public review Google fallback'a döner (kasıtlı).

**Yapma:** Public review tarafında server-side validation ile kullanıcıyı "URL boş" hatasıyla karşılama; müşteri yine de form gönderebilmeli, owner'ın hatası müşteriyi engellemez. Düzeltme yeri **owner panel**.

**Yap:** Owner panelden URL silindiğinde `defaultRedirectPlatform` değeri otomatik temizlenebilir mi? Backend cleanup hook olmadan bu temizlik gerçekleşmiyor — gelecek scope (kullanıcı isteyince).

### 19.3 Public restaurant lookup edge cache

> **2026-12-28 (§38.319):** `/r/[slug]` işletmeyi artık sunucuda okur (`loadPublicRestaurant`, `src/lib/public-restaurant.ts`, istek başına bir kez): olmayan ya da durdurulmuş adres gerçek 404, `title` / `og:title` işletme adını taşır, ilk dil `?hl=` → tarayıcı dili. `GET /api/restaurants?slug=` aynı nesneyi döner (sayfa kullanmaz). Müşteri akışı `ReviewClient.tsx`.

`GET /api/restaurants?slug=` her `/r/[slug]` page load'unda çağrılıyor — tek müşteri akışı = 1 Postgres hit. Restaurant verisi nadiren değişir (owner ayda birkaç kez platform URL veya default platform günceller); read-heavy public path için Vercel edge cache mantıklı.

**Cache header** (`/api/restaurants/route.ts` slug branch):
```ts
return NextResponse.json(restaurant, {
  headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
});
```

- `s-maxage=60` — Vercel CDN edge'de 60sn fresh, aynı slug için bu süre içinde gelen tüm istekler edge'den döner, DB hit yok.
- `stale-while-revalidate=300` — 60sn dolduktan sonra 5dk daha stale serve edilir, arka planda fresh fetch tetiklenir. Müşteri "yenileme bekleyiş" hissetmez.
- `public` — browser ve CDN cache'leyebilir (response zaten public-safe `select` ile filtrelenmiş, §14.1).

**Etki**: ~1000 review-flow/gün → ~24 Postgres hit (slot başına 1). Vercel function invocation maliyeti de aynı oranda düşer.

**Owner update propagation**: 
- En kötü durum 60 + 300 = 360sn (~6dk) bekleme. Owner panel "Yemeksepeti URL'i değiştirdim ama yorumda hâlâ eskisini görüyorum" hissedebilir.
- 6dk debug penceresi kabul edildi — alternatif Vercel `revalidatePath('/api/restaurants')` PUT/DELETE handler'larına eklemek olur (kullanıcı isteyince yapılır, scope creep önleyici şimdilik beklemekte).
- Kritik debug için cache bypass: `curl -H "Cache-Control: no-cache" ...` veya admin paneli `?_=Date.now()` query param ile.

**Yapma:** `dynamic = 'force-dynamic'` route handler'a ekleme — `Cache-Control` header'ı CDN'e zaten talimat veriyor; framework-level dynamic flag bu cache'i geçersiz kılar.

**Yap:** Yeni public read-heavy endpoint eklerken (örn. `/api/menu/[slug]` benzer akış) aynı pattern'i uygula. Public-write veya auth-gated endpoint'lere cache koyma — IDOR + stale-data riski.

### 19.4 Platform Link Quality Control (2026-05)

Owner panel yorum platformları (Google / Yemeksepeti / Getir / Trendyol / Tripadvisor / Airbnb / Booking / Yandex) + sosyal medya (Instagram / Facebook / WhatsApp / Reservation) URL'leri için **2-katmanlı doğrulama**. Tek source: `src/lib/integration-domains.ts` `checkProviderUrl()`. Settings sekmesi adı **"Platform Bağlantıları" / "Platform Links"** ("Entegrasyonlar" terminolojisi API senkron beklentisi yaratıyordu — Buaze sadece link yönetir).

**Severity & reason matrisi:**

| Severity | Reason | hardBlock | Tetikleyici |
|---|---|---|---|
| `error` | `invalid_url` | true | URL parse fail (`new URL(...)` throws) |
| `error` | `wrong_protocol` | true | `http(s)` değil |
| `error` | `wrong_domain` | true | Hostname provider whitelist dışında |
| `warning` | `generic_homepage` | false | Domain doğru ama path `/` veya locale-only (`/tr`, `/maps`, `/Tourism`, `/searchresults`) |
| `warning` | `not_review_link` | false | Domain doğru ama provider'ın review-signature substring'i yok |
| — (ok) | — | — | Tüm kontroller geçti |

**Path heuristic tablosu** (`PATH_RULES` constant):

| Provider | Locale homepage path'leri | Review signature substring'leri |
|---|---|---|
| google | `/maps`, `/business` | `g.page/r/`, `goo.gl/maps`, `maps.app.goo.gl`, `business.google.com`, `/maps/place/`, `cid=`, `placeid=` |
| yemeksepeti | `/tr`, `/en` | `/restaurant/`, `/menu/` |
| trendyol_go | — | `/restaurant/`, `/yemek/restaurant/` |
| tripadvisor | `/Tourism`, `/Hotels` | `/Restaurant_Review-`, `/Hotel_Review-`, `/Attraction_Review-`, `/ShowUserReviews-` |
| booking | `/searchresults` | `/hotel/` |
| airbnb | — | `/rooms/`, `/h/` |

Diğer 7 provider (yandex, getir, instagram, facebook, whatsapp, website, reservation) için path heuristic **yok** — domain match yeterli. Path-bazlı kontrol "yeterince anlamlı sinyal taşıyan" platformlara sınırlı; abstraction zorlamayalım (CLAUDE.md §7).

**Hard block kuralı:** UI save action sadece `severity === 'error'` durumlarında engellenir. Warning'ler **save'i geçirir** ama amber AlertTriangle satırı kalıcı görünür → owner "ben bilerek koydum, legacy import" dese de yine de hatasını fark eder. Soft warning her zaman dismissible değil — alanı düzeltene kadar görünür.

**Kullanım pattern'i (platform sayfası / sihirbazı):**
```ts
const result = checkProviderUrl(provider, url);
if (!result.ok) {
  const message = describeDomainError(provider, result, locale); // i18n
  // result.severity === 'error'   → <Field error={message}> (kırmızı)
  // result.severity === 'warning' → inline amber AlertTriangle satırı
}
```

i18n caller-side: `describeDomainError(provider, result, locale)` ile TR/EN mesaj döner. 5 reason için tam locale parity. Helper'a `severity` field'ı eklenmedi — `result.severity` zaten enum, message string ayrı concern.

**Server-side guard:** `/api/restaurants/[id]/integrations/[provider]/test` endpoint'i `checkProviderUrl` çağırır ama warning'leri **engellemez** — sadece reachability HEAD/GET test'i yapar. Domain mismatch ise zaten 200 + `ok: false` + `error: describeDomainError(...)` döner. Quality kontrolü client-side, test endpoint'i reachability-only.

**Yapma:**
- Yeni dosya `platform-link-quality.ts` açma — mevcut `integration-domains.ts` zaten 2-tier severity döner. ChatGPT-bazlı önerilerde 7-status taksonomi `missing | invalid_url | wrong_domain | generic_homepage | not_direct_review_link | needs_review | valid` görürsen reddet: `missing` UI tarafında `<IntegrationStatusBadge status="not_configured">` ile gösterilir, `valid` = `ok: true`, `needs_review` rezerv kullanılmıyor.
- Warning severity'sini hard block yapma — owner "ben bu URL'in homepage olduğunu biliyorum, müşteri kendi yolunu bulur" diyebilir; kayıt engellemek paternalistik.
- Path heuristic'leri çok sıkı yapma — exotic review URL'i miss etmektense legitimate URL'i kabul et. Heuristic substring match (case-insensitive), regex değil.
- Test endpoint'inde quality warning'i 4xx döndürme — reachability ayrı concern, mevcut response shape `{ ok, statusCode, latencyMs, error?, url }` korunur.

**Yap:**
- Yeni provider eklerken `PROVIDER_DOMAINS` + `PROVIDER_LABELS` (zorunlu) + `PATH_RULES` (opsiyonel) + `src/lib/platform-link-test.ts` `PROVIDER_MAP` (zorunlu — retest endpoint okur) güncelle.
- Caller-side warning satırı için inline `<AlertTriangle size={12}>` + `text-[#92400E]` (Pulse warn token, `bg-[#FFFBEB]/border-[#FDE68A]` AlertBanner kind='warn' ile birebir aynı hue). Ayrı bir UI primitive yapma — şu an sadece bir yerde kullanılıyor.

#### 19.4.1 Persistent test results (Dalga 1, 2026-05)

Owner panel `BusinessIntegrationSettings.tsx` "Test et" butonu artık sonucu DB'ye `PlatformLinkCheck` model'ine yazar. Mount'ta `GET /api/restaurants/[id]/integrations/checks` ile son test sonuçları çekilir → her provider kartında **"Son test: 2 saat önce · HTTP 200 · 340ms"** rozeti görünür. Tek tıkla tüm aktif platformları paralel test eden **"Tümünü yeniden test et"** butonu üstte (rate limit 5/dk/restoran).

**Dosyalar:**
- `prisma/schema.prisma` `PlatformLinkCheck` model — `[restaurantId, provider, checkedAt]` index'li, `@@map("platform_link_checks")`. URL snapshot + ok + statusCode + latencyMs + error + source (`'manual' | 'cron' | 'retest_all'`).
- `src/lib/platform-link-test.ts` — `runPlatformLinkTest({ restaurantId, provider, url, source?, timeoutMs?, persist? })`. Domain check → HEAD → GET fallback → DB persist → result. Hem manuel test endpoint'i hem retest endpoint'i hem de gelecekteki cron (Dalga 2) bunu çağırır. `PROVIDER_MAP` const'ı provider ↔ Restaurant URL/enabled field mapping (test/retest endpoint'leri restoran kaydından URL çekerken bu tablo'dan okur).
- `POST /api/restaurants/[id]/integrations/[provider]/test` — helper'a delegate. Response shape `{ ok, statusCode, latencyMs, error?, url, checkedAt }` (yeni `checkedAt` field).
- `POST /api/restaurants/[id]/integrations/retest` — yeni endpoint, **rate limit 5/dk/restoran**, `Promise.allSettled` paralel test. Response: `{ checked: number, results: [{ provider, ok, statusCode, latencyMs, error?, checkedAt }] }`. `maxDuration: 30`.
- `GET /api/restaurants/[id]/integrations/checks` — yeni endpoint, latest test sonucu provider başına. Tek query (last 200 row) + JS-side reduce (CLAUDE.md §7 — abstraction zorlamayalım, 13 ayrı findFirst yerine tek round-trip).

**UI davranışı:**
- URL alanı değiştirilince o provider'ın `latestChecks[provider]` rozeti gizlenir (stale invalidation; owner kaydedip yeniden test edince fresh rozet gelir).
- "Tümünü retest" + tek-tek test sırasında her ikisi de `disabled={dirty || retestingAll || testing}` — hem tetikleme conflict'i hem de `dirty` save bekleyen state'te yarım sonuç birikmesi engellenir.
- Test endpoint cevabı `setLatestChecks(prev => ({ ...prev, [testProvider]: ... }))` ile aynı state'i overwrite eder — ayrı `testResults` state kaldırıldı (tek source of truth).
- DB write fail (helper içinde `console.error`) UI'ı kırmaz — sonuç yine UI'a döner, sadece "Son test" rozeti mount'ta gözükmez.

**Yapma:**
- Cron retest'i (Dalga 2) bu PR'a sıkıştırma — Vercel cron config + `maxDuration: 300` + `vercel.json` schedule + CRON_SECRET guard ek setup; bağımsız PR.
- `latestChecks[provider]` keyini `urlKey` ile karıştırma — eski `testResults` URL field key'i (`'googleReviewUrl'`) kullanıyordu; yeni state provider key (`'google'`). Provider lookup için `providerForFormKey(key)` helper'ı `BusinessIntegrationSettings` içinde local.
- `PlatformLinkCheck` retention için cron eklemeden günlük büyüme endişesi yapma — manuel test volume'i restoran başına ayda ~5-20 (admin volume = aktif tıklama). Cron eklendiğinde ayda restoran başına ~30 (günlük × 1) olur, hâlâ tolere edilebilir. `take: 200` mount fetch'ini doyurmaz.
- `PROVIDER_MAP` import'unu `integration-domains.ts`'ten yapma — orada sadece `PROVIDER_DOMAINS` + `PROVIDER_LABELS` (URL validation concern); `platform-link-test.ts`'te `PROVIDER_MAP` (Restaurant model field mapping concern). İki concern, iki dosya.

**Yap:**
- Yeni provider eklerken: `PROVIDER_DOMAINS` + `PROVIDER_LABELS` (validation) + `PROVIDER_MAP` (field mapping) + `PATH_RULES` (path heuristic, opsiyonel) + platform sayfası listesi güncelle.
- Test endpoint kullanan yeni caller eklerken `runPlatformLinkTest` import et, `source` field'ını yeni bir literal ile geçir (`'manual' | 'cron' | 'retest_all' | <yeni>`). Helper string kabul ediyor — schema değişikliği yok.

#### 19.4.2 Platform Redirect Analytics (Dalga 3a, 2026-05)

> **2026-11 (§38.257)**: `PlatformRedirectsPanel` hiçbir sayfaya bağlı değildi; panel ve tek tüketicisi `GET /api/restaurants/[id]/redirect-stats` silindi. Olay kaydı (`POST /api/platform-redirect`, `PlatformRedirectEvent`) çalışmaya devam ediyor; bir rapor yüzeyi gerekirse yeniden yazılır.

Müşteri `/r/[slug]`'da yıldız verip yüksek puanla dış platforma yönlendirildiğinde fire-and-forget olarak `POST /api/platform-redirect` çağrılır → `PlatformRedirectEvent` satırı yazılır. Owner panel "Platform Bağlantıları" sekmesinde **"Platform Yönlendirmeleri"** SettingsCard altında 7d/30d/all toplam + lider platform + provider breakdown progress bar görünür.

**Tasarım kararları (CLAUDE.md §7 + ChatGPT'den 5 sıkılaştırma):**
- **Server-side 302 redirect değil** — client-side `window.location` korunur (mevcut akış intact). Endpoint sadece event log; open-redirect imkansız (target URL request body'de yok, restoran kaydından okunur).
- **`qrCodeId` / `feedbackId` / `campaignId` field'ları yok** — public review surface o anda taşımıyor (`slug + table + platform` yeterli metadata). İhtiyaç çıkarsa migration ile eklenir.
- **`ipHash` yok** — KVKK §13.9 ham IP retention 90 gün zaten Feedback/QrScan tarafında uygulanıyor; hash'lenmiş IP analytics için ek değer katmıyor, attack surface büyütüyor. PlatformRedirectEvent'te IP hiç toplanmaz.
- **`userAgent String? @db.Text`** — bot filter'ı için (gelecek owner segment'i). Helper 500 char trim'liyor.
- **Provider/source whitelist** — `Feedback.platform` + `MenuAnalyticsEvent.sourceType` kelime havuzu ile drift olmayacak şekilde aynı (`google/yemeksepeti/getir/trendyol_go/tripadvisor/airbnb/booking/yandex` × `qr/direct/link/table/delivery`). Whitelist dışındaki provider/source HİÇ kayıt YAZMAZ — silent reject (attack surface).

**Dosyalar:**
- `prisma/schema.prisma` `PlatformRedirectEvent` model — `[restaurantId, provider, createdAt]` + `[restaurantId, createdAt]` index. Restaurant cascade + `@@map("platform_redirect_events")`.
- `src/lib/platform-redirect.ts` — `recordPlatformRedirect({ slug?, restaurantId?, provider, source?, ua? })`. Slug öncelikli resolve, inactive/missing → silent no-op (CLAUDE.md §13.5 fingerprinting önleme paterni). qr-scan helper'ıyla paralel imzala.
- `POST /api/platform-redirect` — public, body `{ slug, provider, source? }`, rate limit 60/dk/IP (qr-scan ile uyumlu — typically scan'den 1-2sn sonra, aynı session). 200 ok + ok flag, redirect YAPMAZ.
- `/r/[slug]/page.tsx` — `triggerHighRedirect` içinde `setRedirecting` öncesi fire-and-forget POST + `keepalive: true` (page unload'da bile gönderilir).
- `GET /api/restaurants/[id]/redirect-stats` — owner-scoped, `?range=7d|30d|all`. Response: `{ range, totals: { last7Days, last30Days }, byProvider, topProvider, windowStart, windowEnd }`. 7d+30d sabit (UI top-stat tile'larına), groupBy range'e göre. IDOR + Promise.all aggregate.
- `src/components/dashboard/settings/sections/PlatformRedirectsPanel.tsx` — yeni Pulse SettingsCard. 3 stat tile (7d / 30d / Top platform) + range toggle (7d/30d/All) + provider breakdown progress bar list. Loader2 spinner, empty state, retry button. `bz-card` + `bz-skeleton` + `<PlatformChip>` + `<Eyebrow>` primitive'leri.
- `restaurants/[id]/settings/page.tsx` — `<SettingsSection id="integrations">` içinde `<BusinessIntegrationSettings>` altına yeni `<PlatformRedirectsPanel>` mount.

**Yapma:**
- Server-side 302 redirect endpoint ekleme — open-redirect saldırı yüzeyi + ek hop (~80ms cold start + Vercel function cost). Client-side `window.location` mevcut akış zaten target URL'i restoran kaydından çekiyor; open-redirect imkansız.
- `feedbackId`/`qrCodeId`/`campaignId` ekleme — şu an taşınan data yok, ileri scope. Eklerken: nullable + migration; mevcut row'lar etkilenmez.
- `ipHash` ekleme — IP analytics ek değer yok (provider+source+UA yeterli). KVKK risk artırıcı.
- Public cache (`Cache-Control: public, s-maxage=...`) `redirect-stats`'a koyma — owner-scoped, IDOR-gated, KVKK kombinasyonu CDN-cache uygun değil.
- `recordPlatformRedirect` içinde provider validation atla — whitelist dışı string DB'ye yazılırsa owner panel groupBy'da "garbage" satırı görür. Silent reject zorunlu.

**Yap:**
- Yeni provider eklerken `VALID_PROVIDERS` set'ini güncelle (`platform-redirect.ts`). Aynı zamanda `integration-domains.ts` `PROVIDER_DOMAINS/LABELS` + `platform-link-test.ts` `PROVIDER_MAP` + platform sayfası listesi + `platform-redirect-resolver.ts` `PROVIDER_FIELDS` + `PLATFORM_ID_TO_PROVIDER` (5 nokta — CLAUDE.md §19.4 / §19.4.3 yapma listesinde).
- Yeni source taxonomy değeri eklerken `VALID_SOURCES` (qr-scan ile paylaşılmıyor şu an — CLAUDE.md §7 abstraction yok, 2 yer). 3+ yer olunca ortak modüle çıkarılabilir.

#### 19.4.3 Public review platform resolver (Dalga 3b, 2026-05)

`/r/[slug]` yüksek puan müşterisini hangi platforma yönlendireceğine **saf fonksiyon** karar verir: `src/lib/platform-redirect-resolver.ts` `resolveBestRedirectPlatform({ restaurant, requestedProvider?, latestChecks?, brokenWindowHours?, now? })`. DB çağrısı yok — caller restaurant kaydını + opsiyonel `latestChecks` map'ini geçer; helper deterministik karar verir, URL döndürür. 20 unit test ile kapsanır (`tests/platform-redirect-resolver.test.ts`, CLAUDE.md §32 Node test runner pattern).

**Resolver chain:**

| Sıra | Reason | Tetikleyici |
|---|---|---|
| 1 | `requested` | URL `?platform=` parametresi usable (URL var + enabled + healthy) |
| 2 | `default` | `Restaurant.defaultRedirectPlatform` usable |
| 3 | `sector_priority` | Sector-platforms sırasından (CLAUDE.md §5) ilk usable |
| 4 | `any_active` | Sektör whitelist dışında bile herhangi bir aktif provider |
| 5 | `no_platform` | Hiçbiri yok — `provider: null`, `url: null` |

**Output:** `{ provider, url, reason, fallback }`. `fallback: true` → requested veya default kullanılamadı.

**"Usable" tanımı:**
- URL non-empty + trim
- enabled flag true (yorum platformları için — sosyal/website N/A)
- `latestChecks` map'inde son `brokenWindowHours` (default 24) içinde **ok=false** kayıt yok ("broken-skip"). `latestChecks` boş Map ise broken-skip uygulanmaz — legacy davranış.

**Wave 3b kapsamında**: `latestChecks` boş geçirilir (`/r/[slug]` slug GET'inden gelmiyor). Wave 4'te slug endpoint genişler, latestChecks attached olarak public surface'a inilir → broken-skip otomatik aktif olur. Mevcut akışa kazandırılan tek **görünür değer**: sektör priority (örn. otel + Google place ID boş + Tripadvisor URL dolu → eskisi `null` thanks ekranı, şimdi tripadvisor'a yönlendirilir).

**`/r/[slug]` integration:**
- `RestaurantData` interface'ine 8 enabled flag eklendi (`googleEnabled`, `yemekSepetiEnabled`, vb. — opsiyonel, eski public surface tüketimi etkilenmesin diye).
- `/api/restaurants?slug=` GET endpoint select'ine 8 enabled flag eklendi (CLAUDE.md §14.1 defensive select pattern). **Bonus bug fix**: owner panelden bir platformu toggle off etse de eskiden public surface URL'i kullanmaya devam ediyordu — resolver `enabled: false` provider'ı atlar, owner toggle'ı public flow'a yansır.
- `triggerHighRedirect` içinde `platformUrls + platformParam` lokal değişkenleri silindi → tek `resolveBestRedirectPlatform` çağrısı + `targetPlatformUrl = resolution.url` + `fallbackPlatformId = resolution.provider ?? 'google'`.
- Feedback POST `platform` field'ı artık `resolution.provider` (gerçek yönlendirilen platform) — eskiden `platformParam` legacy 'google' fallback geçiyordu, şimdi semantik düzgün.

**Yapma:**
- Resolver'a DB çağrısı ekleme — saflık testabilite için kritik. `latestChecks` Map'i caller responsibility (slug GET'ten gelir veya boş geçilir).
- Sector priority sırasını resolver içinde hardcode etme — `SECTOR_PLATFORMS` (`src/lib/sector-platforms.ts`) export tek source. Yeni sektör veya platform priority değişikliği orada.
- `latestChecks` Wave 3b'de `/r/[slug]` slug endpoint'inden çekme — Wave 4 scope. Şu an boş Map → broken-skip yapılmaz, legacy davranış korunur. Wave 4'te endpoint genişletilince broken-skip otomatik aktif olur (resolver kontrat değişmez).
- `provider: null` + `url: null` durumunda 'google' default'a fallback ekleme — UI `<PlatformChip id={fallbackPlatformId}>` overlay görselini render eder; `null` durumda overlay zaten gösterilmiyor (`if (targetPlatformUrl)` branch'i atlar).
- ResolveOutput'a yeni field ekleme (örn. `confidence`, `latency`) — saf fonksiyon kontratı; genişletme test backward-compat'ı kırar.

**Yap:**
- Yeni provider eklerken: `RedirectProvider` literal'ına + `PLATFORM_ID_TO_PROVIDER` + `PROVIDER_FIELDS` + (opsiyonel) `SECTOR_PLATFORMS` + helper test case ekle (3+ test gerekir: requested usable, default fallback, sector priority).
- Wave 4 (broken-skip): `/api/restaurants?slug=` GET'i `latestChecks` field'ı ile genişlet (per-provider last 24h check). `/r/[slug]` `Map` construct edip resolver'a geçirsin. Edge cache header (60s/300sw) korunur.

#### 19.4.4 Otomatik retest cron + health API (Dalga 2, 2026-05)

Vercel Cron tarafından günde 1 kez (`0 4 * * *` UTC, owner trafiği etkilemez) `/api/cron/platform-link-retest` çağrılır → aktif restoran/aktif platform kombinasyonlarını paralel test eder → `PlatformLinkCheck` satırlarına `source: 'cron'` yazar. Owner panel "Son test" rozeti otomatik güncellenir; **Wave 4 broken-skip resolver'ı için fresh data** sağlar (cron olmadan latestChecks sadece owner manuel test ettiğinde dolu, çoğu provider'da boş kalır).

**`POST /api/cron/platform-link-retest`** (`runPlatformLinkRetest()` shared helper + `Authorization: Bearer ${CRON_SECRET}` guard):
- BATCH_SIZE = 25 restoran/run (escalable). Şu anki ölçek (10-50 restoran) tek run yeter, ileride `cursor` ile paginate.
- Promise.allSettled paralel (per-row isolation, CLAUDE.md §28.4 bulk pattern).
- Aktif tanımı = retest endpoint'iyle aynı (yorum: enabled+URL, sosyal/website: URL).
- `runPlatformLinkTest({ source: 'cron' })` (Wave 1 helper) — DB write helper içinde, cron orchestrator sadece active filtrele + paralel fan-out.
- `maxDuration: 300` (5 dk worst-case 25 × ~10 platform × 5sn timeout = 250 paralel HEAD/GET).
- Response: `{ restaurantsChecked, linksChecked, successes, failures, durationMs }`.

**`GET /api/restaurants/[id]/integrations/health`** — owner-scoped IDOR endpoint:
- Per-provider `{ url, enabled, latestCheck }` array (13 entry: 8 yorum + 4 sosyal + 1 website).
- `missingRecommended` array — sektör whitelist'inde olup URL'i boş olan provider'lar (örn. food + Yemeksepeti URL boş → "Yemeksepeti link'i ekleyebilirsiniz" recommendation).
- `counts: { active, inactive, untested, healthy, failing }` — UI client-side overview tile'larında kullanılır.
- `sector` — `detectSector(restaurant.category)` çıktısı.
- **`healthScore` field çıkarıldı** — ChatGPT'nin önerdiği fixed score formülü ("yeni provider eklendiğinde formül drift") subjective, doğal metric değil. UI client-side `failing / (active + inactive)` derive eder.

**Vercel Cron config** (`vercel.json` `crons` array'ine):
```json
{ "path": "/api/cron/platform-link-retest", "schedule": "0 4 * * *" }
```

**Maliyet**: günde 1 cron × 25 restoran × ~6-10 aktif platform = ~200-300 outbound HEAD/GET request/gün + 1 Vercel function invocation/gün. Şu anki ölçek için marjinal.

**Yapma:**
- Cron logic'ini `fetch(${appUrl}/api/cron/...)` ile self-fetch yapma (CLAUDE.md §21.13 antipattern). `runPlatformLinkRetest()` shared helper export edilmiş — admin manual trigger ileride eklenirse o helper'ı doğrudan çağırır.
- Cron schedule'ı 12-saatlik veya 6-saatlik yapma — provider'lar bot UA'larını rate-limit'ler; agresif test "broken" false positive yaratabilir. Günde 1 yeter, manuel retest endpoint zaten owner panelde mevcut (Wave 1).
- Health API'ye `healthScore: number` ekleme — formül subjective, drift kaynağı. UI client-side derive.
- Cron response'una individual platform results ekleme — debug için Vercel function logs yeter, response payload size küçük tutulmalı (Vercel cron timeout korkusu yok ama temiz contract).

**Yap:**
- Yeni cron path eklendiğinde: `vercel.json` schedule + helper'da `Authorization: Bearer ${CRON_SECRET}` guard + `maxDuration` explicit set + `Promise.allSettled` per-row isolation (CLAUDE.md §21 cron pattern).
- Health API'ye sektör-spesifik öneri ekleyeceksen `getSectorPlatforms` reuse — `SECTOR_PLATFORMS` (sector-platforms.ts) tek source.

#### 19.4.5 Broken-skip downstream (Dalga 4, 2026-05)

Wave 1-2-3'ü bağlayan son halka. `/api/restaurants?slug=` GET endpoint'i artık son 24 saatlik `PlatformLinkCheck` satırlarından provider başına latest sonucu attach ediyor; `/r/[slug]` bu data'dan `Map<provider, { ok, checkedAt: Date }>` oluşturup `resolveBestRedirectPlatform`'a geçiriyor. **Cron (Wave 2) sayesinde** owner manuel test etmese bile aktif platformlar otomatik kontrol ediliyor → broken-skip her aktif provider için çalışıyor.

**Akış:**
1. Cron (`0 4 * * *` UTC) tüm aktif platform link'lerini test → `PlatformLinkCheck` `source='cron'`.
2. Müşteri `/r/[slug]` açtığında slug GET edge cache'den (60s fresh / 5dk SWR) `latestChecks` field'ı dahil response gelir.
3. `/r/[slug]` Map construct edip resolver'a geçirir.
4. Resolver son 24 saat içinde `ok=false` olan provider'ı **atlar** (Wave 3b unit test'leri "broken-skip 24h içi" kapsamı).
5. Müşteri sağlam platforma yönlendirilir; broken provider'a düşmez.

**Edge cache propagation:** 60s fresh + 300s SWR (CLAUDE.md §19.3 mevcut cache header). En kötü durum 6dk owner gözüyle stale. Cron günde 1, dolayısıyla aynı dakika içinde 2x test sonucu gelmez — cache yeterli.

**Performance:** Slug GET artık 1 ekstra Prisma query (`platformLinkCheck.findMany take: 100 where: {restaurantId, checkedAt: gte 24h}`). `[restaurantId, provider, checkedAt]` index'i kullanılır. Edge cache hit ile DB yükü marjinal.

**Yapma:**
- `latestChecks` payload boyutunu büyütme (max ~800 byte). Geçmiş check'leri burada gönderme — owner panel'in `/checks` endpoint'i ayrı (CLAUDE.md §19.4.1).
- Pre-Wave-2 deploylarda `latestChecks` boş olur — resolver legacy davranışa düşer (broken-skip yapılmaz). Backwards-compat intact.
- `since` window'unu 1h'a indirme — cron 24h aralık, "broken" tespiti için pencere genişliği bu kadar olmalı.
- `select: { provider, ok, checkedAt }` minimal — `error`, `latencyMs`, `statusCode` public surface'a sızdırma (KVKK + payload bloat).

**Yap:**
- Yeni provider eklerken hiç ek iş yok — slug GET `latestChecks` reducer string key kabul eder.
- Cron `take` (BATCH_SIZE=25) artarsa: latestChecks query sınırlı (24h pencere + per-restaurant), yine performant.

#### 19.4.6 Franchise görünümü — "Tüm işletmeler" + linki diğer işletmelere uygula (2026-11, §49)

- `/dashboard/platforms` çok işletmeli sahipte iki sekme: **Bu işletme** (mevcut tek işletme sayfası) / **Tüm işletmeler** (`?view=all`). Matris `src/lib/platform-portfolio.ts` `buildPlatformPortfolio()` ile kurulur — aynı `platform-link-status` modeli, dolayısıyla hücre ile işletme sayfası asla farklı durum göstermez. Sütun = en az bir işletme için görünür yorum platformu; hücre = o işletmenin platform sayfası linki; "Yalnız düzeltilecekler" filtresi; "Tüm işletmeleri kontrol et" işletme işletme sırayla `/integrations/retest` çağırır (işletme başı rate limit).
- **Düzeltilecek** tanımı: sorunlu link VEYA hiç çalışan yorum linki yok. Eklenmemiş platform bir seçenektir, sorun değildir (restoran sektörü 8 platform önerir; hepsini eklemek gerekmez).
- Sosyal / mesaj platform sayfasında (Instagram, Facebook, WhatsApp) kayıtlı link `ApplyLinkToBusinesses` kartıyla diğer işletmelere kopyalanır: her işletme kendi `PUT /api/restaurants/[id]`'si ile (aynı doğrulama, yetki, audit), sırayla; işletme başı sonuç listelenir. **Yorum platformlarında yok** — her şubenin kendi Google / Yemeksepeti sayfası vardır.

### 19.5 Owner Activation Checklist (Phase 11.29, 2026-05)

Yeni restoran sahipleri için 5-step kurulum kontrol listesi. Owner dashboard top'ta `<ActivationChecklistCard />` görünür; 100% complete olduğunda kutlama state + dismiss CTA, dismiss sonrası kart gizli.

**5 step:**

| Step | Compute / tracking |
|---|---|
| `profile` | `restaurant.name` + `category` dolu (compute) |
| `google_link` | `googleReviewUrl` + `googleEnabled` + `checkProviderUrl` hard error değil (compute, warning OK — Phase 11.22 §19.4 disiplini) |
| `qr_downloaded` | `prisma.qrGeneration.count > 0` (compute — mevcut `rememberFeedbackQr` upsert'i kullanılır) |
| `qr_printed_shared` | `RestaurantActivationState.qrPrintedSharedAt` (manuel "Bunu yaptım" / "I did this" buton) |
| `first_feedback` | `prisma.feedback.count > 0` (compute) |

**ChatGPT'den 4 sıkılaştırma:**
- Schema 5 nullable timestamp (id+restaurantId+3) → **2 timestamp** (`qrPrintedSharedAt` + `dismissedAt`). Diğer 3 step compute ediliyor (CLAUDE.md §7).
- `qrDownloadedAt` field çıkarıldı → `QrGeneration` mevcut tablosu reuse, ek storage yok.
- `mark_qr_downloaded` PATCH action çıkarıldı → mevcut `rememberFeedbackQr` zaten kayıt yapıyor.
- "Suggested actions" ayrı kart çıkarıldı → checklist zaten incomplete step + CTA gösteriyor; tek-kart yeterli.

**Dosyalar:**
- `prisma/schema.prisma` `RestaurantActivationState` model — `qrPrintedSharedAt` + `dismissedAt` + auto `createdAt`/`updatedAt`. Restaurant cascade.
- `src/lib/activation.ts` — `computeActivation({ restaurant, state, qrGenerationCount, feedbackCount })` saf fonksiyon. Output: `{ steps[], completedCount, totalCount, percentage, isComplete, dismissedAt }`. Test edilebilir, deterministik.
- `GET /api/restaurants/[id]/activation` — owner-scoped IDOR. Promise.all aggregate (restaurant + state + qrGenerationCount + feedbackCount).
- `PATCH /api/restaurants/[id]/activation` — `{ action }` body: `mark_qr_printed` / `unmark_qr_printed` / `dismiss` / `undismiss`. Upsert + computed result return.
- `<ActivationChecklistCard />` — Pulse `bz-card`, 5-step list (Check / lucide step icon + label + done state + CTA), progress bar (lime), dismiss button (≥1 step complete sonrası), 100% complete success state (PartyPopper + lime tint).
- `/[locale]/dashboard/page.tsx` — owner home tek kurulum kartı gösterir: işletme yoksa `WelcomeCard`, ilk puan gelmediyse `FirstRunCard`, sonra `<ActivationChecklistCard>` (seçili işletme; tek adım kaldıysa tek satır). Müşteriler QR ile puan vermeye başladıysa (`QR_IS_OUT_AT` = 10 okutma) "kartı yazdırın" adımı kendiliğinden tamam sayılır (`src/lib/activation.ts`).

**UI davranış:**
- Loading → skeleton kart (5 satır + progress bar).
- Owner herhangi bir step CTA'sına tıklayınca ilgili sayfaya gider (profile → settings, google → settings#integrations, qr → /qr, feedback → /feedbacks).
- "Bunu yaptım" buton → `mark_qr_printed` PATCH → state güncel.
- Dismiss → `dismissedAt` set → kart gizli (frontend filter).
- 100% complete → success state + dismiss CTA.
- Dismiss izni: `completedCount >= 1` (anlamlı progress kuralı, ChatGPT önerisi).

**Yapma:**
- Permanent "Kurulum / Setup" sidebar item ekleme — ChatGPT'nin de tavsiyesi card-only.
- Suggested Actions ayrı kart yapma — checklist zaten incomplete step + CTA görünür.
- `qrDownloadedAt` field eklemek — `QrGeneration` mevcut, count sorgusu yeter.
- Per-restaurant settings sayfasına eklemek — bu PR'da scope dışı; kullanıcı isterse Wave A'nın takibinde eklenebilir.
- Backend dismiss validation — UI'da `canDismiss` zorlaması yeter; backend tüm dismiss çağrılarını kabul eder (idempotent + IDOR korunuyor).

**Yap:**
- Yeni step eklerken: `ActivationStep` literal'ı + `STEP_META` icon/label + `ctaHref` switch + (gerekirse) `RestaurantActivationState` field + `computeActivation` mantığı. 5 nokta — küçük genişleme.
- Lifecycle email Wave B (sonraki PR): activation result'ı tüketir → "QR not downloaded reminder" sadece `qr_downloaded` step incomplete iken gönder. `LifecycleEmailLog` model + cron + 4 yeni email.

<!-- §20 §4.5 ile birleştirildi (kanonik terminoloji tek bölümde) -->


### 19.5.1 Onboarding: Google'da bul, ilk QR, ilk hafta hatırlatması (kanonik, 2026-12-14, §38.299)

Kasım ölçümünde 46 sahip hesabından yalnız 3'ü son 30 günde panele girmişti; kayıt olanı sisteme oturtmak için:

- **İlk kurulum tek form + sonuç** (2026-12-24; `src/app/[locale]/onboarding/page.tsx`, `_components/BusinessForm.tsx`, `FirstQr.tsx`): işletme Google Places aramasıyla bulunur (`POST /api/google/places/search`; seçilen satır adı, adresi, şehri `cityFromAddress` ve türü `guessSectorFromCategory` ile doldurur, `src/lib/onboarding/place-prefill.ts`; listenin altında "Sonuçlar: Google Maps"), ya da ad + şehir elle yazılır; işletme türü aynı ekranda seçilir (zorunlu). "QR kodumu hazırla" işletmeyi oluşturur ve gerçek QR kartını gösterir: "PDF indir (A5)" + "PNG indir", sonra "Paneli aç". Sektör ayrı adım değildir, adım sayacı yoktur. Ekran değişince odak başlığa gider. "Sonra tamamla" yazılanları taslağa kaydeder; taslak sonuç ekranını açmaz. `?place=` + `?q=` (ücretsiz profil analizinden) ile gelince arama bir kez çalışır ve o kayıt seçilir. Sihirbaza kaydedilmeyen alan eklenmez.
- **`POST /api/onboarding/complete`**: `placeId` (ID-only `verifyPlaceId`, ücretsiz SKU; şüphede bağlanmaz) → `googlePlaceId` + `googleReviewUrl` + `googleEnabled`; `address` + `city` ayrı yazılır. Var olan işletmeye yalnız BOŞ Google bağlantısını doldurur. Sonra `ensureFirstQr` (varsayılan QR satırı) ve yalnız yeni işletmede ilk QR e-postası (`sendFirstQrEmail`, render-only `first-qr-ready`, ekler: A5 PDF + PNG). İstek e-postayı en çok 6 sn bekler (`firstQrEmail: sent | pending | failed | skipped`), kalanı `after()`.
- **PDF**: `src/lib/onboarding/qr-print-pdf.tsx` (react-pdf, A5, yalnız premium PNG; yazı tipi gerekmez). `GET /api/restaurants/[id]/qr/pdf` aynı dosyayı verir (QR geçmişine dokunmaz).
- **İlk hafta hatırlatması** (`src/lib/week1-return.ts`, lifecycle `week1_return`, render-only `week1-return`): 3–8 günlük, panele ilk gününden sonra dönmemiş sahibe bir kez; varyant `setup` (işletme yok → onboarding), `qr` (puan yok → QR sayfası; `first_feedback_tips` gittiyse atlanır), `ratings` (puan var → yorumlar). Sinyal `users.last_panel_seen_at`: panel düzeni `after()` içinde saatte en çok bir kez yazar (`touchPanelSeen`), impersonation'da yazmaz. `WEEK1_RULE_SINCE` (2026-12-14) öncesi hesaplara gitmez. `runLifecycleEmails` içinde çalışır (yönetici "şimdi çalıştır" dahil).
- **Çerez kartı** onboarding'de de gösterilmez (`inPanel`; "Devam" düğmesini kapatıyordu).
- **Yapma**: ilk kurulumu yeniden adımlara bölme ya da kaydedilmeyen alan ekleme; Places araması kapalıyken kilitleme (elle yol her zaman açık); QR e-postasını eski işletmeye yeniden gönderme.

---

## 21. Pulse Mail System (2026-04 Pulse mail handoff)

Buaze mail katmanı 2026-04 Claude Design "buaze-mail" handoff bundle'ı temel alınarak Pulse design system'ine taşındı. Eski neo-brutalist `SHARED_LAYOUT` (3px border + 6px offset shadow + tek harf "B") tamamen kaldırıldı.

### 21.1 Klasör yapısı

```
src/lib/email/
├── tokens.ts           # PULSE renk paleti + FONTS + Instagram handle
├── escape.ts           # HTML escape (mevcut yardımcı taşındı)
├── layout.ts           # pulseLayout({subject, preheader, content, eyebrow, darkHeader, footer})
├── components.ts       # renderLogo / renderHeader / renderFooter / renderButton / renderEyebrow / renderEcgDivider / renderStarRow / renderStatGrid / renderH1 / renderH2 / renderP / spacer
└── templates/
    ├── forgot-password.ts
    ├── welcome.ts
    ├── form-confirmation.ts   # contact | career | roi | newsletter (tek template)
    ├── low-rating-alert.ts    # rating ≤ 3
    ├── new-review.ts          # rating ≥ 4
    ├── weekly-report.ts
    ├── newsletter.ts          # aylık Pulse bülteni
    ├── customer-reply.ts      # düşük puan müşteriye yanıt
    ├── trial-ending.ts
    └── index.ts               # re-export
```

`src/lib/email.ts` şimdi sadece **Resend HTTP layer** + **public sender'lar**:
- `sendResendEmail` (private), `sendMail` (legacy generic)
- `sendFeedbackNotification` (rating ≤ 3 → low-rating-alert, ≥ 4 → new-review)
- `sendWeeklyDigest`, `sendPasswordResetEmail`
- `sendWelcomeEmail`, `sendFormConfirmationEmail`, `sendCustomerReplyEmail`, `sendTrialEndingEmail`, `sendNewsletterEmail`
- `getUnsubscribeUrl(token)` utility

### 21.2 Mail mobile-first kuralları

Email client'ları (Outlook, Gmail) flex/grid çoğunlukla desteklemez. Tüm template'ler **table-based** + `@media (max-width:600px)` tek breakpoint:

- `<td class="stack-col">` mobile'da `display:block;width:100%` — 2-sütun row'lar dikey stack.
- `<table class="stack-row">` parent — nested grid'lerde de stack davranışı.
- Min font-size **14px** (iOS auto-zoom önleme), buton padding **min 14px 24px** (44px touch target).
- Görseller `style="max-width:100%;height:auto;"` + HTML `width="100%"` attr.
- Hidden preheader: `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">…</div>`.
- Google Fonts `@import` (Outlook fallback Arial/Helvetica), `<!--[if mso]>` MSO conditional.

### 21.3 Newsletter & Marketing cron

Yeni cron: `/api/cron/monthly-newsletter` schedule `0 9 1 * *` (her ayın 1'i 09:00 UTC, `vercel.json`'da tanımlı).

Davranış:
- `unsubscribedAt: null` aboneleri pull eder.
- Locale başına son 3 aktif blog post (`isActive: true`, `orderBy: createdAt desc`).
- Resend rate limit (10/sn) için 120 ms throttle.
- `unsubscribeToken` legacy abonelerde yoksa `crypto.randomBytes(24).toString('hex')` ile backfill edilir.
- Issue numarası deterministik: `(year - 2026) * 12 + (month + 1)`.

Auth: `Bearer ${CRON_SECRET}` (CLAUDE.md §14.1 mevcut env'i kullanılır, yeni env yok).

### 21.4 Newsletter signup → unsubscribe akışı

| Adım | Kod yolu | Davranış |
|---|---|---|
| Signup | `POST /api/newsletter` | Upsert + `unsubscribeToken` üretimi (yeni kayıt) |
| Mail | Aylık cron | `getUnsubscribeUrl(token)` footer'a gömer |
| Unsubscribe | `GET /api/newsletter/unsubscribe?token=...` | `unsubscribedAt = now()` set + Pulse stilinde plain HTML "Aboneliğin sonlandı" sayfası |

Schema: `NewsletterSubscriber.unsubscribeToken String? @unique` (Prisma 6.x, migration deploy akışında uygulanır).

### 21.5 Admin newsletter sayfası (`/admin/newsletters`)

Sadece superadmin. `/admin/customers/page.tsx` pattern'i temel alındı (mobile cards + desktop table):
- 4-sütun summary card grid (mobile 2-col): toplam abone, aktif, iptal, iptal oranı %
- Filtreler: range (7d/30d/90d/all), status (aktif/iptal/all), locale (tr/en/all), source (dinamik distinct), debounced email search
- "Yenile" + "CSV İndir" + "Şimdi gönder" butonları
- "Şimdi gönder" → POST `/api/admin/newsletters/trigger` → internal `Bearer CRON_SECRET` ile cron'a fetch (compose UI kasıtlı yok, scope creep önleme)

Sidebar (`AdminSidebar.tsx`): superadmin section'ında `Mail` ikonu, kanonik label "Bülten Aboneleri" / "Newsletter".

### 21.6 Mevcut akışlardaki entegrasyonlar

Bu rotalar artık Pulse template'lerini kullanır:

| Rota | Template | Tetik |
|---|---|---|
| `POST /api/auth/register` | `welcome` | Hesap oluşturulduktan sonra fire-and-forget |
| `POST /api/contact` | `form-confirmation` (contact) | Kullanıcıya onay (admin maili eski formatta kalır) |
| `POST /api/careers/apply` | `form-confirmation` (career) | Başvuran onayı |
| `POST /api/roi/save` | `form-confirmation` (roi) | ROI hesap onayı |
| `POST /api/feedback/[id]/reply` | `customer-reply` | Düşük puanlı müşteriye yanıt |
| `POST /api/feedback` | `new-review` (≥4★) / `low-rating-alert` (≤3★) | Restoran sahibine bildirim |
| `GET /api/cron/weekly-digest` | `weekly-report` | Haftalık digest |
| `POST /api/auth/forgot-password` | `forgot-password` | Şifre sıfırlama |

### 21.7 Tasarım kaynağı (referans, src/'ye kopyalanmaz)

`/tmp/design-pkg/buaze-mail/` (Claude Design handoff bundle, git-tracked değil, lokal `.design/` analoji). Tüm 9 template + shared.jsx orijinalleri orada. AB-test-result template'i ertelendi (sistem feature'ı yok, eklenirse `/api/admin/abtests/...` ile birlikte gelmesi mantıklı).

### 21.8 Yeni template eklemek

1. `src/lib/email/templates/<name>.ts` — `render<Name>(params, locale): { subject, html, text }` exportu
2. `templates/index.ts` re-export ekle
3. `src/lib/email.ts` içine `send<Name>Email(...)` sender helper
4. Tetikleyici route'u plug et (sender çağırılır)

**Yapma**: `react-email` / `mjml` dep ekleme (CLAUDE.md §7 minimum dependency). Pulse layout helper'ları yeterli.

### 21.8.1 FeedbackReply.source

`FeedbackReply.source String? @default("manual")` — her yanıt 'manual', 'ai_copilot', veya 'template_fallback'. Trial-ending mailindeki "AI yanıt" sayacı bu kolonun `source: 'ai_copilot'` count'ına dayanıyor. Yeni reply UI eklerken (örn. mobile app, third-party kanal):

1. Frontend "Taslak oluştur" / suggest-reply çağrısı yaparsa → `setAiSource('openai' | 'template' | 'template-fallback')`.
2. Reply gönderirken POST `/api/feedback/[id]/reply` body'sine map et:
   - `'openai'` → `'ai_copilot'`
   - `'template'` veya `'template-fallback'` → `'template_fallback'`
   - Hiç AI çağrısı olmamış → `'manual'`
3. Reply gönderildikten sonra `setAiSource(null)` — sonraki manuel reply yanlışlıkla `ai_copilot` etiketlenmesin.

Backend `ALLOWED_SOURCES` set'i geçersiz değerleri sessizce `'manual'`'a düşürür.

### 21.9 Pixel-perfect 1:1 audit (Phase 16.1)

9 template `.design/` JSX prototipleriyle birebir hizalandı:
- **forgot-password**: 2x2 meta grid (Talep saati / IP / Cihaz / Hesap), token URL display + 6-digit code fallback, "Sen değil misin?" lime-soft card with 3px lime-deep left border, status pill ("Aktif · 30 dk geçerli")
- **welcome**: 4-step list with done/current/pending visual states (graphite check / lime current / muted pending), "İlk gün için" 4-card resource grid, secondary "Demo videoyu izle" CTA
- **form-confirmation**: animated check icon (nested limeSoft → lime), timeline visualization (left border + dot markers), 2 side cards (Acil durum + Beklerken)
- **low-rating-alert**: graphite alert bar with warning dot + timestamp, avatar circle (FEF3C7) review card, hashtag chips, Pulse AI dark editor card with tone label + edit/approve buttons, 3-col quick actions grid
- **new-review**: "● Canlı · Az önce geldi" status pill, gradient quote card (limeSoft → pure 2-stop with MSO solid fallback), avatar initials, primary "Teşekkür yaz" + secondary "Google'da paylaş" CTAs
- **weekly-report**: dark hero with 3 deltaed stats, 7-day bar chart (HTML/CSS bars with peak highlight), "Bu haftanın sözleri" 3-quote gallery, side-by-side limeSoft CTA card
- **newsletter**: dark featured article card (tek sütun: okuma süresi + başlık + excerpt + lime CTA), 4-item numbered list, stats band, future teaser, lime-highlight title positioning. **Not (2026-04 düzeltme)**: JSX prototipindeki sağ sütun "Pulse AI demo code block" (`> input.tone / > model.draft / latency: 1.2s`) **kaldırıldı** — statik içerikti, her ay farklı featured post seçildiğinde uyumsuz görünüyordu. Default preheader artık featured post excerpt'inden çekilir, fallback generic.
- **customer-reply**: lime-soft hero with restaurant card (graphite K initial), single-line italicized title, paragraph-bazlı letter body, 3 action items (override edilebilir), graphite coupon card with code + "30 gün" split, 2x2 contact grid (call + maps), italic signature
- **trial-ending**: warning eyebrow, dark usage card with **4-col grid** (yorum / ortalama / AI yanıt / +X% organik artış), 2 plan cards ("Pulse Starter" ₺499 + "Pulse Pro" ₺1.299), **absolute-positioned "ÖNERİLEN" badge** (MSO `<v:rect>`-aware fallback in `renderBadge({ position: 'absolute-tr' })`), "İlk ay %50" eyebrow, secondary "Detaylı karşılaştırma" link

**Yeni helper'lar** (`src/lib/email/components.ts`):
- `renderBadge` — MSO-conditional positioned badge
- `renderTwoColCards` — table-based 50/50 cards stack on mobile
- `renderBarChart` — `<td height="${pct}%">` cells
- `renderAvatarCircle` — circle with initial fallback
- `renderQuoteCard` — review row with avatar + stars + text
- `renderTimeline` — done/current/pending dot+line
- `renderStatusPill` — colored dot + label

**Layout updates** (`src/lib/email/layout.ts`): yeni media queries — `.col-half`, `.grid-4 td.cell`, `.badge-absolute`, `.bar-chart td` → mobilde stack/inline-block.

### 21.10 Source tracking

`NewsletterSubscriber.source` artık her abonede dolu. `<NewsletterSignup>` component opsiyonel `source?: string` prop alır; default `'footer'`. Footer'da explicit `<NewsletterSignup source="footer" />`. Yeni kayıt yolları (popup, blog inline, onboarding) eklenirken farklı source string geç → admin paneldeki `Kaynak` filter dropdown otomatik kategorileri gösterir.

### 21.11 Trial reminder mails

`src/lib/trial-reminders.ts` `runTrialReminders()` — günlük `/api/cron/lifecycle-emails` çalışmasının ikinci adımı (2026-11'e kadar ayrı `trial-reminders` cron'uydu, §21.39).
- `User.lastTrialReminderAt` field'ı dedup için (20-saat threshold)
- **Sadece 1 ve 3 gün kalan trial user'lara mail gönderir** (`TRIAL_REMINDER_DAYS = [1, 3]`). Kullanıcı başına trial sürecinde max 2 mail. SQL window 4 güne kadar geniş, precise filter helper içinde.
- Usage hesabı (tek `$transaction`): son 14 gün vs önceki 14 gün (growth %), ortalama puan, yorum sayısı, **Pulse AI ile gönderilen yanıt sayısı** (`feedbackReply.count({ source: 'ai_copilot' })`).
- Sender: `sendTrialEndingEmail` (Pulse `trial-ending` template); 2026-12'den beri paket kartları `getActivePlans` ile canlı paketlerden çizilir (`src/lib/email/plan-offer-mail.ts`, öne çıkan önce; sabit fiyat, indirim, "Pulse Pro" yok) ve "kalan deneme günleri kaybolmaz / otomatik çekim yok / veri silinmez" notları vardır; ekip üyelerine gönderilmez. Gönderimler arası `MAIL_SEND_GAP_MS` (550 ms, Resend 2 istek/sn).
- **Eşikleri değiştirmek**: `TRIAL_REMINDER_DAYS` tek değişiklik noktası.

### 21.12 Cron path listesi (mevcut)

`vercel.json` `crons` array'inde **15 entry** (2026-11'de 16'dan 14'e indi, §21.39; `loyalty-daily` ile 15). Tek source-of-truth: `vercel.json` — schedule için her zaman ona bak.

**Cron hata maili (§38.241, kanonik)**: Vercel, cron uç noktası 2xx dışı yanıt dönünce "cron run failed" maili atar. Tüm cron route'ları `export const GET = withCronGuard('/api/cron/<ad>', handleCron)` ile sarılır (`src/lib/cron-guard.ts`): gerçek Vercel çağrısında (`user-agent: vercel-cron`) handler'ın 5xx yanıtı veya fırlattığı hata **200 + `{ ok:false }`** olarak döner ve Sentry'ye (`tag cron`, cron başına tek issue fingerprint) yazılır. 401 korunur (CRON_SECRET bozuksa görünür kalmalı). Manuel/admin tetiklemede gerçek status döner. `tests/cron-guard.test.ts` her `vercel.json` cron'unun sarıldığını doğrular — yeni cron eklerken sarmayı unutursan test kırılır. Not: Hobby planda günlük cron saat içinde rastgele dakikada tetiklenir (04:00 → 04:59 gözlendi); Sentry `automaticVercelMonitors` yalnız Pages Router `pages/api` route'larını sardığı için bu projede hiç çalışmıyordu ve kaldırıldı.

| Path | Schedule (UTC) | Amaç |
|---|---|---|
| `/api/cron/expire-impersonation-sessions` | `0 1 * * *` | Süresi dolan destek oturumlarını kapat |
| `/api/cron/monthly-health-snapshot` | `0 2 1 * *` | Aylık sağlık snapshot'ı (§43) |
| `/api/cron/anonymize-ips` | `0 3 * * 0` | KVKK IP retention |
| `/api/cron/process-scheduled-deletions` | `0 3 * * *` | 30 gün dolan hesap silmeleri |
| `/api/cron/platform-link-retest` | `0 4 * * *` | Platform link sağlık kontrolü (§19.4.4) |
| `/api/cron/feedback-autodraft` | `0 5 * * *` | Pulse AI taslak güvenlik ağı (§43); `PULSE_AI_AUTO_DRAFT=on` değilse atlar (§15) |
| `/api/cron/google-reviews-autodraft` | `0 6 * * *` | Google yorum taslakları (§43); `PULSE_AI_AUTO_DRAFT=on` değilse atlar (§15) |
| `/api/cron/google-reviews-alert` | `0 7 * * *` (Coolify saatlik) | Bekleyen Google yorum uyarılarını tekrar dener; Google'a gitmez (§54) |
| `/api/cron/lifecycle-emails` | `0 8 * * *` | Owner günlük mailleri: lifecycle kuralları (§21.34) + deneme hatırlatması (§21.11) + kart dönemi bitiş hatırlatması (7 gün / 1 gün, `src/lib/plan-ending-reminders.ts`) + süresi biten kart dönemleri + ücretsiz pakete geçiş (§15.2) + salı günleri pazartesiden kalan mesai raporları (§68) |
| `/api/cron/weekly-digest` | `0 9 * * 1` | Haftalık rapor (§21.38) + aynı çalışmadan ops özeti + haftalık mesai raporu (§68; `?only=attendance` yalnız kalan / başarısız mesai maillerini gönderir) |
| `/api/cron/rating-drop-alert` | `0 11 * * 1` | Haftalık puan düşüşü uyarısı |
| `/api/cron/monthly-newsletter` | `0 12 1 * *` | Aylık bülten |
| `/api/cron/monthly-health-report` | `0 13 1 * *` | Aylık sağlık raporu maili (§43) |
| `/api/cron/billing-renewals` | `0 6 * * *` (Vercel test sözleşmesi; üretim Coolify saatlik `25 * * * *`) | Faturalama motoru: mutabakat, dönem sonu, tombstone, tarama, saklama (§44.3) |
| `/api/cron/loyalty-daily` | `20 7 * * *` (Coolify aynı) | Sadakat: doğum günü bildirimi + geri çağırma maili (§61) |

### 21.13 Cron logic'i admin panelden tetikleme (anti-pattern: self-fetch)

**Yapma**: `fetch(${appUrl}/api/cron/...)` ile kendi sunucusunu çağırma. Vercel serverless'ta cold start + 10s gateway timeout = 502.

**Yap**: Cron logic'ini ortak helper'a çıkar, hem cron GET handler hem admin trigger doğrudan invoke etsin.

Pattern (mevcut örnek `/api/cron/monthly-newsletter` + `/api/admin/newsletters/trigger`):
```ts
// src/app/api/cron/foo/route.ts
export async function runFoo(): Promise<FooResult> { /* logic */ }
export async function GET(req) {
  // Bearer ${CRON_SECRET} auth
  return NextResponse.json(await runFoo());
}

// src/app/api/admin/foo/trigger/route.ts
import { runFoo } from '@/app/api/cron/foo/route';
export const maxDuration = 60;  // explicit — abone sayısı arttıkça lazım
export async function POST(req) {
  // admin auth
  return NextResponse.json(await runFoo());
}
```

`maxDuration: 60` explicit set — Vercel default 10s, batch send gerektiren işler için yetersiz.

### 21.14 Recharts ResponsiveContainer pattern

**Yapma**: `<div flex flex-col h-[300px]><div flex-1 w-full><ResponsiveContainer width="100%" height="100%">` sandwich. Flexbox child'da `min-height: auto` default → ResponsiveContainer'ın ResizeObserver'ı `width(-1) and height(-1) of chart should be greater than 0` warning'i basıyor.

**Yap**: Fixed-height parent'ın doğrudan child'ı olarak ResponsiveContainer:
```tsx
<div className="h-[260px] sm:h-[320px] md:h-[350px] w-full">
  <ResponsiveContainer width="100%" height="100%">
    {/* chart */}
  </ResponsiveContainer>
</div>
```

Yeni grafiklerde `src/components/charts/MeasuredChart.tsx` paterni tercih edilir (§5.3).

### 21.15 Mail visual smoke test workflow

**Yerler**:
- `/api/dev/email-preview?template=...&locale=tr|en&format=html|text` — raw HTML / text response. Production'da 404 (Vercel preview dahil).
- `/admin/dev/mail-preview` — superadmin index sayfası, 9 template kart + locale toggle + "Önizle" + "Test mail at" butonları. Sidebar'da yalnız `NODE_ENV !== 'production'` ise görünür.
- `/api/admin/dev/send-test` — superadmin POST endpoint, seed data ile sender'ı çağırır, admin'in kendi e-posta'sına gönderir. Production'da 404. Rate limit: **10 mail / 5 dk / admin** (`mail-test:${adminId}` key'i, `rateLimit()` helper'ı). Misclick veya stuck button'dan korur.

**Seed data**: `src/app/api/dev/email-preview/seeds.ts` — her template için realistic placeholder. Yeni template eklerken bu factory'e seed entry ekle.

**Newsletter compose preview**: `/admin/newsletters/campaigns/{new,[id]}` formundaki "Önizle" butonu preview route'una `title`, `intro`, `postIds` query parametreleri geçer; render aşamasında DB'den o post'lar çekilip seed'in posts array'ini override eder. Bu sayede authored content gerçek post'larla eşleştirilmiş hâlde önizlenir.

**Release checklist** (her major mail değişikliğinden önce):
1. Lokal `npm run dev` → `localhost:3000/admin/dev/mail-preview`
2. 9 template'i 375px (mobile DevTools) ve 1440px (desktop) viewport'ta aç
3. Layout kırılma yok, font ≥ 14px, butonlar tıklanabilir
4. "Test mail at" butonu → kendi adresine gerçek gönderim
5. iPhone Mail / Gmail Web / Gmail iOS / Outlook Web kontrolü
6. Spesifik bakılacaklar: trial-ending "ÖNERİLEN" badge Outlook'ta, newsletter dark featured card 4 client'ta, forgot-password token URL hover/click

### 21.16 NewsletterCampaign

**Schema** (`prisma/schema.prisma` `NewsletterCampaign`):
- `title`, `intro` (override default Pulse copy)
- `postIds: String[]` — BlogPost id array (max 6, en az 1). Phantom id'ler cron'da sessizce skip
- `locale: 'tr' | 'en' | 'both'` — `'both'` aboneye locale'ine göre matching post'lar
- `status: 'draft' | 'scheduled' | 'sending' | 'sent' | 'failed'`
- `scheduledAt` + `sentAt` + `sentCount` + `failedCount`

**Cron precedence** (`runMonthlyNewsletter()` `src/app/api/cron/monthly-newsletter/route.ts`):
1. Explicit `campaignId` (admin "Şimdi gönder" yolu) → ilgili campaign
2. `status: 'scheduled'`, `scheduledAt <= now`, en eski → o campaign
3. Hiç campaign yoksa → fallback "son 3 aktif blog post" (legacy)

Send başlamadan campaign `'sending'`, bitince `'sent'` + `sentAt` + counts. Even partial failure marks campaign `'sent'` — re-fire'dan korur.

**Admin UI** (`/admin/newsletters/campaigns`):
- Liste: `page.tsx` desktop table + mobile cards, status pill, `sentCount/failedCount`, "Yeni kampanya" butonu
- Compose form: `NewsletterCampaignEditor.tsx` (ortak new + edit) — title + intro + locale + post checkbox grid + Taslak/Zamanla/Şimdi gönder mode
- Preview + Test mail butonları (yalnız `NODE_ENV !== 'production'`'da işe yarar)
- `'sent'` ve `'sending'` campaign'lar **immutable** (PATCH 409, DELETE 409)
- Sadece `'draft'` campaign silinebilir

**Sender override**: `sendNewsletterEmail({ title, intro, subject })` — set edildiğinde Pulse default "Sessiz misafiri…" hero'sunu replace eder, lime-highlight styling yerine plain title.

### 21.17 Newsletter source tracking pattern

(taşındı — alttaki §21.20'ye bak)

### 21.18 Vercel preview env'leri

**Mevcut durum (2026-05 doğrulandı)**: Vercel'de **`DATABASE_URL`, `DIRECT_URL`, `CRON_SECRET`, `RESEND_API_KEY`, `NEXT_PUBLIC_APP_URL`** Production + Preview + Development scope'larında set. **Yeni preview branch açıldığında ekstra konfigürasyon yok** — `prisma migrate deploy` build script'inde otomatik koşar, schema history uygulanır.

**Mevcut DB topology**: production DB tek paylaşılan Supabase instance (preview deploy'lar da aynı DB'ye yazıyor). Supabase Branching aktif değil (`supabase/` klasörü boş → PR'larda `Supabase Preview` check `skipped` normal).

**Schema değişikliği yaparken** (preview deploy'un prod'u kırmaması için):
- **Yapma**: NOT NULL kolon eklemek → eski koda yazan request fail eder
- **Yapma**: kolonu silmek → eski kod o kolonu okumaya devam eder, fail
- **Yap**: Her yeni kolon **nullable + default'lu**. Pulse mail PR'larında bu disiplin uygulandı (`FeedbackReply.source String? @default("manual")`, `User.lastTrialReminderAt DateTime?`, vb.)

**Preview deploy paranoidliği gerekirse**: Supabase Branching aktif edilebilir (yeni `supabase/migrations/` klasörü + Vercel-Supabase integration ayarı) → her preview kendi izole DB'sini alır, prod etkilenmez. Şu anki ölçek için gereksiz.

### 21.19 GitHub Actions CI

`.github/workflows/ci.yml` her PR'da koşar:
1. `npm ci` (lockfile-strict install)
2. `npx prisma generate` (stub DATABASE_URL ile, gerçek DB'siz)
3. `npx prisma validate` (schema syntax)
4. `npx tsc --noEmit -p tsconfig.json` (zero error)
5. `npx eslint .` (lint, max-warnings flag yok)

**Trigger**: `on.pull_request` (branch filter YOK — stacked PR'lar (base ≠ main) da koşsun, CLAUDE.md §21.22). Push event sadece `main` branch'inde tetiklenir (zaten merge sonrası verifiy için). Eski `branches: [main]` filter PR base'i `claude/*` olunca CI'ı tamamen atlıyordu — düzeltildi.

Concurrency cancel-in-progress: aynı PR'a yeni commit gelince eski run iptal. Workflow ~2-3 dk sürer. Local geliştirici için aynı 4 komutu local'de koşmak yeterli — CI sadece "review öncesi son güvenlik ağı".

`.github/pull_request_template.md` — her yeni PR'a Test plan / Backend etkisi / Risks bölümleri otomatik gelir.

### 21.20 FeedbackReply.source backfill

`scripts/backfill-feedback-reply-source.ts` — eski reply'ları `source = 'manual'` ile dolduran one-shot data migration. Schema migration kolonu ekler ama eski rows NULL kalır. Çalıştırmak (idempotent):

```bash
DATABASE_URL=... npx tsx scripts/backfill-feedback-reply-source.ts
```

Cron `'ai_copilot'` filter'ında zaten NULL'lar yer almıyor → backfill **opsiyonel**. Ama admin reports/analytics `GROUP BY source` sorguları "Unknown" bucket'ı görmek istemiyorsa run et.

### 21.21 Newsletter source tracking pattern

**`NewsletterSubscriber.source`** her abonede dolu olmalı. Yeni signup placement eklendiğinde:

1. Component'e `source` prop pas et (örn. `<NewsletterSignup locale={l} source="popup" />`)
2. `src/lib/newsletter-sources.ts` `NEWSLETTER_SOURCE_LABELS` haritasına eklemeyi unutma — admin UI ham string yerine label gösterir
3. Admin Kaynak filter dropdown'ı dinamik distinct query — yeni source otomatik görünür, label upgrade cosmetic

**Mevcut sources**: `footer`, `popup`, `blog_inline`, `dashboard_invite`, `onboarding`, `roi_form`, `homepage_hero`. Yeni eklemeler için CLAUDE.md'yi güncelle.

**Helper**: `getNewsletterSourceLabel(source, locale)` — admin UI + CSV export'ta tek nokta.

### 21.22 Stacked PR workflow (kanonik)

**Hedef**: Kullanıcı bazen birden fazla PR aynı anda açık tutuyor. Sadece **en son PR'ı** main'e merge ettiğinde tüm önceki PR'ların değişiklikleri de gelmeli — manuel sıralı merge yapmak zorunda kalmamalı.

**Yöntem — Stacked PR pattern**: Yeni branch açarken, eğer önceki feature branch'i hâlâ open PR'sa, **önceki branch'ten branch'le** (main'den değil). Yeni PR'ın base'i de önceki PR'ın head branch'i olur.

```
main
 └─ feature-A  (PR #100, base=main)
     └─ feature-B  (PR #101, base=feature-A)
         └─ feature-C  (PR #102, base=feature-B)
```

**Kullanıcı PR #102'yi main'e merge ettiğinde**:
- GitHub diff: A + B + C tüm commit'leri main'e gelir
- PR #100 ve #101 otomatik `Closed` olarak işaretlenir (içerikleri main'de)
- Status `Merged` değil `Closed` olur — ama kod main'e geçti, fonksiyonel olarak aynı

**Yeni AI/dev session'u feature branch açarken yapması gereken**:

1. Açık PR'ları kontrol et:
   ```bash
   git branch -r --no-merged origin/main | grep claude/
   ```
2. Eğer son commit'lediğin/PR'sı açık olan branch varsa → o branch'ten branch'le:
   ```bash
   git fetch origin <onceki-branch>
   git checkout -b claude/<yeni-feature> origin/<onceki-branch>
   ```
3. Yeni PR açarken `mcp__github__create_pull_request`'te `base: '<onceki-branch>'` (main değil)
4. PR description'da belirt: "Bu PR `<onceki-branch>` üzerine kuruludur. PR #<önceki> main'e merge'lenirse base otomatik main'e güncellenir."

**Eğer önceki PR yoksa veya kullanıcı paralel iş istediğini söylüyorsa** → main'den branch'le, base=main yap (klasik akış).

**Kontrol listesi (yeni feature branch öncesi)**:
- [ ] `git fetch origin main` — main güncel mi?
- [ ] Açık PR var mı? `gh pr list` veya GitHub UI'dan kontrol — yoksa `mcp__github__list_pull_requests`
- [ ] Stacked PR pattern uygulanacak mı? (cevap genelde **evet**, kullanıcı tek-PR-merge konforu istiyor)
- [ ] Branch ismi `claude/<scope>-<short-description>` formatında

**Pulse mail iterasyonlarında uygulanan örnek**:
- PR #68 base=main (`claude/analyze-codebase-dBomf`)
- PR #69 base=`claude/analyze-codebase-dBomf` (`claude/pulse-mail-followups`) — stacked
- PR #70 base=main (`claude/pulse-mail-hardening`) — #69 main'e merge edildikten sonra açıldığı için stack kırıldı, main'den branch'lendi

**Squash merge yan etkisi**: Kullanıcı GitHub UI'da "Squash and merge" seçerse stacked PR'ların commit'leri tek commit'e sıkışır → individual blame info kaybolur. "Create a merge commit" veya "Rebase and merge" history'yi korur. Kullanıcı tercihi.



### 21.23 Mail Deliverability — Spam'e düşmemek için

Pulse mail sistemi 5000+ mail/gün eşiğine yaklaşıldığında bulk sender olarak değerlendirilir. Gmail (Şubat 2024) + Yahoo + Apple Mail spam filter'ları için aşağıdaki kontroller **zorunlu**.

#### Otomatik (kod tarafında halledildi)

| Kontrol | Nerede | Detay |
|---|---|---|
| **`List-Unsubscribe` header** | `sendNewsletterEmail` (`src/lib/email.ts`) | Token-based HTTPS link + `mailto:` fallback. RFC 2369. |
| **`List-Unsubscribe-Post: One-Click`** | Aynı yer | RFC 8058. Gmail/Yahoo bulk sender requirement. |
| **`Precedence: bulk`** header | Aynı yer | Marketing trafik işareti. |
| **POST `/api/newsletter/unsubscribe`** | `src/app/api/newsletter/unsubscribe/route.ts` | RFC 8058 one-click POST endpoint — bad token'da bile 200 (RFC zorunluluğu). |
| **Plain text + HTML** | Tüm sender'lar | Resend `text` + `html` field'larını birlikte alır → tek-format spam tetiği yok. |
| **Default Reply-To** | `defaultReplyTo()` helper | `RESEND_REPLY_TO` veya `NOTIFICATION_EMAIL` env'lerine düşer. Marketing mail'de noreply-only sender Gmail'de risk. |
| **Unsubscribe link HTML body'de** | Newsletter footer | `EmailFooter` Pulse layout. Token-based, idempotent. |
| **`unsubscribedAt: null` filter** | Cron query'leri | İptal edenlere mail göndermez — complaint rate kontrolü. |

#### Kullanıcı tarafında (DNS + Resend dashboard)

Bunlar **kod ile yapılamaz**, Resend hesabında + DNS provider'da set edilmeli:

1. **SPF record** → Resend domain doğrulama yapınca otomatik talimat verir. `TXT @ "v=spf1 include:_spf.resend.com ~all"`. ✓ Resend dashboard'da yeşil tik kontrol et.
2. **DKIM** → Resend otomatik 3 CNAME record verir. ✓ Resend dashboard'da yeşil tik kontrol et.
3. **DMARC** → Manuel olarak ekle, DNS:
   ```
   TXT _dmarc "v=DMARC1; p=none; rua=mailto:dmarc@buaze.com; pct=100"
   ```
   - Başlangıç: `p=none` (sadece raporla, bloke etme)
   - 2 hafta sonra raporlar temizse: `p=quarantine` (şüphelileri spam'e yolla)
   - 1 ay sonra: `p=reject` (sertleştir)
4. **MX record** → buaze.com için aktif olmalı (mailto: ve bounce için). DNS provider'da kontrol et.
5. **`RESEND_REPLY_TO`** Vercel env'inde **set edilmeli** — `hello@buaze.com` veya monitored bir mailbox.
6. **Resend webhook** (opsiyonel ama önerilir): Bounce + Complaint event'lerini DB'ye kaydet, abone listesinden auto-remove. Gelecek scope.

#### Spam testi (deploy sonrası)

1. **mail-tester.com**: `/admin/dev/mail-preview` "Test mail at" butonu ile mail-tester'ın verdiği test adresine gönder → 10/10 puan hedefle. <8 ise raporu oku, eksiği gider.
2. **Gmail Postmaster Tools** (gönderim hacmi >100/gün olunca): https://postmastertools.google.com — domain reputation, IP reputation, spam rate metrikleri.
3. **Sender Score** (https://senderscore.org) — Resend shared IP score'unu görmek için.

#### Spam riski tetikleyen şeyler (yapma)

- ❌ `noreply@` from + Reply-To yok (yapıldı, default fallback eklendi)
- ❌ Subject'te `!!!`, ALL CAPS, "FREE", "$$$" gibi tetik kelimeler
- ❌ Image-only HTML (text yok). Bizim template'ler image + text dengeli ✓
- ❌ Gizli `display:none` text. Bizimki sadece preheader (RFC-uyumlu)
- ❌ URL shortener (bit.ly). Tüm linkler `buaze.com` direct ✓
- ❌ Yüksek bounce rate (>5%). Resend dashboard'da izle, geçersiz adresleri DB'den temizle.
- ❌ Yüksek complaint rate (>0.3% Gmail eşiği). `unsubscribedAt`'i hemen set et + bir daha mail gönderme ✓

#### Audit checklist (her ay)

- [ ] Resend dashboard: SPF + DKIM yeşil tik
- [ ] DMARC report mail'lerini oku (rua adresine düşüyor)
- [ ] Bounce rate < 5%
- [ ] Complaint rate < 0.3%
- [ ] mail-tester.com test mail'i 9+/10
- [ ] Gmail Postmaster: domain reputation "High" veya "Medium"

### 21.24 Favicon / icon asset envanteri

Üretim Coolify'dadır, `vercel.json` yönlendirmeleri orada çalışmaz: tarayıcıların istediği her simge gerçek dosyadır (`public/`).

- `favicon.ico` (48 px), `favicon.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png` (180 px), `site.webmanifest`. Google arama sonucundaki simge için kare ve 48 px'in katı PNG/ICO gerekir; SVG tek başına yetmez.
- `src/lib/root-metadata.ts` `siteIcons()` hepsini listeler (`?v=5`; simge değişince sayıyı artır). Admin → Site ayarları'ndaki favicon (`faviconUrl`) varsa onun yerine geçer.
- Organization `logo` (`src/app/[locale]/layout.tsx`): `ImageObject`, `/icon-512.png` (112 px altı ve SVG logo Google'da kabul görmez).
- Panelin kendi simgeleri ve manifesti ayrı (`/panel-*`, §66).
- `next.config.ts` simge, manifest, `/images/*` ve `/platforms/*` için uzun önbellek başlığı verir.

### 21.25 Lint baseline & technical debt

`eslint.config.mjs` Pulse mail PR'ları sonrası eklendi (CI workflow ilk koştuğunda 117 error + 94 warning yakaladı). Mevcut borcu warning seviyesinde tutup CI'ı çalışır halde bıraktık:

**Warning seviyesinde** (CI fail değil):
- `@typescript-eslint/no-explicit-any` — 100+ yer (hızlı yazılan API tipleri)
- `@typescript-eslint/no-unused-vars` — 30+ yer (unused import/destructure)
- `react/no-unescaped-entities` — 50+ yer (Türkçe içerik içinde tırnak)
- `react-hooks/exhaustive-deps` — birkaç yer (useEffect dep array)
- `@next/next/no-img-element` — birkaç yer (`<img>` yerine `<Image>` öneri)

**Halen error seviyesinde** (CI fail eder, yeni PR'larda düzeltilmeli):
- TypeScript syntax / type errors (tsc adımında yakalanır)
- Next.js critical patterns (örn. `<a>` yerine `<Link>` zorunluluğu)
- Tüm Next/typescript preset error'ları default kalmış kurallar

**Warning'leri tek tek temizleme stratejisi**:
- Yeni PR'da bir kuralı `'error'`'a çevir → ilgili dosyaları düzelt → CI yeşil olunca commit
- Örn: önce `no-unused-vars` (en az invasive), sonra `no-explicit-any` (saatler sürebilir)
- `npx eslint . --fix` otomatik düzeltebileceği şeyleri (1-2 düzine) hemen kapatır
- `next-env.d.ts` ignored — Next.js auto-generates, manuel düzeltilemez

**CI komut**: `npx eslint .` (max-warnings flag'i yok). Yeni error → fail. Mevcut warning → görünür ama bloke etmez.

**Next 16 hazırlığı**: `next lint` deprecated. ESLint CLI'a geçildi. `next/core-web-vitals` + `next/typescript` preset'leri aynen kalıyor; sadece lint runner değişti.

### 21.26 DB-driven mail content (29 template dosyası, 22 DB-driven — Pulse + lifecycle + ROI + verify-email + audit + Wave B-C + render-only ops surfaces)

> **2026-12-24 (§69)**: render-only `staff-panel.ts` eklendi (davet, yeni şifre, istek, yanıt); `SUPPORTED_MAIL_KEYS` değişmedi.
>
> **2026-12-23 (§68)**: render-only `attendance-weekly` eklendi (haftalık mesai raporu); `SUPPORTED_MAIL_KEYS` değişmedi.
>
> **2026-12-14 (§38.299)**: iki render-only şablon eklendi: `first-qr-ready` (onboarding ilk QR, ekli PDF + PNG) ve `week1-return` (ilk hafta hatırlatması); `SUPPORTED_MAIL_KEYS` değişmedi.
>
> **Güncel sayım (2026-12, §38.292)**: `plan-ending-reminder` (kart dönemi bitmeden 7 gün / 1 gün; kart saklama niyeti + bağlama açıkken motor kendi hatırlatmasını gönderdiği için atlanır) ve `free-plan-started` (ücretsiz pakete geçişte bir kez, 20 gün tekrar yok) eklendi → `SUPPORTED_MAIL_KEYS` = **24** (seed 48 row).
>
> **Önceki sayım (2026-11, §21.39)**: 6 gürültü maili + `onboarding-complete` kaldırıldı → `src/lib/email/templates/` = **29 template dosyası**, `SUPPORTED_MAIL_KEYS` = **22** (seed 44 row). Aşağıdaki sayımlar bu kaldırmadan öncedir.
>
> **Önceki sayım (2026-10, §38.241)**: müşteri kampanya maili özelliği kaldırıldı — `customer-campaign`, `owner-campaign-approved`, `owner-campaign-rejected` template'leri silindi. `src/lib/email/templates/` = **34 template dosyası**, `SUPPORTED_MAIL_KEYS` = **28** (seed 56 row). Aşağıdaki tarihsel sayım bu kaldırmadan öncedir.
>
> **Sayım** (2026-05-15 Wave D, §38.195): `src/lib/email/templates/` toplam **35 aktif template**. DB-driven olan 31'i `SUPPORTED_MAIL_KEYS`'te listelenir ve `scripts/seed-mail-templates.ts` 62 row upsert ile (31 × 2 locale) seedlenir. Wave D yeni template: `new-device-login` (fuzzy UA major + IP /16 fingerprint, login flow sync trigger). Tarihsel: Wave A 24 → Wave B 28 → Wave B4 30 → Wave C 34 → Wave D 35. Geri kalan 4 template **render-only** — public `send*Email` wrapper'ları yok, caller `render*()` + `sendResendEmail` inline kullanır: `contact-admin`, `owner-segment-mail`, `roi-admin-notification`, `roi-customer-report`. Tarihsel evrim: Phase 21.26 9 Pulse template, 21.27-21.34 lifecycle (4) + ROI (2) + verify-email (1) → 16; §38.105 campaign moderation (customer-campaign, owner-campaign-approved, owner-campaign-rejected) + §38.180 audit-completed → 20 DB-driven; Wave A audit 4 render-only render dosyasını da kataloga ekledi → 24; Wave B (§38.192) 4 yeni DB-driven template ekledi — `password-changed` (B1, security alert), `team-member-joined` (B2, owner notification), `team-member-removed` (B3, owner audit), `first-feedback-celebration` (B5, activation moment) → 28. Yeni template eklerken DB-driven ise `SUPPORTED_MAIL_KEYS` + seed + bu sayıyı senkronize tut; render-only ise sadece bu sayıyı + §38.A audit notunu güncelle.

**Schema** (`prisma/schema.prisma` `MailTemplate`):
- `key: String` — `'welcome' | 'newsletter' | 'trial-ending'` (MVP scope)
- `locale: String` — `'tr' | 'en'`
- `content: Json` — flat object: render fonksiyonunun inline `copy = isTr ? {...} : {...}` field'larıyla aynı isimler
- `editable: Boolean @default(true)` — KVKK/legal copy için Phase 2'de field-level lock
- `updatedById: String?` + `updatedAt: DateTime` — audit
- `@@unique([key, locale])` — bir (template, dil) için tek satır

**Helper** (`src/lib/email/copy-loader.ts`):
```ts
loadMailCopy<T>(key, locale, fallback) → Promise<T>
```
- DB'den `mailTemplate.findUnique` → JSON content çeker
- `{...fallback, ...dbContent}` shallow merge → admin sadece istediği field'ı override eder, kalan default kalır
- Process-local cache (60 sn TTL) — `Map<string, CacheEntry>`. Vercel serverless cold start'ta sıfırlanır, kabul edilen drift.
- DB error → fallback (mail kırılmaz). `console.error` ile log düşer.
- `invalidateMailCopyCache(key, locale)` — admin PATCH/DELETE sonrası cache bust

**Render fonksiyonu pattern** (welcome/newsletter/trial-ending):
```ts
export async function renderXxx(params, locale): Promise<{...}> {
  const inlineDefault = isTr ? {...} : {...};
  const copy = await loadMailCopy('xxx', locale, inlineDefault);
  // copy artık DB-merge'lı; render aynen devam
}
```
3 render fonksiyonu artık `async` — sender'lar `await renderXxx(...)` çağırır.

**Admin UI**:
- `/admin/mail-templates` (liste) — 3×2 = 6 kart grid, seeded/not-seeded durumu
- `/admin/mail-templates/[key]/[locale]` (edit form) — `MailTemplateEditor.tsx` schema-bilinçli alan listesi (`FIELDS_BY_TEMPLATE` map'i her template için input + textarea field'ları + hint'ler tanımlar)
- Eylemler: **Önizle** (yeni tab dev preview), **Test mail at** (admin'in kendi e-postasına), **Kaydet** (PATCH), **Varsayılana dön** (DELETE → kod-içi default)
- Sidebar: "Mail İçerikleri" (FileEdit icon, superadmin)

**API**:
- `GET /api/admin/mail-templates` — full grid (seeded/not seeded)
- `GET /api/admin/mail-templates/[key]/[locale]` — tek template content
- `PATCH /api/admin/mail-templates/[key]/[locale]` — content upsert + cache invalidate. Empty string field'lar drop edilir (admin "varsayılana dön" istediği field için).
- `DELETE /api/admin/mail-templates/[key]/[locale]` — full revert + cache invalidate

**Seed** (`scripts/seed-mail-templates.ts`):
```bash
DATABASE_URL=... npx tsx scripts/seed-mail-templates.ts
```
Idempotent. 6 satır upsert. Çağrıldığında **admin-edited content'i override eder** — operator "kod default'larına geri dön" istediğinde çalıştırılır.

**Phase 2 backlog** (yapılmadı, gelecek scope):
- Kalan 6 template DB-driven (forgot-password, form-confirmation, low-rating-alert, new-review, weekly-report, customer-reply)
- Dynamic placeholder injection: `${firstName}`, `${restaurantName}` gibi runtime substitution. Şu an `welcome.titleHi` `Merhaba ${name}.` interpolation render fonksiyonunda yapılıyor; admin override edemez (per-recipient personalization).
- `editable: false` field-level flag + UI read-only (KVKK metinleri için)
- Audit log (`MailTemplateRevision { templateId, content, editedAt, editorId }`)
- Redis-backed cache (multi-instance Vercel'de drift sıfır)

**Faz 1 hardcoded cleanup** (aynı PR):
- Newsletter `stats` array'i → `params.stats?` opsiyonel param. Cron geçirmediği için band gizlenir (eski `+184% / 1.4s` placeholder'ları yok).
- Weekly-report 3. stat hücre (`'1.4s'` response time) kaldırıldı → 3-col → 2-col layout. Backend tracking eklendiğinde tekrar `stats.push({...})` ile geri açılır.
- Customer-reply `defaultActions` (3 sabit Kadıköy hikayesi) silindi. `params.actions` undefined/empty → "Aldığımız aksiyonlar" kart gizlenir.
- Trial-ending fiyat fallback yorumla işaretlendi (Faz 2'de DB-driven olabilir).

### 21.27 Phase 2 — 5 template extension + KVKK field lock

**Genişletilen template'ler** (2026-04 Phase 2): `forgot-password`, `low-rating-alert`, `new-review`, `weekly-report`, `customer-reply`. PR #75 (welcome/newsletter/trial-ending) ile aynı pattern: render fn `async`, sender `await`, `loadMailCopy('xxx', locale, inlineDefault)`. **Form-confirmation** 4-variant yapısı (`contact/career/roi/newsletter`) bu PR'a alınmadı — Phase 3'te nested JSON ile DB-driven yapılacak.

**Field-level lock** (`src/lib/email/locked-fields.ts`):
- KVKK / güvenlik kritik field'lar admin UI'da `disabled` + 🔒 KVKK badge
- API PATCH endpoint server-side `stripLockedFields()` ile drop eder (defence in depth)
- Mevcut locked field'lar:
  - `forgot-password`: `statusText`, `notYouTitle`, `notYouBody`, `notYouLink`
  - `customer-reply`: `sentLine`, `sentSuffix` (Buaze attribution disclosure)

**Editor**: `MailTemplateEditor.tsx` 8 template entry, her field için opsiyonel `locked: true; lockReason: '...'` flag. UI render: `<input disabled>` + kırmızı border + lock icon + reason hint.

**`SUPPORTED_MAIL_KEYS` export** (`src/lib/email/copy-loader.ts`): API route + page validator + editor tek source-of-truth'tan import eder. Yeni template eklerken bu array'i + `MailTemplateKey` union'u + `FIELDS_BY_TEMPLATE` map'i + `TEMPLATE_LABELS` map'i + seed entry'i + (varsa) `LOCKED_MAIL_FIELDS` set'i — bağlantı checklist'i CLAUDE.md §21.26'da.

**Seed**: `npx tsx scripts/seed-mail-templates.ts` artık 16 satır upsert eder (8 template × 2 locale).

**Phase 3 backlog** (yapılmadı):
- form-confirmation DB-driven (nested `{ contact: {...}, career: {...}, roi: {...}, newsletter: {...} }` JSON)
- Dynamic placeholder injection (`${firstName}`, `${restaurantName}` runtime)
- Audit log (`MailTemplateRevision`)
- Redis cache (gerekli değil şimdilik — 60s drift kabul)

### 21.28 Phase 3 — `form-confirmation` 4-variant nested JSON

`form-confirmation` template'i **4 formType variant** taşır (`contact / career / roi / newsletter`); her variant 14 string field içerir. Phase 2'de erteleme sebebi: tek-row düz JSON yapısı 4 variant'ı doğru modelleyemiyordu. Phase 3 çözümü: aynı `MailTemplate.content: Json` schema'sıyla nested JSON.

**DB shape** (per locale row):
```json
{
  "contact":    { "subject": "...", "preheader": "...", ... },
  "career":     { ... },
  "roi":        { ... },
  "newsletter": { ... }
}
```

**Loader** (`src/lib/email/copy-loader.ts`): `loadMailCopy<T>` defansif normalisation iki shape kabul eder — flat `string` (8 template) **veya** plain object of strings (form-confirmation). Array / null / number / nested-deeper yine drop edilir.

**Render** (`src/lib/email/templates/form-confirmation.ts`): Async; iki seviyeli merge:
```ts
const merged = await loadMailCopy('form-confirmation', locale, FORM_COPY);
const variantOverride = merged[formType] ?? {};
const copy = { ...FORM_COPY[formType], ...variantOverride };
```
Admin sadece bir variant'ın bir field'ını override etse, kalan field'lar inline default'tan gelir.

**API endpoint** (`/api/admin/mail-templates/[key]/[locale]`): PATCH validation `parsed.key === 'form-confirmation'` ise top-level değerlere plain object kabul eder, içindeki string'leri trim + drop empty + drop non-string. Diğer 8 template hâlâ flat-only.

**Admin UI**:
- Tek route: `/admin/mail-templates/form-confirmation/[locale]` — `MailTemplateEditor` `templateKey === 'form-confirmation'` branch'inde `<FormConfirmationEditor>` render eder.
- `<FormConfirmationEditor>` 4 variant tab'ı (`İletişim / Kariyer / ROI / Bülten`) + her variant için aynı 14 field listesi.
- State: `Record<FormType, Record<string, string>>` — her tab kendi state'ini tutar; "Kaydet" tüm 4 variant'ı tek PATCH'te gönderir.
- Önizle / Test mail butonları aktif tab'ın variant'ını query string ile preview / send-test endpoint'ine geçirir.

**`<MailFieldInput>`** (`src/components/admin/MailFieldInput.tsx`) — tek input render component; flat editor + variant editor aynı şeyi kullanır (DRY). Locked badge + multiline + hint hepsi tek yerde.

**Liste sayfası**: `TEMPLATE_LABELS` 9 entry, grid otomatik 9 × 2 = 18 kart.

**Seed**: 18 row upsert (16 mevcut + 2 nested form-confirmation).

**Phase 4 backlog** (yapılmadı):
- Dynamic placeholder injection (`${firstName}`, `${restaurantName}` runtime substitution)
- Audit log (`MailTemplateRevision`)
- Redis cache (gerekli olduğunda)
- Per-field validation (max length, format) — şu an sadece trim + non-empty

### 21.29 Phase 4 — Dynamic placeholder injection

Admin CMS'inde editlenen copy field'larında runtime placeholder substitution. Admin "Merhaba ${firstName}." yazınca her mailde gerçek isimle dolar; her şey backward compatible — placeholder'sız field'lar olduğu gibi render olur.

**Helper** (`src/lib/email/placeholders.ts`):
- `MAIL_PLACEHOLDERS: Record<MailTemplateKey, string[]>` — per-template whitelist
- `substitutePlaceholders(text, vars, mode)` — `${key}` → vars[key]; mode='html' HTML-escape (XSS guard), mode='text' plain
- `validatePlaceholders(text, allowed)` — token whitelist check
- `findInvalidPlaceholders(content, allowed)` — flat veya nested (form-confirmation) content içinde ilk geçersiz token'ı bulur
- `deepSubstitute(value, vars, mode)` — recursive walk, string leaf'larda substitute

**Render fn pattern** (9 template'in tümünde):
```ts
const merged = await loadMailCopy('xxx', locale, inlineDefault);
const vars = { firstName: params.firstName || fallback, ... };
const copy = deepSubstitute(merged, vars, 'html');
const copyText = deepSubstitute(merged, vars, 'text');
// HTML body uses `copy.X` (HTML-escaped substitutions)
// Text body uses `copyText.X` (plain substitutions)
```

**Whitelist** (per template):
| Template | Placeholders |
|---|---|
| welcome | `${firstName}` |
| newsletter | `${firstName}` |
| trial-ending | `${firstName}` `${restaurantName}` `${daysLeft}` |
| forgot-password | `${firstName}` |
| low-rating-alert | `${restaurantName}` `${customerName}` `${rating}` `${branch}` |
| new-review | `${restaurantName}` `${customerName}` `${rating}` |
| weekly-report | `${restaurantName}` `${totalReviews}` `${avgRating}` |
| customer-reply | `${customerFirstName}` `${restaurantName}` `${ownerName}` |
| form-confirmation | `${firstName}` |

**API validation** (`PATCH /api/admin/mail-templates/[key]/[locale]`):
- `findInvalidPlaceholders(cleaned, MAIL_PLACEHOLDERS[key])` — typo yakalanır
- 400 response: `{ error: 'invalid_placeholder', field, invalid: [...], allowed: [...] }`
- Editor'lerde user-friendly Turkish error gösterilir

**Editor UI** (`MailFieldInput`):
- `field.placeholders?: readonly string[]` — input altında chip row görünür
- Tıklayınca caret konumuna `${token}` literal eklenir
- Locked field'lar chip göstermez (KVKK lock)
- Editor `FieldDef` schema'sı: yeni alanlar `placeholders: MAIL_PLACEHOLDERS[key]` ile etkinleştirilir

**Yeni placeholder eklemek**:
1. `MAIL_PLACEHOLDERS[key]` array'ine ekle
2. Render fn'inde `vars` object'ine değeri map et
3. (Opsiyonel) Editor `FieldDef.placeholders`'ı güncelle (hint UI için)

**XSS guard**: HTML mode substitution `escapeHtml` kullanır — admin "${customerName}" yazıp customer name `<script>` olsa bile mail'de `&lt;script&gt;` olarak çıkar. Text mode escape yapmaz (text mail saf metin).

**Phase 5+ backlog**:
- Audit log (`MailTemplateRevision`)
- Redis cache (multi-instance drift)
- Per-field validation (max length, format)
- Conditional placeholders (`${firstName ?? 'sevgili müşteri'}`)

### 21.30 Phase 5 — Audit log (`MailTemplateRevision`)

Mail template her edit'inde DB'ye snapshot yazılır. KVKK uyumu (kim ne zaman ne değiştirdi) + rollback yeteneği (admin yanlış save etse, önceki sürüme dön).

**Schema** (`prisma/schema.prisma` `MailTemplateRevision`):
```prisma
model MailTemplateRevision {
  id          String        @id @default(cuid())
  templateId  String?       // SetNull on MailTemplate delete (history survives)
  templateKey String        // denormalized for query after delete
  locale      String
  editType    String        // 'created' | 'updated' | 'deleted' | 'reverted'
  content     Json          // snapshot of the new content after edit
  editedById  String?
  createdAt   DateTime
}
```

**Endpoint'ler** (hepsi `prisma.$transaction(async tx => ...)` ile sarılı — audit log canlı row'la asla drift etmez):
- `PATCH /api/admin/mail-templates/[key]/[locale]` — upsert + revision tek transaction. `editType` upsert sonrası `createdAt === updatedAt` check'iyle atomik türetilir (find-then-upsert TOCTOU race kapatıldı).
- `DELETE /api/admin/mail-templates/[key]/[locale]` — delete + 'deleted' revision tek transaction. Order: delete önce → P2025 throw varsa transaction rollback olur, audit drift olmaz. SetNull FK ile audit history survive eder.
- `GET /api/admin/mail-templates/[key]/[locale]/revisions` — last 50 revision, editor username/email join'lü.
- `POST /api/admin/mail-templates/[key]/[locale]/revisions/[id]/revert` — upsert + 'reverted' revision tek transaction; revisionId path mismatch (templateKey/locale farklı) ise 400.

**Soft-prune** (`src/lib/email/revisions.ts` shared helper): PATCH/DELETE/revert hepsinin sonunda çağrılır. Last 50'yi tutar, geri kalanı `deleteMany`. Transaction'ın DIŞINDA — best-effort cleanup, atomically commit gerekmiyor.

**Editor UI**: `<MailRevisionHistory>` slide-over modal. "Geçmiş" butonu açar. Listede her revision için editType badge + tarih + editor + "İçeriği göster" expand + "Bu sürüme dön" buton. Revert sonrası editor state otomatik refresh (reloadKey trigger).

**Locked field defansı**: Revert sırasında `stripLockedFields()` yine çalışır — eski revision KVKK öncesi unlocked field içeriyorsa, revert apply eder ama locked field drop edilir.

**Cross-template guard**: revert endpoint revisionId path'iyle gelirken `templateKey` + `locale` mismatch olursa 400 döner. UI bug ile A template'ini B'ye revert etmeyi engeller.

**Phase 6+ backlog**:
- Diff viewer (revision A vs B side-by-side)
- Per-field history filtering
- Bulk export (KVKK soruşturma için CSV/JSON)
- Redis cache (multi-instance drift)
- Per-field validation (max length, format)
- Conditional placeholders (`${firstName ?? 'sevgili müşteri'}`)

### 21.31 Phase 6 — Per-field length validation

Mail template'lerde admin paste-bomb'larını engelleyen length validation. 300 karakterlik subject Gmail spam filter'ını tetikler, 500 karakterlik eyebrow hero layout'u 4 satıra wrap eder. Loose limits — gerçek abuse'u yakalar, küçük overage'larda nag etmez.

**Helper** (`src/lib/email/field-validation.ts`):
- `EXPLICIT: Record<string, FieldValidation>` — per-key override (`subject: 100`, `intro: 1000`, vb.)
- `getValidationByPattern()` — fallback: `*body*` 400, `*eyebrow*` 80, `*cta/link*` 60, default 200
- `validateField(key, value)` — null = valid, structured error = invalid
- `findInvalidField(content)` — flat veya nested (form-confirmation) content içinde ilk geçersiz field

**Limit table**:
| Field grup | Max | Sebep |
|---|---|---|
| `subject` | 100 | Gmail truncate ≥70, spam score ≥100 |
| `preheader` | 200 | Inbox preview |
| `*eyebrow*` | 80 | Single-line layout |
| `title*` | 80 | Hero h1/h2 wrap |
| `titleAccent` | 60 | Vurgu kelime |
| `intro` | 1000 | Body paragraph |
| `*body*` | 400 | Side card body |
| `*cta`/`*link*` | 60 | Button label |
| Other (default) | 200 | Generic chrome |

**API validation** (`PATCH /api/admin/mail-templates/[key]/[locale]`):
- `findInvalidField(cleaned)` placeholder validation'dan sonra
- 400 response: `{ error: 'invalid_field_length', field, reason: 'too_long' | 'too_short', max?, min?, actual }`
- Form-confirmation nested için path `variant.field` formatında

**Editor UI** (`MailFieldInput`):
- Live char counter input altında (sağ-aligned, mono font, 10px)
- Renk: `<%80` neutral gray, `>=80%` amber, `>100%` red
- Locked field counter göstermez

**TR error mapping** (editor `onSave`):
- `too_long`: `"subject" alanı çok uzun: 142 karakter (max 100).`
- `too_short`: `"cta" alanı çok kısa: 2 karakter (min 5).`

**Yeni field eklemek**: `EXPLICIT` dict'e ekle veya pattern-fallback'e güven. Çoğu yeni field name (`*Eyebrow`, `*Cta`) zaten covered.

**Phase 7+ backlog**:
- Diff viewer (revision A vs B)
- Bulk export (CSV/JSON revision history)
- Redis cache (multi-instance drift)
- Conditional placeholders (`${firstName ?? 'sevgili müşteri'}`)
- URL field format validation (`http(s)://` zorunluluk)

### 21.32 Phase 7 — Revision diff viewer

Phase 5 audit log'unun debug değerini katlayan field-level diff. Admin "ne değişmiş" görsün — JSON blob squint etmesin. jsdiff dep yok (CLAUDE.md §7 minimum dependency); copy field'ları string-bazlı, char-level diff yerine field-level "subject was X, now Y" daha actionable.

**Helper** (`src/lib/email/revision-diff.ts`):
- `DiffEntry` union: `{ kind: 'added' | 'removed' | 'changed', path, ... }`
- `computeDiff(before, after)` → `{ entries, unchangedCount }`
- Flat + nested (form-confirmation `variant.field` path) destekler
- Sort: `changed` → `added` → `removed`, alfabetik path

**Component** (`src/components/admin/MailRevisionDiff.tsx`):
- `before` + `after` prop (her ikisi `unknown`)
- 3 entry tipi:
  - `changed`: amber badge + `−` (red 50/60 bg) + `+` (emerald 50/60 bg)
  - `added`: emerald card
  - `removed`: red card
- Truncate at 200 char (uzun string'ler için)
- "Bu iki sürüm arasında değişiklik yok (12 alan aynı)" empty state

**Integration** (`MailRevisionHistory`):
- Her revision card'ında "Önceki sürümle farkı göster" buton (GitCompare icon)
- Click → inline expand: bu revision vs bir önceki revision
- Oldest revision için `before = {}` (empty start) → tüm field'lar `added` görünür
- "İçeriği göster" (raw JSON) buton korundu — diff özet, JSON detay

**Phase 8+ backlog**:
- Bulk export (CSV/JSON revision history)
- Redis cache (multi-instance drift)
- Conditional placeholders (`${firstName ?? 'sevgili müşteri'}`)
- URL field format validation
- A/B compare (any two revisions, not just adjacent)

### 21.33 Phase 8 — Operator alert on critical mail failure

Bazı mail akışları zaman-kritik: düşük puan uyarısı restoran sahibine ulaşmazsa şikayet saatlerce yanıtsız kalır. Forgot-password mail bounce ederse kullanıcı hesabına giremez. Sonsuza dek retry edemeyiz, ama ops'a "bu mail gitmedi" diyebiliriz, manuel müdahale etsinler.

**Helper** (`src/lib/email/ops-alert.ts`):
- `notifyOpsOfMailFailure({ template, recipient, reason, metadata })`
- Plain-text mail to `OPS_EMAIL` env (fallback `NOTIFICATION_EMAIL`)
- Subject: `[OPS] Mail send failed: ${template}`
- Body: structured failure context (template, recipient, reason, metadata, ISO timestamp)
- Uses `sendResendEmail` from `email-internal.ts` directly — public sender'lara recurse etmez (Resend outage'ında sonsuz alert loop riski)
- **Rate-limited** 10 alerts / template / 5 dk → outage'da inbox bombalanmaz
- Errors swallowed + console.error — caller'ın kararı zaten `false` dönmüş, üstüne throw atmak request crash eder

**Internal layer** (`src/lib/email-internal.ts`):
- `sendResendEmail` ayrı dosyaya çıkarıldı — ops-alert.ts ↔ email.ts circular dep önleyici
- email.ts public sender'ları artık `from './email-internal'` import eder

**Wired senders** (V1 — kritik HIGH-criticality):
- `sendFeedbackNotification` — düşük puan uyarısı + 5★ yorum (rating ≥4 → 'new-review' template, <4 → 'low-rating-alert')
- `sendPasswordResetEmail` — kullanıcı hesabı locked durumda; ops manuel recovery code issuer
- `sendCustomerReplyEmail` — düşük-puan müşterisi yanıt almadı; müşteri ilişkisi riski

**NOT wired** (V2 backlog):
- `sendWelcomeEmail` — re-trigger admin panelden mümkün
- `sendNewsletterEmail` — bulk; ops bombalanır
- `sendTrialEndingEmail` — daily reminder; tek kaçırma kritik değil
- `sendFormConfirmationEmail` — UX teyit; gitmeyince kullanıcı tekrar dener

**Yeni env**: `OPS_EMAIL` (opsiyonel) — production ops distribution list. Yoksa `NOTIFICATION_EMAIL` fallback. Hiçbiri yoksa alert sessiz kalır + console.error ("no recipient configured").

**Yeni sender'a wire eklerken**:
1. Sender fn'inde `await sendResendEmail(...)` sonucunu yakala (`const ok = await ...`)
2. `if (!ok) { await notifyOpsOfMailFailure({ template, recipient, reason, metadata: { ... } }); }`
3. `return ok` — ops alert async ama caller-blocking değil (sender yine boolean döner)

**Phase 9+ backlog**:
- Retry on transient errors (5xx, network) — exponential backoff [500ms, 1s, 2s]
- DB persistence (`MailDeliveryLog` table) — admin paneli "failed mails" list + manual re-send
- Resend webhook integration → bounce/complaint → auto unsubscribe + ops alert
- Slack webhook alternative (ops mail yerine)

### 21.34 Lifecycle email infrastructure (Phase 11.30, 2026-05)

Cron-driven, idempotent owner lifecycle email'leri (2026-11 itibarıyla 3 kural, aktif işletme başına; bağlam işletme başına 4 sorgu yerine toplam 2 `groupBy` ile kurulur, kullanıcılar en yeniden eskiye taranır — §21.39). Orijinal 4 email type — welcome (Phase 21.6) + trial-ending (Phase 21.11) zaten mevcut, bu Wave B onların etrafına context-aware reminder + reactivation katmanı ekler.

**4 yeni email:**

| Type | Trigger | Cooldown | Hedef |
|---|---|---|---|
| `qr_not_downloaded` | account ≥ 1 gün, `QrGeneration.count = 0` | lifetime once | onboarding sonrası QR'a hiç dokunmayan owner |
| `first_feedback_tips` | `QrGeneration.count > 0`, ≥ 2 gün önce indirildi, `Feedback.count = 0` | lifetime once | QR var ama yorum yok — yerleştirme/çağrı tipleri |
| `upgrade_suggestion` | aktif abonelik modülleri yöneten ve Pulse AI + sadakat kartı içermeyen pakette (Başlangıç) + `Feedback.count ≥ 50` (2026-12; eski `plan='starter'` hiç yazılmıyordu) | 30 gün | öneri canlı paket listesinden (`pickUpgradeOffer`, `plan-offer-mail.ts`) |
| ~~`inactive_reactivation`~~ | **2026-11'de kaldırıldı (§21.39)** — aktivite `user.updatedAt`'ten okunuyordu, giriş bunu güncellemiyor; her gün panele giren sahiplere "uzun süredir görüşemedik" gidiyordu | — | — |

**Dosyalar:**
- `prisma/schema.prisma` `LifecycleEmailLog` model — `userId?` + `restaurantId?` + `type` + `sentAt` + `metadata: Json?`. 2 composite index (`[userId, type, sentAt]` + `[restaurantId, type, sentAt]`).
- `src/lib/email/lifecycle.ts` — `alreadySent({userId?, restaurantId?, type, cooldownDays?})` + `recordSent({userId?, restaurantId?, type, metadata?})`. Cooldown undefined → lifetime (any prior log skips).
- `src/lib/lifecycle-email-rules.ts` — `applyLifecycleRules({user, restaurant, appUrl, now?})` 4 kuralı sırayla check + fail-soft `runRule` helper. `buildLifecycleContexts(userIds, appUrl)` aggregate context inşası (per user × restaurant: qrFirst + qrCount + feedbackCount + lastFeedback).
- `src/lib/email/templates/{qr-not-downloaded,first-feedback-tips,upgrade-suggestion,inactive-reactivation}.ts` — 4 yeni Pulse template (TR/EN inline default + DB-driven `loadMailCopy` + `deepSubstitute` placeholder).
- `src/lib/email.ts` — 4 yeni public sender (`sendQrNotDownloadedEmail`, vb.).
- `src/app/api/cron/lifecycle-emails/route.ts` — `GET` cron (BATCH_SIZE=100, `maxDuration: 300`, `Authorization: Bearer ${CRON_SECRET}` guard). `runLifecycleEmails()` shared helper export'lu (admin manuel trigger ileride). Fail-soft: bir user/rule fırlatırsa diğerleri devam eder.
- `vercel.json` — `0 8 * * *` UTC daily (Türkiye 11:00, sales window).
- `scripts/seed-mail-templates.ts` — 4 yeni template × 2 locale = 8 row, empty content `{}` (admin override etmediği sürece render fn inline default kullanır).
- `src/lib/email/copy-loader.ts` `SUPPORTED_MAIL_KEYS` + `placeholders.ts` `MAIL_PLACEHOLDERS` extension.

**ChatGPT'den 5 sıkılaştırma:**

| Boyut | ChatGPT | Wave B |
|---|---|---|
| Welcome email | yeni eklensin | **Mevcut** (`sendWelcomeEmail` Phase 21.6) — `register` endpoint zaten gönderiyor; cron tekrar göndermez |
| Trial ending email | yeni eklensin | **Mevcut** (`/api/cron/trial-reminders` Phase 21.11) — duplicate cron önleme |
| Lifecycle log payload | rich JSON metadata | **Sade** — `userId?/restaurantId?/type/sentAt`. metadata Json? yer tutucu, şu an kullanılmıyor (geleceğe bırakıldı). |
| Cron schedule | "daily or every 12 hours" | **Günde 1** (`0 8 * * *` UTC) — 24h cooldown güvenliği + sales window saati. |
| Activation entegrasyonu | her email'e geçirilmeli | **Compute zamanında**: `qrGenerationCount` / `feedbackCount` zaten context'te; ayrıca `applyActivation()` çağrısı yapılmıyor (gereksiz hop). |

**Idempotency garantisi:**
- Lifetime cooldown (`qr_not_downloaded` + `first_feedback_tips`) — herhangi bir log varsa skip. Owner durumu değişse bile (örn. QR indirip silse?) mail tekrar gönderilmez.
- 30-gün cooldown (`upgrade_suggestion` + `inactive_reactivation`) — log içinde son `sentAt > now - 30d` ise skip.
- Cron her gün çalışır → idempotent kontrol her döngüde, duplicate yok.

**Maliyet:** Günde ~100 user × 4 rule = 400 condition check; tipik %10-20 hit = 40-80 outbound email/gün. Resend free tier 3000/ay yeter (~30%). Vercel function 1 invocation/gün.

**Yapma:**
- LifecycleEmailLog'a kullanıcı PII ekleme (email, IP) — `userId` referansı yeter.
- Welcome veya trial-ending'i bu cron'a taşıma — mevcut trigger'lar (register endpoint + trial-reminders cron) zaten doğru kullanıcı zamanında çağrılıyor.
- Cron schedule'ı 12-saatlik veya 6-saatlik yapma — 24h cooldown + sales window kuralı bozulur, bilingual user'ları gereksiz yere uyandırır.
- Cron self-fetch antipattern (`fetch(${appUrl}/api/cron/...)`) — `runLifecycleEmails()` shared helper export'lu, admin manuel trigger doğrudan çağırır (CLAUDE.md §21.13).
- LifecycleEmailLog metadata'ya tüm context (rating, feedback list) yazma — çoğu mail post-debug için gereksiz, log büyür.

**Yap:**
- Yeni lifecycle email eklerken: `LifecycleEmailType` literal + `applyLifecycleRules` içine yeni `runRule` çağrısı + sender + template + `SUPPORTED_MAIL_KEYS` + `MAIL_PLACEHOLDERS` + seed entry. 7 nokta. Mevcut 4 email pattern'i kopya.
- Cooldown yeni email için lifetime mı interval mı karar verirken: irreversible aksiyon (welcome onboarding) → lifetime; reversible/recurring bağlam (upgrade öneri, inactive) → 30 gün.

### 21.35 Wave B — Search button audit (Phase 11.30, 2026-05)

Phase 11.27 shell restore sonrası kullanıcı "search button pasif" raporu yaptı. Audit sonucu: shell canonical hâlinde **2 buton aktif** (xl üstü/altı + Cmd+K klavye + CommandPalette mount). Bu Wave B PR'ında ek değişiklik yapılmadı — kullanıcı tekrar rapor ederse spesifik fix Wave C'de yapılır.

### 21.37 Lifecycle email admin trigger UI (Phase 11.31, 2026-05)

Wave 3+ improvement (A) — superadmin paneline elle cron tetikleme + son 50 gönderim log viewer'ı. Cron schedule'dan bağımsız (`0 8 * * *` UTC günlük çalışmaya devam eder), bu UI sadece **debug + monitoring** için.

**Dosyalar:**
- `POST /api/admin/lifecycle-emails/trigger` — superadmin gate, rate limit 5/dk, `maxDuration: 300`. `runLifecycleEmails()` shared helper (CLAUDE.md §21.13) doğrudan çağırır — self-fetch antipattern yok. Cron'la aynı idempotency kuralları (`LifecycleEmailLog` cooldown).
- `GET /api/admin/lifecycle-emails/logs` — superadmin gate. Query: `?type=...&days=7|30|90`. Response: `{ stats: { sent7d, sent30d, byType, total }, logs: [{id, type, sentAt, user, restaurant, metadata}] (last 50), range }`. User + Restaurant FK yok modelde (CLAUDE.md §21.34) — manuel enrich (`Promise.all` + Map lookup, KVKK-safe minimal field select).
- `/admin/dev/lifecycle-emails/page.tsx` — Pulse `bz-card` UI: trigger button (Loader2 spinner + Zap icon) + 4 stat tile (sent 7d/30d/total/byType) + 2 filter dropdown (type / days) + last 50 log table. Trigger sonrası logs otomatik reload — yeni gönderimler görünür.
- `AdminSidebar` — superadmin "Mail" group'una `Yaşam Döngüsü` / `Lifecycle` entry eklendi (mevcut `/admin/dev/mail-preview` pattern ile aynı, NODE_ENV koşullu DEĞİL — production'da da görünür çünkü bu canlı ops gözlem aracı).

**ChatGPT'den 2 sıkılaştırma:**
- Per-user manuel trigger ("X kullanıcı için cron'u zorla çalıştır") **çıkarıldı** — main trigger button + log viewer yeterli, complexity Wave 3+ ileri scope.
- Test mail sender ("admin'in kendi adresine") **çıkarıldı** — mevcut `/admin/dev/mail-preview` zaten bu işlevi yapıyor, duplicate.

**Yapma:**
- Per-user trigger için yeni endpoint açma — `runLifecycleEmails()` BATCH_SIZE=100 user'ı işliyor; tek user için tüm cron'u tetiklemek (idempotency zaten skip eder). Gerçek "test bu user için" gerekirse `/admin/dev/mail-preview` direct render kullan.
- Log viewer'da kullanıcı email'ini diğer admin'lere ifşa etme — şu an admin endpoint sadece superadmin'e açık; ileride manager rol eklenirse `email` hide edilmeli.
- Logs'a metadata content render etme — şu an `metadata: Json?` boş tutulmuş (Phase 11.30 kararı), UI'da sadece `<pre>` ile dump edilir; structured display gerekirse model genişletilmeli.

**Yap:**
- Yeni lifecycle email type eklendiğinde `TYPE_LABEL` (UI) + `VALID_TYPES` (logs endpoint) + `Lifecycle*Email` enum (helper) güncelle. 3 nokta.
- Cron schedule değişimi → bu UI'ı etkilemez; trigger button cron'dan bağımsız çalışır.

### 21.36 Admin sidebar — collapsible groups

Superadmin sidebar'ında 14+ menü item vardı; mail/user/content kategorileri karışıktı. Operatör scroll edip ne ne diye tahmin ediyordu. 3 grupta collapsible accordion ile düzenlendi — her grup tek tıkla açılıp kapanır, aktif route otomatik açılır, expand state localStorage'da korunur.

**Schema** (`src/components/admin/AdminSidebar.tsx`):

```ts
type NavItem = { type: 'item'; href; icon; label; roles };
type NavGroup = {
  type: 'group';
  id: string;
  icon; label; roles;
  children: Array<{ href; icon; label }>;
};
```

**Superadmin grupları**:
| Grup | İçerik |
|---|---|
| **Kullanıcılar** | İşletme Sahipleri · Yöneticiler · Müşteriler |
| **Mail** | Bülten Aboneleri · Bülten Kampanyaları · Mail İçerikleri · (+ Mail Önizleme dev only) |
| **İçerik** | Blog Yönetimi · Duyurular |

Üst seviyedeki tek-tek item'lar (Dashboard, QR, Yorumlar, Analitik, Site Ayarları, Profilim) korundu — her gün kullanılan navigation hızlı erişimde.

**UX davranışı**:
- Group header'a tıkla → expand/collapse
- Aktif route bir grup'un child'ında ise → grup **otomatik açılır** (childActive state)
- Expand state `localStorage['buaze.admin.sidebarGroups']`'a yazılır (key: `Record<groupId, boolean>`)
- ChevronRight (kapalı) → ChevronDown (açık)
- Child item'lar sol border (`border-l border-white/10 pl-3`) ile parent'a görsel olarak bağlı
- Child item active state: lime arka plan, parent group: white/10 bg

**Owner / manager için**: gruplama yok — flat list (5-9 item, kategorize gereksiz).

**Yeni grup eklerken**:
1. Role check'in altına `menuItems.push({ type: 'group', id, icon, label, roles, children })`
2. `id` unique olsun (localStorage key'i için)
3. Mevcut tek-item entry'leri `children` içine taşı
4. Grup adı locale-aware (TR primary, EN fallback)

### 21.38 Weekly digest with Pulse AI inference + ops summary (Phase 11.35, 2026-05)

Pazartesi 09:00 UTC tek cron: işletmelere AI-zenginleştirilmiş haftalık rapor, ardından aynı çalışmanın sonucundan `hello@buaze.com`'a kim mail aldı özeti.

**Akış:**
1. `0 9 * * 1` — `/api/cron/weekly-digest` çalışır → her aktif restoran için son 7 günlük stats + 30 yorum metni (tek `$transaction`) → `extractWeeklyInsight()` (gpt-4o-mini, ~$0.0002/restoran) → Pulse `weekly-report` template'i içine "PULSE AI ÇIKARIMI" section'ı gömülerek gönderilir.
2. Aynı çağrıda `sendWeeklyDigestOpsSummary(result)` → Pulse `weekly-digest-summary` template'i ile `hello@buaze.com`'a (env override `OPS_DIGEST_SUMMARY_EMAIL`) her satırda gerçek gönderim durumuyla özet. **2026-11 (§21.39)**: eskiden ayrı bir 10:00 cron'u `runWeeklyDigest({ dryRun: true })` ile tüm sorguları ve Pulse AI çağrılarını ikinci kez çalıştırıyor, her satırı "gönderildi" diye işaretliyordu.

**Yeni dosyalar:**
- `src/lib/weekly-insight.ts` — `extractWeeklyInsight()` saf helper (gpt-4o-mini + 24h cache + fail-safe fallback). Output: `{ summary, recommendation, source }`. CLAUDE.md §15 `chatCompletion` reuse, `MIN_TOTAL_FOR_AI = 1`, `MAX_COMMENTS_TO_SEND = 30`.
- `src/lib/email/templates/weekly-digest-summary.ts` — ops-internal template (DB-driven copy yok, hardcoded inline; admin override edilemez). Hero counts (sent/skipped/optedOut/failed) + recipient table (restaurant + total + avg + AI badge + status).
- `sendWeeklyDigestOpsSummary()` (`weekly-digest-runner.ts`) — weekly-digest cron'u içinden çağrılır, `OPS_DIGEST_SUMMARY_EMAIL` env yoksa `hello@buaze.com` (ayrı summary cron'u 2026-11'de silindi).

**Genişletilen dosyalar:**
- `src/lib/email/templates/weekly-report.ts` — `WeeklyReportParams.aiInsight?` field eklendi. Render template'i graphite + lime accent dot ile "PULSE AI ÇIKARIMI" section'ı; copy field'ları `aiEyebrow / aiTitle / aiRecommendationLabel` (DB-driven, admin override edilebilir).
- `src/lib/email.ts` — `WeeklyDigestParams` `aiInsight` taşır; yeni `sendWeeklyDigestSummary()` sender.
- `src/app/api/cron/weekly-digest/route.ts` — `runWeeklyDigest()` shared helper'a refactor. `dryRun` parametresi: true → mail göndermez, sadece recipients listesi döner (CLAUDE.md §21.13 self-fetch antipattern bypass). Artık `comment` text'leri de fetch eder (AI bağlamı için, max 30 yorum).

**Idempotency + cost:**
- AI cache key: `${restaurantId}:${ISO-week}` — aynı haftada cron retry'da OpenAI'ya tekrar request gitmez.
- Maliyet: ~$0.0002 × N restoran/hafta = haftalık ~$0.02 (100 restoran). 24h cache ile cron retry yapılırsa cost 0.
- AI key yok / hata → `summary` ve `recommendation` boş string + `source: 'fallback'`. Mail rendering AI section'ı **gizler** (graceful degrade).

**Recipient flow:**
- Ops özeti gerçek `emailSent` değerini gösterir (aynı çalışmadan gelir).
- Skipped (yorum yok) ve optedOut (bildirim kapalı) restoranları recipient listesine girmez — sadece counts görünür.
- `recipientEmail` ops mail'inde maskelenir (`a***@domain`) — KVKK görselleştirme.

**Yeni env (opsiyonel):**
- `OPS_DIGEST_SUMMARY_EMAIL` — default `hello@buaze.com`. Operator istediği inbox'a yönlendirebilir.

**Yapma:**
- `runWeeklyDigest()` helper'a yeni cron'u **self-fetch** ile bağlama (CLAUDE.md §21.13). Direkt import + helper invoke pattern'i bu PR'da uygulandı.
- AI cache TTL'i 24h'dan kısa yapma — Pazartesi 09:00 + 10:00 + manuel test (admin trigger ileride) → 3 OpenAI çağrısı yerine 1.
- Mail recipients listesini 09:00 cron'da DB'ye log'lama — `WeeklyDigestRun` model gereksiz; `dryRun=true` yeterli pattern (ileride drift yaşarsak tabloya geçilebilir).
- AI bağlamı için 30+ yorum gönderme — token cost lineer, 30 yorum yeterli sample (analytics-themes 80 kullanıyor ama o filter-aware UI flow).

**Yap:**
- Yeni cron eklenirken `runX()` shared helper export et + `Authorization: Bearer ${CRON_SECRET}` guard + `maxDuration: 300` explicit set.
- Yeni AI-driven template eklenirken: per-week cache key (`${id}:${week}`), MIN_THRESHOLD (yetersiz veride API çağrısı yok), JSON parse fail-safe, render template'inde section conditional gizleme (boş AI → section yok).


### 21.39 Mail temizliği + Gmail-güvenli stil + düşük Vercel yükü (2026-11, kanonik)

**Kaldırılan mailler (geri ekleme, kullanıcı talebi gerekir):** `new-device-login` (Chrome her 4 haftada ana sürüm değiştiriyor, mobil IP dönüyor → sahibin kendi cihazına "başka cihazdan giriş" uyarısı; girişteki 2 ek sorgu da gitti), `first-feedback-celebration` (aynı yorum için düşük puan uyarısıyla birlikte gidiyordu, her public yorumda ek count sorgusu), `first-reply-celebration` (sahip az önce kendisi yanıt verdi), `team-member-removed` (sahip üyeyi kendisi çıkardı; audit log yeter), `qr-no-scans-reminder` (14 günde bir sonsuz tekrar + `first-feedback-tips` ile çakışma; cron silindi), `inactive_reactivation` (yanlış aktivite sinyali), `onboarding-complete` (kayıttaki hoş geldin mailinin ikizi; Google ile kaydolanlar artık `welcome` alıyor). Eski `LifecycleEmailLog`/`MailTemplate` satırları DB'de kalır, okunmaz; `LifecycleEmailType` eski literal'leri yalnız log filtresi için tutar. Korunanlar: password-changed, data-export-confirmation, impersonation-start (gerçek olayda gider).

**Gmail-güvenli `<style>` (`layout.ts`):** Gmail çözemediği CSS'te veya 8192 karakter üstünde bloğun tamamını atar. `CORE_CSS` (ilk blok) yalnız element/sınıf/soy seçici + tek `max-width:600px` media query; `CLIENT_FIX_CSS` (ikinci blok) attribute/id/child seçicili istemci düzeltmeleri. `@import` yok (font yalnız `<link>`), CSS yorumu yok. `tests/mail-render.test.ts` bunu zorlar. Stil tamamen silinirse (Gmail uygulaması + Gmail dışı hesap) bazı mailler 375px'te 20–50px taşar; o istemci varsayılan "sığdır" ile küçültür — bilinen sınır, şablonların hybrid düzene geçişi ayrı iş.

**Güvenilir gönderim:** yanıt sonrası gönderilen her mail `after()` içinde (eskiden `void send…()` — Vercel fonksiyonu dondurursa kayboluyordu); `sendResendEmail` 429'da `retry-after` (500 ms–2 s) bekleyip bir kez dener ve teslim kaydını await eder; cron döngüleri `MAIL_SEND_GAP_MS` (550 ms, Resend 2 istek/sn) bekler.

**Vercel yükü:** cron 16 → 13 (`trial-reminders` → `lifecycle-emails` içine, `weekly-digest-summary` → `weekly-digest` içine, `qr-no-scans-reminder` silindi; özet artık sorguları/AI çağrılarını ikinci kez çalıştırmıyor). Lifecycle bağlamı işletme başına 4 sorgu yerine toplam 2 `groupBy`. Public yorum POST'u mail modülünü yalnız 1–3★'da yükler.

---

### 21.40 Minimal mail görünümü (2026-12, kanonik)

Bütün mailler tek sade kalıpta: sıcak kırık beyaz zemin (`PULSE.canvas` #F5F5F3) üstünde 600 px beyaz kart (1 px `PULSE.line` #EBEBEB çerçeve, 20 px köşe; `SHELL_WIDTH`, `layout.ts`). Başlıkta yalnız logo (eyebrow ve koyu başlık seçenekleri kabul edilir ama çizilmez). Alt bilgi kartın DIŞINDA, ortalanmış küçük gri metin: buaze.com · Yardım · Gizlilik · Instagram, abonelikten çıkış, gönderen kimliği (6563 sayılı Kanun, `COMPANY_ENTITY`), ©. Kaldırılanlar: alt bilgideki ECG çizgisi, logo, slogan, Instagram hapı; koyu ve lime giriş bantları; büyük harf + geniş aralıklı etiketler.

- **Etiket (eyebrow)**: `renderEyebrow` 13 px, 500, gri, normal yazım. Metni BÜYÜK HARFLE yazma; `text-transform:uppercase` mail kodunda kullanılmaz.
- **Başlık**: tek ton grafit; ikinci satır vurgusu renk değil gri ton (`PULSE.n400`). İtalik, lime vurgulu kelime, renkli nokta yok.
- **Kart**: `PULSE.n50` zemin + `PULSE.line` çerçeve + 16 px köşe. Koyu (grafit) kart müşteriye giden maillerde kullanılmaz; lime yalnız küçük işaret (nokta, çubuk grafikte zirve, "AI" çipi, puan çubuğu).
- **Düğme**: `renderButton` yuvarlak (999 px), grafit; ikincil düğme beyaz + `PULSE.line` çerçeve.
- **Uyarı rengi**: beyaz zeminde amber yazı `#B45309` (PULSE.warning yazı için okunmaz).
- İç maillerde (ops özeti, iletişim formu, ROI yönetici bildirimi, ops uyarısı) gövde blokları eski haliyle duruyor; kalıp (kart, başlık, alt bilgi) onlara da uygulanır.
- Doğrulama: `npm test` (mail-render kuralları, ilk QR ve ilk hafta mailleri dahil) + `node --import tsx scripts/mail-visual-audit.mjs` (2026-12-14: 1440 çizim, 0 taşma / kesilme / küçük yazı).
- **Yapma**: alt bilgiyi kartın içine geri koyma; yeni mailde tam genişlik renkli bant ya da koyu kart açma; DB'de saklanan mail metnini büyük harfle yazma.

## 22. Yardım Merkezi (Help Center) — İçerik & SEO Sistemi

Buaze yardım merkezi **hybrid** veri kaynağıyla çalışır: Prisma `HelpArticle` tablosu (admin tarafından eklenen makaleler) + `STATIC_HELP_ARTICLES` array (kod içine yazılı evergreen içerik). DB boşsa veya tablo henüz migration deploy görmemiş preview deploy'larında static array fallback olur — yardım sayfası asla çökmez.

### 22.1 Mimari özet (2026-12-22)

| Katman | Dosya | İçerik |
|---|---|---|
| Veri | `src/lib/help-articles.ts` | `STATIC_HELP_ARTICLES`: her makale tek `pair(kategori, order, slug, { tr, en })` çağrısı, bu yüzden slug, kategori ve sıra iki dilde hiç ayrışmaz |
| Taksonomi | `src/lib/help-categories.ts` | 7 kategori: getting-started, qr-codes, review-management, integrations, team-roles, billing, security-kvkk |
| Sayfalar | `src/app/[locale]/help/` | index, `category/[slug]`, `[slug]`, `search` (istemcide eşleşir, noindex) |
| Düz metin | `/tr/help/<slug>.md` | Makalenin Markdown kopyası (§67) |

53 makale, TR + EN (106 kayıt).

### 22.2 Makale gövdesi (`BodyInput`)

`lead`, `keyInsight?` ("Kısaca" kutusu), `sections[]` (`title`, `paragraphs?`, `items?`, `ordered?`), `policyNote?`, `checklist[]`, `faq[]`. Metinler düz yazıdır; yalnız iki işaret tanınır: `**kalın**` ve `[metin](/tr/help/slug)` (site içi yol ya da https). HTML yazılmaz, `renderBody` geri kalan her şeyi kaçışlar. Sayfa aynı yapıyı doğrudan çizer.

### 22.3 Yeni makale ekleme

1. `pair()` ile TR + EN; slug kısa ve kebab-case, `order` kategorideki son sıra + 10.
2. Başlık okurun arayacağı cümle (≤ 60 karakter), `excerpt` 110–160 karakter. `lead` tek başına cevaptır.
3. En az bir iç bağlantı; dil öneki doğru (`/tr/…`, `/en/…`). İlgili özellik sayfasına `related-guides.ts` ile bağla (§51).
4. `HELP_ARTICLE_UPDATED`'a slug ve gün ekle. Var olan bir makalenin metni değişince de tarihi metinle birlikte değiştir: okur, site haritası ve yapılandırılmış veri aynı tarihi gösterir.
5. Yalnız bugünkü ürünü anlat; özellik değişince makale aynı PR'da değişir.

### 22.4 Google policy uyumluluğu

Akış puana göre ayrılır (§19.1.3): eşik ve üzeri platforma gider, altı özel forma. Yardım metni bunu olduğu gibi anlatır; "review gating yapmaz" ya da "uyumlu" demez. Müşteri kandırılmaz, zorlanmaz ve platformda kendi başına yorum yazması engellenmez.

**Yasak pattern'ler** (hiçbir makalede önerilmemeli):
- ❌ Sahte yorum üretimi
- ❌ Yıldız zorlama / yıldız öneri
- ❌ Olumlu yorumlara seçici teşvik (örn. "5 yıldız verirsen kupon")
- ❌ Yorum metnini dayatma (taslak vermek farklı, dayatmak farklı)
- ❌ Düşük puanları platforma çıkmaktan engelleme

**Disclaimer pattern**: Review-collection veya Google integration ile ilgili makalelerde `policyNote` field'ı kullanılır. Render edilen HTML şuna benzer:
```html
<blockquote>
  Bu rehberdeki teknikler tarama oranını artırmaya yöneliktir, müşteriyi belirli bir
  yıldız vermeye yönlendirmeye değil. <a href="https://support.google.com/contributionpolicy/"
  target="_blank" rel="noopener noreferrer">Google'ın kullanıcı katkı politikalarına</a>
  aykırı pattern'ler Buaze tarafından desteklenmez.
</blockquote>
```

`policyNote` kullanan makaleler (her zaman TR+EN):
- `qr-scan-rate-optimization` (qr-codes)
- `slack-discord-webhook-routing` (integrations)
- `two-factor-and-session-management` (security-kvkk) — KVKK çerçevesi disclaimer

Yeni makale Google review akışıyla ilgili herhangi bir konuya değiniyorsa `policyNote` eklemeyi düşün.

### 22.5 Yapılandırılmış veri

Makale: `Article` (gerçek `dateModified`, `speakable`, paylaşım görseli) + soruları görünen `FAQPage` + `BreadcrumbList`; kategori ve index: `CollectionPage` + `ItemList`. Hepsi §35.6'daki ortak kuruculardan.

### 22.7 Pitfall — DB tablosu olmayan preview

Preview deploy'da migration henüz koşmamış olabilir. Help sayfaları `try/catch` ile DB sorgusunu sarar; tablo yoksa static array'e düşer. Bu hibridliği bozmamak için:
- Yeni alan eklenirse static + DB iki tarafı da güncelle (Prisma migration + array entry)
- DB'den gelen makale `image_url` gibi static'e olmayan alan tutarsa, ortak bir typeguard ile ele al

### 22.8 İçerik tonu (Pulse Voice)

CLAUDE.md §11 ses ve ton kuralları yardım merkezi içeriği için de geçerlidir. Özellikle:
- "Olabilir / belki" yerine **doğrudan** ifade
- "Bizim" yerine "ekibinin" — ürün değil operasyon dili
- Aşırı teknik terim yerine **somut iş senaryosu**
- Müşteriye karşı saygılı, yargılayıcı olmayan ton

### 22.9 Translation parity

Her TR makale için EN eşi olmalı (aynı slug, aynı `order`, aynı kategori). Helper'lar locale parametresi alır; tek dilli makale UI'da 404 verir.

Yeni makale yazarken **EN ilk taslak değildir**: TR primary, EN paralel çeviri. Kullanıcı tabanı çoğunlukla TR, ancak EN evergreen SEO için kritik.

**EN çeviri kontrolü**:
- Kültürel referans (örn. "Yemeksepeti") açıklayıcı bağlamla bırakılır, çevrilmez
- Türkçe-spesifik kelime oyunları EN'de düz cümlelere indirgenir
- Linkler `/en/help/...` prefix'i ile

---

## 23. Pulse 2026-04 Panel Redesign — Admin & Business Panel Foundation

Claude Design "buaze" handoff bundle (`.design-pulse-2026/`, 2026-04-27 günü çekildi) admin paneli ve business/restaurant owner paneli için ekran-ekran spec'ler içeriyor. Pulse marka kimliği (graphite/lime/pure white) §11'den birebir korunuyor — yeni system §11 token'larının yanında **panel-scope `bz-*` utility class'ları** ile uygulanıyor.

**Kapsam disiplini:**
- `bz-*` class'ları **sadece** `src/components/admin/**`, `src/app/admin/**`, `src/components/dashboard/**`, `src/app/[locale]/dashboard/**` altında kullanılır
- Marketing surface'leri (landing, blog, help center, auth) hâlâ `pulse-*` class'larını kullanır — değişiklik yok
- Iki sistem **paralel**, ortak palet (#0A0A0A / #C6F24E / #FFFFFF / #EDEDED) — drift riski yok ama yeni panel kodu `bz-*` tercih etmelidir

### 23.1 Token mapping

Mevcut `--color-brand-*` (Tailwind v4 `@theme {}`) ile design'ın `bz-*` token'ları birebir aynı renk değerlerine map olur. **Kanonik kaynak `.design-pulse-2026/project/tokens.css`'tir** — değer çatışırsa tokens.css öncelikli. Aşağıdaki tablo tokens.css değerleriyle hizalı:

**Surfaces / Lines / Text:**

| Design token (`bz-*` CSS var) | Hex | Pulse Tailwind alias |
|---|---|---|
| `--bz-bg` | `#FFFFFF` | `--color-brand-pure` |
| `--bz-bg-soft` | `#FAFAFA` | `--color-brand-n50` |
| `--bz-bg-mute` | `#F5F5F5` | (alias yok) |
| `--bz-bg-dark` | `#0A0A0A` | `--color-brand-graphite` |
| `--bz-bg-dark2` | `#1A1A1A` | `--color-brand-n800` |
| `--bz-line` | `#EDEDED` | `--color-brand-n200` |
| `--bz-line-2` | `#EAEAEA` | (alias yok) |
| `--bz-fg` | `#0A0A0A` | `--color-text-main` |
| `--bz-fg-2` | `#1A1A1A` | (alias yok) |
| `--bz-fg-3` | `#525252` | `--color-text-muted` |
| `--bz-fg-4` | `#737373` | `--color-text-light` |
| `--bz-fg-5` | `#6B7280` | (alias yok) |
| `--bz-fg-mute` | `#A3A3A3` | (alias yok) |

**Lime (signature accent):**

| Token | Hex | Kullanım |
|---|---|---|
| `--bz-lime` | `#C6F24E` | Primary CTA, active state |
| `--bz-lime-dark` | `#A8D62E` | Hover / pressed |
| `--bz-lime-tint` | `#EAF9B8` | Soft tint, badge bg |
| `--bz-lime-tint-30` | `rgba(198,242,78,0.30)` | Overlay / glow |

**Status (Badge primitive `kind` ile eşleşir):**

| Token | Hex | bg | Badge `kind` |
|---|---|---|---|
| `--bz-positive` | `#16A34A` | `#DCFCE7` | `ok` |
| `--bz-warning` | `#D97706` | `#FEF3C7` | `warn` |
| `--bz-danger` | `#DC2626` | `#FEE2E2` | `danger` |
| `--bz-info` | `#2563EB` | `#DBEAFE` | `info` |

**Platform brand (resmi marka renkleri, dokunulmaz):**

| Token | Hex | Platform |
|---|---|---|
| `--plat-google` | `#4285F4` | Google |
| `--plat-yemeksepeti` | `#FA0050` | Yemeksepeti |
| `--plat-getir` | `#5D3EBC` | Getir |
| `--plat-trendyol` | `#06C167` | Uber Eats Trendyol Go (eski `#F27A1A`) |
| `--plat-tripadvisor` | `#34E0A1` | Tripadvisor |
| `--plat-foursquare` | `#F94877` | Foursquare |

**Önemli:** CSS variable formunda yeniden tanımlamadık — hex değer doğrudan `bz-*` class içinde kullanılıyor (mevcut `pulse-*` pattern'iyle aynı). Tek-source-of-truth değişikliği gerekirse `globals.css` `bz-*` block'u + `@theme {}` aynı anda güncellenir; tasarım kararı tartışılırsa tokens.css'e bak.

### 23.2 Panel utility class envanteri (`globals.css`)

| Class | Amaç | Kullanım örneği |
|---|---|---|
| `.bz-card` | Beyaz kart + EDEDED border + 16px radius | `<div className="bz-card p-5">` |
| `.bz-card-soft` | FAFAFA bg variant — vurgu kartları | Default redirect picker |
| `.bz-divider` | `border-top: 1px solid #EDEDED` | Liste ayırıcı |
| `.bz-h-tight` / `.bz-h-tight-2` | Space Grotesk + tight tracking heading | `bz-h-tight text-[18px]` |
| `.bz-mono` | JetBrains Mono | `bz-mono` sayı sütunlarda |
| `.bz-wordmark` + `.dot` | "buaze." wordmark, lime nokta | Sidebar logo metni |
| `.bz-btn-primary` | Graphite pill CTA (hover #1A1A1A) | "QR oluştur" |
| `.bz-btn-lime` | Lime CTA (hover #A8D62E) | "Plan yönet" |
| `.bz-btn-ghost` | Outlined neutral pill | "Düzenle" / "Dışa aktar" |
| `.bz-btn-icon` | 32x32 square icon button | Toolbar bell, more |
| `.bz-badge` + `--ok / --off / --warn / --danger / --info / --lime / --ghost` | Status pills with optional dot | `<Badge kind="lime">Default</Badge>` |
| `.bz-input` | Standart form input — lime focus ring | `<input className="bz-input">` |
| `.bz-table` (`+--compact`) | Responsive panel table — uppercase th, hover row tint | List sayfaları |
| `.bz-avatar` | Graphite bg + lime initial chip | Sidebar user, list rows |
| `.bz-skeleton` | Shimmer loader | Loading placeholders |
| `.bz-tabs` + `.bz-tab` | Underline tab strip — `aria-selected` semantik | Feedback inbox tabları |
| `.bz-pulse-dot` | 1.6s pulse ECG dot | "Canlı" indicators |
| `.bz-fade-in` | 320ms fade-up | Modal & screen entrance |
| `.bz-side-item-active` | Sidebar lime active highlight | Active nav link |

Hepsi `prefers-reduced-motion: reduce` altında animasyon devre dışı.

**`@layer components` (kanonik, 2026-10)**: `bz-*` bloğu `globals.css`'te
`@layer components { ... }` içindedir. Tailwind v4 utility'leri
`@layer utilities`'te olduğu için artık `bz-*` sınıflarını ezebilir
(`className="bz-input h-9"` gibi bir override gerçekten uygulanır). Önceden
blok katmansızdı ve katmansız CSS katmanlı utility'yi her zaman yendiği için
override'lar sessizce çalışmıyordu. Tek istisna kasıtlı katmansız kalan
mobil iOS guard'ı: `input/textarea/select.bz-input` 640px altında 16px
(auto-zoom önleme) — bu utility'lerle ezilmemeli. Yeni `bz-*` sınıfı
eklerken bloğun **içine** yaz.

### 23.3 Reusable React primitives (`src/components/ui/`)

| Component | Amaç |
|---|---|
| `Eyebrow` | `pulse-eyebrow` JetBrains Mono uppercase label |
| `Badge` | Tek satır status pill (`kind` prop + dot) |
| `Avatar` | Initial chip (size, color, fg konfigüre) |
| `StatCard` (+ `StatCardSkeleton`) | 4-stat grid kartı: label + value + delta + icon + accent dot |
| `EmptyState` | Empty/zero-result placeholder (icon + title + body + action); kart içindeyken kendi kutusunu çizmez |
| `AlertBanner` | Inline alert bar (kind: info/success/warn/danger/lime, opsiyonel onDismiss + icon override) |
| `ErrorState` | Kırmızı border error card + Tekrar dene button |
| `Sparkline` | Inline SVG line chart (recharts'sız — küçük trendler için) |
| `BarChart` | Kompakt SVG bar chart (peak vurgu) |
| `APSwitch` | **Kanonik switch** (sm/md/lg; Pano: açıkken siyah hap + beyaz topuz, kapalıyken gri + beyaz; 260ms; locked/loading; label+sublabel). `pn-switch` sınıfları pano.css'te. APButton/APCard/APIconButton/APSegmented/APSlider/APStarInput/APToggleCard 2026-11-27'de silindi (§63). |
| `PulseSelect` | **Kanonik form select** (combobox listbox, iOS chevron fix, lime focus ring, `bz-menu` dropdown). Tek-seçim persistent value için. **Portal-aware** (Stage 105 §38.185): listbox `createPortal` ile `document.body`'ye render edilir, KPI card stacking context trap'leri elimine. Desktop `position: fixed` z-80 + `getBoundingClientRect()` sync hesap; mobile `.bz-menu--sheet` intact. |
| `PulseMenu` + `PulseMenuItem` + `PulseMenuLabel` + `PulseMenuDivider` | **Kanonik action menu** (Radix `DropdownMenu` wrap + `bz-menu` styling). Row actions, header dropdowns, transient command list için. Radix a11y baseline (arrow keys, type-ahead, ESC, portal collision, focus restore). |
| `ProgressBar` | `role="progressbar"` + `aria-valuenow` |
| `Skeleton` (+ `TableSkeleton` + `CardSkeleton`) | Shimmer placeholder primitives |
| `Modal` | Backdrop-blur dialog: ESC handler, body scroll lock, sm:bottom-sheet, focus trap + restore. **`closeGuard?: () => boolean`** (audit §38.B) — when it returns true at close time (backdrop click or ESC), shows an in-place "are you sure?" confirm instead of dropping unsaved form input; the X button still closes directly. `closeConfirm?: {title,body,confirm,cancel}` for i18n (default TR). Wired in owner + admin business-create modals. |
| `Field` | Label + hint + error wrapper |
| `RadioCard` | Büyük tıklanabilir radio (default/platform seçimleri) |
| `Tabs` (+ `TabItem`) | `role="tablist"` + `aria-selected` + Arrow keys keyboard nav |
| `PlatformChip` | Brand chip + label (Google/Yemeksepeti/Getir/Trendyol/Tripadvisor/Foursquare/Custom) |
| `PLATFORMS` | Platform config map (label/short/color/urlHost) |
| `BuazeWordmark` | "buaze." text logo |
| `LegendDot` | Chart legend swatch |
| `StarRow` | 5-star inline display (lucide Star) |
| `PageHeader` | Eyebrow + h1 + description + actions (panel page üstü) |
| `WizardSteps` | Panel sihirbazlarının kiti: adım hapları (telefonda ince siyah ilerleme), adım kartı, seçim satırı, alt çubuk. İleri düğmesi "İleri", son adımda işin adı, vazgeçme "Vazgeç". Alt çubuk `data-wizard-bar` taşır; telefonda alt menü ona yer açar (§63). |
| `useConfirmDialog` | Silme ve geri alınamaz işlerin onayı. Tarayıcının `confirm()` penceresi panelde kullanılmaz. |

Barrel: `import { StatCard, Badge, Modal } from '@/components/ui'`.

### 23.3.1 Bulk action floating toolbar (Phase 11.12 + 11.19)

Multi-select + bulk action ihtiyacı olan list page'lerde tutarlı toolbar pattern (Stripe Dashboard inspirasyon):

- `selectedIds: Set<string>` state
- Each row sol başa `shrink-0` checkbox (`e.stopPropagation` row-click'i bloklamasın)
- Header'a select-all checkbox + indeterminate ref
- Filter değişiminde `selectedIds` sıfırla (`useEffect [filterStates]`)
- Selected row'larda `bg-[#EAF9B8]/40` highlight
- Floating toolbar (selection > 0):
  - Container: `fixed bottom-4 left-1/2 -translate-x-1/2 z-50 rounded-2xl border border-[#0A0A0A] bg-white shadow inset-x-4 sm:inset-x-auto`
  - Sayım span: `aria-live="polite"` → SR announcement
  - Action button'lar: lime CTA (`border-[#A8D62E] bg-[#EAF9B8]`) + ghost (`border-[#EDEDED]`) + dismiss X
  - `bulkBusy` disabled state during request
- 3.5s auto-dismiss success notice (graphite pill bottom-20)

Mevcut örnekler:
- `/admin/reviews` (PR #268) — feedback flag/unflag/assign
- `/admin/restaurants` (PR #275) — activate/deactivate

Pattern reuse: yeni bulk yüzeyi gerektiren list page'lerde aynı shape kullanılır. 3 yerden fazla tekrar olduğunda `<BulkActionToolbar>` primitive'i çıkarılması düşünülebilir (şu an 2 yerde, abstraction premature).

### 23.3.2 TrialBanner (Phase 11.11)

`src/components/dashboard/TrialBanner.tsx` — owner shell topbar trial countdown banner.

- ≤7d → warn palette (`#FFFBEB/#FDE68A`)
- ≤3d → danger palette (`#FEF2F2/#FECACA`)
- Crown icon + dynamic message ("Bugün son" / "1 gün sonra" / "X gün sonra")
- "Yükselt" CTA → `/pricing` (lime focus ring)
- X dismiss → `localStorage['bz_trial_banner_dismissed_${YYYY-MM-DD}']` → günlük reset (ertesi gün geri gelir)
- SSR-safe (hidden default, `useEffect` mount sonrası dismiss state oku)
- `aria-live="polite"`, `role="status"`, `legal-print-hide`
- `UserDashboardShell` topbar'a mount edilir (announcements üstünde)

Sidebar `Crown` badge ≤5d için kalıcı görünür (banner ek katman).

### 23.4 Icon mapping (`src/components/ui/icons.ts`)

Design `Icon.X` identifier'ları lucide-react adlarına map'lendi (re-export). Yeni icon ihtiyaçında `icons.ts`'ye ekle — aynı zamanda `lucide-react`'tan direkt import edilebilir, ortak yere eklemek opsiyonel ama keşfedilebilirlik için tercih edilir.

Kritik mappings: `Icon.qr`→`QrCode`, `Icon.inbox`→`Inbox`, `Icon.chart`→`BarChart3`, `Icon.utensils`→`UtensilsCrossed`, `Icon.message`→`MessageSquareText`, `Icon.dashboard`→`LayoutDashboard`, `Icon.share`→`Share2`, `Icon.link`→`Link2`.

### 23.5 Sayfa-route mapping (admin + owner)

**Owner / Business Panel** (`src/app/[locale]/dashboard/**`):

| Route | Design page | Mevcut/Yeni |
|---|---|---|
| `/` (dashboard) | OwnerDashboard | Mevcut + OnboardingNudge eklendi (Phase 1.2) |
| `/feedbacks` | OwnerFeedback | Mevcut — sonraki faz görsel polish |
| `/qr` | OwnerQR | Mevcut — sonraki faz |
| `/platforms` | OwnerPlatforms | **Yeni** (Phase 1.2) |
| `/analytics` | OwnerAnalytics | Mevcut |
| `/menu` (hub) | OwnerMenu hub | Mevcut |
| `/restaurants/[id]/menu` | OwnerMenu builder | Mevcut |
| `/restaurants/[id]/menu/analytics` | MenuAnalytics | Mevcut |
| `/leads` | OwnerLeads | Mevcut |
| `/announcements` | (tasarımda yok) | **Yeni** (Phase 1.2) — read-only sistem duyuruları |
| `/guide` | (tasarımda yok) | Mevcut |
| `/profile` | OwnerSettings | Mevcut |
| `/restaurants` (list) | (tasarımda yok) | Mevcut |

**Admin Panel** (`src/app/admin/**`):

| Route | Design page | Mevcut/Yeni |
|---|---|---|
| `/admin/dashboard` | AdminDashboard | Mevcut |
| `/admin/restaurants` | AdminBusinesses | Mevcut |
| `/admin/restaurants/[id]` | Restaurant detail | Mevcut |
| `/admin/reviews` | AdminReviews | Mevcut |
| `/admin/qr` | AdminQR | Mevcut |
| `/admin/members` | Owners list | Mevcut |
| `/admin/users` | Admins list | Mevcut |
| `/admin/customers` | Customers | Mevcut |
| `/admin/blog` (+new + [id]) | AdminBlog | Mevcut |
| `/admin/announcements` | AdminAnnouncements | Mevcut |
| `/admin/plans` | (tasarımda yok) | **Yeni** (Phase 2) — plan dağılımı + plan tier kartları, Iyzico stub |
| `/admin/site-settings` | AdminSiteSettings | Mevcut |
| `/admin/newsletters` (+ campaigns) | (tasarımda yok) | Mevcut |
| `/admin/mail-templates` (+ [key]/[locale]) | (tasarımda yok) | Mevcut |
| `/admin/api` | (tasarımda yok) | Mevcut |
| `/admin/profile` | (tasarımda yok) | Mevcut |
| `/admin/leads` | (tasarımda yok) | Mevcut |
| `/admin/dev/mail-preview` | (tasarımda yok) | Mevcut |

**Public Surface** (panel'den ayrı, ama design'da var):

| Route | Design page | Mevcut/Yeni |
|---|---|---|
| `/r/[slug]` | PublicReview | Mevcut — Phase 10.1'de tam yeniden inşa edildi (dark bg + 3 step card + bz-* primitives) |

### 23.6 Yeni panel sayfası eklerken checklist

1. **Token kullan:** `bz-card`, `bz-btn-primary`, `bz-input`, `bz-table`, `bz-tabs`, `bz-badge`, `bz-avatar`, `bz-skeleton`. Inline hex sadece bunlar yetmediğinde.
2. **Primitive'lerden compose et:** `import { StatCard, Badge, EmptyState, Modal, Tabs, PlatformChip, PageHeader } from '@/components/ui'`. Mevcut compose'u önce dene; yeni component yazma 3+ tekrar olmadıkça (CLAUDE.md §7).
3. **Icon:** `lucide-react`'tan direkt import veya `@/components/ui/icons` re-export. Aynı icon adı tutarlı kullanılır.
4. **Page header:** `<PageHeader eyebrow="..." title="..." description="..." actions={...} />`.
5. **Loading:** `<TableSkeleton rows={6} cols={5}>` veya `<StatCardSkeleton />` veya custom `<Skeleton />`.
6. **Empty:** `<EmptyState icon title body action />`.
7. **Error:** `<ErrorState onRetry={...} />`.
8. **Mobile breakpoints:** `flex-col md:flex-row`, `grid-cols-2 lg:grid-cols-4`, table → card list pattern (`hidden md:table` + `md:hidden card list`).
9. **A11y:** `aria-current="page"` aktif link, `<Tabs>` `aria-selected` doğal, `<Modal>` `aria-modal` set, form `<Field>` label-input pair.
10. **CLAUDE.md güncelle:** Yeni sayfa eklersen §23.5 tablosuna ekle.

### 23.7 Phase log

- **Phase 0 (PR #97, branch `claude/implement-panel-ui-design-H8hvu`)**: Foundation — `bz-*` token block (`globals.css`), 22 reusable primitive (`src/components/ui/`), icon mapping (`icons.ts`), `.design-pulse-2026/` referans bundle, CLAUDE.md §23.
- **Phase 1.1 (aynı PR)**: `UserDashboardShell.tsx` polish — nav'a `platforms` + `announcements` eklendi, badge slot, topbar bell icon. `AdminSidebar.tsx` polish — `aria-current="page"` eklendi, sidebar'a `Abonelikler` (admin/plans) link'i eklendi.
- **Phase 1.2 (aynı PR)**: Owner Dashboard'a `<OnboardingNudge />` (5-step gradient dark card). Yeni route'lar: `/[locale]/dashboard/platforms` (default redirect picker + platform list + KVKK compliance note), `/[locale]/dashboard/announcements` (read-only sistem duyuruları list).
- **Phase 2 (aynı PR)**: `/admin/plans` yeni route — plan dağılımı (StatCard + ProgressBar), son katılan ödeyen müşteriler listesi (Avatar + Badge), 3 plan tier kartı (Starter/Growth/Pro, Growth highlight'lı dark card), Iyzico roadmap notu. AdminAnnouncements + AdminBlog list sayfaları PageHeader + Tabs + bz-card + Badge primitive'lerine migrate edildi.
- **Phase 3.1 (aynı PR)**: AdminMembers + AdminUsers + AdminCustomers sayfalarının chrome'u (header, badges, summary tiles) primitive'lere migrate edildi. PLAN_LABELS color map → PLAN_BADGE → `<Badge kind>`. Mobile pill'ler ve desktop role/status badge'ler tutarlı `<Badge>` kullanır. SummaryCard helper kaldırıldı, yerine `<StatCard>` primitive kullanıldı.
- **Phase 3.2 (aynı PR)**: AdminBusinesses (`/admin/restaurants`) header → PageHeader + lime CTA, status filter pills → semantic `<Tabs>` (role=tablist), search input → bz-input, empty state → `<EmptyState>` primitive (zero-results variants ayrı). Mevcut card grid + accent rail + status toggle korundu. OwnerGuide header → PageHeader (tek-line refactor, mevcut step cards intact).
- **Phase 3.3 (aynı PR)**: AdminDashboard'a `<AdminOverviewWidgets />` eklendi — Recently joined (Avatar + plan Badge ile son 4 kayıt, /api/admin/members'tan client-side fetch) + Needs attention (trial expiring/expired, inactive, no-business, stale empty buckets — sayım hesaplaması client-side derived, ek API yok).
- **Phase 3.4 (aynı PR)**: AdminProfile + AdminApi + AdminSiteSettings + AdminAnalytics header'ları → `<PageHeader>` primitive. AdminAnalytics'de range picker + Export CSV butonu actions slot'unda. AdminSiteSettings'de "Superadmin" lime Badge actions slot'unda. AdminProfile'da italic/uppercase tuhaf header sade Pulse hierarchy'ye geçti. Tüm sayfalarda max-width + page padding standardize (`max-w-[1100px-1200px]` + `px-4 sm:px-7 py-6 lg:py-8`).
- **Phase 4 (PR #99+, branch `claude/phase-4-owner-qr-redesign`)**: OwnerQR (`/[locale]/dashboard/qr`) "Son Üretilenler" history list → 3-col QRCard grid pattern (tasarımdaki "QR yönetimi" görsel hizası). Her kart: tablo/genel label + tarih + platform badge + mono URL preview + Copy/Aç action butonları. Empty state Pulse pattern'ine geçti. OwnerMenu hub (`/[locale]/dashboard/menu`) header → `<PageHeader>` primitive.
- **Phase 5 (PR #100+, branch `claude/phase-5-panel-polish`)**: AdminMailTemplates list + AdminNewsletters list header'ları → `<PageHeader>` + `<StatCard>` migration.
- **Phase 6 (PR #101+, branch `claude/phase-6-final-polish`)**: A11y baseline 2 — `.bz-btn-primary/lime/ghost/icon` `:focus-visible` lime ring eklendi (klavye-only kullanıcılar için).
- **Phase 7 (PR #102+, branch `claude/phase-7-editors-polish`)**: Editor + dev sayfa chrome migration.
- **Phase 8.1 (PR #103, branch `claude/phase-8-alert-banner`)**: Yeni `<AlertBanner>` primitive (`src/components/ui/AlertBanner.tsx`, kind: info/success/warn/danger/lime, opsiyonel onDismiss). 8 sayfada inline alert div'leri tek-satır component çağrısına geçti (announcements, blog, mail-templates, dev/mail-preview, members, customers, users, NewsletterCampaignEditor).
- **Phase 8.2 (PR #104, branch `claude/phase-8-page-header-batch`)**: 7 panel sayfası custom `<header>` + h1 + pulse-eyebrow → `<PageHeader>` primitive. admin/settings, billing, notifications, team, campaigns, reviews + dashboard/restaurants. Page wrapper'lar `mx-auto max-w-[1100-1400px] px-4 sm:px-7 py-6 lg:py-8` standardize.
- **Phase 8.3 (PR #105, branch `claude/phase-8-input-polish`)**: Final cleanup — admin/qr (3 banner), admin/site-settings (3 banner + INPUT const → bz-input), admin/restaurants list + detail (3 banner), admin/page login (1 banner) → AlertBanner primitive. site-settings'in INPUT const'ı `bz-input`'e refactor edildi (8+ field tek değişiklikle). Token-driven hue tutarlılığı %95+ seviyeye ulaştı.
- **Phase 9 (PR #106, branch `claude/phase-9-final-polish`)**: 3 polish iyileştirmesi tek PR'da.
- **Phase 10.1 (PR #107, branch `claude/phase-10-public-review-redesign`)**: Public review surface (`/r/[slug]`) tam yeniden inşa — `.design-pulse-2026/.../admin-and-public.jsx` `PublicReview` ile 1:1. Dark `#0A0A0A` zemin + brand header (logo card initial + isim + adres) + tek beyaz card (24px radius) + 3 step (rating → high redirect/low form → thanks) + `POWERED BY BUAZE`…
- **Phase 10.2 (PR #108 → squash gotcha → restored in PR #109)**: Auth form'larında inline error/notice banner'lar `<AlertBanner>` primitive'ine geçti (4 form × 6 banner: LoginForm 2, RegisterForm 2, ForgotPasswordForm 1, ResetPasswordForm 1).
- **Phase 10.3 (PR #109, branch `claude/phase-10-3-onboarding-polish`)**: Onboarding sayfası (`/[locale]/onboarding`) Pulse polish.
- **Phase 10.4 (PR #110, branch `claude/phase-10-4-menu-magazine-pulse`)**: Legacy customer menu sayfası (`/r/[slug]/menu`, magazin tarzı, 394 satır) Pulse polish'i.
- **Phase 10.5 (PR #111, branch `claude/phase-10-5-trial-expired-polish`)**: `/admin/trial-expired` (kritik conversion sayfası) + `/[locale]/dashboard/guide` step icon brand fix.
- **Phase 10.6 (PR #112, branch `claude/phase-10-6-announcement-banner-pulse`)**: (1) **AnnouncementBanner** (owner dashboard top, 4 severity'li sistem duyurusu): SEVERITY_STYLES paleti `bg-emerald-50/bg-amber-50/bg-red-50/bg-slate-50` Tailwind palette → AlertBanner primitive'in **KIND_PALETTE hex değerleriyle birebir hizalandı** (info: #EFF6FF/#BFDBFE/#1E40AF, success…
- **Phase 11.1 (PR #113, branch `claude/phase-11-a11y-audit`)**: A11y baseline 3 — primitive seviyesinde derin iyileştirmeler.
- **Phase 11.2 (PR #114, branch `claude/phase-11-2-panel-parity`)**: Senior-developer audit'in işaret ettiği parity drift'lerinden 3 yüksek-değerli bulgu kapatıldı.
- **Phase 11.9 (PR #117 add-on, branch `claude/owner-panel-pulse-parity`)**: Süperadmin paneli yapısal audit + dashboard rewrite.
- **Phase 11.8 (PR #117 add-on, branch `claude/owner-panel-pulse-parity`)**: Final structural audit (Phase 1: Explore agent layout-level compare each owner page vs design source `Owner*` JSX).
- **Phase 11.7 (PR #117 add-on, branch `claude/owner-panel-pulse-parity`)**: Restaurant-related screens deep audit.
- **Phase 11.6 (PR #117 add-on, branch `claude/owner-panel-pulse-parity`)**: Phase 11.5 sweep sonrası iki Explore agent ile yapılan derin sub-page audit'i, kalan 9 dosyadaki drift'i kapattı.
- **Phase 11.5 (PR TBD, branch `claude/owner-panel-pulse-parity`, stacked on PR #116)**: İşletme (owner) paneli 1:1 Pulse parity sweep'i.
- **Phase 11.4 (PR #115, branch `claude/implement-buaze-pulse-workspace-odHUj`)**: Süperadmin dashboard 1:1 design parity.
- **Phase 11.3 (PR #115, branch `claude/implement-buaze-pulse-workspace-odHUj`)**: Senior-audit Phase 11.3+ backlog'unun 2 yüksek-değerli kalemi kapatıldı.
- **Phase 11.10 (2026-04-28, sidebar IA pass)**: Owner ve admin sidebar'larında alt plan/abonelik kartı kaldırıldı; bu kart sidebar'ı gereksiz uzatıp dar ekranlarda menüleri aşağı itiyordu.
- **Phase 11.11 (PR #267)**: Owner desktop "Bugün" KPI 3-card row (reviews/scans/redirects today + yesterday delta), latest feedback row'ları full-Link, low-rated lime "Yanıtla" pill. Admin dashboard attention satırlarına server-side trial expiring/expired (2 ek `prisma.user.count`). Yeni `TrialBanner` topbar (≤7d warn / ≤3d danger, daily-reset localStorage dismiss).
- **Phase 11.12 (PR #268)**: Feedback inbox filter expansion + bulk actions. `/api/feedback` GET'e `hasReply`/`isFlagged`/`isAssigned` query param'lar. Yeni `/api/feedback/bulk` endpoint (IDOR + Zod + Upstash rate limit 10/dk/actor; superadmin/manager only; flag/unflag/assign). Owner + admin filter UI: platform chip + state pill'ler + URL sync. Admin: 4-card quick stats + multi-select + floating bottom toolbar (Stripe pattern).
- **Phase 11.13 (PR #269)**: URL state sync standardization. Yeni hook `src/hooks/useUrlFilter.ts` — generic `Record<string, string|number|boolean>` defaults, URL = source of truth, no useState shadow. 4 admin list migrate edildi (restaurants/members/customers/users). Mevcut `setX/x` referansları intact (wrapper proxy pattern). Linear/Stripe/Notion deeplink-friendly pattern.
- **Phase 11.14 (PR #270)**: `/admin/qr` list view mobile card-fallback (`md:hidden flex-col grid` + `hidden md:block table`). CLAUDE.md §23.6 table-to-card pattern uygulandı.
- **Phase 11.15 (PR #271)**: Silent failure → AlertBanner standardization. 4 admin sayfada (restaurants/members/users/billing) `fetchError` state + `<AlertBanner kind="danger" onDismiss>`. catch ek `console.error` intact (Sentry §26.5 capture pattern).
- **Phase 11.16 (PR #272)**: Full-row drill-down. `/admin/restaurants` + `/admin/members` tablolarında `<tr role="link" tabIndex={0}>` + `closest('button, a, input')` guard + `onKeyDown` Enter/Space + focus-visible lime ring inset. Action menu `MoreHorizontal` `e.stopPropagation` pattern intact.
- **Phase 11.17 (PR #273)**: Content-shape skeletons (3 sayfa). `/admin/billing` → `CardSkeleton` + `TableSkeleton` kombinasyonu. `/admin/legal-documents` → 3 `CardSkeleton`. `/admin/announcements` → 6 card responsive grid. `Loader2` spinner pattern → content-shape (Linear/Stripe/Vercel pattern).
- **Phase 11.18 (PR #274)**: ConfirmDialog pattern unification. `/admin/blog` + `/admin/announcements`'ta inline two-button (Sil/Vazgeç) pattern → `useConfirmDialog` [tuple]. Modal-based focus trap + ESC + body scroll lock + `aria-modal` + focus restore (Phase 11.1 baseline reuse).
- **Phase 11.19 (PR #275)**: Bulk activate/deactivate (restaurants). Yeni `/api/admin/restaurants/bulk` endpoint (superadmin only, IDOR, Zod, rate limit 10/dk, single `updateMany`). UI: header select-all checkbox + indeterminate state, row solunda checkbox, lime-tint highlight, floating bottom toolbar (X seçildi + Aktif et lime + Duraklat ghost + dismiss), 3.5s auto-dismiss notice.
- **Phase 11.20 (PR #276)**: A11y polish. 6 admin search input'a `aria-label` (Blog yazısı ara / Müşteri ara / Bülten abonesi ara / Bülten kampanyası ara / İşletme sahibi ara / İşletme ara). 2 bulk toolbar count span'ına `aria-live="polite"` (3 seçildi announcement). WCAG 2.1 AA 1.3.1 + 4.1.2.
- **Phase 11.21 (PR #277)**: Self-audit follow-up bug bundle.
- **Phase 11.34 (PR #323, branch `claude/ux-polish`)**: 3-bundle UX polish.
- **Phase 11.33 (PR #322, branch `claude/lifecycle-retry`)**: Wave 3+ B — lifecycle email send retry + ops alert. `runRule` artık `sendWithRetry` ile sarılı (`MAX_RETRIES = 1`, `RETRY_DELAY_MS = 3000`); ilk send fail olunca 3sn wait + tek retry.
- **Phase 11.32 (PR #321, branch `claude/audit-fixes`)**: Phase 11.22-11.31 deterministik bug audit fix bundle.
- **Phase 11.31 (PR #320, branch `claude/admin-lifecycle-ui`)**: Wave 3+ A — lifecycle email admin trigger UI (CLAUDE.md §21.37).
- **Phase 11.30 (PR #319, branch `claude/lifecycle-emails`)**: Wave B — lifecycle email infrastructure (CLAUDE.md §21.34). 4 yeni cron-driven idempotent email + `LifecycleEmailLog` model + `applyLifecycleRules` helper + admin editor entegrasyonu.
- **Phase 11.29 (PR #318, branch `claude/activation-checklist`)**: Owner activation checklist (CLAUDE.md §19.5, Wave A — Prompt 3).
- **Phase 11.28 (PR #317, branch `claude/platform-redirect-broken-skip`)**: Wave 4 — broken-skip downstream (CLAUDE.md §19.4.5).
- **Phase 11.27 (PR #316, branch `claude/owner-shell-restore`)**: Owner panel shell restore.
- **Phase 11.26 (PR #315, branch `claude/platform-link-cron`)**: Otomatik retest cron + health API (CLAUDE.md §19.4.4, Dalga 2/3 plan).
- **Phase 11.25 (PR #314, branch `claude/platform-redirect-resolver`)**: Public review platform resolver (CLAUDE.md §19.4.3, Dalga 3b/3 plan).
- **Phase 11.24 (PR #313, branch `claude/platform-redirect-analytics`)**: Platform redirect analytics + owner panel section (CLAUDE.md §19.4.2, Dalga 3a/3 plan).
- **Phase 11.23 (PR #312, branch `claude/platform-link-persist`)**: Persistent platform link tests + manual retest (CLAUDE.md §19.4.1, Dalga 1/3 plan).
- **Phase 11.22 (PR #311, branch `claude/analyze-design-code-BoPyo`)**: Platform Bağlantıları rename + 2-tier link quality (CLAUDE.md §19.4).
- **Phase 10+ (out-of-scope backlog)**: Settings stub pages content (Brand/Integrations/Rules/Team/Billing/Notifications/API), Storybook coverage, visual regression testing (Percy/Chromatic), Mobile native wrap (Capacitor/Expo), Superadmin onboarding flow.

### 23.8 Dokunulmayan eski Pulse

`.design/` v1 (CLAUDE.md §16), `.pulse-*` CSS class'ları, `.bz-fade-up / .bz-scale-in / .bz-float / .animate-marquee / .animate-slide-in / .pulse-heartbeat` keyframe'ler korundu — marketing/blog/help center hâlâ kullanıyor. Yeni panel kodu için **`bz-*` panel system tercih edilir**, ama mixed kullanım marketing'de OK.

---

## 24. Public QR Generator Sayfası (`/solutions/qr-generator`)

Footer'da "Ücretsiz QR üret" linki bu sayfaya bağlanır. Marketing aracı — login gerektirmez, backend dokunmaz, tamamen client-side. Tasarım kaynağı: `.design/site/site-more.jsx` `QRGeneratorPage` (line 7-92).

### 24.1 Yapı (1:1 design parity, 2026-04)

| Katman | Dosya | İçerik |
|---|---|---|
| Sayfa wrapper | `src/app/[locale]/solutions/qr-generator/page.tsx` | SEO metadata, JSON-LD (WebApplication + BreadcrumbList), MarketingNavbar/Footer, hero + form mount noktası |
| Form + preview | `src/components/marketing/QRGeneratorForm.tsx` | 2-col grid: FAFAFA form box (sol) + tema kartı + PNG/PDF (sağ) |

**Sayfa yapısı** (design 1:1):
1. Hero: `pulse-eyebrow` "ÜCRETSİZ ARAÇ" + `text-[68px]` h1 "QR kod oluşturucu." + 560px subtitle. **Centered**, padding `60px 48px 40px`.
2. Generator: `max-w-[1200px]` container, 2-col grid (`grid-cols-2 gap-10`), no outer card.

**Sol form** (`bg-[#FAFAFA] border-[#EDEDED] rounded-[18px] p-8`):
- Heading: "1. Bilgilerini gir" (Space Grotesk 24px, weight 600)
- 4 field stack (gap 18):
  - **İŞLETME ADI** — text input (max 60 char), preview card eyebrow için
  - **GOOGLE YORUM LİNKİ** — URL input (required), QR'ın hedef URL'i. Mono font, `g.page/r/CZEa4X...` placeholder
  - **ÖN YAZI** — text input (max 48 char), preview card headline için
  - **TASARIM ŞABLONU** — 4-pill radio: Beyaz / Lime / Koyu / Minimal
- CTA: dark pill `QR kodu oluştur →` (form submit → URL normalize + state set)

**Sağ preview**:
- Heading: "2. Önizle ve indir"
- Tema kartı (default lime), `aspect-ratio: 3/4`, `clamp(20px, 5vw, 40px)` padding:
  - Top: eyebrow (uppercased businessName veya "BUAZE", JetBrains Mono 10px, opacity 0.6)
  - Mid: headline (Space Grotesk `clamp(22px, 4vw, 38px)` 500 weight, `whitespace-pre-line`, kullanıcı `\n` ile satır kırabilir)
  - QR card: white rounded-2xl + canvas (`120px` mobile, `160px` desktop)
  - Bottom: "BUAZE · TARA ✦ PAYLAŞ" (mono 10px, opacity 0.6)
- 2-col download row: PNG (`bg-[#0A0A0A]` dark pill) + PDF (`border-[#0A0A0A]` outline pill)

### 24.2 4 tema paleti (`TEMPLATES` constant, `QRGeneratorForm.tsx:14`)

| Tema | Card BG | Foreground | Border | Eyebrow opacity |
|---|---|---|---|---|
| `beyaz` | `#FFFFFF` | `#0A0A0A` | `#E5E5E5` | rgba(10,10,10,0.55) |
| `lime` (default) | `#C6F24E` | `#0A0A0A` | transparent | rgba(10,10,10,0.6) |
| `koyu` | `#0A0A0A` | `#FFFFFF` | transparent | rgba(255,255,255,0.55) |
| `minimal` | `#FAFAFA` | `#0A0A0A` | `#EDEDED` | rgba(10,10,10,0.55) |

QR canvas her zaman `#0A0A0A` dark + `#FFFFFF` light (tarama uyumluluğu için sabit). Tema değişimi sadece outer card + text + footer/eyebrow rengini etkiler.

### 24.3 PDF download (no-dep paterni)

CLAUDE.md §7 minimum-dependency disiplinine uyumlu: `jspdf` / `pdf-lib` eklenmedi. Bunun yerine `window.open()` + canvas dataURL + `window.print()` paterni:

1. `canvas.toDataURL('image/png')` ile QR'ı dataURL'e çevir
2. Yeni pencere aç, içine standalone HTML yaz: tema'ya göre stillenmiş card + img + footer
3. `@media print { @page { size: A5 portrait; margin: 12mm; } }` — A5 dikey baskı için
4. `<script>window.addEventListener('load', () => setTimeout(() => window.print(), 250))</script>` — sayfa yüklenince yazdır dialogu açılır
5. Kullanıcı tarayıcıdan "Save as PDF" seçer

**XSS guard**: businessName ve message kullanıcı input'u — yeni pencere HTML'ine yazılmadan önce `escapeHtml()` ile sanitize edilir (`QRGeneratorForm.tsx:23-26`).

### 24.4 Design parity karar tablosu (kalkan kararlar)

| Karar | Sebep |
|---|---|
| Eski Benefits section ("Neden Buaze" 3-card grid + register CTA) **silindi** | Design'da yok. 1:1 parity. SEO meta (JSON-LD) zaten sayfa-seviyesinde yeterli. |
| Eski "Bağlantınızı girin" white-card wrapper **silindi** | Design'da form FAFAFA box, dış wrapper yok. |
| Eski helper checklist (3 madde "Yalnızca bu URL için...") **silindi** | Design'da yok; 4-field form doluluğu zaten yeterli. |
| 4 input field eklendi (eski sadece URL + submit'ti) | Design 4 alan gösteriyor. Kullanıcı preview kartını özelleştirebilir. |
| Tema picker (4-pill) eklendi | Design'da default Lime aktif. UX olarak diğerleri de seçilebilir yapıldı. |
| PDF download eklendi (`window.print` paterni) | Design'da "PDF olarak" butonu var. |
| Hero'daki SVG grid pattern **silindi** | Design hero'su sade, pattern yok. |

### 24.5 Çağıranlar

`MarketingFooter.tsx:45,82` + `MarketingNavbarClient.tsx:124` + `MobileBottomNav.tsx:57` — 4 yerden link verilir. Component'in public API'si değişmedi (`{ locale: Locale }`), call site'ları dokunulmaz.

### 24.6 Yeni tema veya alan eklerken

- **Yeni tema**: `TEMPLATES` const'ına entry ekle (`QRGeneratorForm.tsx:14`) + form'daki tasarım pill grid'ine 5. button ekle. PDF print template'i `palette.card / fg / border / eyebrow` field'larını okur, otomatik uyumlu.
- **Yeni form alanı**: 4-field stack zaten yoğun; eklemek gerekirse design'a sadık kal — yeni alan preview'a görünür değer katıyor mu? Aksi halde scope creep.
- **Backend entegrasyon**: Bu sayfa kasıtlı olarak login-free. Buaze hesabıyla bağlamak istenirse ayrı `/dashboard/qr-quick` veya benzeri rota olur. Marketing tool ile dashboard arasında köprü kurma — UX hedefi: "hesap açmadan dene".

### 24.7 Mobil davranış (2026-04 §25 pas 3)

- **Form / Preview sırası**: Tasarım desktop'ta sol-form / sağ-preview 2-col. Mobilde DOM'a sadık kal — form `lg:order-1`, preview `lg:order-2` (mobile için `order-*` yok). Form numaralandırması "1. Bilgilerini gir" → "2. Önizle ve indir" doğal okuma sırasında akar. **Yapma**: mobilde preview'ı önce gösterme — kullanıcı boş input'a bakmadan default preview görüyor, kafa karıştırıcı.
- **Tasarım şablon grid**: `grid-cols-2 sm:grid-cols-4` — 320px iPhone SE'de "Minimal" butonu 4-col'da taşıyordu, 2x2 grid'e geçtik. Tablet+'da yine 4-col yan yana.
- **Hero metrikler**: padding `px-5` (mobil), h1 `text-[38px] leading-[1.02]` (320px ekranda "QR kod oluşturucu." satırının nefes alması için 1'den biraz daha rahat), subtitle `text-[15px]/1.6` (site genelindeki mobil subtitle standardı).

---

## 25. Mobil Uyum Pas — `buaze-mobil` Design Handoff (2026-04-27)

Claude Design'dan gelen **`buaze-mobil`** handoff bundle (`/tmp/buaze-design/buaze-mobil/`, prompta tar.gz olarak yüklendi — git-tracked değil) marketing surface'lerinin mobil deneyimi için spec sundu. Native uygulama yok; tek hedef **responsive web**'de mobil metriklerini tasarımla 1:1 hizalamak. Bundle 1 README + 1 chat transcript + 5 prototip dosyası içeriyor (`buaze.html`, `layout.jsx`, `home.jsx`, `pages.jsx`, `app.jsx`). Hash-routed React 18 + Babel CDN prototipi — `src/`'ye kopyalanmaz, yalnız metrik referansı.

### 25.1 Mevcut mobil altyapı (zaten yerinde)

- **MobileBottomNav** (`src/components/marketing/MobileBottomNav.tsx`) — `md:hidden` 5-item bar, center FAB, safe-area inset
- **MarketingNavbarClient** (`src/components/marketing/MarketingNavbarClient.tsx`) — sağ-anchor mobil drawer, body scroll lock, ESC handler, 4 accordion section
- **MarketingFooter** — 2-col mobile grid, ECG divider, newsletter form
- **HomeHeroDashboard** + **HomeIndustryTabs** + diğer home section'ları — Tailwind responsive (sm/md/lg) sınıflarıyla zaten mobile-first
- Pulse design system §11 token'ları (graphite/lime/pure white) ortak — mobil ekstra palet yok

Mobil pass kapsamı: **küçük metrik düzeltmeleri + smooth motion** (yeni component değil, refactor değil).

### 25.2 Uygulanan değişiklikler

1. **`globals.css` mobil utility'leri** (§25 ortak block, mobile media query altında):
   - `.no-scrollbar` — yatay chip strip + drawer + kategori scroll'unda gizli scrollbar
   - `.pb-safe` / `.pl-safe` / `.pr-safe` — iOS notch/home-indicator için safe-area inset utility'leri (Tailwind padding'leriyle compose olur)
   - `.accordion-body` + `.open` — mobil drawer section expand/collapse smooth max-height transition (cap 720px, en uzun "Solutions" 8-item + CTA için yeterli). `prefers-reduced-motion: reduce` altında transition off.

2. **MobileBottomNav merkez butonu — 52x52** (`MobileBottomNav.tsx:91-96`):
   - Önceden: `w-12 h-12` (48px) + `shadow-[0_4px_12px_rgba(198,242,78,0.45)]`
   - Şimdi: `h-[52px] w-[52px]` + `shadow-[0_4px_16px_rgba(198,242,78,0.5)]`
   - Tasarımda `width:52, height:52, marginTop:-20, boxShadow:0 4px 16px rgba(198,242,78,0.5)` — birebir hizalandı. `-mt-5` (=20px) marjı korundu, FAB bar'ın üstünden 4px daha yukarı taşıyor.

3. **MarketingNavbar mobil drawer akıcılık** (`MarketingNavbarClient.tsx`):
   - `MobileSection` artık `{open && <div>}` hard-cut yerine `<div className={accordion-body${open?' open':''}}>` kullanıyor — 0.3s ease max-height transition.
   - Dış scroll container'a `no-scrollbar` eklendi → drawer içinde scroll çubuğu görünmez.

4. **HomeIndustryTabs scroll bar gizleme** (`HomeIndustryTabs.tsx:102`):
   - `overflow-x-auto` → `no-scrollbar overflow-x-auto`. Chip strip mobilde tasarımdaki gibi temiz kayar.

5. **Hero h1 mobil baseline** (`page.tsx:249`):
   - `text-[40px]` → `text-[38px]` (sm+ aynı kaldı). Tasarımdaki `clamp(38px, 7vw, 76px)` taban değeriyle eşleşti — 375px iPhone SE'de 1px daha kompakt, satır kırılması daha güvenli.

### 25.3 Korunan davranışlar

- Mobil drawer body scroll lock (zaten vardı) — değişmedi
- ESC + backdrop click kapatma — değişmedi
- `safe-area-inset-bottom/left/right` inline padding'ler MobileBottomNav ve drawer'da hâlâ inline (yeni utility class'ları ile dual-pattern; refactor zorlaması yok, mevcut inline düzgün çalışıyor)
- `prefers-reduced-motion: reduce` — yeni `.accordion-body` da bu media query altında transition'ı kapatır (mevcut motion off blanket'iyle tutarlı)

### 25.4 Tasarım metriği eşleme tablosu

#### Pas 1 — temel metrikler (PR #118)

| Tasarım metriği (`buaze-mobil`) | Eski değer | Yeni değer | Dosya |
|---|---|---|---|
| Bottom nav center FAB | 48x48, shadow blur 12 | 52x52, shadow blur 16 | `MobileBottomNav.tsx` |
| Drawer accordion expand | hard cut | 0.3s ease max-height | `MarketingNavbarClient.tsx` |
| Drawer scroll container | scrollbar görünür | `no-scrollbar` | `MarketingNavbarClient.tsx` |
| Industry tab strip scroll | scrollbar görünür | `no-scrollbar` | `HomeIndustryTabs.tsx` |
| Hero h1 mobile baseline | 40px | 38px | `app/[locale]/page.tsx` |

#### Pas 2 — 1:1 hizalama (kullanıcı talebi: "birebir aynı yap")

| Tasarım metriği | Eski | Yeni | Dosya |
|---|---|---|---|
| Bottom nav active indicator | sol-aligned (centering bug), `rounded-b-full` | `left-1/2 -translate-x-1/2`, `rounded-b-[2px]` (2px corners only) | `MobileBottomNav.tsx` |
| Bottom nav icon stroke | `active ? 2.25 : 2` (kalınlaşıyordu) | `2` her durumda (renk değişimi yeter) | `MobileBottomNav.tsx` |
| Hero h1 line-height (mobile) | 1.05 | **0.95** | `page.tsx` |
| Hero subtitle (mobile) | 16px / 1.55 | **15px / 1.6** | `page.tsx` |
| Logo strip padding-y | 20px (`py-5`) | 16px (`py-4`) | `page.tsx` |
| Three Steps card bg | `#FAFAFA` | **`#fff`** (`bz-card`) | `page.tsx` |
| Three Steps card radius | 18px | **16px** (`bz-card`) | `page.tsx` |
| Three Steps illustration | `size={180}` | **`size={160}`** | `page.tsx` |
| Three Steps grid | `grid-cols-1 md:grid-cols-3` | **`auto-fit, minmax(260px, 1fr)`** (tablet 2-up otomatik) | `page.tsx` |
| Three Steps grid gap | `gap-6` (24px) | **`gap-5`** (20px) | `page.tsx` |
| Three Steps h2 mobile | 32px | **28px** | `page.tsx` |
| Three Steps h3 mobile | 24px | **20px** | `page.tsx` |
| Three Steps body mobile | 15px / 1.55 | **14px / 1.6** | `page.tsx` |
| Dark Feature h2 mobile | 36px | **28px** | `page.tsx` |
| Dark Feature features grid | `grid-cols-1 sm:grid-cols-2` | **`grid-cols-2`** her viewport | `page.tsx` |
| Dark Feature checkmark | 24x24 (`w-6 h-6`) / 12px text | **22x22 / 11px text** | `page.tsx` |
| Google Safe h2 mobile | 36px | **26px** | `page.tsx` |
| Bento section bg | beyaz | **`#FAFAFA`** | `page.tsx` |
| Bento h2 mobile | 30px | **26px** | `page.tsx` |
| Industry Tabs h2 mobile | 36px | **26px** | `page.tsx` |
| QR Teaser h2 mobile | 28px | **24px** | `page.tsx` |
| Case Study h2 mobile | 36px | **26px** | `page.tsx` |
| Case Study illustration | `size={340}` | **`size={280}`** | `page.tsx` |
| CTA Banner h2 mobile | 36px | **28px** | `page.tsx` |
| Section padding-x mobile | `px-6` (24px) | **`px-5`** (20px) — tüm section'larda tasarım `clamp(20px,5vw,64px)` taban değeri | `page.tsx` |
| Section padding-y mobile | `py-20` (80px) | **`py-[60px]`** — tasarım `clamp(60px,8vw,112px)` taban değeri | `page.tsx` |

#### Pas 3 — diğer marketing sayfaları yayılımı

§25 standardı homepage'den 6 ek marketing sayfasına yayıldı: `pricing`, `about`, `contact`, `blog`, `faq`, `help`. Her sayfada aynı hex / boyut formülü uygulandı:

| Pattern | Eski | Yeni | Etkilenen sayfa sayısı |
|---|---|---|---|
| Section padding-x mobile | `px-6` (24px) | `px-5` (20px) | 6/6 (toplam ~25 instance) |
| Section padding-y mobile | `py-16/20/24` | `py-[60px]` (clamp tabanı) | 6/6 |
| Hero h1 mobile | `text-[40px]` veya `text-[44px]` | `text-[38px]` | 6/6 |
| h1 leading mobile | `leading-[0.98]` | `leading-[0.95]` | 3/6 (pricing/contact) |
| h2 mobile | `text-[32px]/[36px]` | `text-[26px]` | 4/6 (pricing/about/help bg sec'leri) |
| About number stat mobile | `text-[36px]` | `text-[28px]` | 1/6 |

**Yapma:** Yeni marketing sayfası eklerken `px-6 sm:px-10` veya `py-20 sm:py-28` paterni — her seferinde §25 standardı: `px-5 sm:px-10` + `py-[60px] sm:py-{20-28}` ve heading mobile boyutu max 38px (h1) / 26px (h2).

#### Pas 4 — MobileBottomNav globally mount + remaining marketing surfaces

§25 Pas 3 sonrası kapsanmamış 9+ marketing sayfası (`roi`, `google-compliance`, `careers`, `press`, `integrations`, `how-it-works`, `features`, `solutions` index, `customer-stories`, `compare`, `case-study`, ve 7 `solutions/*` alt sayfası) §25 standardına çekildi. Aynı dönüşüm: `px-6→px-5`, `py-{16/20/24}→py-[60px]`, h1 `40px→38px` mobile, content h2 `32px→26px` mobile, hero/CTA h2 `36px→28px` mobile, kart pattern'leri `bz-card` / `bz-card-soft` utility'lerine.

**MobileBottomNav globally mounted** (`src/components/marketing/MarketingFooter.tsx`):
- Daha önce yazılmış ama hiçbir yerden mount edilmemiş `MobileBottomNav` component'i (`src/components/marketing/MobileBottomNav.tsx`) `MarketingFooter`'ın return Fragment'ine eklendi → her marketing sayfası otomatik 5-item bottom nav alır (Ana Sayfa / Fiyatlar / center FAB / QR Kod / İletişim).
- Center FAB **conditional**: server-side `cookies()` + `verifyJwt(user_token | admin_token)` ile login state belirlenir → giriş yapılıysa "Panel" ikonu (`LayoutDashboard`) ve `/dashboard` yolu, aksi halde "Ücretsiz" ikonu (`Sparkles`) ve `/auth/register` yolu.
- Auth/onboarding/dashboard sayfaları `MarketingFooter` render etmediği için bottom nav otomatik dışarıda kalır — design kapsamı ile birebir.

**MobileBottomNav UX hardening** (design parity korunarak):
- `active:scale-95` tab item'larda + `active:scale-90` center FAB'da — haptic-feel press feedback
- `navigator.vibrate(8)` opsiyonel haptic tick (Android Chrome / PWA destekler; iOS Safari ignore eder, try/catch korumalı)
- `focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2` (FAB) ve `focus-visible:bg-[#FAFAFA]` (tab) — klavye kullanıcıları için görünür ring
- Active indicator opacity transition: route değişiminde 200ms fade-in (önceden hard-cut)
- `transition-colors duration-150` icon + label üzerinde — renk değişimi smooth (tasarım metrikleri 32×2 pin korundu)
- `prefers-reduced-motion: reduce` zaten globals.css blanket'ı tarafından kapatılır → erişilebilirlik native

#### Pas 5 — tablet portrait (iPad 768-1023px) sayfa-içi optimizasyon

PR #281 marketing chrome'unu (navbar / mobile bottom nav / footer) `lg:` breakpoint'ine taşıdıktan sonra sayfa-içi içerik tablet portrait'da optimize edildi. iPad portrait artık phone-style nav görüyor; bu pas h1 boyutu + grid kademe + menu Modern teması + admin tablo flip ile içeriği aynı tutarlı pattern'e çekti.

**Mevcut `sm:` ve `lg:` değerleri silinmedi** — sadece aralarına `md:` ara kademe eklendi. Mobile baseline (`text-[38px]`, `px-5`, `py-[60px]`) **dokunulmadı**.

**Hero h1 cascade kuralı (29 marketing instance):**

| sm: değeri | md: değeri (yeni) |
|---|---|
| `sm:text-[72px]` | `md:text-[56px]` |
| `sm:text-[68px]`, `sm:text-[64px]` | `md:text-[52px]` |
| `sm:text-[60px]`, `sm:text-[56px]` | `md:text-[48px]` |
| `sm:text-[44px]` ve altı | dokunulmadı (zaten makul) |

Tipik diff:
```
- text-[38px] sm:text-[64px] lg:text-[72px]
+ text-[38px] sm:text-[64px] md:text-[52px] lg:text-[72px]
```

**Pattern dönüşüm tablosu:**

| Pattern | Eski | Yeni | Etkilenen |
|---|---|---|---|
| Marketing 3-col cards | `grid-cols-1 md:grid-cols-3` | `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3` | ~14 sayfa |
| Marketing 4-col strip | `grid-cols-2 md:grid-cols-4` | `grid-cols-2 lg:grid-cols-4` | 3 sayfa (about, solutions, SolutionPageLayout) |
| Modern menu cards | `grid-cols-2 sm:grid-cols-3` | `grid-cols-2 lg:grid-cols-3` | `PublicMenuView` ModernLayout |
| Admin tablolar (≥6 kol) | `hidden md:block` / `md:hidden` | `hidden lg:block` / `lg:hidden` | restaurants, qr, customers, blog |

**Mobile vs tablet vs desktop metric tablosu:**

| Metrik | Mobile (<640) | Tablet (640-1023) | Desktop (≥1024) |
|---|---|---|---|
| Hero h1 max | 38px | 48-56px (`md:`) | 64-92px (`lg:`) |
| Section padding-x | `px-5` | `sm:px-10` | unchanged |
| Section padding-y | `py-[60px]` | `sm:py-{20-28}` | unchanged |
| Marketing chrome (PR #281) | drawer + bottom nav | drawer + bottom nav | inline navbar |
| Marketing card grid | 1-col | 2-col | 3-col |
| Admin tablolar (≥6 kol) | card-list | card-list | table |
| Modern menu grid | 2-col | 2-col | 3-col |

**Yapma:**
- `md:` ara kademe mobile baseline'ı **bozamaz** (`text-[38px]` her zaman default).
- `sm:` ve `lg:` değerleri **silinmez**.
- Section padding hex/spacing token'ları (§11) **değişmez**.
- Yeni utility class veya component eklenmez (className edit-only).
- Auth form (`max-w-[400px]`) / public review (`max-w-[360px]`) / onboarding step indicator (`sm:inline`) — **kasıtlı dar tasarım, dokunulmaz**.
- Panel sidebar (`hidden lg:flex`) — PR #281 chrome'uyla tutarlı, **dokunulmaz**.
- Stat card 4-col (`grid-cols-2 lg:grid-cols-4`) — zaten doğru, dokunulmaz.
- Admin tablolar `md:` kalır (≤5 kolon, yatay-scroll OK): `users`, `members`, `newsletters`, `dashboard`, `dashboard/qr`.
- Marketing alternating layout (`grid-cols-1 lg:grid-cols-[1fr_3fr]` vb.) — image+text dengesini koruma için tablet 1-col olarak **kalır**.

**Yeni pattern eklerken:** Aynı kuralı uygula. Yeni hero h1 ekleniyorsa cascade `text-[38px] sm:text-[X] md:text-[Y] lg:text-[Z]` yapısında 4 kademe, mobile-baseline 38px korunur.

### 25.5 Yeni mobil sayfa eklerken

1. **Tailwind responsive sınıfları** — flat default mobile, `sm:`/`md:` üzeri scaling. Site genelinde standart pattern.
2. **`no-scrollbar` + `overflow-x-auto` + `min-w-max`** — yatay chip/tab strip için.
3. **Bottom nav padding** — `pb-safe` veya inline `paddingBottom: env(safe-area-inset-bottom)`.
4. **Drawer/modal** — `accordion-body` yapısı section bazlı için ideal; full modal için mevcut `<Modal>` primitive (panel scope) tercih edilir.
5. **Touch target** — buton min 44x44px (Apple HIG) veya 48x48px (Material). Marketing CTA'lar zaten `min-h-[48px]`, korundu.
6. **Form input UX** — type=email input'larında `inputMode="email"` + `autoCapitalize="off"` + `autoCorrect="off"` + `spellCheck={false}`; tüm form input'lara mantığa uygun `enterKeyHint` (`"next"` ara alanlar, `"send"` son submit alan). type=tel için `inputMode="tel"`. Name input'larına `autoCapitalize="words"`. 5 ana form (login/register/forgot/reset + `/r/[slug]` feedback) örnek (Faz 3, PR TBD).
7. **iOS auto-zoom önlemi** — `<input>` font-size **mobilde min 16px**. `.bz-input` artık mobilde 16px (640px+ tablet'ta 13px, `globals.css` media query). Custom Tailwind class kullanan input'larda `text-[16px] sm:text-[14px]` pattern'i uygula (mevcut auth form'ları bu pattern'i kullanıyor).
8. **Image CLS** — Raw `<img>` kullanırken parent container'a aspect-ratio class'ı (`aspect-square`, `aspect-[4/3]`) zorunlu. CLAUDE.md §3 base64 data URL stratejisi `next/image`'la uyumsuz; aspect-ratio container layout shift'i sıfırlar. Mevcut menu surface bu pattern'i tutarlı uyguluyor.

### 25.6 Manuel cihaz testi protokolü

Bazı mobil davranışlar Chrome DevTools'ta replicate edilemez — gerçek cihaz veya emulator gerekir. Mobil regression öncesi smoke checklist:

**375px viewport (Chrome DevTools iPhone SE preset):**
- [ ] Tüm marketing sayfaları — overflow-x sıfır, hero h1 ≤ 38px, section padding `px-5 py-[60px]`
- [ ] Tüm panel sayfaları — sidebar drawer açılır, bottom nav 5-item görünür, tablo `lg:hidden` badges ile dikey stack
- [ ] Auth + onboarding — input'larda iOS auto-zoom yok, klavye keyboard hint'leri (Next/Send) doğru, form submit tek tap
- [ ] `/r/[slug]` review surface — yıldız tap, low-rating form, redirect overlay
- [ ] `/r/[slug]/menu` + `/menu/[slug]` — kategori chip'leri yatay scroll, ürün kart grid 2-col, modal bottom-sheet

**768/820px viewport (iPad portrait — Chrome DevTools iPad / iPad Air preset, §25.4 Pas 5):**
- [ ] Marketing hero h1 ≤ 56px (`md:text-[48-56px]` cascade aktif), 2-3 satırda görünür
- [ ] Marketing 3-col grid'ler 2-col render eder (`sm:grid-cols-2 lg:grid-cols-3`)
- [ ] Marketing 4-col strip 2-col render eder (`grid-cols-2 lg:grid-cols-4`)
- [ ] Marketing chrome (PR #281): drawer + bottom nav (inline navbar yok)
- [ ] Admin/dashboard ≥6 kolonlu tablolar card-list göstermek (restaurants, qr, customers, blog)
- [ ] Public menu Modern theme: 2-col card grid (lg+ 3-col)
- [ ] Section padding `sm:px-10` + `sm:py-{20-28}` aktif
- [ ] Auth form `max-w-[400px]` tek-sütun ortada — kasıtlı dar, **değişmedi**
- [ ] TR + EN parity: TR string'leri 2-col card'da overflow yok mu

**Gerçek cihaz testi (gerektiren scenarios, browser DevTools yetmez):**
- [ ] **iPhone Safari 17+** — safe-area inset (notch/home bar), iOS auto-zoom prevention (16px font), `inputMode` keyboard, deep link (`/r/[slug]?platform=google` → Google Maps app), PWA install prompt, `navigator.vibrate(8)` (Safari ignore eder, hata atmamalı)
- [ ] **Android Chrome 120+** — back button history (drawer açıkken), haptic vibrate FAB, bottom sheet swipe, PWA install banner
- [ ] **iPad Safari** (768px portrait) — drawer breakpoint (`md:` sm üstünde), grid 2→3 col, sidebar expand
- [ ] **QR scan flow** — gerçek kamera ile `/r/[slug]?source=camera` (DevTools simüle edemez)
- [ ] **Photo upload** (Dashboard > Brand) — mobile photo picker permission, HEIC → WebP conversion (`compressImage()` `client-image.ts`)
- [ ] **Geolocation** — onboarding ad/şube formunda location permission (varsa)

**Lighthouse mobil audit** (deploy sonrası):
- Performance ≥ 80, Accessibility ≥ 95, Best Practices ≥ 95, SEO ≥ 95
- Core Web Vitals: LCP < 2.5s, CLS < 0.1, INP < 200ms (Vercel Speed Insights §31 production data ile cross-check)

**Sentry mobile error rate** (Phase deploy sonrası 24h):
- iOS Safari + Android Chrome user agent'lı error oranı < %1
- `onRequestError` + `global-error.tsx` boundary'leri yakaladı mı

**Bilinen Faz log'u** (CLAUDE.md §25.8'de):
- Pas 1-4 (PR #118-119): hero + bottom nav + 4 marketing sayfa + 9+ marketing yayılım
- Faz 1-4 (PR #228 / TBD): case-study §25 padding fix, table no-scrollbar, bz-input iOS 16px, h1-h6 redundant fontFamily temizliği (-73 satır), 5 form'a inputMode/enterKeyHint, manuel test protokolü dokümantasyonu

### 25.7 Native app neden yok

Bundle README + user prompt: *"mobil uygulama değil responsive olacak sadece"*. Capacitor / Expo / RN wrap'i Phase 10+ backlog'da değil, açık-uçlu — gerekirse yeniden değerlendirilir. Şu an web-only mobil deneyim.

### 25.8 Tasarım kaynağı (referans, `src/`'ye kopyalanmaz)

`/tmp/buaze-design/buaze-mobil/` (Claude Design handoff bundle, **git-tracked değil**, lokal `.design/` analoji). 5 dosya: `buaze.html` (global CSS + Tailwind config + animation keyframe'leri), `layout.jsx` (BuazeNav + BuazeFooter + MobileBottomNav), `home.jsx` (HeroDashboard + IndustryTabs + 8 section), `pages.jsx` (Features/Pricing/Solutions/Blog/About/Contact/Help/FAQ), `app.jsx` (hash router). Pulse token'ları zaten `globals.css` `@theme {}` block'unda — yeni token tanımı yapılmadı. Logo `BuazeLogo.tsx` korundu, font'lar `layout.tsx`'te yüklü. Mobil pass kalıcı çıktıları: §25.2 listesi.

---

## 26. Sentry — Hata İzleme & Performans

`@sentry/nextjs` ^10.51 ile **production gözlem** katmanı. Server/edge runtime `SENTRY_DSN || NEXT_PUBLIC_SENTRY_DSN` ile init olur; client runtime `NEXT_PUBLIC_SENTRY_DSN` kullanır. Vercel Sentry Marketplace integration ayrıca source-map upload için `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` sağlayabilir. Lokal dev'de DSN yoksa SDK tamamen no-op.

### 26.1 Dosya yapısı (canonical SDK skill pattern)

| Dosya | Görev |
|---|---|
| `instrumentation.ts` | `register()` runtime'a göre lazy import + `onRequestError = Sentry.captureRequestError` (Next 15 unhandled server error hook, SDK >= 8.28) |
| `sentry.server.config.ts` | Server runtime init; DSN fallback `SENTRY_DSN || NEXT_PUBLIC_SENTRY_DSN`; `includeLocalVariables` yalnız production dışında açık (V8 inspector `Sensitive` sarmalayıcısını aşar, kart token'ı/anahtar sızabilir); `beforeSend`/`beforeSendTransaction` → `scrubSentryEvent`, `beforeSendLog: scrubSentryLog` zorunlu (`src/lib/billing/redact.ts`; edge config da aynı scrubber'ları kullanır) |
| `sentry.edge.config.ts` | Edge runtime init; DSN fallback `SENTRY_DSN || NEXT_PUBLIC_SENTRY_DSN` |
| `instrumentation-client.ts` | İnce giriş (2026-12-22): SDK ilk JavaScript'te yok. Panellerde (`/admin`, `/[locale]/dashboard`) hemen, diğer sayfalarda sayfa yüklendikten sonra boşta yüklenir; o ana kadarki en çok 10 hata biriktirilip gönderilir. `onRouterTransitionStart` burada |
| `src/lib/sentry-browser.ts` | Tarayıcı `Sentry.init` + replay (yalnız hatada) + eklenti gürültüsü filtreleri + sunucudakiyle aynı temizleyiciler (`scrubSentryEvent`, `scrubSentryLog`, 2026-12-23): anahtar taşıyan adreslerin (`/mesai?k=`, sıfırlama bağlantısı) sorgusu tarayıcıdan çıkmaz |
| `src/lib/sentry-loader.ts` | `loadSentry()` (tek sefer), `runningSentry()`; `error-boundary.ts` bunu kullanır. İstemci bileşeninde `@sentry/nextjs`'i doğrudan import etme: ~80 KB'ı her sayfaya geri getirir |
| `src/app/global-error.tsx` | Branded safe-mode uncaught boundary; `reportBoundaryError('global-error-boundary', error)` + retry/home CTA |
| `next.config.ts` | Koşulsuz `withSentryConfig` wrap; auth token yoksa source-map upload silently skip |

### 26.2 KVKK / GDPR sapmaları (skill default'undan)

Resmi skill `sendDefaultPii: true` öner — restoran müşteri verileri için yasal risk. Bu projede:

- **`sendDefaultPii: false`** — IP / cookies / form bodies / user-identifiable headers Sentry'ye otomatik gönderilmez. Gerekirse explicit `Sentry.setUser({})` ile event başına eklenir, legitimate-interest review sonrası.
- **`replaysSessionSampleRate: 0`** — background session replay yok. Sadece `replaysOnErrorSampleRate: 1.0` ile hata anında 60 sn'lik replay yakalanır. Müşteri privacy footprint düşük, Sentry quota burn minimum.
- **`tracesSampleRate: 0.1`** prod (skill default `0.1`) / `1.0` dev — performance tracing %10 örneklem, free tier yeterli.

### 26.3 Tunnel route + Middleware

`tunnelRoute: '/monitoring'` ad-blocker'ları bypass eder — Sentry trafiği app origin'inden tünellenir. Mevcut middleware matcher `'/admin/:path*'`, `/monitoring` zaten dışarıda — exclude eklemeye gerek yok.

### 26.4 Smoke test

`GET /api/sentry-test` — kasıtlı 500 fırlatır (`Error: [Sentry smoke test] Synthetic error...`), tag `sentry.smoketest=true`. Production'da default disable, `ENABLE_SENTRY_TEST=1` env ile aç. Doğrulama için `SENTRY_DSN` veya `NEXT_PUBLIC_SENTRY_DSN` yeterlidir; endpoint kullanılınca Sentry'de 30 sn içinde issue oluşmalı. Doğrulama sonrası endpoint kullanılmaz, kalabilir.

### 26.5 Manuel capture pattern'leri (opsiyonel)

`onRequestError` çoğu server hatasını otomatik yakalar. Manuel capture sadece `try/catch` bloklarında veya warning-level event'ler için:

```ts
// Mail send fail (src/lib/email.ts)
Sentry.captureMessage('Mail send failed', { level: 'error', tags: { template, recipient_domain } });

// Pulse AI fallback (src/app/api/feedback/[id]/suggest-reply)
Sentry.captureMessage('OpenAI suggest-reply fallback', { level: 'warning' });

// Cron job catch
Sentry.captureException(error, { tags: { cron: 'monthly-newsletter' } });
```

### 26.6 Yapma

- `sendDefaultPii: true` set etme — KVKK ihlali. Spesifik bir event için PII gerekirse o event'e özel `Sentry.setContext('user', { ... })` kullan.
- `replaysSessionSampleRate > 0` set etme — session başı replay quota'yı patlatır + müşteri privacy footprint büyür.
- DSN'i koda commit etme — `process.env.SENTRY_DSN` referansı yeter, env Vercel project settings'te.
- Test endpoint'i production'da `ENABLE_SENTRY_TEST=1` bırakma — synthetic noise birikir.

### 26.7 Maliyet

Free tier: 5K error event + 10K transaction + 50 replay / ay. Mevcut Buaze trafiğine göre yıllar sürecek. Üst limit'e yaklaşırsa Sentry dashboard'da uyarı geliyor; o zaman plan upgrade veya `tracesSampleRate` düşür (`0.1` → `0.05`).

---

## 27. React Query + Radix UI — Infrastructure Dep'leri

İki yeni dep tek amaca hizmet eder: **panel performansı + a11y baseline**. CLAUDE.md §7 minimum-dep disiplinine aykırı değil çünkü bu **abstraction değil infrastructure** — her ikisi de mevcut pattern'leri replace etmek için değil, ortak ihtiyaçları tek noktadan çözmek için.

### 27.1 `@tanstack/react-query` (server-state)

**Sorun:** Admin + dashboard'da her component kendi `fetch + useState + useEffect` pattern'ini yazıyor. `dashboard/feedbacks/page.tsx` 800+ satır, 10+ ayrı fetch hook'u. Cache yok → her route geçişinde yeniden fetch (gereksiz Postgres round-trip + ms latency). Race conditions → kullanıcı 2 kez tıklayınca duplicate request.

**Setup:**
- `src/components/providers/QueryProvider.tsx` — `<QueryClientProvider>` wrap, `useState` ile single instance, default options:
  - `staleTime: 60_000` (60 sn fresh window)
  - `gcTime: 5 * 60_000` (5 dk cache GC)
  - `retry: 1` (transient hatalar için tek retry; 4xx loop'unu önler)
  - `refetchOnWindowFocus: false` (panel chart'ları ağır, focus'ta refetch istemiyoruz)
- `src/app/[locale]/dashboard/layout.tsx` owner panelinin children'ını `<QueryProvider>` ile sarar (pazarlama ve public sayfalar React Query kullanmaz).
- Devtools: sadece `NODE_ENV !== 'production'`'da render (sağ-altta floating button).

**Migration pattern (PR PR ile):**
```ts
// Önce
const [data, setData] = useState(null);
const [loading, setLoading] = useState(true);
useEffect(() => { fetch('/api/X').then(r => r.json()).then(d => { setData(d); setLoading(false); }); }, []);

// Sonra
const { data, isLoading } = useQuery({ queryKey: ['x'], queryFn: () => fetch('/api/X').then(r => r.json()) });
```

**Yap:** Yeni client component eklerken `useQuery` ile başla. Mevcut fetch'leri opportunistic refactor — heavy admin sayfalarından başla (dashboard, feedbacks, analytics).

**Yapma:** Server component'lerde React Query — server-side fetch + Prisma direct kalsın, RQ sadece client-side için. SSR initial state için `dehydrate` / `hydrate` pattern'i gerekirse sonradan eklenir.

### 27.2 Radix UI primitive'leri (a11y headless)

Mevcut UI primitive'leri (`src/components/ui/Modal`, `Tabs`, vb.) elle yazılmış focus-trap + ARIA + ESC handler. Çalışıyor ama:
- Focus trap subtle bug'ları kolay (mod-tab ordering, refs, restoration)
- Screen reader announcement'lar manuel — `aria-live`, `role="dialog"` doğru kombinasyon zor
- Touch dismiss gestures yok
- Animated mount/unmount manuel state machine

**Eklenen primitive'ler:**
- `@radix-ui/react-dialog` — Modal + slide-over (mevcut `<Modal>` replace edilebilir)
- `@radix-ui/react-dropdown-menu` — Admin sidebar dropdown'ları
- `@radix-ui/react-tabs` — mevcut `<Tabs>` replace edilebilir (a11y baseline yükseltir)
- `@radix-ui/react-tooltip` — yardım metinleri için (henüz tooltip primitive yok)
- `@radix-ui/react-popover` — settings dropdown'ları, range pickers
- `@radix-ui/react-select` — form `<select>` replace (mobile-friendly + searchable)

Radix `Primitive.Trigger` / `Primitive.Content` headless component'ler — kendi className'imizi (`bz-card`, `bz-btn-primary`, vb.) Tailwind ile uygulayacağız.

**Yap:** Yeni complex UI (combobox, command palette, date range picker) eklemek gerekirse Radix primitive'inden başla, üstüne Tailwind ile Pulse styling.

**Yapma:** Mevcut `src/components/ui/*` primitive'lerini toplu Radix'e migrate etme — sadece a11y bug fix gerektiği veya yeni feature gerektirdiği yerlerde değiştir. Phase 7+ backlog: opportunistic Modal/Tabs migration.

### 27.3 Bundle size

| Lib | Gzip cost (~) |
|---|---|
| `@tanstack/react-query` | 13 KB |
| `@tanstack/react-query-devtools` | dev-only, prod bundle'da yok |
| `@radix-ui/react-dialog` | 8 KB |
| `@radix-ui/react-dropdown-menu` | 10 KB |
| `@radix-ui/react-tabs` | 4 KB |
| `@radix-ui/react-tooltip` | 6 KB |
| `@radix-ui/react-popover` | 7 KB |
| `@radix-ui/react-select` | 12 KB |
| **Toplam** | ~60 KB gzip (tree-shake'le sadece kullanılan kısım yüklenir) |

Mobil 3G'de ek ~150 ms parse, kabul edilir. Server-state caching kazançı bunu çoktan karşılar.

---

## 28. Backend Validation Strategy

Buaze 125+ API endpoint'i çoğunlukla elle validation kullanıyor (CLAUDE.md §6 `validations.ts`). Bu pattern bilinçli ve çalışıyor — **toplu refactor yok**. Zod opsiyonel ek katmandır, mevcut endpoint'leri zorla migrate etmez.

### 28.1 Kurallar

1. **Çalışan mevcut endpoint'leri elle, somut bir feature/bug fix için değiştirmiyorsan, oldukları gibi bırak.** Çalışan validation bozulmaz.
2. **Tüm endpoint'leri Zod'a otomatik migrate etme.** Toplu refactor scope creep'tir, regression riski büyüktür, code review yükü çoğaltır.
3. **Zod sadece yeni veya yüksek-risk modüller için.** Mevcut bir route'a sadece zaten o feature için PR açmışsan ekle.
4. **Zod tercih edilen alanlar:**
   - Google Business Profile entegrasyonu (gelecek)
   - Billing / subscription / invoice flow'ları (PayNKolay §44)
   - Campaign create / update
   - QR create / update
   - Onboarding multi-step state
   - Admin role / permission güncellemeleri
   - Webhook / API key oluşturma
   - Feedback submission (public, kullanıcı kontrolünde değil)
   - Karmaşık public form'lar
5. **Elle validation kabul edilebilir alanlar:**
   - Basit GET / list endpoint'leri
   - Health / status endpoint'leri
   - Cron health check'leri
   - Tek-iki alanlı küçük update/toggle endpoint'leri
6. **Yeni validation katmanı incremental, typed, küçük, Vercel serverless uyumlu olmalı.** Build-time generated runtime SDK'lar yok (tRPC), heavy decorator pattern'leri yok (NestJS).
7. **Büyük framework değişiklikleri yapma:** NestJS migration, tRPC migration, full NextAuth migration, BullMQ worker mimarisi — explicit istek olmadıkça **hayır**.

### 28.2 Helper: `src/lib/api/validate.ts`

Tek export: `validateBody(schema, body)` — Zod schema kabul eder, typed parsed data veya 400 response döner. Kullanım pattern'i:

```ts
import { z } from 'zod';
import { validateBody } from '@/lib/api/validate';

const Body = z.object({
  name: z.string().min(1).max(120),
  platforms: z.array(z.string()).max(10),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = validateBody(Body, body);
  if (!parsed.ok) return parsed.response;
  // parsed.data fully typed — { name: string; platforms: string[] }
}
```

Hata response'u stable contract:
```json
{
  "error": "validation_error",
  "message": "Request body failed validation.",
  "issues": [{ "path": "platforms.0", "message": "..." }]
}
```

Client kod `error === 'validation_error'` ile auth (401) / authz (403) / server (500) hatalarından ayırt edebilir.

### 28.3 Yapma

- Mevcut endpoint'i Zod'a migrate ederken **ilgisiz refactor ekleme** (response shape değişikliği, error handling tweak, vb.) — minimum diff.
- `validateBody`'yi `@/lib/validations`'la karıştırma — eski elle helper'lar kalır, yeni Zod kullanımı için ayrı dosya.
- Form library (react-hook-form, @hookform/resolvers) ekleme — bu task **backend-only**. Frontend form'ları ayrı scope.
- Schema'ları ortak modüle çıkarmaya zorlama — 3+ yerden import edilene kadar route-local kalsın (CLAUDE.md §7 abstraction kaçınma ilkesi).
- Mevcut çalışan elle validation'ı toplu Zod'a migrate etme — 158 endpoint'in 60+'ı zaten elle validation iyi yazılmış, regression test maliyeti değerinden büyük.

### 28.3.1 Yeni endpoint disiplini (2026-05 — kanonik)

**Yeni route eklenirken `validateBody` ZORUNLU** (yeni kural):

```ts
import { z } from 'zod';
import { validateBody } from '@/lib/api/validate';

const Body = z.object({
  name: z.string().min(1).max(120),
  amount: z.number().min(0).optional(),
}).strict();   // ← mass assignment kapatma

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = validateBody<z.infer<typeof Body>>(Body, body);
  if (!parsed.ok) return parsed.response;
  const data = parsed.data;  // typed
  // ... business logic
}
```

**`.strict()` neden zorunlu**: Adım 4 audit'te `/api/onboarding/complete` mass assignment riski tespit ettik (saldırgan extra field `role: 'admin'` gönderebilir). `.strict()` schema dışı field'ı 400 ile reddeder.

### 28.3.2 High-risk route — Zod must-have

Yeni billing / oauth / mass action / admin destructive endpoint için Zod **zorunlu** (elle validation yetersiz):

| Route tipi | Sebep |
|---|---|
| **Billing** (`/api/billing/*`, `/api/admin/members/*/invoices`) | Saldırgan `{ amount: -100 }` gönderir → kullanıcıya negatif para iadesi tehlikesi. `z.number().positive()` zorunlu. |
| **OAuth** (`/api/integrations/*/callback`) | State nonce, code regex, redirect URI whitelist — multiple layers. Zod schema = single source of truth. |
| **Mass action** (`/api/*/bulk`, `/api/admin/restaurants/bulk`) | `ids: string[]` array boyut sınırı + action enum whitelist. Mevcut örnek: `/api/feedback/bulk` (PR #348). |
| **Admin destructive CRUD** (`/api/admin/users` POST + PUT + DELETE) | Privilege elevation riski, role/scope validation tek source. |

### 28.3.3 Mevcut endpoint'e yeni alan eklenirken (mix-mode)

Mevcut elle validation'a **dokunma** — yeni alan için **lokal Zod check** ekle:

```ts
// Mevcut elle validation aynen kalır:
if (!isValidRating(rating)) return ApiErrors.badRequest('INVALID_RATING');

// Yeni alan için lokal Zod (3-satır):
const newFieldParsed = z.string().max(50).safeParse(body.newField);
if (!newFieldParsed.success) return ApiErrors.badRequest('INVALID_NEW_FIELD');
```

Mix-mode mental model karmaşık ama mevcut akış kırılmaz. Tam Zod migration high-risk endpoint için ayrı talep.

### 28.3.4 Net karar matrisi

| Senaryo | Aksiyon |
|---|---|
| Yeni endpoint ekleme | `validateBody` + `.strict()` zorunlu |
| Yeni billing/oauth/mass-action route | Zod must-have, schema'yı PR'da test et |
| Mevcut endpoint'e yeni alan ekleme | Lokal `z.X.safeParse(body.newField)` (mix-mode) |
| Mevcut endpoint refactor | **Dokunma**, elle validation çalışıyor |
| Toplu sweep | **Yapma**, regression test maliyeti değer üstü |

**Yapma:**
- Yeni endpoint'i elle validation ile yazma — Zod yazmak elle yazmaktan daha hızlı + daha güvenli
- Billing/oauth route'ta elle validation yetersiz — schema kullan
- Mevcut çalışan endpoint'e Zod ekleyip frontend error shape'ini değiştirme (breaking change)

**Yap:**
- Yeni route file açar açmaz `import { z } from 'zod'; import { validateBody } from '@/lib/api/validate';`
- High-risk route'a 1 unit test ekle: schema valid input → success, invalid input → 400 with path
- 158 endpoint'in geri kalanı 2-3 yıllık doğal sweep ile Zod'a evolve eder; toplu force etme

### 28.4 Yeni bulk endpoint pattern (Phase 11.12 + 11.19)

Toplu mutate işlemleri için kalıcı şablon. Şu pattern her yeni bulk endpoint için reuse edilir:

1. **Auth:** `getPanelActorFromRequest` + role kontrol (genelde superadmin only, bazen manager dahil; owner asla)
2. **IDOR whitelist:** `getScopedRestaurantIds` + Prisma `findMany` `id IN ids AND restaurantId IN scoped` → silently filter out (200 + `processed=0`)
3. **Rate limit:** `rateLimit(`{endpoint}:${actor.id}`, 10, 60_000)` — Upstash distributed
4. **Zod:** `{ ids: array(string).min(1).max(50), action: enum }`
5. **Action dispatch:** `Promise.allSettled` (per-row fail isolation) veya `updateMany` (atomic)
6. **Response:** `{ processed: number, skipped: number, action }`

Mevcut örnekler:
- `/api/feedback/bulk` (PR #268) — flag/unflag/assign, `Promise.allSettled` + skipped count
- `/api/admin/restaurants/bulk` (PR #275) — activate/deactivate, `updateMany` atomic

Yeni bulk endpoint eklerken iki örneği baseline al.

**Yapma:**
- `ids` array.length > 50 — UI selection üst sınırı, daha fazlası repeat batch
- `Promise.allSettled` içinde her satıra ayrı try/catch — wrapper pattern fail isolation kuralını çiğner
- Audit log eksik (CLAUDE.md §29.6) — yeni admin destructive bulk'larda `AdminAuditLog` kullan

---

## 29. Backend API Foundation Plan

Backend mimari kararları. **Mevcut monolith Next.js yapı korunur** — microservice yok, NestJS yok, tRPC yok, BullMQ yok.

### 29.1 Şu anki durum + öneri sırası

| # | Modül | Mevcut | Öneri |
|---|---|---|---|
| 1 | Shared API response helper | Yok (her route kendi `NextResponse.json`'ı) | İncremental — `src/lib/api/response.ts` opsiyonel, sadece tekrar çıkarsa |
| 2 | Shared error handler + Sentry | `onRequestError` global hook (§26) | Yeterli; manuel `Sentry.captureException` yüksek-risk yerler için |
| 3 | Shared auth/role guard | `getPanelActorFromRequest` + `requireRestaurantAccess` (§4) | Çalışıyor, dokunma |
| 4 | Optional Zod validation helper | **Bu task** — `validateBody` (§28) | Yeni complex route'larda kullan |
| 5 | Shared Upstash rate-limit helper | `rateLimit()` (§14.2, distributed) | Yeterli; yeni public endpoint'lerde kullan |
| 6 | Audit log helper | `AdminAuditLog` model şemada var, kullanılmıyor | Yeni admin write action'larında kullanılması önerilir |
| 7 | Vercel Cron endpoints | 4 cron çalışıyor (§21.12) | BullMQ yerine bu pattern kalır |
| 8 | Centralized mail service | `src/lib/email.ts` + `src/lib/email/` (§21) | Mevcut, mail gönderimi route içinde değil |
| 9 | Google Business Profile OAuth | Yok | Stratejik gelecek modülü — Zod ile başla (§28.1.4) |

### 29.2 Mimari kuralları

**Yap:**
- Monolitik Next.js App Router yapısını koru
- Vercel serverless uyumlu kal (request-scoped state, no in-memory queues)
- Scheduled job'lar için **Vercel Cron + API route + Upstash/DB** üçlüsü
- Sentry'yi şu kategorilerde kullan:
  - Caught error'lar (try/catch içinde explicit `captureException`)
  - Error boundary'ler (`global-error.tsx` + segment `error.tsx` dosyaları `reportBoundaryError` ile yapıyor)
  - API failure'lar (`onRequestError` zaten yakalıyor)
  - Cron failure'lar (cron handler `try/catch` + `captureException` + tag `{ cron: 'name' }`)
  - Önemli integration failure'lar (OpenAI, Resend, PayNKolay — fallback öncesi capture)

**Yapma:**
- Microservice'lere bölme
- Long-running worker'lar (BullMQ, Bee-Queue, Sidekiq-style)
- Background queue managerleri (Vercel serverless 10s gateway timeout, queue worker yeri yok)
- Mevcut DB schema'yı bir feature gerektirmedikçe değiştirme
- Authentication'ı yeniden yazma (mevcut `jose` JWT + httpOnly cookie çalışıyor)
- UI'ı bu task'ta değiştirme — backend-only scope

---

## 30. Dependency Policy + Stack Audit (2026-04 güncellendi)

### 30.1 Yeni library ekleme kuralı (kanonik)

**Yeni bir library ekleme — **somut, mevcut bir sorunu çözmüyorsa.** "Olsa iyi olur", "modern stack", "best practice" yeterli sebep **değil**. Her ek dep:

- Vercel bundle size + cold start'a yük bindirir
- npm audit attack surface'ini büyütür
- Yeni AI session'ları için bilişsel yük artırır
- Maintenance + lockfile drift riski oluşturur

### 30.2 Yeni dep evaluation checklist (her dep eklemeden önce 8 soru)

1. **Hangi tam sorunu çözüyor?** Soyut "performance" / "DX" cevabı değer taşımaz; somut bir kod patolojisini işaret etmeli.
2. **Mevcut stack güvenle çözebilir mi?** Tailwind, jose, Prisma, Radix, React Query, Sentry, Zod — bu sekiz altyapı çoğu sorunu zaten kapsıyor.
3. **Bundle size + cold start'a etkisi?** Client-side dep'lerde >20 KB gzip dikkat. Server-side dep'lerde cold start >100 ms artıyorsa kabul edilemez.
4. **External API key, paid service, Redis, background worker, long-running process gerektiriyor mu?** Vercel serverless'ta yok yatırım. Upstash + Vercel Cron + Sentry üçlüsü dışına çıkma.
5. **Mevcut monolitik Next.js mimarisiyle uyumlu mu?** Microservice / sidecar / Docker compose gerektiren dep'ler reddedilir.
6. **Vercel serverless deployment ile uyumlu mu?** Edge / Node runtime sınırları, 10s gateway timeout, ephemeral FS — bunları aşan dep'ler reddedilir.
7. **Çalışan kod refactor'u olmadan incremental adopte edilebilir mi?** Toplu migration zorlayan dep (örn. NestJS, tRPC) reddedilir.
8. **Mevcut auth / design system / validation pattern / deploy modeliyle çatışıyor mu?** Çatışırsa düşük teknik borç olarak alternatif bul veya elle yaz.

### 30.3 Stack snapshot (2026-04 itibarıyla)

| Lib | Durum | Karar |
|---|---|---|
| `@sentry/nextjs ^10.51` | ✅ Kurulu | Production observability — caught error'lar, cron failure'lar, integration failure'ları, error boundary'leri için **tutarlı kullan** (§26) |
| `zod ^4.4` | ✅ Kurulu | Sadece yeni veya yüksek-risk backend route'larında. Mevcut elle validation'ı **toplu migrate etme** (§28) |
| `@tanstack/react-query ^5.100` | ✅ Kurulu | `<QueryProvider>` owner panel layout'unda. Yeni client component'lerde `useQuery` ile başla; mevcut fetch+useState pattern'leri opportunistic refactor (§27.1) |
| `@radix-ui/react-{dialog,dropdown-menu,tabs,tooltip,popover,select}` | ✅ Kurulu | Sadece a11y-heavy yeni primitive ihtiyacında. Mevcut `src/components/ui/*` toplu migrate edilmez (§27.2) |
| `firebase ^12.12` | ✅ Kurulu | Sadece Google Sign-in için. Primary auth değil — `jose` JWT + httpOnly cookie (§4) |
| `jose ^6.2` | ✅ Kurulu | Custom JWT auth — edge compatible, Vercel middleware ile uyumlu (§4) |
| `@vercel/speed-insights ^2.0` | ✅ Kurulu | Real-user Core Web Vitals (LCP/CLS/INP/FCP/TTFB). `<SpeedInsights />` `RootHtml` içinde mount'lı (her kök düzen, §52); alt layout'lar inherit eder (§31). Lokal dev'de no-op, sadece Vercel deployment'ta data toplar. Sentry'yi (§26) **replace etmez** — paralel rol |
| `@vercel/analytics ^2.0` | ✅ Kurulu (2026-05) | Page views + custom events. `<Analytics />` `RootHtml` içinde `<SpeedInsights />` ile birlikte mount'lı; ikisi paralel beacon emit eder. RES (Real Experience Score) hesaplaması her iki sample stream'i tüketir — Analytics olmadan RES sample context yetersiz kalıyordu (Vercel dashboard "No data available" uyarısı). Lokal dev'de no-op. Custom event tracking wired değil: 2026-11 itibarıyla projede Web Analytics **kapalı** (Vercel API `web_analytics_not_enabled`) ve özel olaylar Pro plan ister; kurulum hunisi bu yüzden veritabanından hesaplanır (§31.6). |
| `three 0.186.1` (+ `@types/three` dev) | ✅ Kurulu (2026-11, Stage 172) | Yalnız pazarlama sitesinde dekoratif iki sahne (alt bilgi nabız bandı, platform yörüngesi). Kullanıcı açık talebiyle eklendi ("bazı yerlerde three js kullan"); §30.2 gerekçesi: başka bağımlılıkla yapılamayan WebGL sahnesi, sayfa ilk JS'ine girmez (~110 KB brotli ayrı chunk, yalnız yeteneği olan cihazda ve görünüme yaklaşınca). Kurallar §50. `@react-three/fiber`/`drei` EKLENMEZ. |
| `jsqr 1.4.0` | ✅ Kurulu (2026-11, Stage 193) | Sadakat kasasında "QR okut" iPhone Safari'de de doğrudan okusun diye (Safari'de `BarcodeDetector` yok). §30.2 gerekçesi: tarayıcıda yerleşik QR okuyucu olmayan tek yol; yalnız tarama penceresi açılınca dinamik import edilir, sayfa ilk JS'ine girmez. |

### 30.4 Önerilen ama kurulmaya gerek olmayan lib'ler (revised)

| Lib | Karar | Sebep |
|---|---|---|
| **NextAuth.js / Auth.js** | ❌ Reject | Custom JWT (`jose`) zaten çalışıyor, edge-compatible, IDOR helper'ları kurulmuş (§4). Migration scope creep. |
| **Chakra UI / MUI** | ❌ Reject | Tailwind + Radix + custom `bz-*` design system var (§11, §23). UI dili çatışır, refactor maliyeti yüksek. |
| **BullMQ / Bee-Queue** | ❌ Reject | Vercel serverless'ta worker runtime yok. 4 cron `vercel.json`'da çalışıyor (§21.12). Upstash ile sufficient. |
| **SWR** | ❌ Reject | React Query zaten kurulu — overlap. Mutation, invalidation, pagination, optimistic updates için RQ daha uygun. |
| **Pino / Winston** | ❌ Reject (şimdilik) | Sentry log + structured event capture yeterli (§26). Backend'e ayrı log aggregation gerekirse yeniden değerlendir. |
| **next-intl / next-international** | ❌ Reject (şimdilik) | Mevcut `src/lib/translations.ts` + `src/app/[locale]/...` pattern'i çalışıyor. Migration ~80 sayfa + helper'ları yeniden yazmayı gerektirir. SSG / dinamik route ile uyumsuzluk riski. Tekrar değerlendirme tetikleyici: 3+ locale + dinamik string interpolation ihtiyacı. |
| **react-hook-form + @hookform/resolvers** | ⚠️ Defer | Backend Zod task'ında kurulmadı (kasıtlı). Frontend form refactor task'ı açıldığında yeniden değerlendir. Mevcut elle form state çoğu Buaze form'unda yeterli (4-6 alan). |
| **react-email / mjml** | ❌ Reject | `src/lib/email/` Pulse layout helper'ları çalışıyor (§21). DB-driven copy + placeholder substitution + revision audit zaten var. |
| **NestJS / tRPC migration** | ❌ Reject | Monolitik Next.js App Router pattern'i bilinçli karar. Migration tüm 125+ route + DI pattern + decorator yeniden yazımı demek. |
| **shadcn/ui** | ⚠️ Allowed (pattern restricted) | Yasak değil ama 138 mevcut component elle yazılmış (`bz-*` token'larıyla). Yeni complex UI'da yararlı olabilir; eklenirse styled wrapper'ları Pulse token'larıyla **tamamen override etmek zorunda**. 2026-11: shadcn dashboard görünümü paket eklenmeden `bz-*` sınıflarının panel kapsamlı override'ıyla alındı (§49). |

### 30.5 Tetik olduğunda ek edilebilecekler

| Lib | Tetik koşul |
|---|---|
| `react-hook-form` | Bir form 8+ alana çıktığında veya complex validation chain gerekirse |
| `next-intl` | 3. locale eklenirken (TR + EN dışı) — current pattern 2 locale için uygun, 3+ ölçeklemiyor |
| `@upstash/qstash` | Cron yeterli olmazsa — async job queue ihtiyacı çıkarsa (delay scheduling, retry policy) |
| `pino-pretty` + `pino` | Sentry dışına structured log aggregation gerekirse (Datadog, Loki) |

### 30.6 Yapma

- "Modern stack şu kullanıyor" gerekçesiyle dep ekleme — Buaze stack'i bilinçli ve yeterli.
- Bir feature için dep eklerken aynı PR'da başka bir dep daha eklemek (scope creep).
- "Belki ileride lazım olur" diye kurulum (`react-hook-form` örneği — frontend task'ı açılana kadar bekle).
- shadcn'in default styled wrapper'larını Pulse token'larına geçirmeden kopyala-yapıştır.

---

## 31. Vercel Speed Insights + Analytics — Real-User Web Vitals

`@vercel/speed-insights/next` (Web Vitals) ve `@vercel/analytics/next` (page views) ile gerçek-kullanıcı telemetrisi. Her iki paket `package.json`'da kayıtlı (`@vercel/speed-insights ^2.0.0` + `@vercel/analytics ^2.0.1`); `<SpeedInsights />` ve `<Analytics />` `src/components/root/RootHtml.tsx` body sonunda **birlikte mount'lı** → her kök düzen (`[locale]`, `admin`, `r`, `menu`, `s`, `embed`, `audits`, `dashboard`, `(root)`, §52) bunu kullandığı için tüm panel + marketing + public yüzeyleri kapsar. Yeni layout/route eklerken **ekstra mount koyma** (duplicate beacon).

**Neden ikisi birlikte:** Vercel "Real Experience Score" (RES) hesaplaması Web Vitals + page-view stream'lerinin **birleşik** sample'ından çıkar. Tek başına Speed Insights ile RES "0" görünüp dashboard'da "No data available — make sure you are using the latest @vercel/speed-insights package" uyarısı çıkıyordu (paket zaten v2 latest'tı, gerçek sebep page-view context eksikliğiydi). Analytics eklenince RES hesaplaması için yeterli sample kalitesi sağlanır.

### 31.1 Speed Insights vs Sentry — net rol ayrımı

| Araç | Ne için |
|---|---|
| **Vercel Speed Insights** | Real User Monitoring (RUM): LCP, CLS, INP, FCP, TTFB. Production trafiğinden örneklem alır, Vercel dashboard'unda Web Vitals trend'i gösterir. **Performance / UX odaklıdır.** |
| **Sentry** (§26) | Error monitoring, exception capture, performance tracing, debugging. Stack trace + breadcrumbs + replay (on-error). **Hata / debug odaklıdır.** |

**Speed Insights, Sentry'nin yerine geçmez** ve geçemez:
- Speed Insights yalnız Web Vitals metriklerini ölçer; uncaught exception, API 500, broken UI state hakkında hiçbir şey söylemez.
- Sentry'nin `tracesSampleRate` ile yaptığı transaction tracing daha derin (Prisma query'leri, fetch span'leri, custom span'ler). Speed Insights bunu yapmaz.
- Speed Insights data-point'leri pseudonim, payload yok — hangi user, hangi request, hangi stack kayıtlı değil.

İkisi paralel kalır: Speed Insights "siteyi kullanıcılar nasıl deneyimliyor", Sentry "ne kırılıyor".

### 31.2 Behavior

- **Lokal dev**: SDK no-op çalışır; data göndermez. `npm run dev`'de console temizdir.
- **Vercel Preview + Production**: Vercel platform tarafından otomatik provision edilir; ek env var gerekmez. Preview deployment'lar da metric basar (sayfa hızı regresyonu kullanıcıya çıkmadan yakalanır).
- **Web Analytics proje ayarı (2026-11)**: `qr-code` projesinde Web Analytics **kapalı** — Vercel API sorgusu `web_analytics_not_enabled` döndü. `<Analytics />` bu durumda veri toplamaz; operatör Vercel → proje → Analytics sekmesinden açmalı. Özel olaylar (`track()`) ayrıca Pro plan ister (cron'ların hepsi günlük, proje Hobby planda görünüyor).
- **Bundle**: ~1.5 KB gzip, beacon API kullanır — main thread'i bloklamaz.
- **Privacy**: KVKK/GDPR-friendly. Pseudonim, çerez yok, IP truncate'lenir.

### 31.3 Sample rate (gelecek için)

Şu an default `sampleRate: 1` (her sayfa view kayıt). Aylık trafik artarsa Vercel data point quota'sı dolabilir. O zaman:

```tsx
<SpeedInsights sampleRate={0.5} />  // 50% örneklem
```

veya `0.1` (10%) — büyük ölçekte istatistiksel olarak yeterli, dashboard tutarlılığını korur. Quota sınırına yaklaşmadan değiştirme (Vercel dashboard'da uyarı gelir).

### 31.4 Wired endpoints (yok — passive)

Manuel `track()` çağrısı yok; sadece otomatik Web Vitals + page view beacon'ları. `@vercel/analytics`'ın `track('event_name', { ... })` API'si available — marketing funnel analysis (örn. ROI form submit, plan upgrade click, demo CTA) için ileride wire edilebilir. Şu an passive otomatik tracking yeterli.

### 31.5 Yeni layout / SSG sayfa eklerken

Yeni route `app/` ağacında otomatik kapsanır (kök düzenler `RootHtml` ile tek `<SpeedInsights />` + `<Analytics />` mount eder, alt layout'lar inherit eder; yeni bir kök düzen de `RootHtml` kullanmalı). Ayrı `<SpeedInsights />` veya `<Analytics />` mount **etme** — duplicate beacon gönderir, quota tüketir + sample drift yapar.

### 31.6 Kurulum hunisi (2026-11, veritabanından)

Kayıt → ilk işletme → ilk QR → ilk müşteri puanı hunisi Vercel olayı yerine veritabanından hesaplanır: `src/lib/activation-funnel.ts` (saf, `tests/activation-funnel.test.ts`) + `getActivationFunnel(days)` (`src/lib/admin-bi.ts`). Seçili aralıkta (30/90/365 gün, NPS ile aynı) kaydolan `restaurant_owner`'lar sayılır; QR ve puan adımları owner kurulum listesiyle (§19.5) aynı tanımı kullanır (işletmelerinden birinde en az bir `QrGeneration` / `Feedback`). Adımlar bağımsız sayılır (QR'sız link ile puan gelebilir). Gösterim `/admin/analytics` → İş zekası → "Kurulum hunisi" kartı ve BI CSV'sinin 5. bölümü. Çerez onayı ve reklam engelleyiciden etkilenmez.

---

## 32. Testing

Hafif test infrastructure'ı. Heavy framework yok (Jest/Vitest kurmadı), Node'un built-in test runner'ı yeter.

### 32.1 Mevcut

- **Test runner:** Node 20+ `--test` (built-in). `tsx` ile TS dosyaları doğrudan çalıştırılır.
- **Komut:** `npm test` → `node --import tsx --test tests/**/*.test.ts`
- **Klasör:** `tests/` (repo kökünde, `src/` dışında).
- **Mevcut test:** `tests/oauth.test.ts` — OAuth flow yardımcıları için unit test örneği.

### 32.2 Ne zaman test yaz

**Yap:**
- Pure helper fonksiyonları (`src/lib/format.ts:parsePriceInput`, `src/lib/email/placeholders.ts:substitutePlaceholders`, `src/lib/analytics-heuristics.ts` eşik mantığı) — DB/network'e bağımsız, deterministik.
- Güvenlik kritik logic (token validation, IDOR scoping helper'ları, RBAC).
- Bug fix sonrası regression koruması — fix öncesi failing test, sonrası geçer.

**Yapma:**
- DB'ye gerçek bağlanan integration testi yazma — Vercel preview / production smoke test'i daha pragmatik.
- E2E (Playwright/Cypress) ekleme — şimdilik manuel cihaz testi (§25.6) yeterli.
- Component snapshot testi — UI değişimi sık, drift sonrasında bilgi vermiyor.

### 32.3 Yeni test ekleme

```ts
// tests/foo.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePriceInput } from '../src/lib/format';

test('parsePriceInput tr decimal', () => {
  assert.equal(parsePriceInput('1.234,56'), 1234.56);
});
```

Path: `tests/<konu>.test.ts`. CI (`.github/workflows/ci.yml`) şu an test'i koşmuyor — eklenecekse `npm test` adımı yeterli, ek setup yok.

---

## 33. Scripts Klasörü

Repo kökündeki `scripts/` (+ `prisma/` altındaki seed) — bir kerelik veya periyodik bakım runner'ları. Hiçbiri build/runtime'da otomatik tetiklenmez (build sadece `validate-env.js`'i çağırır).

| Dosya | Komut | Amaç |
|---|---|---|
| `scripts/validate-env.js` | `node scripts/validate-env.js` | Build-time zorunlu env doğrulaması — eksik env varsa exit 1. `npm run build` ilk adımı (§14.1). |
| `scripts/seed-mail-templates.ts` | `DATABASE_URL=... npx tsx scripts/seed-mail-templates.ts` | 44 row mail template upsert (22 template × 2 locale, §21.26). Idempotent. Operator "kod default'larına dön" istediğinde de çalıştırılır. |
| `scripts/seed-legal-documents.ts` | `DATABASE_URL=... npx tsx scripts/seed-legal-documents.ts` | KVKK / Terms / Cookie metinlerini DB'ye seed eder. Idempotent. |
| `scripts/backfill-feedback-reply-source.ts` | `DATABASE_URL=... npx tsx scripts/backfill-feedback-reply-source.ts` | `FeedbackReply.source` NULL satırlarını `'manual'` ile doldurur. Tek seferlik, idempotent (§21.20). |
| `scripts/generate-public-routes.mjs` | derlemede otomatik; yeni sayfa eklenince elle | Site haritasının sayfa listesi (§35.12.3) |
| `scripts/generate-page-facts.mjs` | `node scripts/generate-page-facts.mjs` | Her sayfanın gerçek değişiklik tarihi (git) ve görselleri → `src/lib/seo/page-dates|page-images.generated.json` (§67). Sayfa metni değişince, commit'ten önce |
| `scripts/generate-og-images.mjs` | `node scripts/generate-og-images.mjs http://localhost:3000 [--only=pricing,faq]` | Sayfa başına paylaşım görseli (§67). H1 ya da görsel değişince |
| `scripts/marketing-images/` | README'sine bak | Pazarlama görsellerini Blender'da üretir (§62) |
| `prisma/seed-case-studies.ts` | `DATABASE_URL=... npx tsx prisma/seed-case-studies.ts` | Marketing case-study içeriği seed eder. Idempotent. |

**Yeni script eklerken:**
- TypeScript ise `scripts/` (veya `prisma/` seed ise `prisma/`) altına koy.
- Idempotent yap (upsert tercih, raw INSERT'ten kaçın) — operatör defalarca çağırabilmeli.
- Üst yorumda kullanım komutunu + ne yaptığını yaz.
- Build script'ine ekleme — bu script'ler **manuel runner'dır**, her deploy'da koşmaz.

---

## 34. Cleanup Log — Kasıtlı Silinenler

> **Amaç:** Gelecek AI session'ları silinen şeyleri **yanlışlıkla yeniden inşa etmesin**. Bir feature/dosya silindiyse sebep belgelenir; aynı kullanıcı tekrar isteyene kadar geri eklenmez.

### 34.1 Audit metodu (kanonik)

Yeni ölü kod denetimi yaparken sıra:

1. **3 kategoriye böl** — npm deps, src/ dosyaları, API route'ları + Prisma alanları. Her kategori ayrı agent/pass.
2. **Convention dosyalarını skip** — Next.js auto-load: `page.tsx`, `route.ts`, `layout.tsx`, `loading.tsx`, `error.tsx`, `not-found.tsx`, `template.tsx`, `default.tsx`, `opengraph-image.tsx`, `robots.ts`, `sitemap.ts`, `global-error.tsx`, `middleware.ts`, `instrumentation.ts`, `instrumentation-client.ts`, `sentry.{server,edge}.config.ts`.
3. **3-yöntem doğrulama** — statik import + dynamic import + string-action (form action/fetch URL). Üçü de 0 olmalı.
4. **Barrel pattern uyarısı** — `src/lib/X/index.ts` re-export edip caller `import { Helper } from '@/lib/X'` yaparsa, dosya ismi grep'iyle 0 görünür ama aktif. Barrel'i de tara.
5. **CLAUDE.md çapraz kontrol** — §17, §18, §34.2 "hazırda korunan" listesi.
6. **Build doğrulama** — `npx tsc --noEmit` + `npx next build` post-delete (`Compiled successfully` + N static page üretildi).
7. **Stale comment temizliği** — silinen dosyaya yorum referansı parent'larda güncelle.

### 34.2 Hazırda korunanlar (silinmemeli)

Schema'da/kodda var ama 0 aktif callsite — kasten korundu:

| Şey | Sebep |
|---|---|
| `CareerApplication` Prisma modeli | careers/page.tsx form aktive olursa migration gerekmez |
| `AutomationRule` model + `/api/automations/*` route'ları | UI yok, planlı feature |
| `GoogleIntegration` model | OAuth flow setup var, tam bağlantı gelecek |
| `NotificationPreference` model | Schema'da, kod minimal |
| Billing field'ları (`billingAddress`, `taxNumber`, `discountActive`, `discountType`) | PayNKolay ödemesi + admin manual override (§44) tüketiyor |
| `src/lib/api/validate.ts` (`validateBody` Zod helper) | §28 kanonik öneri, yeni high-risk route'lar için |
| 2FA + Sessions backend (`/api/account/2fa/*`, `/api/account/sessions`) | UI silinmiş, magic-code 2FA için backend kalmış |

**Yapma:**
- Geri eklemek için "olabilir gerekir" yetmez — kullanıcı **açık talep** etmeli (§7 scope disiplini)
- `git log --all --diff-filter=D --name-only -- '*FileName*'` ile silme gerekçesini oku, sonra karar ver
- `validate.ts` helper'ını silme — §28 kanonik öneri, gelecek route'lar için bekliyor

### 34.3 False-positive kayıt (silmeden önce dikkat)

`grep -rln "FileName" | wc -l` 0 görünce hemen "orphan" deme:

| Pattern | Yanıltıcı görünüm | Gerçek kullanım |
|---|---|---|
| Barrel re-export | `src/lib/X/index.ts` export, callsite `import { Helper } from '@/lib/X'` | Aktif (3-yöntem doğrulama gerekli) |
| Email template registration | `src/lib/email.ts` `from './email/templates'` barrel | Aktif (24 template `templates/index.ts` üzerinden) |
| Legal template registration | `LEGAL_TEMPLATE_DEFAULTS` from `@/lib/legal/templates` barrel | Aktif (14 template) |
| Cron routes | Frontend `fetch` ref yok | Vercel scheduler tetikliyor (`vercel.json`) |
| Convention dosyaları | Hiç import edilmez | Next.js auto-load (yukarıdaki liste) |
| Comments "git'te korundu" | Stale yorum | Kanıt sayma; gerçek import'a bak |

### 34.4 Kanonik kararlar (tekrarlayan sweep'lerin özü)

Tarihsel her sweep'in özelinde aynı operasyonel kararlar verildi — yeni perf/cleanup pass'i yaparken bunlardan başla:

- **Performance**: `Promise.all` batching, composite index (filter shape match), image `decoding="async"` + below-fold `loading="lazy"`, Recharts AreaChart >14 gün range, Lucide `optimizePackageImports` next.config
- **Lighthouse skip list** (kullanıcı tetiği olmadan dokunma): legacy JS polyfills (browserslist modern target — Lighthouse `nomodule` fetch ediyor), GTM/Yandex tracking (business decision — conversion impact), forced reflow (minified chunk, sourcemap yok), JS execution time (Pulse §11 + Tailwind v4 + Radix kompleksitesi). **Çözüldü (2026-06-03, SEO PR)**: `force-dynamic` root layout kaldırıldı — root layout'tan `export const dynamic = 'force-dynamic'` + `cookies()` read (cookie-banner locale; CookieConsentBanner zaten client-side detect ediyordu §38.110) silindi → `[locale]/*` marketing tree artık ISR'den (`revalidate=3600`) gerçekten faydalanıyor (Vercel CDN edge → crawl budget + CWV kazanımı). Dashboard self-declares force-dynamic; admin layout `cookies()` okur (otomatik dynamic); root `/` page accept-language redirect (dynamic). Ayrıca NAP geo coords Ataşehir→Maslak (address ile parity, §19.1.2) + llms.txt freshness stamp.
- **Cache headers** (§19.3 + §40.6): static asset `public, max-age=31536000, immutable`; owner-scoped `private, s-maxage=N` (15s inbox / 30s KPI / 60s billing); public read `public, s-maxage=60, stale-while-revalidate=300`; mutation no-store
- **Security zero-risk**: X-Permitted-Cross-Domain-Policies + X-Robots-Tag /api+/admin+/r + JSON-LD `jsonLdString()` helper (§37.6) + PII redaction console.error (§37.7) + Permissions-Policy expansion
- **Tracking pixel minimization**: 3rd party `preconnect` (not just dns-prefetch — TLS pre-warm), Sentry release tagging (`NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA`)
- **A11y**: WAI-ARIA 1.2 — non-interactive element + `aria-label` zorunlu `role="img"` (StarRow, LiveReviewTicker, hero rating chips)
- **Auth flow**: bağımsız ön-tetikler `Promise.all` ile paralelize (reCAPTCHA + rate-limit + findUnique). bcrypt sequential kalır (`passwordHash` dependency). OWASP 2024 cost=12.

### 34.5 Historical cleanup timeline (compact)

Detaylı bağlam için `git log` + PR referansı. Bu tablo sadece "neyin silindiği" envanteri.

| Tarih | PR | Scope özet |
|---|---|---|
| 2026-04-30 | #256 | Major orphan sweep — `jsonwebtoken` dep + 14 component (3 root legacy + 2FA UI cards + 8 marketing eski eskiz) + 2 API route (`/api/careers/apply`, `/api/case-studies`) + `zIndex.ts` util + 508KB hero png + 2.1MB public/uploads tasarım dosyaları |
| 2026-05-01 | — | Owner dashboard ana sayfa konsolidasyonu — 4 component (`RestaurantAnalyticsPanel`, `StatsCards`, `DayDistributionChart`, `GoogleConversionPanel`) + 30d window query'ler kaldırıldı; 27→13 Promise.all query |
| 2026-05-01 | — | Slack notification surface removal — webhook field + 4 katman (UI + API + helper + feedback fan-out) |
| 2026-05-01 | — | Analytics chart fix — 90/30g BarChart→Recharts AreaChart; AI sentiment themes (`extract-themes` cache); hour-bazlı dağılım, response time, aspect breakdown |
| 2026-05-01 | — | QR scan tracking — `QrScan` model + `/api/qr-scan` (feedback proxy yerine gerçek conversion funnel) |
| 2026-05-01 | — | Embeddable public review widget — `EmbedView` model + `/embed/[slug]` + `buaze-embed.js` (1-satır iframe + Powered by Buaze footer) |
| 2026-05-01 | #293, #297 | Perf: `/api/feedback/stats` 7-day trend loop → Promise.all; `Feedback` 3 composite index (rating + platform + branch) |
| 2026-05-02 | — | Lighthouse audit: ARIA `role="img"` fix (5 yer); legacy JS + GTM/Yandex + forced reflow skip (operatör tetiği bekliyor) |
| 2026-05-02 | #343 | Hero LCP defer — typing animation 700→2400ms startDelay; subtitle `clamp()`→Tailwind responsive; lucide `optimizePackageImports` |
| 2026-05-02 | — | PageSpeed pass #2: static asset `max-age=31536000, immutable`; 3rd party `preconnect` (TLS pre-warm) |
| 2026-05-02 | — | 3 zero-risk security bundle: X-Permitted-Cross-Domain-Policies + `/api/health` uptime probe + robots `crawlDelay: 2` AI bot; X-Robots-Tag `/api`+`/admin`+`/r`; OG metadata + Apple PWA + Sentry release `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` |
| 2026-05-02 | — | Image attribute sweep — 18 raw `<img>` → `loading="lazy" decoding="async"` (below-fold) veya sadece `decoding="async"` (LCP candidate hero/menu logo) |
| 2026-05-02 | — | Auth flow paralelize — login + Google sign-in 4-tetik `Promise.all` (reCAPTCHA + rate-limit IP/email + findUnique). bcrypt sequential intact. |
| 2026-12-28 | §38.319 | Google bölümü: `google-reviews/ReputationHealthCard` (ikinci sağlık kartı), profil sayfasındaki yorum gelen kutusu, `/r` yükleniyor ekranı (`ReviewLoader`), hazır denetim şablonunun tek tıkla yayını. Geri eklenmez. |
| 2026-12-24 | §38.317 | Owner paneli ikinci tur: `OnboardingNudge`, `AIInsightBanner`, `HomeBreakdowns` (üç kart `analytics/BreakdownCards`'a taşındı), ana sayfadaki döküm kartları ve lime deneme kutusu; fiyatlarda Genel paket kartı ve modül seçim çipleri. Geri eklenmez. |
| 2026-12-22 | §38.310 | Owner paneli yenilemesi: `PanoHeroCard`, `PendingTasks`, `ChannelDistribution(Mini)`, `HeatmapDayHour`, `MainTrendChart`, `TrendChartCanvas`, `SentimentDonut`, `trend-series`, `analytics-platform-trend` (+ test), `QrPerformanceCard`, `CreateQRWizard`, `QrGridSkeleton`, `templates/registry`, `PlatformLinkRow`, `PlatformBusinessContext`, `WhatsAppReviewWizard`, `AccountOverviewCard`, `SentimentSparkbar`, tam ekran mobil çekmece (`pn-drawer`) ve cam alt çubuk (`pn-bottomnav`), `GET /api/customers`, `GET /api/user/overview`. Geri eklenmez. |
| 2026-11-26 | §38.270 | "Ritim" pazarlama tasarımı: `MobileBottomNav`, `heroes/HeroStage`, `heroes/hero-helpers` (+ `tests/hero-helpers.test.ts`), `three/FooterPulseHorizon`, `home/SectionHeader`. Geri eklenmez; yeni pazarlama bileşeni `ritim/` sınıflarıyla yazılır (§62). |
| 2026-11-29 | §38.282 | Ölü kod: `src/proxy.ts` (Next 15 okumuyor, `middleware.ts` asıl), `src/lib/anim/*` (+2 test), `src/lib/scaffolding.ts` (`buildReplyTemplate` artık doğrudan `@/lib/reply-template`), `analytics-weekly-trend.ts` (+test), `PulseRangeToggle`, `ComparisonLayout`, `RtVTabs`, `/api/help/articles` (çağıran yok), kökteki boş `0` dosyası, ~55 hiç kullanılmayan export, ritim.css'te ~170 satır paket sınıfı, globals.css'te `accordion-body`, `bz-btn-warn`, `bz-elev-2`, `bz-row-flash`, `bz-touch-target`, `pulse-card-hover`, `pl/pr-safe`. Geri eklenmez. |
| 2026-12-22 | §38.309 | Pazarlama tasarımı yenilendi: `commercial/{PageHero,SectionHeader,CtaBand,PlatformChips}` + `styles.ts`, `FaqAccordion`, `authorInitials`, `Scribble`, `rt-eyebrow`, `rt-script`, `rt-badge*`, `rt-sheet`, `rt-split-hero`, gradyan ve gölge değişkenleri (40 kullanılmayan `--rt-*`), globals.css'teki `.pulse-blog-*` kuralları (admin önizlemesi `src/components/admin/blog-preview.css`'e taşındı), `public/apple-touch-icon.svg`, 45 Unsplash fotoğrafı (`public/images/site/`). Geri eklenmez; yeni pazarlama bloğu `ritim/blocks.tsx` ile yazılır (§62). |
| 2026-11-20 | §38.260 | Eski menü oluşturucu bileşenleri (Menu Studio ile değiştirildi): `_components/BulkAddModal`, `CategoryMenu`, `CategoryModal`, `CategoryNav`, `ItemEditorModal`, `ItemList`, `MenuDesignModal` (kaydet-tıklayınca görünüm; yerine yerel taslak + Uygula), `MenuItemRow`, `MenuLivePreview`, `MenuSetupWizard`, `MenuShareModal`, `MenuStatusBar`, `SortableCategoryRow`, `SwitchRow`, `menu-copy.ts` (`buildMenuCopy`; yerine `menu-i18n.ts`), `useMenuBuilder.ts` (yerine `data/*`); `menu-ui.ts` `MENU_INPUT_CLASS`, `MENU_LABEL_CLASS`, `copyText`. Geri eklenmez; yeni menü yüzeyi §12.1 klasör yapısına girer. |
| 2026-11-14 | §38.254 | Pazarlama sitesi yeniden yazımı: `src/components/animations/` (tümü), `HomeHero`, `HomeIndustryTabs`, `MarqueeRow`, `StickyCtaBar`, `WatchDemoButton`, `FooterLiveTicker`, `PulseIllustrations`, `PricingFaq`, hero varyantları, `/blog/google-2026`, 13 yardım makalesi + api-webhook kategorisi (308 yönlendirmeli), `framer-motion` paketi, 30 kullanılmayan çeviri anahtarı (google_compliance_*, siteDescription), ölü CSS (marquee, faq/scb/bzEchoSweep keyframe'leri, brand-ink/paper token'ları). Geri eklemek için kullanıcı talebi gerekir. |
| 2026-10-09 | §38.241 | Müşteri kampanya maili özelliği tamamen kaldırıldı — owner `/dashboard/campaigns` + admin `/admin/campaign-approvals` + `/admin/customer-campaign-templates` + `/admin/notifications` (yalnız kampanya olaylarını taşıyordu) + tüm `/api/customer-campaigns/*`, `/api/admin/campaigns/*`, `/api/admin/customer-campaign-templates/*`, `/api/admin/notifications/*` + 3 mail template + sender + ops alert + `admin-notifications.ts` + `legal/iys.ts` + `/features/campaigns` pazarlama sayfası + `campaignsEnabled` şalteri + rbac `campaigns` kaynağı. **Korunan**: `/api/customers/unsubscribe` (gönderilmiş maillerdeki link, KVKK/ETK) + `customer-unsubscribe-token.ts`; Prisma modelleri/kolonları (veri kaybı yok, DEPRECATED yorumlu); `/admin/campaigns` (QR baskı kampanyası, mail değil); bülten (`/admin/newsletters/campaigns`). Geri eklemek için kullanıcı açık talebi gerekir. |
| 2026-05-12 | (this PR) | Dead code + dead .md sweep — `src/lib/sentiment.ts` (orphan word cloud helper) + `src/lib/buaze/use-in-view.ts` (barrel-only, 0 consumer) + 3 .md dosya (`design.md` 1220 satır 8-phase complete; `performance_report.md` 1189 satır superseded; `docs/RESTAURANT_GUIDE_TR.md` 52 satır help center §22 supersedes); CLAUDE.md §34 compact (880→~200 satır) + §41 future-session note-taking discipline |

---

## 35. SEO Discovery & Structured Data

`src/app/sitemap.ts` + `robots.ts` + `public/llms.txt` + `public/.well-known/security.txt` + `src/app/[locale]/blog/rss.xml/route.ts` — discovery + structured data infrastructure'ı. Yeni public sayfa eklerken aşağıdaki kuralları takip et.

### 35.1 Sitemap auto-discovery

`src/lib/seo/route-discovery.ts` modül-load'da `fs.readdirSync` ile `src/app/[locale]/` ağacını yürür. `page.tsx` içeren her dizin TR + EN URL olarak emit edilir. **Yeni marketing sayfası eklendiğinde sitemap kod edit gerektirmez** — auto-discover olur.

**Skip listesi (sabit, küçük):**
- `EXCLUDE_DIRS`: `auth`, `dashboard`, `onboarding`, `accept-invite`
- `REDIRECT_ALIASES`: 8 yol (solutions/{otel,klinik,hukuk,hotel,clinic,legal,perakende,spa})
- Dynamic segments: `[slug]`, `[id]` ile başlayan dizinler — sitemap.ts'de explicit Prisma/static fetch ile beslenir

**Yap:**
- Yeni marketing sayfası ekle → otomatik sitemap'e girer, hiçbir şey yapma.
- Yeni redirect alias ekledin (örn. `solutions/yenialias` → canonical) → `REDIRECT_ALIASES` set'ine ekle (yoksa duplicate URL sitemap'e girer).
- Yeni dynamic segment ekledin (örn. `events/[slug]`) → sitemap.ts'de Prisma query bloğu ekle, route-discovery zaten `[` ile filtreliyor.
- Özel priority/changefreq isteniyorsa `src/lib/seo/route-overrides.ts`'e entry ekle. Default heuristic: `solutions/*` 0.9, hukuki TR 0.5/yearly, diğerleri 0.7/monthly.

**URL dedup**: sitemap.ts sonunda `Set<string>` ile aynı URL ikinci kez emit edilmez. `blog/google-2026` ve `case-study/pizza-locale` gibi static slug page'ler hem walker hem DB query'sinden geliyor olabilir — dedup bunu güvene alır.

### 35.2 robots.ts

İki kural bloğu:
1. **`userAgent: '*'`** — tüm bot'lar; `/admin/`, `/api/`, `/r/`, dashboard, auth, onboarding, accept-invite disallow
2. **AI bot'ları** (GPTBot, Anthropic-ai, Google-Extended, vb.) — marketing'i okumalarına izin ver, auth + onboarding hariç

Yeni auth-y path eklediysen disallow'a ekle (örn. `/tr/yeni-auth-flow`).

### 35.3 llms.txt ve diğer yapay zekâ yüzeyleri

`/llms.txt` koddan üretilir (`src/app/llms.txt/route.ts`, `src/lib/seo/llms-txt.ts`; fiyatlar veritabanından, saatlik + paket kaydında yenilenir). Tam metin sürümü, Markdown kopyaları, sözlük ve kuralları §67'de. Yeni sayfa ya da özellik eklenince `llms-txt.ts`'teki bağlantı listesini güncelle.

### 35.4 RSS feed

`/tr/blog/rss.xml` ve `/en/blog/rss.xml` — `src/app/[locale]/blog/rss.xml/route.ts` Next.js route handler. RSS 2.0 XML, no dep (mevcut `escapeHtml` reuse), 50 post limit, `Cache-Control: public, s-maxage=3600, stale-while-revalidate=7200`.

**Yap:** Blog post field'ı eklediysen ve RSS'te göstermek istiyorsan `<item>` template'ine `<author>` veya `<category>` gibi alan ekle. **Yapma**: RSS'e tüm content göm — sadece description (excerpt). Tam content için Atom + content:encoded gerekir, scope creep.

### 35.5 security.txt — RFC 9116

`public/.well-known/security.txt`. Contact: `info@buaze.com`, expires: **2027-05-01**. **Yıllık yenileme zorunlu** — outdated security.txt scanner'lar tarafından "unmaintained" sayılır.

**Yap:** 2027-04 civarında dosyayı düzenle, `Expires` 1 yıl ileri (2028-05-01) yap. Takvim hatırlatması.

### 35.6 Yapılandırılmış veri (2026-12-22, güncel)

Her pazarlama sayfası tek bir `@graph` basar; düğümler sayfada görünen dizilerden üretilir, elle ikinci kez yazılmaz.

- **Kurucular**: `src/lib/seo/page.ts` (`buildPageGraph`, `breadcrumbNode`, `faqNode`, `howToNode`, `itemListNode`, `pageUrl`, `pageDate`), özellik sayfaları `feature-schema.ts`, sektörler `src/lib/solution-schema.ts`, hukuki metinler `legal-route.tsx`.
- **WebPage**: ad, açıklama, `inLanguage`, `dateModified` (gerçek değişiklik tarihi, `page-dates.generated.json`), `primaryImageOfPage`, `isPartOf` / `about` yalnız `@id` ile kök Organization ve WebSite'a bağlanır, `speakable` (H1 + giriş ya da kısa cevap).
- **Sayfaya göre**: ana sayfa Service + FAQPage; özellik Service + HowTo (görünür adımlar) + FAQPage; sektör Service + FAQPage; Nasıl çalışır HowTo; blog BlogPosting; yardım Article / CollectionPage; sözlük DefinedTermSet; liste sayfaları ItemList; fiyat Offer (`unitText`, işletme başına).
- Basım: `jsonLdString()` (§37.6).

**Yapma**: SoftwareApplication, AggregateRating, Review (gerçek puan verisi yok); görünmeyen adım için HowTo; `dateModified`'ı derleme anıyla doldurma.

### 35.7 Dokunulmayan / out-of-scope

- **Google Search Console verification meta tag** — `<meta name="google-site-verification" content="..." />` ihtiyacı çıktığında `[locale]/layout.tsx` `generateMetadata`'a eklenecek (kullanıcı API key sağlamalı)
- **IndexNow (2026-12, kanonik)** — Bing, Yandex, Seznam, Naver için. Anahtar dosyası `public/2ae8a1b02440201822892f103d0b36e2.txt` (herkese açık olması gerekir). `.github/workflows/deploy-verify.yml` canlıya çıkış doğrulanınca ana sayfa + fiyat sayfası + site haritasında son 3 günde `lastmod`'u olan adresleri gönderir; elle çalıştırmada `indexnow_all` tüm site haritasını gönderir. Adım deploy kontrolünü asla düşürmez. Google IndexNow kullanmaz, site haritasını okur. Anahtarı değiştirirsen dosyayı ve iş akışındaki `INDEXNOW_KEY`'i birlikte değiştir.
- **Native app site associations** (`apple-app-site-association`, `assetlinks.json`) — native app yok (CLAUDE.md §25)

### 35.8 Müşteri ölçeği iletişim disiplini (2026-05 audit)

About sayfası (`src/app/[locale]/about/page.tsx`) "numbers" bölümü kasıtlı olarak **niteliksel + doğrulanabilir** claim'ler taşır: `2026 / 8+ entegrasyon / TR + EN / 5 dk kurulum`. Sayısal müşteri/yorum istatistikleri (örn. "X+ işletme", "Y reviews/month", "Z countries") **kullanılmaz** — kohort baseline + attribution + window olmadan agresif sayı Google "misleading business claims" sınıfına girer.

**Yapma:**
- Marketing surface'lerinde "2.400+ işletme", "340K+ aylık yorum", "28 ülke", "4.9/5 müşteri puanı" gibi doğrulanamayan agresif iddialar
- Gerçek ölçeği (10-50 restoran sınıfı, CLAUDE.md §19.4.4) marketing'de **birebir paylaşma** — yetersiz görünür, conversion kaybı
- Fictitious customer stories'a metric eklemek ("+184% organic" vb.) kohort context disclosure olmadan

**Yap:**
- Niteliksel + doğrulanabilir iddialar: kuruluş yılı, entegrasyon sayısı, aktif lokal/dil, tipik kurulum süresi, KVKK uyumluluk durumu, sahte yorum politikası ("0 fake")
- Gerçek müşteri kohortunu büyüme halinde anonim ama özelleştirilmiş case study'ye dönüştürme (kullanıcı izniyle)
- Sayı vermek gerekirse **attribution + window**: "Buaze müşteri kohortu, 90 gün ortalama"

### 35.9 ROI hesaplayıcı (2026-11 modeli)

/roi yalnız **zaman tasarrufu tahmini** yapar: `src/lib/roi/roi-model.ts` (`normalizeRoiInputs`, `computeRoi`) — aylık müşteri × puan oranı × yanıt payı × (elle yazma − Pulse AI taslağıyla) dakika × saatlik maliyet; seçilen planın aylık fiyatıyla (DB, `getActivePlans` + `src/lib/roi/roi-plans.ts`; Türkçe sayfada TL `tryPrices.monthly`, İngilizcede USD) karşılaştırılır; saatlik maliyet ve tüm tutarlar da Türkçede TL (`roiCurrency`, `formatRoiMoney`). Sunucu plan adını ve fiyatını istekten değil veritabanından alır. Puan artışı, gelir, "filtrelenen yorum", kohort, 12 aylık projeksiyon ve ROI çarpanı yoktur; her çıktı "tahmini" etiketlidir.

- `/api/roi/save` tahmini sunucuda girdilerden yeniden hesaplar (istemcinin sonucuna güvenmez); iki e-posta `after()` ile gönderilir (fonksiyon donunca kesilmesin).
- `generate-insight.ts`: OpenAI yanıtı `BANNED_CLAIMS` ile eşleşirse (filtre, sızma, garanti, kat, kohort, "araştırmaya göre") atılır, `buildRoiTemplateInsight` kullanılır. `leverageKey` kaldırıldı.
- `RoiPdf` iki sayfa, otomatik heceleme kapalı; fontlar gönderimde cdn.jsdelivr.net'ten iner, ulaşılamazsa ek düşer, e-posta yine gider.
- ROI e-posta anahtarları korunur; `netGainEyebrow` artık zaman tasarrufu kartı, `calibrationFooter` tahmin uyarısı. Varsayılanlar `mail-template-defaults.ts`'te şablonla aynı; canlı DB satırı eski metni taşıyorsa admin "Varsayılana dön".
- `revalidatePricing()` /pricing ile birlikte /roi'yi de yeniler.
- **Yapma**: akışı "düşük puanları Google'dan uzak tutar" diye anlatma; tercih oranı (%85 vb.) ya da kohort rakamı yazma.

### 35.10 Bilinçli olarak ertelenen audit bulguları (kullanıcı kararı bekleyen)

Site-wide audit (2026-05) aşağıdaki bulguları işaret etti — fix gerekli ama **marketing pozisyon kararı** olduğu için kullanıcı talebi olmadan dokunulmadı. Stage 94 §38.174 SEO sweep tablonun bir bölümünü kapattı (✅ işaretli satırlar).

| Bulgu | Yer | Karar tetiği / Durum |
|---|---|---|
| `LiveReviewTicker` 4 hardcoded fake testimonial (M.D., A.K., J.A., S.B.) | `src/components/marketing/LiveReviewTicker.tsx` | Component artık `LiveTicker` (generic) ile değiştirildi (Stage 67 §38.148); fake testimonial varyantı reintroduce edilirse kullanıcı UX kararı |
| `SocialProofToast` "Hotel Nora 284 review/month" fake activity feed | `src/components/marketing/SocialProofToast.tsx` | ✅ **KAPATILDI** — Stage 86 §38.166 component removal |
| `customer-stories.ts` 6 fictitious case study (Ark Bistro, Hotel Nora, Derma+, Kahve Dükkan, Law&Co, Spa Ren) Unsplash fotoğraflarla | `src/lib/customer-stories.ts` | ✅ **KAPATILDI** — Stage 94 §38.174 sitemap + ItemList + Article JSON-LD removal; pages remain functional for direct visitors; route-discovery EXCLUDE_DIRS now lists `customer-stories`. Replace with real stories (§19.4.4) before re-indexing |
| Sektör pages metric'leri (+312%, +184%, +62%, +148%, vb.) cohort baseline disclosure'ı zayıf | `src/app/[locale]/solutions/*/page.tsx` (15 sektör) | ✅ **KAPATILDI** — Stage 166 §38.248: rakam kutuları doğrulanabilir ürün gerçekleriyle değiştirildi (10 platform, 14 gün deneme, KVKK, 3 ton Pulse AI, TR + EN); kohort dipnotu kaldırıldı (artık iddia yok) |
| Title length: Contact (16 char) / Solutions (41-44 char) / Pricing (45-48) — `<30` weak signal | İlgili sayfa `generateMetadata` | ✅ **KISMEN KAPATILDI** — Stage 94 §38.174: Contact 16→55, Press 18→58, Careers 15→47, Integrations 22→58, Help 22→52, Case-study 24→53, vs/spreadsheet TR 67→56. Solutions sector titles (41-44) bilinçli kabul (zaten Google range içinde) |
| OG image eksik: Features (fix sonrası), Solutions, Contact, Pricing | İlgili sayfa metadata | ✅ **KAPATILDI** — Stage 94 §38.174 Contact + Pricing + FAQ + Features + features/pulse-ai için `/opengraph-image` root handler wired; analytics-reports + review-management + about hardcoded URL drift'i temizlendi |
| `LiveReviewTicker` + `SocialProofToast` mount call-site doğrulama | Marketing layout / homepage | ✅ **KAPATILDI** — SocialProofToast removed (Stage 86), LiveReviewTicker → LiveTicker generic (Stage 67) |
| `SoftwareApplication` JSON-LD hardcoded TRY 500 price | `src/app/[locale]/layout.tsx` | ✅ **KAPATILDI** — Stage 94 §38.174 `offers` field removed (drift from actual plan DB Pro 1499 / Growth 899 / Starter 499); schema valid without offers, rich result skips price until DB-driven plan injection |

**2026-11 (Stage 172)**: tablodaki kalan maddeler kapandı — LiveTicker ve diğer uydurma canlı akış/alıntı bileşenleri silindi, tüm pazarlama metni §51 kurallarıyla yeniden yazıldı.

**Yapma:** Audit raporu gördüğünde toplu olarak hepsini fixleme — yukarıdaki listede `marketing pozisyon kararı` etiketli olanlar **kullanıcı talebi** gerektirir. Sadece deterministik teknik defect'leri (canonical drift, BCP 47 format, robots.txt host protocol vs.) açık talep olmadan da fix edilir.

### 35.11 SEO içerik pass (2026-06-03, PR #744)

"Site Google'da görünmüyor" raporu sonrası 2 aşamalı SEO PR. **Faz 1 (infra)**: root layout `force-dynamic` + `cookies()` kaldırıldı → `[locale]/*` marketing ISR (`revalidate=3600`) gerçekten devreye girdi (CDN edge, §38.A canary kapandı); NAP geo coords Ataşehir→Maslak parity (§19.1.2). **Faz 2 (content)**, kullanıcı kararıyla:
- **H1 keyword override (§39.3 audit trail)**: kullanıcı marka-slogan H1'lerini SEO için keyword-odaklı yapmayı seçti (Pulse §11 voice override). Hero `HeroCinematic` H1 "Her yorum bir nabız" → "Google yorumlarını QR ile yönet"; `HeroParallax` → "Online itibarını QR ile yönet"; FAQ H1 "Cevaplar" → "Yorum yönetimi SSS"; Blog H1 "İtibar kütüphanesi" → "Yorum yönetimi blogu". Hero animasyon koreografisi etkilenmedi (sadece COPY title metni). `HeroStarClimb` (animated counter yapısı, prod'da render edilmiyor — default cinematic) dokunulmadı.
- **TR blog slug migration**: 4 TR yazı İngilizce slug taşıyordu → Türkçe slug'a çevrildi (DB UPDATE, prod) + `next.config.ts`'e `/tr/`-scoped 301 redirect (link equity korunur; EN postlar `/en/` slug'ını korur).
- **3 pillar TR blog yazısı** (DB-live + `scripts/seed-blog-pillar-posts.ts` idempotent runner, §33): `qr-kod-ile-musteri-geri-bildirimi-toplama-rehberi` / `online-itibar-yonetimi-nedir` / `cok-platformlu-yorum-yonetimi` — 3 ayrı keyword kümesi (QR feedback / itibar yönetimi / çok-platform), cannibalization yok, internal linking + §19.1.1 + §35.8 + §35.9 uyumlu (review-gating wording yok, fake metric yok, customer agency framing). Blog meta TR 170→<160 char + "haftalık" yanlış vaadi kaldırıldı.

**Operatör follow-up (kod dışı, asıl kaldıraç)**: site küçük/yeni domain (6 restoran) + sığ blog otoritesi düşük; Google görünürlüğü rekabetçi nişte aylar alır. Sürekli/derin TR içerik üretimi + backlink + GSC'den sitemap re-submit + URL Inspection "Request Indexing" gerekir. Teknik SEO + on-page artık sağlam.

---

### 35.12 Canonical host = www (kanonik, 2026-09)

**Tek source-of-truth**: `src/lib/site.ts` → `SITE_URL` (env `NEXT_PUBLIC_SITE_URL`,
default `https://www.buaze.com`) + `SITE_HOST` (robots `Host:` için).

**Kural**: Buaze public yüzeyi **www** host'unda servis edilir; apex
(`buaze.com`) hosting katmanında www'ye 301 atar. Yayımladığımız her
`canonical`, `hreflang` alternate, sitemap satırı, JSON-LD `url` ve
`openGraph.url` **www** olmak zorunda.

**Neden**: Apex'i canonical ilan ederken apex'in www'ye 301 atması bir
**canonical döngüsü**dür — Googlebot www'yi çeker (200), HTML apex'i
canonical gösterir, apex tekrar www'ye döner. Google çelişkiyi çözemez ve
sayfayı indeksten düşürür. 2026-09 GSC tablosu bunun sonucuydu: 53 sayfa
indekste, **119** "doğru canonical'a sahip alternatif sayfa" + **24**
"kullanıcı canonical'ı olmadan kopya" = 143 sayfa indekslenmemiş.

**Yapma**:
- Yeni metadata / JSON-LD / sitemap satırında `https://buaze.com` (apex)
  hardcode etme — `SITE_URL` import et. Apex string'i repoda kalmamalı
  (`grep -rn "https://buaze\.com" src/ public/ scripts/` → 0 olmalı).
- Bir sayfada `metadataBase` varken canonical'ı yine mutlak URL yazma;
  `canonical: \`/${locale}\`` relative yeter (metadataBase www'yi ekler).
- `hreflang` `x-default`'u locale başına farklı yazma — **tüm sayfalarda
  `/tr`** (TR primary, CLAUDE.md §22.9). Locale layout eskiden `/en`
  gösteriyordu, diğer sayfalar `/tr` — drift kapatıldı.
- Sayfa `title`'ına marka ön eki koyma. `titleTemplate` zaten `%s | Buaze`
  ekliyor; "Buaze | X" yazmak SERP'te "Buaze | X | Buaze" üretir.

**Yap**:
- Yeni public route eklerken `alternates.canonical` + `languages` (tr/en/
  x-default) ver. Redirect alias route'ları (`solutions/otel` → `hotels`)
  ve `robots: { index: false }` sayfaları (help/search) canonical
  gerektirmez — sadece bu ikisi muaf.
- robots-disallowed endpoint'e `<a href>` verirken `rel="nofollow"` ekle
  (`/api/checkout` paterni) — aksi halde Googlebot linki keşfedip
  "Robots.txt ile engellendi" raporu üretir.
- `WebSite.potentialAction` SearchAction target'ı **gerçekten `?q=` işleyen**
  bir sayfayı göstermeli. Eskiden `/blog?q=` gösteriyordu ama blog yalnız
  `?cat=` okuyor → Googlebot literal `?q={search_term_string}` URL'ini
  taradı. Şimdi `/help/search?q=` (noindex) + robots `Disallow: /*?q=`.

**Deploy sonrası doğrulama** (operatör, GSC):
1. URL Denetimi → `https://www.buaze.com/tr/pricing` → CANLI URL'Yİ TEST ET
   → "beyan edilen standart URL" **www** olmalı. Değilse deploy yayılmamıştır.
2. `robots.txt` → `Sitemap:` + `Host:` www mi?
3. Site Haritaları → `/sitemap.xml` sil + yeniden gönder.
4. "Doğru standart etikete sahip alternatif sayfa" / "kopya" / "404"
   satırlarında **DÜZELTMEYİ DOĞRULA**.
5. GSC'ye **Alan adı (Domain) mülkü** ekle (`buaze.com`, DNS TXT) — www +
   apex tek raporda görünsün, bu karışıklık bir daha gizlenmesin.

Beklenen: ilk hareket 7–14 gün, 143 sayfanın büyük kısmı 3–6 hafta.

**Layout'larda sayfaya özgü metadata yok (§38.245)**: kök ve locale layout'ları
yalnız site geneli varsayılanları verir (metadataBase, titleTemplate, siteName,
varsayılan OG görseli, twitter `card`). Canonical, hreflang, og:url, twitter
başlık/açıklama layout'ta olursa bunları vermeyen her rotaya miras kalır (eskiden
`/menu`, `/r`, `/s` anasayfayı canonical gösteriyordu).

#### 35.12.1 RSC `key` sızıntısı — URL + label birleşen 404'ler

GSC 9 adet `/en/pricingPricing`, `/tr/contactİletişim`, `/en/solutions/hotelsHotel`
tarzı 404 raporladı. Kaynak: `MarketingFooter.tsx` React `key`'i
`key={item.href + item.label}` ile kuruyordu. Footer bir Server Component
olduğu için Next.js bu `key`'i **RSC Flight payload**'una serialize eder ve
payload `self.__next_f.push([...])` olarak HTML'e gömülür; Googlebot inline
script içindeki `/…` ile başlayan string'i URL sanıp kuyruğa alır.

**Yapma**: React `key`'inde URL-şekilli bir alanı başka bir alanla
birleştirme (`key={item.href + item.label}`). Server Component'te `key`
kullanıcıya HTML olarak gider.
**Yap**: `key={item.href}` — zaten benzersiz. Aynı şey `key={\`${slug}-${name}\`}`
gibi slug birleşimleri için de geçerli.

#### 35.12.3 Statik üretim, `<head>` metadata ve sitemap (kanonik, 2026-11)

2026-11 denetiminde "site Google'da çıkmıyor" şikâyetinin üç teknik kök nedeni bulundu:

1. **Kök `src/app/not-found.tsx` `headers()` okuyordu** (2026-05-25'ten beri; 2026-11'den beri kök not-found yerine `global-not-found.tsx` + bölüm `not-found.tsx` dosyaları var, kural aynı, §52). Next.js kök 404 bileşenini HER sayfanın ağacında render eder; tek bir dinamik API çağrısı tüm `[locale]/*` pazarlama sayfalarını istek başı render'a çevirdi (prerender manifest'inde yalnız robots + sitemap vardı; canlıda `cache-control: private, no-store`). **Kural**: `not-found.tsx`, `layout.tsx` ve her sayfada render edilen bileşenler `headers()/cookies()/searchParams` OKUMAZ; dil gerekiyorsa istemcide `usePathname()` (`NotFoundContent` paterni). Doğrulama: `next build` sonrası `.next/prerender-manifest.json` `routes` içinde `/tr`, `/tr/pricing` olmalı.
2. **Streaming metadata**: Next 15.2+ dinamik sayfalarda `<title>`, description, canonical, hreflang ve robots'u `<body>` SONUNA basar; Googlebot ve GPTBot/ClaudeBot/PerplexityBot bu listeye dahil. `next.config.ts` `htmlLimitedBots: /.*/` ile metadata her istekte `<head>` içinde. Kaldırma.
3. **Sitemap çalışma zamanında dosya sistemi tarıyordu**; Vercel fonksiyonunda `src/` olmadığı için anasayfa, fiyatlandırma, özellik ve çözüm sayfaları sitemap'te yoktu. Liste artık `scripts/generate-public-routes.mjs` ile derleme başında `src/lib/seo/public-routes.generated.json`'a yazılır (build script'inde, `next build`'den önce). Yeni sayfa eklerken `node scripts/generate-public-routes.mjs` çalıştır; `tests/public-routes.test.ts` sapmayı yakalar.

Ek: varsayılan hero (`HeroCinematic`) artık doğrudan import edilir (lazy boundary H1'i HTML'in sonuna, `<div hidden>` içine atıyordu); blog/yardım dinamik rotalarına `generateStaticParams` (ISR); sitemap yönlendirilen blog slug'larını ve test/az ürünlü menüleri (`src/lib/seo/indexable-menu.ts`, aynı kural menü sayfasında `noindex`) dışarıda bırakır; blog çiftleri sitemap'te hreflang taşır.

#### 35.12.2 Hukuki sayfaların adresleri

`src/app/[locale]/` altında `legal/` dizini yoktur; her metnin kısa bir adresi vardır. Tek liste `src/lib/legal/public-pages.ts` (`LEGAL_PUBLIC_PAGES`: anahtar, TR / EN slug, grup): rotalar, metinlerin sonundaki "diğer metinler" dizini, metin içi bağlantılar (`legalLinkHref`) ve admin kaydından sonraki yenileme bunu okur. Sayfalar `src/components/marketing/legal-route.tsx` ile üretilir. Eski `/legal/...` adresleri `next.config.ts`'te 301. Yeni metin eklerken listeye satır + `page.tsx`; `tests/page-facts.test.ts` eşleşmeyi doğrular.


## 36. useUrlFilter Hook (Phase 11.13)

`src/hooks/useUrlFilter.ts` — generic URL-synced filter state hook. Linear/Stripe SaaS pattern: filter/tab/sort/page state'i `?key=value` query param'a yansır → refresh sonrası state korunur, deeplink-friendly, browser back doğal çalışır.

### 36.1 API

```ts
const filters = useUrlFilter({
  search: '',
  status: 'active' as 'active' | 'passive' | 'all',
  plan: 'all',
  page: 1,
});

filters.values.status         // current value (URL or default)
filters.set('status', 'passive')  // updates URL
filters.setMany({ status: 'all', page: 1 })
filters.reset()               // back to defaults, URL clean
filters.hasActive             // true if any non-default value
filters.toQueryString()       // for fetch URL builder reuse
```

- Generic `Record<string, string|number|boolean>` defaults
- TypeScript `T` inference: `filters.values.X` tip-güvenli
- URL = source of truth (no useState shadow)
- `router.replace({ scroll: false })` — browser history'e entry yok
- Default değer set edilirse URL'den silinir (clean URL)
- Number ve boolean parse — `'1'` → `1`, `'true'` → `true`

### 36.2 Migration pattern (mevcut sayfaya uygulama)

State'leri intact tutarak wrapper proxy pattern (en az invasive):

```ts
const filters = useUrlFilter({ search: '', status: 'active' });
const searchTerm = filters.values.search;
const setSearchTerm = (v: string) => filters.set('search', v);
const statusFilter = filters.values.status;
const setStatusFilter = (v: string) => filters.set('status', v);
```

Mevcut tüm `setX/x` referansları sayfa içinde intact kalır — 200+ kullanım dokunulmadı.

### 36.3 Dikkat edilecekler

- **Defaults inline object literal** her render yenilenir → `set/reset` yeni reference. `useEffect` deps'inde kullanılırsa loop riski. Caller `useMemo` veya hook içi `useRef` ile defaults dondurma iyileştirmesi backlog'da (PR14).
- **Boolean filter'lar** TypeScript literal-type inference için cast gerekir: `hasEmail: false as boolean`.
- **Functional updater** (`setPage(p => p + 1)`) wrapper'larda destek YOK, direct value kullan: `setPage(page + 1)`.
- **Debounced search** için `searchInput` local state + `filters.set` combo: `useState(debouncedSearch)` initial + `useEffect` sync (PR12 fix).

### 36.4 Mevcut adoption

- `/admin/restaurants` (Phase 11.13)
- `/admin/members` (Phase 11.13)
- `/admin/customers` (Phase 11.13)
- `/admin/users` (Phase 11.13)
- Owner `/[locale]/dashboard/feedbacks` (Phase 11.12 — inline pattern)
- Admin `/admin/reviews` (Phase 11.12 — inline pattern)

İleride Phase 11.X'te owner feedbacks + admin reviews bu hook'a migrate edilebilir (consistency).

---

## 37. Security Audit (2026-05) — Standartlar + Atlanan Bulgular

5 fazlı kapsamlı güvenlik denetimi yapıldı; 5 PR ile **27 fix** (6 CRITICAL + 8 HIGH + 13 MEDIUM) merge'lendi. Ayrıntılı rapor: **`SECURITY_AUDIT_REPORT.md`** (repo kökünde). Bu §, kalıcı kararları + sonraki sessions için **yeni endpoint disiplinlerini** + atlanan 6 follow-up'ı tutar — drift olmasın diye burada referansla.

### 37.1 PR index (tarihsel)

| PR | Faz | İçerik |
|---|---|---|
| **#345** | Adım 1 | Public auth + POST hardening (JWT_SECRET hard-fail, Host header injection, UserSession revoke fail-closed) |
| **#346** | Adım 2 | Public ingestion (`/embed`, `/r/[slug]`, menu analytics IP rate limit, restaurant POST `checkProviderUrl`) |
| **#347** | Adım 3 | Admin auth + privileged CRUD (default credentials kill, audit log POST, reset reCAPTCHA) |
| **#348** | Adım 4 | Owner panel + multi-tenant IDOR (team locations whitelist, restaurant PUT validation, api-keys hardening) |
| **#349** | Adım 5 | Google OAuth state CSRF + cron/mail/openai audit clean |

### 37.2 Yeni endpoint disiplinleri (kalıcı kararlar)

Yeni route eklenirken bu kuralları izle — audit fix'lerinin bozulmaması için:

#### A. Auth boundary
- **`getSecret()` production'da throw eder** — `JWT_SECRET` env yokken token sign/verify yapılmaz. Public dev fallback sadece dev'de. **`getSecret()`'ı duplicate inline etmek YASAK** (Adım 1'de 4 yerden temizlendi). Yeni route `import { getSecret } from '@/lib/auth'`.
- **`UserSession` revoke checks fail-closed (DB error path)** — `auth.ts:isUserSessionRevoked` catch block `return true`. Yeni endpoint'lerin auth dependency'si bunu varsayar.
- **Password reset / member deactivate → UserSession revoke ZORUNLU**:
  ```ts
  await prisma.userSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  ```
  Pattern: `/api/auth/reset-password`, `/api/admin/members/[id]` PUT + DELETE. Yeni "owner pasifleştir" / "şifre değiştir" akışlarına eklenmeli.

#### B. IDOR — restaurant whitelist
- **Owner-controlled `locations: string[]` array'i ASLA verbatim kabul edilmez** (Adım 4 CRITICAL). Pattern:
  ```ts
  const ownedRows = await prisma.restaurant.findMany({
    where: { id: { in: requested }, userId: actor.id },
    select: { id: true },
  });
  const ownedSet = new Set(ownedRows.map((r) => r.id));
  const filtered = requested.filter((id) => ownedSet.has(id));
  ```
  `/api/team` POST + `/api/team/[id]` PATCH'te uygulanmış. Benzer pattern team / location-scoped yeni endpoint'lerde tekrarlanmalı.

#### C. Rate limit + audit log (privileged actions)
- **Yeni admin destructive bulk** veya **privileged CRUD (POST/PUT/DELETE)** `AdminAuditLog` row yazmalı. POST/CREATE de log'lanmalı (Adım 3'te `/api/admin/users` POST + `/api/api-keys` POST audit log eksikti, fix uygulandı). Pattern:
  ```ts
  await prisma.adminAuditLog.create({
    data: {
      actorId: actor.id,
      actorSource: actor.source,
      action: 'admin.users.create' /* veya 'feedback.bulk.flag' */,
      targetId: id,
      payload: { before, after },
    },
  });
  ```
- **API token / privileged write endpoint'i `rateLimit('endpoint:actor:${actor.id}', 10, 60_000)` ile gate edilmeli** (Adım 4 `/api/api-keys` fix paterni).

#### D. Public POST'larda IP-bazlı rate limit (sessionId yetersiz)
- `sessionId` rate limit tek başına yetersiz — saldırgan farklı sessionId'lerle paralel spam. **IP katmanı ZORUNLU**:
  ```ts
  const ip = getClientIp(req.headers);
  const ipLimit = await rateLimit(`x:ip:${ip}`, 1000, 60_000);
  const sessionLimit = await rateLimit(`x:session:${sessionId}`, 300, 60_000);
  if (!ipLimit.allowed || !sessionLimit.allowed) return 429;
  ```
  Pattern: `/api/menu/[slug]/analytics` (Adım 2 fix). Yeni public ingestion endpoint'lerinde tekrarla.
- **Ham `req.headers.get('x-forwarded-for')` kullanma** — `getClientIp()` ile parse et. Saldırgan `X-Forwarded-For: a, b, c` ile rate-limit key pivot edebilir. Adım 1 `/api/feedback` fix paterni.

#### E. Restaurant CRUD validation (mass assignment kapısı)

POST + PUT iki path'te de aynı validation çalışmalı:

- **`primaryColor` → `isValidHexColor`** (XSS via inline style)
- **`googleReviewUrl, yemekSepetiUrl, ...` (8 platform URL) → `checkProviderUrl` hard-error reject** (`javascript:` / off-domain injection)
- **`notificationEmail` → `isValidEmail`** + 256 char cap
- **`menuLogoUrl` → 300 KB cap + non-data URL `http(s)://` zorunlu**
- **Slug regex** `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`

Adım 2 + Adım 4 fix paralel paterni — POST + PUT'ta aynı kontroller.

#### F. OAuth flow — `state` nonce ZORUNLU
- Yeni 3rd party OAuth integration eklenirse:
  ```ts
  // /connect:
  const nonce = randomBytes(32).toString('base64url');
  response.cookies.set('bz_<provider>_oauth_state', nonce, {
    httpOnly: true, secure, sameSite: 'lax', maxAge: 12 * 60, path: '/',
  });
  state = base64url(JSON.stringify({ owner, nonce, ts }));

  // /callback:
  const stateNonce = JSON.parse(decode(stateParam)).nonce;
  const cookieNonce = req.cookies.get('bz_<provider>_oauth_state')?.value;
  if (!nonceMatches(cookieNonce, stateNonce)) return redirectBack('state-mismatch');
  if (state.owner !== ownerRef(actor)) return redirectBack('state-actor-mismatch');
  // clear cookie after every redirectBack
  ```
  Pattern: `/api/integrations/google/{connect,callback}` (Adım 5 fix). RFC 6749 §10.12 zorunluluk.

#### G. Mail recipient guard
- **Mail body'sine giden user input CRLF strip + `isValidEmail` kontrolü**:
  ```ts
  function stripCtl(value: unknown, max = 1000): string | null {
    if (typeof value !== 'string') return null;
    return value.replace(/[\r\n\t]/g, ' ').trim().slice(0, max) || null;
  }
  ```
  Pattern: `/api/contact` (Adım 1 fix). Yeni mail-tetikleyen endpoint'lerde kullan.
- **PII console.error YASAK** — kullanıcı email/phone log'a yazma (`userId` log'la). Sentry `extra` ile kapılır → KVKK ihlali. Adım 1 fix.

#### H. CRON_SECRET sağlam pattern
- Tüm cron endpoint'leri `if (!cronSecret || authHeader !== Bearer ${cronSecret}) return 401`. **`process.env.CRON_SECRET`'i `||` ile fallback'lemek YASAK** — env yoksa fail-closed olmalı.
- Cron handler'ın admin manuel trigger'ından `runFoo()` shared helper export et (CLAUDE.md §21.13 self-fetch antipattern). Yeni cron eklerken aynı pattern.

### 37.3 Atlanan follow-up (operatör onayı bekleyen)

Bu bulgular davranış-değişikliği gerektiriyor; CLAUDE.md'de bilinçli tasarım kararı veya backwards-compat zorunluluğu var. Açık talep olmadan dokunulmadı. Detay: `SECURITY_AUDIT_REPORT.md` "Deferred follow-ups" section.

| # | Bulgu | Öncelik | Durum |
|---|---|---|---|
| ~~1~~ | ~~`AdminUser` için `UserSession`-equivalent tablo yok~~ | ~~HIGH~~ | **✅ KAPATILDI** (2026-05 follow-up). `AdminUser.passwordChangedAt` field + `getAdminFromRequest` JWT iat staleness check. `admin/reset-password` ve `admin/users/[id]` PUT password değişimi field'ı set ediyor. Eski cookie'ler iat < passwordChangedAt → 401 → re-login. |
| 2 | `RECAPTCHA_ENFORCE` default `'false'` (monitor mode) | MEDIUM | Sentry "low score" / "action mismatch" warn rate'i izle, 2 hafta sonra production env'de `'true'` flip |
| 3 | `UserSession` `if (!session) return false` legacy fail-open (pre-table cookies) | MEDIUM | Backfill script ile mevcut user'lara `UserSession` row, sonra `return true` flip |
| ~~4~~ | ~~Restaurant DELETE viewer-hariç tüm team rolleri ile mümkün~~ | ~~MEDIUM~~ | **✅ KAPATILDI** (2026-05 follow-up). Yeni `canDeleteRestaurant` helper (`panel-access.ts`) — sadece `superadmin` / admin-source `manager` / `restaurant_owner` izinli. Team_member rolleri (workspace manager/staff/viewer) HİÇBİR durumda silemez. `/api/restaurants/[id]` DELETE bu helper'a wire. |
| 5 | Site-settings SVG upload sanitize yok | LOW | `DOMPurify` server-side veya `sharp.png()` rasterize, ya da `Content-Disposition: attachment` + sandbox CSP |
| 6 | bcrypt cost inconsistency (12 / 10 / 10) | LOW (cosmetic) | Tek `BCRYPT_COST = 12` const, tüm callsite import |

**2026-05 follow-up disiplini**: Yeni admin password değişikliği akışı eklendiğinde `passwordChangedAt: new Date()` set zorunlu (Adım 3 fix paterni). Yeni restoran-yıkıcı endpoint için `canDeleteRestaurant` helper'ı reuse — `canWriteRestaurant` write-only ihtiyaçları kapsar, destructive olanlar değil.

### 37.4 Audit dışı bırakılan kapsam (ileri pass)

- **`npm audit` supply chain** (lokal node_modules ortamı yoktu)
- ~~**Render-side XSS sweep**~~ — **✅ KAPATILDI** (2026-05 follow-up). 54 `dangerouslySetInnerHTML` kullanımı tarandı; 36 JSON-LD callsite `jsonLdString()` helper'ına migrate edildi (CLAUDE.md §37.6), 1 admin-authored `help/[slug]` body sanitize edildi (`sanitizeBlogContent`). Detay: `SECURITY_AUDIT_REPORT.md` "Render-side XSS sweep — closed".
- ~~**PII grep across 305 files**~~ — **✅ KAPATILDI** (2026-05 follow-up). `console.*` çağrıları tarandı (~30 hit); 2 gerçek leak fix edildi: `cron/trial-reminders` email→userId (KVKK), `ops-alert.ts` recipient redaction (Sentry data minimization). Sentry capture extra/tags surface'leri zaten `userId/restaurantId` only, PII içermiyordu.
- ~~**CSP header — A group**~~ — **✅ KAPATILDI** (2026-05 follow-up). Defansif "A grubu" directive'leri site-wide eklendi (CLAUDE.md §37.8). B grubu (`Cross-Origin-Opener-Policy: same-origin-allow-popups`) ve C grubu (strict `script-src` Report-Only mode) hâlâ açık — operatör onayı + Firebase Auth popup test gerektiriyor.
- ~~**Prisma cascade audit**~~ — **✅ KAPATILDI** (2026-05 follow-up). 24 `@relation onDelete` directive'i tarandı; cascade chain'leri (User → Restaurant → Feedback / Menu / QR / Analytics) doğrulandı. 2 implicit-default `@relation` explicit `onDelete: Restrict`'e çevrildi (`Restaurant.user`, `AdminUser.restaurant`). Detay: §37.9.

### 37.6 JSON-LD safe stringify disiplini (yeni)

`<script type="application/ld+json">` blok'una giden HER `JSON.stringify(...)` çağrısı **`jsonLdString()`** helper'ından geçmek ZORUNDADIR (`src/lib/seo/json-ld.ts`). Plain `JSON.stringify` `</script>` byte sequence'ını escape ETMEZ — DOM parser bytes okur, JavaScript escape rules okumaz. Admin-authored title / excerpt / description JSON-LD'ye geçtiğinde stored XSS yaratır.

```tsx
// ❌ XSS sink:
<script type="application/ld+json"
  dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

// ✅ Safe:
import { jsonLdString } from '@/lib/seo/json-ld';
<script type="application/ld+json"
  dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
```

Helper `<` → `<`, `-->` → `-->`, U+2028/U+2029 escape eder. Output JSON-valid kalır (`JSON.parse` aynı şekilde çalışır).

**Yapma**: yeni JSON-LD blok eklerken `JSON.stringify`'i raw kullanma. Code review check'i — yeni `__html: JSON.stringify(` pattern'i lint-anti-pattern.

### 37.7 PII redaction disiplini (yeni)

`console.*` çağrıları Sentry'nin `extra` field'ı ile otomatik kapılır (instrumentation.ts default behaviour). KVKK data minimization gereği:

```ts
// ❌ PII leak (Sentry'e gider):
console.error('[FOO] failed', { email: user.email, phone: customer.phone });

// ✅ Redacted:
console.error('[FOO] failed', { userId: user.id, hasEmail: Boolean(user.email) });
```

Kural:
- Kullanıcı `email` / `phone` / `ipAddress` log'lama. `userId` / `restaurantId` / hash log'la.
- Sentry `extra` payload'ını kontrolden geçir — Adım 1 ve PII follow-up'ında yapıldı, mevcut surface temiz.
- Yeni mail dispatch / cron / privileged endpoint'i log'unda PII varsa Sentry'e gitmeden önce redact et (`{ recipient: _omit, ...safe }` pattern'i — `ops-alert.ts` referans).
- Sentry `sendDefaultPii: false` (CLAUDE.md §26.2) zaten meta header/body'i kapatıyor; bu kural `console.error(..., {explicit PII})` yolunu kapatır.

**Faturalama redaksiyonu ve Sentry temizleyicisi (2026-11, billing spec §14, §44.3)**:
- Faturalama kodu yalnız `billingLog()` ile loglar (`src/lib/billing/redact.ts`): hassas anahtarlar (`token`, `customerKey`, `referenceCode`, `authCode`, `hashDataV2`, `sx`, …; `_`/`-` yok sayılır) `[redacted]`, PAN / uzun base64 / customer-key biçimleri maskelenir, URL sorguları atılır, `Error` yalnız `{ name, code }`; `email`, `ip`, `url`, `body`, `headers` alanları hiç yazılmaz. Sentry'ye giden hata `safeError(err, code)` (orijinal mesaj yok).
- Sunucu + edge Sentry config'leri `beforeSend`, `beforeSendTransaction` ve `beforeSendLog`'da `scrubSentryEvent` / `scrubSentryLog` çalıştırır: `request` sorgusu, çerezleri ve user-agent/content-type dışı başlıkları, faturalama istek gövdesi, breadcrumb/span URL sorguları; **contexts** dahil (kök span'den kopyalanan `trace.data` `http.url`/`http.target`/`url.query`, `nextjs.request_path`): her URL/path sorgusunu kaybeder, `*query` değerleri boşaltılır, `http.client_ip` / `client.address` / `net.peer.ip` ve başlık öznitelikleri silinir. Faturalama olaylarında yığın çerçevelerinin `vars`'ı silinir; üretimde `includeLocalVariables` kapalı.
- PAN koruması ayraç toleranslıdır: kart görüntü alanları (alias, issuer, brand, type) ve onay user-agent'ı için `[0-9]([ .-]?[0-9]){11,}` (UA'da nokta ayraç sayılmaz) hem ayrıştırıcıda hem DB CHECK'lerinde.
- **Yapma**: ham REFERENCE_CODE, dönüş gövdesi ya da sorgu dizgesini log/Sentry'ye verme; yeni bir Sentry config'i `scrubSentryEvent` olmadan açma.

### 37.8 CSP / security headers — uygulanmış grup + backlog

**`next.config.ts:headers()` mevcut state**:

Site-wide (`/:path*`):
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN` (CSP `frame-ancestors`'ın legacy fallback'i)
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- `Permissions-Policy: camera=(self), microphone=(), geolocation=(self), unload=*, interest-cohort=(), browsing-topics=(), payment=(), usb=(), serial=()`. Kamera kendi sayfalarımıza açık (2026-12-22): `camera=()` canlıda sadakat kasasının "QR okut" düğmesini kapatıyordu. Konum da açık (2026-12-23): mesai takibinde personel kapıda olduğunu konumuyla gösterir (§68). Kural site genelindedir, sayfa bazında verilmez: girişten sonra panel, giriş sayfasının belgesinde çalışır. Tarayıcı izni gerektiren yeni özellik eklerken burayı ve `tests/security-headers.test.ts`'i güncelle.
- **`Content-Security-Policy: frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests`** (A grubu — defansif directive'ler, hiçbir mevcut script source'unu kısıtlamaz)

`/embed/:path*` override:
- `X-Frame-Options: ALLOWALL`
- **`Content-Security-Policy: frame-ancestors *; base-uri 'self'; form-action 'self'; object-src 'none'`** — frame restriction gevşetilir, A grubu directive'lerin geri kalanı korunur

#### Yapılan A grubu (zero-risk)

| Directive | Kapatılan saldırı vektörü |
|---|---|
| `frame-ancestors 'self'` | Clickjacking (CSP, XFO modern fallback) |
| `base-uri 'self'` | `<base>` tag injection (DOM XSS pivot) |
| `form-action 'self'` | Form hijacking — formlar yalnız `/api/*`'a POST eder |
| `object-src 'none'` | Flash/Java/PDF embed (codebase'de hiç kullanılmıyor) |
| `upgrade-insecure-requests` | Mixed content auto-upgrade (HTTPS-only deploy belt-and-suspenders) |
| Permissions-Policy genişletme | Google FLoC + Topics + payment + sensor erişim opt-out |

#### B grubu — partial (COOP ✅ kapatıldı, CORP backlog)

- ~~`Cross-Origin-Opener-Policy: same-origin-allow-popups`~~ — **✅ KAPATILDI** (Stage 147 §38.227, kullanıcı raporu Firebase Google sign-in popup'unda `window.closed/close` warning'leri + `/api/auth/google` 403). Site-wide enforce; Firebase popup auth intact (`-allow-popups` variant cross-origin popup'a opener context izolasyonu kalır ama same-origin popup'a `.closed/.close` erişimi açar). Resmi Firebase rehberi tam olarak bu değeri öneriyor. **İstisna (§38.245)**: `/__/:path*` (kendi alan adımıza proxy'lenen Firebase `/__/auth/handler` + `/__/auth/iframe`) `unsafe-none` alır — handler'da site COOP'u varken accounts.google.com'a gidiş-dönüş tarayıcı bağlam grubunu değiştirip `window.opener`'ı koparıyordu (pencere kapanmıyor, sonuç iletilemiyordu).
- `Cross-Origin-Resource-Policy: same-origin` (site-wide) + `cross-origin` (`/embed/*`, `/buaze-embed.js`, `/opengraph-image*`, `/favicon.svg`, `/apple-touch-icon.svg`) — 3rd party script-tag wrapper'ı + sosyal paylaşım OG image'ı + favicon yine cross-origin, geri kalan resource'lar same-origin lock. Path-override sayısı arttığı için ayrı PR'da değerlendirilir.

#### C grubu — backlog (Report-Only mode + 1-2 hafta gözlem)

XSS savunmasının gerçek kapısı, ama mevcut inline + 3rd party script'leri kırmamak için kademeli:

- `Content-Security-Policy-Report-Only` (block etmez, ihlali raporlar) ile başla
- `script-src` allowlist (3rd party domain inventory):
  - GTM `https://www.googletagmanager.com`, `https://www.google-analytics.com`
  - Yandex `https://mc.yandex.ru`, `https://mc.yandex.com` (best-effort)
  - Sentry tunnel (`/monitoring`, kendi origin'imiz — `'self'` yeter)
  - Vercel Speed Insights `https://vitals.vercel-insights.com`
  - Vercel Analytics `https://*.vercel-analytics.com`
  - Vercel Preview Comments `https://vercel.live`
  - Firebase Auth `https://*.firebaseapp.com`, `https://*.googleapis.com`, `https://apis.google.com`
  - reCAPTCHA `https://www.google.com/recaptcha/`, `https://www.gstatic.com/recaptcha/`
- Inline script'ler için **per-request nonce** (Next.js middleware → header → React component prop). Nonce-less çalışmak için `'unsafe-inline'` koyarsak CSP zayıf, XSS savunması sıfır olur.
- 1-2 hafta Report-Only ile Sentry'ye ihlal akıt → eksik domain'leri ekle → enforce moduna flip.

**Yapma**: Strict CSP'yi doğrudan enforce ile ekleme — 3rd party script'ler kırılır (white-screen production). Report-Only ile başla.

**Yap**: Yeni 3rd party script eklenirken (örn. yeni analytics widget, payment provider) C grubu allowlist'i de güncelle.

### 37.9 Prisma cascade audit (2026-05)

24 `@relation onDelete` directive'i tarandı; cascade chain'leri haritalandı, audit/billing/legal kayıtların korunması doğrulandı.

#### Cascade chain'leri

**`User` silme** (root identity — şu an hard-delete endpoint'i YOK, sadece soft-delete `isActive=false`):
```
User → UserSession (Cascade)
User → Restaurant (Cascade) → cascade tüm alt tablolar
```

**`Restaurant` silme** (`/api/restaurants/[id]` DELETE — Adım 4'te `canDeleteRestaurant`-gated):
```
Restaurant → Feedback (Cascade)
              → FeedbackReply, FeedbackFlag, FeedbackAssignment, FeedbackTag, FeedbackAiDraft (hepsi Cascade)
Restaurant → MenuCategory (Cascade) ← MenuItem.category Restrict, item önce silinmeli
Restaurant → MenuItem (Cascade)
Restaurant → QrGeneration (Cascade)
Restaurant → MenuAnalyticsEvent (Cascade)
Restaurant → BrandSettings (Cascade)
Restaurant → PlatformLinkCheck (Cascade)
Restaurant → RestaurantActivationState (Cascade)
Restaurant → PlatformRedirectEvent (Cascade)
Restaurant → QrScan (Cascade)
Restaurant → EmbedView (Cascade)
Restaurant → AdminUser (no FK — manuel deleteMany handler içinde)
```

DELETE handler manuel transaction sıralı silme yapıyor (`/api/restaurants/[id]/route.ts:391-400`) — DB cascade ile birlikte defense-in-depth.

#### Audit / billing / legal kayıt korunması (silinmez)

Kasıtlı tasarım kararı — User/Restaurant cascade'inden bağımsız:

| Tablo | Field | Pattern | Sebep |
|---|---|---|---|
| `AdminAuditLog` | `actorId` (string) | FK yok | Audit history User silinse bile kalır |
| `BillingInvoice` | `userId` (string) | FK yok | Mali kayıt — KVKK/legal saklama yükümlülüğü |
| `BillingSubscription` | `userId` (string) | FK yok | Aynı sebep |
| `MailTemplateRevision` | `templateId` | `SetNull` | Template silinse bile revision history (audit + restore) korunur |
| `LegalDocumentRevision` | `documentId` | `SetNull` | Aynı pattern |
| `LegalConsent` | `documentId` | `SetNull` | KVKK consent kaydı dokumentin silinmesinden bağımsız |

#### Yapılan iki düzeltme (2026-05 audit)

İki implicit-default `@relation` directive'i (`Restaurant.user`, `AdminUser.restaurant`) için açıklayıcı yorum eklenmesi denendi ama Prisma 6 validator'u bu modelde `Restrict` ve `NoAction` annotation'larını **multi-path cascade graph'inde cyclic referential action olarak** reddediyor (Restaurant zaten Feedback / Menu / QR cascade chain'lerinde). Schema annotation değişikliği bu yüzden **uygulanmadı**; default davranış zaten Postgres `NO ACTION` ≈ `RESTRICT` (hard-delete bloke), istediğimiz semantik. Niyet bu §'de + `SECURITY_AUDIT_REPORT.md` cascade section'ında dokümante.

#### KVKK "right to be forgotten" — açık scope

Şu an User hard-delete endpoint'i yok. Eğer GDPR/KVKK için eklenirse:
- Cascade chain doğru iş görür (User → Restaurant → tüm alt veriler wipe)
- **Ama** `BillingInvoice` / `BillingSubscription` / `AdminAuditLog` orphan kalır (FK string)
- KVKK saklama yükümlülüğü vs. silme hakkı dengelemesi: muhtemelen mali kayıt + audit korunur, PII anonymize edilir (`user.email = 'deleted-{id}@buaze.local'`, `user.name = null`)
- Bu pattern uygulanırken yeni endpoint + dokumentasyon

**Yapma**: `User` üzerinde direkt `prisma.user.delete` çağırmak. CLAUDE.md §34.5 soft-delete pattern only.

**Yap**: Yeni cascade tanımlanırken `onDelete:` explicit yazılmalı (Prisma 6 default'a güvenmek schema-okuyucu için bilgi kaybı).

#### Kayıtlı kart tabloları ve hesap silme (2026-11, billing spec §11.6, §44.3)

Hesap silme (`executeUserHardDelete`) artık var; faturalama tabloları bilinçli olarak farklı davranır:

| Tablo | `user_id` FK | Silmede |
|---|---|---|
| `billing_customers` | **RESTRICT** | Kod satırı açıkça siler (önce sağlayıcıda kartlar silinir). Unutulursa `user.delete()` hata verir: mühürlü PayNKolay müşteri anahtarı sessizce yetim kalamaz. |
| `billing_cards` | Cascade | `deleteMany` (yalnız görüntü aynası). |
| `billing_renewals` | — | `deleteMany`. |
| `billing_payments`, `billing_consents` | FK yok | Silinmez; `user_id` = `del_<HMAC(userId)>` takma adı (HMAC anahtarı yoksa rastgele `del_`), tutar ve referans parmak izi kalır: itiraz ödeme kimliğinden izlenir. Onaylar `purgeAfter = now + 10 y`. |
| `billing_vault_tombstones` | FK yok | Sağlayıcı silmesi doğrulanamazsa mühürlü anahtarın **birebir** kopyası (yeniden mühürleme yok, silme anında anahtar gerekmez); motorun faz 6'sı sonra siler. |

Bekleyen ödeme / süren çekim varken silme en çok 7 gün ertelenir (`deferred: 'billing_in_flight'`). Silinmiş hesabın geç gelen başarılı ödemesi dönem açmaz, `needs_review` + iade kuyruğu.

---

## 38. Session History (Stages 1-91) — Compact Timeline

> Bu bölüm 167 stage closure log'unun **compact özetidir**. Detaylı bağlam
> için git log + GitHub PR numarası referansı kullan. Disipline kuralları
> §1-§37'de zaten kanonik; tarihsel "Yapma/Yap" listeleri silindi (drift
> kaynağı). Kalıcı kararlar §40'a (yeni) konsolide edildi.

### 38.0 SESSION CLOSE — 2026-05 Security Audit Final State

5 fazlı audit + 5 follow-up + 1 cascade pass + 1 docs pass = **12 PR,
hepsi merged**.

**Toplam fix sayısı**:
| Severity | Adet |
|---|---|
| 🔴 CRITICAL | 8 (JWT_SECRET fallback, default credentials, dead-code rename, member deactivate session leak, team locations IDOR, Google OAuth CSRF, JSON-LD `</script>` escape, admin session staleness) |
| 🟠 HIGH | 11 (Host header injection, reset session revoke, UserSession DB fail-open, primaryColor XSS, integration URL injection, owner deactivate cookie, members audit log, admin reset weak password, restaurant DELETE owner-only, help body sanitize, render-XSS sweep) |
| 🟡 MEDIUM | 16+ |

**PR index (12 PR `claude/security-vulnerability-audit-x48te` branch'inden merged)**:
#345 Adım 1 public auth hardening · #346 public ingestion · #347 admin auth privileged CRUD · #348 owner multi-tenant IDOR · #349 Google OAuth CSRF · #350 docs · #351 admin session staleness + DELETE owner-only · #352 render-XSS sweep · #353 PII grep · #354 CSP A-group · §38 Prisma cascade audit docs.

**Kalıcı kayıt dosyaları**: `SECURITY_AUDIT_REPORT.md` (5 faz + 5 follow-up
tablolar, deferred rationale, B/C grubu rollout plan) + `CLAUDE.md` §37 +
bu §38.0 özeti.

**Yeni session disiplini**:
1. Yeni endpoint eklerken §37.2 A-H disiplinlerini izle
2. Yeni JSON-LD blok'unda `jsonLdString()` zorunlu (§37.6)
3. Yeni `console.error` PII içeremez (§37.7) — `userId` / `restaurantId` / hash log'la
4. Yeni `@relation` eklerken `onDelete:` explicit yaz (§37.9)
5. Admin password rotate akışlarında `passwordChangedAt: new Date()` zorunlu
6. Restaurant-yıkıcı endpoint için `canDeleteRestaurant` reuse

### 38.A — §38.B Master Backlog (operatör onayı bekleyen + DEFER scope)

🔴 **HIGH (büyük scope, product decision pending)**:
- HIGH 4 Platforms 12-card grid (§38.30) — multi-restaurant aggregate view
- API & Webhook tab UI — owner-facing API erişimi **bilinçle ÇIKARILDI** (Stage 153 §38.233 — kullanıcı kararı: restoran sahibi API erişimi görmemeli, geliştirici konusu, owner için kafa karıştırıcı). Admin `/admin/api` API keys yönetimi canlı + sidebar "Sistem" grubunda. Owner panele API UI **eklenmez**. Kalan: **webhook CRUD** (`/api/webhooks` model + endpoint + delivery log + UI) hâlâ backlog — `/admin/api` + owner platforms webhook "Yakında" honest empty state'te bekliyor.
- 2FA + Sessions + SSO UI (backend kalmış, UI silinmiş, low adoption — §34.1)
- Account freeze + delete backend (Stage 113 §38.193 Wave B4 ile delete grace + cron canlı; freeze ayrı endpoint scope)
- ✅ ~~**Modüler entitlement sistemi**~~ — **KAPATILDI** (Stage 176 §38.258, plan başına modül listesi). Eski not: (Stage 150 §38.230 kullanıcı talebi) — "her pakette modül modül özellik olacak ve modülleri paralı yapacağız". Mevcut `Restaurant.{X}Enabled` master toggle'ları (§5.2) admin manuel; modüler tier-based entitlement gerek (örn. `SubscriptionPlan.features: JSON[]` veya yeni `Entitlement` table). Pattern karar (AskUserQuestion gerek): (a) Stripe/Linear-style metered + usage-based + per-feature limit, veya (b) Notion-style plan tier'ları (Free/Pro/Business/Enterprise) + feature matrix CSV, veya (c) Vercel-style hybrid (plan tier + per-feature top-up). Schema design + admin UI + owner self-service ayrımı + Dodo product mapping (§44 §15.2) + marketing /pricing feature matrix sync gerekecek. Kullanıcı modül listesini belirlediğinde ayrı PR.
- **Marketing feature parity** (Stage 135 §38.215 audit) — owner sidebar'da prominent ama marketing'de detay sayfası yok:
  - `/features/google-reviews` — Google Business Profile entegrasyonu (Stage 125-129 + §43 Reputation OS suite). Auto-draft + rating impact tracking + health snapshot vurgusu.
  - `/features/qr-studio` — QR oluşturma + edit + history + analytics (mevcut `/solutions/qr-generator` sadece design tool).
  - `/features/menu` — DnD builder + 7 tema + analytics (`Restaurant.menuEnabled` master flag + base64-in-DB §3 mimari).
  - Her biri Stage 134 paterniyle ~600 satır + navbar entry + JSON-LD 4-tier (Service + Breadcrumb + FAQPage + HowTo).

🛡️ **Security follow-ups (§38.2)**:
- CSP B grubu (COOP + COEP) — Firebase popup auth runtime test
- CSP C grubu (strict script-src + nonce, Report-Only soak 1-2 hafta)
- RECAPTCHA_ENFORCE flip (1-2 hafta production data sonrası)
- UserSession legacy fail-open re-introduce (Stage 9 backfill + flip)
- Site-settings SVG sanitize (DOMPurify / sharp.png() rasterize)
- KVKK right-to-be-forgotten (User hard-delete + PII anonymize)

🟠 **SEO içerik (Stage 166 §38.248'den kalan)**: sektör sayfalarındaki rakamlar kapandı. Kalan: slogan H1'ler (`sol_*_h1`) ve sektör sayfalarındaki yanlış özellik iddiaları (güzellik: Instagram DM entegrasyonu, randevu yazılımı tetikleyicisi; otel: DE/RU yanıt taslağı, kat/oda tipi analitiği; diş: tedavi bazlı analiz), özellik sayfaları (`features/*`, roi, about, press, pricing, compare, vs/*) rakamları.

🟡 **MEDIUM (cosmetic / minor UX)**:
- Sidebar search input (Cmd+K duplicate gerekçesiyle skip)
- Mobile bottom nav "Yorum İste" FAB (secondary nav drawer migrate koşuluyla)
- KANAL DAĞILIMI shared base component refactor (3+ callsite olunca)
- Customers range filter "30d" default visceral hint
- Site FX deferred: PulseLine + QRScanLoader + RevealHeadline advanced (callsite olunca)
- Mobile MobileCustomers ekranı (page-mobile-v2.jsx eksik)
- Bulk action bar Customers (Kampanya / Segmentle / Arşivle — schema gerek)
- Team invite — pending invites bulk view + toplu resend/revoke (§38.176'da scope dışı bırakıldı, kullanıcı "sadece davetli-side" tercih etti)
- Team invite — email DNS / typo check (`*@gnail.com` öneri) — agent flag etti, scope dışı
- Team invite — "Revoke ≠ delete" distinct action (mevcut hard delete zaten token'ı geçersizleştiriyor, ama UX bug log için ayrı status faydalı olur)

🟢 **LOW (edge case)**:
- 14-haftalık trend chart per-week sentiment gerçek NLP (heuristic kabul §38.34)
- ActivityFeed real-time WebSocket/SSE (sayfa reload yeterli §38.31)
- Server-side Sentry envelope flush (kabullenildi §38.13 — A kararı)
- Prisma 7 upgrade (§5.4 Task 8 — major version, breaking-change rehberi gerek)

### 38.B — Stage Timeline (1-91, 167 closure logs)

Format: `§ref | YYYY-MM-DD | Stage N | scope`. Detaylı bağlam git log +
GitHub PR referansı.

**Stage 1-9 (2026-05-03 → 2026-05-04, Security audit + production fixes)**:
- §38.0 (this) — Security Audit Final State (Stages 1-9, 12 PR)
- §38.7 2026-05-03 — Stage 7 UI temizliği (test-et kaldır, widget admin'e taşı)
- §38.8 2026-05-03 — Stage 8 Görev A/B/C/D Sentry+Google retry+config (PR #377-383)
- §38.9 2026-05-03 — Stage 9 Görev E/F/G cache header + safeParseJson (PR #385-386)

**Stage 10-21 (2026-05-04, Audit pass + cron + prod health + owner panel)**:
- §38.10 — Stage 10 Audit follow-up bundle (4 kod + 4 docs drift fix, PR #390)
- §38.11 — Stage 11 Cron config drift (5 cron'da dynamic/runtime/maxDuration eksik fix)
- §38.12 — Stage 12 Production health (Resend throttle + OpenAI billing alert + connection_limit=1)
- §38.13 — Stage 13 Sentry server-side flush kapatma (A kararı, kabullenildi)
- §38.14 — Stage 14 Owner Panel Pulse 2026 redesign + UX bug fix
- §38.15 — Stage 15 Yorumlar composer UX revize (a11y + Cmd+Enter + auto-regenerate)
- §38.16 — Stage 16 (Phase 8c) Customers CRM (segment + LTV + sentiment)
- §38.17 — Stage 17 Dashboard "BUGÜN BEKLEYEN" segment badge crossover
- §38.18 — Stage 18 Analytics Pulse drift fix (KPI sparkline + AI dark card)
- §38.19, §38.20 — Stage 19/20 (analytics ek paterni — see §38.23 consolidation)
- §38.21 — Stage 21 Weekly digest mail segment context

**Stage 22-31 (2026-05-04 → 05-05, Performance + customer drift + admin platform)**:
- §38.22 — Stage 22 Performance report selective apply (PR-1 minimal scope, PR #523)
- §38.23 — Stage 23 Consolidated PR (admin /customers + topics sentiment + admin badge)
- §38.24 — Stage 24 Analytics heatmap Gün × Saat
- §38.25 — Stage 25 Analytics 14-haftalık trend chart (puan & hacim)
- §38.26 — Stage 26 Restaurant.targetRating schema + Owner Settings UI
- §38.27 — Stage 27 Dashboard 1:1 design parity (greeting + AI banner + KPI 4)
- §38.28 — Stage 28 Dashboard mobile 1:1 parity (hero card + KANAL horizontal scroll)
- §38.29 — Stage 29 Sentry React Suspense reveal collision filter
- §38.30 — Stage 30 Dashboard NABIZ chart 30G/90G/YTD chip toggle
- §38.31 — Stage 31 Dashboard 1:1 final parity (KANAL impact + CANLI AKIŞ + ScopeDropdown)
- §38.32 — Stage 32 Dashboard self-audit follow-up (BUGÜN BEKLEYEN 3-task + duplikasyon temizliği)
- §38.33 — Stage 33 Yorumlar + Google Yorumları 1:1 parity (Timeline + Templates + WeekStats)
- §38.34 — Stage 34 Analytics 1:1 parity (KPI hibrit + tek chart toggle + AI Insights 3-row)
- §38.35 — Stage 35 Yorumlar filter parity (rail status 5-tab unified + Buaze QR platform pill)
- §38.36 — Stage 36 Müşteriler 1:1 parity (filter consolidate + 4-stat + sparkbar)
- §38.37 — Stage 37 Hesabım 1:1 parity (right rail Plan + Invoices + Danger zone)
- §38.38 — Stage 38 5-sayfa audit + PendingTasks → Yorumlar URL drift fix
- §38.39 — Stage 39 Sidebar CTA "Yorum İste" + mobile/sidebar audit
- §38.40 — Stage 40 Leads sayfası tamamen kaldırma + Customers UX iyileştirme
- §38.41 — Stage 41 Dashboard duplicate CANLI AKIŞ + section cleanup
- §38.42 — Stage 42 — see §38.A (deferred Stage)
- §38.43 — Stage 43 Dashboard mobile parity (4 desktop-only section sm:hidden)
- §38.44 — Stage 44 Dashboard masaüstü 2-col grid layout
- §38.45 — Stage 45 Workspace-level Platforms sayfası (HIGH 4 backlog kapanışı)
- §38.46 — Stage 46 Footer brand block duplicate elimination
- §38.47 — Stage 47 Customers tasarım drift kapanışı (churned + lastTopic + lastChannel)
- §38.48 — Stage 48 Wave 1+2 mail churned chip + admin endpoint parity + Bulk Actions

**Stage 49-91 (2026-05-05 → 05-12, HANDOFF migration + design parity + perf cache)**:
- §38.49 — Stage 49 Lint warnings cleanup (78 → 0)
- §38.50 — Stage 50 Analytics tasarım birebir parity
- §38.51 — Stage 51 owner kampanya mail template link audit + 4 broken URL fix
- §38.52 — Stage 52 public review (`/r/[slug]`) auto-advance + mobile UX polish
- §38.53 — Stage 53 anasayfa FAQ section editorial redesign
- §38.54 — Stage 54 footer HANDOFF 1:1 override (fake-data restore, CRITICAL)
- §38.55 — Stage 55 footer compliance rollback (CRITICAL fake-data risk)
- §38.56 — Stage 56 yeni handoff `a/` bundle 7 yüksek-değer drift kapatma
- §38.57 — Stage 57 `a/` bundle minor drift + Campaigns scaffolding + isRead PATCH
- §38.58 — Stage 58 sticky CTA + ContactFloat chat bubble premium editorial
- §38.59 — Stage 59 public review HANDOFF 8-artboard iterasyon
- §38.60 — Stage 60 mobile bottom nav HANDOFF (floating pill + glassmorphism)
- §38.61 — Stage 61 sticky CTA + ContactFloat overlap fix
- §38.62-§38.64 — Stage 62-64 public review HANDOFF iterasyon (8 iterasyon zinciri)
- §38.65-§38.66 — Stage 65-66 HANDOFF §8 step 0/1 (Tokens + Animation engine)
- §38.67-§38.71 — Stage 67-71 HANDOFF §8 step 2-7 (Primitives + Cards + Site FX + Layout)
- §38.72-§38.78 — Stage 72-78 HANDOFF migration (Stage 41 Heroes COMPLETE)
- §38.79-§38.81 — Stage 79-81 owner UX + DangerZone + composer sticky bottom
- §38.82-§38.85 — Stage 82-85 platform filter + marketing perf + frontend drift
- §38.86-§38.88 — Stage 86-88 SocialProofToast removal + Marquee fix + Owner cache batch
- §38.89-§38.91 — Stage 89-91 iOS Safari fixes + bottom nav clearance
- §38.172 — Stage 92 (PR #603) anasayfa Section 4.5 Cohort spacing kompakt (Stage 85 corporate breathing geri çekme, mobile -70px / desktop -108px)
- §38.173 — Stage 93 (PR #604) HeroCinematic eyebrow + rotating caption strip removal (BUAZE PULSE eyebrow + QR oluştur caption + orphan helpers + COPY field cleanup, ~85 satır azalma; cinematic stage 5 sahne intact)
- §38.175 — Stage 95 (PR TBD) Lint cleanup + sector cohort disclosure sweep (2 küçük PR). (Ayrıntı: git log.)
- §38.174 — Stage 94 (PR TBD) SEO audit + marketing content sweep (3 commits). (Ayrıntı: git log.)
- §38.181 — Stage 101 (PR TBD) Skeleton wave 3 — 7 client component'in çift-skeleton anti-pattern fix'i (CLAUDE.md §40.10 server hydration). (Ayrıntı: git log.)

- §38.183 — Stage 103 (PR TBD) Skeleton wave 5 — owner + admin panel structural skeleton sweep (PR #664 "clean slate" reversal). (Ayrıntı: git log.)

- §38.186 — Stage 106 (PR TBD) Owner panel performance + security audit bundle. (Ayrıntı: git log.)

- §38.185 — Stage 105 (PR TBD) PulseSelect portal-aware dropdown fix. (Ayrıntı: git log.)

- §38.184 — Stage 104 (PR TBD) Mobile dropdown audit + 3 fix. Kullanıcı raporu: "dropdown menüler mobilde uyumlu çıkmıyor bu hatayı çözüp tüm componentleri kontrol eder misin mobilde uyumlu mu diye ve tüm owner ve admin panel sayfalarını". 3 paralel Explore agent (dropdown envanteri + owner panel + admin panel) toplam 9… **Disipline (§40.3 ek)**: yeni `PulseSelect` callsite'larında trigger touch target'ı override etme — mevcut `h-11 sm:h-[34px]` mobile 44px + desktop compact 34px pattern intact. Yeni `PulseMenu` className width override'larını mobile için `sm:w-X` paterniyle yaz (mobile sheet variant `width: auto !important` override ediyor). `.bz-menu--sheet` max-height formülüne dokunma — `--dash-bottom-nav-h` CSS variable mobile/desktop otomatik switch ediyor, formül her iki tarafta parity verir. **Audit dokunulmayan (false positive)**: `.bz-input` 16px… (Ayrıntı: git log.)
- §38.182 — Stage 102 (PR TBD) Skeleton wave 4 — owner settings page server hydration. (Ayrıntı: git log.)

- §38.211 — Stage 131 (PR #715) Google Business auto-retry tamamen kaldırıldı — shared API quota anti-pattern. **Disipline (yeni §40.4 ek — shared API quota anti-pattern)**: Proje-geneli quota (Google Business 1/min/proje, OpenAI bulk, Anthropic API tier limit) altında çalışan endpoint'lerde **auto-retry YASAK**. Farklı client'ların retry'ı quota'yı tekrar tüketir → hep birlikte 429 alırlar → owner perspectifinden "hiç çalışmıyor" görünür. Manuel intervention only paterni: sandwich card / alternative action CTA + manuel "Yenile" buton (UI-side cooldown 60s, mash önleyici) + sarı banner (informational). Backend `retryAfterSeconds` field'ı sadece tek-client quota'ları için (rate-limited… **Yapma**: Shared quota durumunda auto-retry tetikleme (exponential backoff bile shared quota'da çalışmaz çünkü cooperative clients arası senkronizasyon yok). Countdown UI'ı auto-retry trigger'ına bağlama — UI cooldown ve retry semantic ayrı concern'ler. `retryAfterSeconds` backend'ten gelmiyorsa "default… (Ayrıntı: git log.)
- §38.229 — Stage 149 (PR TBD) Iyzico removal + checkout JSON→302 redirect fix. **Disipline (yeni §44.5+ ek — provider deprecation pattern)**: Bir external provider planı iptal edildiğinde 3 katman temizliği yapılır: (i) kod tarafı type narrow (TypeScript enum slot drop) + defensive runtime fallback (legacy DB row için 'manual'a düşür), (ii) dokümantasyon (CLAUDE.md backlog item ✅ closed, references future-tense'den past-tense'e, replacement provider'a redirect), (iii) test/migration impact — schema string field'ında migration gerekmez (Prisma enum yerine string kullanılırken yeni constraint yok). **Yapma**: tarihsel closure log Iyzico mentions silme (audit trail bozulur — Stage X §38.X PR # historical context). Schema'dan field tipi drop etmek (DB column'u eski 'iyzico' string'leri tutsa bile defensive runtime narrow ile sorun yok). Migration ile DB'deki eski 'iyzico' row'ları update etmek… (Ayrıntı: git log.)
- §38.230 — Stage 150 (PR TBD) Dodo return-URL 404 hotfix — locale-less `/dashboard/account` segment shim. **Disipline (yeni §44 ek — external return-URL locale-less shim pattern)**: External payment/OAuth provider return-URL'leri tek bir adres kabul eder (pre-flow user locale bilinmez). Locale-aware dashboard route'larında 404 önlemek için **top-level locale-less segment shim** kanonik: (i) Server Component (route handler değil — Vercel finalize çakışma riski yok), (ii) `await searchParams` query string preserve, (iii) `detectLocaleFromAcceptLanguage` (mevcut helper reuse, §7), (iv) `redirect(/${locale}/...)` target locale-aware path'e. Yeni provider eklerken aynı paterni reuse: Stripe… **Yapma**: middleware'de locale-less dashboard redirect eklemek (her request'te overhead — §40 perf disipline ihlali). `DODO_PAYMENTS_RETURN_URL` env'ini locale-spesifik (`https://buaze.com/tr/...`) set etmek (çoklu locale problemi). Cookie-based locale detection eklemek (Buaze'de `NEXT_LOCALE` standardize… (Ayrıntı: git log.)
- §38.231 — Stage 151 (PR TBD) Google Yorumları "işletmem çıkmıyor" — quota=0 (API not provisioned) teşhis + UX fix. **Disipline (yeni §40.4 ek — provisioned vs transient quota ayrımı)**: Proje-geneli shared API quota'larında (Google Business) `quota_limit_value:"0"` = KALICI provision eksikliği (hesap değiştirmek/beklemek çözmez, sadece operatör quota artışı); limit>0 RESOURCE_EXHAUSTED = geçici rate limit (beklemek çözer). UI'da ikisini AYIR — kalıcı durumda owner'ı "farklı hesap/tekrar dene/countdown" ile boşuna uğraştırma, "yapılandırma tamamlanıyor, sizden işlem gerekmez" de. Shared quota 429'unu ASLA retry etme (retry quota'yı katlar). **Yapma**: 429'u tek body imzasıyla (status code) sınıflandırıp tüm 429'ları "geçici rate limit" sanma — `quota_limit_value` parse et. Quota fail'de retry. Owner'a quota=0 durumunda hesap-değiştir önerisi (proje-geneli, hesaba bağlı değil). (Ayrıntı: git log.)
- §38.232 — Stage 152 (PR TBD) Owner + admin panel perf + dead-code/CSS sweep. (Ayrıntı: git log.)
- §38.233 — Stage 153 (PR TBD) Owner + admin panel "bağımsız şeyler" kurgusu — admin honest cleanup (owner API keys UI denendi → kullanıcı talebiyle geri alındı). **Disipline (yeni §40.4 ek — fake/demo data discipline)**: Panel UI'da gerçek görünen hardcoded demo data (DEMO_WEBHOOKS gibi) YASAK — operatör sistem durumu hakkında yanılır (false confidence). Backend henüz yoksa honest empty state + "Yakında" badge; sahte yapılandırılmış kayıt asla. Misleading "API live" claim'leri (route yokken) drift kaynağı — text honest tutulmalı. Çalışan ama nav'da olmayan sayfa = orphan; sidebar'a bağla veya sil. **Disipline (owner audience discipline)**: Owner (restoran sahibi) paneline geliştirici-seviyesi yüzey (API anahtarı, webhook, scope) ekleme — owner için kafa karıştırıcı, kullanıcı net reddetti. Bu tür dev tooling superadmin (`/admin/*`) tarafında kalır. (Ayrıntı: git log.)

- §38.234 — Stage 154 (PR TBD) Backend güvenlik denetimi + öncelikli fix batch + 2 UI fix. **Disipline (yeni §44 ek — webhook idempotency + lazy SDK init)**: SDK-driven webhook handler (eager `Webhooks({secret})` constructor throw'u) modül-load'da hard-fail eder; lazy memoize + missing-secret 503. Idempotency: Svix `webhook-id` header, sadece verified 200 sonrası kayıt (attacker fake id ile dedup tablosunu kirletemez); pre-check existence → short-circuit. Webhook lifecycle handler'larını `source` ile scope et (manuel/provider abonelik izolasyonu). **Disipline (yeni §44 ek — checkout user_id server-inject)**: external payment metadata'sındaki identity claim (`user_id`) ASLA client'tan kabul edilmez; authenticated actor'dan server-inject + client değeri strip (GET query `metadata_user_id` + POST body `metadata.user_id` ikisi de). (Ayrıntı: git log.)
- §38.235 — Stage 155 (PR TBD) Kalan audit bug fix batch + Denetim Merkezi fotoğraf opsiyonu. **Disipline (yeni §40.4 ek — groupBy-for-status-counts)**: bir status/enum kolonunu saymak için `findMany(select status)` + JS reduce yapma; `groupBy({ by: ['status'], _count: { _all: true } })` kullan (bounded, full-table load yok). **Disipline (audit photo)**: yeni soru-tipi medya'sı base64-in-DB (§3); client compress + server size cap çift-katman; documentation-type sorular (file/text correctAnswer'sız) `pass_fail`/`percentage` modunda 0 skorlar — owner scoring mode seçimi sorumluluğu. (Ayrıntı: git log.)
- §38.236 — Stage 156 (PR TBD) İşletme oluşturma: popup → müstakil sayfa + Google Places link arama. **Disipline (yeni §40.4 ek — entity-create: dedicated page > modal)**: çok adımlı/zengin entity oluşturma formlarını modal yerine müstakil route'ta render et — outside-click veri kaybı (closeGuard band-aid) tamamen ortadan kalkar, deeplink/refresh güvenli, mobil daha rahat. Pre-existing kayıt henüz yokken external arama (Places) gerekiyorsa actor-scoped unscoped endpoint aç (`/api/<provider>/...`, restoran-id gerektiren scoped variant'ı klonlama); IDOR-sensitive olmayan (belirli kayıt okumayan, sadece quota riski olan) çağrılarda actor rate-limit yeterli, create-permission gate'ini… (Ayrıntı: git log.)
- §38.239 — Stage 157 (PR TBD) Admin login redesign + Google sign-in hızlandırma + Platform Bağlantıları fix bundle. (Ayrıntı: git log.)
- §38.240 — Stage 158 (PR #760) Owner panel ↔ admin bağlantı + tasarım + backend sweep. **Disipline (yeni §40.4 ek)**: (i) owner server sayfalarında restoran listesi `userId: payload.userId` ile DEĞİL `getScopedRestaurantIdsForUserPayload` ile çekilir (ekip üyeleri dahil); (ii) owner-side kalıcı yazmalar `writePanelAuditLog` ile kaydedilir, targetId = owner userId; (iii) admin'in public yüzeyi etkileyen yazmaları (menü/işletme durumu) `revalidatePublicMenu`; (iv) aynı kod deseni bir dosyada iki kez geçiyorsa betikle ilk eşleşmeyi değiştirme — yenileme kapısı önce yanlışlıkla Google giriş fonksiyonuna düştü, birim testi yakaladı. (Ayrıntı: git log.)
- §38.241 — Stage 159 (PR TBD) Müşteri kampanya maili özelliği tamamen kaldırıldı + Vercel "cron run failed" maili susturuldu. **Disipline (§21.12 + §40.1)**: yeni cron route'u `withCronGuard` ile sarılmadan eklenmez (test kırılır). Bir özelliği kaldırırken dış dünyaya gitmiş linkleri (unsubscribe, indekslenmiş sayfa) kır**ma** — doğrulayıcıyı tut / 301 ver; şema kaldırma ayrı ve açık onaylı karar. (Ayrıntı: git log.)
- **Chat prompt history (Stage 159)**: 2026-10-09 kullanıcı: *"kampanya maili gönderme kısmını da tamamen kaldırır mısın? hepsinden"* → kapsam: owner→müşteri kampanya maili + admin onay/şablon yüzeyleri; bülten ve QR kampanyaları mail-kampanyası olmadığı için kapsam dışı bırakıldı. Ara mesaj: *"ek olarak bana cron run failed hatası geliyor bu hata maili gelmeyecek şekilde de düzenle ve maine push et"*. Hukuki/disipline override yok.
- §38.242 — Stage 160 (PR #762) Owner + admin panel bozuklukları, yorumlar sayfası ve platform bağlantıları. **Disipline**: (i) aynı veri birden çok yüzeyde durum gösteriyorsa durum hesabı tek saf modülde (`platform-link-status` paterni) + test; (ii) panel `<main>` `[&>*]:w-full` kaldırılmaz; (iii) yeni `bz-*` sınıfı `@layer components` bloğunun içine yazılır; (iv) yeni audit aksiyonu → paylaşılan `ACTION_LABELS`'a TR+EN etiket. (Ayrıntı: git log.)
- §38.228 — Stage 148 (PR TBD) Dodo checkout wiring — marketing /pricing CTAs + owner panel inline plan picker. **Disipline (yeni §44 ek — Dodo product ID wiring discipline)**: yeni tier eklenirken admin /admin/plans editöründe `paymentProvider: 'dodo_payments'` + `dodoProductId: 'pdt_xxx'` set ZORUNLU (yoksa marketing + owner panel UI CTA'sı silent fallback'e düşer — kullanıcı "Subscribe" tıklasa register'a gider, beklenmeyen davranış). Bu marketing parity + owner self-service akışı için single config source. Yeni currency eklenmesi gerekirse (EUR/GBP) Dodo dashboard'a yeni product ID + admin paneline yeni field eklemek gerekir (tek-product-per-tier paterni intact). **Yapma**: `<Link>` (Next router) ile `/api/checkout?productId=...` çağırma — `<a>` raw HTML anchor kullan. Next router internal navigation cache + prefetch route handler'ı yanlış yorumlayabilir (Dodo SDK 302 redirect chain'i kesintiye uğrar). API route'a navigate ederken her zaman raw anchor. Wired olmayan… (Ayrıntı: git log.)
- §38.227 — Stage 147 (PR TBD) Firebase Google sign-in COOP fix (CLAUDE.md §37.8 B-grubu kapama). **Disipline (CLAUDE.md §37.8 enforcement)**: yeni 3rd-party popup-based auth/sign-in flow eklerken (Apple Sign-in, GitHub OAuth popup, vb.) COOP `same-origin-allow-popups` site-wide enforce zaten kapsar — özel path override gerekmez. Strict `same-origin` veya `same-origin-allow-popups-to-any-popup` (deneysel) **YASAK** — Firebase popup auth'u koparır. (Ayrıntı: git log.)
- §38.226 — Stage 146 (PR TBD) /admin/plans perf — 3 sequential Prisma read → $transaction batch + production DB rows direct fix. (Ayrıntı: git log.)

- §38.225 — Stage 145 (PR #731) Single-currency USD migration + Pro → Scale tier rename + Dodo product binding. **Disipline (yeni §15.2 ek — USD-only billing)**: tüm yeni billing akışları USD; `priceTry`/`priceYearlyTry` schema field'ları **backwards-compat için** kalır ama yeni tier oluştururken `priceTry: 0` set edilir; admin UI'da gösterilmez (modal hidden + InlinePriceCell USD-only hero). Legacy TRY subscription'lar (mevcut user'lar) tutarlarını korur — `BillingReadOnlyCard.currency` field'ı override path'i (TRY override istenirse admin manuel set edebilir). `toPublicPlan(row, locale)` artık locale (tr/en) sadece **name/description/features dilini** belirler; fiyat her… **Yapma**: Yeni tier'ı TRY fiyatla create etme (priceUsd zorunlu, priceTry: 0 otomatik). Marketing /pricing TRY/USD toggle ekleme (tek currency tasarım kararı). `priceTry` field'ını schema'dan drop etme (backwards-compat — eski user'lar TRY subscription'larında bu field'la kaydedildi). (Ayrıntı: git log.)

- §38.224 — Stage 144 (PR #730) Admin /admin/plans tier card redesign + DB-driven MRR + per-plan user count badge. (Ayrıntı: git log.)

- §38.223 — Stage 143 (PR #728 + this PR) Dodo webhook smoke test fail diagnostic — kök neden apex → www 307 redirect. **Disipline (yeni §44.4+ ek — webhook URL canonical domain)**: External webhook entegrasyonu kurarken provider dashboard'taki webhook URL her zaman **canonical domain** olmalı (Buaze için `https://www.buaze.com/...`). Apex domain → www redirect platform-level 307 dönüyorsa webhook delivery Failed sayar (3xx takip etmez body persistency garantisi yok). Doğrulama: `curl -X POST https://<apex>/api/webhook/xxx` → 307 dönerse provider dashboard URL canonical değişmeli. Vercel apex/www canonical seçimi `vercel.json` veya domain settings'ten 308 (Permanent) vs 307 (Temporary)… **Disipline (yeni §44.4+ ek — webhook handler diagnostic wrapper paterni)**: Yeni webhook entegrasyonu (Iyzico Wave 3.5, Stripe, PayPal, vb.) eklerken signature verify failure path'lerinde Sentry warning + structured diagnostic log (PII-safe — raw secret YOK, sadece length/prefix snippet) ekle. Pattern: SDK Webhooks() → const xWebhookHandler (rename) + yeni POST wrapper → SDK call sonrası status 4xx/5xx ise console.error + Sentry.captureMessage. Bu üretim koşullarında 30 saniyede kök neden tespit sağlar (apex vs canonical, secret mismatch, header eksik, body modification, vb.). (Ayrıntı: git log.)

- §38.222 — Stage 142 (PR #727) Dodo Payments restore — `/api/` path migration + SDK reactivation. **Disipline (yeni §44 ek)**: Vercel App Router'da SDK-driven route handler (Dodo `Checkout`, `CustomerPortal`, `Webhooks` factory exports) eklerken **mutlaka `/api/` altına yerleştir** — top-level `app/<segment>/route.ts` Vercel adapter finalize'da silent çakışma riski (Stage 140 ERROR, runtime log üretmiyor, root cause net değil ama path migration ile geçti). Yeni external provider entegrasyonu (Iyzico Wave 3.5, Stripe, vb.) eklerken aynı disipline uygulanmalı: route handler'lar `src/app/api/<provider>/...` paterniyle. (Ayrıntı: git log.)

- §38.221 — Stage 141 (PR #725 + PR #726) Dodo Payments production deploy ERROR — acute response: dep version downgrade + SDK temp stub. (Ayrıntı: git log.)

- §38.220 — Stage 140 (PR TBD) Lemon Squeezy tam kaldırma + Dodo Payments foundation. (Ayrıntı: git log.)
- §38.219 — Stage 139 (PR TBD) Admin /admin/plans price sync bug + inline price edit + Cmd+K palette. **Disipline (yeni §40.4 ek — admin save → marketing revalidate)**: Admin write endpoint'i public marketing copy etkiliyorsa 4-katmanlı defansif invalidation zorunlu: (i) `revalidatePath(<concrete>)` her locale için, (ii) `revalidatePath('/[locale]/<path>', 'page')` dynamic segment fallback, (iii) response'ta `Cache-Control: no-store, must-revalidate` (admin client refetch fresh data alsın), (iv) public REST endpoint'in `s-maxage` TTL'i admin değişiklik frekansına uygun (10-60s; ISR ile redundant ama defansif). **Disipline (yeni §40.3 ek — inline edit pattern)**: List row'larında sık değişen tek-field state için inline edit (Notion/Stripe paterni). Required vs optional field ayrı handle: required boş submit revert; optional boş submit null (clear override semantic). Auto-focus + select on edit start, Enter/blur commit, Esc revert. Loading state per-row + success toast (downstream impact bilgisi, örn. "marketing'de 30s içinde yansıyacak" — admin "değişmedi" hissi). **Disipline (yeni §40.3 ek — Cmd+K palette mount pattern)**: Tek palette instance + CustomEvent dispatch (CLAUDE.md §38.D) ile çoklu trigger noktası. Desktop topbar + mobile sidebar buttons aynı CustomEvent (`buaze:<panel>-search-open`) dispatch eder; palette tek listener. Fragment root + palette mount OUTSIDE responsive-hidden div (mobile'da display:none gizlerse listener çalışmaz). (Ayrıntı: git log.)
- §38.218 — Stage 138 (PR TBD) Lemon Squeezy Wave 2 — spec audit + 3 API endpoint + admin variant mapping + owner UI CTAs. **Disipline (yeni §44.4+ ek — webhook idempotency single source of truth)**: Self-service action endpoint'leri (cancel/reactivate) Lemon Squeezy çağrısı sonrası DB row'u **preemptive update ETMEZ** — webhook handler 1-2 saniye sonra zaten doğru state'i write eder, double-write drift kaynağı. UI optimism için endpoint response'una `cancelledAt`/`endsAt`/`renewsAt` field'ı dön ama DB tek source webhook. **Disipline (yeni §44.3 ek — JSON:API request shape kanonik)**: Yeni LS endpoint helper'ı eklerken (örn. updateSubscriptionItem) SDK source paterniyle bire-bir hizalan: `{ data: { type, id?, attributes: {...snake_case}, relationships?: {...} } }`. JS SDK `convertKeys` camelCase→snake_case bizde yok — boundary'de manuel snake_case yaz (örn. `test_mode`, `checkout_data`, `product_options`). camelCase boundary'de gönderilirse LS sessizce field'ları drop eder. **Disipline (yeni §44.9 ek — UI 3-state CTA pattern)**: Self-service abone management UI'larında her zaman 3-state branch: (1) no sub → upgrade CTA + /pricing link, (2) active → manage + cancel ikilisi, (3) cancelled-pending grace period → reactivate + "scheduled" caption. cancelAtPeriodEnd flag boolean, edge case değil — UI default state machine. **Yapma**: subscription cancel sonrası DB row update preemptive yapma (webhook tek source). Marketing /pricing checkout butonlarını henüz `/api/billing/checkout`'a bağlama (sonraki PR scope — owner BillingReadOnlyCard'tan link şu an yeterli). Test mode + production mode kombinasyonunda forceTestMode kullanma… (Ayrıntı: git log.)
- **(Stage 140 §38.220'de tamamen kaldırıldı — Dodo Payments'a geçildi. Aşağıdaki Stage 137-139 Lemon Squeezy referansları tarihsel kayıt için korunmuştur, kod artık main'de yok.)**
- §38.217 — Stage 137 (PR TBD) Lemon Squeezy billing foundation — schema + lib + webhook handler + idempotency table + 11 event taxonomy + tests. **Disipline (yeni §40.4 ek — webhook signature + idempotency)**: External webhook handler 3 garantili adım — (i) raw body BEFORE JSON parse (signature exact bytes), (ii) HMAC timing-safe verify (length check first, Buffer.from('hex') try/catch, timingSafeEqual same-length required), (iii) payload hash dedupe via DB UNIQUE constraint (P2002 catch + increment counter, NEVER manual lookup race). Yeni provider için bu 3 adım kanonik. **Yapma**: signature verify atlayıp dispatch'e geçme (fake event → ücretsiz Pro tier mount, security CRITICAL); subscription_cancelled'da DB row silmek (LS cancel = scheduled, owner dönem sonuna kadar erişim); failed handler'da 500 dönmek (LS retry storm); LS amount field'ını MAJOR unit olarak saklamak (LS… (Ayrıntı: git log.)
- §38.216 — Stage 136 (PR TBD) Marketing polish bundle — restoran wording / panelde-nokta / ToastRow card / SectionDivider kompakt / FooterLiveTicker nosnippet. **Disipline (§40.3 ek — hero h1 + h2 noktasız)**: Modern marketing hero h1 + h2 başlıklarında sondaki nokta KALDIRILMALI (Apple/Linear/Stripe pattern). Kullanıcı talebi Stage 136 §38.216 ile pivot edildi; yeni hero/h2 yazılırken nokta KOYMA. **Disipline (§40.4 ek — data-nosnippet pattern)**: SERP snippet'ten gizlemek istediğin dinamik/rotating live content (footer ticker, "az önce çıkan yorum" feed) için `data-nosnippet` attribute root wrapper'a. Visual + SR semantic intact; sadece Google snippet'inde excluded. `aria-hidden` SR'ı bozar (SR kullanıcı içeriği duyamaz); `data-nosnippet` doğru pattern. (Ayrıntı: git log.)
- §38.215 — Stage 135 (PR TBD) Marketing Reputation OS — audit + surveys polish + sitemap priority + feature inventory audit. **Disipline (yeni §40.7 ek — feature page polish 4-item checklist)**: yeni feature detay sayfası eklendiğinde veya mevcut sayfada UX iyileştirmesi yapılacağında 4 kanonik polish item kontrolü — (i) hero h1 cascade `text-[40px] sm:text-[56px] md:text-[52px] lg:text-[76px]` (mobile + smooth cascade + desktop weight), (ii) hero mockup mobile `max-w-[440px] mx-auto sm:max-w-none` (portrait overflow önleme), (iii) AEO H2 pull quote accent (`<blockquote>` border-l-[3px] border-[#C6F24E] + bg-[#EAF9B8]/30 + medium-weight text — featured snippet + visual divider), (iv) sektör cross-link… **Yapma**: 4 polish item'ı tek sayfaya uygulamak yerine farklı sayfalara dağıtma (premium SaaS consistency için tüm feature sayfalarda paralel uygula — Stage 135 audit + surveys başlangıç, gelecek session kalan 4 feature sayfasını sıralı kapatır). Hero mockup `max-w-none` mobile için kullanma (overflow… (Ayrıntı: git log.)
- §38.214 — Stage 134 (PR TBD) Marketing Reputation OS suite — 3 owner panel feature için marketing parity (detay sayfaları + navbar + anasayfa section). **Disipline (yeni §40.4 ek — marketing/panel parity pattern)**: Yeni owner panel feature backend'i tamamlandığında (örn. Stage 100 audit + §38.199 campaigns) marketing parity zaman zaman defer edilir; bu PR sonradan kapatmanın kanonik formu. Çekirdek 4-adım: (i) `/features/<slug>/page.tsx` mevcut paterni (review-management) klonla — hero + AEO H2 + operating loop + spec + FAQ + CTA, (ii) navbar `productCol1` array'ine yeni item ekle (icon + sub label TR/EN), (iii) anasayfa 3-step sonrası "suite" section'a 3-card grid (eğer 3+ feature varsa) veya tekil card mevcut bento'ya… **Yapma**: yeni feature için translations.ts'ye key ekleme (mevcut feature pages 0 key kullanır); navbar'a yeni dropdown column ekleme (mevcut FEATURES sütunu 8 item'a kadar kabul eder); anasayfada yeni section koymadan navbar'a eklemek (UX gap — nav'dan tıklayan kullanıcı detail page'e iner, ama "anasayfada… (Ayrıntı: git log.)
- §38.213 — Stage 133 (PR TBD) Panel fit audit + embed observation removal. **Disipline (yeni §40.4 ek — embed observation pattern)**: SaaS panel'inde "feature × kim/nerede kullanıyor" gözlem UI'larını kullanıcı talebi olmadan ekleme — bilgi asimetrisi (operator vs end-user) güven kırıcı. Buaze pozisyonu "tool, gözetim değil"; feature backbone (tracking endpoint + DB schema) çalışmaya devam, isteyen ileride opt-in analytics ekleyebilir. **Disipline (yeni §40.10 ek — type union sync)**: Yeni page wrapper max-width değeri (Stage 132 tarzı sweep) eklendiğinde `SkPageShell.max?` union'ını da ZORUNLU güncelle (TypeScript invariant). `ignoreBuildErrors: true` (CLAUDE.md §2) bu drift'leri sessizce gizler — type definition + actual usage parity manuel garantide olmalı. **Yapma**: Embed/analytics observation UI'ını operator için "transparency" amacıyla yeniden ekleme (kullanıcı net "isteyen kullansın" dedi). Audit agent'ın "4-col → 5-col" gibi card-count uyumsuz grid önerilerini direkt uygula (design intent verify zorunlu). Stage X sweep'inde type union güncellenmediği… (Ayrıntı: git log.)
- §38.212 — Stage 132 (PR TBD) Panel layout max-width modern SaaS tier (1280/1440/1600). **Disipline (yeni §42.3 modern SaaS tier)**: yeni panel sayfası eklerken **1280 (narrow) / 1440 (default) / 1600 (data-dense)** kullan. Tailwind `max-w-{7xl|6xl|5xl|4xl}` alias'ları ASLA — arbitrary pixel value tercih (pixel-bouncing önleyici). Loading.tsx max prop'u page.tsx wrapper class'ı ile birebir parity (CLS=0, §40.10). Intentional narrow (640 error + 920 wizard) korunur, override talebi closure log'da gerekçesiyle belgelenmeli. **Yapma**: deprecated max-width (1100/1200/1400) yeni callsite'da yazma. Tier hierarchy'yi tek değere indirme (narrow form'lar 1600'de çok geniş hisseder). Marketing sayfalarına panel tier'ı uygulama (marketing kendi `max-w-[1100px]` 64ch readability pattern'ini kullanır, ayrı concern). Page wrapper class'ı… (Ayrıntı: git log.)
- §38.210 — Stage 130 (PR #714) Team list shape drift + missing UI fields in defensive select. **Disipline (yeni §40.4 ek — multi-consumer response shape contract)**: Aynı endpoint birden fazla component'i besliyorsa, response shape contract'ı **tek source-of-truth** olmalı. Defansif multi-shape parser (`data` / `data.data` / `data.members` cascade) drift-tolerant ama kanonik shape comment ile dokümante edilmeli. Yeni consumer eklerken endpoint response shape grep'lenmeli (`grep -rn "fetch.*api/team"` paterni) — header counter vs list rendering gibi paralel akışlarda drift tipik. **Defensive select kuralı**: backend `select` clause "ALL UI-needed projections in, ALL sensitive… **Yapma**: UI'da kullanılan field'ı backend select'inden çıkarma (silent functional gap — UI null/undefined ile çalışmaya devam eder, owner edit modal boş alanlarla açılır). Header counter ile list rendering'i farklı shape parser'larla okutmak (drift kaynağı, header doğru list boş). Sensitive field'ı… (Ayrıntı: git log.)
- §38.209 — Stage 129 (PR #713) Google Business quota resilience — cache TTL strategy overhaul + negative cache + exponential backoff. **Disipline (yeni §40.4 ek — cache TTL strategy for project-shared API quota)**: Proje-geneli API quota (Google Business, Anthropic API, vb.) altında çalışan endpoint'lerde **cache TTL quota window'undan uzun olmalı**: ratio ≥ 2x güvenli (CACHE_FRESH_SECONDS ≥ 2 × quota_window_seconds). Aksi halde aynı dakikada 2+ user cache miss → 2+ Google call → quota burn → infinite loop. **Negative cache zorunlu**: empty response (no results) durumunda DA TTL respect et — `accounts.length > 0` gate gibi koşullar "no results" response'unu hiçbir zaman cache hit yapmaz → her request Google'a gider → quota… **Yapma**: Cache TTL'i kısa tutmak ("data fresh kalsın") — proje-geneli quota'lı API'lerde freshness < availability. Cache HIT ratio yüksek tutmak owner deneyimini iyileştirir, dakikalık veri fark etmez. Empty response'u cache'lememek ("belki sonraki request veri getirir") — quota window içinde belki false… (Ayrıntı: git log.)
- §38.208 — Stage 128 (PR TBD) Google reviews sandwich hint kart koşulunu kaldır — countdown-blocked UX bug fix. **Disipline (§40.4 ek — UI gating + state derived conditions)**: Smart fallback CTA'ları **passive state event'lerine bağlı tutma** (`hasX` flag countdown'a bağlıysa kullanıcı pasif bekler). CTA görünürlüğü kullanıcının **şu an** gördüğü duruma bağlı olmalı (banner var + data boş = direkt alternative sun). Auto-retry tetiklenmesi ek bir gateway olmamalı — eğer eklenirse copy variant ile zenginleştir (örn. "Auto-retry de denedi" vs "Direkt alternative"). (Ayrıntı: git log.)
- §38.207 — Stage 127 (PR TBD) Google reviews auto-retry sonsuz loop fix + manuel intervention hint. **Disipline (yeni §40.4 ek — auto-retry self-reset antipattern)**: Tek-seferlik auto-retry pattern'inde **reset trigger'ı asla auto-retry kendisi olmamalı**. Auto-retry'ın doğası "kullanıcı manuel intervention etmesin diye 1 deneme" — kendini sıfırlarsa "tek-seferlik" anlamını kaybeder ve recursive loop'a düşer. Reset noktaları: (i) mount + scope change (restaurant ID değişimi), (ii) explicit manual button click, (iii) external trigger (OAuth callback success). Auto-retry kendisi → asla. **Smart fallback hint pattern**: auto-retry kullanıldı ama sonuç boş ise, banner içine değil… (Ayrıntı: git log.)
- §38.206 — Stage 126 (PR TBD) Google reviews empty state — CTA hierarchy flip + smart "Bu hesapla devam et" akışı (gerçek dünya gözlemi). **Disipline (§40.4 ek — empty state CTA hierarchy gerçek dünya gözlemi)**: Empty state'lerde **CTA hierarchy product team'in mental model'ine değil, gerçek kullanıcı niyetine göre kurgulanmalı**. Örn. Google Business "no accounts" durumu: product team default varsayım "user yeni profil yaratacak" → "Create profile" primary CTA önerebilir. Gerçek dünya: kullanıcı zaten Business Profile sahibi, sadece farklı hesapta. Bu yüzden "Switch account" primary, "Create profile" tertiary. Empty state'in PRIMARY CTA'sı kullanıcının %80 senaryosunu çözmeli, edge case'ler (no-op, opposite intent)… (Ayrıntı: git log.)
- §38.205 — Stage 125 (PR TBD) Google reviews empty state — false-positive fix + Pulse lime UX + OAuth account switcher. **Disipline (§40.4 ek — Google API rate limit + empty state)**: Quota fail (200 + warning + cache empty) durumlarında "no data" semantic'li final-state mesajlar (e.g., "no business", "no location", "no reviews") **suppressed kalmalı** — sadece quota uyarısı (sarı banner + countdown) gösterilir. Empty state mesajı yalnız `source !== 'empty'` + `retryAfter === null` koşullarında doğru karar veir. Aksi halde owner false-positive "yok" mesajı görür, ürünün gerçek durumunu sorgular. OAuth flow'larında **multi-account scenario** için `prompt=select_account` opsiyonel değil zorunlu… (Ayrıntı: git log.)
- §38.204 — Stage 124 (PR TBD) OG image build hotfix — Stage 123 `new URL(import.meta.url)` paterni Vercel production build'i kırdı. **Disipline (§40.4 ek — Next.js dynamic OG route + static asset)**: Vercel serverless'ta `opengraph-image.tsx` dynamic route + `process.cwd() + 'public/...'` YASAK (`public/` runtime'da resolve etmez). Alternatif YASAK: `new URL(..., import.meta.url)` + co-located asset (webpack PNG asset module rule yok, build pre-render fail). DOĞRU: Static PNG'yi `public/images/` altında tut + layout metadata `openGraph.images = '/images/X.png'` (Vercel CDN-served, her zaman 200 PNG döner). Dynamic OG route sadece ImageResponse + JSX template generation için (runtime SVG/canvas) gerekli… (Ayrıntı: git log.)
- §38.203 — Stage 123 (PR TBD) Vercel production logs audit + 5 fix bundle. **Disipline (yeni §40.4 ek — Vercel runtime log noise discipline)**: (i) Caller-side handled error (timeout fallback, missing optional input) `console.error` + `captureException` YERİNE `console.warn` + `captureMessage` warning-level kullan — Vercel `level=error` filter false-alarm spam'i önler. Real error sinyali korunmalı (network down, auth missing). (ii) Public path'lerde recaptcha token optional ise client tarafında `getRecaptchaToken(...)` fire-and-forget + `keepalive: true` paterni — UX bekletmez, backend log noise sıfırlanır, redirect senaryolarında request kaybolmaz. (iii)… (Ayrıntı: git log.)
- §38.202 — Stage 122 (PR TBD) Owner panel pixel-perfect layout sweep. **Disipline (yeni §40.4 ek — panel select migration scope policy)**: Native `<select>` → PulseSelect migration kuralı 2 istisnayı kabul eder — (i) dark theme container içindeki select (PulseSelect light-tabanlı, dark variant ayrı PR scope), (ii) uncontrolled form select (`name` + `defaultValue` submit-based, controlled state paterniyle compatible değil). Her iki istisna closure log'da gerekçesiyle belgelenmeli; toplu kural ihlali değil, scope creep önleyici disipline. (Ayrıntı: git log.)

- §38.201 — Stage 121 (PR #704) Google Business connection — 7 finding fix bundle. **Disipline (yeni §40 ek — at-rest token encryption pattern)**: (i) Format prefix (`v1:`) zorunlu — version migration için, (ii) Key-missing graceful (production'a güvenli rollout, ops Sentry uyarısı görsün), (iii) Plain text backward-compat decrypt path (lazy migration, schema değişikliği gerekmez), (iv) Decrypt fail Sentry capture + throw (corruption detection, sessizce yutma yasak), (v) Tek konum: helper'da inline message map, abstraction zorlamayalım (§7). (Ayrıntı: git log.)
- §38.200 — Stage 120 (PR TBD) Canonical billing parity + owner campaign template auto-seed. **Disipline (§40 ek — canonical billing parity)**: marketing /pricing kart + admin /admin/plans editör + admin per-member billing modal + admin /admin/billing özet + owner BillingReadOnlyCard **aynı 3 source-of-truth kaynağından** beslenir: (i) `SubscriptionPlan` tablosu (tier definition), (ii) `BillingSubscription.subscriptionPlanId` (tier link) + `billingCycle` (monthly/yearly), (iii) `resolveBillingAmount` helper (cycle-aware amount resolver). Yeni billing UI/endpoint eklerken **canonical helper'dan geç** — manuel hesap YASAK. **Yapma**: marketing'de `priceYearly × 12` (rounding-safe değil); admin modal'da hardcoded plan tier listesi (DB-driven catalog kullan); subscription'da `plan` field'ını tier ismi gibi yorumlama (sadece lifecycle/cycle bucket). (Ayrıntı: git log.)

- §38.199 — Stage 119 (PR TBD) Customer campaign templates — sektör-aware catalog + admin/owner bridge. **Disipline (§40.4 ek — sektör-aware catalog pattern)**: yeni sektör-aware catalog ekleneceğinde 3 garantili adım — (i) tek source-of-truth seed data file (CLI + admin trigger + GET fallback aynı array'i tüketsin), (ii) admin/owner boundary net (admin global yönetir + owner kendi private library + cross-domain CRUD 403 reject), (iii) compliance check zorunlu (CLAUDE.md §19.1.1 + §35.8 + §35.9 — review-gating wording / fake metrics / customer agency). **Yapma**: admin endpoint'inden owner template'ine PATCH (cross-domain ihlali). Owner template'i `isPublished: true` default ile create etme (private library, global picker'a sızar). Seed override'ında `isPublished` reset (admin custom unpublish kararını silmek). Owner UI'da sector picker'ı zorunlu yapma… (Ayrıntı: git log.)

- §38.198 — Stage 118 (PR TBD) Mail brand cleanup + visual breathing room. (Ayrıntı: git log.)

- §38.197 — Stage 117 (PR TBD) Mail system audit — overlap + link drift + mobile guard + cron clustering. (Ayrıntı: git log.)

- §38.196 — Stage 116 (PR TBD) Mail system Wave F — MailDeliveryLog audit table + every sender wired with template name. **Disipline (§40.4 ek — audit log pattern)**: (i) telemetri write fail mail send'i bloklamaz (swallow + Sentry), (ii) Subject / HTML / IP YAZILMAZ tabloya — recipient + template + status + minimal metadata yeter, (iii) her exit path log yazmalı (success path unutulursa "kaybolan mail" forensik query'sinde miss). (Ayrıntı: git log.)

- §38.195 — Stage 115 (PR TBD) Mail system Wave D — new-device-login fuzzy fingerprint. **Disipline (§40.4 ek)**: device fingerprint pattern 3 prereq — (i) fuzzy match window (UA major + IP /16) — strict eq false-positives üretir, browser-only IP signal kaybeder, (ii) first-session skip — `priorAny === 0` durumunda alert fire ETME (UX bug), (iii) human-readable device label (Chrome 120 · 88.123.x.x) mail body'sinde, raw UA + full IP göstermek privacy/length sorunu. **Yapma**: Refresh endpoint'ten `isNewDevice` alert fire etme (token renewal, yeni cihaz değil). Register endpoint'ten alert (hesap yeni, baseline yok). Full IP veya full UA mail body'sine yazma (KVKK §13.9 IP retention disipline'i). (Ayrıntı: git log.)

- §38.194 — Stage 114 (PR TBD) Mail system Wave C — lifecycle expansion (qr-no-scans + rating-drop + first-reply + data-export). 4 yeni template, 2 yeni cron, 2 yeni sync trigger. **Disipline (§40.4 ek)**: weekly threshold-based alert akışlarında 3 prereq — (i) statistical floor (minimum review count) — düşük volume restoranda single review noise alert'lemez, (ii) overlapping baseline yasak — current window baseline'a dahil olamaz (self-dampening), (iii) cooldown ≥ baseline window — aynı sinyalden iki kere fire etme. **Yapma**: cron throttle'sız send (Resend 10/s, 120ms safe). Lifetime cooldown'a sync trigger'da `record-then-check` yapma — `alreadySent` check her zaman send'den önce. Statistical floor'u kaldırma — 1-2 yorumlu restoran rating drop alert spam'ler. (Ayrıntı: git log.)

- §38.193 — Stage 113 (PR TBD) Mail system Wave B4 — account deletion flow (30g grace + cancel-by-token + cron). **Disipline (yeni §40.4 ek)**: destructive lifecycle action akışlarında 3 garantili adım — (i) state mutation `$transaction`'da kilitle (kısmi state'i önle), (ii) session revoke + token mint + mail send + (varsa) UI redirect 4sn buffer ile arka arkaya, (iii) cancel path her zaman idempotent + token timing-attack hygiene (geçersiz/expired generic mesaj, token varlığı leak edilmez). **Yapma**: cron'u in-app cancel path'ine bağlama (cron path independent, in-app fail durumu cron'u etkilemez). Token'ı in-app cancel'da kullanma (auth zaten yeterli). UI'da modal yerine native confirm — destructive action 30g geri-alınabilir olduğu için modal overhead'i gereksiz. (Ayrıntı: git log.)

- §38.192 — Stage 112 (PR TBD) Mail system Wave B — security + team + activation sync triggers. (Ayrıntı: git log.)

- §38.191 — Stage 111 (PR TBD) Mail system audit + Wave A cron hardening + lifecycle opt-out + orphan toggle removal. **Disipline (yeni §40.4)**: Cron için per-row isolation paterni 3 kontrol içerir — (i) outer `try` mail send'i değil **fetch-compute-send**'in tamamını sarmalı; (ii) Prisma fan-out `Promise.all` yerine `prisma.$transaction([...])` ile single-connection (§40.1); (iii) fail path'inde `notifyOpsOfMailFailure` (kullanıcı-facing kritik mail için, §21.33). Yeni opt-out field eklerken **negatif schema field ↔ pozitif UI toggle** paterni: DB `disable*` / UI `receive*` çift-yönlü inversion form boundary'sinde yapılır (her toggle'ı "ON = enabled"… (Ayrıntı: git log.)

- §38.190 — Stage 110 (PR TBD) Auth redirect loop hotfix — login/register sayfaları da `verifyUserTokenForLayout` kullanmalı. **Disipline (§40.4.A genişletme)**: "zaten giriş yapmış mı?" kontrol eden HER sayfa (login/register/oauth callback redirect target'ları) layout ile **aynı** auth verifier'ı kullanmalı. Asimetrik gate redirect loop riski. Yeni page eklerken kontrol et: page hem login-redirect (token varsa dashboard'a) hem auth-required (token yoksa login'e) mantığı varsa, ikisi de `verifyUserTokenForLayout` / `verifyAdminTokenForLayout` üzerinden gitmeli. (Ayrıntı: git log.)

- §38.189 — Stage 109 (PR TBD) Audit API 401 — dashboard/admin layout session check parity. **Disipline (§40.4.A genişletme)**: yeni server-side layout/page eklerken auth gate için bare `verifyJwt` KULLANMA — `verifyUserTokenForLayout` veya `verifyAdminTokenForLayout` tercih et (API gate ile parity zorunlu). `verifyUserTokenForLayout` tier matrix `isUserSessionRevoked` ile parity tutmak ZORUNDA — birinin değişmesi diğerini de değiştirir, aksi halde 401-spam bug'ı yeniden çıkar. (Ayrıntı: git log.)

- §38.188 — Stage 108 (PR #677) Owner + admin panel perf sweep — Promise.all → $transaction batch + cache headers + defensive select + redirect dynamic removal. (Ayrıntı: git log.)

- §38.187 — Stage 107 (PR #677) Marketing perf sweep — orphan asset purge + survey CSS extraction + BuazeLogo decoding. (Ayrıntı: git log.)

- §38.180 — Stage 100 (PR TBD) Admin Denetim Merkezi seed expansion + UI trigger. (Ayrıntı: git log.)

**Out-of-scope**: per-sektör selective seed (sadece health yükle), seed'i geri al (manuel DELETE mevcut), EN locale çevirileri, Vercel cron otomatik koşum. tsc + lint clean.

- §38.179 — Stage 99 (PR TBD) Admin Denetim Merkezi genişletme (stats dashboard + question builder + sidebar IA). (Ayrıntı: git log.)

- §38.178 — Stage 98 (PR TBD) QR template PNG/PDF download capture timing fix. (Ayrıntı: git log.)

- §38.177 — Stage 97 (PR TBD) Panel dropdown + toggle unification (Foundation + demo). (Ayrıntı: git log.)

- §38.176 — Stage 96 (PR TBD) Team invite acceptance wizard + cross-tenant guard. (Ayrıntı: git log.)

- §38.243 — Stage 161 (PR #763) Google Places anında bağlama + analiz, Denetim Merkezi / Anketler / Menü sadeleştirme. **Disipline**: (i) Places içeriği saklanmaz, her faturalı çağrı `reservePlacesCall` ile rezerve edilir (§40.4-J); (ii) düzenleme uçları mevcut soru/seçenek id'lerini korur, kayıp silmeyi onaysız yapmaz; (iii) puan hesabı tek saf modülde, panel puanları 0-100 gösterir (saklama 0-10000). (Ayrıntı: git log.)

- §38.244 — Stage 162 (PR #764) Google Faz 2 + anket/denetim küçük sorunları. **Disipline**: (i) kardeş bileşenlere aynı `key` verme (iki bileşen aynı id'yi kullanıyorsa önek ekle); (ii) sunucu bileşeninde `useSearchParams` kullanan istemciyi `Suspense` içine al; (iii) `useEffect` ile bir kez çalışacak isteği StrictMode çift çağrısına karşı `ref` ile koru; (iv) sürekli geçerli ama koşullu düzen (genişlik + yükseklik) için `[@media(...)]:` değişkenini kullan, tek bir sabit sorguyla JS tarafını eşle. (Ayrıntı: git log.)
- §38.246 — Stage 164 (PR TBD) Kurgusal sayfaların silinmesi (SEO). (Ayrıntı: git log.)
- §38.247 — Stage 165 (PR #769) "Site Google'da çıkmıyor": kök 404'teki `headers()` tüm siteyi dinamiğe çeviriyordu, metadata `<body>` sonundaydı, sitemap'te ana sayfalar yoktu (kurallar §35.12.3); anasayfa metni doğrulanabilir hale getirildi; unvan admin `COMPANY_NAME`'e bağlandı, küfür engeli + e-posta sorumluluk reddi (§47); sektör/özellik sayfası metinleri ertelendi (§38.A). Ayrıca CLAUDE.md sıkıştırıldı: uzun aşama kayıtları ilk cümle + "Disipline/Yapma" kurallarına indirildi (ayrıntı git log). **Operatör**: admin'de COMPANY_NAME/COMPANY_ADDRESS'e laffogato.net'teki unvanı gir; deploy sonrası GSC'de sitemap'i yeniden gönder.
- §38.248 — Stage 166 (PR TBD) Sektör sayfalarındaki doğrulanamayan rakamlar (+%184, %91, 8.2→9.1, "~%85 özel kanalı tercih eder", "üst sıralara çıkarsınız", kurulum dakikaları) ürün gerçekleriyle değiştirildi; `SolutionPageLayout` varsayılanı ve kohort dipnotu güncellendi. **Disipline**: rakam kutusuna yalnız ürünün kendisinden doğrulanabilen değer (platform sayısı, deneme süresi, tema sayısı, saklama süresi); sonuç vaadi (artış %, puan, süre) yok.
- §38.249 — Stage 167 (PR TBD) Denetim Merkezi sihirbazı + yanıt risk kapısı + menü kurulum sihirbazı. (i) Owner `AuditBuilderClient` tek sayfadan 3 adımlı sihirbaza döndü: **Başla** (sıfırdan Kontrol listesi / Test + ad + dil tek kartta; altında işletme sektörüne göre 4 hazır şablon → `?from=` ile 2. adımda açılır, `new/page.tsx` `key` ile yeniden kurar) → **Maddeler** → **Yayınla** (özet + düzenle kalemleri, açıklama, geçme puanı, ek ayarlar). "İleri" yalnız o adımı doğrular, kaydet ilk hatalı adıma döner (`firstErrorInStep` / `stepForTarget` / `pickStarterTemplates`, `tests/audits-wizard-steps.test.ts`). Düzenle modunda adımlar serbest, "Kaydet" her adımda. Adımlar `hidden` ile gizlenir (madde listesinin iç durumu korunur). (ii) Admin `CreateTemplateWizard`: Kimlik → **Sorular** (`AuditQuestionList`, owner ile aynı) → Puanlama & özet; şablon sorularıyla birlikte taslak oluşur; native select → `PulseSelect`; `closeGuard`. (iii) Yanıt e-postası / Google yanıtı risk kapısı (§48). (iv) Menü: `MenuStarter` → `MenuSetupWizard` (§12.1); `applyStarterPreset` yerine `createMenuFromSetup` (kategori + toplu ürün sırayla, ilk hatada durur). (v) Ortak `WizardSteps` primitive'i (§23.3). **Disipline**: sihirbaz adımlarında state'i kaybetmemek için adım içeriğini `hidden` ile gizle (koşullu render değil); doğrulama "İleri"de yalnız o adım, kaydette tümü + ilk hatalı adıma odak; boş durum sihirbazı görünürken aynı adımları gösteren ikinci bir yönlendirici (durum şeridi) gösterme.
- **Chat prompt history (Stage 167)**: 2026-11-08 kullanıcı: *"Panellerseki denerim merkezini daha kolay ui uz ve wizard yap ayrıca kötü yoruma mail yollarken uygunsuz harfleri vs bizi eiske atacak her hardi engelle vw mail gönderilemesin. Sonra menü kısmının wizardını da geliştie ve maine push et"*. Yorum: "uygunsuz harfler" hem uygunsuz kelimeler hem görünmeyen / başka alfabeden benzer / süslü harfler olarak ele alındı. Hukuki/disipline override yok.
- §38.250 — Stage 168 (PR TBD) Panel shadcn teması + franchise geçişi + Platform Bağlantıları + işletme yönetimi. (i) Panel tipografisi Geist / Geist Mono (`src/lib/panel-fonts.ts` + `PanelTheme`, yalnız panel layout'larında), `bz-*` sınıfları `:root:has(.bz-panel)` ile shadcn yoğunluğuna çekildi (8px düğme, 12px kart + ince gölge, segment sekmeler, düz tablo başlığı, 10px menü); `PageHeader` başlık ölçeği küçüldü; kenar çubuğu öğeleri 8px + aktif öğede lime ikon (dış lime şerit kalktı); üst çubuk `h-14` tek satır ekmek kırıntısı. (ii) `BusinessSwitcher` (kenar çubuğu, daraltılmış kenar çubuğu, masaüstü + mobil üst çubuk tek bileşen): arama (5+), son kullanılanlar (6+), klavye, "İşletmeleri yönet / Yeni işletme ekle"; eski daraltılmışta açılmayan dropdown + iki `PulseSelect` kaldırıldı. (iii) `/dashboard/restaurants` kart ızgarası → sıralanabilir franchise tablosu (30 gün yorum + puan, bekleyen düşük puan, platform sağlığı, son yorum, "Panele geç", satır menüsü, "Dikkat" sekmesi; mobilde kart). (iv) Platform Bağlantıları "Tüm işletmeler" matrisi + sosyal linki diğer işletmelere uygula (§19.4.6). (v) Admin + owner üst çubuk flex item olduğu için uzun sayfada 37px'e eziliyordu → `shrink-0`. **Disipline**: panel-özel görsel değişikliği `bz-*` sınıfının kendisine değil `:root:has(.bz-panel)` kapsamına yaz (pazarlama / `/r` aynı sınıfları kullanır); flex sütun içindeki sabit yükseklikli çubuklara `shrink-0`; işletme listesi gösteren yeni yüzeyde `BusinessSwitcher` / `business-switcher.ts` yeniden kullan.
- **Chat prompt history (Stage 168)**: 2026-11-08 kullanıcı: *"paneldeki  https://github.com/shadcndashboard/shadcndashboard bu shadcnyi kullan yazı tipi vs ve component elementleri sistemimize uygun şekilde geliştir ve platform bağlantılarını daha iyi yapıp franchise'lar içinde geçişleri ve sistemi daha klaylaştır ayrıca yönetimi de kolaylaştırıp maine gönder"*. Yorum: referans repo (Vite + base-ui) bağımlılık olarak eklenmedi; yazı tipi (Geist) ve bileşen ölçüleri Pulse renkleriyle panel kapsamında uygulandı. **Disipline override**: §11 font listesi panel için Geist ile değişti (kullanıcı kararı; pazarlama aynı kaldı).
- §38.251 — Stage 169 (PR TBD) Admin franchise yönetimi + çakışma temizliği. (i) `/admin/restaurants`: üç sekme satırı (plan / menü / durum) tek araç çubuğuna indi (görünüm sekmesi + arama + 3 `PulseSelect`); "İşletmeler" görünümü masaüstünde tablo (sahip sütunu + "N işletme · hepsini gör"), mobilde kart; yeni "Franchise'lar" görünümü (`?view=franchise`, `src/lib/admin-franchise.ts` `groupByOwner`) sahip başına grup kartı: işletme/yorum/puan/menü özeti, grup onay kutusu ile zincirin tüm şubelerini seçip toplu duraklat / özellik aç-kapat, "Sahip" / "Şube ekle" (oluşturma formu sahip dolu açılır) / "Listele"; sahip filtresi `?owner=` → API `ownerId` (admin `GET /api/restaurants`, kapsam korunur). Satır menüleri elle konumlanan sabit menü yerine `PulseMenu` (Radix, çakışma algılamalı); oluşturma formundaki iki yerel `<select>` → `PulseSelect`. (ii) `/admin/members`: başlıkta tek ana düğme + "Diğer" menüsü (yenile / CSV / toplu mail), satırda "Düzenle" + menü (detay / fatura / işletmelerini gör), işletme sayısı franchise filtresine bağlı, siyah tablo başlığı sade başlığa döndü. Sahip detayı "İşletmeler" sekmesinde "İşletmeler tablosunda yönet". (iii) `/admin/restaurants/[id]`: aynı sahibin şubeleri arasında "Şube" seçici + "Zincirin tüm şubeleri"; 24px kartlar `bz-card`; yapışkan kaydet çubuğu mobilde alt menünün üstünde. (iv) Çakışmalar: mobil alt menü (owner + admin) yarı saydam cam yüzey yüzünden arkadaki metni gösteriyordu → düz beyaz hap + arkasında sayfa renginde tam genişlik bant (yalnız hap dokunma alır); `PanelSelectionBar` masaüstünde tek satır ve görünürken sayfa sonuna boşluk bırakır (`reserveSpace`, admin yorumlar kendi kaydırma alanı olduğu için kapalı). Playwright ile tüm admin + owner sayfalarında otomatik çakışma taraması: masaüstünde 0 bulgu; mobilde yalnız geliştirme aracı (React Query simgesi). **Disipline**: satır işlemleri için yeni menüde `PulseMenu` kullan (elle `position: fixed` hesabı yok); sabit alt öğe (seçim çubuğu, yapışkan kaydet) mobilde `bottom-[calc(var(--dash-bottom-nav-h)+12px)]`; çok-işletmeli sahibe ait yeni admin yüzeyi `?owner=` / `groupByOwner` kullanır.
- **Chat prompt history (Stage 169)**: 2026-11-08 kullanıcı: *"admin paneli de aynı şekilde franchise yönetimine göre geliştir ve overlapleri vs basit kullanım yap temiz bir kulalnım olsun maine gönder"*. Yorum: "franchise" = birden çok işletmesi olan sahip hesabı; "overlap" için otomatik tarama + ekran görüntüsü, gerçek sorun mobil alt menünün saydamlığı ve seçim çubuğuydu. **Disipline override**: Stage 60 §38.141 cam efektli (glassmorphism) alt menü hapı düz beyaz yüzeye çevrildi (kullanıcının çakışma şikâyeti).
- §38.252 — Stage 170 (PR TBD) Owner paneli sadeleştirme (admin ile aynı kurallar, §49 "Owner sayfa düzeni"). 11 sayfa grubu (ana panel, yorumlar, Google, analitik, müşteriler, QR, menü, denetim, anket, ayarlar, işletme/platform) iş akışıyla uygulandı, ayrı ajanlarla gözden geçirildi ve düzeltildi. Öne çıkanlar: sayfa içi işletme seçicileri kaldırıldı (Google, analitik, anketler, platformlar, QR); başlıklarda tek ana düğme + "Diğer"; yorumlarda "Diğer filtreler" penceresi yerine aç-kapat çipleri, detayda tekrarlanan zaman çizelgesi ve yıldız şeridi yok; müşterilerde filtreler anında uygulanır; analitikte tek araç çubuğu, "Rapor indir", günlük dağılım seçili döneme göre, NPS alt metni kelimelerle; QR listesi sunucudan gelir, satırda "PNG" + "…"; menü oluşturucuda tek satır başlık ("Önizle", "Paylaş ve QR", "Diğer"), önizleme çerçevesi kesilmiyor; denetimlerde "Yeni denetim" tek ana düğme, hazır şablon filtreleri araç çubuğunda; anket detayında "Düzenle / Yayınla / Diğer"; Hesabım sağ widget'ları kaldırıldı; işletme detayında yinelenen sayılar 3 bağlantı kartında birleşti. Düzeltilen hatalar: QR görüntülemesi geçmiş tarihini değiştiriyordu (`save=1`), menüler mobil alt menünün altında açılıyordu (`z-[70]`), görev bağlantıları seçili işletmeyi taşımıyordu, ana panel "BUGÜN" etiketi tüm zamanların ortalamasını gösteriyordu, StatCard alt metni hiç görünmüyordu, sunucuda render edilen üç tarih (QR kartı, işletme detayı, fatura kartı) hidrasyon hatası veriyordu, "Bildirimler" açıkken "Hesabım" da vurgulanıyordu, dosya adlarında "ı" düşüyordu ("Kad-koy"). Doğrulama: tsc (kaynakta 0 hata), eslint (0 hata), 1863 test, üretim derlemesi, 25 owner sayfasında masaüstü + mobil çakışma taraması (yalnız yapışkan çubuk altından kayan içerik), iki uzak saat diliminde hidrasyon taraması (0 hata). **Disipline**: yeni owner sayfası kendi işletme seçicisini eklemez; başlıkta 1 ana + "Diğer"; filtre tıklayınca uygulanır; sunucuda render edilen tarihe `timeZone: resolveDisplayTimeZone()`; görüntüleme isteği (küçük resim, indirme) kayıt yazmaz.
- **Chat prompt history (Stage 170)**: 2026-11-12 kullanıcı: *"owner panelindeki diğer sayfaları da aynı şekilde sadeleştir ve maine gönder"* (Stage 169 admin sadeleştirmesinin owner karşılığı). Kullanıcı ayrıca "ui-ux-pro-max" beceri metnini yapıştırdı; betikleri kurulu olmadığı için öncelik tablosu (erişilebilirlik, 44px dokunma alanı, yatay kaydırma yok, görünür etiket, yükleme geri bildirimi) yerleşik varsayılan olarak uygulandı ve kullanıcıya söylendi. Hukuki/disipline override yok. Ürün kararı gerektirdiği için yapılmayanlar: analitikteki iki dağılım grafiği ile ısı haritasının birleştirilmesi, menü merkezindeki işletme kartlarının kaldırılması, shell'de durdurulmuş işletme seçimi.
- §38.253 — Stage 171 (PR TBD) Menü merkezindeki işletme kartları kaldırıldı. `/dashboard/menu` artık kendi sayfasını çizmez: geçerli `?restaurantId` veya tek işletme → builder'a sunucu yönlendirmesi; çok işletmede parametre yoksa `MenuHubRedirect` (shell kapsamı → `localStorage` hatırlanan işletme → ilk aktif işletme) builder'ı açar, builder iskeleti ekranda kalır. Shell `hrefWithActiveRestaurant` "Menü" linkini (kenar çubuğu, mobil alt menü) doğrudan `/restaurants/<aktif>/menu`'ya çevirir; aktif durum yine `/dashboard/menu` href'i + `onMenuBuilder` ile eşleşir. Builder hata sayfasındaki "Menülere dön" → "Panele dön" (`/dashboard`; menü listesi artık yok, eski link aynı hatalı sayfaya dönerdi). Doğrulama: 5 işletmenin her biri için hatırlanan işletmeyle `/tr/dashboard/menu` doğru builder'ı açtı, eski seçici metni hiç render edilmedi (MutationObserver), masaüstü + mobil "Menü" tıklaması doğru builder + `aria-current`. **Disipline**: işletmeye bağlı bir sayfaya ikinci bir işletme seçici (kart ızgarası dahil) ekleme; gerekiyorsa panelin seçili işletmesini çözüp ilgili sayfayı aç.
- **Chat prompt history (Stage 171)**: 2026-11-13 kullanıcı: *"menü sayfasındaki işletme kartlarını da kaldır ve maine gönder ve sitenin pazarlama sayfalarındaki yazıları vs. footer tasarımını daha düzenli invoatif güzel yap bazı yerlerde three js kullan ve ayrıca google'da indeks alsın kötü düşünülmsisn. sonra maine at."* Bu kayıt yalnız ilk kısmı (menü kartları) kapsar; pazarlama/footer/three.js kısmı ayrı aşamada. Hukuki/disipline override yok.
- §38.254 — Stage 172 (PR TBD) Pazarlama sitesi yeniden yazımı + three.js + Google'da güvenilirlik. Alt bilgi, menü, ana sayfa, 7 özellik, 15 sektör + sektörler + QR oluşturucu, 8 ticari, şirket/blog ve yardım merkezi sayfaları iş akışıyla birim birim yeniden yazıldı, her birim bağımsız gözden geçirildi (§51). Uydurma içerik kaldırıldı (isimli ekip/yazar/alıntı, canlı akış, "+%184", "340K", "5 dakikada kurulum", 7/24, hello@/legal@/kvkk@), yorum akışı tek doğru anlatımla (D1), uyum davranışla (D2). three.js iki sahne (§50). SEO: kök Organization `disambiguatingDescription`, sabit koordinatlar kaldırıldı, paylaşım görselleri doğrulanabilir bilgilerle yeniden üretildi, RSS (sıralama, tarih, dc:creator), hukuk başlıklarında `#` CSS'e taşındı, 28 yardım yönlendirmesi, sitemap kaldırılan kategorileri dışlar. Yan düzeltmeler: tek iletişim adresi (support@), onay e-postaları gerçek destek saatleriyle, giriş/kayıt uydurma alıntı, deneme sonu sayfasındaki eski TL fiyatları, panel "PDF yazdır" (noopener) hatası, müşteri formundaki "AKŞAM ZİYARETİ", anket "KVKK uyumlu" rozeti, "Masa No" → "QR etiketi" (e-posta + CSV), Pulse AI taslak sıklığı "günde bir kez", hero duraklatma o anki karede (`Stage paused`), ROI e-postaları `after()`, onay günlüğünde e-posta gizleme. Doğrulama: tsc 0, eslint 0, 1868 test, üretim derlemesi (pazarlama sayfaları statik), üretim sunucusunda 194 sayfalık tarama (canonical www, hreflang, tek H1, JSON-LD, kırık bağlantı yok; tek uyarı panelden gelen bir hukuk başlığı), three.js sayfa paketlerinde yok. **Disipline**: §51 içerik kuralları; yeni pazarlama metni için sonuç vaadi ve doğrulanamayan rakam yok; iş akışı devam ettirirken önbellek çağrı sırasına bağlıdır — sırayı değiştirecek betik için önceki raporları dosyaya yazıp yeni çalıştırma başlat.
- **Chat prompt history (Stage 172)**: 2026-11-13 kullanıcı: *"menü sayfasındaki işletme kartlarını da kaldır ve maine gönder ve sitenin pazarlama sayfalarındaki yazıları vs. footer tasarımını daha düzenli invoatif güzel yap bazı yerlerde three js kullan ve ayrıca google'da indeks alsın kötü düşünülmsisn. sonra maine at."* (bu kayıt pazarlama/footer/three.js kısmı); ara mesajlar *"Devam"*, *"Continue"*; 2026-11-14 *"Kaldırabilirsin"* (framer-motion paketinin kaldırılmasına onay, CLAUDE.md §10 bağımlılık kuralı). Hukuki/disipline override yok; yorum akışındaki eşik yönlendirmesi ürün kararı olarak kullanıcıya bildirildi.
- §38.255 — Stage 173 (PR TBD) Küçük teknik borçlar. (i) **Sunucudan doğru `<html lang>`**: `src/app/layout.tsx` kaldırıldı; `[locale]/layout.tsx` kök düzen oldu (`<RootHtml lang={locale}>`), diğer üst düzey bölümlere (`admin` = ADMIN_LOCALE, `r`, `menu`, `s`, `embed`, `audits`, `dashboard`, `(root)`) kendi kök düzenleri eklendi; `app/not-found.tsx` → `global-not-found.tsx` (`experimental.globalNotFound`) + `[locale]`/`r`/`embed` `not-found.tsx` (`BrandedNotFound`); DocumentLang ve kök inline lang betiği kaldırıldı; `/r/[slug]` istemcide seçtiği dili `<html lang>`'a yazar (§52). Pazarlama sayfaları statik kaldı (prerender manifest'inde /tr, /en, /tr/pricing). Gözlem: sayfa içinden `notFound()` 404'leri Next'in `__next_error__` kabuğuyla dönüyor (durum 404 + noindex, içerik istemcide çiziliyor); önceki kodda da aynı, bu aşamada değişmedi. (ii) **CSV**: yorumlar sayfasında "Tüm zamanlar" 90 gün gönderiyordu, artık `days=all` (uç nokta tavanı 10.000 satır); CSV platform etiketleri 10 platforma tamamlandı. (iii) **Kurulum hunisi**: Vercel Web Analytics projede kapalı (`web_analytics_not_enabled`) ve özel olaylar Pro ister, bu yüzden huni veritabanından hesaplanır (§31.6): `activation-funnel.ts` + `getActivationFunnel`, `/admin/analytics` kartı + BI CSV 5. bölüm. **Disipline**: yeni üst düzey bölüm = yeni kök düzen (`RootHtml`); sunucu tarafı ölçümü üçüncü taraf araca bağlamadan önce aracın projede açık olduğunu doğrula.
- **Chat prompt history (Stage 173)**: 2026-11-15 kullanıcı: *"Önerilerin neler"* → öneri listesi; ardından *"5. Küçük teknik borçları yap maine göndee"*. Madde 5'teki "Vercel Analytics olaylarıyla ölçmek" Web Analytics kapalı olduğu için veritabanı hunisine çevrildi (kullanıcıya bildirildi). Hukuki/disipline override yok.
- §38.256 — Stage 174 (PR yok, main'e doğrudan) Mail sistemi temizliği: 6 gürültü maili + kurulum-tamamlandı ikizi kaldırıldı, Gmail-güvenli iki `<style>` bloğu, `after()` ile güvenilir gönderim, Resend 429 tekrar denemesi, cron 16 → 13, lifecycle 2 `groupBy` (§21.39). Görsel denetim: stil açıkken 1110 render'da 0 taşma. **Disipline**: yeni mail ancak sahibin bilmesi gereken, kendisinin tetiklemediği bir olay için eklenir; yanıt sonrası gönderim `after()`; ilk `<style>` bloğuna attribute/id/pseudo seçici yazılmaz.
- **Chat prompt history (Stage 174)**: 2026-11-17 kullanıcı: *"sistemde gönderilen mailleri kontrol et düzen kayma vs. olmasın ve başka cihazdan giriş yapıldı gibi saçma sapan mailleri de iptal et mail sistemini düzgünleştirip maine gönder ve vercel'de çok fazla enerji harcamasın"*; ara mesaj *"devam et medium mod ile token harcama fazla"*. Hangi maillerin "saçma" sayılacağı keşifle belirlendi (CLAUDE.md §10). Disipline override yok.
- §38.257 — Stage 175 (PR yok, `claude/adoring-bell-kka7ez`) Owner ↔ admin panel paralellik denetimi ve temizlik. Üç ayrı ajanla yorum gelen kutusu, müşteriler + QR, işletmeler + analitik karşılaştırıldı; bulgular kodla doğrulanıp düzeltildi. (i) **Admin menüsü tek katalog** (`src/components/admin/admin-nav.ts`): kenar çubuğu, mobil alt menü ve Cmd+K paleti aynı listeyi okur (rol + `staff` izinleri + boş grup ayıklama, TR/EN etiket); eskiden üç ayrı kopyaydı, `staff` için mobil menü boştu, palet müşteri bulamıyordu (`key` yerine `id`, `?focus=` yerine `?detail=`) ve yalnız son 8 kaydı süzüyordu (artık sunucuda arar). Rol adları `adminRoleLabel` (Superadmin / Yönetici / Görevli). (ii) **Güvenlik**: `/admin/dashboard` (MRR, tüm işletmeler) yalnız superadmin + `analytics:read`'li staff; manager ilk izinli sayfasına yönlenir (`src/lib/admin-landing.ts`). `/admin/analytics` staff için `analytics:read` ister. Owner müşteri API'leri (`/api/customers/[key]`, `export`, `bulk`) admin hesabı için `customers:read/write` ister (manager izin olmadan PII okuyabiliyordu). (iii) **Gelen kutusu**: owner ton değişince eski tonla yeniden üretiyordu; iki tarafta da cevap gelmeden yorum değişince taslak/yanıt yanlış yoruma düşüyordu (`activeIdRef`); admin "Düşük puan" 1–2★ → 1–3★ (counts API dahil), "Yanıt bekliyor" → "Yanıtsız"; admin başarısız e-posta yanıtında "Yeniden dene"; toplu AI taslağı yalnız ≤3★ ve yalnız kaydedilen taslaklara rozet; ortak `src/components/reply/reply-errors.ts`; admin detaydaki yinelenen yıldız şeridi + zaman çizelgesi kaldırıldı. (iv) **QR**: ortak `src/components/panel/qr/qr-shared.ts` (10 platform etiketi, dosya adı, düz PNG indirme) — admin QR artık tüm işletmeleri yükler (20'de kalıyordu), kullanılmayan SVG ön yüklemesi (QR hız sınırını yakıyordu) kaldırıldı, platform filtresi veriden, geçmiş hatası görünür, TR/EN. (v) **Diğer**: analitik CSV özel aralıkta son günü dahil eder; owner panelde 5 kullanılmayan sorgu silindi; `restaurant.delete` denetim olayı admin özetinde görünür; admin işletme silme `res.ok` kontrol eder, silmede public menü yenilenir; iki kırık gelen kutusu bağlantısı (`?filter=low`, `?tab=unreplied`). (vi) **Silinenler** (hiçbir yerden kullanılmıyordu): admin `team`/`settings`/`billing`/`campaigns`/`trial-expired` sayfaları (yalnız admin paneline giremeyen `restaurant_owner` rolüne açıktı) + `SuperadminBlock` + `/api/campaigns` (Prisma `Campaign` modeli veri kaybı olmasın diye duruyor); bileşenler `PlatformDistribution`, `TrendsChart`, `PulseTrendChart`, `PlatformLowFeedbackPanel`, `PlatformProviderManager`, `BusinessIntegrationSettings`, `PlatformRedirectsPanel`, `FeedbackTimeline`, `ui/icons`; lib `feedback-timeline`, `admin-notification-read-state`, `qr-premium-template`, `audits/access`, `i18n`, `anim/index`, `buaze/`; API `feedback/stats`, `feedback/branches`, `feedback/[id]/tags`, `analytics/export`, `admin/analytics/export`, `admin/me/permissions`, `admin/customers/[id]`, `admin/restaurants/[id]/menu-settings`, `restaurants/[id]/redirect-stats`, `restaurants/[id]/qr/batch`, `restaurants/[id]/qr/export`, `dashboard/platforms/[provider]/low-feedback`, `admin/legal-documents/…/revisions/[id]` (GET; `revert` duruyor). **Bilinçli korunan**: 2FA API (§34.2), `/api/health`, `embed-stats`, `integrations/health`, denetim API'leri. **Disipline**: admin menüsüne sayfa eklemek = `admin-nav.ts`'e tek kayıt; birden çok tenant gösteren admin sayfası sunucuda rol/izin kontrolü yapar (menüde gizlemek yetmez); owner uç noktası admin hesabına açıksa admin rotasıyla aynı `hasPermission` kapısı.
- **Chat prompt history (Stage 175)**: 2026-11-19 kullanıcı: *"projeyi detaylıca analiz et owner ve admin paneli burda paralellik olmayanları düzelt gereksiz olanları kaldır geliştirilebilir kodları geliştir ve eklenmesi gereken önnerdiğin özellikleri de bana söyleyebilir misin?"*; ara mesajlar *"kullanılmayanları silebilirsin sana tam yetki"*, *"opus ile devam et"*. Silme yetkisi verildi; yine de CLAUDE.md'de bilinçli korunduğu yazan parçalar (2FA, embed izleme, entegrasyon sağlık API'si) silinmedi. Disipline override yok.
- §38.258 — Stage 176 (main'e doğrudan) PayNKolay, plan modülleri, yanıt şablonları, şube raporu, destek görünümü. (i) **Ödeme**: Dodo Payments kodu, paketi ve dönüş kök düzeni silindi; PayNKolay barındırılan ödeme sayfası + sunucudan PaymentList doğrulaması (§44), `BillingPayment` tablosu, süre dolunca `free`. (ii) **Plan modülleri** (§5.2): paket başına modül listesi sahibin işletme şalterlerini belirler (§38.A "Modüler entitlement" maddesi bu şekilde kapandı: kullanıcı modülleri seçti, metered/usage yok). (iii) **Yanıt şablonları**: `ReplyTemplate` (sahip başına en çok 50, ekip paylaşır, görüntüleyici yazamaz, kayıtta §48 risk kapısı), owner yanıt kutusunda `ReplyTemplatesMenu`. (iv) **Şube raporu**: `/dashboard/restaurants/report` (7/30/90 gün; yorum, puan + değişim, düşük puan ve yanıt oranı, QR okutma, platform yönlendirme, bozuk link; yazdır/PDF). (v) **Admin destek görünümü**: işletme sahibi detayında oturumlar (IP maskeli), son 30 gün başarısız mailler, bozuk linkler, Google bağlantısı, ödemeler (`/api/admin/members/[id]/support`, superadmin). (vi) **Paralellik**: admin işletme detayında 6 ek platform, şehir, sektör seçimi, Google linki yalnız değişince gönderilir, geçici kapalı rozeti; admin menü teması da marka ayarına yazılır + public menü yenilenir; `/r/[slug]` geçici kapalı uyarısı; CSV dışa aktarımları İngilizce başlık/etiketle. (vii) **Küfür + sorumluluk** (§47). (viii) **Coolify**: `.github/workflows/deploy-verify.yml` push'tan sonra `/api/health` commit'ini bekler, gerekirse deploy webhook'unu çağırır (docs/SELF_HOST.md). **Disipline**: ödeme sonucunu yalnız sağlayıcıya sunucudan sorarak kabul et; plan şalterlerini tek yerden (`applyPlanModulesForOwner`) değiştir; şemadan çıkan tabloyu/kolonu aynı deploy'da DROP etme.
- **Chat prompt history (Stage 176)**: 2026-11-19 kullanıcı: *"henüz yapılmayanları da düzelt ve maine gönder ve aşağıdakileri ekleyebilirsin. 3, 4, 5, 6, ayrıca maillere cevaplarda türkçe ingilizce vs. tüm dillerdeki küfürlü kelimeler yazılırsa vs. engelle ve sorumluluk olmasın sorumluluk reddi ver ver türk hukukuna genel hukuna uygun yapıp maine gönder"*; ara mesajlar *"coolify'da da otomatik deploy olduğundan emin ol ayrıca; laffogato reposundaki nkolay sanal pos altyapısına bak ve tüm sanal posu qrcodedan kaldır nkolaya göre uyarlayıp yapar mısın?"*, *"ayrıca gereksiz token kullanımından kaçın"*. 3–6 = önceki turda önerilen şube raporu, yanıt şablonları, admin destek görünümü, plan modülleri. **Disipline override**: §15.2 USD-only kararı kısmen değişti — pazarlama USD gösterir ama kartla ödeme TL'dir (PayNKolay yalnız TL); "sorumluluk olmasın" hukuken mutlak muafiyet olamayacağı için yer sağlayıcı + işletme sorumluluğu + tazmin olarak yazıldı (kullanıcıya bildirildi).
- §38.259 — Stage 177 (main'e doğrudan) Paket stratejisi ve yönetimi (§15.2): katalog, işletme sınırı, TL fiyat gösterimi, süresi dolan dönem kapısı, yerinde güncelleyen öneri düğmesi, data migration (yerel Postgres'te eski paketlerle denendi). **Disipline**: paket maddesi yalnız kodda uygulanan farkı söyler; plan verisini migration ile değiştirirken satırı silme, yerinde güncelle (abonelik bağı korunur).
- **Chat prompt history (Stage 177)**: 2026-11-19 kullanıcı: *"sen paket yönetimini ve paketleri düzenle en iyi şekilde ve strateji yap"*; ara mesaj *"token fazla harcamadan devam et"*. Fiyatlar kullanıcı yetkisiyle belirlendi. **Disipline override**: §15.2 USD-only → TR sayfada TL.
- §38.260 — Stage 178 (yığın PR 1, `claude/billing-1-foundation`) Kayıtlı kart + otomatik yenileme temeli (§44.3, spec `billing-spec-final.md` §16.4 PR 1): migration, `billing_settings` bağlaması, bayraklar, kasa + HMAC kriptosu, redaksiyon + Sentry temizleyicisi (§37.7), istemci IP yardımcısı, `decidePayment` yeniden yazımı, settle/expiry/hesap silme (§37.9), dönüş rotası, iade kuyruğu, çekimsiz motor fazları. Üç bağımsız incelemenin bulguları aynı PR'da kapandı: aynı paket + `active` döngü değişse de üstüne eklenir (yıllık abonenin aylık "Süreyi uzat" ödemesi kalan yılı silmez); ilk eşzamanlı iki settle iki dönem verir (upsert yerine `create` + P2002 yeniden deneme); settle kilit sırası abonelik → ödeme; bayat çapa yok sayılır, admin PUT çapayı sıfırlar; `provider_duplicate` iadesi owner faturasını `refunded` yapmaz, kuyruk `refundAmountMinor` gösterir; günlük tarama 09:00 İstanbul; D18 checkout → dönüş → settle'da (`hostedPaymentEnvCheck`); Sentry contexts sorgu/IP temizliği; site host açıkça yazılmalı + Coolify/Vercel önizleme sinyali; ayraçlı PAN koruması; HMAC anahtarı faz 0'dan denetlenir; SELF_HOST.md `billing-renewals` + env listesi. **Disipline**: Prisma `upsert` eşzamanlı ilk yazımda P2002 vermez (`ON CONFLICT DO UPDATE`); kilitlenecek satır yoksa `create` kullan. Birden çok tabloyu kilitleyen faturalama işlemlerinde sıra hep abonelik → ödeme. Bayraksız çalışan ödeme yolları da ortam bağlamasını denetler.
- §38.261 — Stage 179 (branch `claude/menu-studio-rebuild`, parça başına commit, PR yok) Menu Studio: owner menü oluşturucusu yeniden yazıldı (§12.1). (i) **Commit 1 — temeller**: saf modüller (`menu-status`, `menu-filter`, `menu-paste`, `menu-undo`, `menu-dnd`, `menu-bulk-price`, `menu-keys`, `menu-queue`, `menu-setup-preview`, tek TR/EN `menu-i18n`), `menu-merge`/`menu-theme`/`menu-types` ek dışa aktarımları, tek yeni API `POST /api/restaurants/[id]/menu/restore` (30 dk, 410 `RESTORE_EXPIRED`, kategori yalnız kendi cascade'iyle döner; §12.4) + `menu-api-error` iki kod, `bz-row-flash`/`bz-toast-in`. (ii) **Commit 2 — stüdyo çekirdeği**: rota yeni stüdyoya geçti; tek sürekli liste, 3 kademeli container-query satırları (`row-layout.ts`, iskeletle ortak), satır içi ad/fiyat (Enter ile sonraki satırın fiyatı), tek dokunuş Satışta/Tükendi + Göster, iyimser hızlı ekle (bekleyen satır, seri `append:` kuyruğu), ürün paneli (≥1024 sağ sütunda `Önizleme | Ürün` sekmesi, liste açık kalır; <1024 sayfa), sağ sütun önizlemesi (taslak üst katmanı, odak vurgusu, tıkla-düzenle), Servis modu, SaveIndicator + geri al yığını, durum kartı, QR paylaşımı (`navigator.share` dahil), çevrimdışı/dosya bırakma korumaları. (iii) **Commit 3 — düzenle ve toplu**: kategoriler arası sürükle-bırak, kategori rayı (≥1400), seçim + toplu satışa aç/tükendi/gizle/göster/fiyat/taşı/sil (5+ onay), toplu fiyat (yüzde/tutar/sabit + yuvarlama), liste yapıştır (başlıklar kategori olur), klavye kısayolları + "Tek tuş kısayolları" kapatma anahtarı (WCAG 2.1.4). (iv) **Commit 4 — görünüm, kurulum, temizlik**: `useThemeDraft` + `design/*` (tema/renk/logo yalnız önizlemede, **Uygula** tek PATCH yalnız değişen alanlar, toast Geri al; ≥1024 listenin yerine, <1024 alt sayfa), `setup/*` (Hazır şablon / Listemi yapıştır / Boş başla, oturumda saklanan sihirbaz, `createMenuFromSetup` sıralı + her zaman `fetchAll`), başlıkta Görünüm etkin; eski 16 dosya silindi (§34), `menu-ui.ts`'ten `MENU_INPUT_CLASS`/`MENU_LABEL_CLASS`/`copyText` çıktı. Kısıtlar: yeni npm paketi yok, şema değişikliği yok, `PublicMenuView` ve mevcut menü rotaları değişmedi, `loading.tsx` import yolu ve `max-w-[1600px]` korundu, mevcut 5 builder testi import değişmeden geçer. **Disipline**: (a) menüde yayındaki her kayıt canlıdır — geri alınabilir her işlem geri al kaydı bırakır, geri alınamayan (yayından kaldırma) onay ister; (b) yazmalar `useMenuActions` üzerinden anahtar başına seri kuyruktan geçer, bileşen doğrudan `fetch` etmez; (c) aynı anda tek `PublicMenuView` (önizleme yuvası kuralı); (d) sahip metni (kategori/ürün adı, panel ürün başlığı) Inter (`font-body`, başlık etiketinin içindeki span'de — `:where(h1..h6)` katmansız kuralı yardımcı sınıfları ezer), Clash yalnız Buaze çerçevesi; (e) menü metni yalnız `menu-i18n.ts`'te, iki dil eşit; (f) stüdyo düzeni değişince `loading.tsx` aynı commit'te (§40.10); (g) toplu uç nokta (`items/batch`) ayrı backend onayı ister, istemci toplu işleri `bulkSetFlags`/`bulkSetPrices`/`bulkDelete` içinde toplar.

- §38.262 — Stage 180 (branch `claude/menu-design-themes`, `claude/menu-studio-rebuild` üstüne, parça başına commit, PR yok) Herkese açık menü yeniden tasarımı + sahip tasarım esnekliği (spec `menu-design-final.md`). (i) **Parça 1 — veri, çözümleyici, API**: additive migration `20261121090000_menu_design` (`menu_design` JSONB, `menu_cover_url` TEXT, `menu_cover_version`; eski `#RGB` vurgular `#RRGGBB`'ye genişletildi), saf `menu-design.ts` (12 stil, 10 ayar, `readMenuDesign`/`normalizeMenuDesign`/`resolveMenuDesign`), `menu-palette.ts` (AA çözümleyici), sunucuya özel `menu-design-schema.ts` (zod), `/theme` yeniden yazımı (strict gövde, 409 `DESIGN_CONFLICT`, kapak sürümü, blob dönmez), admin `menu-theme` yalnız sıfırlar, görsel rotası `cover`. (ii) **Parça 2 — herkese açık çizim**: tek token tabanlı renderer + `parts/`, OFL `menu-fonts.ts`, container query, overlay splash + odak tuzaklı ürün sayfası, sayfa başına `theme-color`, monogram yer tutucular (§12.2). (iii) **Parça 3 — Studio tasarım paneli + doküman**: 5 sekmeli Görünüm (§12.1), token'dan çizilen `ThemeThumb`, `SurfacePicker`/`TypefacePicker`/`OptionGroup`/`CoverField`/`TaglineField`/`ContrastNote`, `THEME_KEYS` tabanlı ThemeSync, saf taslak düzenlemeleri (`withPreset`/`withKnob`/`withoutKnobs`/`withTagline`, `tests/menu-theme-sync.test.ts`), önizleme zemini + başa kaydırma, admin stil özeti + "Tasarımı sıfırla". Kısıtlar: yeni npm paketi yok, sahipten CSS/HTML yok, Clash Display menüde yok, AA otomatik. **Disipline**: (a) yeni stil yalnız `PRESETS` + `MENU_PRESET_LABELS` satırıdır, çizim kodu gerekmez (`ThemeThumb` ve renderer token okur); `MENU_THEMES` 7'de kalır; (b) ThemeSync'e yeni alan eklerken `THEME_KEYS`'e ekle; (c) `menu_design`'a NULL yazarken `Prisma.DbNull`; (d) menü bileşenlerinde viewport kırılımı ve hex+alfa birleştirme yok (guard testi).
- §38.263 — Stage 181 (branch `claude/gracious-pascal-vs99tu`) Panel hızı + Menu Studio / müşteri menüsü estetiği + yarım kalan menü tasarımı incelemesinin tamamlanması. Ölçüm (yerel üretim derlemesi, SQL ifadesi/istek): owner ana sayfa 40 → 18, analitik 13 → 9, yorumlar 4 → 3; ilk yük JS owner ana sayfa 422 → 256 kB, owner/admin analitik ~356 → ~240 kB, admin şablonlar 308 → 246 kB, yorum kutuları −23 kB. **Hız**: shell `?restaurantId`'yi varsayılan işletmede `history.replaceState` ile yazar (setTimeout 0, Next history yamasından sonra; eskiden `router.replace` sayfayı ikinci kez render ediyordu); recharts `TrendChartCanvas` (`next/dynamic`, ssr:false), supabase-js tembel import, `buildReplyTemplate` → `src/lib/reply-template.ts` (istemci paketine `next/server` girmez); zil yalnız `/api/feedback/counts?only=lowUnread` yoklar, liste açılınca; ana sayfa istatistikleri tek ham SQL (`_lib/home-feedback-stats.ts`, eşdeğerlik 3 saat diliminde doğrulandı); `_lib/panel-data.ts` + `panel-access` React `cache()` (yalnız ilkel argüman); `/api/feedback` liste + sayım + `aiDraft` include tek `$transaction`. Admin: `/admin/restaurants`, `/admin/qr`, `/admin/members/[id]` sunucu hidrasyonu (`RestaurantsClient`, `AdminQrClient`, `MemberDetailClient`; aynı sayfada filtre değişiminde sunucu sorgusu atlanır), `authenticateAdminLayout` (tek admin satırı okuması, `isAdminTokenStale` ile aynı karar), dashboard tek `$transaction`, `getBiSnapshot` saf builder'lar. API: `/api/restaurants` listesi `menuLogoUrl` döndürmez, `?fields=options` hafif mod (id, name, slug, isActive, category); `/api/restaurants/[id]` kapak blob'unu yalnız `?withCover=1` ile döndürür (Studio geçer). **Müşteri menüsü**: QR splash süresi sayfa başlangıcından (`splash-timing.ts`), kategori atlaması en yakın kaydırıcıda (`nav-jump.ts`; Studio'yu kaydırmaz, hash yazmaz), satır ayraçları düz, nötr monogram yer tutucu, ızgarada fiyat çipi her kartta, `book-serif`'te fiyat sans (₺ "Ł" görünüyordu), genel "Restoran" etiketi gizli, görsel rotası http(s) değerlerde 302 yerine 404 (açık yönlendirme kapandı), owner `/theme` vurgu + logoyu `BrandSettings`'e yansıtır, slogan ZWJ emojiyi bozmaz. **Studio**: canlı durum kartı tek satır başlık + birleşik uyarı, ray ve tek satır araç çubuğu 1600 px'ten itibaren, açık ürün satırı vurgulanır, çip şeritlerinde kenar solması, satırda tek nötr rozet + `+N`, fiyat ile anahtar arası boşluk, tasarım panelinde önizleme menü başında, tasarım taslağı Uygula geri alındıktan sonra anahtar bazında yeniden kurulur (`rebaseThemeDraft`), önizleme çerçevesi ile kaydırıcı ayrı (ürün sayfası telefonda sabit). **Disipline**: (a) sayfa başına SQL ifadesi sayısı ana hız ölçütüdür, yeni panel sorgusu eklerken mevcut `$transaction` / ham SQL'e katıl; (b) liste uçlarına blob kolonu (logo/kapak/görsel) ekleme; seçenek listesi için `fields=options`; (c) istemci bileşenine `next/server` içeren modül import etme; (d) owner kabuğunda URL senkronu için `router.replace` yalnız sunucu verisi değişecekse.
- **Chat prompt history (Stage 181)**: 2026-11-20 kullanıcı: *"Aşağıdaki promptu geliştir ve uygula: Sistemi tamamen kontrolmet owner panelini admin panelini hızlandıe kodlardan vs en hızlı hale getir ve ekstra menü oluşturma kısnını eatetikleştir ve araştırıp en iyi kullanışlı halde getir müşteriye sunulan menü de estetik olsun sonra maine gönder. Gereksiz token kullanımından kaçın"*; ara mesaj *"Limit %97 olursa sonraki sıfırlamaya tetikleyicii kur sıfırlanınca başlasın"* → kullanım yüzdesi okunamadığı için saatlik devam görevi kuruldu (iş bitince silindi). İki kez 5 saatlik limite takıldı; ara durum dalda commit'lenip devam edildi. Disipline override yok.
- §38.264 — Stage 182 (main'e doğrudan) Google yorumları sayfa girişinde yenilenir + maillerde kaynak ayrımı + sadakat kartı modülü. (i) Google: sayfa girişi `recent` senkronu, `notified_at` + senkronda yeni yorum maili, alert cron Google'a gitmez (§53, §54). (ii) Mail: "Google yorumu geldi" / "Buaze yorumu geldi" konu + kaynak çipi (§54). (iii) Sadakat kartı (§60): şema + 2 migration, `loyalty*.ts`, owner `/dashboard/loyalty` (sihirbaz, Kasa, Üyeler, Program, QR ve paylaş), müşteri `/l/[slug]` + `/l/[slug]/k/[token]`, plan modülü `loyalty` (Büyüme + Zincir, migration mevcut paketlere ekler), admin şalteri, `/features/loyalty` + menü/alt bilgi/ana sayfa. **Disipline**: (a) yorum ve sadakat birbirine bağlanmaz (Google teşvik yasağı), kart metinleri §48 risk kapısından geçer; (b) bakiye değişikliği yalnız koşullu `updateMany` + olay satırı, tek işlemde; (c) kart bağlantısı sırdır: `/l` noindex + `no-referrer`, kart sayfası e-posta göstermez.
- **Chat prompt history (Stage 182)**: 2026-11-26 kullanıcı: *"Sistemde google yorumları ben sayfaya girince yenilensin ve giden mail google yoruk gekince google yorum geldi desin normal gelince buaze yorum geldi gibiisnfrn yap. Ayrıca restorant berber vs bunlara sadakat programı kapsakında kodlama da yap gelişmiş bunu da pazarlarız detaylı ilerle maine yolla"*. **Disipline override**: §53/§54 "sayfa görüntülemede ASLA çekilmez" kuralı kullanıcı talebiyle gevşetildi (yalnız en yeni sayfa, 2 dk taze pencere, işletme başına hız sınırı, global bütçe). Yeni mail eklenmedi; yalnız 1–3★ uyarısı (Buaze ile aynı kural) kaynağıyla etiketlendi. Sadakat modülü Büyüme + Zincir'e konuldu (Başlangıç'ta yok; denemede açık) — ürün kararı olarak kullanıcıya bildirildi.
- §38.265 — Stage 183 (main'e doğrudan) Buaze müşteri hesabı + işletmenin müşteri paneli + sadakat sözleşmeleri + NFC (§61). (i) Şema: `customer_accounts`, `loyalty_members.first_name/last_name/customer_account_id` (işletme başına tek kart), `loyalty_programs.portal` JSONB; migration eski `name`'i ad/soyada böler. (ii) `/hesap` (kendi kök düzeni): e-posta + şifre ve Google (Firebase) ile kayıt/giriş, Kartlarım, kart bağlantısıyla kart ekleme, profil, şifre, tüm cihazlardan çıkış, hesap silme. (iii) `/l/[slug]` ve kart sayfası işletmenin düzenlediği panele döndü (`LoyaltyPortalFrame`: kapak, logo, karşılama, kampanyalar, menü/iletişim/sosyal, tema); hesapla tek dokunuş katılım; işletmeye özel `/l/[slug]/kosullar` + `/aydinlatma`. (iv) Owner: "Müşteri paneli" sekmesi (canlı telefon önizlemesi, görsel yükleme), Üyeler/Kasa ad-soyad + tam telefon (yalnız yönetici), CSV ad/soyad/hesap sütunları, yayınlarken işletme eki onayı. (v) 5 hukuki metin (üyelik koşulları, sadakat aydınlatma, müşteri hesabı koşulları + aydınlatma, işletme eki). (vi) Web NFC: etikete katılım bağlantısı yazma, kasada NFC ile kart okuma, anahtarlığa kart yazma. **Disipline**: (a) müşteri oturumu owner oturumundan tamamen ayrı (tablo, çerez, türetilmiş anahtar); (b) kart sahipliği yalnız kart bağlantısıyla ya da onaylı e-posta eşleşmesiyle hesaba bağlanır, telefonla asla; (c) müşteriye görünen panel metinleri §48 risk kapısından geçer; (d) panel renkleri yalnız `portalPalette` (okunurluk testli).
- **Chat prompt history (Stage 183)**: 2026-11-26 kullanıcı: *"Ayrıca Aşağıdakini gelişmiş şekilde yaz eve uygula/ Gelişmiş bir sistem yap her şeyi düşün ve nfc özelliğini de nasıl yaparım bunu en son bana söyle ayrıca müşteriye de estetik bir panel hazırla restoran özelimde (restoran dğzenleyebilsin paneli) ve restoran müşteri bilgilerine sahip olsun isim soyisim telefon numa uygun sözleşmeleri de hazırla Ek olarak kullanıcı kayıt olma bölümü de aç sadakat programı için kayıt olabilsin google ile giriş ekle oraya da ve kullanıcı profili oluştur"*. Yorum: müşteri paneli = işletmenin düzenlediği `/l` sayfası; NFC'nin yazılım tarafı uygulandı, donanım/Wallet adımları kullanıcıya anlatıldı. Hukuki not: üye verisinin veri sorumlusu işletme, müşteri hesabının veri sorumlusu Buaze; metinler avukat incelemesi önerisiyle teslim edildi.
- §38.266 — Stage 184 (main'e doğrudan) QR/NFC giriş deneyimi, müşteri döngüsü ve güvenlik denetimi (§61). (i) Giriş: `ArrivalSplash` (QR/NFC ile gelişte marka renkli tam ekran, dalga halkaları, "Devam etmek için dokunun" → ses + titreşim, dokunulan noktadan kapanan daire; 7 sn'de sessiz kapanır; azaltılmış harekette hiç yok), Web Audio ile sentezlenmiş sesler (`src/lib/loyalty-sound.ts`: karşılama çanı, kart, damga "tak", ödül arpeji), ses aç/kapa, kısa form (e-posta/doğum günü katlanır), kayan "Kartımı aç", safe-area, theme-color = marka bandı, Space Grotesk başlık. (ii) Döngü: tekrar okutunca hesapta ya da bu telefonda kart varsa doğrudan kart (`bzc_<slug>` httpOnly çerez, `Path=/l/<slug>`; `?new=1` formu açar), kasadaki damga telefona anında düşer (SSE `/api/public/loyalty/card/[token]/events`, `publishLoyaltyChange`) + damga animasyonu/ses/konfeti, kasada büyük QR modu, kart için işletme logolu ana ekran uygulaması (`app-manifest` + `app-icon`), anahtarlık URL'si `?via=nfc`. (iii) Güvenlik: `/l` ve `/hesap` `RootHtml secure` (kart tokenı ve sıfırlama tokenı GA/Yandex'e gitmez, çerez bandı yok), müşteri uçlarına + katılım/ayrılmaya çapraz site koruması (`src/lib/request-origin.ts`), üye API'si personel/görüntüleyiciye tam telefon/e-posta döndürmez (`toMemberDto(row, { full })`), karta hesap bağlamak hesap telefonu eşleşmesi ya da son 4 hane ister (kart başına 5/sa), Google ile e-postası onaysız hesaba bağlanınca şifre silinir + oturumlar kapanır (pre-hijacking), e-posta değişince eski adrese bildirim, kafe Wi-Fi'si/CGNAT için IP sınırları gevşetilip telefon/program/kart başına sınırlar eklendi, görsel yüklemede gövde boyutu ön kontrolü, yasal metne giren işletme bilgisinden biçim karakterleri temizlenir. **Disipline**: (a) gizli token taşıyan sayfa (kart, sıfırlama, ödeme) üçüncü taraf betik yüklemez (`secure` kök); (b) ses yalnız kullanıcının dokunuşundan sonra (otomatik çalma yok, tarayıcı politikası); (c) kişisel veri maskelemesi API'de yapılır, arayüzde değil; (d) aynı IP'nin arkasında çok müşteri olabilir: public uçlarda IP sınırı yalnız taşkına karşı, asıl sınır telefon/kart/program başına.
- **Chat prompt history (Stage 184)**: 2026-11-26 kullanıcı: *"Kullanıxının qr okutup ya da nfc ile girdiği ekranın estetikliişini artırıp mobile %100 uyumlu yap hem tel ile gircekler ve çok estetik bir şey yap hatta ses de olsun ilk okutuşta ve sistem döngüsünü kontrol et geliştirilebilir ise geliştir ve güvenlik önlemleri nasıl kontrol et kodsal olarak ve maine gönderebilirsin sonrasında"*. Yorum: ekran = sadakat katılım + kart sayfası (`/l`, QR `?source=qr`, NFC `?source=nfc`); `/r` yorum sayfası kapsam dışı. Teknik sınır: tarayıcılar sesin sayfa açılır açılmaz çalmasına izin vermez; ses ilk dokunuşta çalar (karşılama ekranı bunu ister) — kullanıcıya bildirildi.
- §38.267 — Stage 185 (main'e doğrudan) Kasa modu + okutma animasyonları (§61). (i) Kart bağlantısını panel oturumu ve işletmeye sadakat erişimi olan biri açınca kasa ekranı (`loyalty-staff.ts`, `StaffCounterView`, `StaffArrival`); müşteri görünümü önizlemesi telefona hiçbir şey kaydetmez. (ii) Panel tarayıcısı vizör/tarama çizgisi/başarı animasyonu + ses, iPhone'da Kamera uygulaması yönlendirmesi; `MemberActions` damga/ödül animasyonları + ses + titreşim; kasada arama sonuçları ve seçilen üye kartı yükselerek gelir; kasa ses düğmesi. (iii) `ConfettiBurst` ortak bileşen, `loyalty-motion.css` bileşen klasörüne taşındı. Testler: `tests/loyalty-staff.test.ts`. **Disipline**: (a) kart bağlantısı = müşterinin sırrı; kasa modunu yalnız sunucu tarafı panel yetkisi açar (`loyaltyAccess`), URL parametresi açamaz; (b) personelin telefonunda müşteri kartı hatırlanmaz (çerez/localStorage yok); (c) sayfa açılışında ses yok, ilk dokunuş açar.
- **Chat prompt history (Stage 185)**: 2026-11-26 kullanıcı: *"Ayrıca önerdiğin bir şey varsa özellik veya düzeltme vs gibi en son söyle bana / İşlerme sahibi de qr okutunca müşterinin o şekilde de olsun direk kamerayı açıp okuyumca olsun zaten kendi işletme hesabı ile üye olacağından olur diye düşünüyorum / Güzel animasyonlqr da eklersen güzel olur önerdiğin yere qr okuma aşamasında sayfa açılmasında vs."* Yorum: "o şekilde" = müşterinin QR/NFC ile gördüğü özel karşılama gibi, işletme sahibi telefon kamerasıyla okutunca kasa ekranı açılsın. Öneriler son mesajda listelendi. Disipline override yok.
- §38.268 — Stage 186 (main'e doğrudan) Önerilerden 2, 4, 7, 8, 9 (§61, §21.12). (i) NFC etiketini yazarken kilitleme. (ii) Kart bildirimleri: bağımlılıksız Web Push (RFC 8291 vektörüyle test), `/l/sw.js`, ödül hazır + doğum günü. (iii) Zincir kart: şube tablosu, şubeden kasa, ana işletmeden yönetim, olaylarda şube, müşteri sayfasında şube listesi. (iv) Geri çağırma maili: ayarlar + onay, günlük `loyalty-daily`, imzalı tek tıkla ayrılma, CSV onay tarihleri. (v) Route modüllerinden yardımcı dışa aktarımları kaldırıldı (`.next/types` tip hataları 9 → 0). Migration `20261201090000_loyalty_branches_push_winback` (yalnız ekleme). **Disipline**: (a) sunucunun dış adrese istek attığı her kullanıcı girdisi (push uç noktası gibi) izin listesiyle sınırlanır; (b) ticari ileti yalnız açık onaylı üyeye, gönderen işletme adıyla ve tek tıkla ayrılma ile; GET bağlantısı hiçbir şeyi değiştirmez (mail tarayıcıları açar); (c) zincirde kart ayarları tek yerden (ana işletme) değişir.
- **Chat prompt history (Stage 186)**: 2026-11-26 kullanıcı: *"2,4,78,9'u da yap"* — önceki mesajdaki öneri listesinden 2 (NFC kilitleme), 4 (ana ekrandaki karta bildirim), 7 (zincirde tek kart), 8 (gelmeyen üyelere geri çağırma maili), 9 (tip hataları); "78" = 7 ve 8 olarak yorumlandı. Disipline override: §38.241'de müşteri kampanya maili kullanıcı isteğiyle kaldırılmıştı; bu kez kullanıcı açıkça sadakat üyelerine geri çağırma mailini istedi (varsayılan kapalı, onaylı).
- §38.269 — Stage 187 (main'e doğrudan) Pazarlama içeriği sadakat özelliklerine göre güncellendi + Google'ın sevmediği içerik temizliği. (i) Sadakat: `/features/loyalty` yetenekleri ve SSS (telefon kamerasıyla okutma, anlık kart + bildirim, şubelerde tek kart, geri çağırma maili, NFC kilitleme), ana sayfa "Yorumların ötesinde" kartı + 6. SSS ("Sadakat kartı yorumlarla bağlantılı mı?"), menü alt metni, katalog özeti, restoran / güzellik / perakende sektör sayfalarına birer madde (yalnız ziyaret, yoruma bağlı değil), `llms.txt` sadakat bölümü. (ii) Yapay zekâ sağlayıcısı pazarlama, SSS, ROI ve yardım metinlerinde yalnız "OpenAI" yazıyordu → "Anthropic, yedek olarak OpenAI" (§51 kuralı). (iii) Fatura bilgisi: SSS, ana sayfa SSS, ROI SSS, yardım makaleleri ve `llms.txt` "USD ile faturalandırılır / müşteri portalından iptal / yıllık panelden başlatılamaz / süre bitince ücretsiz plan" diyordu → TL kartla ödeme, otomatik çekim yok, her ödeme bir ay ya da bir yıl, süre bitince panel kapanır (veri silinmez). (iv) Blog (yalnız DB'de duran içerik): canlı 16 yazı RSS'ten okunup tarandı; 2 yazı ("5 yıldız nasıl alınır") düşük puanlıyı herkese açık yorumdan uzak tutmayı anlatıyordu (yorum filtreleme), 4 yazı akışı "her yıldızda önce herkese açık yorum" diye yanlış anlatıyordu, çoğunda doğrulanamayan rakamlar vardı (%90, %93, "ilk 12 dakika", "on kat", komisyon oranları, "4.0 altı ilk üçe çıkamaz"), 3 rehber yazı Buaze'nin diğer platform yorumlarını tek panelde topladığını söylüyordu. 12 eski yazı (6 konu × TR/EN) yeniden yazıldı, 3 rehber yazı düzeltildi; migration `20261202090000_blog_content_policy` (slug + tarih aynı, yalnız var olan satırlar güncellenir) + `scripts/seed-blog-pillar-posts.ts`. (v) Diğer: tekrar eden 6 SSS sorusu yeniden adlandırıldı, alt bilgiye ticari marka notu, Organization `alternateName` dolgu değeri kaldırıldı, `llms.txt` kaldırılmış 9 sektör sayfasını listeliyordu. **Disipline**: blog yazıları da §51 kurallarına uyar (D1 akış anlatımı, doğrulanamayan rakam yok, Buaze diğer platform yorumlarını içeri aktarmaz); veritabanındaki blog içeriği değişikliği migration ile gider; Google kuralı anlatırken "uyumlu" deme, davranışı yaz.
- **Chat prompt history (Stage 187)**: 2026-11-26 kullanıcı: *"Maine gönder ve ayrıca sitemin anasayfa marketing vs tüm içeriklerini buna göre geliştir veya değiştir ve google sevmediği şeyleri kesinlikle kaldır sonra yine maine gönder"*. Yorum: "buna göre" = son eklenen sadakat özellikleri; "google sevmediği" = Google yorum politikası (filtreleme, teşvik), yanıltıcı/doğrulanamayan iddialar ve yapılandırılmış veri tutarsızlıkları. Eşik akışının kendisi ürün kararı olduğu için değiştirilmedi, yalnız doğru anlatıldı. Disipline override yok.
- §38.270 — Stage 188 (dal `claude/bold-keller-1vblyz`) Pazarlama sitesi "Ritim" tasarımına geçti (§62): paket tokenları/bileşenleri `rt-` önekiyle (`ritim.css`), Figtree + Source Sans 3 + Caveat, 39 lisanslı Unsplash fotoğrafı (`public/images/site/`, 5,4 MB), üst menü (duyuru + 72 px + görselli mega menü + çekmece), alt bilgi (beyaz kart; 2026-11-27'den beri düz yeşil çerçeve, §62), ana sayfa paket şablonuyla, `FeaturePageLayout` / `SolutionPageLayout` / `commercial/*` / `PricingPlans` / `LegalDocumentPage` paket bileşenlerine; diğer sayfalar güvenlik ağıyla (eski Pulse renk sınıfları → paket paleti, 1200 px → 1320 px konteyner, koyu hap düğme → yeşil birincil). Silinen: `MobileBottomNav`, `HeroStage`, `hero-helpers` (+ test), `FooterPulseHorizon`, `home/SectionHeader`. Belgeler `docs/design/MARKETING_DESIGN.md`, `MARKETING_IMAGES.md`. **Disipline**: başka şirketin fotoğrafı/videosu/logosu/metni kopyalanmaz (video yuvaları boş gelir); paketteki örnek müşteri hikâyeleri, ödül rozetleri, ₺ fiyatlar ve telefonlar taşınmaz (§51); kaydırmaya bağlı belirme animasyonu dolgusuz (`fill: none`) olmalı, yoksa kaydırılmayan render'da içerik görünmez.
- **Chat prompt history (Stage 188)**: 2026-11-26 kullanıcı: *"site tasarımını tamamen ektekilerle değiştir tüm metrikleri her şeyi; site adresi https://pos.toasttab.com/ (website izin sor hepsini onaylıyım) ve verdiğim site adresini de görsellerinden vidoeolara kadar birebir aynı yap sonra ben değiştireceğim zaten"* + `ritim-pos-paketi.zip`; ara mesajlar *"doğrudan başla, buaze içeriği kalsın tasarım değişsin"*, *"token harcamını boşa yapma design için her türlü yap ama gereksiz harcamamaya çalış sadece ve devam et tasarım birebir yap ve bize uydur metriklerine göre md dosyaları oluştur ve şu andakileri de değiştir."* Karar: Toast'un görsel/video/logo/metni kopyalanmadı (telif + marka; main Coolify'da hemen canlıya çıkar), ölçü/düzen/davranış paketten birebir; marka rengi paketin yeşili (7 satırda değişir); Buaze içeriği korundu. **Disipline override**: §11 Pulse paleti/fontları ve §50 alt bilgi three.js bandı pazarlama sitesinde kullanıcı kararıyla kaldırıldı.
- §38.272 — Stage 190 Owner + admin panelleri "Pano" tasarımına geçti (§63): Behance "lumin" konseptinden ölçülen düzen ve metrikler, Buaze içeriği. Kenar çubukları (AdminSidebar, AdminTopbar, AdminMobileNav, owner sidebar + alt sekme + "Daha fazla" sayfası) silindi; ortak `PanelTopNav` (kayan siyah hap) + `PanelMobileNav`. §49 shadcn bloğu, eski sidebar CSS'i ve 8 kullanılmayan AP* bileşeni silindi. İki dönüştürücü: renkler `pn-*` token sınıflarına (2.980 sınıf), sonra kalınlık/punto/köşe/gölge/büyük harf/eyebrow/mono (≈2.200 değişiklik, 291 dosya). Ana sayfada siyah kahraman kart; Son aktivite, kanal dağılımı, puan dağılımı, ısı haritası, çubuk grafik Behance karşılıklarına. Yeni: `docs/design/DASHBOARD_DESIGN.md`, `.claude/skills/panel-design/SKILL.md`, `tests/pano-design.test.ts`. **Disipline**: §63.
- **Chat prompt history (Stage 190)**: 2026-11-27 kullanıcı: *"projenin owner ve admin panelleri için daha doğrusu dashboard tasarımı içni bizimkilerin css'lerini vs. tamamen sil ve aşağıdaki behance'yi analiz et kontrol et skills md design md vs. yap for dashboard ama. animasyon buton yapısı vs. tamamen aynı olsun ince eleyip sıkı doku."* + Behance "lumin Online Bank Finance Saas UX UI Design"; ara mesaj *"tüm css vs. tasarımsal js vs. ne varsa dashboard tasarım olarak sil ve sana verdiğimi yap birebir tüm element vs. söylediğim gibi"*. Karar: referansın logosu, "lumin" adı, illüstrasyonları ve metni kopyalanmadı (telif + marka); ölçü/renk/tipografi/bileşen/hareket birebir. **Disipline override**: §11 panel fontları (Clash Display + Inter) ve §49 shadcn görünümü panelde kaldırıldı; §57 mobil alt menü kaldırıldı.
- §38.274 — Stage 192 (PR #784 + `claude/purple-dashboard-pages`; renk Stage 193'te geri alındı) Getir moru + beyaz palet (§64) ve Fintora öğelerinin panelde birebir uygulanması. Ultracode iş akışı (5 ajan + eleştirmen): panel renkleri, `/r` + `/s`, `/l` + `/hesap`, pazarlama + giriş/onboarding, yeni arama (üst satırda arama hapı; palette hızlı işlemler, son açılanlar, ikonlu sayfalar, işletme renkli kısaltmalar, yıldızlı yorum sonuçları, eşleşme vurgusu); eleştirmen mantık değişikliği bulmadı, kontrast hatalarını düzeltti. Ardından 4 alt ajan: yorum kutuları + AI içgörü, platform bağlantıları + WhatsApp sihirbazı, tüm sihirbazlar (`WizardSteps` kiti: QR, işletme oluşturma, denetim, admin şablon, menü kurulumu, sadakat, anket), ana sayfa + analitik + admin panosu + admin girişi. Kabuk: etiketli, daraltılabilir sol menü (işletme seçici menüde, liste kendi içinde kayar), üst satır 5 sekmeye indi. Silinen: mor kahraman kart stilleri (`pn-card-dark`, `pn-knob`, `pn-dark-row`…), `PanoStack`/`PanoTile`. Ayrıca `/r`: bağlı olmayan "AI yardımcı hazır" rozeti ve garanti edilemeyen "24 saat içinde" sözü kaldırıldı, yönlendirme ekranı verilen puanı gösteriyor; Pulse AI ayar notu "Anthropic, yedek olarak OpenAI". **Disipline**: §63, §64.
- **Chat prompt history (Stage 192)**: 2026-11-27/28 kullanıcı: *"aşağıdaki promptu geliştir ve uygula: ayrıca renk olarak getir.com'un renklerini kullanabilirsin mor olarak ve beyaz ile iyi olur sitenin ana marketing sayfalarında da böyle ilerleyerek devam et baştan sonra tara ve dashboardları kullanıcı dneyimini geliştirerek 2 tane tasarımı birleştir en iyi tasarımları deneyimleri kullan ve deneyimi artır sen de önerdiğin şey varsa yap. ayrıca dashboardda arama kısmını AI slop gibi yapma ve gelitşir tasarımını. (bunları yaparken değerlendirme sayfası olsun diğer alt sayfalar olsun hepsine de bak ve tüm her şey böyle uyumlu olsun  değerlendirme sadakat vs. de attığım tasarımlarla orantılı estetik mobil uyumlu yap tamamen)"*; *"ultracode ile yap ve en iyi şekilde yap gereksiz token da harcamamaya çalış"*; *"ek olarak dashboardlarda da sanki tasarım olarak birebir elementler vs. alınmamış gibi onu da ayarlar mısın? mesela yorumlar platform bağlantıları vs. kısımları ve sihirbazları da buna göre tasarla, estetik basit ve mobile uyumluluğunu da daha iyi hale getir. AI iç görü kısmını vs. estetikleştir, sen sana attığım en son tasarımdakilere göre yap paneli daha çok ilk tasarımdan beğendiğin az şeyi kullan sadece"*; *"ayrıca admin panel giriş tasarımına kadar her şeyi uçtan uca dashboard olarak son attığım ölçüde yap ve soldaki sidebar vs. tam gözükmüyor daha deneyim odaklı kulalnımn odaklılığa da odaklan lütfen."*; *"Devam et"*; *"Arakarda pr aç ve maine gönder"* (ara PR #784). Karar: Getir'in yalnız renk ailesi (logo/ad yok); müşteri renkleri veri olarak korundu; sol menü etiketli + daraltılabilir yapıldı (Fintora'nın yalnız-ikon şeridinden sapma, kullanıcı talebi). **Disipline override**: Stage 191'deki yeşil `#78FC90` palet, mor kahraman kart ve yalnız-ikon şerit kararları kullanıcı isteğiyle değişti; §62 yeşil marka rengi mora döndü.
- §38.275 — Stage 193 (`claude/purple-dashboard-pages`) Mor palet geri alındı, Yorumlar yeniden düzenlendi, sol menü yenilendi, sadakat kasasında QR doğrudan okunur. (i) Renk: panel tokenları Fintora siyah `#111110` + yeşil `#78FC90` + açık yeşil `#F1FDF3` (`pano.css`); `/r`, `/s`, `/l`, `/hesap` aynı palete codemod ile; pazarlama, giriş/kayıt, onboarding, faturalama, menü, embed ve hukuki sayfalar f418c307 (mor öncesi) hâline döndü (87 dosya); sadakat portalı varsayılanı yeşil; koruma testi yalnız Pulse lime'ı yasaklar (§64). (ii) Sol menü: beyaz, 28 px köşeli yüzen panel, 44 px satırlar, aktif siyah + yeşil ikon, daraltılmış 76 px. (iii) Yorumlar: Google yorumları ayrı üst sekme olmaktan çıktı, Yorumlar'ın içinde `ReviewSourceSwitch` (QR geri bildirimleri | Google yorumları); owner araç çubuğu iki satır (kaynak · arama · sayılı "Filtreler" penceresi, altında sakin durum sekmeleri); "Yönlendirmeler" filtresi pencereye eklendi; yüksek puanlı detay notu "müşteri paylaşımını platformda yaptı" yerine "müşteriye … yorum sayfası açıldı" (D1). (iv) `ScanDialog`: `BarcodeDetector` yoksa `jsqr` (§30.3). Doğrulama: tsc 0, eslint 0, 2469 test, 1440 + 375 px görsel kontrol. **Disipline**: panel vurgusu siyah + yeşil; aynı konunun ikinci veri kaynağı yeni üst sekme değil sayfa içi seçicidir; güvenlik ağının siyah hapa çevirmemesi gereken sakin sekme `data-tone="soft"` taşır.
- **Chat prompt history (Stage 193)**: 2026-11-28 kullanıcı: *"Ayeuca sadakat kartında qr okut diyince okutsun direk onu da ayarla / Moru beğenmedim sen önceki rengine vs dön ama tasarım olarak olmuş sana verdiğim tenklere dönersen daha önceki tasarımda okrydir sonra maine al / Ve yorumlar sayfasıjı da baştan sana verdiğim tasarım mimarisi ile ne iyi iekilde tasarla sorunları çöz ve maine yolla / Yorumlarda google yprumlar vs yok sen tasarımı daha estetikleştir ve her yere yayarak dediklerimi yap side barımda modern güzel yap"*. Yorum: "sana verdiğim renkler" = Fintora referansının siyah + yeşil paleti (panel ve müşteri sayfaları); "daha önceki tasarım" = pazarlama/giriş yüzeylerinin mor öncesi hâli. **Disipline override**: Stage 192 / §64 Getir moru kararı kullanıcı isteğiyle geri alındı.
- §38.276 — Stage 194 (PR #786 + `claude/panel-scan-fixes`) AI yalnız istekle, panel taraması ve tasarım düzeltmeleri. (i) AI: yanıt taslağı ve yorum özeti yalnız düğmeyle; arka plan taslakları ve iki autodraft cron'u `PULSE_AI_AUTO_DRAFT=on` olmadıkça kapalı; elle üretilen taslak kaydedilir; ayarlardaki otomatik taslak anahtarları kaldırıldı (§15). (ii) Tarama: Playwright ile 21 owner + 25 admin sayfası, 1440 ve 375 px (konsol hatası, yatay taşma, üst üste binen kontroller). Gerçek bulgular: panelde çerez kartı sihirbaz düğmelerini kapatıyordu (owner panelinde gizlendi), ana sayfada React key uyarısı (sunucudan prop olarak geçen `footer` öğesine `key`), sol menüde işletme seçici stili uygulanmıyordu (utility katmanı eziyordu; sınıflar bileşene taşındı), admin sol menüsünde uzun liste kesik görünüyordu (alt kenarda solma). Yapışkan alt çubuk altından kayan içerik ve kaydırılan listeler sahte bulgu. (iii) Tasarım: ana kart kısayol haplarına tek kelimelik ad, Yorumlar başlığı / sekmeler / kartlar diğer sayfalarla aynı hizada, yanıt kutusunda "AI taslağı" düğmesi, admin yorumlar owner ile aynı araç çubuğu, Müşteriler'de iki satıra kırılan KPI adı kısaldı. **Disipline**: yorum açmak gibi pasif bir eylem AI çağırmaz; `@layer components` içindeki panel kuralı Tailwind utility'sini ezemez, bileşenin kendi sınıfını değiştir; sunucu bileşeninden istemci bileşenine prop olarak geçen JSX öğesine `key` ver (React geliştirme uyarısı).
- **Chat prompt history (Stage 194)**: 2026-11-28 kullanıcı: *"AI taslağını da oluştur deneden oluşturmasın token harcamaz böylece ve yorumlar sayfası gibi diğer tüm sayfalara bak hataları overlapleri takılmaları çöz ve maşne gönder / Ara bir kayıt aç maşne gönder sonra devaö et limit yenilenince"*; devamında *"Ve tasarım olarak dediklerimi kontrolmet daha iyi yap en iyi olsun"*. Yorum: "oluştur demeden oluşturmasın" = taslak yalnız düğmeyle; aynı kural yorum özetine de uygulandı (kullanıcıya bildirildi). Analitik sayfasındaki önbellekli AI içgörüleri kapsam dışı bırakıldı. Disipline override: §15 / §43 otomatik taslak akışı varsayılan olarak kapandı.
- §38.277 — Stage 195 (PR #787 + `claude/funny-hopper-mnsg63`) Panel vurgusu Pulse lime ve belge eşitlemesi. (i) PR #787: panel ile `/r`, `/s`, `/l`, `/hesap` vurgusu Fintora yeşilinden Pulse lime `#C6F24E`'ye (açık ton `#F4FBDC`) geçti; koruma testi artık emekli vurguları (lumin lime, Fintora yeşili, mor) yasaklar; sol menüye "Genel" bölümü (günlük 4 sayfa) ve altta kullanıcı kartı + yuvarlak Yardım / daralt düğmeleri geldi (admin aynı kart). (ii) O oturum belgeleri güncellemeden bitti; bu oturumda §11, §23.3, §42, §57, §63, §64, `DASHBOARD_DESIGN.md` ve panel-design skill koda eşitlendi (skill testin yasakladığı `#78FC90`'ı öneriyordu), `pano.css`'te mor döneminden kalan `--pn-lavender` takma adı kaldırıldı. Doğrulama: tsc 0, eslint 0, 2469 test, canlı `/api/health` b2040f4. Tarayıcı taraması bu oturumda yapılmadı. **Disipline**: palet ya da düzen kararı değişince §63/§64 + `DASHBOARD_DESIGN.md` + skill, koruma testiyle aynı PR'da güncellenir.
- **Chat prompt history (Stage 195)**: lime kararının asıl kullanıcı mesajı bu oturumda yoktu (PR #787 önceki oturumda birleşti). 2026-11-28 kullanıcı: *"Kalan işleri eksiksikz kontrol et ve devam et"*, *"Opus ile bak"*, *"Gereksiz token harcamadan ilerle"* (başlatılan iki Opus ajanı durduruldu; iş tek oturumda, tarayıcı taraması olmadan bitirildi). **Disipline override**: §64'teki "Pulse lime'ı panele geri getirme" kuralı PR #787'deki kullanıcı isteğiyle tersine döndü.
- §38.278 — Stage 196 (`claude/funny-hopper-mnsg63`) Pazarlama sitesi Pulse renk ve yazı tiplerine döndü: `ritim.css` tokenları grafit + lime + Pulse grileri, birincil buton lime + grafit yazı, başlıklar Clash Display, gövde Inter, eyebrow JetBrains Mono; `rt-script` lime vurgulu kelime oldu; Pulse sınıflarını yeşile çeviren güvenlik ağı kaldırıldı; `fonts.ts`'ten Figtree / Source Sans 3 / Caveat silindi. Ana sayfaya üç konuya uygun Unsplash fotoğrafı eklendi (`qr-telefon`, `musteri-telefon`, `menu-telefon`; logolu adaylar elendi; Openverse/rawpixel CC0 aramasında uygun sonuç çıkmadı). Düzen, ölçüler ve içerik değişmedi. **Disipline**: pazarlama renk kararı `ritim.css` `--rt-brand-*` + §62 + `MARKETING_DESIGN.md` birlikte değişir.
- **Chat prompt history (Stage 196)**: 2026-11-28 kullanıcı: *"Dashbıard dışında anasayfa tasarımlarını da pulse'a geçir ve görselleri de şnternetten telifsiz uygun görseller bularak yap ve geriye kalan işlerini de yap"*. Yorum: "pulse'a geçir" = renk + yazı tipi (§11), Ritim düzeni korunur. **Disipline override**: §62'deki "kullanıcı yeşilde kalmayı seçti; değiştirme" kuralı bu istekle kalktı.
- §38.279 — Stage 197 (`claude/funny-hopper-mnsg63`) Panellere mobil alt sekme çubuğu: `PanelMobileNav` `bottomEntries` (owner Panel / Yorumlar / QR / Analitik, admin üst sekmeleri) + "Menü" (çekmece). yüzen "liquid glass" hap (buzlu beyaz cam: %58–72 beyaz, `blur(24px) saturate(185%)`, üst ışık yansıması, ince kenar; `backdrop-filter` yoksa %92 beyaz), aktif simge lime dairede; `pano.css` `pn-bottomnav`, görünürken `--dash-bottom-nav-h` büyür (23 yapışkan öğe otomatik yukarı kalkar) ve `#panel-main-content` alt boşluk alır. 375 px'te owner ana sayfa, Yorumlar, QR sihirbazı, Müşteriler, çekmece ve admin panosu kontrol edildi, konsol hatası yok. **Disipline**: mobilde sabit alt öğe `bottom-[calc(var(--dash-bottom-nav-h)+12px)]` kullanır.
- §38.280 — Stage 198 (`claude/great-clarke-tjzmnl`) Sadakat katılımı tek adım, telefon isteğe bağlı, buaze.com girişinde müşteri ayrımı, sade dil, "Buaze ile" kartı, panel taraması. (i) `/l/[slug]` `JoinView`: "Google ile katıl" Firebase penceresi + hesap + kart tek dokunuşta; kapakta ikinci "Giriş yap" yok; "Google olmadan katıl" yalnız ad + soyad (§61). (ii) Telefon hiçbir yerde zorunlu değil: katılım API, hesapla katılma, kasada kart açma (ad ya da telefon), telefonsuz kart bağlama (bağlantı yeterli) ve ayrılma (hesap ya da kart kodu); `/hesap` kayıtta telefon/doğum günü katlanır. (iii) buaze.com giriş sayfası Google'da işletme hesabı olmayan e-postaya kendiliğinden deneme hesabı açmaz (`allowCreate: false` → `NO_BUSINESS_ACCOUNT`), müşteri hesabı varsa "Sadakat kartlarıma git"; formun altında "Müşteri girişi". (iv) NPS → "Memnuniyet farkı" / "Tavsiye skoru", MRR → "Aylık tekrarlayan gelir", kohort/huni/segment/widget sade karşılıklarıyla (owner, admin, CSV, pazarlama; §58). (v) "Buaze ile" kartı (§58). (vi) Yerel Postgres + `next dev` ile 40 owner/admin/public sayfası 1440 ve 390 px Playwright taraması; Yorumlar sayfası (owner + admin) 24 px yerine 28 px kenar boşluğu (diğer sayfalarla aynı hiza), müşteriler KPI etiketi tek satıra. **Disipline**: kart / hesap akışında ikinci bir giriş sayfasına yönlendirme yerine işlem aynı ekranda biter; bir kişisel veri alanı ancak ürün onsuz çalışamıyorsa zorunludur; panelde kısaltma ya da İngilizce metrik adı (NPS, MRR, KPI) yazılmaz.
- **Chat prompt history (Stage 198)**: 2026-11-28 kullanıcı: *"kalan işleri bak önerdiğin kararları uygula ve panel bozukluk vs. olmasın estetiklik olsun ayrıca NPS gibi anlaşılmayan ifadeleri ya kaldır ya da kişinin anlayacağı gibi yap ve müşteri üye oluyor ya giriş yaparken normal buaze.com2dan google ile onu da ayarla"* + *"ek olarak sadakat kartında giriş yap kayıt ol kısımları 2 defa oluyor direkt kayıt ol diyince google ile girsin ve telefon no doldurma alanı zorunlu olmasın hatta tel no isteme hiç kişi isterse kendi girsin."*; ara mesaj *"mesela buazeye geldiğinden beri google puanın bu kadar % arttı vs. de ekleyebilirsin"*. Önceki oturumun öneri listesine bu oturumdan ulaşılamadı (oturum kaydı silinmiş); "kalan işler" olarak Stage 195'te yapılmayan tarayıcı taraması uygulandı ve kullanıcıya söylendi. "buaze.com'dan Google ile giriş" = ana sitenin giriş sayfasında Google ile gelen müşterinin işletme hesabına dönüşmemesi + müşteri hesabına yönlendirilmesi olarak yorumlandı. **Disipline override**: §60/§61 "misafir katılımda telefon zorunlu" kuralı kullanıcı isteğiyle kalktı.
- §38.281 — Stage 199 (`claude/great-clarke-tjzmnl`) Yorumlar masaüstü kaydırması, e-postasız geri bildirimde yanıt yok, sade düşük puan formu, sadakat ekranı, teknik SEO. (i) Yorumlar (owner + admin): lg'de tek satır başlık, boşken tek satırlık yanıt kutusu, başlık üzerinde tekerlek listeyi kaydırır (§63). (ii) Yanıt kuralı: 1–3★ + yanıtsız + müşteri e-postası (§58); rozet, detay notu, sayaçlar, filtre, ana panel/sağlık/aylık rapor yanıt oranı, arka plan taslakları, reply API 422 `no_customer_email`, düşük puan maili (`canReply`, sahte Slack kısayolları gerçek bağlantılarla). (iii) `/r` düşük puan formu tek ekran (§19.1). (iv) Sadakat müşteri ekranları yeniden tasarlandı (cüzdan kartı, bilet tarzı QR bloğu, `portal-colors.ts`, `PortalRings.tsx`); "Google ile katıl" klasik beyaz Google düğmesi, onay kutusu beklemeden Google'ı açar, kabul düğme altındaki "Devam ederek…" satırıyla, kampanya izni ayrı ve işaretsiz (§61). (v) SEO: 184 site haritası URL'sinin taraması (yinelenen başlık/açıklama yok, hepsinde canonical, tek H1, hreflang, JSON-LD geçerli); yardım makalelerine site haritasında hreflang, robots'a ClaudeBot / Claude-SearchBot / Claude-User / Perplexity-User, hukuki sayfa meta açıklamaları 160 karakterde kesilir (`metaDescription`), iki uzun başlık ve iki uzun açıklama kısaltıldı. Not: `next dev` aynı anda çok istek alınca `.next/prerender-manifest.json`'ı bozabiliyor (tüm sayfalar 500); yerel taramada dosyayı onaran bir bekçi kullanıldı, üretimi etkilemez. **Disipline**: yanıt verilemeyen kayda "yanıt bekliyor" deme; müşteri formuna okunmayan alan ekleme; kabul metni düğmenin yanındaysa onay kutusu düğmeyi engellemez.
- **Chat prompt history (Stage 199)**: 2026-11-28 kullanıcı: *"Devam et ve seo uyumlu mu bak marketing sayfaları teknik seo olarak geliştir sitemap vs düzenle ayrıca owner ve dasboard panelde yorumlar kısmına yıklayınca aşağıminöe olayı masaüstünde sıkıntılı onu da çöz ve hepsini maine al sadakat kartı için müşteriye çıkan ekranı da estetikleştir"*; ara mesajlar *"Ayrıca mail adresi bırakmayaj kişiye mesaj yollama çıkıyor o da çıkmasın ve bu tarz başka mantıksız hata varsa da kontrol et ve düzelt, yanıt bırak diye de çıkmasın bunu da ayarla"*, *"Ve yorum burakan kişi düşük puan verince ki yorum kısmı basit yap çok karmaşık gereksiz fazla olanları çıkart"*, *"Sadakat kartında google ile katıl kısmı direk klasik google butonu olsun hemen google'a atsın vizde normal ğye olur gibi"*, *"Şimdi yapmadıklarını yap ve maine al"*. Yorum: "yanıt bırak" = "Yanıt bekliyor" rozeti/sayaçları. **Disipline override**: §19.1 düşük puan formundaki kampanya izni kutusu ve §61 Google katılımındaki zorunlu onay kutusu kullanıcı isteğiyle kaldırıldı.
- §38.282 — Stage 200 (`claude/serene-pasteur-l53sqs`, PR #793 + sonrası) Ölü kod, metin doğruluğu, tanıtılmayan özelliklere sayfa. (i) PR #793: kullanılmayan dosya/export/CSS silindi (§34.5 2026-11-29 satırı); metinler ürüne çekildi (e-postasız geri bildirime yanıt yazılamaz, menü 12 stil, CSV seçilen dönem, müşteri formunda kampanya izni yok); `docs/KALANLAR.md` açıldı. (ii) Yeni özellik sayfaları: `/features/qr-codes` (panel QR sihirbazı: etiket ≤20 karakter, varsayılan akış ya da tek platform, kontrast uyarısı, PNG + A5 PDF; statik oluşturucudan farkı), `/features/google-reviews` (Places: adla ara, puan, yorum sayısı, en çok 5 yorum, 6 maddelik kontrol listesi, otomatik yorum bağlantısı; içerik saklanmaz; Google'dan yanıt "erişim onayına bağlı", tek yerde), `/features/multi-location` (işletme seçici, işletmeler tablosu, şube raporu 7/30/90 gün PDF, tüm işletmelerde platform matrisi, sosyal linki uygula, şubeye göre ekip yetkisi, zincir sadakat kartı, paket sınırları 1/3/10). Üçü katalog (`feature-catalog.ts`), menü, alt bilgi (Fiyatlandırma Kaynaklar'a taştı), `/features` sayfası, ana sayfa ürün kartları (artık 3 sekme: Yorumlar / Yönetim / Araçlar), `llms.txt`, site haritası önceliği ve ilgili özellik bağlantılarında. Maketler `QrStudioMock` (taranamayan dekoratif QR deseni), `GoogleProfileMock`, `BranchesMock`. (iii) PR3 ince ayar ve doğruluk: ana sayfa Pulse AI bölümü gökkuşağı degradesinden Pulse'a (grafit başlık + ikinci cümlede lime işaret, grafit→lime çerçeve; aktif sekme sınıfı `rt-is-on` düzeltildi), telefonda ürün kartları yatay kaydırmalı tek sıra, sohbet balonu telefonda yarım ekran kaydırılana kadar gizli (hero düğmesini kapatıyordu; kaldırılmış alt menü için kalan 96 px boşluk 16 px'e indi), hero "Paketleri gör" satırı düzgün kırılır, "2026" rozeti yerine düz etiket, çapa hedefleri sabit menünün altında kalmaz (`scroll-margin-top`). Metinler: Pulse AI taslağı yalnız istekle (otomatik taslak ayarı anlatımı kaldırıldı; pulse-ai sayfası, SSS, yardım), geri bildirim formunda kampanya izni yok (anket ve sadakatte var), kaldırılmış "yeni cihaz" uyarısı yardım makalelerinden çıktı, konu etiketi seçimi kaldırıldı. SEO: 4 başlık ve 1 açıklama sınıra çekildi; 102 pazarlama adresinin telefonda taranması (200, taşma yok, tek H1, konsol hatası yok). **Disipline**: yeni özellik sayfası = sayfa + katalog + menü + alt bilgi + ana sayfa kartı + `llms.txt` + `generate-public-routes.mjs` + `route-overrides.ts`; maket içinde gerçek URL kodlayan QR kullanma; erişime kapalı özelliği yalnız "erişim onayına bağlı" diye bir kez an.
- **Chat prompt history (Stage 200)**: 2026-11-29 kullanıcı: *"Repoya bak detaylı incele markwting sayfalarındaki bileşenlere dashbıardlara vs kalanlara tğm hepsini yap ve marketing sayfalarındaki tanıtım olanları daha estetik ince ayar yaparak maine gönder ve tüm her şeyi google dostu yap tanıtmadıklarını tanıt aayfa aç vs ve gereksizleri sil veya ölü kodları da sil"*; ara mesaj *"Haftalık limit bitmeden de pr aç maine gönder ve kalanlar dosyaısnı gğncelle iş kalıersa"*. Yorum: iş PR'lara bölündü, her biri main'e; yarım kalanlar `docs/KALANLAR.md`'de. "Tanıtmadıklarını tanıt" = panelde olup pazarlama sayfası olmayan özellikler (QR kodları, Google yorumları, çok şubeli kullanım). Disipline override yok.
- §38.283 — Stage 201 (`claude/serene-pasteur-l53sqs`) Kalan ince ayarlar. (i) **SSS cevapları açılmıyordu**: `RtFaqList` düğmesi `<h3>` içine alınınca `.rt-faq__q[aria-expanded] + .rt-faq__a` kardeş seçicisi hiç eşleşmedi; ana sayfa, tüm özellik ve sektör sayfalarında soru siyaha dönüyor, cevap 0 px kalıyordu. Seçici `.rt-faq__item:has(...) .rt-faq__a`. (ii) "Nasıl çalışır" (`RtStickyFeature`): numaralı adımlar (mono "01"), başlık Clash 32 px, açıklamalar her adımda okunur (pasif `--rt-ink-500`), adım arası çizgi, satır yüksekliği 380 → 248 px (masaüstü 2496 → 1755 px); telefonda yapışkan fotoğraf olmadığı için tüm adımlar tam renk, ok yok, fotoğraf 320 px. Başlık "üç adımda işler" → "nasıl işler" (beş madde var). (iii) Blog kenar çubuğu bülten kartı koyu zeminden `#FAFAFA` kartına: `NewsletterSignup` açık zemin için yazılmış, onay bağlantıları siyah zeminde görünmüyordu. (iv) Alt bilgi ≤1279 px'te `.rt-footer-brand` tam satır (kural eskiden artık var olmayan `.rt-footer-mark`'ı hedefliyordu). (v) Metin: "Hesap sümeni" → "Adisyon kabı"; pazarlamada "segment" → "müşteri grubu" (§58). `/features/customers` bilinçli olarak açılmadı (liste yalnız özel formda iletişim bırakanlar; ayrı sayfa abartı olurdu). **Disipline**: etkileşimli bileşene sarmalayıcı (başlık, `<span>`) eklerken `+` / `~` kardeş seçicilerini kontrol et; `NewsletterSignup` yalnız açık zeminde.
- **Chat prompt history (Stage 201)**: 2026-11-30 kullanıcı: *"Devam et"* (önceki oturumun `docs/KALANLAR.md` maddeleri). Disipline override yok.
- §38.284 — Stage 202 (`claude/serene-pasteur-l53sqs`) Dört yeni blog rehberi, TR + EN (8 yazı), migration `20261204090000_blog_product_guides` (`INSERT … ON CONFLICT (slug, locale) DO NOTHING`, sabit id `bzpost_*`, konu başına ortak `translation_group_id` `bz-guide-*`, `$bz$` alıntı): dijital sadakat kartı (`dijital-sadakat-karti-nasil-kurulur` / `digital-loyalty-card-guide`), QR menü (`qr-menu-nasil-hazirlanir` / `how-to-create-a-qr-code-menu`; Fiyat Etiketi Yönetmeliği Ekim 2025 değişikliği temkinli anılır, giriş listesi ve istekte liste yükümlülüğü devam), müşteri memnuniyeti anketi (`musteri-memnuniyeti-anketi-nasil-hazirlanir` / `customer-satisfaction-survey-questions`), Google İşletme Profili kontrol listesi (`google-isletme-profili-nasil-optimize-edilir` / `google-business-profile-optimization-checklist`). Konular canlı blogla çakışmaz; her yazı ilgili özellik sayfasına bağlanır, ürün iddiaları koddan doğrulandı (12 stil / 12 rozet / 12 alerjen, 5 soru tipi / 8 şablon / CSV, sadakatte telefon zorunlu değil, Places 6 maddelik kontrol listesi), sadakat yorumdan ayrı, akış D1 ile anlatılır, rakam vaadi yok. Kapak fotoğrafları `public/images/site/` (yeni görsel yok). Başlık ≤62, açıklama ≤160 karakter; sayfalar hreflang + site haritası çiftleriyle. **Disipline**: yeni blog yazısı migration ile `ON CONFLICT DO NOTHING` eklenir (admin düzenlemesini ezmez); tarih/okuma süresi metni yerel biçimde; yasa/yönetmelik anıldığında resmi metne yönlendir, kesin hüküm verme.
- **Chat prompt history (Stage 202)**: 2026-11-30 kullanıcı: *"İçerikk ekle birden fazla"*. Yorum: "içerik" = SEO için yeni blog yazıları (§35.11 asıl kaldıraç), panelde olup blogda anlatılmayan özelliklerle ilgili 4 konu, TR + EN. Disipline override yok.
- §38.285 — Stage 203 (`claude/serene-pasteur-l53sqs`) Blog yazılarına kodla çizilmiş, hareketli Buaze ekranları (§51 "Ürün sahneleri"): 9 sahne (QR ile puan akışı, yanıt kutusu, Google profili, platform bağlantıları, sadakat kartı, QR menü, menü analitiği, anket, tavsiye skoru), yalnız CSS animasyonu, yeni paket ve veritabanı değişikliği yok. Yerleşim kodda (`src/lib/blog-figures.ts`, yazı slug'ı → n'inci bölümün ilk paragrafından sonra); 8 yeni rehber + 12 canlı yazı. Desteklenen 10 platformun logoları (`PlatformLogo` + `REVIEW_PLATFORMS`) platform bağlantıları, QR akışı ve Google profili sahnelerinde. Ekran görüntüleriyle kontrol: 1440 ve 390 px, zaman çizelgesinin 4–5 anı, hareket azaltma; taşma ve konsol hatası yok. **Disipline**: blog görseli yalnız gerçek bir Buaze ekranını anlatır (örnek veri "Örnek Kafe", "Örnek veri" etiketli; isimli müşteri, rakam vaadi yok); desteklenmeyen platformun logosu gösterilmez.
- **Chat prompt history (Stage 203)**: 2026-11-30 kullanıcı: *"içeriklere qnimasyonlu kodlardan sistemden görüntüler vs. ekle yap tasarla ve bakan kişinin dikkatini çeksin ayrıca çok bğensin"*; ara mesaj *"ek olarak. uber yemeksepeti vs. ve diğer platformların  da logolarını ekle"*. Yorum: "içerikler" = blog yazıları; "sistemden görüntüler" = gerçek panel/müşteri ekranlarının kodla çizilmiş hareketli kopyaları. Uber Eats Buaze'nin desteklediği 10 yorum platformundan biri olmadığı için eklenmedi (`review-platforms.ts` notu: listelemek var olmayan entegrasyon iddiası olurdu); kullanıcıya bildirildi. Disipline override yok.
- §38.286 — Stage 204 (`claude/serene-pasteur-l53sqs`) Ürün ekranları sitenin geneline, resmi platform logoları, sektöre uygun fotoğraflar. (i) Sahneler `src/components/product-scenes/`'e taşındı (blog dışı kullanım), yeni Denetim Merkezi sahnesi, sektöre göre örnek işletme (`sample`), sayfa modu; ana sayfada platform bölümü (fotoğraf yerine logolu bağlantı ekranı) ve "Yorumların ötesinde" sekmeli tur (sadakat, QR menü, anket, denetim); 8 özellik sayfasında "Ekranda nasıl görünür?", 6 sektör sayfasında akış sahnesi, entegrasyonlar sayfası (§51 "Ürün sahneleri"). (ii) `public/platforms/*.svg` resmi logolarla yeniden üretildi (Google kimlik "G", Yandex ve Foursquare vektör; diğerleri resmi uygulama/site ikonu, 96 px PNG SVG içine gömülü; kaynaklar MARKETING_IMAGES.md); Trendyol GO'nun güncel adı "Uber Eats Trendyol Go" (tgoyemek.com) — tüm etiket ve metinlerde ad + renk `#06C167` (platform anahtarı `trendyol_go` aynı). (iii) Otel sayfası restoran fotoğrafı kullanıyordu, klinik ve kuaför sayfalarında fotoğraf yoktu: `otel-lobi`, `klinik`, `kuafor` (Unsplash). Açık PR'lar (#748, #752, #781) birleştirilmedi: ilk ikisi eski depo geçmişinde (ortak geçmiş yok) ve geçersiz, #781'in Claude review workflow'u iki çalıştırmada da başarısız. **Disipline**: platform logosu elle çizilmez, resmi kaynaktan alınır ve kaynak belgeye yazılır; bir platformun adı değiştiyse etiket haritalarıyla birlikte metinler de güncellenir.
- **Chat prompt history (Stage 204)**: 2026-11-30 kullanıcı: *"açık pr'lar gözüküyor hepsi okeyse maine merge et ve daha fazla anasayfada programdan sakadat kartı qr vs. görüntü verebilrisen veya diğer alt sayfalarda vereblirsen iyi olur ve içeriğimizi iyi anlatacak şekilde blog vs. yapabilirsin ve diğer alt sayfalarını da tek tek kontrol et ve daha iyi geliştirip maine gönder hem içerik hem tasarım (tasarımlar alt sayfalarda uyumlu olsun ama fotolar vs. ona uygun yap daha doğrusu önerdiğin gibi ilerle)."*; ara mesajlar *"ayrıca kullanıcı giriş ekranını da tasarla ve daha iyi hale getir ve girişe işletme girişi veya müşteri girişi ekle o kuruguyu en iyi nasıl oalcğaına inanıyorsan öyle yapabilirsin."*, *"logolar bozuk netten tara ve düzgün logoları ekle"*. Yorum: "uber" = Trendyol GO'nun yeni adı (Uber Eats Trendyol Go). Disipline override yok.
- §38.287 — Stage 205 (`claude/serene-pasteur-l53sqs`) Giriş ekranı: "İşletme / Müşteri" seçimi. `/[locale]/auth/login` artık `LoginSwitcher` (istemci): üstte iki seçenekli sekme (ok tuşları, `?hesap=musteri` ile müşteri tarafı açılır ve adres güncel kalır), işletme tarafında mevcut `LoginForm`, müşteri tarafında Buaze müşteri hesabı formu (`AuthView` `embedded`: kendi h1'i ve kart zemini yok; Google ile tek dokunuş, kayıt ve şifre sıfırlama aynı) — müşteri oturumu açıksa "Kartlarıma git". Sağ koyu panel seçime göre değişir ve hareketli ürün ekranı gösterir (işletme: QR ile puan, müşteri: sadakat kartı). İki form aynı görünümde: yuvarlak alanlar, sade etiketler ("E-posta", "Şifre"; eski "Kurumsal/Kişisel E-posta", "Güvenli Şifreniz" kalktı), Google düğmesi ortada, telefonda gri kart içinde beyaz alanlar; isimli örnek adres (emre@…) yerine "ornek@isletmeniz.com". `/hesap/giris` yerinde (sadakat akışları `next` ile oraya gider). **Disipline**: sunucu bileşeninden istemci bileşenine prop olarak geçen öğelere `key` ver (fragment yerine tek kapsayıcı); aynı sayfada iki giriş formu aynı alan ve düğme stilini kullanır.
- **Chat prompt history (Stage 205)**: 2026-11-30 kullanıcı: *"ayrıca kullanıcı giriş ekranını da tasarla ve daha iyi hale getir ve girişe işletme girişi veya müşteri girişi ekle o kuruguyu en iyi nasıl oalcğaına inanıyorsan öyle yapabilirsin."*; ara mesaj *"ayrıca limit %99 olunca haftalık hepsini pr aç gönder ve kalanlara yaz gönder"* (kullanım yüzdesi görülemediği için her parça bitince PR + KALANLAR güncellemesi). Disipline override yok.
- §38.288 — Stage 206 (`claude/serene-pasteur-l53sqs`) Canlıdaki ara sıra React #418 hidrasyon hatası bulundu ve düzeltildi (§65). Ana sayfa, Denetim Merkezi ve sadakat sayfasında yüklemelerin bir kısmında React sunucu HTML'ini atıp sayfanın tamamını istemcide yeniden çiziyordu; geliştirme modunda 16 denemede hiç çıkmadı. Teşhis: üretim react-dom dosyası tarayıcıda araya girilerek değiştirildi (Playwright `route`), 418'i atan fonksiyona lif ve DOM imleci yazdırıldı: React `[locale]` düzenindeki sarmalayıcı `div`'i eşlerken imleç o `div`'in ilk çocuğundaydı (yapılandırılmış veri `<script>`'i). Neden Next 15.5'in içinde gelen React'te (19.2.0-canary-0bdb9206-20250818) bilinen bir hata, upstream düzeltme facebook/react#35494. Düzeltme bir webpack ön-loader'ı (`scripts/react-hydration-replay-fix.cjs`); tarayıcıda deterministik tekrar üretimde (askıda kalan çocuklu `div`, geçiş içinde hidrasyon) düzeltmesiz 6/6 #418, düzeltmeyle 0/6. **Disipline**: yalnız üretimde ve ara sıra görülen hidrasyon hatasını kodumuzda arayıp bileşen yeniden yazmadan önce React'in 418'i attığı yerde lifi ve DOM imlecini yazdır; vendored kütüphane hatası `node_modules`'ı yerinde yamalayarak değil derleme zamanı loader'ıyla düzeltilir (webpack önbelleği `node_modules`'ı sürümle izler).
- **Chat prompt history (Stage 206)**: kullanıcı talebi değil; 2026-11-30'da PR #799 canlıya çıkınca yapılan doğrulamada bulundu. Kullanıcının o oturumdaki isteği: *"ayrıca limit %99 olunca haftalık hepsini pr aç gönder ve kalanlara yaz gönder"* (her parça ayrı PR). Disipline override yok.
- §38.289 — Stage 207 (`claude/serene-pasteur-l53sqs`) Üç yeni blog rehberi, TR + EN (6 yazı), migration `20261205090000_blog_product_guides_2` (`ON CONFLICT (slug, locale) DO NOTHING`, sabit id `bzpost_*`, `bz-guide-*` çevirileri): yapay zekâ ile yorum yanıtı (`yapay-zeka-ile-yorum-yaniti-nasil-yazilir` / `how-to-reply-to-reviews-with-ai`; taslak yalnız istekle, ton seçimi, gönderim öncesi kontrol, e-postasız geri bildirime yanıt yok, Google yanıtı erişim onayına bağlı, sağlayıcı Anthropic + yedek OpenAI, Pulse AI Büyüme/Zincir), çok şubeli işletmeler (`cok-subeli-isletmelerde-yorum-yonetimi` / `review-management-for-multi-location-businesses`; şube başına QR + etiket, bildirim e-postası şubeye, roller ve şube kapsamı, işletmeler tablosu, tüm işletmeler platform matrisi, şube raporu, zincir sadakat kartı, paket sınırları 1/3/10) ve Google yorum linki (`google-yorum-linki-nasil-alinir` / `how-to-get-a-google-review-link`; İşletme Profili, Place ID, Buaze'de adla arama, test, paylaşım, diğer platformlar, eşit sunum kuralı). Hareketli ürün ekranı yerleşimleri `blog-figures.ts`'te; blog temizleyicisi artık özniteliksiz `<code>` kabul eder (uzun adresler telefonda satır kırar). Denetim kontrol listesi konusu yazılmadı: Denetim Merkezi menüde yalnız verisi olan hesaplara görünür (§57), yeni okuyucu panelde bulamazdı. **Disipline**: blogda tanıtılan özellik yeni bir hesabın menüsünde görünür olmalı; gizli bir aracı (§57) anlatan yazı yazmadan önce görünürlük kararı alınır.
- **Chat prompt history (Stage 207)**: 2026-11-30 kullanıcı: *"…ve içeriğimizi iyi anlatacak şekilde blog vs. yapabilirsin…"* (Stage 204'teki isteğin parçası). Disipline override yok.
- §38.290 — Stage 208 (`claude/serene-pasteur-l53sqs`) Alt sayfa denetimi. Canlıda 34 TR pazarlama sayfası 390 ve 1440 px'te tarandı (konsol hatası, yatay taşma, bozuk görsel, tek H1, 112 iç bağlantı): bulgu yok; ödeme bağlantılarındaki 307 beklenen (girişe yönlendirme). Küçültülmüş tam sayfa görüntülerinden tasarım tutarlılığı kontrol edildi: tüm sayfalar aynı Ritim + Pulse dilinde. İçerik eksikleri giderildi: iki yeni ürün sahnesi (`rating-analytics`: puan hacmi, yönlendirme / özel geri bildirim, ortalama, memnuniyet farkı; `branch-report`: üç şubeli şube raporu, bozuk bağlantı vurgusu, PDF), analitik raporlar ve çok şubeli işletmeler özellik sayfalarına "Ekranda nasıl görünür?" bölümü (eskiden bu iki sayfada yoktu), çok şubeli blog yazısında şube raporu sahnesi, Google uyumu sayfasında "Akış adım adım" adımlarının yanında QR akışı sahnesi (masaüstünde yapışkan). **Disipline**: her özellik sayfasında en az bir ürün sahnesi; uygun sahne yoksa yeni sahne yazılır, alakasız sahne konmaz.
- **Chat prompt history (Stage 208)**: 2026-11-30 kullanıcı: *"high mod ile ilerle ve haftalık limit bitmeden bitir hepsini"*, *"en son maine merge etmeyi unutma"*. Disipline override yok.
- §38.291 — Stage 209 (`claude/busy-keller-xa0k3p`) Paketler güncel özelliklere göre + satış akışı. Keşif (7 ajan): canlı fiyat sayfası eski DB satırını ("7 tema") gösteriyordu, Zincir'in tek farkı (Google yanıtı) kiracı kilidinde, denemesi biten sahip giriş yapamadığı için ödeyemiyordu, ekip üyeleri kendi 14 günlük denemesini alıp sahip ödese de kilitleniyordu, deneme bitiş e-postası var olmayan paketler + sahte %50 satıyordu, fiyat sayfasında modül karşılaştırması ve ana sayfada fiyat yoktu, kapalı modüller "yönetici kapattı" diyordu, alt bilgi "KDV dahil değil" diyordu (sözleşme ve ödeme KDV dahil), ~12 yüzey "İstediğiniz zaman iptal" diyordu, widget ortalamayı yalnız 4-5★'tan hesaplıyordu. Yapılan (§15.2 güncel): Başlangıç'a dijital menü, USD karşılıkları TL'ye eşit (10/20/50), güncel maddeler; göç `20261206090000_plan_catalog_refresh` (+ Başlangıç sahiplerinde menü AÇILIR) ve göç-katalog eşlik testi; `src/lib/plan-offer.ts`; /pricing karşılaştırma tablosu + Offer JSON-LD + deneme/dönem bitiş notu + oturumlu sahibe doğrudan ödeme; ana sayfada `HomePricing`; özellik sayfalarında paket notu; `TRIAL_FACTS`; denemesi biten sahip girer ve /pricing'e yönlenir; ekip üyesi `plan='team'` + sahibin durumu (`workspace-access.ts`, göç `20261206100000`); `safe-next.ts` ile `?next`; oturumsuz "Kartla öde" kayda + geri ödemeye; `PlanLockedNotice` + `/api/billing/plan-context`; faturalama kartı (deneme durumu, N/M işletme, paket değişince kapanacaklar, uygulanmayan AI kotası silindi); TrialBanner yenileme hatırlatması; deneme ve yükseltme e-postaları canlı paketlerden (göç `20261206110000_trial_mail_copy` bayat DB metnini siler); deneme sırasında ödemede gün devri; admin paket yazmalarında denetim kaydı, aktif abonesi olan paket silinemez. Pazar araştırması (2026-11 kuru 50,45 TL/$): Büyüme rakiplerin tek modülünden ucuz; ücretsiz paket, işletme başı ek ücret ve dönem ortası orantılama kullanıcı kararına bırakıldı. **Disipline**: satılan her modül panel menüsünde görünür olmalı; paket fiyatı/modülü değişince göç + eşlik testi aynı commit'te; kapalı modül metni paketi adlandırır (`PlanLockedNotice`), "yönetici kapattı" yazılmaz; ödeme ve deneme metni `TRIAL_FACTS`.
- **Chat prompt history (Stage 209)**: 2026-12-01 kullanıcı: *"sistemdeki fiyatlandırmaları vs. paketleri sistemin en son özelliklerine göre uyarla ve satışını yap ayrıca satıalcak şekilde insanların önüne çıkacak şekilde yaparsan çok iyi olur buna göre sitedeki geliştirliebilecek düzeltilecek veya eklenebilecek yerleri keşfet ve gerekenleri yap."*; ara mesaj *"token harcamına cache vs. olaylarına da dikkat et."* (sonraki ajan sayısı ve okumalar azaltıldı). TL fiyatlar korundu (benimsenme darboğazı), Başlangıç'a menü eklendi; ücretsiz paket ve işletme başı ücret önerildi, uygulanmadı. **Disipline override**: §12.1 "paketi yükselt vaadi yok" kuralı plan-tabanlı modüller nedeniyle `PlanLockedNotice` ile değişti; §57 anket gizleme kuralı satılan modül için gevşedi; §15.2 USD 15/29/69 → 10/20/50.
- §38.292 — Stage 210 (`claude/busy-keller-xa0k3p` → main) Stage 209'da kullanıcı kararına bırakılan öneriler uygulandı. (i) **Ücretsiz paket** (§15.2): deneme ya da kart dönemi ödemesiz biterse tek işletmeli sahip `User.plan='free'` (tek işletme, modül yok = yalnız Google; menü yayından kalkar), geçiş panel girişinde, API kapısında, ekip üyesi girişinde ve `lifecycle-emails` + `billing-renewals` cron'larında; modüller kullanıcı satırı `FOR UPDATE` ile kilitlenip kapatılır (araya giren ödeme kazanır); sahibe bir kez `free-plan-started` maili; birden çok işletmede panel `/pricing?…&free=too_many`'ye gider. (ii) **Ek işletme**: plan başına aylık fiyat + tavan (Başlangıç/Büyüme 249 TL, Zincir 199 TL; +2/+6/+20), ödeme `?extra=N`, `BillingPayment`/`BillingSubscription.extraBusinesses`, işletme sınırı ve yenileme bunu taşır; fiyat kartlarında işletme sayısı seçimi, sınıra gelen sahibe "Ek işletme ekle", yönetici plan editöründe ve fatura penceresinde alanlar; kart etiketi "N işletme dahil". (iii) **Paket değişiminde gün aktarımı**: `planChangeCreditDays` (kalan değerin yeni pakete gün olarak eklenmesi, en çok 365), settle + ödeme sayfası + inceleme sayfası aynı fonksiyon. (iv) **Kart dönemi bitiş hatırlatması** `plan-ending-reminder` (7 gün / 1 gün, dönem başına bir kez; kart saklama niyeti + bağlama açıkken atlanır). (v) **ROI Türkçede TL** (§35.9). (vi) Kullanım sözleşmesi §4: "deneme bitiminde ücretli plana geçilir" yanlıştı (otomatik çekim yok), ücretsiz paket anlatımıyla değişti; göç `20261207100000_terms_free_plan` yalnız eski cümleyi taşıyan yayımlı kopyayı değiştirir. Göçler: `20261207090000_plan_extra_businesses` (kolonlar + katalog), `20261207100000_terms_free_plan`. Ayrı inceleyicilerle değişikliklerin tamamı tarandı, doğrulanan bulgular düzeltildi; öne çıkanlar: ROI özel maliyeti kuruş olarak okunup 100 kat hesaplanıyordu (`src/lib/roi/roi-custom-cost.ts`); ücretsiz pakete geçiş tek kilitli işlem; şube geçişi / şube raporu plana bağlı olmadığı için Büyüme maddesinden çıktı; çok şubeli sayfa 3/9/30 sınırlarını katalogdan yazar (`businessLimitsSentence`); yükseltme önerisi sahip başına ayda bir; `free-plan-started` maili yalnız gerçekten kapanan modülleri sayar, bir kez yeniden dener ve sonraki günlerde başarısızları tekrar gönderir; yenileme motorunun ücretsiz paket taraması 09:00–21:00 İstanbul; yönetici, abonelerin kullandığı ek işletme sınırını düşüremez (PATCH 409 `PLAN_EXTRAS_IN_USE`, seed en az kullanılan kadar bırakır). Göç `20261208090000_legacy_free_plan` eklendi. **Disipline**: ücretsiz pakete geçiş yalnız `free-tier-server.ts` üzerinden (modül kapatma kilitli ve koşullu); ödeme tutarı her zaman DB paketinden + sunucuda sınırlanan `extra`'dan; paket değişiminde gün aktarımı tek fonksiyondan, ekranda gösterilen gün sayısı settle ile aynı.
- **Chat prompt history (Stage 210)**: 2026-12-01 kullanıcı: *"Önerdiğin gibi ysp ve maine gönder her şeyi yayona al ve yap"* — Stage 209 sonunda "karar vermeniz gerekenler" listesindeki öneriler (ücretsiz paket, işletme başına ek ücret, Zincir farkı, dönem ortası paket değişimi, kayıtlı kart olmadan yenileme hatırlatması, ROI'de TL) uygulandı ve main'e gönderildi. Zincir farkı için yeni özellik uydurulmadı: ek işletmelerle en düşük işletme başı fiyat ve 30 işletmeye kadar kapsam olarak güçlendirildi. **Disipline override**: Stage 209'daki "deneme bitince panel kapanır" davranışı tek işletmeli hesaplar için ücretsiz pakete dönüştü; "10+ işletme: iletişim" → 30+.
- §38.293 — Stage 211 (`claude/busy-keller-xa0k3p` → main, tek squash commit) Ek işletme 500 TL, paralı modüller, Google İşletme Profili, pazarlama stratejisi ve modül fiyatları panelde. İki iş akışı (7 uygulayıcı, 3 inceleyici, 3 düzeltici); inceleme bulgularının hepsi düzeltildi. (i) **Ek işletme** üç pakette 500 TL / $10 (göç `20261209090000_module_addons`, katalog + eşlik testi). (ii) **Ek modül** satışı uçtan uca (§15.2): `module_addons` tablosu, `addon_modules` kolonları, ödeme / inceleme / settle / yenileme / hatırlatma / sonuç linkleri, admin fiyat kartı, fiyat sayfasında modül tablosu + karşılaştırma tablosunda "Eklenebilir · ₺X/ay" + kartlarda seçim çipleri, `FeaturePageLayout` paket notunda "ya da Başlangıç'a ₺X/ay", yükseltme maili ek modülleri sayar. (iii) **Google İşletme Profili** sayfası + sağlık skoru + "AI ile analiz et" (§5.1.3). (iv) **Modül fiyatları panelde**: Modüller sayfası, ana panel kartı, deneme notu, kapalı modülde satın alma yolu (§15.2). (v) **Pazarlama ve üyelik**: `docs/marketing/STRATEGY.md` (konum, huni, kanallar, 30/60/90, ölçüm), ana sayfa / üst menü / kayıt sayfası deneme dili `TRIAL_FACTS` ile tek, kayıt sayfası denemenin içeriğini yazar, kayıt formundan kullanılmayan "İşletme adı" alanı kaldırıldı (`/api/auth/register` okumuyordu; işletme onboarding'de sorulur), `/features/google-reviews` sağlık analizini anlatır, yardım makaleleri ve `llms.txt` güncellendi. Yerel PostgreSQL + `next dev` ile deneme / kartla ödeyen / ücretsiz sahip hesaplarında Modüller sayfası, ana panel, Google İşletme Profili, sadakat kilidi, fatura kartı ve fiyat sayfası 390 + 1440 px'te açıldı; konsol hatası ve yatay kayma yok. **Disipline**: modül ya da ek işletme fiyatı yalnız DB'den okunur (metinde sabit fiyat yazma; `llms.txt` istisna, elle güncellenir); ödeme linki yalnız `paynkolayCheckoutHref` ile, mevcut ek işletme ve modüller taşınarak; modülün nasıl açılacağını söyleyen metin `buildModuleOverview`'dan gelir (düğme ve metin aynı yolu anlatır).
- §38.294 — Stage 212 (main'e squash) Stage 211 önerileri: (i) denemede ödeyenin modülleri deneme sonuna kadar açık (§15.2); (ii) **kayıt kaynağı**: `User.signupSource/Medium/Campaign/ReferrerHost/LandingPath` (göç `20261210090000_signup_source`), `src/lib/signup-source.ts` (utm → kendi sayfamız → dış referrer host → direct; tam URL, sorgu, IP saklanmaz), `SignupSourceCapture` (`[locale]` düzeni; tarayıcıya yalnız analitik / pazarlama çerez onayıyla yazar, onay geri alınınca siler, ilk temas 30 gün), e-posta ve Google kayıtta yalnız yeni sahip hesabına yazılır (`src/lib/signup-attribution.ts`); admin İş zekası "Kayıt kaynakları" kartı + BI CSV 6. bölüm (`src/lib/signup-sources-report.ts`, huni ile aynı tanımlar); (iii) **`llms.txt`** artık `src/app/llms.txt/route.ts` (`buildLlmsTxt` `src/lib/seo/llms-txt.ts`, fiyatlar DB'den, saatlik + paket / modül fiyatı kaydında yenilenir); `public/llms.txt` silindi. İnceleme bulguları (denemede ödeyenin sonraki değişimi denemeyi siliyordu, geçmiş deneme bitişleri, onay geri alma, llms.txt önbellek başlığı) düzeltildi. **Disipline**: kayıt kaynağı kişisel veri değildir ve öyle kalmalı (yalnız etiket, host, yol).
- §38.295 — Stage 213 (main'e squash) İşletme başı fiyat + Franchise görüşmeli paket + premium fiyat kartları (§15.2 ilk paragraf). `contact_sales` kolonu, katalog + göç (`20261211090000_per_business_pricing`, Büyüme abonelerine +2 ek işletme), `plan-offer` görüşmeli paketi fiyat karşılaştırmasından çıkarır, `FeaturePageLayout` paket notu, iletişim formunda `?konu=franchise`, fiyat sayfası / ana sayfa / karşılaştırma tablosu / e-postalar / llms.txt / ROI / modül kilidi / fatura kartı / admin paket editörü güncellendi. **Disipline**: görüşmeli paket hiçbir yüzeyde fiyat (0 dahil) göstermez ve en ucuz yol olarak önerilmez; işletme başı fiyat metni katalogdan (`SELF_SERVE_MAX_BUSINESSES`), sabit "3 işletme / 10 işletme" yazılmaz.
- **Chat prompt history (Stage 213)**: 2026-12-02 kullanıcı: *"birma 3 firmaya kadar değil firma başı fiyat olsun ve franchise için ekstra görüşme olsun ve premium bir görünümde olsun paket"*. Yorum: "firma başı fiyat" = paket fiyatı işletme başına (ek işletme = paket fiyatı); "franchise için ekstra görüşme" = Zincir paketi fiyatsız, görüşme talebiyle; 10 işletme kartla ödeme sınırı önerildi. **Disipline override**: Stage 211'deki "ek işletme her pakette 500 TL" kuralı kalktı.
- §38.296 — Stage 214 (main'e squash) Pazarlama sitesi Google + yapay zekâ taraması: canlı 219 adres ve yerel üretim derlemesinde 204 adres tarandı (`scratchpad` betiği: durum, başlık/açıklama uzunluğu, canonical, hreflang, tek H1, JSON-LD, ince içerik, alt metni, iç bağlantılar, politika ifadeleri). Kırık bağlantı, yinelenen başlık/açıklama, noindex yok; politika eşleşmelerinin tamamı uyum anlatan metinlerdi. Düzeltilenler: 160 karakteri aşan açıklamalar (entegrasyonlar, paket servis; yardım makaleleri, yardım kategorileri ve blog yazıları artık `metaDescription` ile kesilir), fiyat sayfası açıklaması işletme başı fiyat + franchise görüşmesi, fiyat `Offer` verisine `unitText` + `referenceQuantity` (işletme başına), kök şirket açıklamasındaki "Google yorumlarınızı büyütün" vaadi (göç `20261211100000_site_description_refresh` yalnız eski metni siler), IndexNow (§35.7). **Disipline**: yeni pazarlama sayfasında açıklama ≤160 karakter; sonuç vaadi (büyütün, artırın) yalnız ürünün yaptığı işle değiştirilir.
- §38.297 — Stage 215 (`claude/upbeat-lovelace-wpbpoc` → main) Genel paket + tek tek modül (§15.2 ilk paragraf). Katalog `genel | scale`, göç `20261214090000_genel_plan`, sıfır fiyatlı temel paket ödeme / settle / yenileme yollarında (`isFreeBasePlanRow`, `paynkolayCheckoutAmounts`, `toPublicPlan freeBase`, `plan-limits` ücretsiz sahibe ek işletme teklifi, `planCheckoutAllowed`), panel (deneme şeridi, fatura kartı, Modüller sayfası, kilit notu "Genel'e ₺X/ay"), e-postalar (deneme sonu maili paket kartı yerine modül fiyat tablosu, ücretsiz paket maili "Genel pakette devam ediyor", yükseltme maili modül önerir), pazarlama (fiyat sayfası "Ücretsiz başlayın" + modül seçimi + "Nasıl işler?", karşılaştırma tablosu, ana sayfa fiyat bölümü, özellik sayfası notları, ROI "Genel + Pulse AI", llms.txt, SSS, yardım, kullanım sözleşmesi §4). Testler 2726 (yeni `tests/genel-plan.test.ts`). **Disipline**: paket satışı değişince eski katalog testleri silinmez, `legacy-plan-catalog` fikstürüne taşınır; satıştan kalkan paket satırı silinmez (abonelik bağı), `is_active=false`.
- **Chat prompt history (Stage 215)**: 2026-12-14 kullanıcı: *"burda ilk baş 14 gün üyelik olunca tüm modülleri aç ve sonrasında genel modüle geçir ve ardından modül modül ücret ekleyebilrisin buna göre ilerle ve maine gönder lütfen."* AskUserQuestion: "Ücretsiz Genel + tek tek modül (Önerilen)" seçildi (deneme bitince herkes ücretsiz Genel; 1 işletme dahil, ek işletme ücretli; modüller tek tek; Başlangıç ve Büyüme satıştan kalkar; Franchise görüşmeli). **Disipline override**: Stage 213 işletme başı paket fiyatı (Başlangıç 499 / Büyüme 999) ve Stage 210 "ücretsiz paket yalnız Google" kuralı kullanıcı kararıyla Genel modele döndü; ek işletme 499 TL.
- §38.298 — Stage 216 (`claude/upbeat-lovelace-wpbpoc` → main) Çok işletmeli sahipler de Genel'de kalır (§15.2 ilk paragraf). `freeTierEligible` yerine `freeTierCoveredBusinesses`; `FreeMoveResult` `too_many_businesses` yok; dashboard yönlendirmesi ve `PaymentResultNotice` `free=too_many` metni kalktı (eski link aynı "Genel pakette devam ediyor" notunu gösterir); `plan-limits` ücretsiz sahipte mevcut işletmeleri kapsar ve yeni işletme teklifini (`next`) işletme sayısına göre kurar, mesaj toplam tutarı yazar; yönetici kuralı yalnız aktif aboneliği reddeder; özet / fatura kartı sınırı = mevcut işletme sayısı; `free-plan-started` maili "İşletmeleriniz açık kalır" satırıyla başlar; deneme şeridi, fiyat sayfası, SSS, yardım, llms.txt, kullanım sözleşmesi §4 ve deneme sonu maili güncellendi; göç `20261214100000_genel_keeps_businesses` yayımlı sözleşme cümlesini ve eski deneme sonu notunu değiştirir. Testler 2730. **Disipline**: işletme sayısı ücretsiz pakete geçişi engellemez; yeni işletme / modül ödemesi mevcut tüm işletmeleri kapsar (sahibi kilitlemeden gelir kuralı).
- §38.299 — Stage 217 (`claude/upbeat-lovelace-wpbpoc` → main) Ücretsiz Google profil analizi + onboarding (§5.1.2, §19.5.1). Hesapsız araç ve herkese açık iki uç (günlük ayrı Places sayacı, IP sınırı, reCAPTCHA, başka site koruması); onboarding 3 adım (Google'da bul → sektör → gerçek QR + PDF/PNG), ilk QR kaydı ve e-postası, `GET /api/restaurants/[id]/qr/pdf`, `users.last_panel_seen_at` (göç `20261214120000`, son girişten doldurulur) + ilk hafta hatırlatması. Yerel PostgreSQL + `next dev` + Playwright ile denendi: araç (sahte API yanıtıyla) 1440/390 px, gerçek uçlar (anahtar yok 503, başka site 403, geçersiz gövde 400), iki onboarding senaryosu (araçtan gelen + Google kapalıyken elle), PDF `%PDF-`, veritabanı satırları; deneme 4 hata buldu ve düzeltildi (çerez kartı "Devam"ı kapatıyordu, eski taslak araçtan gelen seçimi atlıyordu, Google kapalıyken yazılan ad kayboluyordu, "Coffee shop" mağaza / "Diş Kliniği" tanınmıyordu). Main'e alınmadan önce eklenen: raporda Google yorum bağlantısı (kopyala + QR oluşturucuya Place ID ile aktarım, `google-review-link.ts`), ana sayfa ücretsiz araçlar kartında analiz düğmesi, sayfada yorum bağlantısı SSS'si, `tests/google-review-link.test.ts` (Place ID kuralının `google-places.ts` ile eşliği, URL ile ön doldurma yok, başka site 403, IP sınırı 429 ve arama/analiz sayaçlarının ayrılığı). **Disipline**: hesapsız faturalı uç = başka site + IP + reCAPTCHA + ayrı günlük sayaç (önce dar, sonra global); sihirbaz adımı yalnız kaydedilen veriyi sorar; e-posta durumu ekranda ancak gerçekten biliniyorsa söylenir. Bir araçtan başka bir araca veri taşıyan bağlantı yalnız doğrulanabilir bir kimlik taşır, serbest URL taşımaz.
- **Chat prompt history (Stage 217)**: 2026-12-14 kullanıcı: *"Önerdiğin başka özellik  var mı müşteri çekecek veya sistemi geliştirecek ya da özelliği daha iyi yapalım dediğin?"* → öneri listesi; ardından *"İlk ikidini ysp"* ve *"Devam et"*. Main öncesi: *"evet ne gerekiyorsa yap ve maine göndder testlerini de yap ve daha geliştir."* (main'e gönderim onayı; "daha geliştir" = yorum bağlantısı + QR aktarımı + ana sayfa bağlantısı + koruma testleri). Yorum: "ilk ikisi" = önerinin sonunda "bence ilk ikisi" diye işaret edilen 1 (kayıtsız Google profil analizi) ve 4 (yeni kayıtları sisteme oturtmak: Google kaydını bulma, ilk QR'ı üretip e-postalama, ilk hafta hatırlatması). Disipline override yok.
- §38.300 — Stage 218 (`claude/upbeat-lovelace-wpbpoc` → main) Minimal mail görünümü (§21.40): `layout.ts` (600 px kart, kart dışı alt bilgi), `components.ts` (logo başlık, sade alt bilgi, etiket, yuvarlak düğme, rozet), `lifecycle-ui.ts`, açık giriş bandı (hoş geldin, modül önerisi, haftalık rapor, aylık sağlık raporu, müşteri yanıtı, bülten, ekip katılımı), açık kartlar (düşük puan AI taslağı + üst bilgi satırı, kupon, deneme kullanımı, bülten öne çıkan yazı, ROI müşteri raporu), 24 satırda büyük harf/geniş aralık kaldırıldı, 57 büyük harfli etiket normal yazıma çevrildi; aylık raporda "Buaze öncesi" → "İlk ölçüm" (§57 ile aynı); hoş geldin mailindeki "Demo videoyu izle (2 dk)" → "Nasıl çalıştığını görün" (video yoktu); ilk QR ve ilk hafta mailleri mail test fikstürlerine eklendi. **Disipline**: yeni mail §21.40 kalıbını kullanır; görsel değişiklikten sonra görsel denetim betiği çalıştırılır.
- **Chat prompt history (Stage 218)**: 2026-12-14 kullanıcı: *"Genel mail tasarımlarını da geliştir estetik ve minimalist yap"* (önceki *"ne gerekiyorsa yap ve maine gönder"* akışının devamı). Yorum: "genel" = bütün maillerin ortak kalıbı ve müşteriye giden mailler; iç bildirim maillerinin gövdesi kapsam dışı bırakıldı. Disipline override: §11/§21 Pulse mail görünümündeki lime/koyu bantlar ve büyük harf etiketler kullanıcı isteğiyle sadeleşti.
- §38.301 — Stage 219 (`claude/laughing-gauss-zedd6r`) Menü tasarım kataloğu + ilk tasarım "Mavi" (§12.2). 12 eski stil (7 aile, 10 ayar, `menu_theme`, eski çizim parçaları, `ProductDetailModal`, `MenuSplash`, `ThemeThumb`, `SurfacePicker`, `TypefacePicker`, kullanılmayan 4 OFL ailesi) ve eski `/r/[slug]/menu` dergi menüsü (kalıcı yönlendirme) silindi. Yerine: `src/lib/menu-designs/` (tasarım sözleşmesi + Mavi verisi), `menu-design.ts` v2 (`{ v: 2, design, options, tagline }`; v1 satırları varsayılan tasarım + slogan olarak okunur, veri silinmez), `src/components/menu/designs/` (çizici kaydı) + `shared/` (sayfa, splash, kategori atlama ortakları), Studio Görünüm 3 sekme (Tasarım / Ayarlar / Marka; ayarlar tasarımın seçeneklerinden genel çizilir), `/theme` ve admin `menu-theme` `menuTheme` almaz, admin "{tasarım} · {n} özelleştirme". Behance görselleri Playwright ile indirildi ve incelendi; renkler görselden ölçüldü (`#003FE1`, `#FAFAFA`). "12 stil" metinleri pazarlama, fiyat, modül, plan ve blog içeriğinden kaldırıldı (migration `20261219090000_menu_designs_copy`). Yerel PostgreSQL + `next dev` ile 390 ve 1440 px'te menü, ürün sayfası, Studio Tasarım ve Ayarlar sekmeleri ve açık renk (lime) + krem + doğal foto + sade ad yazısı denendi; konsol hatası ve yatay taşma yok. Testler 2773/2773, tema rotası testi gerçek veritabanında 12/12. **Disipline**: yeni tasarım §12.2 "Yeni tasarım eklemek" adımlarıyla eklenir; referans tasarımın adı, logosu, illüstrasyonu ve metni kullanılmaz; menü bileşenlerinde h1..h6 gövde yazısı istiyorsa `font-family: var(--m-font-body)` açıkça verilir; konumlandırma sınıfı alan bir kutuya taban sınıflarda `relative` verme (Tailwind sırası `absolute`'u ezer, kutu 0 yüksekliğe düşer).
- **Chat prompt history (Stage 219)**: 2026-12-19 kullanıcı: *"https://www.behance.net/gallery/153462501/Caf-Bleu-UI-UX-Design-Visual-Identity ekteki tasarımı al menü tasarımlarını sil tamamen ve seçenek olarak bu tasarımı ekle sonra başka tasarım da vereceğim onun gibi de ekleyeceksin farklı farkl ıtarzda tasarımlar olacak; birebir ekle düzen yap herkesin kullanabileceği ve eesneklik de tanı"*. Behance bot korumasını kullanıcı tek seferlik izinle açtırdı (curl başarısız, Playwright ile açıldı). Yorum: "birebir" = düzen, renk, tipografi, bileşen biçimi ve hareket; konseptin adı ("café bleu"), logosu, illüstrasyonları ve metni kullanılmadı (telif + marka, panel ve pazarlamadaki önceki kararla aynı); tasarım adı "Mavi" / "Blue". "Herkesin kullanabileceği" = her işletme türüne uyan otomatik düzen (fotoğraflı kategori kart, diğerleri liste), "esneklik" = tasarım başına seçenekler. **Disipline override**: §12.2'nin 12 stil / token preset modeli ve §38.261 menü tasarımı kullanıcı isteğiyle tamamen kaldırıldı.
- §38.302 — Stage 220 (`claude/dreamy-hawking-gw6k5j` → main) İşletmelere dört yeni araç (§66): QR noktası raporu (etiket başına okutma, puan, puan verme oranı, ortalama, yönlendirme, düşük puan; 7/30/90 gün; deterministik öneri satırları), panel telefon bildirimleri (1–3★ QR puanı ve yeni düşük puanlı Google yorumu; `panel_push_subscriptions` tablosu, göç `20261220090000_panel_push_subscriptions`, `/panel-sw.js`, panel manifesti + PNG simgeleri, Hesabım → Bildirimler kartı, ana sayfa önerisi, test bildirimi, çıkışta bu cihazın aboneliği silinir), baskı kiti (masa üçgeni, A6 masa kartı, 6 cm çıkartma, adisyon kabı kartı; isteğe bağlı menü + Wi-Fi QR; tarayıcıda vektör QR + yazdırma, PDF olarak kaydedilebilir; kurulum listesindeki "QR kartını yazdır" adımı kiti açar ve yazdırınca tamamlanır) ve Google İşletme Profili sayfasında yakındaki işletmeler (Places Details + Nearby Search, 1,5 km, popülerliğe göre ilk 5, canlı, kaydedilmez, iki çağrı da günlük bütçeden rezerve edilir). Pazarlama: `/features/qr-codes` ve `/features/google-reviews` yetenek listeleri, llms.txt; Google sayfasındaki eski "Başlangıç paketine modül olarak" cümlesi Genel pakete göre düzeltildi. Ayrı bir inceleme ajanı kodu taradı; iki gerçek bulgu düzeltildi (aynı tarayıcıda hesap değişince bildirim eski hesaba gidebiliyordu → bir uç nokta tek kullanıcıya ait + çıkışta silme; Google yorumu bildirimi e-posta tekrar denemesinde yineleniyordu → yorum başına 3 günde bir kez). Doğrulama: tsc 0, eslint 0, 2799 test, yerel PostgreSQL + `next dev` + Playwright ile QR sayfası (1440 + 390 px, yatay taşma yok), baskı kiti üç format PDF (her biri tek sayfa), bildirim kartı / ana sayfa önerisi, rakip kartı (Google yanıtı taklit edildi), konsol hatası yok. Otomasyon Chromium'u gerçek push servisine abone olamıyor (`Registration failed`); abonelik API'si sentetik ama geçerli anahtarla denendi, sahte FCM uç noktası 404/410 ile silindi. **Disipline**: bkz. §66 "Yapma".
- **Chat prompt history (Stage 220)**: 2026-12-20 kullanıcı: *"Burda işletmelerin işine yaracak başka araç var mı önerebileceğin ekleywbileceğimiz ya da geliştirebileceğimiz özelliğimiz audit yap söyler misin"* → öneri listesi (1 QR noktası raporu, 2 telefon bildirimi, 3 masa kartı + Wi-Fi QR, 4 fotoğraftan menü, 5 fiyat listesi PDF, 6 rakip karşılaştırması, 7 çok dilli menü); ardından *"12,3,6'yı yap en iyi şekilde ve maine gönder"* ("12" = 1 ve 2); iş sırasında *"Ayruca uygulala içindeki özellikleri de geliştirebilirsen veya daha iyi yapabilirsen bsckendini vs bağlantıları falan tasarımsal olarak incele ve geşiştirebilirsen geliştir"* → dört özelliğin backend'i, uygulamanın geri kalanıyla bağlantıları (kurulum listesi → baskı kiti, `?kit=1`, pazarlama sayfaları, llms.txt) ve tasarımı incelendi; tüm uygulamanın baştan taranması bu turun kapsamına alınmadı. Hukuki/disipline override yok.
- §38.303 — Stage 221 (`claude/dreamy-hawking-gw6k5j` → main) Pazarlama sayfaları dört yeni araca göre güncellendi (§66). Yorum yönetimi özellik sayfası (meta, giriş, yetenek "E-posta ve telefon bildirimi", adımlar, bilgi satırı; Google yorumu bildirimi erişim onayına bağlı olduğu için pazarlamada yalnız QR puanı anılır), nasıl çalışır, fiyat sayfası SSS'si ve karşılaştırma tablosu (çekirdek satırlar: e-posta + telefon bildirimi, baskı kiti, QR noktası raporu, Google profil analizi + yakındaki işletmeler; DB'deki Genel paket maddelerine dokunulmadı, göç eşlik testi), çözümler sayfası notları, restoran / otel / paket servis / kuaför sektör sayfaları (baskı kiti, Wi-Fi + menü QR'ı yan yana, oda kartı, çıkartmalar, ekip telefonuna bildirim), özellik kataloğu, ana sayfa özellik kartları ve kurulum SSS'si. Yardım merkezi: eski "mobil bildirim yok" SSS'si düzeltildi, 4 yeni makale TR + EN (`qr-print-kit`, `qr-point-report`, `phone-notifications`, `nearby-business-comparison`). İki yeni ürün sahnesi (`qr-report`, `phone-alert`; §51) QR kodları ve yorum yönetimi özellik sayfalarında, `qr-report` QR geri bildirim rehberi blog yazısında. QR raporu kartının dipnotu garson adı yerine bölüm adı önerir. Doğrulama: tsc 0, eslint 0 hata, 2799 test, yerel `next dev` + Playwright ile 16 sayfa 1440 + 390 px (200, tek H1, konsol hatası yok; fiyat sayfasındaki `scrollWidth` 585 canlıda da aynı, sayfa yatay kaymıyor). **Disipline**: yeni bir panel özelliği eklenince aynı iş içinde özellik sayfası, katalog özeti, karşılaştırma tablosu, ilgili sektör sayfası, yardım makalesi ve `llms.txt` güncellenir; erişime bağlı bir alt özellik (Google yorumu bildirimi gibi) pazarlamada genel özellik gibi yazılmaz.
- **Chat prompt history (Stage 221)**: 2026-12-20 kullanıcı: *"Marketing sayfalarının hepsini de güncelle veya eklemeler gerekşrse eklemeler yap"*. Yorum: "eklemeler" = yardım makaleleri ve iki ürün sahnesi; yeni pazarlama sayfası açılmadı (araçlar mevcut özellik sayfalarına ait). Hukuki/disipline override yok.
- §38.304 — Stage 222 (`claude/dreamy-hawking-gw6k5j` → main) Google yorumlarına otomatik yanıt (§54 "Otomatik yanıt"): göç `20261221090000_google_auto_reply` (yalnız ekleme: `restaurants.google_auto_reply_*`, `google_reviews.auto_reply_status/at/code`, `google_reply_jobs.kind`, `google_review_caches.full_fetched_at`), `google-auto-reply-rules.ts` (saf) + `google-auto-reply.ts` (sahiplenme, taslak, risk kapısı, `auto` işi), kuyrukta `kind`'e göre onay ve denetim, merkezi kuyrukta açık işletmeler için ~15 dk'lık tek sayfa kontrolü, bağlantı kesme / konum değişimi ayarı kapatır, `AutoReplyDialog` + kart çipleri, özet kartında düğmeler kendi satırında (yeni düğme üç sayıyı sıkıştırıyordu). Doğrulama: tsc 0, eslint 0 hata, 2813 test (`tests/google-auto-reply.test.ts` 14), yerel Postgres'te Google + AI taklit edilerek uçtan uca: ayardan önceki ve zaten yanıtlı yorum atlandı, 4–5★ (metinli AI, metinsiz teşekkür) gönderildi, 2★ taslakta kaldı, yasaklı ifadeli yanıt durdu, "Tüm puanlar"da 1★ gitti ve eski taslak yeniden gönderilmedi, kapatınca kuyruktaki madde `AUTO_REPLY_OFF`, kapalıyken gelen yorum yeniden açınca yanıtlanmadı, elle yanıt `MANUAL`; `next dev` + Playwright ile pencere (onaysız Kaydet kapalı, API onaysız açmayı 400, fazladan alanı 400 reddeder), 1024 / 1440 / 1600 / 390 px, konsol hatası yok. **Disipline**: otomatik yanıt yalnız işletmenin açtığı ayarla ve yalnız ayardan sonra yazılan yorumlara; 1–3★ otomatik gönderimi yalnız açık "Tüm puanlar" seçimi + kayıtlı onayla; otomatik gönderim de elle gönderimle aynı kapılardan (yasaklı ifade, risk kapısı, kota) geçer.
- **Chat prompt history (Stage 222)**: 2026-12-20 kullanıcı: *"Ayrıca AI ile otomatik cevap yazma kısmını da tamamen otomatik cevap yorum geldiği gibi gönder de olsun kurulmaya başlandıktan sonra öncekiler hariç."* AskUserQuestion: kanal "Google yorumları (Önerilen)", 1–3★ "4–5★ otomatik, 1–3★ onaylı (Önerilen)"; iş sırasında *"1-3 de otomatik olarak gitsin ama kişi seçebilsin işletme yani"* → kapsam ayarı (`positive` varsayılan / `all`). "Yorum geldiği gibi" = senkron yakaladığı anda; yorum Google'dan çekildiği için en geç ~15 dk. **Disipline override**: §54 "taslak asla otomatik gönderilmez / otomatik gönderim yolu yok" ve §5.1 / §43.8 "otomatik gönderme yok" kuralları kullanıcı isteğiyle işletmenin açtığı ayara bağlandı; 1–3★ onay kuralı (§54) otomatik yanıtta "Tüm puanlar"ı seçen kişinin kayıtlı onayıyla karşılanır.
- §38.305 — Stage 223 (`claude/dreamy-hawking-gw6k5j` → main) Fotoğraftan menü (§12.1 "Fotoğraftan menü"): `menu-photo-import.ts` (saf) + `menu-photo-import-server.ts` (Claude) + `POST …/menu/import`, Menu Studio'da dört giriş (boş menü kartı, kurulum yapıştırma adımı, "Liste yapıştır" penceresi, başlık "Diğer" ve araç çubuğu "Ekle" menüsü), `IMPORT_*` hata metinleri, `MENU_IMPORT_*` kotaları. Bağlantılar: `/features/menu` (yetenek, adım, SSS; eski "12 menü stili" bilgisi de düzeltildi, artık tek tasarım var), özellik kataloğu, ana sayfa "Yorumların ötesinde" menü sekmesi, restoran sektör sayfası, ek modül metni, `llms.txt`, yardım makalesi `menu-from-photo` (TR + EN), alt işleyici amacı. Doğrulama: tsc 0, eslint 0 hata, 2829 test (`tests/menu-photo-import.test.ts` 16: normalleştirme, metnin yapıştırma okuyucusuyla birebir geri okunması TR + EN, PDF sayfa sayımı, şema, hata metinleri, bağlantılar); yerel `next dev` + Anthropic taklidi: oturumsuz 401, fotoğraf 200 (3000 px görsel 2576 px JPEG'e küçüldü, istek `claude-opus-5-5` + `fallbacks: 'default'` + `json_schema`), bozuk dosya 400, PDF + fotoğraf 400, İngilizce PDF fiyat biçimi `140.50`, sınır 429; okuyucu senaryoları (yedek model reddi → onsuz tekrar, 400, 529, ret, `max_tokens`, bozuk JSON, anahtar yok); Playwright 1440 px boş menü → okuma → ikinci okuma alta eklendi → 2 kategori, 4 ürün veritabanına yazıldı, dolu menüde "Diğer → Fotoğraftan ekle" penceresi, iPhone 13'te aynı akış, yatay taşma ve konsol hatası yok (ilk turda görülen setState uyarısı düzeltildi). **Disipline**: yapay zekânın okuduğu içerik her zaman sahibin gözden geçirdiği bir taslağa gider, doğrudan kayda yazılmaz; yeni AI okuma yüzeyi mevcut onay akışını (yapıştırma incelemesi) yeniden kullanır.
- **Chat prompt history (Stage 223)**: 2026-12-20 kullanıcı (öneri listesinden sonra): *"1'i de yap ve maine gödner bağlantılarını yap lütfen"*. "1" = önerilen "Fotoğraftan menü"; "bağlantılar" = panel içi giriş noktaları + pazarlama, yardım, llms.txt, alt işleyici metni. "1'i de" yalnız 1 olarak uygulandı; 4 (yanıtsız düşük puan hatırlatması) yapılmadı, kullanıcıya bildirildi. Hukuki/disipline override yok.
- §38.306 — Stage 224 (`claude/sleepy-thompson-v8uavv` → main) Modüller sayfasında "Kullanılıyor" durumu (§15.2). Bir modülün şalteri işletmede açıkken (yönetici elle açmış, Google yorum yönetimi kiracıya açılmış vb.) sayfa "Kapalı / Erişim bekleniyor" + satın alma düğmesi gösteriyordu. `buildModuleOverview` artık `locked | available | not_sold | access_gated` satırını, şalter aktif işletmelerde açıksa `active` yapar (`asActive`; paket, ek modül ve deneme satırları kendi durumunu korur): tüm aktif işletmelerde açık → düğme yok, kartta "İşletmenizde açık / Tüm işletmelerinizde açık" + "Açın"; bazılarında açık → düğme kalır, "2 işletmeden 1 tanesinde açık" + "Ekleyince tüm işletmelerinizde açılır."; Google yorum yönetiminde kiracı izinli değilse (`isGoogleTenantAllowed`, §53) "Google'dan yanıt, Google erişimi açıldığında çalışır." Sayım aktif işletmeler üzerinden (hiç aktif yoksa hepsi). Özet kartı "N modül işletmenizde açık" der; ana panel kartı ve kilit notu `active` satırları satmaz. Doğrulama: tsc 0, eslint 0, 2833 test (`tests/module-overview.test.ts` +4), yerel PostgreSQL + `next dev` ile Genel paketli tek ve iki işletmeli sahip 1440 + 390 px (taşma ve konsol hatası yok). **Disipline**: modülün durumunu gösteren yeni yüzey, şalteri açık modülü satın alınacak gibi göstermez; `activeIn` olmadan "Kullanılıyor" yazma.
- **Chat prompt history (Stage 224)**: 2026-12-21 kullanıcı: *"burda işletmede hali hazırda o modül zaten açıksa panelde modüllerde pasif göüksün ya da kulalnılıyor vs. gibi gözüksün lütfen bunu ayarla ve maine gnder"*. Yorum: "açık" = işletmenin modül şalteri; "pasif" = satın alma düğmesi yok. Disipline override yok.
- §38.307 — Stage 225 (`claude/sleepy-thompson-v8uavv` → main) Modül durumu her yerde işletmedeki gerçek şaltere bağlandı (§15.2). Envanter ajanı ~20 yüzey çıkardı; çelişenler düzeltildi. Owner: üst şerit (`src/lib/free-plan-banner.ts`, `TrialBanner` `modulesOn`; düzen `getPanelRestaurants` şalterlerinden hesaplar) açık modülleri önermez, "yorumlar yalnız Google'a" cümlesi yalnız Google dışı platformlar kapalıyken; Modüller sayfasında `switched_off` (paket / ek modül / deneme açıyor ama şalter kapalı → "Kapalı", `offFrom`, "bize yazın", ekip üyesine "İşletme sahibi açtırabilir"), manuel abonelikte ek modül satırı yok, modülleri yöneten aktif pakette elle açılmış modül "Kullanılıyor" + "bir sonraki ödemede ya da yeni işletmede kapanır" notu ve satın alma düğmesi kalır (`planManagesModules`), eski (modül yönetmeyen) pakette durdurulmuş işletme sayılmaz; faturalama kartı ücretsiz paket bloğu `/api/billing/summary` `modulesOn` ile ("· işletmenizde açık"); "bu işletmenin paketinde kapalı" metinleri "bu işletmede kapalı" (anket, sadakat, Pulse AI, Google yanıtı; API mesajları dahil). Admin: `GET /api/admin/members/[id]/modules` (`members:read`, sahibin Modüller özeti, `role: 'viewer'`), işletme detayı "Paket Özellikleri"nde her şalterin kaynağı (`moduleSource`: "{paket} paketinde / Ek modül / Denemede / Pakette yok") + çelişki notu ("Paket açmıyor; elle açık." / "Sahibin hakkı var ama bu işletmede kapalı.") + paketin şalterleri yönetip yönetmediği; eski "ileride abonelik paketlerine bağlanacak" alt başlığı kalktı; üye detayında "Modüller" kartı (`MemberModulesPanel`); işletmeler listesi toplu işleminde anket + sadakat; paket formunda "kaydedince aktif abonelerde yeniden ayarlanır" notu. Mail: yükseltme önerisi ücretsiz Genel sahibine şalteri açık modülü önermez (`LifecycleUserContext.modulesOn`). Doğrulama: tsc 0, eslint 0, 2845 test (`tests/free-plan-banner.test.ts`, `tests/module-switches.test.ts`, `tests/module-overview.test.ts` +3), yerel PostgreSQL + `next dev`: owner şerit / faturalama kartı, admin işletme detayı ve üye detayı, konsol hatası yok. Kalan (karar gerektiriyor): şalter elle değiştirilince paket yeniden uygulandığında sessizce üzerine yazılması (artık admin'e yazılı), `afterLapseSentence` ve deneme sonu mailinin sabit modül listesi, plan seçicide Genel'e geçişte kapanacak modül uyarısı. **Disipline**: modülün durumunu söyleyen yüzey şalteri `modulesOnInUse` / module overview'dan okur, sabit liste yazmaz; "paketinde kapalı" deme (şalter paketten bağımsız kapanabilir).
- **Chat prompt history (Stage 225)**: 2026-12-21 kullanıcı: *"evet üst şeridi de düzelt ve maine gönder ayrıca tüm her yeri admin panel dahil kontrolünü yap ve en iyi şekilde düzenle bağla vs."*. Yorum: "her yer" = modül / paket durumunu gösteren tüm owner + admin yüzeyleri ve mailler; "bağla" = admin'de şalterle sahibin paketi arasındaki ilişkiyi göstermek. Disipline override yok.
- §38.308 — Stage 226 (`claude/sleepy-thompson-v8uavv` → main) Stage 225'te kalan üç madde. (i) **Sabitleme**: göç `20261222090000_restaurant_module_overrides` (`restaurants.module_overrides JSONB NULL`, yalnız ekleme), `src/lib/module-overrides.ts` (saf: oku / sabitle / kaldır, `switchesWithOverrides`, `modulesPinnedOn`, `pinnedOnCounts`, `modulesClosingOn`), `applyModuleSwitchesInTx` sabitsiz işletmelere tek `updateMany`, sabitlilere tek tek yazar; admin tekil uç ve toplu işlem değiştirdiği modülü sabitler, tekil uçta `unpin` + `planModuleKeysFor`; admin şalter kartında "Elle sabitlendi · Paket yeniden uygulanınca değişmez · Pakete döndür", çelişki notu sabitte gizli; Modüller sayfasında sabitlenmiş "Kullanılıyor" modül geçici sayılmaz (`switchCoverage.pinnedOn`); admin metinleri (işletme, üye, paket formu) "sabitlenen şalterler korunur". Not: bu değişiklikten önce elle açılan şalterler sabit değildir (veri göçü yok); kalıcı olsun istenirse admin'de bir kez kapatıp açmak sabitler. (ii) **Dönüşüm cümlesi**: `afterLapseSentence` modülleri alır (veri yoksa eski metin birebir); panel deneme şeridi (`lapseModules`), dönem sonu hatırlatması, yenileme maili (`RenewalContext.user.lapseModules`) ve deneme sonu maili (`closingModules`, fiyat tablosu süzülür, "açık modülleriniz deneme sonuna kadar açık kalır"); sabitlenen Google dışı platformlar varsa "yalnız Google" yazılmaz. (iii) **Plan seçici**: `planFit` Genel'i (freeBase) modül yöneten sayar, açık modüllerden paket + korunan ek modül + sabit dışındakileri adıyla ya da kullanım sayısıyla söyler. Doğrulama: tsc 0, eslint 0, 2852 test (`tests/module-overrides.test.ts` 7), yerel PostgreSQL + `next dev`: admin uç noktasıyla sabitle → paket uygula (sabit korundu, sabitsiz menü kapandı) → "Pakete döndür" (Genel → kapalı), admin kartı tarayıcıda, konsol hatası yok. **Disipline**: modül şalterini toplu yazan yeni kod `applyModuleSwitchesInTx`'ten geçer (sabitleri korur); sahibe "kapanır" diyen metin `modulesClosingOn` ile hesaplar.
- **Chat prompt history (Stage 226)**: 2026-12-22 kullanıcı: *"kalan üçünü de önerdiğin gibi yap ve maine gönder"*. Yorum: üç madde (sessiz üzerine yazma, sabit modül listeli deneme metinleri, plan seçicide Genel uyarısı) için seçilen çözüm sabitleme + "Pakete döndür", gerçek kapanacak modül listesi ve `planFit` genişletmesi. Disipline override yok.
- §38.309 — Stage 227 (`claude/relaxed-galileo-ienxyi` → main) Pazarlama sitesinin yeni tasarımı, kendi görselleri ve arama / cevap motoru altyapısı (§62, §67). (i) **Tasarım**: ana sayfa, 10 özellik, 6 sektör ve 2 araç sayfası, ticari ve şirket sayfaları, blog, yardım, 18 hukuki metin, 404 / hata sayfaları, giriş / kayıt / şifre / davet / onboarding ve `/hesap` ortak bloklarla (`ritim/blocks.tsx`, `auth-ui.tsx`, `legal-route.tsx`) yeniden çizildi; üst menü, alt bilgi, çerez kartı, sohbet formu, paket kartları, karşılaştırma tablosu yenilendi. Silinenler §34.5. (ii) **Görseller**: 45 stok fotoğraf yerine Blender'da üretilen 31 kare (20'si İngilizce ayrı): gerçek QR kartı, telefon ekranı, çıkartma ve maketler, örnek veriyle; betikler `scripts/marketing-images/`; blog kapakları göç `20261222150000_blog_covers` ile bu sete geçti (yalnız seed / Unsplash kapakları). (iii) **SEO**: tek metadata kurucusu, `@graph`, gerçek `lastmod`, site haritasında görseller, 41 sayfanın iki dilde kendi paylaşım görseli, gerçek PNG / ICO simgeler, 18 hukuki metnin adresi tek listeden, eski blog çiftlerine hreflang, yönlendirilen yazı hiçbir listede yok, dil öneksiz adresler (`/sozluk`, `/sss`, `/yardim`…). (iv) **GEO / AEO**: sözlük (26 terim), `/llms-full.txt` (TR + EN), blog ve yardım makalelerinin `.md` kopyası, soru başlığı + 40–60 kelimelik cevap, konu bağları (`related-guides.ts`), iki yeni yardım makalesi. (v) **Hız**: Sentry sayfadan sonra yüklenir, Inter'in altı Türkçe harfi 3,4 KB'lık ayrı dosyadan (85 KB `latin-ext` ön yüklemesi yok), Tailwind yalnız `src/` tarar, sohbet formu ayrı parça. (vi) **Yayın öncesi bağımsız inceleme** (giriş akışları, arama altyapısı, metin doğruluğu) bulguları düzeltildi: çerez kartı formları kapatıyordu, sohbet formu kapanınca metin siliniyordu, `.md` kopyaları yazı kaydedilince yenilenmiyordu, veritabanı hatası boş RSS / site haritası olarak önbelleğe alınıyordu, hukuki sayfa tarihleri sığ klondan geliyordu. **Geri dönüş notu**: blog kapağı göçü yeni görselleri gösterir; eski imaja dönülürse kapaklar kırılır, önce `blog_posts.cover_image` eski değerine alınmalı. **Disipline**: §62 ve §67 "Yapma" listeleri; önbellekli sayfada veritabanı hatası yutulmaz (§40.6); görsel ve paylaşım görseli dosyası elle eklenmez, üreticisi çalıştırılır (`tests/page-facts.test.ts`).
- **Chat prompt history (Stage 227)**: 2026-12-22 kullanıcı: *"Sitenin estetikliğini artır her sayfayı ve teknik seoyu üsr seviye yap geo aeo cs.. ve maine gönder"*; ara mesaj *"Görselleri dalan daha iyi oluştur kötü olanları  da"*; *"Devam edebilirsin limit yenilendi"*. Yorum: "site" = pazarlama sitesi ile giriş, hukuki ve müşteri hesabı sayfaları (panel §63 kapsam dışı); "görselleri daha iyi oluştur" = stok fotoğrafların tamamı ve kendi içinde zayıf kalan kareler yeniden üretildi. **Disipline override**: §62'nin Stage 188 / 196 düzeni ("Ritim" ölçüleri, büyük harf / mono eyebrow, `rt-script` vurgusu, Unsplash fotoğrafları) ve §50'deki /integrations hero sahnesinin yeri kullanıcı isteğiyle değişti; Pulse renkleri ve Clash Display + Inter korundu.
- §38.310 — Stage 228 (`claude/relaxed-galileo-ienxyi` → main) Owner paneli yenilemesi. (i) **Ana sayfa**: dönem seçici, tek ana kart (`RatingOverviewCard`), "Sizi bekleyenler", dökümler; ilk gün kartı. (ii) **QR**: tek liste, tek pencerede oluşturma, 60 masaya kadar toplu kod, hepsini yazdırma (§66). (iii) **Yorumlar, Analitik** (gün × saat ısı haritası, sayı kartları), **Platformlar, İşletmeler, şube raporu, Modüller** (sepet), **Kılavuz** (işletmenin kendi verisine göre konular), **Denetim Merkezi** (hazır listeyle tek dokunuşta başlayan sihirbaz, sonuç ekranı) yeniden kuruldu; panel dili baştan sona "siz". (iv) **Müşteriler**: gruplar dönem içinden hesaplandığı için "Kayıp" hep boştu ve VIP'ler kayboluyordu; artık bütün geçmişten (§58). (v) **Hesabım** her pakette "Deneme" yazıyordu; gerçek paket. (vi) **Telefon**: yeni alt menü ve menü penceresi (§63); sihirbazların alt çubuğu alt menünün altında kalmıyor; yönetim ana sayfası telefonda yana taşmıyor. (vii) Sadakat kasasında "QR okut" canlıda kamerayı açamıyordu (güvenlik başlığı, §37.8). (viii) **Kaybolan dokunuşlar**: sayfa açıldıktan sonraki ilk saniyelerde süzgeç, sekme ve bağlantı dokunuşlarının bir kısmı hiç işlemiyordu (canlıda da vardı); Next'in içindeki React hatası, derleme zamanı düzeltmesiyle kapandı (§65). (ix) Sunucuda `FEATURE_AUDITS=on` (§57), yardım makalesi `audit-center`. Göç `20261222180000_audit_template_titles` (hazır denetim adları). Doğrulama: 40 owner + 27 admin sayfası telefon ve masaüstünde, TR + EN: 200, yatay taşma ve konsol hatası yok. **Disipline**: aynı sayı sayfada iki kez yazılmaz; durum hesabı seçili döneme bağlanmaz (dönem yalnız süzer); telefonda alt kenara yapışan yeni çubuk ya `--dash-bottom-nav-h` üstünde durur ya da `data-wizard-bar` taşır.
- **Chat prompt history (Stage 228)**: 2026-12-22 kullanıcı: *"Önerdişin gibi yap ayeıca owner panellerini de daha esteitk veya gelişmiş yapabilirsen yap veya önerdiğin özellikler var mı?"* (öneri: Denetim Merkezi'ni herkese açmak); ara mesajlar *"Ve geliştirilebilir özellik veya tasarım wizardı akışı varsa da bak söyle"*, *"Devam"*, *"Ek olarak Bottom nav kısmını da daha modern tasarka"*. **Disipline override**: 2026-11-28 "liquid glass" alt çubuk ve tam ekran çekmece bu istekle değişti; §57 Denetim Merkezi'ni yalnız verisi olana gösterme kuralı üretimde kalktı.
- §38.311 — Stage 229 (`claude/relaxed-galileo-ienxyi` → main) Mesai takibi (§68): personel kapıdaki sabit QR kodu ya da NFC etiketini girerken ve çıkarken okutur, telefonun konumu kapıyla karşılaştırılır; sahip günün çizelgesini, hafta / ay raporunu ve pazartesi e-postasını görür, saat düzeltir, izin işaretler, tabloyu indirir; isteğe bağlı tablet ekranı. Denemede ve her ücretli üyelikte açık, tek başına satılmaz ("üyelik modülü"). Göçler `20261223090000_staff_attendance` (yalnız ekleme) ve `20261223100000_dpa_staff_hours` (yayımlı hukuki metinler). `geolocation=(self)` (§37.8). Yayın öncesi beş alanda bağımsız denetim (güvenlik, sayılar, owner ekranları, personel ekranları, üyelik + herkese açık sayfalar) 69 gerçek kusur buldu; hepsi düzeltildikten sonra üç kez daha denetlendi (22, 16 ve 12 kusur daha, hepsi düzeltildi; sonuncusu ayrı PR'da); öne çıkanlar: açık duran saat penceresi o sırada okutulan çıkışı siliyordu, okutma durdurulan günler "gelmedi" yazıyordu, tablet duraklatılıp açılınca kapalı kalıyordu, bağlantı kopunca "Bugün" sekmesi hata sayfasına dönüyordu, ay raporu 300 kişide sunucuyu 3 sn tutuyordu, resmi tatillerde herkes "gelmedi" yazılıyordu (tatil takvimi bu yüzden eklendi), yalnız numara yazan bir telefon başkasının raporlu olduğunu anlayabiliyordu. Yan kazanımlar: yönetici destek oturumu bitince sayfalar da kapanır (§40.4.A), Sentry'ye giden adreslerden gizli parçalar silinir, dönem hesaplarının tarih biçimleyicileri önbellekli (`period-window.ts`). **Disipline**: açık bir pencereden gelen düzeltme, pencere açılırken görülen değeri de gönderir ve sunucu karşılaştırır; "kapı kapalıydı" gibi durumlar geçmişe yazılır, bugünkü ayardan türetilmez; kişisel veri silen her yol etkinlik günlüğünü de temizler; tarih biçimleyici hücre başına kurulmaz.
- **Chat prompt history (Stage 229)**: 2026-12-22 kullanıcı: *"Ayrıca bie özellik daha ekle en iyi şekilde kurgulayıp: herkese de açık yap en alt ücretli üyeliğe bile yani ama free 14 gün sonrası ücretsi değil tabii ki…"* + *"…QR kod okuttukktanda ve çıkarken de okudukları kaçta girip çıktıklarını görebilelim bu da haftalık rapor olarak … geç kalanlar raporlansın … veya sen bunu en iyi şekilde kurgula"*; ara mesajlar *"Qr kodu çıktı alıp yapıştırcaklar bir yere ve personeller ordan okutmalı … ayrıca nfc ile de olabiliyorsa olsun"*, *"Okuttuğu zaman okuttuğu yerin konumunu da kullanma olsun ki resmi çekip evden cs okutamasınlar … ama qr kod sabit olmalı ki sürekli değiştirmiyiö"*, *"%95 olunca bekle ve sonraki yenilemede otomatik devam et"*. Yorum: "en alt ücretli üyelik" = herhangi bir ücretli modül ya da ek işletme alan her sahip; mesai takibinin kendi fiyatı yok. Disipline override yok.
- §38.312 — Stage 230 (`claude/relaxed-galileo-ienxyi` → main) Öneri listesinden 7 ve 5. (i) **Denetimde hazır maddeler**: `src/lib/audits/suggested-items.ts` (6 sektör, konu konu; kontrol listesi + test soruları, TR + EN, "Evet" her zaman uygun cevap) ve `SuggestedItems` (`AuditQuestionList` `sector` prop'u; owner ve admin sihirbazı): boş listede açık, dolu listede kapalı; dokununca eklenir, yeniden dokununca çıkar, "Bu konunun hepsini ekle". (ii) **Google puan hedefi** (§5.1.3). Yardım makalesi `google-rating-goal`. **Disipline**: yeni hazır madde her iki dilde, tek şeyi sorar, müşteriden yıldız istetmez (`tests/audits-suggested-items.test.ts`).
- §38.313 — Stage 231 (`claude/relaxed-galileo-ienxyi` → main) Vardiya planı ve fazla mesai özeti (§68). Göç `20261224100000_staff_shift_plan` (yalnız ekleme). Yardım makalesi `staff-shift-plan`. Denemede bulunan ve düzeltilen: açılabilen son haftanın 60. günden sonraki günleri reddedildiği için bütün haftanın kaydı düşüyordu. **Disipline**: arayüzde açılabilen her gün sunucuda da yazılabilir olmalı (sınır tek fonksiyondan); toplu kayıtta bir hatalı gün bütün paketi düşürür, o yüzden arayüz yazılamayan günü kapatır.
- **Chat prompt history (Stage 230–231)**: 2026-12-23 kullanıcı (öneri listesine): *"2,5,7 yap ve maine al"* → 2 değişen vardiya planı + fazla mesai özeti (Stage 231), 5 Google puan hedefi, 7 boş denetimde tek dokunuşla hazır maddeler. Disipline override yok.
- §38.314 — Stage 232 (`claude/modest-darwin-pc2l5k`) Fiyatlar: en düşük üyelik 600 TL (§15.2). Standart 600 TL / $12, Premium 900 TL / $18, yıllık 10 ay, ek işletme 500 TL / $10, Franchise görüşmeyle; Genel ve tek tek modül satıştan kalktı, ödeyenler aynı fiyata yeniler, ödemeyen hesap ücretsiz kullanımda açık kalır (`src/lib/free-tier.ts`). Fiyat sayfası, panelde paket seçimi, faturalama, e-postalar, SSS, yardım, llms.txt; göçler `20261226090000_standard_premium_plans`, `20261226100000_blog_plan_names`. Dolar karşılığı 23 Aralık 2026 kuruyla (≈ 51,5 TL/$) seçildi. **Operatör**: yayından önce göçü üretim veritabanının bir kopyasında bir kez çalıştır ve paket başına aktif aboneyi say; kartla ödeme yerelde denenmedi (PayNKolay yapılandırılmadı).
- §38.315 — Stage 233 Personel tanımlama ve personel paneli (§69). Göçler `20261225090000_staff_access`, `20261228090000_staff_panel_notice`. Yardım `staff-panel-access` (sahip) + `staff-panel-guide` (çalışan), özellik sayfasında `staff-panel` sahnesi, sözlük "Vardiya çizelgesi".
- §38.316 — Stage 234 Müşteri paneli (§61): `/hesap` cüzdan, `/hesap/profil`, `/l` kart sayfası kasaya göre, seçilebilir damga şekli (göç `20261227090000_loyalty_stamp_shape`). **Karar bekliyor**: KVKK Kurulu 2026/266 (son tarih 28.02.2027, 2026/1491 ile uzatıldı) kasada telefonla bulunan sadakat kartı için doğrulama (QR, kart kodu ya da ayrı onay) ister; bugün telefonla arama açık.
- §38.317 — Stage 235 Owner paneli baştan sona (§63): tek sol menü (arama ve bildirim menüde; daraltılınca üst satır), ana sayfa tek akış, `PageHeader` + `Segmented` + `HeaderMore`, tek gri / durum rengi (`tests/pano-guard.test.ts` elle yazılmış yazı rengini yakalar), sihirbazlarda geri hareketi ve taslak (`useStepHistory`, `useWizardDraft`). **Disipline**: sayfada tek siyah düğme, seçiciler sakin (`Segmented` / `Tabs`); ikincil iş `more`; yeni yazı rengi yalnız token.
- §38.318 — Stage 236 Yönetim ve ilk kurulum: `/admin/plans` "Abonelikler" yeni paketlere göre (§15.2), gelir her yerde TL; yönetici kabuğu owner ile aynı tek menü (§63); ilk kurulum tek ekran + hazır QR (§19.5.1).
- **Chat prompt history (Stage 236)**: 2026-12-24 kullanıcı: *"Bu zamana kadae olanları maine gönder ve kalanlar md yi güncelle"* → biten kısım main'e gitti; owner sayfalarının ikinci turu `docs/KALANLAR.md`'de.
- §38.319 — Stage 237 (`claude/clever-keller-hxbt0x`) Canlı test bulguları (19 madde) + Google bölümünün sadeleştirilmesi. (i) **Hatalar**: önceki dönem tam gün (§58), Türkçe harfe duyarsız arama, arama yorumu okundu yapmaz, `/r` dil seçici gerçek düğme (`?hl=`), hesap durumu tek kaynaktan (§15.2). (ii) **Görünüm**: dar kutuda çakışan ana kart, kesilen işletmeler tablosu, sabit çubuğun altı, yanıt ayarları etiketleri, ana sayfa 768–1279 px, mesai kurulumunda gün adları (§63). (iii) **Küçükler**: hedef metni, düşüş yüzdesi, 14 sayfaya sekme başlığı, `/r` sunucuda okunur (404 + işletme adı, §19.3), ⌘K sıralaması, ters özel aralık. (iv) **İyileştirme**: dar menü ipuçları (`RailTip`), hazır denetim şablonu taslak açar. (v) **Google** (§5.1.2, §5.1.3, §54). Kontrol: 390–1440 px'te menü açık ve kapalı (56 görünüm, taşma ve çakışma yok), `/r` akışı TR + EN, testler ve üretim derlemesi. Göç yok. **Disipline**: panelde iki kez aynı iş gösterilmez (Google hesabı tek yerde bağlanır); özel aralık ile hazır aralık aynı günler için aynı sayıyı verir; "Kullan" gibi hazırlık düğmesi hiçbir şeyi yayına almaz.
- **Chat prompt history (Stage 237)**: 2026-12-28 kullanıcı: *"Buaze (buaze.com) canlı sitede test edildi, aşağıdaki sorunlar bulundu. Bunları düzelt. […] 5. Paket bilgisi çelişkili (ÖNCE ARAŞTIR, KOD YAZMA) […] Bölüm 5: Kod yazma, yalnız öneri sun […] en son maine gönder"*; plan sunulduktan sonra *"ayrıca google direkt googledan bilgi yorum çekiyoruz ya normal google işletme bulmayla o kısım karışık o kısmı basitleştir sadeleştir en son maine de gönder ve önerdiklerini yap."* Yorum: "önerdiklerini yap" = plandaki 1–19 için önerilen çözümler (madde 5'in dört adımı dahil) + planda bulunan ek hatalar (paylaşım linki, ⌘K e-posta araması, Google araması, mesai gün adları); Bölüm 5 (iki adımlı doğrulama, oturum süresi, gelen kutusunun yeri, "onaysız gönderilmez" cümlesi, puana göre yönlendirme) yalnız öneri olarak kaldı (`docs/KALANLAR.md`). Hukuki/disipline override yok.
- §38.320 — Stage 238 (`claude/clever-keller-hxbt0x`) "Siz onaylamadan hiçbir yanıt gönderilmez" cümlesi düzeltildi: Google otomatik yanıtı (§54) açıkken doğru değildi. Ana sayfa, Pulse AI, SSS, nasıl çalışır, Google uyumu, hakkımızda, ROI (sayfa + rapor metni), giriş ekranı, üç sektör sayfası, özellik kataloğu, yardım makalesi, `llms.txt`, Modüller ve Pulse AI ayarları; kural §51, test `tests/reply-approval-claim.test.ts`. Paket kartındaki madde yalnız geri bildirim taslağını anlattığı için kaldı. Gizlilik Politikası §11 ve altı blog yazısı göç `20261228120000_reply_approval_wording` ile (politikada tek istisna olarak işletmenin açtığı otomatik yanıt yazar).
- **Chat prompt history (Stage 238)**: 2026-12-28 kullanıcı: *""onaysız gönderilmez" cümlesini düzelt ve maine gönder"* (§38.319 Bölüm 5, madde 22 önerisinin onayı); politika ve blog göçü için ayrıca soruldu: *"evet, migration'ı maine gönder ve çalıştır"*. Hukuki/disipline override yok.
- §38.321 — Stage 239 (`claude/clever-keller-hxbt0x` → main) Değerlendirme sayfası: eşiğin altında yorum sayfası bağlantısı, Tripadvisor / Yandex kutusu ve "Google'da paylaşır mısın?" ipucu kalktı; 5★ (isteğe bağlı 4★) eskisi gibi doğrudan platforma gider (§19.1.3). Sitede ~150 cümle (TR + EN), 12 SSS cevabı, yardım makaleleri, sahneler, `llms.txt`, ROI ve ilk QR maili gerçek akışa göre düzeltildi. Aynı gün hazırlanan "her puandan sonra aynı ekran" sürümü (`c28fe2e`, `2667549`) yayına çıkmadan geri alındı. **Disipline**: akış değişince aynı sözü veren metinler aynı commit'te değişir; veritabanındaki metinler (blog) ayrı göçle ve onayla.
- §38.322 — Stage 240 (`claude/clever-keller-hxbt0x` → main) Paylaşım görselleri yenilendi (84 sayfa görseli, varsayılan, değerlendirme bağlantısı): grafit zemin + nabız çizgisi + yuvarlak köşeli fotoğraf (§51 "Paylaşım görseli").
- **Chat prompt history (Stage 239)**: 2026-12-28 kullanıcı: *"puan ekranı önerisini de yap, maine gönder"*; hazırlık sürerken *"ayrıca 1-2-3 ve isteğe göre 4 puan google'da yoru myaz vs demesin ve 5 olunca direkt google'a aktarsın değerlendirme sayfasında öyle buton vs. olmasın ki müşteri direkt google'a gitmesin"*, *"sen sitede direkt düzgün şekilde yap ama değerlendirme sayfalrı no index olacağı için dediğim gibi yap"*, *"öncesinde zaten istediğim gibiydi ona da bakablirsin bilgin olsun"*. Yorum: son mesajlar geçerli; "sitede düzgün" = site akışı doğru anlatır (yapılmayan bir şey vaat edilmez). **Disipline override**: §19.1.1, §22.4 ve §51 D1'deki "bağlantı her puanda durur" kuralı ürün akışında kullanıcı kararıyla kalktı; risk kullanıcıya bildirildi. Blog göçü `20261228160000_blog_private_form_wording` (18 yazı, yalnız eski cümle) için ayrıca soruldu: *"evet, migration'ı maine gönder ve çalıştır"*.
- **Chat prompt history (Stage 240)**: 2026-12-28 kullanıcı: *"OG image'da daha güzel estetik yap"*. Yorum: bütün paylaşım görselleri. Disipline override yok.
- **Chat prompt history (Stage 232–235)**: 2026-12-23 kullanıcı: *"Owner panel, yani müşteri panelini ve Owner paneli, müşteri paneli, yani iki ayrı paneli geliştir sonsuza kadar. Ayrıca giriş çıkış yapması için QR kodla onlara, müşterilere ya da kolayca personel tanımlama yap işletmeye, yani personelleri kolayca tanımlayabilsin, maillerine yollasın ya da şifre belirleyip verebilsin. Ayrıca tüm Owner paneli ve personel paneli ve müşteri panelini baştan sona incele, en estetik şekilde yap…"*; *"Ayrıca min üyrlik 600 tl olsun ve dolar karşılığı da marketin golarak en iyisini dene diğer paketleri vs de güncelle en önerdiğn gibi"*; *"Limit bitti sonraki yenilemeye otomatik devam kur ve devam et"*. Yorum: "personel paneli" yoktu, yeni kuruldu; "min üyelik" = en ucuz ücretli paket, ücretsiz kullanım kaldı. **Disipline override**: Stage 215'teki "Genel + tek tek modül" satışı kullanıcı isteğiyle kalktı; §63 üst sekme satırı açık menüde gösterilmiyor.
- **Chat prompt history (Stage 216)**: 2026-12-14 kullanıcı: *"birden fazla işletmesi olanlar da Genel'de kalsın ve maine gönded"*. Yorum: mevcut işletmelerin hepsi açık ve ücretsiz kalır (QR kodları bozulmasın diye hiçbiri duraklatılmaz); yeni işletme ve modül ödemeleri işletme başı kuralla tüm işletmeleri kapsar. **Disipline override**: Stage 210 / 215'teki "birden çok işletmede panel kapanır" kuralı kullanıcı kararıyla kalktı.
- **Chat prompt history (Stage 214)**: 2026-12-02 kullanıcı: *"sitedeki tüm marketing sayfalarını google ve google politikalar ile AI uyumlu yap taramada vs. üst sayfalarda çıkart ve gönder gerekenleri maine"*; ara mesaj *"devam et extra mod ile"*. Yorum: üst sıra garanti edilemez; teknik engeller kaldırıldı, Bing/Yandex'e IndexNow eklendi, Google için Search Console adımları kullanıcıya söylendi.
- **Chat prompt history (Stage 211)**: 2026-12-02 kullanıcı: *"ayrıca firma başı 500 TL olsun paketlerde her ekstra firma da ve modülleri paralı yap ayrıca marketing stratejisi yaprarak ailerle lütfen buna göre yap ve üye oolmasını sağla deneme de verebilirsin. Ek olarak owner panele google işletme profili diye bir alan olsun orda da google yorumları ve AI ile google işletme sğlığı adı altında kontrol edilsin analiz olsun"*; ara mesajlar *"modüllere ücret yaz daha mantıklı ve dashboardda da göster orda da üyelik almak için modüller ücretli olduğu ve alabildiğini görsün 14 gün ücretsin denemeden sonra"*, *"her şeyi maine gönder her şeyi yaptıysan"*, *"tamam her şeyi bitir lütfen en iyi şekilde dediğim kurguyu da yap"*. Yorum: "firma başı 500 TL" = ek işletme fiyatı (paket fiyatları aynı kaldı); "modülleri paralı yap" = paket dışı modüllerin aylık satışı (paketler modüllerini içermeye devam eder); modül fiyatlarını kullanıcı vermediği için önerildi (sadakat 299, Pulse AI 249, AI analitik 199, anket / menü 149, platformlar 99 TL) ve admin'den değişir. **Disipline override**: Stage 210'daki ek işletme fiyatı (249/199 TL) ve "tavanlar bir üst pakete yaklaşır" kuralı kalktı; §5.1.2'deki "Places verisini AI'a gönderme" çizgisi yalnız boolean profil eksiklerine izin verecek şekilde netleşti (puan, sayı, metin hâlâ gönderilmez).
- **Chat prompt history (Stage 197)**: 2026-11-28 kullanıcı: *"Ayrıca dashboard sayfasına da mobil uyumlu attığım tasarımlardan bakarak bottom nav da ekler misin"*. Ara mesaj: *"Liquşd glass yap"* (liquid glass). **Disipline override**: §63 "mobil alt sekme çubuğu yok" kararı ve §49 "yarı saydam alt menü yüzeyi geri getirilmez" kuralı kullanıcı isteğiyle değişti; okunurluk için güçlü bulanıklık + %58–72 beyaz ton kullanıldı.
- §38.273 — Stage 191 (PR #782 + `claude/panel-pano-polish`) Pano, kullanıcının ikinci referansı Fintora ("Modern Fintech CRM & SaaS Dashboard") ile harmanlandı (§63). Fintora'dan: sol 92 px ikon şeridi (`PanelRail`: owner Araçlar + Yardım, admin sayfa grupları sağa açılan menüyle + Profil; adı ipucunda), tuvalde beyaz hap sekmeler (kayan siyah hap lumin'den kaldı; beyaz hap `::before`, etiket hapın üstünde), klasörlü yol göstergesi (`PanelBreadcrumb`, `PageHeader` `crumb` prop'u; `PageBackButton` silindi), Plus Jakarta Sans (Urbanist kaldırıldı), yeşil `#78FC90` / siyah `#111110` / tuval `#F6F6F6`, 24 px kartlar, çerçevesiz butonlar (tuvalde beyaz, kart/menü/pencere içinde gri), gri liste satırı, açık yeşil / açık kırmızı rozetler, 500 ağırlıklı sayılar. lumin'den kalan: koyu kahraman kart (ışıma yeşil), taralı ilerleme, gri kesirli sayılar, hareket süreleri. Komut paletleri (52 px gri arama hapı, 16 px satırlar, cümle düzeni bölüm başlıkları) ve müşteri yan panelleri (32 px köşe, kenardan 8 px) uyarlandı; ~60 panel dosyasında eski lime/lumin/Pulse hex'leri token değerlerine çevrildi (müşteri marka/menü/anket/sadakat varsayılanları hariç). Silinen: `PageBackButton`, `PanoAvatarStack`, `pn-chip`, `pn-page-enter`, `pn-card-link`, `pn-icon-btn--dark`, `pn-back-btn`, Urbanist. Yeni: `tests/pano-guard.test.ts`. **Disipline**: §63.
- **Chat prompt history (Stage 191)**: 2026-11-27 kullanıcı: *"tüm buton yapıları alt elementler vs. ilerde oluşturacağım sayfaları da buna göre yap ve verdiğim tasarımdan eksik olanları tara ve birebir aynı yap her şeyi farklı olanlar bizde farklı olanları da uyarla en iyi UI ve UX olarak kullanıcı deneyimine de odaklı yap"*, *"mobile de uyumlu yap ordaki mobil sayfaları gibi de tasarla ve en uygun UI UX ile ilerle lütfen."*, *"limit bitecek bu zamana kadar olanları pr aç maine gönder ve limit yenilenince otomatik devam et"* (ilk kısım PR #782 ile main'e gitti, kalan iş saatlik devam görevine yazıldı), sonra *"devam et ve senden ekteki tasarımı da incelemeni ve bunla 1:1 aynı yapmanı istiyorum sidebar vs. sadece sana bir önceki verdiğim tasarım ile bunu en iyi şekilde harmanlar mısın? ve gereksiz css kodları vs. sil ve uyumlu UI UX bakımından zengin ve kullanıcı deneyimi olarak da çok rahat bir site yap."* — ek mesaja ulaşmadığı için soruldu, link: Behance "Modern Fintech CRM & SaaS Dashboard". Karar: düzen/renk/yazı tipi Fintora'dan 1:1, lumin'in hareket ve koyu kart dili korundu; referansın logosu, "Greyola" adı, avatar fotoğrafları ve metni kullanılmadı. **Disipline override**: Stage 190'daki "kenar çubuğu yok" ve Urbanist kararları kullanıcı isteğiyle değişti.
- §38.271 — Stage 189 (main'e doğrudan) Lime marka rengi denendi ve geri alındı (yeşil kaldı); alt bilginin kart altı kısmı sadeleşti: gradyan, nokta deseni, "yapay zekâya sor" simgeleri ve dev logo kaldırıldı, yerine düz `--rt-brand-950` çerçeve. **Disipline**: alt bilgiye anlamı olmayan simge kutusu, dev logo, desen ekleme.
- **Chat prompt history (Stage 189)**: 2026-11-27 kullanıcı: *"maine gönder"*, *"ana rengi lime yap"*, *"veya vazgeçtim sistemdeki yeşili kullanırsan daha iyi olur"*, *"maine gönder ve en alttaki footer'ı da AI slop gibi yapma"*. Disipline override yok.
- **Chat prompt history (Stage 179)**: Menu Studio yeniden yazımı, onaylı tasarım belirtimine (`menu-spec-final.md`) göre 4 parçalı bir iş akışıyla yürütüldü; bu kayıt 4. parçada (görünüm, kurulum, temizlik, belgeler) yazıldı. Asıl kullanıcı mesajı bu oturumda yoktu; belirtimdeki sabit kararlar (yayın modeli aynı, her işlem için geri al, görünüm Uygula'ya kadar yerel) uygulandı. Disipline override yok.
- §38.245 — Stage 163 (PR TBD) Google girişi penceresi kapanmıyor + yavaş giriş, site hızı, SEO ve Google uyumu. **Disipline**: (i) proxy'lenen üçüncü taraf sayfalara (`/__/*`) site güvenlik başlıklarını körlemesine uygulama — özellikle COOP opener'ı koparır; (ii) layout metadata'sına sayfaya özgü alan (canonical, hreflang, og:url, twitter başlığı) koyma, miras kalır; (iii) `'use client'` dosyası `@/lib/prisma` içeren modülü dolaylı da olsa import etmemeli (sabitleri ayrı modüle al); (iv) IntersectionObserver hedefi gerçek kutu olmalı (`display: contents` asla). **Not**: Firebase `authDomain` ve OAuth ayarlarına dokunulmadı; düzeltme… (Ayrıntı: git log.)

#### Stage 41 HANDOFF Heroes COMPLETE (Stage 32-41 final summary)

| PR | Stage | HANDOFF step | Code | Highlights |
|---|---|---|---|---|
| #535 | 32 | bonus | ✓ | Cookie banner premium editorial |
| #536 | 33 | §39 | docs | Auto-merge + chat prompt logging |
| #537 | 34 | 1 Tokens | docs gap | %95 mevcut |
| #538 | 35 | 2 Lib | ✓ | Animation engine, 10 dosya, +68 test |
| #539 | 36 | 3 Primitives | docs gap | 4/5 mevcut |
| #540 | 37 | 4 Panel atoms | ✓ | 4 yeni primitive, +9 test |
| #541 | 38 | 5 Panel cards | ✓ | 2 yeni card, +14 test |
| #542 | 39 | 6 Site FX | docs gap | 9/12 mevcut |
| #543 | 40 | 7 Layout chrome | docs gap | %85 basic mevcut |
| #544 | 40b | backlog roadmap | docs | Session handoff prompts |
| #545 | 41 | 8 Heroes | ✓ | 3 variant + ENV flag, +18 test |

Toplam: test count 274 → 383 (+109), 0 schema migration, 0 yeni dep,
0 breaking change. Pulse §11 + §23.3 design system intact.

### 38.C — Critical Production Incidents & Lessons

**Stage 75 §38.155 production crash hotfix** (2026-05-08):
- Root cause: `<SweepCTA onClick={() => window.location.href = ...}>` inline
  arrow function Server Component → Client Component prop. Next.js 15
  "Event handlers cannot be passed to Client Component props" hard error.
- Fix: SweepCTA polymorphic `href?: string` prop + Server caller `href`
  geçer (button → anchor branch). 11 anasayfa animation callsite cross-
  check: tek smoking gun SweepCTA.
- Disipline: Server Component caller'lardan ASLA inline callback prop
  geçirme; href + Server Action veya client wrapper paterni.

**Stage 14 §38.84 UserSession fail-closed rollback** (2026-05-06):
- Stage 9 §38.79 fail-closed flip (`return true` if missing session)
  production'da yeni + eski cookie'leri tümünü 401'liyordu — login
  akışı `prisma.userSession.create` silent fail (try/catch swallow).
- Acute fix: Stage 14'te `return false` rollback + JWT iat-based boundary
  pattern (Stage 18 §38.89 closure). Stage 9 re-introduce için login
  assertion gerek (operatör tetiği bekliyor §38.B).

**Stage 28 §38.158 dashboard overlap fix**:
- Desktop sticky topbar z-30 + sidebar collapse toggle z-50 + mobile
  bottom nav z-40. Mobile drawer + More sheet body scroll lock zorunlu.

### 38.D — Canonical Patterns Summary (from session history)

**Custom Event broadcast paterni** (§38.141 Stage 60):
- `window.dispatchEvent(new CustomEvent('buaze:X', { detail }))` +
  listener with `base` field filter (locale/admin/owner channel ayrımı).
- 5 callsite örnek: `buaze:notification-count` + `buaze:sticky-cta-visibility`
  + `buaze:feedback-read` + `buaze:cookie-consent-changed`.

**Bottom-anchored padding paterni** (§38.169 Stage 89):
- iOS Safari `env(safe-area-inset-bottom)` toolbar transition'da reflow
  ediyor. `bottom: calc(N + env(...))` yerine `bottom: 0 +
  padding-bottom: calc(...)` (outer wrapper viewport-anchored + inner
  spacing değişir).

**HANDOFF compliance disipline** (Stage 49-91, 22 iterasyon stable):
- §35.8 cohort disclosure (Buaze gerçek 10-50 müşteri, fake metric YASAK)
- §35.10 fake testimonial YASAK (LiveTicker default = generic platform event)
- §19.1.1 review-gating wording YASAK
- §38.114 Instrument Serif italic YASAK (synthetic italic Space Grotesk)
- Override gerekirse AskUserQuestion + closure log "Hukuki/disipline override" flag

**Numerotaj çakışması protokolü** (§38.140, §38.143, §38.144, §38.146,
§38.151, §38.158, §38.159, §38.169, §38.170 paterni):
- Paralel session'larda Stage X numarası alındıysa rebase sırasında
  renumber. Branch + commit cosmetic intact, closure log canonical numara.

**Production crash diagnostic chain** (Stage 75 §38.155 paterni):
- Sentry Issue (`buaze-ev/sentry-apricot-blanket`, BOUNDARY tag + RELEASE
  SHA + transaction route) + Vercel runtime logs (status code filter +
  error level + since=1-2h) + git log + manuel callsite verify. 4 paralel
  kanal smoking gun gösterir.

---

## §39 — Auto-merge & Chat Prompt Logging Disipline (kanonik)

**Stage 33 §38.113'te tanımlandı.** Future session'lar bu §'yi referans alır.

### §39.1 Auto-merge pattern (PR sonrası)

Kullanıcı "otomatik main merge'e gönder" benzeri talep iletirse:

1. **Pre-flight check**:
   ```bash
   gh pr view <num> --json state,mergeable,mergeStateStatus,statusCheckRollup
   ```
   - `mergeable: MERGEABLE` zorunlu, `state: OPEN` zorunlu
   - `statusCheckRollup` Validate workflow `IN_PROGRESS`/`SUCCESS` OK;
     `FAILURE` ise auto-merge **ETKİNLEŞTİRME** (kullanıcıya rapor et)

2. **Enable auto-merge**:
   ```bash
   gh pr merge <num> --squash --delete-branch
   ```
   - `--squash` zorunlu (CLAUDE.md §21.22 squash gotcha mitigation)
   - `--delete-branch` auto memory `feedback_auto_merge_after_ci.md`'de
     ZORUNLU (CI yeşil → otomatik merge + branch sil)

3. **Post-merge confirm**: `gh pr view <num> --json state,mergedAt,mergedBy`
   → `state: MERGED` ile final doğrulama.

4. **Branch protection 403 fallback**: free GitHub tier private repo
   branch protection desteklemiyor (HTTP 403). Auto-merge yine çalışır —
   Validate CI yeşil yeterli, Vercel deploy PENDING blocking değil.

### §39.2 Chat prompt logging pattern (her major PR closure'da)

Major design handoff (HANDOFF.md, JSX prototip 100+ satır paste, ekran
görüntüsü + spec) içeren PR'larda CLAUDE.md §38.X closure log'a **"Chat
prompt history" mini-section** zorunlu:

```markdown
**Chat prompt history (Stage X)**:
- YYYY-MM-DD kullanıcı: *"<verbatim quote, max 200 char>"* + bağlam
- AskUserQuestion N kritik karar netleştirildi: <karar 1> / <karar 2>
- Hukuki / disipline override: <varsa, örn. JSX claim KVKK accurate copy ile değiştirildi>
- YYYY-MM-DD follow-up: *"<verbatim>"* → next Stage scope
```

**Verbatim quote zorunluluğu**: yazım hatası dahil korunur (future
session bağlamı). AskUserQuestion karar zinciri özet; detay ana log'da.
Disipline override audit trail kalıcı kayıt.

### §39.3 Disipline rationale

- **Future session bağlam koruması**: kullanıcının orijinal niyeti
  bilinmeden HANDOFF'tan tekrar gelen aynı dosya scope drift yaratır
  (§38.39 + §38.69 paterni paralel — 3-paralel agent + manuel verify
  yeterli değil; kullanıcı niyeti authoritative).
- **Disipline override audit trail**: Buaze disipline'i (Pulse §11
  tipografi, §10 translations.ts, §13.5 KVKK) JSX prototip ile
  çakıştığında karar gerekçesi closure log'da belge altına alınır.
- **Auto-merge audit trail**: PR merge timestamp + Validate CI status
  + branch protection state closure log'da → future debug tek lookup.

### §39.4 Yapma / Yap

**Yapma**:
- Major design handoff PR'ında "Chat prompt history" eklemeden closure
  log atma
- Auto-merge'i `--delete-branch` olmadan çalıştırma (auto memory zorunlu)
- Branch protection HTTP 403 görünce panik yapma — free tier feature
- Verbatim kullanıcı quote'unu "düzeltme" — yazım hatası korunur

**Yap**:
- Yeni HANDOFF.md veya JSX paste 100+ satır geldiğinde §39.2 paterni
- Yeni PR otomatik merge talebi geldiğinde §39.1 paterni
- §39 disipline kuralını gerekirse genişlet — Stage X §38.Y closure
  log'da notla

---

## §40 — Kanonik Cross-stage Disipline Patterns (compact)

Stage 1-91 closure log'larından konsolide edilen, future session'ların
tekrarlamaması gereken kanonik kurallar. Detaylı kaynak referansı
parantezde.

### §40.1 Code disipline

**Server Component → Client Component prop serialization** (Stage 75
§38.155):
- ASLA inline arrow function (`onClick={() => ...}`) Server Component'ten
  Client Component prop'una geçme — Next.js 15 "Event handlers cannot
  be passed to Client Component props" hard error.
- Server caller `href` ile `<Link>` veya Server Action; Client caller
  `onClick` callback intact.

**Prisma `connection_limit=1` paterni** (§14.1 + §38.99):
- Server Component / API request içinde paralel Prisma read'leri
  `Promise.all([...prisma...])` yerine `prisma.$transaction([...])` —
  Supabase pooler tek connection üstünde sıralı çalışır.
- Cron / outbound HTTP per-row isolation için `Promise.allSettled`
  pattern intact.

**Defensive `select`** (§14.1):
- `prisma.X.findUnique({ where })` çağrılarına HER ZAMAN explicit
  `select` ekle. Schema↔DB drift'inde `P2022` ile 500 atar.

**Route modülü yalnız handler export eder** (§38.242):
- `src/app/**/route.ts` dosyası yalnız HTTP handler'ları (`GET/POST/...`) ve
  route config'i (`dynamic`, `runtime`, `maxDuration`, `revalidate`) export
  eder. Paylaşılan yardımcıyı (`issueLoginSession` gibi) route'tan export
  edip başka route'ta import etme — Next'in route tip kontrolü
  (`.next/types`) kırılır. Yardımcıyı `src/lib/` altına taşı
  (`src/lib/login-session.ts` paterni).

**Cron route 3-directive** (§38.11):
- `export const dynamic = 'force-dynamic'` + `runtime = 'nodejs'` +
  `maxDuration = 300`. CRON_SECRET fail-closed (`||` fallback YASAK).
  `runX()` shared helper export (admin manuel trigger için).
- `export const GET = withCronGuard('/api/cron/<ad>', handleCron)` zorunlu
  (§21.12 / §38.241) — 5xx Vercel "cron run failed" maili üretmesin.

**JSON-LD safe stringify** (§37.6):
- `<script type="application/ld+json">` blok'una giden HER
  `JSON.stringify(...)` çağrısı **`jsonLdString()`** helper'ından geçer.

**PII redaction in logs** (§37.7):
- `console.error` Sentry'nin `extra` field'ı ile otomatik kapılır.
  `email/phone/ipAddress` log'lama YASAK; `userId/restaurantId/hash` log'la.

**`safeParseJson` helper** (§38.9):
- Yeni `JSON.parse` callsite'ı eklerken (özellikle AI yanıtı, OAuth
  state, external API body) `safeParseJson` helper'ı kullan. Sentry tag
  `kind: 'json-parse-failure'`.

### §40.2 Schema + Migration disipline

**Schema değişiklikleri**:
- `prisma/migrations/...` migration dosyası commit zorunlu
- `npm run db:push` sadece lokal scratch DB (production'da YASAK)
- Yeni nullable + default'lu field tercih edilir (preview deploy crash
  önleme)
- `@relation` `onDelete:` explicit yaz (§37.9)

**Migration pattern**:
- ADD COLUMN nullable + default null (breaking change yok)
- Vercel build script `prisma migrate deploy` otomatik apply

### §40.3 UI/UX + Pulse §11 disipline

**Pulse design system intact** (§11 + §38.114):
- Space Grotesk + Inter + JetBrains Mono (Instrument Serif italic YASAK)
- Synthetic italic Space Grotesk: `style={{ fontFamily: 'var(--font-heading)',
  fontStyle: 'italic' }}` (Google Fonts italic kaynağı yok)
- Pulse hex palette inline + Tailwind v4 utility (lime #C6F24E +
  graphite #0A0A0A + N50 #FAFAFA + lime-soft #EAF9B8)

**Heading element**: ASLA inline `style={{ fontFamily: 'var(--font-heading)' }}`
ekleme. globals.css `:where(h1..h6) { font-family: var(--font-heading) }`
auto-applies. Non-heading için `bz-h-tight` utility class.

**Mobile touch target** (§38.74 + §38.169):
- WCAG 2.5.5 (44×44 mobile primary actions) + dense chip exception
  32-36px
- iOS auto-zoom prevention: input mobile 16px font (`text-[16px] sm:text-[14px]`)
- Mobile keyboard hints quad: `inputMode` + `autoCapitalize` +
  `autoCorrect` + `spellCheck` + `enterKeyHint`
- iOS Safari env() reflow için bottom-anchored padding paterni
  (§38.169) — `bottom: 0 + padding-bottom: calc(...)` outer wrapper

**Z-index hierarchy** (§38.158):
- z-30: desktop sticky topbar
- z-40: mobile sticky + bottom nav
- z-[45]: notification backdrop modal hint
- z-50: modals, drawers, palette, sidebar collapse toggle
- z-[60]: impersonation banner global priority
- z-[100]: cookie banner

**Reduced motion** (§38.61):
- globals.css universal `*` reset blanket → tüm transition'lar 0.001ms
- Yeni keyframe eklerken `[style*='X']` selector reduced-motion blanket'a
  ZORUNLU (inline `style={{ animation }}` callsite'lar için)

**`html-to-image` capture timing** (§38.178):
- Off-screen DOM rasterize ederken `requestAnimationFrame` × 2 yeterli
  DEĞİL — web font (`Inter`, `Helvetica Neue`) yüklenmesi ve mount commit
  ayrı garanti edilmeli. Yeni callsite eklerken `src/lib/qr-template-
  download.ts:waitForCapturable(node)` paterni reuse: `document.fonts.ready`
  + 2× rAF + `getBoundingClientRect` 0×0 retry guard. Aksi halde PNG boş
  (mount race) veya text genişlik bozuk (font fallback) sonucu çıkar.

**Panel form select + action menu + switch — kanonik primitive seçimi**
(§23.3 + §38.177):
- Form select (persistent value, single-choice form input) → `PulseSelect`
  (iOS chevron fix + `bz-menu` dropdown + listbox a11y). ASLA yeni native
  `<select>` ekleme — mevcut 37 callsite kademeli migrate edilir.
  **Stage 105 §38.185 portal-aware**: dropdown listbox `createPortal` ile
  `document.body`'ye render edilir; desktop `position: fixed` z-80, mobile
  `.bz-menu--sheet` CSS `!important` override'larıyla intact. Sibling
  stacking context (KPI card `transform/opacity` motion) artık dropdown'u
  clip edemez. Yeni callsite eklerken portal davranışı şeffaf — sadece
  trigger className (`min-w-X sm:min-w-Y sm:max-w-Z`) ayarla.
- Action menu (transient command list, row actions, header dropdown) →
  `PulseMenu` + `PulseMenuItem` (Radix DropdownMenu wrap + `bz-menu`
  styling). ASLA yeni `useState(openMenu)` + outside-click listener +
  custom positioning paterni — Radix tüm bunları handle eder. Mevcut
  2 custom dropdown (UserDashboardShell + admin/restaurants row actions)
  defer; yeni callsite'lar PulseMenu kullanır.
- Switch / toggle → `APSwitch` (lime #C6F24E, 240ms Apple easing, locked/
  loading slot). Inline `<button role="switch">` veya eski `<Toggle>`
  yazma — `APSwitch` tek kanonik.

**Compliance disipline** (Stage 49-91 zinciri 22+ iterasyon stable):
- §35.8 cohort disclosure: Buaze gerçek müşteri 10-50 (§19.4.4), fake
  metric YASAK
- §35.10 fake testimonial: müşteri-spesifik claim YASAK, generic
  platform event source attribution OK
- §19.1.1 review-gating wording: "filter / leak / X kat / Xx multiply"
  guarantee language YASAK
- HANDOFF prototip fake-data 4 kategori (PhoneFrame chrome + hardcoded
  owner name + recovery actions + loyalty card) SKIP intact

### §40.4 Backend security + auth disipline (§37.2 A-H özet)

**A. Auth boundary**:
- `getSecret()` production'da `JWT_SECRET` yokken throw
- `UserSession` revoke checks fail-closed (DB error → return true)
- Password reset / member deactivate → UserSession revoke zorunlu
- Server-side layout/page auth gate'i bare `verifyJwt` ile YAPMA —
  API'lerle parity için `verifyUserTokenForLayout` / `verifyAdminTokenForLayout`
  kullan (§38.189). `verifyJwt` sadece JWT signature kontrol eder;
  layout admit eder, API revoke check'iyle reddeder → 401 spam'i.
- "Zaten giriş yapmış mı?" kontrolü yapan login/register/oauth redirect
  target sayfaları AYNI strict verifier'ı kullanmalı (§38.190). Asimetrik
  gate (layout strict + login lax) infinite redirect loop yaratır:
  dashboard → login → dashboard → login... HAR'da `?_rsc` çağrıları
  yığılır, Sentry session event'leri 100+ olur, user beyaz ekran görür.
- Yönetici destek oturumu (impersonation) bitince ya da kapatılınca o token
  sayfada da API'de de geçmez (2026-12-23, `isSupportSessionOpen`; eskiden
  sayfalar token süresi dolana kadar açılıyordu).

**B. IDOR — restaurant whitelist**:
- Owner-controlled `locations: string[]` ASLA verbatim kabul (Stage A4
  CRITICAL §38.94). `findMany where: { id: { in: requested }, userId:
  actor.id }` whitelist filter.

**C. Rate limit + audit log** (privileged actions):
- Yeni admin destructive bulk + privileged CRUD → AdminAuditLog
  row + `rateLimit('endpoint:actor:${actor.id}', N, 60_000)`

**D. Public POST'larda IP-bazlı rate limit**:
- `sessionId` rate limit tek başına yetersiz; IP katmanı zorunlu
- Ham `req.headers.get('x-forwarded-for')` YASAK — `getClientIp()` parse

**E. Restaurant CRUD validation**:
- `primaryColor` → `isValidHexColor`
- `googleReviewUrl/yemekSepetiUrl/...` (8 platform URL) → `checkProviderUrl`
- `notificationEmail` → `isValidEmail` + 256 char cap
- `menuLogoUrl` → 300 KB cap + non-data URL `http(s)://`
- Slug regex `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`

**F. OAuth flow** — `state` nonce zorunlu (§37.2 F + Stage 5 §38.85):
- `/connect`: nonce cookie + base64url state
- `/callback`: nonce match + actor match + cookie clear

**G. Mail recipient guard**:
- User input CRLF strip + `isValidEmail` kontrolü
- PII `console.error` YASAK — `userId` log

**H. CRON_SECRET sağlam pattern**:
- `||` fallback YASAK — env yoksa fail-closed (401)
- Shared helper export (admin manuel trigger için)

**I. Cross-tenant active uniqueness** (§38.176, team invite):
- DB-level unique constraint `[ownerId, email]` farklı owner'ları engellemez
  (her birinin kendi row'u olur). Tek-tenant per user modellerinde **accept
  zamanında** `findFirst({ email, status: 'active', NOT: { id: self } })`
  ile diğer aktif satır var mı kontrol edilir → varsa 409 reject.
- "Tek-tenant per user" varsayımı kıran benzer akış (örn. team transfer,
  ownership change) aynı disipline ile gate edilir.

**J. Google Places içeriği ve maliyet kapısı** (§5.1.2, §38.243):
- Places içeriği (puan, yorum metni, yorumcu adı/fotoğrafı) DB/log/Sentry/tarayıcı
  depolamaya yazılmaz; kalıcı tek Google Maps verisi Place ID'dir.
- Her faturalı Places çağrısı Google'a gitmeden `reservePlacesCall`
  (`google_places_usage`, atomik tek deyim, fail-closed) ile rezerve edilir.
  `rateLimit()` (Upstash) burada tavan değil yalnız yumuşak burst sınırıdır.
- Paylaşılan kotalı Google yüzeylerinde otomatik yeniden deneme yok (§38.211).

### §40.5 Validation disipline (§28)

**Yeni endpoint** (kanonik):
```ts
import { z } from 'zod';
import { validateBody } from '@/lib/api/validate';

const Body = z.object({ ... }).strict();   // ← mass assignment kapatma

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = validateBody<z.infer<typeof Body>>(Body, body);
  if (!parsed.ok) return parsed.response;
  const data = parsed.data;
}
```

**Karar matrisi**:
| Senaryo | Aksiyon |
|---|---|
| Yeni endpoint | `validateBody` + `.strict()` zorunlu |
| Yeni billing/oauth/mass-action route | Zod must-have + unit test |
| Mevcut endpoint'e yeni alan | Lokal `z.X.safeParse(body.newField)` (mix-mode) |
| Mevcut endpoint refactor | **Dokunma**, elle validation çalışıyor |
| Toplu sweep | **Yapma**, regression test maliyeti değer üstü |

### §40.6 Caching disipline (§19.3 + §38.100/104/167)

**Owner-scoped read endpoint**: `Cache-Control: private, s-maxage=N,
stale-while-revalidate=M`
- 15s fresh (high frequency — inbox/badge/onboarding)
- 30s fresh (medium — KPI/team/sessions/qr-history/overview)
- 60s fresh (low — billing/profile/api-keys/brand)

**Public read endpoint**: `public, s-maxage=N, stale-while-revalidate=M`
- `/api/restaurants?slug=` (60s/300sw, §19.3)
- Marketing pages ISR `revalidate=3600` (§38.163)

**Mutation endpoint** (POST/PATCH/PUT/DELETE): cache header ALMAZ —
origin always fresh.

**ISR + revalidatePath** (§38.103):
- Owner save endpoint marketing copy etkiliyorsa
  `revalidatePath(`/<surface>`)` çağır
- `marketing-revalidate.ts` helper: `revalidateBlog`, `revalidateLegalDocument`
- Dinamik bir **route handler**'ı (`/md/[locale]/[section]/[slug]` gibi) yenilerken tür
  `'layout'` olmalı: handler'lar `/page` etiketi taşımaz, `'page'` sessizce hiçbir şeyi yenilemez.
- Bir özellik / sektör sayfasının altındaki rehber listesi de blogdan gelir; `revalidateBlog`
  bu sayfaları da yeniler.

**Önbellekli sayfada DB hatası yutulmaz** (2026-12-22): `revalidate` kullanan sayfa, akış,
site haritası ya da metin dosyası sorgu hatasını yakalayıp boş içerik / 404 dönerse o yanıt
bir saat önbellekte kalır. Hatayı fırlat; Next son iyi kopyayı gösterir ve yeniden dener.

### §40.7 HANDOFF migration disipline (Stages 32-41)

**Pulse design system intact** (Stage 34 §38.114 kararı):
- HANDOFF Instrument Serif italic font yükleme YASAK
- BZ tokens object Buaze'ye taşıma YASAK (Tailwind v4 `@theme` block
  + inline hex kanonik)
- AP_T translation map + apt() helper Buaze'ye taşıma YASAK
  (`lib/translations.ts` intact)
- Showcase fonksiyonları (BZ tokens dependent) production'a taşıma YASAK

**Compliance variation** (Stage 49-91 zinciri 22+ iterasyon stable):
- HANDOFF prototip fake-data 4 kategori SKIP intact:
  1. PhoneFrame device chrome (prototip-only)
  2. Hardcoded owner name (jenerik "İşletme yönetimi")
  3. Recovery actions (callback + voucher — backend yok)
  4. Loyalty card (backend yok)
- Fake metric/testimonial (12.482 işletme, "Mehmet K. 5★") YASAK —
  compliance-safe variation (Buaze cohort framing veya generic platform
  event)

### §40.8 Audit + scope disipline

**Audit metodu** (§38.39 + §38.69 + §38.161):
1. Lokal baseline (tsc + lint + test) — yeşilse "yüzeysel temiz"
2. 3 paralel Explore agent — paralel çağır, sonuçları triage
3. Her agent finding'ini manuel verify — false positive yaygın
4. Kategorize: CRITICAL / HIGH / MEDIUM / LOW / FALSE POSITIVE
5. Tek "audit fix bundle" PR'ı — multiple PR yerine tek narrative
6. CLAUDE.md güncellemesi son adım — §38'e yeni alt-section

**Scope kontrolü**:
- AskUserQuestion 2-4 kritik karar netleştir
- "Mega PR" talebi tehlikeli (Stage 73 §38.153 örneği — 700+ callsite
  tek session'da regression test edilemez)
- Kademeli migrate (PR0 base + PR1-5 callsite + PR6 cleanup) tercih

### §40.9 Cleanup Log disipline (§34)

**0 callsite component sil**:
- `grep -rln "ComponentName"` + manuel verify (statik + dynamic import +
  string-action araması)
- **`src/` + `tests/` İKİSİNİ DE grep'le** (§38.232 dersi) — bir test
  dosyası component'in/helper'ın tek kalan importer'ı olabilir; sadece
  `src/`'e bakmak `npm test`'i import-error ile kırar. Component'in yan
  export'larını (helper fn + data type) da tara, sadece component adını değil.
- Convention dosyalarını skip (Next.js framework auto-load)
- Barrel (`index.ts`) export satırlarını da temizle (file sil + export sil)
- CLAUDE.md çapraz kontrol (§17, §18, §34.1 hazırda listesi)
- Build doğrulama post-delete (lokal node_modules yoksa CI Validate'e bırak)

**Geri eklemek için**: kullanıcı **açık talep** etmeli (§7 scope
disiplini). git history `git log --all --diff-filter=D --name-only --
'*FileName*'` ile silme kararının gerekçesi okunur.

### §40.10 Skeleton / loading.tsx disipline (kanonik)

Premium SaaS hissi için skeleton loading **gerçek sayfanın strüktürel
klonu** olmalıdır — wrapper, grid, gap, kart chrome, satır yüksekliği
birebir; sadece görsel içerik shimmer ile değişir. Aksi halde Cumulative
Layout Shift (CLS) Core Web Vitals'i bozar ve "zıplama" hissi premium
algıyı düşürür.

**Drift kuralı (Maintenance)**: Yeni `page.tsx` yazarken veya mevcut
sayfanın wrapper'ını (`max-w-*`, `px-*`, `py-*`, `space-y-*`, grid
template, gap) değiştirirken **aynı segment'in `loading.tsx`'i de
güncellenmek zorunda**. Bu zorunlu — drift olursa loading→loaded geçişte
CLS sıçraması oluşur. Pre-merge code review checklist:

- [ ] `page.tsx` wrapper class'ı değişti mi? → `loading.tsx` aynı class'a güncelle.
- [ ] Yeni section eklendi mi? → loading skeleton'a structural placeholder ekle.
- [ ] Section silindi mi (örn. KPI strip §38.56)? → loading'den de sil.
- [ ] Grid template (`grid-cols-[...]`) değişti mi? → loading'de aynı template.

**Çift skeleton anti-pattern**:

Eğer parent server-component (`page.tsx`) içinde `loading.tsx` varsa VE
sayfa içindeki client component kendi `useState(true)` initial loading
state'i ile **ikinci kez** skeleton render ediyorsa → çift skeleton flash:

1. İlk: Next.js segment `loading.tsx` görünür (server fetch sırasında)
2. İkinci: Page mount olur → client component mount olur → `loading=true` skeleton görünür
3. Üçüncü: `useEffect` fetch tamamlanır → gerçek içerik

Çözüm — **server hydration pattern**:

```ts
// Parent server-component (page.tsx):
const initialData = await prisma.X.findUnique({ ... });
return <ChildComponent initialData={initialData} />;

// Child client component:
interface Props {
  initialData?: DataType;
}
const [data, setData] = useState(initialData ?? null);
const [loading, setLoading] = useState(initialData === undefined);
useEffect(() => {
  if (initialData === undefined) load();  // ← sadece SSR data yoksa fetch
}, []);
```

Mevcut canonical örnekler:
- `AdminOverviewWidgets` — parent `members` + `attention` prop'larıyla
  server-data geçirir; component `useState(!hasServerData)` ile skeleton
  atlatır (CLAUDE.md §23.7 Phase 3.3 paterni)
- `ActivationChecklistCard` — `initialResult?: ActivationResult` prop;
  owner `dashboard/page.tsx` `prisma.$transaction` ile activation hesaplar
  ve geçirir
- **Wave 3 (PR #TBD, 2026-05-14)**: 7 list page'i pattern'e geçti — admin
  (blog/members/users/announcements) + owner (account/qr/restaurants/[id]).
  Her birinde `page.tsx` server component oldu (auth + `prisma.findMany`),
  `XClient.tsx` rename + `initialData?: T[]` prop kabul eder. `skipFirstFetchRef`
  ile mount'taki ilk useEffect SSR data'yı atlar; subsequent filter/refresh
  fetch'leri client-side intact.
- **Wave 4 (PR #TBD, 2026-05-14)**: 1 detail page eklendi —
  `dashboard/restaurants/[id]/settings`. `RestaurantSettingsClient.tsx` rename
  + `initialRestaurant?: RestaurantPayload | null` prop. Server `page.tsx`
  cookies + verifyJwt + `prisma.restaurant.findFirst({ where: { id, userId },
  select: { ...50 fields } })`. Wave 3 not-found → `null` paterninden sapma:
  bu PR `undefined` kullanır → team_member fallback senaryolarında client-fetch
  çalışır (settings page security/danger section'ları team_member erişimi
  için kritik). `if (loading) return null` clean-slate (eski "Yükleniyor…"
  spinner kaldırıldı).
- **Wave 5 (PR #TBD, 2026-05-14) — STRUCTURAL SKELETON REINTRODUCTION**:
  PR #664 "clean slate" kararı reverse edildi — owner + admin panel'in tüm
  segment'lerine `loading.tsx` structural skeleton dosyaları eklendi (29 owner +
  47 admin = 76 dosya). Sebep: kullanıcı YouTube/Vercel/Linear tarzı "önce
  gri placeholder kutular → sonra real content" davranışını istedi. Server
  hydration (Wave 3+4) instant content veriyordu ama page-to-page navigation
  sırasında server fetch window'unda blank kalıyordu — bu skeleton'lar o
  window'u doldurur. Çift skeleton riski yok çünkü server-hydrated client
  component'ler `skipFirstFetchRef` ile mount-fetch atlar (content anında
  geldiğinde skeleton görünmez bile). Skip edilenler: 3 owner redirect
  (`profile`, `notifications`, `integrations` — sadece `redirect()` çağırır)
  + 4 admin auth/special (`admin/page.tsx` login, `forgot-password`,
  `reset-password`, `trial-expired`). **Shared primitive**: yeni
  `src/components/ui/skeletons/PageSkeleton.tsx` — 9 export (`SkBox`,
  `SkPageHeader`, `SkPageShell`, `SkStatGrid`, `SkCard`, `SkTable`,
  `SkCardGrid`, `SkForm`, `SkTabStrip`). Flat `bg-[#EDEDED]` (Pulse n200),
  **animation YOK** (kullanıcı tercihi "düz gri placeholder"). Tailwind v4
  dinamik class problem'i için `SHELL_MAX_CLASS` + `STAT_GRID_COLS` +
  `TABLE_COLS_CLASS` static map'leri (literal class names compile-time
  visible). Her loading.tsx ortalama 25-40 satır, tek-source-of-truth
  primitive'leri kompoze eder. Drift kuralı (§40.10 mevcut): page wrapper
  class değişirse loading.tsx'i de güncelle. Backend dokunulmadı.

**searchParams-aware hydration** (list page'lerde filter deeplink): Server
component `searchParams: Promise<Record<string, string>>` alır,
`parseListMembersParams` / `buildMembersWhere` gibi shared helper'larla
prisma query'sini filter-aware yapar. Deeplink (örn. `?status=passive`)
ilk paint'te doğru data ile gelir, skeleton flash yok. Client tarafında
useUrlFilter URL'i source of truth tutar; sonraki filter değişiminde
fetchMembers client-side çalışır.

**Cross-token hydration scope**: Owner panel sayfaları (`dashboard/**`)
hem `user_token` (workspace owner) hem `admin_token` (admin impersonation)
ile erişilebilir. Server-side hydration **sadece `user_token && !adminToken`**
durumunda yapılır — admin sessions client-fetch path'ini kullanır (admin
actor scope'unun mevcut /api gate'leriyle yönetilmesi için, leak önleyici).

**Yapma**:
- Yeni `useState(true)` initial loading state'i olan client component'i
  parent server-data hydration olmadan loading.tsx olan bir sayfaya
  mount etmek (otomatik çift skeleton).
- "Sadece loading.tsx koy, client component kendi skeleton'ını da göstersin
  zaten yüklenir" — kullanıcı 2 adım skeleton görür, premium hissi
  bozulur.
- `loading.tsx`'i wrapper'ı page.tsx'ten kopyalamadan yazmak — drift
  başlangıcı.

**Yap**:
- Yeni client component fetch'i için `initialData` prop pattern'i
- Yeni `loading.tsx` yazarken bire-bir page.tsx wrapper'ı klonla
- 3+ wrapper class değişince hemen loading.tsx'i de güncelle
- Eksik `loading.tsx` olan segment'lerin root fallback'leri (`admin/loading.tsx`,
  `dashboard/loading.tsx`) en yaygın değerleri (1200, space-y-4) kullanır;
  outlier sayfa (max-w-1280/1100) için kendi loading.tsx'ini yaz.

**Vercel preview deploy disable**: `vercel.json`'a `"git": {
"deploymentEnabled": { "main": true } }` eklenir — sadece main branch
production deploy alır. PR'lar otomatik preview deploy yapmaz; main'e
merge olunca tek production deploy tetiklenir. Maliyet + gereksiz build
sayısı + Sentry release noise azalır. Operatör spesifik branch için
preview gerekirse Vercel dashboard'dan manuel "Deploy" tetikleyebilir.

### §40.11 Segment-scoped CSS extraction (kanonik, Stage 107 §38.187)

`src/app/globals.css` her marketing + admin + owner + public sayfada
yüklenir (root layout `import './globals.css'`). Tek bir route family'sinde
kullanılan büyük CSS bloğu (≥100 satır) global bundle'a girince marketing
surface'leri o chrome'u hiç kullanmasa bile cold load'da indirir.

**Kanonik pattern** — segment-level layout + co-located CSS:

```ts
// src/app/<segment>/layout.tsx (4 satır):
import './<segment>.css';
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
```

```css
/* src/app/<segment>/<segment>.css */
.bz-<segment>-* { ... }
@keyframes <segment>* { ... }
```

Next.js App Router CSS'i o segment + children'ında **otomatik inject eder**.
Diğer route'lar bu CSS'i indirmez (build'de ayrı chunk olur).

**Mevcut canonical örnek** (Stage 107 §38.187):
- `src/app/s/[slug]/survey.css` (173 satır, 8 selector + 6 keyframe + reduced-motion)
- `src/app/s/[slug]/layout.tsx` (4 satır passthrough + import)
- globals.css'ten 163 satır taşındı, marketing 67 sayfası ~1.2 KB gzip indirmiyor

**Eşik kuralı** (CLAUDE.md §7 abstraction kaçınma + §40.10 wave disipline):
- ≥100 satır + sadece tek route family'sinde kullanılan CSS → segment-scoped extract
- <100 satır veya 2+ route family'sinde kullanılan CSS → globals.css kalır
- Tailwind utility class'ları ASLA segment-scoped CSS'te yazılmaz (Tailwind v4 JIT
  global content scanner bekler — segment-scoped sheet utility yazarsan o utility
  marketing'de kullanılınca compile edilmez)

**Yapma**:
- Yeni route eklerken büyük CSS bloğunu globals.css'e default ekleme — önce
  "tek family'de mi kullanılacak" sor, evet ise segment-scoped başla
- Segment-scoped CSS dosyasında Tailwind `@apply` veya utility class tanımı
  (Tailwind global content scanner'a güveniyor)
- Layout dosyasını full RootLayout pattern'iyle yazma — sadece import + children
  passthrough yeter (children'a inherit eder)

**Yap**:
- Yeni segment-scoped CSS eklerken header comment'inde "extracted from
  globals.css §X.Y rationale" notu (drift'i önler — gelecek session
  global'a geri taşımak isterse rationale görsün)
- PublicXxxView component'i kullanan tüm class isimlerini segment-scoped
  CSS'te doğrula (grep selector + verify) — silmeden önce
- Reduced-motion blanket'lar segment-scoped CSS'te de korunur (animation +
  inline `[style*="..."]` selectors ikisi de)

---

## §41 — Future Session Note-Taking Disipline (kanonik)

Bu §, yeni session'ların CLAUDE.md'yi nasıl güncelleyeceğini tanımlar. §38 ve §40 örneklerinden çıkarılan kalıcı not-tutma kuralları.

### §41.1 Closure log: ne zaman, nereye, nasıl

**Yaz**:
- Yeni `## §X` kanonik bölüm (disipline kuralı, runtime davranışı değiştiren karar)
- Mevcut `## §X` bölümüne kısa update (yeni alt-pattern, hazırda korunan ek liste vb.)

**Yazma**:
- Stage-by-stage detaylı PR log'u (§38'in 167 closure log paterni **artık tekrarlanmıyor** — git log + PR description kaynak)
- "Bonus" / "by the way" notlar (varsa `mcp__ccd_session__spawn_task` ile flag'le)
- Bug fix tek satırlık açıklama (commit message kaynak)
- Test sonucu / lint output (CI workflow + git log kaynak)

### §41.2 Closure log template (yeni major karar için)

```markdown
### §X.Y — YYYY-MM-DD <başlık 1 satır>

<2-3 cümle "neden bu karar verildi" özet — runtime/güvenlik/UX etkisi>

**Disipline**:
- <Yapma 1>: <gerekçe>
- <Yapma 2>: <gerekçe>
- <Yap 1>: <pattern + ref>

**Etki**: <hangi dosyalar/route'lar/component'ler etkilendi — kısa>

**Ref**: PR #XXX | git log --grep="<keyword>"
```

200 kelimeyi geçmemeli. Detay PR'da; CLAUDE.md disipline + audit trail.

### §41.3 Compaction sinyalleri

CLAUDE.md > 5000 satıra yaklaşırsa, compaction zamanı. Sinyaller:

1. **Aynı pattern 3+ §'de tekrar** → kanonik §'ye taşı, diğerleri cross-ref olsun (`→ §X.Y`)
2. **Stage-by-stage detay 50+ satır** → §38 paterniyle compact timeline'a indir, detay git log'a teslim
3. **"Bonus" / "out-of-scope" liste 30+ satır** → §38.A master backlog'a konsolide
4. **Code example 20+ satır** → minimum pattern (5-10 satır) + git ref
5. **Tarihsel rationale 100+ satır** → "kanonik karar" özetine indir + git ref

### §41.4 Hangi disipline kuralları kanonik §-lere taşınmalı

Yeni session bir kural belirlediyse, hangi §'ye gider:

| Konu | Kanonik § |
|---|---|
| Scope/quality genel | §7 |
| Brand / Pulse design | §11 |
| Menu sistemleri | §12 |
| Menu analytics | §13 |
| Vercel/build | §14 |
| Mail system | §21 |
| Pulse panel | §23 |
| Mobil uyum | §25 |
| Sentry | §26 |
| React Query / Radix | §27 |
| Validation Zod | §28 |
| Dep policy | §30 |
| Speed Insights | §31 |
| Testing | §32 |
| Scripts | §33 |
| Cleanup history + method | §34 |
| SEO discovery | §35 |
| Security boundaries | §37 |
| Session history (compact timeline) | §38 |
| Auto-merge / chat logging | §39 |
| Cross-stage patterns | §40 |
| Note-taking disiplini (bu §) | §41 |
| Panel teması (Geist + shadcn yoğunluğu), işletme/franchise geçişi ve yönetimi | §49 |
| three.js dekoratif sahneler | §50 |
| Pazarlama sitesi içerik doğruluğu ve sayfa düzenleri | §51 |
| Pazarlama stratejisi ve üyelik dönüşümü (huni, kanallar, ölçüm) | `docs/marketing/STRATEGY.md` + §51 |
| Google İşletme Profili sayfası, sağlık skoru, AI sağlık analizi | §5.1.3 |
| Mail görünümü (minimal kalıp, kart, alt bilgi, etiket, düğme) | §21.40 |
| Paketler ve fiyatlar (Standart, Premium, Franchise), ücretsiz kullanım, modüllerin durumu | §15.2 |
| Onboarding sihirbazı, ilk QR e-postası, ilk hafta hatırlatması | §19.5.1 |
| Ücretsiz Google profil analizi (hesapsız araç, herkese açık Places uçları) | §5.1.2 |
| Kök düzenler, `<html lang>`, global 404 | §52 |
| Google Business Profile kiracı kilidi, token, yorum widget'ı | §53 |
| Google yorum yanıt kutusu, tam senkron, toplu yanıt kuyruğu, yanıt ayarları, otomatik yanıt | §54 |
| Veritabanı barındırma, yedek / geri yükleme, bakım modu, canlı akış (SSE), dosya deposu, Supabase'e geri dönüş | §55 |
| Panel hızı: Server-Timing, Coolify Redis, prefetch, Google Yorumları sunucu verisi, önbellekler | §56 |
| Özellik analizi: kullanım verisi, menü yapısı, gizlenen araçlar, kaldırılan pazarlama sayfaları | §57 |
| Panel metrikleri: puan / yönlendirme / geri bildirim, yanıt süresi, sağlık skoru yanıt oranı, ortak grafik, ⓘ tanımları | §58 |
| Alt işleyiciler / barındırma / AI sağlayıcısı tek liste, yasal metin yer tutucuları | §59 |
| Sadakat kartı (damga / puan), kasa ekranı, müşteri kartı sayfaları | §60 |
| Buaze müşteri hesabı ve cüzdanı (/hesap), işletmenin müşteri paneli (/l portalı), sadakat sözleşmeleri, NFC | §61 |
| Pazarlama sitesi tasarımı (rt- blokları, görsel seti, şablonlar, yasaklar) | §62 |
| Panel tasarımı ("Pano": pn-* tokenları, Plus Jakarta Sans, tek sol menü, sayfa başlığı, sakin seçiciler, arama paleti, sihirbaz kiti, koruma testi, skill) | §63 |
| Panel ve müşteri sayfalarının renk paleti (siyah + Pulse lime, kontrast kuralı, müşteri renkleri; mor ve Fintora yeşili geri alındı) | §64 |
| Herkese açık menü tasarımları (tasarım kataloğu, yeni tasarım ekleme, Mavi) | §12.2 |
| Next 15.5'in içinde gelen React'teki hatalar (kaybolan dokunuş, #418) ve derleme zamanı düzeltmesi | §65 |
| QR noktası raporu, panel telefon bildirimleri (Web Push), masa kartı / çıkartma / Wi-Fi baskı kiti, yakındaki işletmeler karşılaştırması | §66 |
| Fotoğraftan menü (menü fotoğrafı / PDF okuma, kurulum ve yapıştırma akışına bağlantı) | §12.1 "Fotoğraftan menü" |
| Mesai takibi (personel giriş çıkış, sabit kapı kodu + konum, NFC, tablet, haftalık rapor, "üyelik modülü" kuralı) | §68 |
| Personel paneli (/personel), personel tanımlama: davet, QR kod, şifre; izin ve saat düzeltme istekleri | §69 |
| Arama ve cevap motorları: llms-full, Markdown kopyaları, sözlük, sayfa tarihleri, paylaşım görselleri, başlık/açıklama sınırları (SEO + GEO + AEO) | §67 |

Yeni konu ortaya çıkarsa yeni `## §X` ekle; ama önce `grep -n "^## " CLAUDE.md` ile mevcut §-lere baktıktan sonra (overlap riski).

### §41.5 Audit cadence

3-6 ayda bir veya CLAUDE.md > 5000 satıra çıkınca §41.3 sinyalleri sweep'i yapılır:

1. **Inventory** — 3 paralel Explore agent (dead code + dead .md + CLAUDE.md compaction candidates)
2. **Plan** — kullanıcıya AskUserQuestion ile kritik kararlar (silinecek mi compact mı, hangi §'ye konsolide)
3. **Execute** — tek PR (kod sil + doc sil + CLAUDE.md compact + yeni disipline)
4. **Verify** — tsc + lint + build + git diff stat (line balance)
5. **Auto-merge** — §39 paterni

Tarihsel referans: 2026-05-12 ilk büyük sweep (PR #605, 25.7K→5.3K satır), 2026-05-12 ikinci sweep (bu PR, 5.3K→~4.6K satır + 5 dead file).

### §41.6 Yapma / Yap

**Yapma**:
- "Belki yararlı olur" §'si ekleme — kullanıcı open talep etmedikçe abstraction
- Stage-by-stage closure log paterni geri getirme — §38 compact timeline kanonik
- Aynı pattern'i 4. §'de tekrar etme — 3+ tekrar = kanonik §'ye taşı + cross-ref
- Code example'da full implementation göstermek — pattern göster (5-10 satır + ellipsis)
- "Geçmişte yaptığımız X" anlatma — git log kaynak

**Yap**:
- Yeni major karar → §41.2 template ile closure log
- Yeni disipline → §41.4 tablosundaki uygun kanonik §'ye taşı
- CLAUDE.md > 5000 satır → §41.3 sinyalleri sweep
- PR sonrası auto-merge (§39 + `feedback_auto_merge_after_ci`)
- Response sonunda 2-section change summary (`feedback_response_format`)

---

## §42 — Panel Layout Chrome (canonical, 2026-05)

> **Güncel (§63):** masaüstünde tek sol menü (`PanelRail`, 256 px açık / 76 px daraltılmış, 1440 px altında varsayılan daraltılmış); üst satır (`PanelTopNav`) yalnız menü daraltılınca görünür. Telefon ve tablette üst bar, alt menü (`pn-dock`) ve ondan açılan menü penceresi (`pn-menu`, `PanelMobileNav`). Aşağıdaki sidebar ve bottom-nav maddeleri tarihseldir; kaydırma sütunu kuralları (§42.5.1) aynen geçerli.

Owner + admin panel sayfalarında **tek tip** layout sistemi. Drift'i
tetikleyici şeyler (admin shell double-wrap, eksik scrollbar gutter, 5
ayrı max-width değeri, padding outlier'ları) Stage closure'da kapatıldı.
Yeni panel sayfası eklerken bu §'ye göre yaz.

### §42.1 Shell chrome (sadece chrome, içerik wrap'leme)

**Owner shell** `src/components/dashboard/UserDashboardShell.tsx` ve
**admin shell** `src/app/admin/layout.tsx` SADECE chrome render eder:
sidebar + topbar + TrialBanner + AnnouncementBanner + drawer + bottom
nav. **`<main>` içine başka `mx-auto max-w-*` wrapper KOYMA**. Children
kendi wrapper'ını uygular.

Tarihsel hata (Stage closure'da kapatıldı): admin shell `<div
className="max-w-7xl mx-auto w-full pt-2 sm:pt-6">` ile çocukları
sarıyordu. Sonuç:
- `max-w-[1400px]` page'leri 1280px (max-w-7xl) sınırına takılıyordu
- `mx-auto` page wrapper'ı `mx-auto` parent içinde double-centered olup
  sidebar genişliği ile content edge'i drift yaratıyordu
- `pt-2 sm:pt-6` her sayfaya ekstra üst padding ekliyordu (page'in kendi
  `py-6 lg:py-8` üstüne)

Owner shell hiç double-wrap kullanmıyordu (zaten doğru pattern). Admin
artık owner ile parity.

**`[&>*]:w-full` (kanonik, 2026-10)**: her iki panelin `<main>`'i flex-column.
Flex-column içindeki `mx-auto max-w-[N]` bir çocuk **içeriği kadar daralır**
(auto margin + flex item = shrink-to-fit) → sayfalar dar görünür, wizard
adımlar arasında yana kayar. Bu yüzden owner shell main column'u ve admin
`<main>` className'i `[&>*]:w-full` taşır: doğrudan çocuklar tam genişlik
alır, `max-w-[N]` yine üst sınırı koyar. Bu sınıfı **kaldırma**; yeni bir
shell/nested layout eklerken aynısını uygula.

### §42.2 Sidebar (her iki panel parity)

| Değer | Owner | Admin |
|---|---|---|
| Desktop expanded | `w-[248px]` | `w-[248px]` |
| Desktop collapsed | `w-[68px]` | `w-[68px]` |
| Mobile drawer | `w-[280px] max-w-[85vw]` | `w-[280px] max-w-[85vw]` |
| Transition | `transition-all duration-300` | `transition-all duration-300` |
| Sticky | `lg:flex` + `h-full` (flex parent) | `lg:flex` + flex parent |

**Yapma:** Sidebar width'ini değiştirme — Pulse §11 + Phase 11.10
canonical. Sidebar collapse toggle button `z-50`, sidebar kendisi flex
parent içinde — `position: fixed` veya `position: absolute` KULLANMA.

### §42.3 Page wrapper canonical (3 max-width — Modern SaaS, Stage 132 §38.212)

```tsx
<div className="mx-auto max-w-[1440px] px-4 sm:px-7 py-6 lg:py-8 space-y-5">
  {/* page content */}
</div>
```

**Max-width seçimi** (Linear / Stripe / Vercel pattern):

| Token | Kullanım | Örnek |
|---|---|---|
| `max-w-[1280px]` | Settings / forms / profile / billing — narrow content | `/admin/profile`, `/admin/site-settings`, `/dashboard/account` |
| `max-w-[1440px]` | **DEFAULT** — most pages (dashboard, list, detail) | `/admin/dashboard`, `/admin/restaurants`, `/admin/qr` |
| `max-w-[1600px]` | Data-dense tables (8+ kolon) + DnD builders | `/admin/audits/stats`, `/dashboard/restaurants/[id]/menu` (DnD) |
| full-bleed (max-w yok) | İki panelli yorum gelen kutusu (liste + detay paneli tam yükseklik, panel genişliğini doldurur) | `/dashboard/feedbacks`, `/admin/reviews` only (§38.242) |
| `max-w-[640px]` | Error states (intentionally narrow centered) | `/dashboard/menu/error.tsx`, segment `error.tsx` files |
| `max-w-[920px]` | SurveyWizardClient (intentional focused single-flow wizard) | `/[locale]/s/[slug]` only |

**Yasak** (deprecated values, Stage 132 sweep):
- `max-w-[980px]` / `max-w-[1100px]` → kullanma, `1280px` tercih
- `max-w-[1200px]` → kullanma, `1440px` tercih (modern SaaS default)
- `max-w-[1400px]` → kullanma, `1600px` tercih (data-dense)
- Tailwind `max-w-{7xl|6xl|5xl|4xl}` alias'ları → kullanma, arbitrary pixel value tercih

### §42.4 Padding canonical (tek pattern)

```
px-4 sm:px-7 py-6 lg:py-8
```

- **Mobile** (`<640px`): 16px horizontal · 24px vertical
- **Tablet+** (`sm:` ≥640px): 28px horizontal
- **Desktop** (`lg:` ≥1024px): 32px vertical

**Yasak** (drift kaynakları):
- `px-5` (mobile) → her zaman `px-4`
- `sm:px-8` → her zaman `sm:px-7`
- `py-12` → her zaman `py-6 lg:py-8` (sayfa wrapper'ı)
- `py-8 lg:py-12` → her zaman `py-6 lg:py-8` (owner home Stage closure'da
  düzeltildi)
- `lg:py-12` / `lg:py-16` → SADECE error state (`max-w-[640px]` wrapper)

**Space-y serbestlik**: `space-y-4` (compact) / `space-y-5` (default) /
`space-y-6` (breath) seçilebilir — içerik yoğunluğuna göre. Tek değer
zorlanmaz (Stage closure'da explicit kabul).

### §42.5 Globals.css (root scroll behavior)

```css
html { scrollbar-gutter: stable; }       /* §42.5 — initial-load shift fix */
body { min-height: 100dvh; overflow-x: hidden; ... }
```

- `scrollbar-gutter: stable` — scrollbar lane'i rezerve eder, content
  fetch sırasında scrollbar görünüp viewport width'ini ~15px daraltma
  bug'ını eliminate eder. **Pure CSS, zero JS, 1 satır**. Initial-load
  CLS=0 kazanımı. Mobile (touch overlay scrollbar) etkilenmez.
- `body { min-height: 100dvh }` — mobile address bar handling (`100vh`
  yerine `100dvh`). Root layout `min-h-dvh`, locale layout `min-h-dvh`,
  owner shell `min-h-dvh` — hepsi parity.
- `body { overflow-x: hidden }` — global horizontal scroll önleyici,
  table overflow `overflow-x-auto` wrapper içinde scoped (Phase 11.14
  pattern).

**Yapma:**
- `min-h-screen` (Tailwind) kullanma — `min-h-dvh` tercih (mobile-safe).
- `scrollbar-gutter` overrides ekleme — html selector tek source.
- `overflow-x: auto` body'ye ekleme (table'lar scoped wrapper kullanır).

### §42.5.1 Panel scroll container — yatay scroll yasak (kanonik, 2026-06)

`html { scrollbar-gutter: stable }` (§42.5) yalnız **document** scroll'ünü
korur. Ama `lg`'de panel document scroll **etmez** — owner shell + admin
layout outer `lg:h-screen lg:overflow-hidden`, asıl vertical scroll
**panel-içi scroll container**'dadır (owner shell: main column; admin
layout: `<main>`). Bu container'lar üzerinde scrollbar-gutter yok +
`overflow-y-auto` tek başına CSS'e `overflow-x: auto` **compute** ettirir
(bir kutu bir eksende `visible` + diğerinde scrollable olamaz; `visible` →
`auto`). Sonuç: panel **yatay scroll edilebilir** hâle gelir.

**Bug zinciri (kullanıcı raporu "panel kayması"):** uzun içerik → container
dikey scrollbar → clientWidth ~15px daralır → sticky topbar (owner) veya
geniş tablo/chart (admin) container'ı yatay taşırır → trackpad'de tek bir
kazara iki-parmak yatay swipe (Mac'te çok kolay) container'ı sağa
kaydırır → **topbar + sayfa içeriği birlikte sola kayar, sidebar'ın
altına girer** (h1.left 276 → negatif). Headless repro ile kanıtlandı:
eski `overflow-x: auto` + wheel deltaX=300 → `h1.left=-24` (sidebar
altında); `overflow-x: hidden` ile → `scrollLeft=0`, `h1.left=276` (sabit).

**Kanonik fix — panel scroll container'ları:**
```
lg:overflow-y-auto lg:overflow-x-hidden lg:[scrollbar-gutter:stable]
```
- `lg:overflow-x-hidden` — `overflow-y-auto`'nun `overflow-x: auto`
  compute etmesini engeller; kullanıcı yatay scroll **edemez** (wheel/
  trackpad/scrollbar). Taşan içerik sağda **clip** edilir, panel kaymaz.
- `lg:[scrollbar-gutter:stable]` — dikey scrollbar lane'ini önden rezerve
  eder; scrollbar görününce clientWidth **jump etmez** → topbar overflow
  tetiği ortadan kalkar (§42.5 mantığı, ama gerçek scroll container'a
  uygulanmış).

Uygulanan yerler: `UserDashboardShell.tsx` main column +
`admin/layout.tsx` `<main>` (eski `lg:overflow-auto` = iki-eksen scroll).

**Güvenli — geniş tablolar:** Wide tablolar (`min-w-[1080px]` vb.) kendi
`overflow-x-auto` wrapper'larında scroll eder (§23.6); bunlar ayrı scroll
container, shell'in `overflow-x-hidden`'ından **etkilenmez** (içlerinde
scroll, main'e taşmaz). Yeni geniş tablo eklerken `overflow-x-auto`
wrapper **zorunlu** — aksi halde shell clip'i kolonları gizler (scroll
imkânı kalmaz).

**Yapma:**
- Panel scroll container'ında `lg:overflow-auto` veya tek `lg:overflow-y-auto`
  bırakma — yatay scroll/kayma riski. Her zaman `lg:overflow-x-hidden`
  birlikte.
- Geniş içeriği (tablo/chart, min-w-[Npx]) `overflow-x-auto` wrapper'sız
  bırakma — shell clip'i sağı keser.

**Yap:**
- Yeni panel scroll container (yeni shell/nested layout) eklerken kanonik
  3-class kombinasyonunu kullan.
- Chart'ları `overflow-x-auto no-scrollbar` wrapper'da render et (mevcut
  `VolumeChart` paterni).

### §42.6 Mobile breakpoint behavior

| Element | < `lg` (1024px) | `lg:` desktop |
|---|---|---|
| Sidebar | hidden, hamburger drawer | `lg:flex` visible |
| Bottom nav | floating pill `fixed bottom-3 z-40` | `lg:hidden` |
| Topbar | sticky `z-40` | sticky `z-30` |
| Trial banner | within scrollable main | within scrollable main |
| Content `<main>` pb | `pb-[calc(96px+env(safe-area-inset-bottom,0px))]` (clear bottom nav) | `lg:pb-0` |

Mobile breakpoint asimetrisi yok — hem owner hem admin aynı kuralları
kullanır.

### §42.7 Yeni panel sayfası checklist (kanonik)

1. **Wrapper**: `mx-auto max-w-[1280|1440|1600] px-4 sm:px-7 py-6 lg:py-8 space-y-{4|5|6}` (§42.3 modern SaaS tier, Stage 132)
2. **Header**: `<PageHeader eyebrow="..." title="..." description="..." actions={...} />` (§23.3 primitive)
3. **Loading**: aynı segment'te `loading.tsx` — wrapper class'ı page.tsx
   ile birebir clone (CLS=0, §40.10 disipline)
4. **Error**: aynı segment'te `error.tsx` — `<ErrorState onRetry>` veya
   `max-w-[640px] px-4 sm:px-7 py-12 lg:py-16` wrapper (intentionally
   narrow)
5. **Table'lar**: `<div className="hidden overflow-x-auto lg:block">`
   wrapper + `<div className="lg:hidden">` card-list fallback
   (§23.6 + Phase 11.14)
6. **Bulk actions**: floating bottom toolbar (Phase 11.12 + 11.19
   pattern, §23.3.1)
7. **Form input + select + menu + switch**: §23.3 kanonik primitive'ler
   (PulseSelect / PulseMenu / APSwitch — native `<select>` veya
   `<Toggle>` YASAK)

### §42.8 Yapma / Yap (özet)

**Yapma**:
- Admin shell veya owner shell'e içerik wrapping ekleme — chrome only
- Page wrapper'da deprecated max-width (1100/1200/1400/980) veya padding
  outlier (`px-5`, `py-12`, `sm:px-8`) yazma — §42.3 + §42.4 enforce
- `min-h-screen` Tailwind utility kullanma — `min-h-dvh` tercih
- Sidebar width'i değiştirme veya `position: fixed` yapma
- `body { overflow-x: auto }` veya `overflow: scroll` ekleme

**Yap**:
- Yeni page eklerken §42.7 checklist'i takip et (1280/1440/1600 tier)
- Max-width pattern'i değiştirirken aynı PR'da
  `loading.tsx`'i de güncelle (CLS=0)
- AnnouncementBanner / TrialBanner shell tarafından mount edilir,
  page tarafında mount etme (duplicate)
- Yeni shell yapısı ekleyen Phase'lerde `lg:overflow-hidden` + inner
  `lg:overflow-y-auto` pattern intact tutulmalı (sidebar fixed, main
  scrolls)

---

## §43 — Reputation Operating System Suite (kanonik, 2026-05)

Buaze'nin "Reputation OS" pozisyonunu somut feature setine bağlayan
4 katmanlı sistem.

### §43.1 Mimari (4 katman)

1. **Auto-draft sistemi** — Hem Buaze (internal) feedback hem Google
   Business Profile reviews için arka planda AI yanıt taslağı.
2. **Health snapshot history** — Baseline (Google connect anında) +
   aylık snapshot + "Buaze öncesi vs şimdi" delta.
3. **Monthly health report email** — Her ayın 1'i 10:00 UTC, owner'a
   Pulse template ile sağlık skoru + öneriler.
4. **Profile recommendations + UI** — Deterministik kurallar (Vision
   API yok), öncelik sıralı 5 öneri kart'ı.

### §43.2 Schema (yeni 2 tablo + 1 enum extension)

- **`GoogleReviewAiDraft`** (`google_review_ai_drafts`):
  `restaurantId` + `reviewName` `@@unique`; `body/tone/source/commentHash/generatedAt/latencyMs`; cascade on Restaurant delete.
- **`RestaurantHealthSnapshot`** (`restaurant_health_snapshots`):
  `kind: 'baseline' | 'monthly'`, Google + Feedback metric'leri, computed `healthScore`, `[restaurantId, kind, capturedAt] @@unique`.
- **`LifecycleEmailType`** union'a `'monthly_health_report'` eklendi.

Migration: `prisma/migrations/20260518000000_reputation_os_suite`.
Tüm field'lar nullable + default'lu (CLAUDE.md §21.18).

### §43.3 Health score formülü (saf fonksiyon)

`src/lib/reputation/health-score.ts:computeHealthScore()`:
- Profile completeness (40%): `profileComplete` 60% + `googleMediaCount` (10+→100, 4+→70, 1+→40, 0→0) 40%
- Responsiveness (30%): feedback reply rate 60% + unanswered Q&A 40%
- Reputation (30%): Google rating × confidence + feedback rating × confidence (weighted by count)
- Composite: `profile×0.4 + responsiveness×0.3 + reputation×0.3`
- Yeni restoranlar 30-40 başlar (room-to-grow). Test edilebilir, DB-agnostic.

### §43.4 Cron schedule (4 yeni cron, vercel.json)

| Path | Schedule | Görev |
|---|---|---|
| `/api/cron/feedback-autodraft` | `0 5 * * *` (günlük) | Son 48h içinde draft'sız Buaze feedback'leri tara (safety net) |
| `/api/cron/google-reviews-autodraft` | `0 6 * * *` (günlük) | Bağlı tüm Google integrations × unreplied reviews → draft |
| `/api/cron/monthly-health-snapshot` | `0 2 1 * *` | Aylık snapshot — 02:00 UTC |
| `/api/cron/monthly-health-report` | `0 10 1 * *` | Aylık rapor maili — 10:00 UTC (snapshot'tan 8 saat sonra) |

Auth: `Bearer ${CRON_SECRET}`. Self-fetch antipattern yok — `run*` shared helper export'lu.
Google reviews auto-draft hard-cap 30 review/restaurant + sequential per-restaurant. 429 → skip cycle.

### §43.5 Baseline hook (OAuth callback)

`POST /api/restaurants/[id]/google/business/locations/select` — owner ilk Google location seçtiğinde fire-and-forget `captureBaselineSnapshot(restaurantId)` çağırır. Idempotent — baseline yalnız bir kez.

### §43.6 Endpoints + UI

- `GET /api/restaurants/[id]/reputation/health` — score + breakdown + recommendations (owner-scoped, 5min cache).
- `GET /api/restaurants/[id]/google/business/reviews` **EXTENDED** — response'a `drafts: Record<reviewName, {body, tone, source, generatedAt}>` eklendi.
- `<ReputationHealthCard>` — Google Reviews sayfasında üstte mount. Score + delta + 3-pillar breakdown + öneri top 4.
- `BusinessPulseAiSettings` (Account → Pulse AI) — yalnız varsayılan ton + "taslak yalnız sen istediğinde" notu (2026-11-28; otomatik taslak anahtarları kaldırıldı, §15).

### §43.7 Mail template

`src/lib/email/templates/monthly-health-report.ts`:
- Dark hero + lime score (Pulse §11), 4-stat grid (Google/Buaze/reply-rate/photos), vs-last-month delta, top 5 recommendations (severity badge), CTA → panel.
- Locale: TR + EN parity. Inline copy (DB-driven override gelecek scope).
- Sender: `sendMonthlyHealthReportEmail`. Idempotency: `LifecycleEmailLog` cooldown 25 gün.

### §43.8 Yapma / Yap

**Yapma**:
- Vision API entegrasyonu (deterministik kurallar mevcut, maliyet + KVKK + hata riski)
- Owner'ın açmadığı bir yoldan Google'a yanıt gönderme — otomatik yanıt yalnız işletmenin kendi ayarıyla (§54 "Otomatik yanıt")
- Cron'da paralel Google API call — quota patlatma
- Baseline'ı OAuth response'una senkron bağlama

**Yap**:
- Yeni metric: `HealthSnapshotInput` + migration + `computeHealthScore` ağırlığı
- Yeni öneri: `getProfileRecommendations()` içine deterministik threshold
- Yeni cron: `vercel.json` + `run*` shared helper + CRON_SECRET guard (§14.1 + §21.13)

---

## §44 — PayNKolay kartla ödeme (kanonik, 2026-11, Stage 176 §38.258)

> Dodo Payments (Stage 140–150) ve önceki Lemon Squeezy tamamen kaldırıldı;
> tek kartlı ödeme sağlayıcısı PayNKolay (Nkolay Ödeme Kuruluşu). Entegrasyon
> laffogato reposundaki PayNKolay altyapısından uyarlandı. Aşağıdaki eski
> §38.217–§38.230 kayıtları tarihseldir.

### §44.1 Akış

1. Owner `/pricing` kartından ya da Hesabım → fatura kartından
   `GET /api/billing/paynkolay/checkout?planId&cycle&locale` açar. Yalnız
   `restaurant_owner` (ekip üyesi / admin → `?payment=owner_only`); hız sınırı
   10/10 dk. Tutar istemciden alınmaz: `paynkolayCheckoutAmounts()` DB'deki
   TL fiyatından (`resolveBillingAmount(plan, cycle, 'TRY')`) hesaplanır.
2. Rota `BillingPayment` (pending) satırı yazar ve PayNKolay barındırılan
   ödeme sayfasına kendini gönderen bir form döner (`${base}/Vpos`,
   `hashDataV2` = SHA-512 base64 `sx|ref|amount|successUrl|failUrl|rnd|customerKey|secret`).
3. PayNKolay `POST /api/billing/paynkolay/return`'a döner. Dönüş gövdesine
   güvenilmez: `confirmPayment()` `/Vpos/Payment/PaymentList` ile (sxList)
   ödemeyi sunucudan sorgular ve `decidePayment()` yalnız aynı
   `CLIENT_REFERENCE_CODE` satırlarına bakar: tutar (ve para birimi, 3D, tek
   taksit) birebir tutan tek SUCCESS satışı `succeeded`, birden çoğu
   `duplicate`, tutmayan `charged_mismatch` (inceleme), sonuçsuz olan
   `not_found|indeterminate` (pending kalır, motor mutabakatı karar verir).
   `settlePaynkolayPayment()` idempotenttir: abonelik satırını `FOR UPDATE`
   kilitler, ödemeyi `status IN ('pending','failed')` koşuluyla sahiplenir
   (`needs_review` asla), aboneliği bir dönem uzatır, `User.plan`'ı günceller,
   `BillingInvoice` (`PNK-YYYYMM-xxxx`) yazar ve plan modüllerini uygular (§5.2).
   303 → `?payment=success|failed|pending|review` (süresi dolmuş owner
   `/pricing?plan=expired&payment=…`'e gider, §44.3).
4. Otomatik yenileme yok (kayıtlı kart / otomatik yenileme altyapısı bayraklar
   arkasında kapalı, §44.3): her ödeme bir ay / bir yıl alır; owner "Süreyi
   uzat" ile öder. Süresi geçen PayNKolay dönemleri `expireLapsedPaynkolayPeriods`
   ile `expired`'a çekilir (`lifecycle-emails` günlük + `billing-renewals` saatlik).

### §44.2 Kurallar

- Yalnız TL (para birimi 949), tutarlar kuruş tam sayı. Pazarlama fiyatı USD
  gösterir (§15.2); kartla ödeme düğmesi TL tutarı yazar. Bir paket ancak
  admin `/admin/plans`'ta `paymentProvider: 'paynkolay'` + TL fiyat girerse
  kartla satılır; aksi halde eski kayıt/iletişim akışı.
- CSP: site `form-action 'self'` checkout rotasına uygulanmaz (`next.config.ts`
  CSP kaynağı `/((?!api/billing/paynkolay/checkout).*)`); Chrome form-action'ı
  3D Secure yönlendirmelerinde de uygular. Checkout HTML'i kendi dar CSP'sini taşır.
- Env (hepsi opsiyonel, `validate-env.js`): `PAYNKOLAY_ENV`, `PAYNKOLAY_SX`,
  `PAYNKOLAY_SX_LIST`, `PAYNKOLAY_MERCHANT_SECRET_KEY`, `PAYNKOLAY_MERCHANT_NO`,
  `PAYNKOLAY_BASE_URL`. `PAYNKOLAY_ENV=live|test` zorunlu, varsayılan host yok:
  live → `https://paynkolay.nkolayislem.com.tr`, test →
  `https://paynkolaytest.nkolayislem.com.tr`; `PAYNKOLAY_BASE_URL` verilirse bu
  host'a birebir eşit olmalı. Eksik/hatalıysa checkout `?payment=unavailable`
  döner; herhangi bir `PAYNKOLAY_*` `PAYNKOLAY_ENV`'siz verilirse build hata verir.
  Fiyat sayfası kart düğmesini gizli değer gerektirmeyen `paynkolayAdvertised()`
  ile gösterir. Gizli değerler yalnız runtime'da (Coolify: "Available at
  Buildtime" kapalı); başlangıç kontrolü `checkBillingRuntime()` (instrumentation).
- Admin `MemberBillingModal` manuel akışı (kurumsal, iade, eski fiyat) korunur;
  `BillingSubscription.source` `'manual' | 'paynkolay'`.
- DB'de eski `subscription_plans.dodo_product_id` kolonu ve `dodo_webhook_events`
  tablosu bırakıldı (şemadan çıkarıldı, DROP yok — deploy sırasında eski
  sürümün kırılmaması için). Ayrı bir temizlik migration'ı ile silinebilir.
- Kart bilgisi Buaze'ye hiç gelmez; log/Sentry'ye yalnız `paymentId` ve
  `userId` yazılır (§37.7). Ham REFERENCE_CODE asla (csTranId gibi
  çalışabilir, D7; `referencecode` `SENSITIVE_KEYS`'te); gerekirse yalnız
  `rf1_` parmak izi.

### §44.3 Kayıtlı kart + otomatik yenileme altyapısı (temel, PR 1; spec `billing-spec-final.md`)

Owner'a görünmez temel katman. Kart saklama, otomatik çekim, hatırlatma ve
onay ekranları sonraki PR'larda gelir; bu katman hiçbir kartı çekmez, owner'a
mail atmaz.

- **Modüller** (`src/lib/billing/`): `flags.ts` (tek okuyucu; bağlama),
  `billing-settings.ts` (singleton: tick lease, breaker, günlük işaretler),
  `vault-crypto.ts` + `sensitive.ts` + `redact.ts` (mühürleme, HMAC kimlikler,
  log/Sentry temizleme), `renewal-policy.ts` (saf: İstanbul takvimi,
  `addPeriod`, deneme takvimi, durum makinesi `canTransition`,
  `evaluateRenewal`), `renewal-store.ts` + `renewal-store-prisma.ts`,
  `renewal-engine.ts` (`runRenewalTick`), `paynkolay-billing.ts` (settle /
  post-settle / expiry), `card-vault.ts` (şimdilik yalnız sağlayıcı silme),
  `retention.ts`, `refund-queue.ts`, `return-flow.ts`. Ödeme kararı
  `src/lib/payment/paynkolay.ts` `decidePayment` (`PaymentDecision`: yalnız
  aynı `CLIENT_REFERENCE_CODE` satırları; `succeeded|duplicate|failed|not_found|indeterminate|charged_mismatch`).
- **Bayraklar (adlar)**: `PAYNKOLAY_CARD_STORAGE`, `PAYNKOLAY_HOSTED_CARD_SELECT`,
  `PAYNKOLAY_AUTO_CHARGE` (hepsi varsayılan kapalı; bilinmeyen değer = kapalı),
  `PAYNKOLAY_AUTO_CHARGE_DRY_RUN` (yalnız tam `off` iken kapalı). Diğer adlar:
  `PAYNKOLAY_ENV`, `BILLING_VAULT_KEY`, `BILLING_HMAC_KEY` (+`_PREVIOUS`),
  `BILLING_ALLOWED_HOSTS`, `BILLING_LIVE_DB_REF`, `TRUSTED_PROXIES`,
  `PAYNKOLAY_MIT_*`, `PAYNKOLAY_NON3D_LIMIT_TRY`. Gizliler yalnız runtime.
- **Bağlama (D18)**: `billing_settings.provider_env` yalnız
  `scripts/billing-bind-env.ts` ile yazılır. `binding.ok` için: izinli
  PayNKolay host'u + açık `PAYNKOLAY_ENV`; **açıkça yazılmış**
  `NEXT_PUBLIC_SITE_URL` host'u `BILLING_ALLOWED_HOSTS`'ta (SITE_URL'in üretim
  varsayılanı sayılmaz); Coolify `COOLIFY_FQDN`/`COOLIFY_URL` verirse en az biri
  listede; `NODE_ENV=production` ve Vercel önizlemesi değil (`VERCEL_ENV`)
  ya da `PAYNKOLAY_ENV=test`; satır eşleşmesi. Tutmazsa motor hiçbir şey yapmaz
  (`skipped: 'binding'`, Sentry uyarısı `billing-binding-skipped`). Ödeme/yenileme
  satırları `provider_env` taşır; NULL = `live`.
- **Barındırılan ödeme ortamı (D18, bayraksız akış)**: `hostedPaymentEnvCheck`
  checkout, dönüş ve settle'da: test ödemesi üretim veritabanında
  (`BILLING_LIVE_DB_REF`) ya da `test`'e bağlanmamış veritabanında asla
  oluşturulmaz / sonuçlanmaz; bağlı veritabanında ortam eşleşmeli; G0'dan önce
  (satır yok) yalnız `live`. Checkout `?payment=unavailable`, dönüş `pending` +
  Sentry `billing-env-mismatch`, settle yazmadan `BillingEnvMismatchError`.
  `validate-env` `PAYNKOLAY_ENV=test` + üretim DB'sini bayraklardan bağımsız reddeder.
- **Cron**: `GET /api/cron/billing-renewals` (`withCronGuard`,
  `isCronAuthorized` sabit zamanlı). Coolify saatlik `25 * * * *`;
  `vercel.json` günlük `0 6 * * *` yalnız test sözleşmesi. Tick: lease (advisory
  lock değil), 240 sn bütçe; fazlar: reconcile (bekleyen ödeme PaymentList ile
  kapanır; terk edilmiş hosted ödeme 45 dk sonra `failed('no_transaction')`,
  7 gün geç-başarı kontrolü; 48 sa çözülmeyen → inceleme), lapse (+expiry),
  tombstone, günlük tarama (İstanbul günü başına bir kez, 09:00 İstanbul'dan
  sonraki ilk tick; red oranı, geciken iade; tarih aralığı taraması Q-16
  doğrulanana dek kapalı), retention (İstanbul günü başına bir kez).
  **Çekim fazı yok.**
- **Deneme sırasında ödeme (2026-12)**: `User.plan='trial'` ve `trialEndsAt` gelecekteyse ücretli dönem deneme bitişinde başlar (kalan deneme günleri kaybolmaz); `checkout-review.ts` aynı tarihi gösterir. Ücretli bir sahibin dönem ortasında paket değiştirmesi hâlâ şimdiden başlar (orantılama yok, karar bekliyor).
- **Settle (§11.2)**: kilit sırası abonelik → ödeme (`disableAutoRenew` ve
  expiry ile aynı): önce abonelik `FOR UPDATE`, sonra sahiplenme ve ödemenin
  yeniden okunması (`refundOnSuccess` kilit altında). Abonelik satırı yoksa
  `create` (upsert değil: Prisma upsert'i `ON CONFLICT DO UPDATE` olur, eşzamanlı
  iki ilk ödemeden biri sessizce ezilirdi) → kaybeden P2002 → bir kez yeniden.
  Dönem İstanbul takviminde ve çapa günüyle (`billingAnchorDay`, 31 Oca → 28 Şub
  → 31 Mar); çapa yalnız `renewsAt`'e uyuyorsa kullanılır (admin düzenlemesi
  bayatlatır; admin fatura PUT'u dönem/döngü/paket değişince çapayı sıfırlar).
  Aynı paket + `active` → döngü değişse de mevcut dönemin üstüne eklenir (ödenmiş
  günler kaybolmaz; döngü değişince çapa `renewsAt` gününe). past_due / 7 gün
  içinde düşmüş aynı paket + döngü E'ye çapalanır; aynı dönem için ikinci ödeme
  `duplicate_period` → iade kuyruğu (D19, `scripts/billing-refund-queue.ts`);
  PayNKolay aynı `clientRefCode`'u birden çok çektiyse `provider_duplicate`
  (`refundAmountMinor` = fazla çekimler; owner'ın faturası `paid` kalır) ya da,
  ödemenin kendisi iade ediliyorsa, tüm çekimler; silinmiş hesap (`del_…`) ve
  tekrar kullanılan referans → `needs_review`. REFERENCE_CODE yalnız `rf1_`
  parmak izi (anahtar yoksa `paynkolay:<id>` + Sentry `billing-vault-key`,
  süreç başına bir kez).
- **Expiry (§11.3)**: `active` ve `past_due`; ödemesi süren ya da grace'i
  bitmemiş onaylı yenileme atlanır; settle ile aynı satır kilidi.
- **Silme (§11.6)**: bekleyen ödeme / süren çekim varken en çok 7 gün ertelenir
  (`deferred: 'billing_in_flight'`, admin 409); kartlar önce sağlayıcıda silinir,
  olmazsa mühürlü anahtarın birebir kopyasıyla tombstone; ödeme ve onaylar `del_`
  takma adıyla saklanır.
- **Kapılar**: G0 — gizliler runtime-only ve imaj incelendi; `BILLING_HMAC_KEY`
  + `BILLING_VAULT_KEY` üretildi, ayarlandı, çevrimdışı yedeklendi (HMAC anahtarı
  PayNKolay yapılandırılır yapılandırılmaz gerekir: settle parmak izi, silmede
  sabit takma ad; yoksa başlangıçta `billing-vault-key`); `NEXT_PUBLIC_SITE_URL`
  açıkça, `BILLING_ALLOWED_HOSTS=www.buaze.com,buaze.com`, `BILLING_LIVE_DB_REF`;
  Coolify Scheduled Task `billing-renewals` (`25 * * * *`, docs/SELF_HOST.md);
  `billing-bind-env --env live`; `backfill-reference-fingerprints`, ardından
  `prisma/migrations-gated` migration'ı; ilk tick yanıtında `skipped` yok.
  Çekim kodu (PR 3) yalnız sandbox soruları (Q-1, Q-3, Q-6, Q-7, Q-9, Q-16)
  doğrulanınca birleşir.

**Yapma**: dönüş POST'undaki durum alanına güvenip aboneliği açma (her zaman
PaymentList); tutarı istemciden alma; checkout rotasına site CSP'sini geri
uygulama; otomatik yenileme varmış gibi metin yazma; onay gelmemesini "ödenmedi"
sayma; token, TranId veya ham REFERENCE_CODE saklama; `customerKey`'i JSON, URL
ya da loga koyma; faturalamada `ENCRYPTION_KEY` kullanma; dönüş gövdesini ya da
sorgu dizgesini Sentry'ye / loga verme.
**Yap**: yeni ödeme yüzeyi checkout rotasına link verir (`<a>`, Next `<Link>`
değil); yeni plan alanı eklenirse `paynkolayCheckoutAmounts` ve `toPublicPlan`
birlikte güncellenir.

### §44.4 Kayıtlı kart (PR 2, `PAYNKOLAY_CARD_STORAGE`, varsayılan kapalı)

Bayrak kapalıyken owner bugünkü akışı görür (GET checkout → aktarım sayfası); kart arayüzü, inceleme sayfası ve
hatırlatma maili yoktur. Yalnız şu düzeltmeler her durumda geçerlidir: aktarım sayfası sabit betik/stil + SHA-256
CSP ile (`checkout-interstitial.ts`, `unsafe-inline` yok), `cardHolderIP` güvenilir istemci IP'si, eski "Admin
tarafından yönetilir" etiketi yalnız `source='manual'`, "Destek üzerinden" rozeti yok, plan seçicide aylık/yıllık.

- **Kart yalnız ödeme sırasında, PayNKolay'ın sayfasında kaydedilir** (`customerKey` + `csAutoSave` + `csCardAlias`,
  D2). `customerKey` tarayıcıya yalnız kart kaydeden ödemede gider (D13). Kayıt PayNKolay listesiyle doğrulanır
  (`reconcileCardsAfterSave`: alias eşleşmesi ya da yeni kimlik + `card_save` onayı); sonra diğer bağlanmamış
  kartlar silinir (D1). Doğrulanamazsa `cardSaveResult='pending'` kalır, motor tekrar dener; yeni kart listede
  görünmüyorsa 1 saat `pending` kalır (tek liste kanıt değildir), sonra `not_saved`. D1 silmesi doğrulanmazsa
  (silme zaman aşımı, yeniden liste boş ya da eski kartı hâlâ gösteriyor) eski kart `replaced` işaretlenmez;
  motor faz 1(f) `retryCardCleanup` ile 7 gün boyunca her saat tekrar dener.
- **Sayfalar** (`src/app/billing/[locale]/`, kendi kök düzeni, `RootHtml secure`): `/billing/{l}/checkout` inceleme +
  onay (yerel form → `POST /api/billing/paynkolay/checkout`), `/billing/{l}/result` sonuç (yalnız ödemenin sahibine
  ayrıntı), `/billing/{l}/card` kayıtlı kart + "Kartı kaldır" (panel kapısının dışında: planı biten sahip de kartını
  silebilir; saklama maili buraya gider). Middleware nonce + `'strict-dynamic'` CSP (`page-csp.ts`),
  `Referrer-Policy: same-origin` (`no-referrer` DEĞİL: o politikada tarayıcı form POST'unda `Origin: null` yollar ve
  her ödeme origin kontrolünden düşer; checkout route `Origin: null`'u yalnız `Sec-Fetch-Site: same-origin` ile
  kabul eder), Session Replay kapalı, `robots` dışı. Bayrak açıkken GET checkout inceleme sayfasına 303 yapar,
  dönüş sonuç sayfasına gider. İnceleme sayfası giriş skoru kapısını ödeme düğmesinden ÖNCE gösterir
  ("Yeniden giriş yap"); yenileme linki dönem bittikten sonra aynı paketi yeni ödeme olarak açar.
- **Checkout POST** (`checkout-post.ts`): Origin, sahip (impersonation yok), D18, hız sınırları + kart deneme
  kontrolleri (hesap 5/24 sa, 7 günden genç hesap 3/24 sa, 3 başarısız/24 sa, IP 10/24 sa + IP başına 5 başarısız
  ödeme/24 sa — DB'de `billing_payments.client_ip_fp` HMAC parmak izi ile sayılır, ham IP yok, saklama 2 gün sonra siler),
  reCAPTCHA giriş skoru (`users.last_login_risk_score` ≥ 0,5, < 24 sa; login/register/Google yazar — ödeme
  sayfasına Google betiği girmez), kart kaydı yalnız doğrulanmış ve ≥ 24 sa hesap, onay metni hash'i, sayfadaki
  tutar. Tek işlem: abonelik `FOR UPDATE`, ödeme, `card_save` onayı (metin + hash + hukuki metin sürümleri + IP + UA),
  açık yenileme varsa `owner_paying` kilidi (D19). Sahibin kendi bekleyen ödemesi (PayNKolay sayfasından dönmüş
  olabilir) yeni ödemeyi engellemez: yeni ödeme kilidi devralır; ikisi de geçerse ikincisi `duplicate_period` ile
  iade kuyruğuna girer. Giriş skoru olmayan giriş (reCAPTCHA yapılandırılmışken) skoru `null` yazar: eski iyi skor
  sonraki değerlendirilmemiş girişe kefil olamaz. Otomatik yenileme kutusu bu sürümde yok (`autoRenew` → unavailable).
- **API**: `GET /api/billing/payment-method` (sahip; impersonation yalnız okur), `DELETE /api/billing/cards/[handle]`
  (handle yalnız sahibin kendi listesinde çözülür → başka sahibin handle'ı ya da tek listenin göstermediği kart 404,
  sağlayıcıya silme gitmez, `card_delete` onayı yazılmaz; silme yeniden listeyle doğrulanır, değilse 502
  `delete_unconfirmed`). `/api/billing/summary` kart etiketini (marka + son 4) yalnız sahibe döner (D9). Yanıtlar `private, no-store`; token, TranId,
  customerKey asla. Ortak tipler `card-types.ts` (istemci bunları import eder, `card-vault`'u değil).
- **Hatırlatma modu** (motor faz 2-3): kart saklama niyeti açıkken her PayNKolay aboneliğine E−7g'de satır;
  09:00–21:00 İstanbul içinde E−7g ve E−1g mailleri (`billing-renewal-upcoming`; gönderimde uygunluk yeniden
  değerlendirilir, iptal / manuel / dönem sonu iptali satırı `canceled` yapar), düşen dönemde `billing-period-ended`
  (sahip bu arada yenilediyse gönderilmez), saklı kart silinmeden 14 gün önce `billing-card-retention` (faz 8
  yalnız pencere içindeki ilk tick'te çalışır, D10). Çekim fazı yok (PR 3).
- **Panel**: `src/components/dashboard/billing/` (`CardVisual`, `SavedCardPanel`, `RenewalNotice`,
  `usePaymentMethod`, `billing-copy` → `src/lib/billing/billing-copy.ts` TR/EN). Ekip üyesi kart görmez (D9).

**Yapma**: inceleme/sonuç sayfasına üçüncü taraf betik veya `RootHtml`'siz düzen ekleme; aktarım betiğine/stiline
değer gömme (hash değişir); kartı ödeme dışında kaydetmeye çalışma; handle'ı başka sahibin listesinde arama.

## §45 — Reply Content Safety Gate + Responsibility Consent (kanonik, 2026-09)

Owner/admin replies go out under the Buaze brand (email sender, Google
Business Profile reply, in-app record) — a threat or hate-speech reply is a
legal exposure for Buaze, not just the sender. Two independent controls,
both hard gates with no override:

1. **Content safety** — `src/lib/content-safety.ts` `moderateReplyContent()`
   (bulk: `moderateReplyContents()`). Layer 1: the deterministic risk gate
   (§48, `src/lib/reply-risk.ts`), always. Layer 2 (AI, any language,
   catches paraphrased insults / sarcasm): **Claude Haiku** when
   `ANTHROPIC_API_KEY` is set (2026-11: production has no `OPENAI_API_KEY`,
   so this is the live AI layer; ~$0.00007 per reply; bulk replies are
   checked 20 per call, 4 calls in parallel), else OpenAI Moderation
   (`omni-moderation-latest`). The prompt treats replies as data
   (`buildModerationMessages`); an unreadable answer or infra failure fails
   open on the AI layer only (`parseModerationVerdicts` → null). Claude's
   categories are `ReplyRiskKind`s, so owner copy is specific. Wired
   into `/api/feedback/[id]/reply` POST (422 `content_blocked`) and
   `/api/restaurants/[id]/google/business/reviews/reply` POST (Zod
   `confirmResponsibility: z.literal(true)` + moderation before the Google
   API call). AI_QUOTAS (§15.1) do **not** apply — this is a safety
   control, not a generative feature; gating it behind a user quota would
   open a bypass window once quota is exhausted.
2. **Per-message responsibility checkbox** — required on every send (not
   persisted): owner/admin composers (`FeedbackReplyComposer.tsx`,
   `AdminFeedbackReplyComposer.tsx`) and the Google review `ReviewCard`
   composer all render a checkbox linking to the existing **Kabul
   Edilebilir Kullanım Politikası** (`/kabul-edilebilir-kullanim` — no new
   legal doc was authored, the existing AUP already lists threats/hate/
   defamation as prohibited and carries an indemnity clause). State resets
   to unchecked after every successful send and on every feedback switch.
   Server-side: `/api/feedback/[id]/reply` rejects `confirmResponsibility
   !== true` with 400 `consent_required`; the Google route enforces it via
   Zod `z.literal(true)`.
3. **Registration** — `RegisterForm.tsx` gained a 5th checkbox (4 now
   mandatory): "I am solely responsible for the content of every reply/
   message I send" linking to the same AUP page. `register/route.ts` logs
   `kabul-edilebilir-kullanim` consent unconditionally (defense-in-depth,
   same pattern as the other 3 mandatory docs). `ensureOnboardingConsents`
   (`src/lib/legal/consent.ts`) — the backfill that already covers Google
   OAuth sign-up (which has no consent-checkbox UI) — got the same key
   added to `requiredKeys`, so Google sign-ups are covered without
   touching the OAuth flow itself.

**Yapma**: AI_QUOTAS gate on the moderation call (bypass risk). New
threat-keyword patterns broader than unambiguous phrases (false-positive
blocks a legit reply outright, no override exists). A new legal document
for this — the AUP already covers it.

**Yap**: New reply-send surface → wire `moderateReplyContent()` +
`confirmResponsibility` before any DB write / outbound call, reset the
checkbox after success only (not on transient failure).

---

## §47 — Şirket unvanı ve kullanıcı e-postalarında küfür engeli (kanonik, 2026-11)

**Şirket unvanı tek kaynaktan**: admin → Hukuki metinler → Değişkenler → `COMPANY_NAME` (+ `COMPANY_ADDRESS`). Hukuki metinler, pazarlama footer'ı ve Organization JSON-LD `legalName` (layout + about) aynı değeri `getCompanyLegalInfo()` (`src/lib/legal/variables.ts`) ile okur. Değer varsayılan ("Buaze") veya `[yer tutucu]` iken yalnız marka adı gösterilir; kayıtsız bir "A.Ş." asla yayınlanmaz. Kodda unvan hardcode etme. ISR nedeniyle footer'a yansıması en geç 1 saat.

**Küfür engeli**: `src/lib/profanity.ts` (`containsProfanity`) TR, EN, DE, FR, ES, PT, IT, RU, AR ve 2026-11'den beri NL, PL, RO, EL, Balkan dilleri, FA, HI/UR, ZH, JA, KO küfürlerini yakalar (Çince/Japonca/Korece kelime sınırı olmadığı için düz alt dize; masum kelime listesi testte) (leet, uzatılmış harf ve "f.u.c.k" ayraç varyantları dahil). `moderateReplyContent` önce bunu çalıştırır (`reason: 'profanity'`, ağsız; OpenAI anahtarı yokken de çalışır), sonra OpenAI moderasyonu. İşletmenin müşteriye e-postayla yanıtı ve Google yanıtı 422 `content_blocked` ile durur. Yanlış pozitif kuralı: "sık", "sıkı", "sıkıntı", "sıkışık" ve "Amina" gibi masum kelimeler ASCII yazımda bile engellenmez — yeni kelime eklerken `tests/profanity.test.ts` masum listesine örnek ekle.

**Sorumluluk reddi**: müşteriye giden yanıt e-postasının (`customer-reply`) HTML ve düz metin sürümünde sabit (admin'de düzenlenemez) not: içerikten yalnız gönderen işletme sorumludur, Buaze içeriği yazmaz/onaylamaz, uygunsuz içerik support@buaze.com'a bildirilir. 2026-11'den beri metin Buaze'nin 5651 sayılı Kanun kapsamında yer sağlayıcı olduğunu (EN sürüm: Law 5651 + AB Dijital Hizmetler Yasası md. 4–6) belirtir. Kabul Edilebilir Kullanım Politikası §5.4 "Müşterilere gönderilen yanıtlar" (TCK 106/125/216, KVKK, TBK; filtreler sorumluluğu Buaze'ye geçirmez; gönderim başına onay; tazmin) aynı kuralı sözleşmeye bağlar. DB'deki yayımlanmış hukuki metin kopyası kod varsayılanından eskiyse admin → Hukuki metinler → "Varsayılana dön". Gönderim başına sorumluluk onayı (§45) ile birlikte çalışır.

## §46 — Zaman Damgası Saat Dilimi (kanonik, 2026-09)

Yorum/aktivite zaman damgaları **işletmenin yerel saatinde** gösterilir ve
saat dilimi tek noktadan gelir: `src/lib/timezone.ts`.

**Sorun**: `new Date(iso).toLocaleTimeString('tr-TR')` çalıştığı ortamın
TZ'sini kullanır. Vercel serverless process TZ = UTC, tarayıcı ise cihaz
TZ'si. Aynı yorum üç farklı saat gösteriyordu — düşük puan uyarı mailinde
11:32 (UTC, sunucuda render), owner panelinde 14:32, yurt dışındaki
owner'da bambaşka. Ek olarak `low-rating-alert` damgası `new Date()` ile
**mail render anını** basıyordu, yorumun bırakıldığı anı değil (cron/retry
akışlarında saatlerce sapma).

**Kanonik helper** (`src/lib/timezone.ts`):
`DEFAULT_DISPLAY_TIME_ZONE` (`Europe/Istanbul`) · `resolveDisplayTimeZone(pref?)`
(pref → `NEXT_PUBLIC_DISPLAY_TIMEZONE` → default; geçersiz IANA sessizce
default'a düşer) · `formatClock` · `formatStampInTimeZone` ·
`formatFullDateTimeInTimeZone` · `formatCompactStampInTimeZone` ·
`isSameDayInTimeZone`. Hepsi geçersiz girdide `''`/`false` döner, throw
etmez. `tests/timezone.test.ts` host TZ'sinden bağımsızlığı sabitler.

**Yapma**:
- Yorum/aktivite damgası için `toLocaleTimeString` / `toLocaleString` /
  date-fns `isSameDay`'i doğrudan çağırma — çalıştığı ortamın TZ'sine kayar.
- Mail template'inde zaman damgasını `new Date()` ile üretme — olayın
  gerçek zamanını (`Feedback.createdAt`, `review.createTime`) parametre
  olarak geçir.
- Damgayı `useState`+`useEffect` hydration gate'i arkasına saklama
  (§38.237 paterni) — TZ sabitlendiği için sunucu ve tarayıcı aynı
  string'i üretir, gate gereksiz.
- `User.timezone` (§38.37) alanını gösterimde tek başına kullanma: owner'ın
  kişisel TZ'si ile işletmenin saati ayrışırsa mail ile panel yine farklı
  saat gösterir. Alan 2026-12-22'de profil formundan kalktı (hiçbir şeyi
  değiştirmiyordu; kolon ve API duruyor); restoran bazlı TZ gerekirse
  helper'ın `pref` parametresine tek noktadan bağlanır.

**Yap**:
- Yeni zaman damgası yüzeyinde helper'lardan birini kullan.
- Yeni mail template'i olay zamanı gösteriyorsa `submittedAt` + `timeZone`
  parametrelerini kabul et (`low-rating-alert` / `new-review` paterni) ve
  caller gerçek `createdAt`'i geçsin.
- Gün gruplaması ("Bugün / Dün") `isSameDayInTimeZone` ile — gece yarısına
  yakın olaylar aksi halde yanlış gruba düşer.
- Sunucuda render edilen her tarih (`toLocaleDateString`, `Intl.DateTimeFormat`)
  `timeZone: resolveDisplayTimeZone()` alır; almazsa uzak saat dilimindeki
  tarayıcıda hidrasyon hatası olur (Stage 170: QR kartı, işletme detayı, fatura kartı).

## §48 — Yanıt risk kapısı (kanonik, 2026-11)

İşletmenin müşteriye Buaze üzerinden gönderdiği her yanıt (düşük puana e-posta, dahili yanıt, Google yanıtı) Buaze adıyla çıkar; hukuki ya da gönderici itibarı riski taşıyan her şey **engellenir ve gönderilmez/kaydedilmez** — geçersiz kılma yok. Kaynak: `src/lib/reply-risk.ts` `checkReplyRisk(text, { allowedHosts })` — saf (ağ yok, Prisma yok), sunucu ve istemci aynı kuralları çalıştırır. `moderateReplyContent` (§45) önce bunu, sonra AI moderasyonunu (Claude Haiku, yoksa OpenAI) çalıştırır; anahtar yokken de kelime kapısı tam çalışır. 2026-11 genişletmesi: Türkçe (lan/defol/haddini bil/çeneni kapa/cehenneme, beddualar, "sizin gibi müşteri istemiyoruz", bıçaklama/yakma tehditleri, ihtarname, iftira iddiası, göçmen/din grupları) ve İngilizce (shut up, go to hell, how dare you, "you're a clown/trash/liar…", "customers like you", hear from our lawyers, defamatory, cease and desist, yeni slurlar, gizlenmiş "f***"). Yanlış pozitif koruması `tests/reply-risk-wide.test.ts`'te (döviz, defolu, jerk chicken, animal lover, "sizi yakar" acı sos…).

Kategoriler (`ReplyRiskKind`): `threat`, `hate`, `profanity` (§47 sözlüğü + yıldızla gizlenmiş küfür + 🖕), `insult` (hakaret: aptal, yalancı, gerizekalı… — "yalancı dolma", "aptalca" gibi masum biçimler geçer), `legal_intimidation` (dava/mahkeme/savcılık/polis + müşteriye yönelik aynı cümlede), `review_pressure` (yorumu sil/kaldır/geri çek, puanı değiştir/yükselt, "5 yıldız verirseniz", "karşılığında indirim" — geçmiş zaman teşekkürü "5 yıldız verdiğiniz için" geçer), `personal_data` (geçerli TCKN, Luhn kart no, mod-97 IBAN), `link` (yalnız işletmenin kayıtlı web sitesi / platform / sosyal linkleri + `buaze.com`; kısaltıcı, IP, `user@host` hilesi, punycode, `[.]` gizleme engellenir; e-posta adresleri link sayılmaz), `markup` (`<script>`, `javascript:`, `onerror=`), `unusual_characters` ("uygunsuz harfler": yön değiştiren / kontrol / tag karakterleri, kelime içinde görünmeyen karakter, aynı kelimede Latin + Kiril/Yunan karışımı, süslü yazı tipi harfleri, zalgo).

- Sunucu: `/api/feedback/[id]/reply` 422 `{ error: 'content_blocked', reason, issues, messages }`; Google yanıtı 400 `{ code: 'CONTENT_BLOCKED', issues, messages }`. İzinli hostlar `loadReplyAllowedHosts(restaurantId)` (`src/lib/reply-allowed-hosts.ts`; DB hatasında boş liste = yalnız buaze.com).
- İstemci: `src/components/reply/ReplyRiskNotice.tsx` — `useReplyRisk(text)` canlı önizleme (linkler istemcide uyarı, sunucuda engel), kırmızı kutu hangi kuralın tetiklendiğini söyler, Gönder kapanır. Owner + admin yorum yanıtı, Pulse AI "Olduğu gibi gönder", Google yanıtı kutularında bağlı. Hata metni sunucunun ham metninden değil `issues` anahtarlarından üretilir (`blockedReplyMessage`).
- Testler: `tests/reply-risk.test.ts` (engellenmesi gereken ~60 cümle + geçmesi gereken ~25 gündelik yanıt), `tests/content-safety.test.ts`.

**Yapma**: Yeni kural eklerken geçmesi gereken gündelik cümleyi test etmeden ekleme (yanlış pozitif = engellenen meşru yanıt, geçersiz kılma yok); kuralı AI kotasına bağlama (§45); istemci önizlemesini tek kapı sanma (sunucu her zaman yeniden kontrol eder).

**Yap**: İşletme adına müşteriye metin gönderen yeni her yüzey → `moderateReplyContent(text, { allowedHosts: await loadReplyAllowedHosts(id) })` + `ReplyRiskNotice`; engel durumunda yazma/gönderme yok.

## §49 — Panel teması (Geist + shadcn yoğunluğu), işletme geçişi ve franchise yönetimi (kanonik, 2026-11)

> **2026-11-27 (§63):** `:root:has(.bz-panel)` shadcn bloğu silindi; panel görünümü artık `src/components/panel/pano/pano.css` (Pano). İşletme geçişi `BusinessSwitcher` üst menüde `topbar` varyantı (46 px hap) ve mobil çekmecede `sidebar` varyantıyla; franchise yönetimi kuralları aynen geçerli.

**Tipografi (2026-11 güncel)**: paneller sitenin font çiftini kullanır (§11: Clash Display başlık + Inter metin + JetBrains Mono). Geist (`src/lib/panel-fonts.ts`, `PanelTheme`) kaldırıldı; geri ekleme. Panel başlıkları ve sayılar Clash Display Semibold (600).

**Tema anahtarı**: `globals.css` `:root:has(.bz-panel)` bloğu (`@layer components` içinde; başlık ağırlığı katmansız). `.bz-panel` sınıfı owner shell kökünde, admin layout kökünde ve dashboard admin-önizleme sarmalayıcısındadır. Bu blok fontlara dokunmaz; `bz-card` (12px + ince gölge), `bz-btn*` (8px, 500), `bz-input` (8px + ince gölge, lime odak halkası korunur), `bz-tabs` (segment kontrol), `bz-table` (düz başlık), `bz-menu` (10px / 6px öğe), `bz-badge` (500) görünümünü shadcn'e çeker. Renkler Pulse (§11) olarak kalır.

**Yapma**: panel-özel görünümü doğrudan `.bz-card` / `.bz-btn-*` kuralına yazma — pazarlama, auth, `/r`, `/menu`, `/audits/[token]` aynı sınıfları kullanır; `:root:has(.bz-panel)` kapsamına yaz. Panel dışı bir yüzeye `.bz-panel` ekleme. Marka önizlemesinde (`BrandIdentityCard`) `--font-heading` kullanma — müşterinin markası Clash Display ile gösterilemez (lisans, §11); `--font-space-grotesk` / `--font-inter`'i doğrudan kullan. Shadcn / base-ui paketlerini ekleme (§30.4); görünüm token düzeyinde alınır.

**İşletme geçişi**: `src/components/dashboard/BusinessSwitcher.tsx` tek bileşen (varyant `sidebar | collapsed | topbar | mobile`). Panel `<body>`'ye portal + `position: fixed`; 640px altında `.bz-menu--sheet`. Arama ≥5 işletme, "Son kullanılanlar" ≥6 (`localStorage['buaze.owner.recentRestaurants']`, en çok 4). Saf mantık `src/lib/business-switcher.ts` (`tests/business-switcher.test.ts`; aksan/büyük-küçük harf duyarsız arama). Seçim shell'in `selectRestaurantScope`'una gider (aynı sayfada kalır, `/restaurants/<id>/…` yolunu yeni işletmeye çevirir). "Yeni işletme ekle" ekip üyelerinde gizli (`canAddBusiness`).

**Franchise yönetimi**: `/dashboard/restaurants` sıralanabilir tablo (lg) / kart (mobil). Sunucu tek `$transaction`: işletmeler + 30 gün `groupBy` (sayı + ortalama puan) + bekleyen düşük puan (`rating ≤ 3 AND isRead = false`, bildirim zili tanımı) + son yorum + platform kontrolleri → `summarizeReviewPlatformLinks`. Saf mantık `src/lib/business-overview.ts` (`attentionReasons`, `portfolioTotals` — puan yorum sayısıyla ağırlıklı, `sortPortfolioRows`; `tests/business-overview.test.ts`). "Panele geç" aktif işletmeyi yazar + `/dashboard?restaurantId=` açar. Sayfa §22 gereği scope-blind kalır (tüm işletmeler listelenir).

**Üst çubuk**: owner + admin masaüstü üst çubuğu `h-14 shrink-0` (flex sütun içinde; `shrink-0` yoksa uzun sayfada 37px'e ezilir). Owner'da tek satır ekmek kırıntısı ("Panel › Sayfa"); her sayfa kendi `PageHeader` h1'ini taşır. Masaüstü üst çubuktaki işletme seçici yalnız kenar çubuğu daraltılmışken ve 2+ işletme varken görünür (açık kenar çubuğunda zaten var).

**Admin franchise yönetimi (Stage 169)**: `/admin/restaurants` tek araç çubuğu (görünüm sekmesi `İşletmeler | Franchise'lar` + arama + Durum / Plan / Menü `PulseSelect`; filtre seçili değilken seçici yalnız adını gösterir). Franchise = birden çok işletmesi olan sahip hesabı; gruplama `src/lib/admin-franchise.ts` (`groupByOwner`, `countChains`; zincirler önce, sahipsizler sonda, puan yorum sayısıyla ağırlıklı; `tests/admin-franchise.test.ts`). Sahip filtresi URL'de `?owner=<userId>` → API `GET /api/restaurants?ownerId=` (admin dalı, `getScopedRestaurantIds` kapsamı korunur). Gruplama ve arama yalnız yüklenen sayfada (100'lük) çalışır; sayfada bunu söyleyen not var. İşletme Sahipleri → işletme sayısı ve satır menüsü bu filtreye gider; işletme detayında aynı sahibin şubeleri arasında "Şube" seçici.

**Mobil alt menü (owner + admin)**: düz beyaz hap (`background: #FFFFFF`, backdrop-filter yok) + `fixed inset-x-0 bottom-0` sayfa renginde gradyan bant (`pointer-events-none`, hap `pointer-events-auto`). (Eski Stage 169 kuralı; 2026-11-28'den beri yeni Pano alt menüsü kullanıcı isteğiyle "liquid glass": güçlü bulanıklık + beyaz ton, §63.) `PanelSelectionBar` görünürken akışta boşluk bırakır (`reserveSpace`, varsayılan açık).

**Admin menüsü (Stage 175)**: kenar çubuğu, mobil alt menü ve Cmd+K paleti tek kaynaktan beslenir: `src/components/admin/admin-nav.ts` (`ADMIN_NAV`, `getAdminNav`, `getAdminMobileNav`, `getActiveAdminHref`, `adminRoleLabel`). Admin oturumu yalnız `superadmin | manager | staff` olabilir; `restaurant_owner` admin menüsünde yer almaz. Yeni admin sayfası = bu dosyaya tek kayıt (rol + gerekiyorsa `resource:action` izni + TR/EN etiket + palet anahtar kelimeleri). Menüden gizlemek yetki değildir: birden çok işletmenin verisini gösteren sayfa sunucuda rol/izin kontrolü yapar ve izinsiz hesabı `adminLandingPath` ile ilk izinli sayfasına yollar.

**Owner sayfa düzeni (Stage 170)**: admin ile aynı sade kurallar, her owner sayfasında:
- **İşletme seçimi tek yerde**: sayfa kendi "İşletme" seçicisini ya da işletme kartı ızgarasını taşımaz (menü merkezi dahil, Stage 171); kenar çubuğu / mobil üst çubuk `BusinessSwitcher`'ını izler (`?restaurantId` + değişim olayı). Birden çok işletmeli sahipte gerekiyorsa yalnız "Bu işletme / Tüm işletmeler" sekmesi (QR, anketler, platformlar). Durdurulmuş işletmeler shell'de seçilemediği için sayfa listelerinde de gösterilmez (hepsi durdurulmuşsa gösterilir).
- **Başlık**: en çok 1 ana + 1 ikincil düğme, gerisi "Diğer" `PulseMenu`. Üst çubuktaki "Panel › Sayfa" kırıntısını tekrarlayan eyebrow yok.
- **Araç çubuğu**: filtreler tek satırda ve tıklayınca uygulanır ("Uygula" düğmesi yok); tek seçenekli filtre gizlenir. `InboxToolbar` `toggles` prop'u (Yanıtsız / İşaretli / Atanmış gibi aç-kapat çipleri) ile "Diğer filtreler" penceresi gerekmez; admin `onOpenMoreFilters` yolu da çalışır.
- **Satır işlemleri**: 1 satır içi düğme + "…" `PulseMenu`. `PulseMenu` varsayılan `z-[70]` (mobil alt menü z-40 ve pencereler z-50 üstünde); panelde telefon genişliğinde menü satırları 44px.
- **QR sayfası** (`src/components/panel/qr/`): owner'da tek liste (`QrPointsCard`): her QR noktası okutma, puan, puan verme oranı ve ortalamasıyla bir satır; satır `QrDetailDialog`'u açar (PNG, PDF, bağlantı, sil). Admin liste kartı `QRCard`. QR geçmişine (`QrGeneration`) yalnız `CreateQrDialog` yazar (`POST /api/restaurants/[id]/qr/history`); görsel ve indirme isteği (`GET …/qr`) hiçbir şey yazmaz.
- **Hesabım**: sağdaki plan / fatura widget'ları kaldırıldı (kullanım sayıları `BillingReadOnlyCard` `usage` prop'unda); `SettingsLayout` artık `groups` / `rightRail` almaz. İşletme ayarları sekmeleri: general / platforms / brand / website / operations ("Çalışma saatleri") / status ("Durum ve silme"); eski `security` ve `danger` adresleri bunlara yönlenir. Mobilde derin bağlantılı bölüm görünür alana kaydırılır.
- **Ana panel**: tek kurulum kartı (işletme yoksa karanlık karşılama kartı, varsa `ActivationChecklistCard`, mobilde de); hızlı bağlantı kutuları kaldırıldı (kenar çubuğu / alt menü zaten var); masaüstünde iki bağımsız sütun.
- **Sunucuda render edilen tarih**: `toLocaleDateString` / `Intl.DateTimeFormat` her zaman `timeZone: resolveDisplayTimeZone()` alır (§46); almazsa uzak saat dilimindeki tarayıcıda hidrasyon hatası (#418) olur.

## §50 — three.js dekoratif sahneler (kanonik, 2026-11, Stage 172)

> **2026-11-26 (§62):** "Ritim" tasarımıyla alt bilgi bandı (`FooterPulseHorizon`) ve ana sayfadaki yörünge kaldırıldı; yalnız /integrations hero'sundaki `platform-orbit` duruyor. `pulse-field` sahnesi ve ECG yardımcıları 2026-11-29'da silindi; `three` paketi yalnız `platform-orbit` için duruyor. **2026-12-22**: yörünge /integrations'ta hero'dan "Bağlantılar nasıl çalışır" panelinin yanına taşındı (hero artık fotoğraf).

Pazarlama sitesinde yalnız iki sahne vardı: `pulse-field` (alt bilgi üst bandı, her sayfada, `FooterPulseHorizon`) ve `platform-orbit` (ana sayfa platform bölümü koyu tema + /integrations hero açık tema yalnız masaüstü, `PlatformOrbitStage`). Kod `src/components/marketing/three/` altında.

- **Yükleme**: `ThreeStage` ('use client') sunucuda yalnız SVG yedeği (`fallbacks.tsx`) basar; three ve sahne modülü `import()` ile, kutu görünüme bir ekran kala (`loadMargin` '100% 0px') ve tarayıcı boştayken yüklenir. Üst kısımdaki kutular `afterLoad` ile window `load` sonrasını bekler. Yalnız `src/components/marketing/three/scenes/*` `three`'den değer import edebilir; sahneler yalnız ThreeStage'in import haritasından yüklenir — `tests/three-boundary.test.ts` zorunlu kılar (tek statik import her sayfaya ~130 KB gzip ekler).
- **Kapı** (`three-support.ts`, saf + test): WebGL2 yoksa, veri tasarrufu / 2G / <2 GB bellek / `media` eşleşmiyorsa → `off` (three hiç inmez). Azaltılmış hareket veya <4 çekirdek → tek statik kare. Yüklemeden önce WebGL2 bağlamı açılır, renderer adı okunur; yazılım rasterleyici (SwiftShader, llvmpipe, Microsoft Basic Render Driver) → yedek kalır (başsız tarayıcı, tarayıcı-render'lı tarayıcılar, GPU'su kara listede makineler). Aynı HTML herkese gider; kapı yeteneğe göredir, user-agent'a göre değil (cloaking değil). Test için `window.__BZ_THREE_ALLOW_SOFTWARE__ = true` (Playwright: `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`).
- **Çalışma**: yükleme adımları arasında `scheduler.yield`; `KHR_parallel_shader_compile` varsa `compileAsync`, yoksa `compile`; döngü yalnız kutu ekrandayken ve sekme görünürken, `maxFps` 30; tek ortak duraklat düğmesi (`AmbientMotionToggle`, WCAG 2.2.2) yalnız sahne gerçekten oynarken görünür, seçim sessionStorage'da; unmount'ta önce `webglcontextlost` dinleyicisi kaldırılır, sonra `dispose()` + `forceContextLoss()`.
- **Renk**: özel `ShaderMaterial` fragment'larının sonunda `#include <colorspace_fragment>` zorunlu (yoksa lime #C6F24E soluk ve yanlış görünür, SVG yedekten geçişte renk değişir).
- **Anlam**: sahnelerde metin, logo, sayaç veya bağlantı yok; `aria-hidden`. Platform yörüngesinde nabız merkezden platforma gider (müşteri seçilen platformun yorum sayfasına gönderilir) — "yorumlar Buaze'ye akar / içe aktarılır" izlenimi verme (§19.4: Buaze yalnız bağlantı yönetir). Platform adları yanında HTML olarak yazılır.
- **Yapma**: hero'ya, fiyatlandırma / ROI / uyum / sektör sayfalarına yeni sahne ekleme; sunucuda Save-Data / Device-Memory başlığı okuma (ISR bozulur, §35.12.3); MarketingFooter'ı client component yapma; aynı sayfada 2'den fazla canvas.

## §51 — Pazarlama sitesi: içerik doğruluğu ve sayfa düzeni (kanonik, 2026-11, Stage 172)

Pazarlama sitesi (alt bilgi, menü, ana sayfa, özellik, sektör, ticari, şirket ve yardım sayfaları) 2026-11'de baştan yazıldı. Amaç: her cümle bugünkü ürün için doğru olsun, Google uydurma içerik görmesin, sayfalar statik üretilsin.

**İçerik kuralları (her yeni metin için):**
- **Yorum akışı (D1)** tek anlatım: müşteri QR'ı okutup puan verir; işletmenin belirlediği eşik (varsayılan 5★, isteğe göre 4★) ve üzerindeki puanda seçilen platformun yorum sayfası açılır; eşiğin altında müşteri işletmeye özel geri bildirim yazar ve bu ekranda yorum sayfası bağlantısı yoktur (§19.1.3). "Yorum bağlantısı her puanda gösterilir" ya da "Google kurallarına uyumlu" deme; düşük puanı Google'dan uzak tutmayı kazanç gibi de satma.
- **Uyum (D2)** davranışla anlatılır ("yorumları düzenlemez, gizlemez, silmez; yorum karşılığında ödül vermez"); "tam uyum", mühür, rozet yok.
- **Uydurma yok (D3):** isimli ekip/müşteri/yazar, kurgusal vaka, alıntı, canlı akış, sayaç yok. Blog yazarı DB'de gerçek değilse "Buaze ekibi" (`blog/_lib/author.ts`).
- **Rakam yalnız üründen doğrulanabilir olanlar:** 10 yorum platformu, 14 gün ücretsiz deneme, TR + EN, 3 ton Pulse AI, 6 denetim soru tipi / 3 puanlama modu, 5 anket soru tipi / 8 şablon, analitik dönemleri 7/30/90 gün + 12 ay + özel. Sonuç vaadi (puan artışı %, gelir, "X dakikada kurulum", kohort, "%85 tercih eder") yasak.
- **Tek iletişim:** `SUPPORT_EMAIL` (support@buaze.com) ve `SUPPORT_HOURS` (`src/lib/company-constants.ts`); şirket unvanı/adresi `getCompanyFacts()` (§47). Başka posta kutusu yazma.
- **Yapay zekâ sağlayıcısı:** pazarlama, SSS, yardım ve `llms.txt` metninde sağlayıcı "Anthropic, yedek olarak OpenAI" diye yazılır; yeni metin `DATA_COPY` (`src/lib/legal/subprocessors.ts`, §59) kullanır. Yalnız "OpenAI" yazma.
- **Sadakat kartı anlatımı:** yalnız ziyaret için; yorum, puan ya da `/r` akışıyla bağlantılıymış gibi anlatma (Google teşvik yasağı). Sektör sayfası ve SSS'te bu cümle açıkça yazılır.
- **Pulse AI:** "taslak siz göndermeden gitmez" (geri bildirim taslağı için). "Siz onaylamadan hiçbir yanıt gönderilmez" gibi genel bir söz verme: işletmenin açtığı Google otomatik yanıtı (§54) kendiliğinden gönderir. Yer varsa ikinci cümle: "Google yorumlarına otomatik yanıt yalnız siz açarsanız çalışır"; ayrıntı verilen sayfada Google'ın erişim onayı da yazılır (`tests/reply-approval-claim.test.ts`). Google yanıtı yalnız "Google erişim onayına bağlı" diye anılır. Yorum içe aktarma iddiası yok (Buaze yalnız bağlantı yönetir, bağlantıları her gün kontrol eder).
- **Türkçe:** resmi "siz", cümle düzeni doğal, başlık sonunda nokta yok, H1 anahtar kelimeyle başlar.

**Sayfa düzenleri:** sıra ve bloklar §62 ile `docs/design/MARKETING_DESIGN.md` §4'te. Aşağıdakiler davranış kurallarıdır.
- **Alt bilgi** (`MarketingFooter.tsx`, sunucu bileşeni, `id="site-footer"`): tek `<nav>` (h3 sütunlar, sektörler `RELATED_SOLUTIONS_LIST`'ten), `<address>` (`getCompanyFacts`), hukuk bağlantıları, çerez tercihleri düğmesi, taranabilir dil bağlantısı.
- **Menü:** Ürün / Çözümler / Kaynaklar / Fiyatlandırma / İletişim. Açılır paneller kapalıyken `inert` ama HTML'de durur; bu yüzden alt bilgi, açılır menü, çekmece ve /auth bağlantıları `prefetch={false}`. /auth bağlantıları `rel="nofollow"`. İstemciye yalnız `{locale, logoUrl}` gider (çeviri nesnesi gönderilmez).
- **Çerez tercihleri:** alt bilgideki düğme `buaze:open-cookie-preferences` olayını yayar (`footer/events.ts`); CookieConsentBanner kayıtlı seçimlerle ayar penceresini açar. Analitik kapatılınca _ga/_gid/_gat/_ym çerezleri silinir. Kart bilgisayarda **sağ altta** durur: ana sayfa, giriş ve kayıt formları solda, sol altta duran kart onları kapatıyordu. Kartın metni "Tümünü kabul et"in açtığı her kategoriyi adıyla söyler. Telefonda kart kısadır (~166 px, başlık yalnız ekran okuyucuda), ziyaretçi ilk ekranın yarısını kaydırınca çıkar ve giriş / kayıt / davet sayfalarında hiç çıkmaz: hemen çıkınca ana sayfadaki kayıt formunu kapatıyordu. Karar verilmeden isteğe bağlı hiçbir çerez çalışmadığı için beklemesi izin sayılmaz.
- **Bülten:** `/api/newsletter` `consent: true` ister, ticari-ileti + kvkk-aydinlatma onayını kaydeder; içerik ayda bir son blog yazılarıdır.
- **Ana sayfa:** `src/components/marketing/home/*`. `HOME_FAQ` (`home-faq.ts`) hem görünür SSS'yi hem FAQPage'i, `HOW_IT_WORKS` (`how-it-works.ts`) hem ana sayfayı hem `llms-full.txt`'i besler.
- **Özellik sayfaları:** `FeaturePageLayout`; meta + JSON-LD `src/lib/seo/feature-schema.ts`, açıklamalar `features/_components/feature-catalog.ts`.
- **Sektör sayfaları:** `SolutionPageLayout` (`SolutionPageContent`); her sayfa sektöre özgü (QR'ı nereye koyarsınız, ne sormalısınız, `SECTOR_PLATFORMS`, şablonlar, gizlilik notu, ≥5 SSS). `solution-schema.ts` HowTo / hasOfferCatalog / areaServed üretmez. Kart verisi `solutions/_components/sector-directory.ts`. Etiket örnekleri panel kuralına uyar (ASCII harf, rakam, `-`, `_`, en çok 20 karakter). Ücretsiz QR oluşturucu PNG + A5 PDF (§24.3) sunar, tarama verisi tutmaz.
- **Konu bağları:** özellik ve sektör sayfasının altında "Bu konuda rehberler" (`RelatedGuides`, eşleme `src/lib/related-guides.ts`, test `tests/related-guides.test.ts`); blog yazısının sonunda konunun ürün sayfası (`featureForPost`). Yeni yazı ya da yardım makalesi eklenince eşlemeye ekle.
- **Şirket sayfaları:** JSON-LD organizasyonu yalnız `@id` ile anar (AboutPage, ContactPage, Blog, BlogPosting); /blog searchParams okumaz (kategori filtresi istemcide).
- **Yardım merkezi:** `src/lib/help-articles.ts` TR/EN tek `pair()` çağrısıyla; api-webhook kategorisi ve var olmayan özellikleri anlatan 13 makale kaldırıldı, eski adresler `next.config.ts`'te en yakın makaleye 308. `tests/help-articles.test.ts` TR/EN eşliğini, iç bağlantıları ve kaldırılan adresleri korur. /help/search istemcide eşleşir (noindex).

**Ürün sahneleri (blog + pazarlama, 2026-11-30):** kodla çizilmiş, döngüde oynayan Buaze ekranları — 16 sahne: QR ile puan akışı, yanıt kutusu, Google profili, platform bağlantıları (resmi logolarla), sadakat kartı, QR menü, menü analitiği, anket, tavsiye skoru, Denetim Merkezi, puan analitiği, şube raporu, QR noktası raporu (`qr-report`), telefon bildirimi (`phone-alert`), mesai kartı + gün çizelgesi (`staff-hours`), personel paneli (`staff-panel`). Bileşenler `src/components/product-scenes/`: `scenes.tsx` (sunucu; `sample` ile örnek işletme: kafe / otel / klinik / kuaför / mağaza), `scene-copy.ts` (her sahnenin TR/EN başlık + metni — blog altyazısı ve sayfa metni aynı kaynaktan), `ProductScene.tsx` (`number` verilirse numaralı blog figürü, verilmezse altyazısız sayfa sahnesi), `FigureFrame.tsx` (istemci: ekrandayken oynar, ilk görünüşte baştan başlar, duraklat düğmesi WCAG 2.2.2, "Örnek ekran" rozeti, sahne `aria-hidden`), `SceneShowcase.tsx` (sayfalarda "metin + sahne" satırları, sırayla yer değiştirir), `scenes.css` (her sahne `--bf-d` uzunluğunda tek zaman çizelgesi; animasyonlu öğe `bf-a` taşır; taban stil = bitmiş ekran, hareket azaltmada animasyon yok; `@container (max-width: 560px)` ikincil öğeleri `bf-narrow-hide` ile gizler — kap sorgusu iç genişliği ölçer). Kullanıldığı yerler: blog (`src/lib/blog-figures.ts` `PLACEMENT_GROUPS`: TR + EN slug → n'inci `<h2>` bölümünün ilk paragrafından sonra, 0 = ilk başlıktan önce; içerikte `[[figure:<anahtar>]]` varsa varsayılanlar kapanır; `BlogPostView` sahneleri `.rt-prose` DIŞINDA çizer), ana sayfa (platform bölümü, "Yorumların ötesinde" sekmeli turu: sadakat / QR menü / anket / denetim), özellik sayfaları (`FeaturePageLayout` `scenes` prop'u → "Ekranda nasıl görünür?" bölümü, adımlardan sonra), sektör sayfaları (`SolutionPageLayout` `scene` prop'u, "Nasıl çalışır" adımlarının altında, sektörün örnek işletmesiyle) ve entegrasyonlar sayfası. Yeni sahne: `BLOG_FIGURE_KEYS` + sahne bileşeni + `SCENES` girdisi (`ProductScene.tsx`) + `SCENE_COPY` + CSS bölümü. Sahne içinde `.bf-x span {…}` gibi geniş seçici yazma (`.bf-logo`, `.bf-btn`, `.bf-swap`'ı ezer; `> div > span` ya da `:not()` kullan); akış içindeki `<span>` çubuklarına `display: block` ver; örnek veri "Örnek …" adıyla, isimli kişi ve rakam vaadi yok.

**Paylaşım görseli (2026-12-28):** `scripts/generate-og-images.mjs` hepsini çizer: grafit zemin, solda sayfanın H1'i (Clash Display) + altında lime nabız çizgisi, sağda 36 px köşeli çerçevede sayfanın fotoğrafı. Sayfa başına `public/images/og/{tr,en}/`, görseli olmayan sayfalar (hukuki metinler) `open-graph-{tr,en}.png`, paylaşılan değerlendirme bağlantısı (`/r`) `open-graph-rating-{tr,en}.jpg`. Adreslere `?v=OG_VERSION` eklenir (`src/lib/seo/og-version.ts`); tasarım değişince artır, yoksa sosyal ağlar eskisini gösterir. Elle görsel ekleme. Yayından sonra Facebook Sharing Debugger / LinkedIn Post Inspector'da yeniden çek.

**Yapma:** sayfaya sahte "canlı" sayaç, isimli alıntı, müşteri logosu, mühür ekleme; yeni posta kutusu adı yazma; HowTo'yu görünür adım olmadan ekleme; SoftwareApplication / AggregateRating ekleme; pazarlama sayfasında `headers()/cookies()/searchParams` okuma (§35.12.3).

## §52 — Kök düzenler ve `<html lang>` (kanonik, 2026-11, Stage 173)

`src/app/layout.tsx` yok; her üst düzey bölümün kendi kök düzeni var, hepsi aynı kabuğu kullanır: `src/components/root/RootHtml.tsx` (`<html>/<body>`, `globals.css`, `fonts.ts`, ConditionalAnalytics, çerez bandı, Speed Insights + Analytics). Metadata varsayılanları ve viewport `src/lib/root-metadata.ts` (`buildBaseMetadata`, `APP_METADATA`, `siteIcons`, `ROOT_VIEWPORT`).

- **Neden**: tek kök düzen `[locale]`'in üstünde kaldığı için dili bilemiyordu (`headers()` okumak ISR'ı bozar, §35.12.3); /en sayfaları sunucudan `lang="tr"` geliyordu ve yalnız JS ile düzeltiliyordu. Artık `src/app/[locale]/layout.tsx` kök düzendir ve `<RootHtml lang={locale}>` basar.
- **Kök düzenler** (2026-11: Dodo dönüş adresi için duran locale'siz `dashboard` kök düzeni ve `/dashboard/account` yönlendirmesi silindi): `[locale]` (lang = locale), `admin` (lang = `ADMIN_LOCALE` çerezi; düzen zaten çerez okuyor), `r`, `menu`, `s`, `embed`, `audits`, `mesai` (§68, `secure`), `personel` (§69, `secure`, dil kendi çerezinden), `(root)` (`/` yönlendirmesi) — bunlarda lang `tr`. `billing/[locale]` (§44.4): `<RootHtml lang={locale} secure>` — analitik, çerez bandı ve Vercel betikleri yok, middleware nonce CSP. `/r/[slug]` dili istemcide seçtiği için `<html lang>`'ı kendisi günceller.
- **404**: `app/not-found.tsx` yerine `app/global-not-found.tsx` (`experimental.globalNotFound`, kendi `<html>`'i; /en için `langFromPath` küçük betiği). `notFound()` çağıran bölümlerin kendi `not-found.tsx`'i var (`[locale]`, `r`, `embed` → `BrandedNotFound`; `admin`, `menu/[slug]`, `s/[slug]`, `audits/[token]` kendi tasarımları). Hiçbiri `headers()/cookies()/searchParams` okumaz. Global 404 bir kez statik üretildiği için istenen adresi bilmez: `BrandedNotFound detectLocaleOnClient` Türkçe başlar, dili mount sonrası adresten seçer (ilk render'da adres okumak React #418 hidrasyon hatası verir).
- **Gezinme**: iki farklı kök düzen arasında geçiş tam sayfa yüklemesidir (Next.js); /tr ↔ /en aynı kök düzende kalır.
- **Yapma**: `src/app/layout.tsx` geri ekleme (tüm kök düzenler iç içe `<html>` olur); yeni üst düzey bölümü kök düzensiz bırakma (derleme "missing root layout" ile durur) — `RootHtml` + `buildBaseMetadata` + `ROOT_VIEWPORT` ile 15 satırlık düzen ekle; `RootHtml`'e `<head>` yazma (kaynak ipuçları `react-dom` `prefetchDNS` ile).

## §53 — Google Business Profile: kiracı kilidi ve yorum widget'ı (kanonik, 2026-11)

Google'ın Business Profile API onayı yalnız **"hizlakirala" Google Cloud projesine** (proje no `899672574996`) ve o şirketin kendi işletmesine ait. Bu onayla başka işletmelere hizmet verilemez; özellik çok kiracılı kuruldu ama yalnız izinli kiracılara açık.

- **Kiracı kilidi** (`src/lib/gbp-access.ts`): `GBP_ALLOWED_TENANTS` = sahibin giriş e-postası, sahip kullanıcı id'si veya işletme slug'ı (her biri sahibin tüm workspace'ini açar); `*` = herkes (yalnız Google onayı diğer işletmeleri kapsadığında); boş = kimse. Kiracı = workspace sahibi; ekip üyesi sahibinin kiracısını alır, `admin:<id>` satırları asla kiracı değildir. Kontrol sunucuda üç yerde: connect + callback (403 / `?google=tenant-not-allowed`), `getFreshGoogleAccessToken` (her Business Profile isteği → `GOOGLE_TENANT_NOT_ALLOWED`, 403), herkese açık widget. Owner status `replyAvailability: 'coming_soon'` döner, UI bağlan düğmesi yerine "Yakında" gösterir. Places API (arama/profil) bu kilide bağlı değildir.
- **Token**: `google_integrations.client_id` tokenı veren OAuth istemcisini tutar; `GOOGLE_CLIENT_ID` ile uyuşmaz ya da NULL ise `invalid_reason='client_changed'` + yeniden bağlanma. `invalid_grant` / `invalid_client` / `unauthorized_client` → `invalid_reason='revoked'`, refresh token silinir, satır ve yorum önbelleği kalır ("kopuk"). Yeni OAuth bu alanları temizler. Proje değişimi = yalnız `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` değişir. Tek denemelik yenileme saf fonksiyon: `requestGoogleTokenRefresh`.
- **Kota**: tüm kiracılar tek proje kotasını paylaşır. `googleBusinessFetch` her denemeden önce global dakika bütçesi alır (`gbp:global`, `GBP_GLOBAL_RPM`, varsayılan 120, en çok 300). Tam senkron yalnız kuyrukta; sayfa girişinde yalnız en yeni sayfa çekilir (§54 "Sayfa girişi"): `google-reviews-refresh` cron'u (Coolify `*/15`, en çok 20 işletme/tur, 2 sn ara) sırası gelen işletmeyi yeniler; başarıda sonraki deneme 6–12 saat (işletme id'sinin hash'iyle sabit), hatada 15 dk × 2^(n−1) (en çok 12 sa, Retry-After'dan kısa değil), kişi gerektiren durumlarda 12 sa; 429/403'te tur kesilir. Hata son başarılı veriyi silmez.
- **Veri** (`google_review_caches`, `src/lib/google-review-showcase.ts`): yalnız reviewId, yorumcu adı + https foto URL'si, yıldız (ONE..FIVE → 1..5), yorum metni (değiştirilmeden), oluşturma/güncelleme zamanı, işletme yanıtı, ortalama, toplam; widget için en yeni 100 yorumun normalize kopyası (tüm yorumlar `google_reviews`'ta, §54). Seçim yalnız gösterimde (`pickDisplayReviews`: metinliler önce, yeniden eskiye; puana göre gizleme yok).
- **Bağlantıyı kesme** (`/api/integrations/google/disconnect`): Google'da revoke (`revokeGoogleToken`) + satır + sahibin işletmelerinin yorum önbelleği ve AI yanıt taslakları silinir. Hesap silme restoranlarla birlikte önbelleği siler.
- **Widget**: `/embed/{slug}/google?theme=light|dark&limit=1..10&lang=en` — yalnız önbelleği okur, "Google yorumları" başlığı + "Google'da tümünü gör". Owner kodu Ayarlar → Web sitesi'ndeki `GoogleReviewsEmbedCard`'dan alır. **JSON-LD yok**: Google'ın yorum snippet kuralları başka siteden toplanan yorumların `AggregateRating`/`Review` ile işaretlenmesini yasaklar.
- **Admin**: `GET /api/admin/google-business/status` (client id'nin proje numarası + onaylı proje mi, açık kiracılar, bağlantı durumları, kuyruk, kota hataları); `POST /api/admin/restaurants/[id]/google-reviews` `{action:'locate', locationName?}` (sahibin bağlantısıyla hesap/konum bulur, tek konum otomatik seçilir) veya `{action:'refresh'}`. İkisi de superadmin, işletme başına 6/dk.
- **Gizlilik metni**: `src/lib/legal/templates/gizlilik.ts` §11 (TR + EN) önbellek, alanlar, 6–12 saat, silme ve Limited Use'u anlatır. DB'deki yayımlı kopya eskiyse admin → Hukuki metinler → "Varsayılana dön".
- **Yapma**: tam senkronu sayfa isteğine bağlama (tam senkron: kuyruk, admin `refresh`, owner'ın hız sınırlı elle senkronu; sayfa girişi yalnız `recent`, §54); kiracı kontrolünü yalnız UI'da yapma; Google yorumlarını yapılandırılmış veriyle işaretleme; `client_id`'siz token'ı geçerli sayma.

## §54 — Google yorum yanıt kutusu, tam senkron ve toplu yanıt (kanonik, 2026-11)

`/[locale]/dashboard/google-reviews` Google bağlı ve konum seçiliyken bir **yanıt kutusudur**: tek satırlık özet (puan, toplam, yanıtsız, yanıt oranı, son senkron), katlanır "Analiz", filtreler, liste. Gelen kutusu yalnız bu sayfadadır (2026-12-28; Google İşletme Profili'nde artık yok). Kod `src/components/dashboard/google/inbox/*`; eski tam görünüm (`ReviewCard`, `KpiTile`, sabit hızlı şablonlar) silindi.

- **Veri**: `google_reviews` (işletme + `reviewId` tekil). Sayfa YALNIZ bu tabloyu okur (`GET …/google/business/inbox`, `…/inbox/stats`); Google'a sayfa açılışında gidilmez. Doldurma `refreshGoogleReviewCache` (§53 kuyruğu): `collectAllReviewPages` `nextPageToken` ile en çok 40 sayfa (2.000 yorum), `persistReviewSync` 200 satırlık tek SQL `INSERT … ON CONFLICT DO UPDATE`. Yanıt alanları her senkronda Google'dan yazılır (Google'da verilen/silinen yanıt yansır). Google'ın artık döndürmediği satırlar yalnız TAM geçişten sonra silinir; yarım geçiş (kota) silmez. Hiç satır yokken sayfa bir kez `POST …/reviews/sync` ister (yazma yetkisi, işletme başına 3/10 dk).
- **Çeviri**: `comment` Google'dan geldiği gibi saklanır; `splitGoogleTranslation` "(Translated by Google)" / "(Original)" (TR işaretleri dahil) ile `originalText` + `translatedText` ayırır. Arama, dil tespiti, kelime analizi yalnız `originalText`; çeviri kartta küçük ve katlanır.
- **Tekil yanıt**: `POST/DELETE …/reviews/reply` → Google + `recordReplyOnReview` + AI taslağı silinir + `owner.google.review.reply[_delete]` denetim kaydı. Başarıda kutu kapanır, "İşletme yanıtı" (Düzenle, Sil) görünür, sayaçlar `applyReplySent` ile anında; "Yanıtsız"da kart animasyonla çıkar, sıradakine odak. Hata: kutu açık kalır, satır içi hata + "Tekrar dene". Kısayollar: J/K, R, /, ⌘/Ctrl+Enter gönder, ⌘/Ctrl+Shift+Enter gönder ve sonrakine geç. Sorumluluk onayı her gönderimde (§45).
- **Toplu yanıt**: yalnız yanıtsız 4–5★ (`isBulkEligible`, sunucu da zorlar); 1–3★ tek tek. Akış: seç ("Önerilen: yanıtsız 4-5★", "Tümünü seç (filtredekiler)" en çok 100) → `…/reviews/bulk-drafts` (10'arlı, açılışlar tekrar etmesin diye `avoidOpenings`) → düzenle/çıkar → tek sorumluluk onayı → `…/reviews/bulk-reply` (her madde risk kapısı + yasaklı ifade + kuyrukta mı kontrolü; biri bile hatalıysa iş oluşmaz, sorunlar madde madde döner) → `google_reply_jobs` + `_items`. Gönderici `runReplyQueue` (`src/lib/google-reply-queue.ts`, saf, testli): kira (lease), sıralı + 250 ms ara, her gönderimden önce Update kotası (`gbp:update:min` 300, `gbp:update:day` 10.000; gün dolunca iş `paused`), 429/5xx/ağ → üstel geri çekilme (Retry-After'a uyar, en çok 5 deneme, 429 çalışmayı bitirir), yanıtı olan yorum atlanır (idempotent), bağlantı kopunca `paused`. Çalıştırma: oluşturma isteğinden sonra `after()`, sayfanın 1,5 sn'lik ilerleme sorgusu (kira düşmüşse yeniden başlatır) ve `google-reviews-refresh` cron'u (`resumeReplyJobs`). Denetim: iş başında onay (`bulk_reply_start`), her gönderimde metin (`bulk_reply_sent`).
- **AI ve ayarlar**: `restaurants.google_reply_settings` (`readGoogleReplySettings`, NULL = varsayılan; zod şeması yalnız route'ta): ton (samimi/resmi), uzunluk, hitap (siz/sen), ilk adla hitap, imza, yasaklı ifadeler (gönderim sunucuda reddedilir: `BANNED_PHRASE`). Taslak `generateGoogleReviewDraft`: yorumun dilinde (Rusça → Rusça; metinsizde işletme dili), yorumdaki somut şeye değinir, 1–3★'da özür + somut adım; metinsiz 4–5★ AI'sız çeşitli kısa teşekkür. Taslak yalnız owner gönderince ya da owner'ın açtığı otomatik yanıtla gider. Şablonlar `ReplyTemplate` (§38.258) + `{ad}` / `{işletme}` (`fillReplyTemplate`).
- **Analiz**: `computeInsights` tüm satırlardan; yanıt süresi son 30 gün vs önceki 30 gün, kısalırsa "daha hızlı" yeşil ↓ ve eksi işaret, uzarsa kırmızı ↑ ve artı (`formatChangePct`).
- **Son savunma**: `updateGoogleReviewReply` gönderimden önce `checkReplyRisk` çalıştırır (bağlantılar hariç; onları route'lar işletme host'larıyla kontrol eder) ve riskli metinde `ReplyContentBlockedError` fırlatır; Google'a hiç istek gitmez. Tekil route 400 `CONTENT_BLOCKED`, kuyruk maddeyi yeniden denemeden `failed` yapar.
- **1–3★ onay kuralı** (`src/lib/reply-approval.ts`, 2026-11-25): `updateGoogleReviewReply` dördüncü parametre `{ rating, approval }` ister; puanı 3 ve altı (ya da bilinmeyen) yoruma `approval` (`actorId` + `approvedAt`) olmadan Google'a istek gitmez (`ReplyApprovalRequiredError`). Tekil route gönderen kişiyi onay olarak verir ve audit kaydına `rating` + `lowRatingApproval` yazar; toplu kuyruk her zaman `approval: null` verir (madde `APPROVAL_REQUIRED` ile başarısız, yeniden denenmez). Otomatik yanıt 1–3★'ı yalnız "Tüm puanlar" kapsamında, bu seçimi yapan kişinin kayıtlı onayıyla gönderir (aşağıda). Aktivite akışında yanıtı gönderen kişi yazar ("Ayşe AI taslağını onaylayıp gönderdi"), AI yalnız "yanıt taslağı hazırladı". Embed widget'ı ve yanıt kutusu orijinal metni gösterir, Google çevirisi "Çeviriyi göster" ile açılır.
- **Sayfa girişi (2026-11-26, kullanıcı talebi)**: Google Yorumları sayfası açılınca yanıt kutusu `POST …/reviews/sync { trigger: 'page' }` gönderir (her panel okuyucusu; ilk yüklemede, işletme başına bir kez). Sunucu son başarılı senkron 2 dk'dan yeniyse Google'a gitmez (`fresh`), işletme başına 6/10 dk (aşılırsa sessiz `throttled`), sonra `refreshGoogleReviewCache(id, now, { mode: 'recent' })`: yalnız en yeni sayfa (50, `updateTime desc`), silme yok, widget anlık görüntüsü birleştirilir (`mergeShowcase`), kuyruğun `nextAttemptAt`'i değişmez; ilk sayfa listenin tamamıysa tam geçiş sayılır. Yeni yorum gelirse liste yenilenir ve "N yeni Google yorumu geldi." görünür. Hiç satır yoksa (ilk bağlantı) eskisi gibi tam senkron (yazma yetkisi). Hatalar sessiz, yalnız `GOOGLE_REAUTH_REQUIRED` bağlantı uyarısı açar.
- **Yeni yorum maili (2026-11-26)**: `google_reviews.notified_at` NULL = yeni. `persistReviewSync` `RETURNING (xmax = 0)` ile eklenen satırları sayar; işletmenin İLK içe aktarımı `notified_at` dolu yazılır (bağlanınca eski yorumlar maillenmez). Ekleme olunca `notifyNewGoogleReviews(id)` (`src/lib/google-review-alerts.ts`): satırları tek `UPDATE … RETURNING` ile sahiplenir, 1–3★ ve son 3 gün içindekiler için (`shouldMailGoogleReview`) `lowRatingEmail` tercihine bakarak "Google yorumu geldi" maili gönderir (`sendFeedbackNotification({ source: 'google' })`), başarısızda satırı geri bırakır. Çağrı yerleri: kuyruk turu (her işletmeden sonra), sync route ve admin refresh (`after()`). Saatlik `google-reviews-alert` cron'u artık Google'a gitmez, yalnız bekleyen satırları tekrar dener (`notifyPendingGoogleReviews`). Migration eski cron'un konum filigranından (`lastReviewNotifiedAt`) yeni satırları bekleyen bırakır.
- **Kaynak etiketi (2026-11-26)**: düşük puan / yeni yorum maillerinde konu ve rozet kodda (`src/lib/email/review-source.ts`, admin metni değiştiremez): Google → "Google yorumu geldi · Düşük puan 2★ · İşletme", QR formu → "Buaze yorumu geldi · …"; gövdede kaynak çipi (Google mavisi / lime) ve doğru gelen kutusu bağlantısı. `/api/feedback` `source: 'buaze'` geçer.
- **Otomatik yanıt (2026-12-20, kullanıcı kararı)**: yanıt kutusunda "Otomatik yanıt" düğmesi → `AutoReplyDialog` → `GET/PUT …/google/business/auto-reply` (yazma yetkisi + bağlı konum; açarken ya da kapsamı değiştirirken sorumluluk onayı `confirmResponsibility: true`, yoksa 400 `CONSENT_REQUIRED`; Pulse AI kapalıysa 403 `PULSE_AI_DISABLED`; denetim `owner.google.auto_reply.update`). Kolonlar `restaurants.google_auto_reply_since` (NULL = kapalı; açıldığı an), `_scope` (`positive` varsayılan | `all`), `_by` + `_confirmed_at` (onaylayan kişi ve an). **Yalnız açıldıktan sonra yazılan yorumlar** (`create_time >= since`) yanıtlanır; kapatıp açmak yeni pencere başlatır, aradaki yorumlar elle kalır; Google bağlantısını kesmek ya da başka konum seçmek ayarı kapatır. İşleyici `processGoogleAutoReplies` (`src/lib/google-auto-reply.ts`, kurallar `google-auto-reply-rules.ts`): satırları `google_reviews.auto_reply_status` ile tek `UPDATE … FOR UPDATE SKIP LOCKED … RETURNING` sorgusuyla sahiplenir, yanıt ayarlarıyla taslak yazar (her zaman `GoogleReviewAiDraft`'a da kaydedilir), `planAutoReply`: 4–5★ gönderilir; 1–3★ `positive`'de taslak (`drafted`/`NEEDS_APPROVAL`, owner tek dokunuşla gönderir), `all`'da gönderilir; metinli yorum ya da 1–3★ için AI yoksa genel şablon gönderilmez (`AI_UNAVAILABLE`); yasaklı ifade ve risk kapısı (kelime listesi + AI moderasyonu + işletme host'ları) `blocked`. Gönderim mevcut kuyrukta `google_reply_jobs.kind = 'auto'` işiyle (kota, geri çekilme, idempotent; `confirmedAt` = onay anı); gönderici her maddede canlı ayarı yeniden okur (kapalıysa `AUTO_REPLY_OFF`), 1–3★'a onay olarak `autoReplyApproval` verir; başarı `auto_reply_status = 'sent'` + denetim `owner.google.review.auto_reply_sent`. Kişi bir yorumu yanıtlarsa (`recordReplyOnReview`) o yorum bir daha otomatik yanıtlanmaz (`skipped`/`MANUAL`, düzenlenen otomatik yanıt da kişinin olur); kapatınca kuyruktaki yanıtlar gönderilmez (`cancelPendingAutoReplies`). Çağrı yerleri: merkezi kuyruk (açık işletmeler `AUTO_REPLY_REFRESH_MS` ≈ 14 dk'da bir tek sayfa, 6–12 saatte bir tam geçiş; `google_review_caches.full_fetched_at`), sayfa/elle/admin senkronu (`after()`, uyarı mailinden sonra), saatlik `google-reviews-alert` güvenlik ağı (`processPendingAutoReplies`). Yanıt kutusu bandı yalnız toplu işleri gösterir (`kind: 'bulk'`); kartta "Otomatik" çipi ve bekleyen durum satırı (`autoReplyStatusLabel`). Pazarlamada özellik olarak satılmaz; yalnız "taslak siz göndermeden gitmez" cümlesinin yanında istisna olarak, erişim onayıyla birlikte anılır (§51).
- **Yapma**: sayfa açılışında tam senkron (tüm sayfalar) çekme ya da `fresh` penceresini kaldırma; yarım senkronda satır silme; 1–3★'ı toplu gönderime alma; taslağı owner'ın açmadığı bir yoldan otomatik gönderme; otomatik yanıtı ayar açılmadan önce yazılmış yoruma uygulama; AI'sız genel şablonu metinli yoruma otomatik gönderme; `comment` metnini değiştirme; bir isteğin içinde 100+ yanıtı senkron gönderme (kuyruğu kullan).

## §55 — Kendi PostgreSQL'imiz: Supabase'ten çıkış (kanonik, 2026-11-24)

Sunucu Frankfurt'ta (Coolify, Vultr), Supabase veritabanı Virginia'daydı: her sorgu ~95 ms (en iyi bağlantı modunda bile). Veritabanı artık aynı sunucuda; sorgu ~1 ms. Firebase Google girişi değişmedi. Ayrıntılı işletim adımları README "Veritabanı ve yedekler".

- **Veritabanı**: Coolify → Buaze → `buaze-postgres` (`wgnqbhlzm6nbftv3qqkvzxv3`), `postgres:17-bookworm`, yalnız `coolify` iç ağı (dışa port yok), kalıcı volume, parola Coolify'da. `DATABASE_URL` (`…?connection_limit=10&pool_timeout=20`) ve `DIRECT_URL` bu adres. `resolveDatabaseUrl` (§14.1) yalnız Supabase adresinde devreye girer; burada etkisiz.
- **Sıralama (collation)**: `buaze` veritabanı ICU `en-US`, Supabase ile aynı (metin sıralaması değişmedi). Coolify'ın `postgres_initdb_args`'ı uygulanmadı: sunucunun `postgres` / `template1` veritabanları libc `en_US.utf8`. Bu yüzden veritabanını yeniden kurarken `restore.sh` kullan (açıkça ICU `en-US` ile oluşturur) ya da `CREATE DATABASE … TEMPLATE template0 LOCALE_PROVIDER icu ICU_LOCALE 'en-US'`; sonra `select datlocprovider, datlocale from pg_database` ile kontrol et.
- **Taşıma sonucu (2026-11-25 00:12–00:21 UTC, ~6 dk bakım)**: 84 tablo / 7.709 satır Supabase ile birebir (sayı + satır özeti), 51 migration, Google token'ları çözülüyor, Supabase'e 45 sn boyunca sıfır yazma. Sunucu içinden ölçüm (medyan): `select 1` ~101 → 1 ms; owner panel TTFB ~300 → ~20 ms; `/api/feedback` 991 → 8 ms, `/api/feedback/counts` 695 → 6 ms, Google yanıt kutusu API 991 → 8 ms; admin panel TTFB ~210 → ~12 ms. Yeniden başlatmadan hemen sonraki ilk analitik isteği AI tema önbelleği (süreç belleğinde) boş olduğu için ~2 sn sürer, sonra ~40 ms.
- **Şema**: yalnız `public` taşındı (Supabase'in auth/storage/realtime/vault şemaları uygulama verisi değil). Migration geçmişindeki RLS politikaları `anon` / `authenticated` rollerini andığı için bu iki rol (NOLOGIN, yetkisiz) sunucuda var; uygulama sahip rolüyle bağlanır, politikalar ona uygulanmaz. Sıfırdan kurulan her veritabanında (yerel dahil) migration'lardan önce bu iki rol oluşturulmalı (`scripts/db-migration/restore.sh` yapar).
- **Dosyalar**: `stored_files` (Prisma `StoredFile`, bytea) + `GET /files/[...path]` (yıl boyu immutable cache, yalnız raster tipler, `nosniff`, CSP `sandbox`) + `saveFile()`. `/api` dışında: paylaşım görselleri tarayıcılar ve sosyal ağlar tarafından çekilebilsin. Her veritabanı yedeği dosyaları da içerir.
- **Canlı akış**: `POST /api/feedback` → `publishFeedbackCreated` (`src/lib/live-events.ts`, süreç içi olay yolu; yalnız ad, puan, platform, tarih, işletme, KVKK onayı; e-posta / telefon / IP / yorum asla) → `GET /api/realtime/activity` (SSE, `retry: 5000`, 25 sn ping, 30 dk sonra kapanır ve tarayıcı yeniden bağlanır, kapsam dışı işletme yok sayılır, işletme yoksa 204) → `useRealtimeActivity` (`EventSource`). Tek uygulama örneği varsayımı; birden çok örneğe geçilirse olay yolu Postgres `LISTEN/NOTIFY`'a taşınmalı.
- **Bakım modu**: `MAINTENANCE_MODE=1` (Build + Runtime) ile deploy → `next.config.ts` `beforeFiles` rewrite her isteği (sayfa, API, konteyner içi cron, webhook) `/api/maintenance` 503'üne gönderir; `/api/health` ve `_next` açık. Derlemeye gömülür: açmak bir deploy. Kapatmak için yeniden derlemek gerekmez: env'den silip bakım öncesi imaja `rollback` (Coolify, ~1 dk). Kapalıyken maliyeti yok.
- **Veritabanı değiştirme sırası** (taşıma ve geri dönüş aynı): bakım derlemesi → kopyala + `verify.sh` → env (`DATABASE_URL`, `DIRECT_URL`, prod + preview) → `MAINTENANCE_MODE` sil → bakım öncesi imaja `rollback` (Prisma adresi çalışma anında okur; bakım derlemesi bakım öncesi imajdan farklı bir commit olmalı, yoksa Coolify aynı commit etiketini ezer) → sonra normal bir deploy derlemenin yeni veritabanına ulaştığını kanıtlar (derleme `prisma migrate deploy` + ön render yapar; `validate-env.js` sonucu imajdaki `.build-db-probe.json`'a yazar).
- **Yedek**: Coolify günlük `pg_dump` 03:30 UTC, sunucuda 14 gün / 14 kopya. Sunucu dışı kopya (R2 / B2) kullanıcının hesabını bekliyor (README). Geri yükleme önce geçici bir Coolify veritabanına `import` + `verify.sh` ile denenir.
- **Betikler** (`scripts/db-migration/`, uygulama konteynerinde Coolify zamanlanmış görevi olarak; bağlantı adresi / token yazdırmaz; çıktılar `/app/ops-data` volume'ünde): `dump.sh`, `restore.sh` (tek işlem, `--exit-on-error`), `verify.sh` (her tablo: satır sayısı + sıralamadan bağımsız satır özeti; iki tarafta `extra_float_digits = 1`, çünkü Supabase oturumları 0 ile 15 haneli ondalık yazar ve aynı değer farklı metne döner), `check-migrations.sh`, `check-tokens.mjs` (Google token'ları `ENCRYPTION_KEY` ile çözülür mü), `files-copy.mjs`, `rewrite-urls.mjs`, `shadow-check.sh` (uygulamanın ikinci kopyası 3001'de yeni veritabanıyla: sayfalar, dosyalar, canlı akış, süreler), `measure.mjs`, `rehearse.sh`, `cutover-copy.sh`, `rollback-copy.sh`. Çalışma imajında `postgresql-client` 17 ve `curl` var (`Dockerfile`).
- **Derleme**: Coolify "Dockerfile" build pack (depo kökü). Derleme `prisma migrate deploy` + ön render için veritabanına bağlanır; Coolify Dockerfile derlemesini `--network host` + iç ağdaki her konteyner için `--add-host` ile yapar. Railpack derlemesi bu adı çözemiyor (`ENOTFOUND`, `.build-db-probe.json` ile görüldü), bu yüzden bırakıldı. "Use Docker Build Secrets" açık: derleme değerleri RUN adımına bağlanır, imaj geçmişine yazılmaz. Sağlık kontrolü `/api/health` (curl): yeni konteyner sağlıksızsa eskisi kalır; Railpack ile derlenmiş eski bir imaja rollback etmeden önce sağlık kontrolünü kapat (o imajlarda curl yok).
- **Supabase geri dönüş penceresi**: 2026-12-08'e kadar Supabase dokunulmadan bekler; geri dönüş `rollback-copy.sh` + env (README). Sonra: `@supabase/supabase-js` ve `SUPABASE_*` / `NEW_DATABASE_URL` env'leri kaldırılır.
- **Yapma**: yeni migration'a Supabase'e özgü SQL (`auth.*`, `supabase_realtime`, `to anon`) yazma; dosyayı konteyner diskine yazma (küçük dosya → `saveFile`, büyük dosya için ayrı karar); `MAINTENANCE_MODE`'u açık unutma; veritabanını dışa açma (yönetim için Coolify veya geçici zamanlanmış görev).

## §56 — Panel hızı ve Coolify Redis (kanonik, 2026-11-25)

Taşımadan sonra panel API'leri sunucuda 6–11 ms idi ama tarayıcıda 600 ms'ye çıkıyordu. Ölçülen sebep: sayfa yüklenirken kenar menüdeki ~13 `<Link>` aynı anda prefetch ediliyor (her biri dashboard layout'unu sunucuda render eder), tek Node sürecini meşgul edip sayfanın kendi API çağrılarını 80–160 ms'ye çıkarıyordu; üstüne Google Yorumları sayfasında status → inbox zinciri ve her sayfada bildirim zilinin yorum listesi isteği vardı.

- **Server-Timing** (`src/lib/server-timing.ts`): `withServerTiming(handler)` → `auth`, `db` (Prisma `$extends` ile, çakışan sorgular bir kez), `ratelimit`, `google`, `total`. Panel GET uçları (`getPanelActorFromRequest` / `gateGoogleReviewRoute` kullananlar) sarılı: `export const GET = withServerTiming(handleGET)`. Yeni panel GET ucu da böyle yazılır. Başlığa yalnız süre yazılır. `server-timing.ts` `node:async_hooks` içerir: istemci bileşeninden import edilen modüle (ör. `google-places.ts`) koyma, sarmalamayı sunucu tarafında yap.
- **Prefetch**: panel kabuklarında (`UserDashboardShell`, `AdminSidebar`, `AdminMobileNav`) `Link` = `src/components/navigation/IntentLink` (prefetch yalnız üzerine gelme / odak / dokunma anında). Owner kabuğu ana bölümleri (`/dashboard`, yorumlar, Google, analitik) sayfa boşa çıkınca sırayla prefetch eder (`useIdlePrefetch`, 2,5 sn sonra, 400 ms arayla; Save-Data / 2G'de yok). Kabuğa yeni `next/link` import etme.
- **Bildirim zili**: açılışta yalnız `/api/feedback/counts?only=lowUnread`; 5'lik liste zil açılınca.
- **Google Yorumları sayfası**: sunucu, `?restaurantId` (yoksa ilk işletme) için `loadGoogleBusinessStatus` (`src/lib/google-business-status.ts`) + yanıt kutusu hazırsa `loadGoogleInboxPage` (`src/lib/google-inbox-page.ts`, varsayılan filtre, 20 satır, sayaçlar `summary`'de) hazırlar; istemci aynı işletmeye düşerse hiç istek atmadan çizer. Route'lar aynı loader'ları kullanır (tek sorgu kaynağı).
- **Yanıt kutusu önbelleği**: React Query (`['google-inbox', restaurantId, filtreSorgusu]`, 15 sn taze). Filtresiz listede diğer iki sekme arka planda çekilir, sekme değişimi önbellekten anında; önbellekte yoksa iskelet (boş durum metni değil). Yanıt gönderme / silme / senkron / toplu iş sonrası diğer filtrelerin sayfaları atılır ve yeniden çekilir. Analiz, toplu yanıt ve ayarlar penceresi `next/dynamic` ile açılınca yüklenir.
- **Coolify Redis** (`buaze-redis`, uuid `tttlbd5px7d0svw1crdndn69`, `redis:7.2-alpine` — BSD lisanslı son sürüm, iç ağ, `/data` kalıcı volume, AOF, 256 MB LRU, güçlü parola): `REDIS_URL` (yalnız runtime). `src/lib/redis.ts` tek ioredis istemcisi: kuyruk yok, 1 sn bağlantı / 300 ms komut süresi; Redis'e ulaşılamazsa istek beklemez, bellekteki sayaçla devam eder (dakikada en çok bir uyarı satırı). Kullananlar: `rateLimit()` (kayan pencere, tek Lua çağrısı, anahtar `bz:rl:<max>:<window>:<key>:<bucket>`; AI kotaları ve Google proje kotası `gbp:*` dahil) ve ROI içgörü önbelleği. `instrumentation.ts` bağlantıyı açılışta kurar. Redis yedeklenmez (yalnız sayaç ve kısa ömürlü önbellek).
- **Upstash**: `REDIS_URL` varken kullanılmaz; `KV_REST_API_*` env'leri ve `@upstash/*` paketleri 2026-12-09'a kadar geri dönüş için duruyor (geri dönüş: Coolify'da `REDIS_URL`'i sil + yeniden başlat). 9 Aralık temizlik hatırlatmasında kaldırılacaklar listesinde.
- **AI tema önbelleği**: `ai_theme_cache` tablosu (yalnız AI çıktısı). 1 saat taze; 7 güne kadar eski sonuç anında gösterilir ve arka planda yenilenir. `getCachedThemes` artık async.
- **Embed widget'ı**: `/embed/{slug}/google?theme&limit&lang` next.config `beforeFiles` rewrite ile (middleware rewrite ISR önbelleğini atlıyor) `/embed/{slug}/google/{theme}-{limit}-{lang}` yoluna çevrilir (`src/lib/embed-variant.ts`); sayfa ISR, `revalidate = 600`. Yeni seçenek eklerken `embed-variant.ts` ve testini güncelle.
- **Ölçüm**: `scripts/perf/page-load.mjs` (uygulama konteynerinde Coolify zamanlanmış görevi olarak; kısa ömürlü oturum açar, sonunda siler): API p50/p95 + Server-Timing ve Google Yorumları sayfa açılış simülasyonu (belge + prefetch + sayfa API'leri). `--bell-list` eski zil davranışını taklit eder.
- **Dışarıya bağımlı kalanlar** (2026-11-25): Firebase (Google girişi), Google API'leri (Places, Business Profile, OAuth), OpenAI / Anthropic (Pulse AI), Resend (e-posta), Sentry (hata izleme), PayNKolay (ödeme), reCAPTCHA Enterprise, Google Fonts (yalnız derleme anında; indirme başarısız olursa derleme düşer, yeniden deploy yeter), GTM / Yandex (çerez onaylı). Supabase ve Upstash yalnız geri dönüş penceresinde. Yedekler sunucu dışında değil (R2/B2 hesabı bekleniyor).
- **Yapma**: panel kabuğuna görünür-alan prefetch'i geri getirme; Redis'i istek yolunda zorunlu yapma (her çağrı bellek yedekli kalmalı); `REDIS_URL`'i build-time env yapma.

## §57 — Özellik analizi ve sadeleştirme (kanonik, 2026-11-25)

Canlı kullanım (2026-11-25, `scripts/ops/feature-usage.mjs`, yalnız sayılar): 12 işletme (10 restoran, 1 hukuk, 1 klinik), 46 sahip hesabı (son 30 günde oturum açan 3), son 30 günde 78 puan / 271 QR okutma / 69 platform yönlendirmesi (tümünün %99'u Google). Özel geri bildirim formu yalnız düşük puanda açılır: düşük puanlı 64 yorumun 25'inde (%39) iletişim bilgisi var (yüksek puanlıların hiçbirinde, çünkü form görmüyorlar); formun e-posta alanına neden bırakılması gerektiğini anlatan satır eklendi. Anket: 4 anket, toplam 4 yanıt (son yanıt Mayıs). Denetim: 2 tamamlanmış denetim (son Eylül). Menü: 4 işletme kategori açmış, 7 ürün. Panel sayfa ziyareti verisi yok (Vercel Analytics kapalı, §31.6).

- **Owner menüsü**: sol menüde günlük sayfalar (başlıksız: Panel, Yorumlar, QR kodları, Analitik), Yönetim (Google İşletme Profili, Modüller, Platform bağlantıları, İşletmeler) ve Araçlar (Müşteriler, Menü (klinikte yok), Sadakat kartı, Mesai takibi, Anketler, Denetim Merkezi, Kılavuz). Google yorumları Yorumlar'ın içinde, sayfa içi kaynak seçiciyle açılır. Arama, bildirim ve işletme seçici de menüdedir; menü daraltılınca üst satıra geçerler (§63). Hesabım, Faturalama, Bildirimler ve Yardım menünün altındaki kullanıcı kartından açılır. Telefonda alt menü: Panel, Yorumlar, QR, Analitik + Menü. Yeni sayfa ancak çekirdek akışa (QR → puan → yönlendirme / özel geri bildirim → yanıt) doğrudan hizmet ediyorsa günlük sayfalara eklenir; aksi halde "Araçlar".
- **Gizlenen araçlar** (`src/lib/feature-visibility.ts`): Denetim Merkezi kod varsayılanında yalnız verisi olan çalışma alanlarına görünür; **2026-12-22'den beri üretimde `FEATURE_AUDITS=on`** (kullanıcı kararı), yani her hesapta menüde ve Cmd+K'da. "Kılavuz" işletmenin bağladığı platformlara ve tuttuğu verilere göre konu gösterir (`guide-tasks`). Anketler 2026-12'den beri veri varsa YA DA kapsamdaki bir işletmede `surveysEnabled` açıksa görünür (deneme ve anket içeren paket; satılan modül menüde bulunmalı). `FEATURE_SURVEYS` / `FEATURE_AUDITS` = `on` (herkese göster) / `off` (kimseye) / boş (veriye göre). Sayfalar, API'ler, herkese açık formlar ve veriler aynen çalışır; yalnız menü gizlenir.
- **Metrikler**: Müşteriler'deki "LTV" (ziyaret × puan × 10, harcama değil) arayüzden ve CSV'den kaldırıldı, yerine "Ort. puan". Segment ve oran tanımları sayfada yazılı. Sağlık skoru kartındaki "Buaze öncesinden" değişimi artık "İlk ölçümden (tarih) bu yana" ve yalnız ilk ölçüm 14 günden eskiyse ve değişim sıfır değilse görünür; "Geçen aydan" da sıfırsa gizli.
- **Pazarlama**: sektör sayfaları 17'den 6'ya (restaurants, delivery, hotels, healthcare, beauty-salon, retail). Birleştirilen / kaldırılanlar `src/lib/seo/retired-pages.ts` listesinde ve next.config'te 301: boutique-hotels → hotels; dentists, aesthetic, veterinary → healthcare; spa → beauty-salon; gym, schools, law-firms (Türk avukatlık reklam yasağı), hukuk, legal, real-estate, auto-service → /solutions; vs/individual-qr, vs/spreadsheet → /compare; careers → /about (genel başvuru notu /about'ta). Sitemap `generate-public-routes.mjs` ile güncellendi. Yeni sayfa kaldırırken `RETIRED_PAGES`'e ekle; test hedefin var olduğunu ve kaynağın sitemap'te olmadığını doğrular.
- **Veri**: hiçbir tablo, kolon ya da kayıt silinmedi; gizlenen özelliklerin verisi veritabanında ve günlük yedekte.
- **Derleme**: Dockerfile `node scripts/build-retry.mjs` çalıştırır: `npm run build` yalnız next/font hatasıyla ("from Google Fonts" / "An error occurred in `next/font`") düşerse 20 sn sonra bir kez yeniden dener (next/font zaten dosya başına 3 deneme yapıyor, fonts.gstatic.com yine de ara sıra düşüyor). Başka derleme hataları ilk denemede durur. Yerelde `npm run build` aynı kalır.
- **Yapma**: kullanım verisi olmadan yeni ana menü girişi ekleme; gizlenmiş aracı menüye geri koymak için kodu değiştirme (env bayrağını kullan); retired listesindeki bir adresi yeniden sayfa olarak açma (önce listeden çıkar).

## §58 — Panel metrikleri ve yönlendirme kayıtları (kanonik, 2026-11-25)

Yüksek puan yönlendirmeleri eskiden `comment = 'High Rating Redirect'` ile yorum gibi saklanıyordu; listeyi, sayaçları ve AI analizini kirletiyordu (AI "yorumların çoğu kalıp metin" diyordu).

- **Veri**: `Feedback.redirected` (migration `20261128090000_feedback_redirected`: eski işaretli satırlar `redirected = true, comment = NULL`). `/r/[slug]` `redirected: true` gönderir; `/api/feedback` POST eski önbellekli istemcinin işaret metnini de bayrağa çevirir.
- **Sözlük** (`src/lib/feedback-metrics.ts`, tanımlar `METRICS`, her KPI'da ⓘ = `InfoTip`): **Puan** = tüm QR puanları (ortalama hepsinden); **Yönlendirme** = `redirected = true` (olay, metin yok); **Geri bildirim** = özel form (`redirected = false`, gelen kutusu); **Yanıt bekleyen** = yanıtsız 1–3★ geri bildirim.
- **Müşteri grupları (2026-12-22)**: grup (Yeni, Düzenli, Sadık, VIP, Risk, Kayıp), ziyaret sayısı ve ortalama müşterinin BÜTÜN geçmişinden hesaplanır; dönem filtresi yalnız "bu dönemde gelenler" demektir (son ziyaret, `HAVING`), varsayılan "Bütün müşteriler". Tek kaynak `src/lib/customer-list.ts` (`loadCustomerList`, sayfa + CSV), grup adları ve kuralları `CUSTOMER_GROUPS` (`src/lib/customers.ts`; owner ve admin aynı kuralı yazar). Dönem içinden hesaplanırsa "Kayıp" (91+ gün) hep boş kalır: geri getirme. Ana sayfadaki "gelmeyen müşteri" görevi aynı grubu sayar ve `?segment=churned` açar.
- **İndirme adları (2026-12-22)**: tablo indiren her düğme "Tabloyu indir" / "Download table", analitik "Raporu indir" / "Download report"; inen dosya ekrandaki dönem ve filtreyi izler (anket sonuçları `src/lib/survey-range.ts`).
- **Sade dil (2026-11-28, kullanıcı kararı)**: panelde NPS, MRR, kohort, huni, segment, widget gibi terimler yazılmaz. Owner + admin analitikteki "NPS" kartı **Memnuniyet farkı** (`METRICS.satisfaction`, `satisfactionDisplay` → "+31", alt satır "%55 memnun · %24 memnun değil", yıldız aralıkları ⓘ içinde); anket sonucu **Tavsiye skoru** (Tavsiye eder 9–10 / Kararsız 7–8 / Tavsiye etmez 0–6); admin İş zekası: "Aylık tekrarlayan gelir", "Müşteri memnuniyeti" (Memnun / Orta / Memnun değil), "Kayıt ayına göre devam edenler", "Kurulum adımları"; müşteri "Segment" → **Müşteri grubu**. Pazarlama sayfaları aynı dili kullanır (anket sayfası "tavsiye skoru (NPS)" diye bir kez açıklar). Yeni metrik ya da etiket eklerken önce `METRICS`'e tanımıyla ekle.
- **"Buaze ile" kartı (2026-11-28, owner ana panel)**: `src/lib/since-buaze.ts` (saf, `tests/since-buaze.test.ts`) + `SinceBuazeCard`. Satırlar yalnız gerçek, saklı değerden: Google puanı ve Google yorum sayısı = Business Profile bağlanırken alınan §43 baseline (`restaurant_health_snapshots kind='baseline'`, yoksa `Restaurant.initialGoogleRating`) ile bugünkü `google_review_caches` (yoksa `currentGoogleRating`); QR puan ortalaması = ilk puandan sonraki 30 gün ile son 30 gün (60+ gün geçmiş, her pencerede 5+ puan); toplanan puan ve yorum sayfasına gönderilen müşteri sayısı (ilk puan 14+ gün önce). 14 günden genç baseline gösterilmez; düşüş düşüş olarak görünür; değişim yüzdesi kartta görünen tek ondalıklı değerden hesaplanır. Places verisi saklanmadığı için (§5.1.2) Places-only işletmede Google satırı yok. Pazarlamada bu rakamlar kullanılmaz (§35.8): kart yalnız işletmenin kendi verisidir.
- **Yanıt kuralı (2026-11-28, kullanıcı kararı)**: yanıt yalnız e-postayla gider, bu yüzden "yanıt gerekiyor" = 1–3★ + yanıtsız + müşteri e-posta bırakmış (`needsReply`, `hasReplyChannel`, Prisma parçaları `HAS_EMAIL` / `NEEDS_REPLY`, `src/lib/feedback-metrics.ts`). E-postasız geri bildirimde: yanıt kutusu, AI taslağı ve "Yanıt bekliyor" rozeti yok, detayda "Müşteri e-posta bırakmadı" notu (telefon varsa `tel:` bağlantısı); "Yanıt bekleyen", admin "Yanıtsız" sayacı (`/counts` `new`), "Yanıtsızlar" filtresi (`hasReply=false`), toplu AI taslağı, sağlık skoru ve ana panel yanıt oranı, aylık sağlık raporu yanıt oranı ve arka plan taslakları yalnız e-postalıları sayar; `/api/feedback/[id]/reply` e-postasızda 422 `no_customer_email`. Düşük puan uyarı mailinde e-postasız geri bildirim için "1 saat içinde dön" ve AI kutusu yok (`canReply`); hızlı aksiyonlar gerçek bağlantılar (Yorumu aç, Tüm yorumlar, Bildirim ayarları).
- **Kurallar**: gelen kutusu, yorum sayaçları (`/api/feedback`, `/counts`, Hesabım), AI tema/içgörü girdileri ve yanıt oranı yalnız `redirected = false`. `/api/feedback?kind=redirects|all` (owner + admin listesinde "Yönlendirmeler" çipi). Satırda "Google'a yönlendirildi" rozeti (`redirectBadgeLabel`), isimsiz müşteri "İsimsiz".
- **Yanıt süresi** (`computeReplyTimes`): dönemde gelenlerin ilk yanıta kadar geçen süresinin **medyanı**; 30 günden eski kayda verilen yanıt "eski kayda yanıt" olarak ayrı sayılır. Google analizi aynı kural (oluşturma zamanına göre). Değişim `describeChange`: eşitse "Değişim yok", 2 kat ve üstü artış "3 kat", **düşüş her zaman yüzde** (70 → 30: "%57"), süre kısalınca yeşil ↓. Ortalama ile hedef gösterildikleri basamakta karşılaştırılır (`ratingTargetText`: eşitse "Hedefinize ulaştınız").
- **Dönem (2026-12-28)**: bütün sayfalar `src/lib/period-window.ts` kullanır; önceki dönem aynı sayıda **tam gündür** (İstanbul gece yarısından gece yarısına), hazır aralık ile aynı günlerin özel aralığı aynı sayıyı verir. Bozuk ya da ters özel aralık sayılarda da düğmede de 30 gündür (`analyticsRange`).
- **Okundu**: yorum yalnız kişi onu açınca okunur (tıklama, ok tuşları, bildirimdeki bağlantı); arama ve süzgeç ilk satırı seçer ama okundu yapmaz.
- **Arama**: yorum, ⌘K ve Google yorum araması Türkçe harfe ve büyük / küçük harfe bakmaz (`src/lib/search-fold.ts`; veritabanında `src/lib/text-search.ts`). ⌘K'da adı eşleşen satır, anahtar kelimeyle bulunandan önce gelir (`nameMatchesFirst`).
- **Sağlık skoru**: yanıt bileşeni `loadReplyCoverage` = yanıtlı (1–3★ geri bildirim + Google yorumu) / toplam. Sağlık API'si skoru canlı hesaplar; eski snapshot skorları yeniden yazılmaz.
- **Google sayısı**: tek sayı = listedeki yorum satırı (`google_reviews`); Google'ın `totalReviewCount`'u geride kalabiliyor (187 vs 188).
- **Grafik**: Panel "Puan hacmi" ve Analitik aynı `VolumeChart` (`src/components/charts/`, recharts gövdesi `next/dynamic`): günlük ince yığılmış çubuk (yönlendirme mor, geri bildirim siyah), 92 günden uzun pencerede haftalık, gün sınırı işletme saat diliminde (`buildVolumeSeries`). Sparkline monoton eğri (`monotonePath`).
- **AI**: Analitik AI çağrılarını beklemez (önbellek varsa gösterir, yoksa arka planda üretir). Önbellek anahtarları `v58` ile yenilendi.
- **Düzen**: panel sayfaları en çok 1280 px, kartlar arası 24 px, kart içi 24 px (mobilde 16); etiketler 12–13 px normal yazı (büyük harf mono etiket yok). Kaydırma sütunu `bg-[#FAFAFA]` (gri bant içerik ortasında kesilmez).
- **Yapma**: yönlendirmeyi yorum gibi saymak ya da AI'a göndermek; ortalama yanıt süresi; `%999+`; KPI'yı tanımsız bırakmak.

## §59 — Alt işleyiciler tek kaynak (kanonik, 2026-11-25)

`src/lib/legal/subprocessors.ts` barındırma (Vultr, Frankfurt), yapay zekâ (Anthropic birincil, OpenAI yalnız yedek: `src/lib/openai.ts` önce `ANTHROPIC_API_KEY`'i kullanır) ve tüm dış servislerin tek listesidir. Veri İşleyici Sözleşmesi tabloyu `{{SUBPROCESSOR_TABLE}}`, ABD aktarım listesini `{{SUBPROCESSOR_TRANSFER_LIST}}` ile alır; `loadActiveLegalDocumentRendered` bu değerleri koddan doldurur (admin değişkenleri ezemez). Ana sayfa "Müşteri verisi", `/google-compliance` ve `/features/pulse-ai` `DATA_COPY`'den okur. Geçiş notu (`TRANSITION`, Supabase/Upstash) 2026-12-08'den sonra kendiliğinden kalkar; o gün `TRANSITION` silinir. Migration `20261128100000_legal_subprocessors` yayımlı DB kopyalarındaki eski tabloyu yer tutucuyla değiştirir. Hukuki metin çizicisi (`src/lib/legal/render.tsx`) 2026-12-23'ten beri Markdown tablolarını tablo olarak çizer (eskiden `| a | b |` diye ham görünüyordu; `tests/legal-tables.test.ts`). Personel aydınlatma metni yalnız gerçekten veri alanları (Vultr, Resend) yazar.
- **Yapma**: yeni dış servisi yalnız bir sayfaya yazma; önce `SUBPROCESSORS`'a ekle (yeni alt işleyici için 30 gün önceden bildirim, DPA §6).

## §60 — Sadakat kartı (kanonik, 2026-11-26)

Kafe, restoran, berber, salon ve fırınlar için dijital damga ya da puan kartı. İşletme başına bir program; müşteri `/l/<slug>` QR'ından kartını açar, personel panelin **Kasa** ekranından ziyaret ekler ve ödül verir.

- **Veri** (`prisma/schema.prisma`): `LoyaltyProgram` (işletme başına tekil; `kind` stamps|points, puan kuralları, hoş geldin, bekleme dk, bakiye süresi gün, doğum günü hediyesi, `tiers` JSON en çok 3, renk, koşullar, `isActive` = yayında), `LoyaltyReward` (en çok 6), `LoyaltyMember` (`cardToken` gizli link, `code` 6 karakter kasa kodu, telefon isteğe bağlı (2026-11-28; varsa `+90…` biçiminde ve program içinde tekil), ad, isteğe bağlı e-posta / doğum günü, `marketingConsent`, bakiye, ziyaret, ödül sayısı), `LoyaltyEvent` (join|earn|redeem|adjust|expire|birthday, işaretli miktar, işlemi yapan). `Restaurant.loyaltyEnabled` şalteri (§5.2).
- **Kurallar** `src/lib/loyalty.ts` (saf, istemci-güvenli, `tests/loyalty.test.ts`): damga kartında ödül ≤30, ziyaret başına 1–10 damga; puanda ziyaret başına + her `spendStep` TL'ye `pointsPerSpend`; kart kutu sayısı = en büyük ödül; seviye ziyaret sayısına göre; bakiye süresi son ziyaretten (yoksa katılımdan) sayılır, sıfırlama tembel (`expire` olayı); doğum günü hediyesi doğum ayında (İstanbul saati) yılda bir; 6 sektör şablonu (`templateForCategory`); arama ayrıştırıcısı kart linki / kod / telefon / isim (`parseLookupQuery`).
- **Yazmalar** `src/lib/loyalty-server.ts`: her bakiye değişikliği tek işlemde koşullu `updateMany` + olay satırı. Ziyaret, bekleme süresi geçmemişse `COOLDOWN` 409 (`minutesLeft`), personel `override: true` ile geçer (denetim kaydı). Ödül bakiye ≥ bedel koşuluyla düşer (`NOT_ENOUGH_BALANCE`). Düzeltme yalnız yönetici ve not zorunlu.
- **Yetki** (`loyaltyAccess`): `read` erişimi olan herkes; `operate` (kasa, kart açma) viewer hariç; `manage` (program, silme, düzeltme, CSV) sahip / ekip owner-manager / admin. Ekip `staff` kasada çalışır ama programı değiştiremez.
- **API**: owner `…/restaurants/[id]/loyalty` (GET program+istatistik, PUT kaydet; Zod `.strict()`, metinler `moderateText` = §48 risk kapısı, yorum karşılığı ödül çağrışımı engellenir), `/members` (liste, kasada kayıt `noticeConfirmed: true`), `/members/[id]` (detay+geçmiş, DELETE), `/members/[id]/actions` (earn|redeem|birthday|adjust), `/lookup`, `/members/export` (CSV, formül enjeksiyonu korumalı), `/qr` (katılım QR PNG/SVG; `?member=` kart QR'ı, kasa için). Müşteri: `POST /api/public/loyalty/[slug]/join` (IP 8/10 dk, honeypot, KVKK onayı zorunlu, kampanya izni varsayılan kapalı, onay kaydı `loyalty_join`; aynı telefon varsa kart gösterilmez, e-posta varsa link 10 dk'da bir mailin), `GET /api/public/loyalty/card/[token]` (kart sayfası 15 sn'de bir yoklar), `POST …/card/[token]/leave` (telefonun son 4 hanesiyle; kart + geçmiş silinir).
- **Sayfalar**: owner `/[locale]/dashboard/loyalty` (sunucu hidrasyonu; program yoksa 3 adımlı sihirbaz; sonra 4 istatistik + Kasa / Üyeler / Program / QR ve paylaş), menüde "Araçlar" altında (klinik modunda yok). Müşteri `src/app/l/` kendi kök düzeni (§52): katılım `/l/[slug]`, kart `/l/[slug]/k/[token]` (§61 "Kart sayfası"). Tek kart görünümü `src/components/loyalty/LoyaltyCardFace.tsx` (panel önizlemesi, kasa, müşteri kartı, pazarlama); cüzdandaki diğer kartlar `LoyaltyCardPass.tsx` şeridi. **Damga şekli** (`loyalty_programs.stamp_shape`, göç `20261227090000_loyalty_stamp_shape`; NULL = tik): tik, fincan, kruvasan, çatal bıçak, makas, çiçek, pati ya da işletmenin logosu (`StampGlyph.tsx`; logo yoksa tik). Kart maili `src/lib/email/templates/loyalty-card.ts` (render-only, yalnız müşteri e-posta verdiğinde).
- **Gizlilik**: `/l/` robots'ta kapalı + `X-Robots-Tag noindex` + `Referrer-Policy: no-referrer`; kart sayfası e-postayı hiç, telefonu yalnız son 2 hane gösterir. Veri sorumlusu işletmedir (sayfada yazılı). Pasif üye otomatik silme yok (backlog: 3 yıl hareketsiz üye temizliği).
- **Pazarlama**: `/features/loyalty` (FeaturePageLayout), ürün menüsü, alt bilgi, ana sayfa "Yorumların ötesinde" (3 kart), Premium paketin maddesi.
- **Yapma**: yorum, puan ya da `/r` akışına damga / ödül bağlama ya da `/r` teşekkür ekranında karta çağırma (Google teşvik yasağı); bakiyeyi okuyup yazarak (read-modify-write) değiştirme; kart linkini log/Sentry/analitiğe yazma; müşteri kartında e-posta ya da tam telefon gösterme; SMS / Wallet gönderimi varmış gibi metin yazma.

## §61 — Buaze müşteri hesabı, işletmenin müşteri paneli ve NFC (kanonik, 2026-11-26)

İşletmelerin son müşterileri için ücretsiz hesap ve her işletmenin kendi düzenlediği sadakat sayfası. §60 sadakat kartının üstüne kurulur.

- **Müşteri hesabı** (`customer_accounts`): ad, soyad, e-posta (tekil), isteğe bağlı telefon / doğum günü, kampanya izni, dil, `token_version`. Owner `User` tablosuyla hiçbir bağı yoktur. Oturum `buaze_customer` çerezi (httpOnly, 30 gün); tokenlar `JWT_SECRET`'tan TÜRETİLMİŞ anahtarla imzalanır (`src/lib/customer-auth.ts`), bu yüzden müşteri tokenı owner `verifyJwt`'den geçmez (test). Şifre değişimi, sıfırlama, "tüm cihazlardan çıkış" `token_version`'ı artırır. Şifre kuralı: 8+ karakter, harf + rakam; bcrypt `BCRYPT_COST`.
- **API** (`/api/customer/…`, hepsi Zod `.strict()` + hız sınırı): `auth/register`, `auth/login` (bilinmeyen e-postada da bcrypt süresi), `auth/google` (Firebase ID token; bilinen Google hesabı ya da Google'ın doğruladığı aynı e-posta → giriş; yeni kullanıcı → 409 `SIGNUP_REQUIRED` + onay adımı), `auth/logout` (`all`), `auth/forgot` (her zaman aynı yanıt), `auth/reset` (30 dk, tek kullanım), `auth/verify` (7 gün), `auth/resend-verify`, `me` (GET/PATCH/DELETE; e-posta değişimi ve silme mevcut şifre ister), `me/password`, `cards`, `cards/link`. Onaylar `customer_account` öznesiyle (`musteri-hesabi-kosullari`, `musteri-hesabi-aydinlatma`, `ticari-ileti`).
- **Sayfalar** `src/app/hesap/` (kendi kök düzeni, noindex + `no-referrer`, robots'ta kapalı): `/hesap` = **cüzdan** (son kullanılan kart açık, diğerleri şerit, kart eklemek için QR okut; giriş yapmamış telefon da `localStorage` `buaze:loyalty-card:<slug>`'da bildiği kartları görür, `?ekle=1` girişten sonra onları hesaba ekler, çıkış telefondan siler), `/hesap/profil` (bilgiler, şifre, cihazlar, hesap silme; her satır kendi sayfasını açar), `/hesap/giris`, `/hesap/kayit`, `/hesap/sifre` (`?token=` ile yeni şifre). `?next=` yalnız `safeNextPath` (yalnız `/hesap…` ve `/l/<slug>[/k/<token>]`).
- **Kart sahipliği**: kart hesaba yalnız (a) hesapla katılırken, (b) kart bağlantısı (token) ile "Kartı hesabıma ekle", (c) hesap e-postası ONAYLI ve kartın e-postası aynıysa hesapla katılma denemesinde bağlanır. Telefon numarası tek başına asla bağlamaz. Telefonsuz kart bağlantısının kendisiyle bağlanır (doğrulanacak telefon yok; bağlantı zaten kartın sırrı). İşletme başına hesap başına tek kart (`@@unique([programId, customerAccountId])`). Profil değişikliği bağlı kartlara yansır (`syncLinkedCards`); hesap silinince kartlar ya silinir ya hesapsız kalır (müşteri seçer).
- **Katılım** (`POST /api/public/loyalty/[slug]/join`): misafir (ad + soyad zorunlu; telefon, e-posta, doğum günü isteğe bağlı) ya da `useAccount: true` (profil doldurur; telefon yalnız müşteri eklerse yazılır). Telefon hiçbir yolda zorunlu değil (2026-11-28, kullanıcı kararı); yazılmışsa geçerli olmalı (`INVALID_PHONE`), aynı telefon varsa kart gösterilmez (`exists`). `source: qr|nfc|link` → `joined_via` (`qr|staff|nfc|account`). Onaylar `sadakat-uyelik-kosullari` + `sadakat-aydinlatma` (+ `ticari-ileti`). Hesap sahibine kart maili gitmez (Kartlarım'da durur).
- **Katılım ekranı** (`JoinView`, tek ekran, ikinci giriş sayfası yok): giriş yapmamış müşteriye önce klasik beyaz **"Google ile katıl"** düğmesi (2026-11-28): onay kutusu beklemeden Firebase penceresi; kabul düğme altındaki "Devam ederek üyelik koşullarını ve Buaze hesap koşullarını kabul etmiş, aydınlatma metinlerini okumuş olursunuz" satırıyla (bağlantılı) → Firebase penceresi → `POST /api/customer/auth/google` (`consentTerms/consentPrivacy: true`, hesabın `marketingConsent` her zaman `false`: kampanya izni yalnız işletme içindir) → `join` (`useAccount`) → kart. Google adında soyad yoksa bir kez ad/soyad sorulur (`NAME_REQUIRED`). Açılır pencere engellenirse yönlendirme sonrası `sessionStorage` (`buaze:loyalty-google:<slug>`) ile tamamlanır. İkincil yol "Google olmadan katıl" (yalnız ad + soyad; telefon, e-posta, doğum günü katlanır alanda). E-posta/şifre hesabı olan için küçük "Giriş yapın" bağlantısı. Bu sayfada kapakta "Giriş yap" bağlantısı yok (`LoyaltyPortalFrame hideSignIn`). Misafir formunda onay kutusu işaretsizken düğme kapanmaz; dokununca kutuya odaklanıp uyarı verir. `/hesap` kayıt ve Google onay adımında da telefon ve doğum günü katlanır, isteğe bağlı.
- **buaze.com giriş sayfası**: `LoginForm` Google'ı `intent: 'login'` ile gönderir; işletme hesabı olmayan Google e-postası artık kendiliğinden deneme işletme hesabı açmaz (`handleOAuthSignIn allowCreate: false` → 409 `NO_BUSINESS_ACCOUNT` + `customerAccount`). Sayfa seçim gösterir: müşteri hesabı varsa önce "Sadakat kartlarıma git" (aynı Google yanıtıyla `/api/customer/auth/google` → `/hesap`), sonra "İşletme hesabı aç" (`intent: 'register'` ile tekrar); yoksa sıra tersine. Kayıt sayfası (`RegisterForm`) eskisi gibi hesap açar. Giriş formunun altında "Müşteri girişi" bağlantısı (`/hesap/giris`).
- **İşletmenin müşteri paneli** (`loyalty_programs.portal`, `src/lib/loyalty-portal.ts`): tema (açık / marka rengi / koyu), logo + kapak (`POST …/loyalty/portal/image` → sharp WebP → `stored_files` `loyalty/<restaurantId>/…`, yalnız `/files/loyalty/…` kabul edilir), başlık, karşılama, en çok 4 kampanya, menü / iletişim / sosyal blokları, yasal bilgiler (unvan, adres, KVKK e-postası). Kayıt `PUT …/loyalty/portal` (yönetici; metinler §48 risk kapısı). Tek çizici `LoyaltyPortalFrame` (`--p-*` CSS değişkenleri) katılım sayfası, kart sayfası ve owner'ın canlı önizlemesinde aynıdır. Renkler yalnız `portalPalette` (düğme/bant yazısı siyah ya da beyazdan okunur olanı, `tests/loyalty-portal.test.ts`).
- **Üye verisi işletmede**: Üyeler ve Kasa ekranı ad, soyad gösterir; tam telefon + e-posta yalnız `manage` yetkisinde (personel maskeli görür). CSV: ad, soyad, telefon, e-posta, hesap var mı.
- **Sözleşmeler** (`src/lib/legal/templates/sadakat.ts`, admin'den düzenlenir): sadakat üyelik koşulları + sadakat aydınlatma (veri sorumlusu işletme, Buaze veri işleyen), müşteri hesabı koşulları + aydınlatma (veri sorumlusu Buaze), işletme eki (veri sorumluluğu, İYS, yorum karşılığı ödül yasağı, kapanışta 30 gün bildirim). Genel sürümler `/[locale]/<anahtar>`; işletmeye özel sürüm `/l/[slug]/kosullar` ve `/aydinlatma` (`{{ISLETME_ADI}}`, `{{ISLETME_ADRESI}}`, `{{ISLETME_ILETISIM}}` panelin yasal bilgilerinden). Yayına alma (`isActive` false→true) işletme ekine onay kaydı yazar (`loyalty_owner`); editör bunu düğmenin yanında söyler.
- **NFC** (`src/lib/web-nfc.ts`, yalnız Android Chrome; düğmeler `NDEFReader` yoksa görünmez): Paylaş sekmesi katılım bağlantısını (`?source=nfc`) etikete yazar (bağlantı her cihazda kopyalanabilir, NFC Tools ile de yazılır); Kasa'da "NFC" düğmesi etiketteki kart bağlantısını okuyup kartı bulur; üye kartında "Anahtarlığa yaz" kart bağlantısını (`…/loyalty/qr?member=<id>&format=url`, `operate`) yazar. iPhone etiketi OKUR (bağlantı açılır) ama Safari'den yazamaz. Apple/Google Wallet kartı yoktur.
- **QR/NFC giriş deneyimi (2026-11-26)**: `?source=qr|nfc` ile gelen ilk ziyaretçiye `ArrivalSplash` (join modu), cihazında/hesabında kart olana kartın kendisi + kart modu karşılama (`?via=qr|nfc`). Karşılama ekranı SSR'da çizilir, dokunuşta `unlockAudio()` + ses + `haptic()`; 7 sn'de sessiz kapanır; `prefers-reduced-motion`'da gösterilmez. Sesler `src/lib/loyalty-sound.ts` (Web Audio, dosya yok; `buaze:sound` = off ile kapanır, varsayılan açık). Sayfada ilk dokunuş da sesi açar (`SoundToggle`).
- **Kart sayfası (2026-12-24)**: ilk ekran kasaya göre: işletme, kart, **Kasada göster** (`CounterPass`: beyaz tam ekran QR + kod + bakiye, ekran sönmez, yana kaydırınca sonraki kart). Bilgi, geçmiş, bildirim, telefonum ve ayrılma alttan açılan sayfalarda (`CardSheets.tsx`, `Sheet.tsx`). Damga gelince QR kapanır, damga basılır, sonra tek cümle (`Moment.tsx`, `src/lib/loyalty-moment.ts`). Kapalı program ya da silinmiş kart `ClosedCard.tsx`, bilinmeyen adres `l/not-found.tsx`. Görünüm `src/components/loyalty/customer/customer.css` (yalnız `/l` ve `/hesap`), ortak parçalar `customer/pieces.tsx`.
- **Tekrar gelen müşteri**: kart açılınca (katılım yanıtı ya da kart sayfasının `?remember=1` okuması) `bzc_<slug>` httpOnly çerez yazılır, `Path=/l/<slug>`, 400 gün; `/l/<slug>` önce hesabın, sonra çerezin kartına yönlendirir; ayrılma çerezi siler. `?new=1` (kart sayfasında "Bu telefonda başka biri için kart aç") formu zorla açar.
- **Anlık güncelleme**: kasa işlemleri (`earn`, `redeem`, `birthday`, `adjust`) `publishLoyaltyChange(memberId, …)` yayınlar; kart sayfası `GET /api/public/loyalty/card/[token]/events` (SSE, 10 dk, 204 = kart yok/program kapalı) dinler, olayda kartı yeniden okur; akış yoksa yoklar (ilk 5 dk 8 sn, sonra 24 sn; `useCardLive`, cüzdan da aynısını kullanır). Olay yalnız tür, miktar, bakiye, ödül adı taşır. Tek süreç varsayımı (§55).
- **Ana ekran uygulaması**: kart sayfası `manifest` = `/l/<slug>/k/<token>/app-manifest` (start_url `?via=app`, no-store) ve `appleWebApp`; ikon `/l/<slug>/app-icon?size=180|192|512[&maskable=1]` (sharp, logo beyaz karo üstünde ya da şekil; metin yok — sunucuda font olmayabilir). Android'de `beforeinstallprompt` düğmesi, iPhone'da Paylaş → Ana Ekrana Ekle anlatımı.
- **Güvenlik kuralları**: `/l` ve `/hesap` kök düzenleri `RootHtml secure` (GA/Yandex/çerez bandı yok; kart URL'si ve sıfırlama tokenı üçüncü tarafa gitmez). Müşteri uçları ve public katılım/ayrılma `isCrossSiteRequest` ile korunur (`Sec-Fetch-Site: cross-site` ret; `Origin: null` yalnız `same-origin` ile — bu sayfalar `no-referrer` olduğu için tarayıcı null gönderir). `toMemberDto(row, { full: access.manage })`: personel/görüntüleyici `phone`/`email` = null, `phoneMasked` alır. Karta hesap bağlama: hesap telefonu = kart telefonu ya da son 4 hane (`CARD_VERIFY_REQUIRED` 409, `WRONG_DIGITS` 400, kart başına 5/sa); telefonsuz kartta bağlantı yeterli. Programdan ayrılma onayı: telefonlu kartta son 4 hane, telefonsuz hesaplı kartta kartın sahibi hesapla giriş (`SIGN_IN_REQUIRED` 401), telefonsuz hesapsız kartta kart kodu (`WRONG_CODE` 400). Google ile onaysız e-postalı hesaba bağlanma şifreyi siler + `token_version` artırır. E-posta değişimi eski adrese bildirilir. Sınırlar: katılım IP 30/10 dk + telefon 5/sa + program 400/sa; kart okuma IP 600/dk + kart 40/dk; SSE IP 240/dk + kart 20/dk; kayıt IP 15/10 dk + e-posta 5/sa; giriş IP 40/10 dk + e-posta 8/10 dk.
- **Kasa modu (2026-11-26)**: kart bağlantısını (`/l/<slug>/k/<token>`) panel oturumu (`user_token` / `admin_token`) olan ve o işletmeye `loyaltyAccess().read` yetkisi bulunan biri açarsa sayfa müşterinin kartı yerine kasa ekranıdır (`src/lib/loyalty-staff.ts` `loadStaffCard` + `StaffCounterView`): işletme sahibi müşterinin QR'ını telefonun kendi kamerasıyla okutur, "+1 damga"ya basar. Panel çerezleri `sameSite: lax` + `path: /` olduğu için kamera uygulamasından açılan bağlantıda da gelir. Panel çerezi yoksa (`hasPanelCookie`) hiçbir doğrulama/sorgu yapılmaz. Ekran panelin `MemberActions`'ını kullanır (aynı API, aynı yetki: personel maskeli telefon görür, görüntüleyici işlem yapamaz, modül kapalıysa salt okunur); program duraklatılmışsa da açılır (uyarıyla). `StaffArrival` "Kart okundu" anı (sunucuda çizilir, CSS ile ~1,5 sn'de kendiliğinden kaybolur, dokunuş geçer, azaltılmış harekette yok, sessiz). Kasa modu cihaz çerezi (`bzc_`) ve localStorage yazmaz; `?view=customer` müşterinin gördüğü kartı açar (üstte "Kasa moduna dön", hesap/ayrıl/ana ekran blokları gizli, yine hiçbir şey kaydedilmez), `?from=customer` dönüşte karşılama oynatmaz. Başlık `Kasa modu — <işletme>`, theme-color grafit; "Panel" admin için `/admin/restaurants/<id>`, diğerleri için owner sadakat sayfası.
- **Hareket ve ses (2026-11-26)**: `loyalty-motion.css` artık `src/components/loyalty/` altında; `/l` kök düzeni, `MemberActions` ve `ScanDialog` import eder (yalnız sadakat sayfaları indirir; durağan kart gösteren pazarlama sayfaları indirmez, `LoyaltyCardFace`'e import ekleme). Panel kamera tarayıcısı: köşeleri nefes alan vizör + tarama çizgisi; okununca köşeler kilitlenir, flaş, tik çizilir, `card` sesi + titreşim, 560 ms sonra değer aktarılır. BarcodeDetector yoksa (iPhone Safari) aynı kamera görüntüsü `jsqr` ile okunur (yalnız tarama açılınca dinamik import, 640 px kare, ~140 ms aralık); kamera hiç yoksa ya da izin verilmezse yardım kutusu telefonun Kamera uygulamasını (kasa modu) ve kod yazmayı anlatır. `MemberActions` her başarıda kartı zıplatır, yeni damgaları tek tek bastırır (puanda sayı patlar), ziyarette lime halka, ödülde konfeti (`ConfettiBurst`, kart sayfasıyla ortak), `stamp` / `reward` / `tap` sesi + titreşim. Ses yalnız cihazda açıksa (`buaze:sound`) ve bir dokunuşla açılmışsa çalar: kasa ekranında "Bu oturumda" başlığındaki ses düğmesi (`SoundToggle variant="panel"`), kasa modunda başlıktaki (`variant="dark"`).
- **Zincir kart (2026-11-26)**: bir programın ana işletmesi (`loyalty_programs.restaurant_id`) ve şubeleri (`loyalty_program_branches`, işletme başına tekil) olur. `loadLoyaltyProgram(id)` önce kendi programını, yoksa bağlı olduğu programı döndürür; `program.restaurantId !== id` = şube. Şube kasa, üyeler, QR/paylaş çalışır; kart, müşteri paneli, geri çağırma ve şube listesi yalnız ana işletmeden değişir (`branchEditRefused` → 409 `BRANCH_PROGRAM`; panelde Program/Müşteri paneli sekmeleri gizli). Bağlama: aynı sahip (`Restaurant.userId`), şubenin kendi programı yok (`HAS_OWN_PROGRAM`), başka programa bağlı değil (`BRANCH_ELSEWHERE`); her iki işletmede `manage` (`/api/restaurants/[ana]/loyalty/branches` GET/POST/DELETE; Program sekmesinde `BranchesCard`, kartı olmayan işletmede `JoinChainCard`). Çıkarmak üyeleri silmez. `loyalty_events.restaurant_id` işlemi yapan kasayı yazar (`LoyaltyActor.restaurantId`). Müşteri sayfaları "Bu kart şu şubelerde de geçerli" der (`publicBusiness().branchNames`). Kasa modu şube personeli için şubeyi seçer (`loadStaffCard`).
- **Kart bildirimleri (2026-11-26)**: Web Push, harici paket yok (`src/lib/web-push.ts`: VAPID ES256 + RFC 8291 aes128gcm, `tests/web-push.test.ts` RFC örneğiyle bayt bayt). Anahtar: `VAPID_PUBLIC_KEY` + `VAPID_PRIVATE_KEY` varsa onlar, yoksa JWT_SECRET'tan HKDF ile türetilir (JWT_SECRET değişirse abonelikler düşer, müşteri tekrar açar). Service worker `/l/sw.js` (kapsam `/l/`, önbellek yok, yalnız bildirim göster/aç). Kart sayfasında `NotifyCard` (iPhone'da önce ana ekrana ekleme gerekir); `POST/DELETE /api/public/loyalty/card/[token]/push`, uç nokta yalnız tarayıcı push servisleri (`isAllowedPushEndpoint`, SSRF), kart başına en çok 5 abonelik, bir tarayıcı aboneliği birden çok karta ait olabilir (`@@unique([memberId, endpoint])`). Yalnız iki mesaj: ödül hazır (kasada bakiye eşiği geçince, `rewardsBecameReady`, `after()`) ve doğum günü hediyesi (`loyalty-daily`, yılda bir, `birthday_notice_year`). Reklam yok. 404/410 → abonelik silinir.
- **Geri çağırma maili (2026-11-26)**: `loyalty_programs.winback_*`; Program sekmesinde `WinbackCard` (`/api/restaurants/[id]/loyalty/winback`): aç/kapat, 30/45/60/90 gün, isteğe bağlı mesaj (risk kapısı), ilk açılışta İYS/onay sorumluluğu onayı (`winback_confirmed_at`, audit). `loyalty-daily` (`runWinbackMails`) yalnız e-posta + `marketing_consent` olan, gün sayısı kadar gelmeyen üyelere, aynı üyeye 90 günde bir, program başına 100 / çalışmada 300 gönderir; önce `winback_sent_at` ile sahiplenir, gönderilemezse geri bırakır. Mailde gönderen işletme (portal yasal bilgisi) + tek tıkla ayrılma (`/api/public/loyalty/unsubscribe`, HMAC imzalı, GET yalnız onay sayfası, POST ya da `List-Unsubscribe-Post` uygular → `marketing_opt_out_at`). Katılımda `marketing_consent_at`; üye CSV'si onay/çıkış tarihlerini verir (İYS yüklemesi işletmenin sorumluluğu).
- **NFC kilitleme (2026-11-26)**: `NfcDialog` (2026-12-23'ten beri `src/components/panel/nfc/`, `target`: `tag` | `fob` | `door`; mesai takibi de kullanır, §68) yazma modunda "Yazdıktan sonra kilitle" (Web NFC `makeReadOnly`, Chrome 100+; geri alınamaz) ve yazdıktan sonra "Şimdi kilitle"; kilit hatası yeniden yazmadan tekrar denenir.
- **Yapma**: müşteri tokenını owner auth'una ya da owner tokenını müşteri uçlarına kabul etme; kartı telefonla hesaba bağlama; panel metnine bağlantı / yorum karşılığı ödül yazdırma; `portal` JSON'unu `readLoyaltyPortal` olmadan okuma; kart bağlantısını log/analitiğe yazma; Wallet / SMS varmış gibi metin yazma.

## §62 — Pazarlama sitesi tasarımı (kanonik, 2026-12-22)

Üst menüsü `.rt-header` olan sayfalar. Ölçüler, bloklar ve şablonlar `docs/design/MARKETING_DESIGN.md`; görseller `docs/design/MARKETING_IMAGES.md`. Kod `src/components/marketing/ritim/` (`ritim.css`, `blocks.tsx`, `interactive.tsx`, `icons.tsx`, `media.ts`); sınıflar `rt-`, değişkenler `--rt-` önekli.

- **Fikir**: site masada duran bir QR kartını ve onu okutan müşteriyi anlatır. Görsel ürünün kendisidir, geri kalan sakindir: beyaz zemin, taş (`#F5F5F3`) ikinci zemin, grafit yazı, lime yalnız birincil düğme + bağlantı altı çizgisi + nabız çizgisi. Clash Display 500 başlık, Inter metin.
- **Görseller**: stok fotoğraf yok. 33 kare (22'sinin İngilizcesi ayrı) Buaze kartlarını ve ekranlarını örnek veriyle gösterir, `scripts/marketing-images/` ile Blender'da üretilir (CC0 modeller). Kayıt, alt metin ve boyut `SITE_IMAGES`'ta; sayfada `SitePhoto`.
- **Düzen**: soru başlığı + tek başına okunan 40–60 kelimelik cevap (`AnswerBlock`); yetenekler ince çizgili liste; sıralı adımlar nabız çizgisinde (`PulseSteps`); kart yalnız başka sayfaya giden görselli bağlantı (`LinkCards`); sayfa `ClosingPanel` ile biter.
- **Aynı dil**: giriş / kayıt / şifre / davet / onboarding `src/components/auth/auth-ui.tsx`; 404 ve hata sayfaları `BrandedNotFound` / `error.tsx`; hukuki metinler `legal-route.tsx`.
- **Hareket**: `.rt-reveal` kaydırmaya bağlı CSS animasyonu, dolgusuz (kaydırılmayan render'da içerik görünür). Ürün sahneleri ekrandayken oynar, durdurulabilir.
- **Yatay kayan satır** (`.rt-cards`, `.rt-segmented` telefonda): kaydırıcı `position: relative` olmalı. İçindeki `sr-only` metin aksi halde kaydırıcıdan taşıp sayfayı genişletir (telefonda 1420 px ölçülmüştü).
- **Yapma**: başlık üstü büyük harf / mono etiket, başlıkta tek kelimeyi renklendirme ya da italik, düğme / bağlantı sonuna ok, orta nokta ile dizilmiş bilgi satırı (cümle yaz: `trialFactsLine`), sırasız içerikte 01/02/03, gradyan zemin, kart gölgesi, mühür / ödül rozeti, dekor ikonu; stok fotoğraf, başka firmanın logosu; `rt-` sınıfını panelde kullanma; bileşene elle renk ve konteyner yazma.
- **Geçmiş**: 2026-11'de `ritim-pos-paketi` ölçüleriyle kurulan düzen (yeşil, sonra Pulse renkleri) 2026-12-22'de bu tasarımla değişti; alt bilgiye gradyan, dev logo, "yapay zekâya sor" simgeleri geri eklenmez (kullanıcı kararı, 2026-11-27).

## §63 — Panel tasarımı "Pano" (kanonik, 2026-12-24)

Owner (`/[locale]/dashboard/*`) ve admin (`/admin/*`) panelleri "Pano" sistemini kullanır: düzen, kart, grafik ve yazı tipi Behance "Fintora" CRM konseptinden; "lumin"den yalnız gri kesirli sayılar ve kayan hap kaldı. Renk siyah + Pulse lime + beyaz (§64). Ölçüler `docs/design/DASHBOARD_DESIGN.md`; yeni panel ekranı yazarken `.claude/skills/panel-design/SKILL.md`.

- **Kod**: `src/components/panel/pano/` — `pano.css` (her kural `:root:has(.bz-panel)` kapsamında), `PanelRail.tsx` (sol menü), `panel-menu.ts` (açık / daraltılmış), `PanelTopNav.tsx` (menü daraltılınca üst satır), `nav-types.ts`, `PanelMobileNav.tsx`, `PanelBreadcrumb.tsx`, `PanoNumber.tsx`; arama `src/components/panel/search/`; ortak parçalar `src/components/ui/` (`PageHeader`, `HeaderMore`, `Segmented`, `Tabs`, `WizardSteps`, `useStepHistory`, `useWizardDraft`). Owner kabuğu `UserDashboardShell`, admin kabuğu `AdminPanoChrome`. Font Plus Jakarta Sans (`--font-jakarta`).
- **Kabuk** (owner ve admin aynı): masaüstünde tek sol menü (beyaz, 256 px): logo + bildirim, işletme seçici (owner), arama (⌘K), başlıksız günlük sayfalar, bölümler (owner §57; admin `admin-nav.ts` grupları), altta kullanıcı kartı (Hesabım, Faturalama, Bildirimler, Yardım, Çıkış; admin: Profilim, Çıkış) ve daraltma. Bulunduğunuz satır siyah + lime ikon; "Yorumlar" okunmamış düşük puan sayısını taşır (`useLowRatingCount`). **Menü açıkken sayfanın üstünde satır yoktur**; daraltılınca (1440 px altında varsayılan; seçim `localStorage` `buaze:panel:sidebar`) üst satırda günlük sayfalar, arama ve bildirim belirir (`PanelTopNav`). Telefon ve tablette üstte işletme adı / seçici + arama + bildirim, altta alt menü (`pn-dock`: 4 günlük sayfa, kayan siyah hap) + "Menü" düğmesinden büyüyen pencere (`pn-menu`: işletme seçici, Yönetim ve Araçlar karoları, hesap). Yüksekliği `--dash-bottom-nav-h`; sihirbazın alt çubuğu (`[data-wizard-bar]`) ekrandayken alt menü çekilir. Telefonda beyaz tuval + gri kartlar.
- **Sayfa başlığı** (`PageHeader`): ad + **tek** ana eylem aynı satırda; ikincil işler `more` (md'den itibaren en çok iki sakin düğme, telefonda "…"); `subtitle` durum cümlesi, `description` telefonda gizli; yol göstergesi (`trail`) yalnız iç sayfalarda. Boy tek yerde: `PAGE_TITLE_CLASS`.
- **Seçiciler sakindir**: dönem, bu işletme / tümü, liste / takvim `Segmented`; kendi paneli olan bölümler `Tabs`. Zemin yumuşak, seçili parça beyaz. Siyah hap yalnız ana eylem ve menüdür; sayfada en çok bir siyah düğme.
- **Kart ve liste**: beyaz 24 px kart (çerçeve / gölge yok), baş `pn-card-head`; gerçek liste `pn-list` (ince çizgi), tek başına satır `pn-row` (gri); ikincil düğme tuvalde beyaz, kartta gri (telefonda tersi). Ana sayfa: `RatingOverviewCard`, `WaitingCard` ("Sizi bekleyenler"), `TopicsCard`; aynı anda tek kurulum kartı. Dökümler Analitik'tedir (`BreakdownCards`).
- **Dar menü ve kutu genişliği (2026-12-28)**: daraltılmış menüde her düğmenin adı `RailTip` ile gövdede çizilir (fare + klavye odağı, Esc kapatır; kaydırılan liste CSS ipucunu kesiyordu). Yan menü açılıp kapandığı için kart içi düzen ekran genişliğine (`sm:` / `lg:`) değil kutunun genişliğine bakar (`@container` + `@min-[…px]:`): ana kart, işletmeler tablosu, mesai kurulumu.
- **Sabit alt çubuk**: `WizardFooter` ve `UnsavedChangesBar` sayfa renginde bir şerit üstünde durur, altında satır görünmez; `[data-wizard-bar]` / `[data-save-bar]` ekrandayken kaydırma alanı 100 px pay bırakır (odaklanan alan çubuğun altında kalmaz).
- **Sekme başlığı**: her panel sayfası `panelTitle('Yorumlar', 'Reviews')` (`src/lib/panel-title.ts`; istemci sayfasında klasörün `layout.tsx`'i) taşır, `tests/panel-titles.test.ts` denetler.
- **Sihirbazlar**: telefonun geri hareketi bir adım geri gider (`useStepHistory`, kaydedince `leave()`), yarım kalan form bir hafta bu tarayıcıda durur (`useWizardDraft`; şifre ve gizli bağlantı yazılmaz).
- **Yorumlar** (owner gelen kutusu): başlık satırı (yol göstergesi, H1, Dışa aktar, AI taslakları) + iki satırlık araç çubuğu (`InboxToolbar filtersMode="button"`): [kaynak seçici `ReviewSourceSwitch` (QR geri bildirimleri | Google yorumları, beyaz kapsül, aktif siyah + lime ikon) · arama · sayılı "Filtreler" düğmesi (tarih, puan, platform, Yanıtsızlar, Yalnız işaretliler, Yönlendirmeler penceresi)] ve altında sakin durum sekmeleri (`InboxStatusTabs variant="soft"`, `data-tone="soft"` güvenlik ağından çıkar). Google sayfası aynı başlık ve seçiciyi gösterir. Başlık, araç çubuğu ve iki kart diğer panel sayfalarıyla aynı sol çizgide (`sm:px-7` / `lg:px-7`); admin yorumlar aynı düzeni ve aynı araç çubuğunu kullanır (işletme filtresi çipi `leading`). **Masaüstü kaydırma (2026-11-28)**: sayfa ekrana kilitli, yalnız liste ve detay kartı kayar. Başlık lg'de tek satır (H1 30 px + özet yan yana, `lg:pt-5`); başlık / araç çubuğu / boşluk üzerinde tekerlek listeyi kaydırır (`useInboxWheelForward`, `src/components/dashboard/feedbacks/inbox-wheel.ts`; portal, kartın kendisi, sıkıştırma ve üst kaydırıcı kaydırabiliyorsa atlar); yanıt kutusu lg'de boşken yalnız etiket + tek satır (`idle`), ilk dokunuş (odak/tıklama) ya da taslak/bildirim olunca e-posta satırı, onay ve Gönder açılır ve yorum değişene kadar açık kalır. 1440×790'da detay gövdesi 184 → 346 px. Yeni gelen kutusu yüzeyinde bu üçünü koru; yanıt kutusunu yeniden yarım kart yüksekliğine çıkarma.
- **Koruma testi** `tests/pano-guard.test.ts`: panel TS/TSX dosyalarında emekli vurgular (lumin lime `#D7FE03`, Fintora yeşili `#78FC90` / `#5CF07A`, Getir moru ailesi `#5D3EBC`…) `pulse-eyebrow` ve elle yazılmış yazı rengi yasak (`text-pn-muted`, `text-pn-positive|negative|warn` var); Pulse lime token ile (`bg-pn-olive`, `var(--pn-green)`). Müşteri marka/menü/anket/sadakat renk varsayılanı tutan dosyalar testteki `DATA_DEFAULTS` listesindedir.
- **Güvenlik ağı** (pano.css sonu): eski satır içi segment kontrolleri, küçük kart başlıkları, `.uppercase`, `.pulse-eyebrow`, büyük tabular sayılar. Yalnız eski kod içindir.
- **Kaydedilmemiş değişiklik sorusu**: bağlantıyı durduran koruma (`useUnsavedGuard`, denetim ve anket sürümü) soruyu açmadan önce `announceBlockedLeave()` yayar (`src/components/panel/leave-blocked.ts`); telefon menüsü bunu duyunca kapanır, yoksa soru menünün altında kalır. Bağlantıları tutan yeni bir panel katmanı `onBlockedLeave` dinler.
- **Çerez kartı**: owner panelinde (`/(tr|en)/dashboard`) gösterilmez (`CookieConsentBanner` `inPanel`); sihirbaz alt çubuklarını kapatıyordu. Karar yokken analitik zaten kapalıdır; kart sitede yine çıkar. `/admin`, `/r`, `/s` zaten hariçti.
- **Yapma**: günlük sayfalara 4'ten fazlasını ekleme (yönetim/araç sayfası kendi bölümüne, aynı konunun ikinci kaynağı sayfa içi seçiciye); menü açıkken üst satır geri getirme; sayfada ikinci siyah düğme ya da siyah seçici; koyu dolgulu kahraman kart, üst üste binen kart, kısayol kutusu; geri düğmesi; köşeli düğme, büyük harf etiket, mono yazı, kart gölgesi; referansların logosunu, adını ("Greyola", "lumin") ya da metnini kullanma; Clash Display'i panele geri getirme.

## §64 — Siyah + Pulse lime palet (kanonik, 2026-11-28)

Panel (§63), değerlendirme `/r`, anket `/s`, sadakat `/l` ve müşteri hesabı `/hesap` siyah + Pulse lime + beyaz paletindedir. Pazarlama sitesi de Pulse renklerinde (grafit + lime, §62); giriş/kayıt, onboarding ve e-postalar Pulse (§11). Denenip kullanıcı isteğiyle geri alınanlar: Getir moru (2026-11-27) ve Fintora yeşili `#78FC90` (2026-11-28, bir gün; PR #787 lime'a çevirdi). Düzenler (etiketli sol menü, hap sekmeler, sihirbaz kiti, arama paleti) kaldı.

- **Değerler**: siyah `#111110` (ana buton, aktif hap/sekme, ikon dairesi; hover `#2B2B2A`), lime `#C6F24E` (vurgu: siyah üstünde ikon/nokta, lime hap `bz-btn-lime`, seçili çubuk, ikinci seri; token `bg-pn-olive`, CSS'te `var(--pn-green)`), açık lime `#F4FBDC` (`bg-pn-accent-soft`: seçili satır, sakin not), en koyu `#000000` (`--pn-deep`), tuval `#F6F6F6`, metin `#111110`, bütün ikincil metin `#616161` (`text-pn-muted`; beyaz ve gri zeminde 4,5:1), çizgi `#EBEBEB`, yazı alanının kenarı `#8C8C8C` (`--pn-control`, 3:1).
- **Kontrast kuralı**: siyah zeminde yazı beyaz (vurgu ikonu lime); lime zeminde yazı ve ikon siyah; beyaz ya da gri zeminde lime yazı ve ince lime çizgi yok (okunmaz). Durum renkleri token: olumlu `#1E7A33` / `#E6F7EA`, olumsuz `#C9271B` / `#FDECEC`, uyarı `#8A5A00` / `#FFF4D6`; yanında her zaman kelime ya da işaret vardır.
- **Müşterinin verisi değişmez**: işletmenin marka rengi, menü vurgusu, sadakat kartı rengi, QR renkleri, anket vurgusu sahibin seçimidir. Buaze varsayılanları: yeni işletme formu `#111110`, sadakat portalı aksanı lime `#C6F24E` (bant `#111110`). Platform çipleri resmi renklerinde kalır (Getir çipi `#5D3EBC`).
- **Yapma**: panel ya da müşteri sayfasında mor, eski yeşil (`#78FC90`) ya da başka bir markanın rengini vurgu yapma (panelde koruma testi kırılır); referansların logosunu, adını ya da metnini kullanma.

## §65 — Next 15.5'in içindeki React'e derleme zamanı düzeltmeleri (kanonik, 2026-12-22)

Next 15.5 kendi React DOM kopyasını kullanır (`next/dist/compiled/react-dom`, `19.2.0-canary-0bdb9206-20250818`; `node_modules/react-dom` değil). 15.5.31'e kadar aynı kopya var; yükseltmek düzeltmez. Bu kopyada iki hata var, ikisini de `scripts/react-dom-fixes.cjs` webpack ön-loader'ı (`next.config.ts` `webpack` kuralı, `enforce: 'pre'`) derlemede kapatır:

1. **Kaybolan dokunuş (2026-12-22, facebook/react#36134)**: `router.replace` / `<Link>` ile gidilen sayfanın verisi React tam çizim yaparken gelirse "hazır" haberi (ping) çizim sırasında çalışır ve kaydedilmez; geçiş askıda kalır, adres değişmez, liste güncellenmez, başka bir gezinme olana kadar öyle durur. Sayfa açıldıktan sonraki ilk iki saniyede sık (panelde ölçüldü: dokunuşların çoğu kayboluyordu; canlı sürümde de vardı). Düzeltme `pingSuspendedRoot`'ta haberi yazar; aynı testte bütün geçişler 0,1–0,3 sn.
2. **#418 hidrasyon hatası (2026-11-30, facebook/react#35494)**: yüklemelerin bir kısmında `Minified React error #418 (args[]=HTML)`; React sunucu HTML'ini atıp sayfayı istemcide yeniden çizer. Bir HTML öğesi hidrasyonda askıya alınıp yeniden oynatılırsa hidrasyon imleci geri alınmaz. Düzeltme imleci öğenin kendisine geri alır.

- **Uygulama**: yalnız istemci derlemeleri (`react-dom-client`, `-profiling`, `-unstable_testing`; normal + experimental), yalnız `PATCHED_FOR` sürümü; başka React'te uyarı verip geçer, hedef sürümde kod bulunamazsa derleme durur. `node_modules` değiştirilmez: webpack `managedPaths` paketleri sürümle izlediği için yerinde yama Coolify'ın paylaşılan `.next/cache`'inden eski kopyayla geri gelebilirdi.
- **Test**: `tests/react-dom-fixes.test.ts` dönüşümü kurulu dosyalara uygular ve vendored React sürümü değişince bilerek kırılır.
- **Kaldırma**: Next.js iki düzeltmeyi de içeren React ile gelince (React 19.3 / Next 16.x) loader, `next.config.ts` kuralı, test ve bu bölüm silinir.
- **Tanı yöntemi**: "tıkladım, olmadı" şikâyetinde üretim derlemesinde `window.next.router.replace(url)` çağır; adres 2 sn içinde değişmiyorsa kök fiber'ın `pendingLanes` ve `suspendedLanes` değerlerine bak (ikisi eşit ve `pingedLanes` 0 = kayıp haber). `next dev`'de ikisi de çıkmaz. #418 için Playwright'ta react-dom dosyasını `route` ile değiştirip hatayı atan yerde lifi ve DOM imlecini yazdır.
- **Yapma**: ara sıra görülen bu hataları "geliştirmede çıkmıyor" diye kapatma; takılan geçişi `setTimeout` / ikinci `router.replace` ile örtme; `postinstall` ile `node_modules` yamalama; React kopyası değişmeden `PATCHED_FOR`'u güncelleme.

## §66 — İşletme araçları: QR noktası raporu, telefon bildirimi, baskı kiti, yakındaki işletmeler (kanonik, 2026-12-20)

**QR noktası raporu** (`src/lib/qr-performance.ts` saf + `GET /api/restaurants/[id]/qr/performance?days=7|30|90` + `QrPointsCard`: QR sayfasının ana listesi, her nokta bir satır; satır `QrDetailDialog`'u açar). Nokta = QR etiketi (`table_number`); etiketsiz QR'lar ve yorum bağlantısı tek satır (`label: null`). Okutma = `qr_scans` (aynı telefon aynı QR'ı 30 dk içinde bir kez sayılır, `/r` sayfası ayıklar), puan = o etiketten gelen tüm `feedback` (yönlendirmeler dahil, §58), puan verme oranı = puan / okutma (en çok %100), "Yorum sayfası açıldı" = `redirected = true`, düşük puan = 1–3★. Panelde oluşturulmuş ama okutulmamış etiket de satır olarak çıkar. Öneri satırları deterministiktir (`QR_INSIGHT_RULES`: hiç okutulmayan QR, en çok okutulan nokta, ≥20 okutmada <%15 puan verme, ≥5 puanda ortalama ≤3,5); AI yok. Sayısal etiket "Masa 3" diye gösterilir.

**QR oluşturma** (`CreateQrDialog`, 2026-12-22): tek pencere (ad, renk, canlı önizleme); "Masalar için toplu" sekmesi aralık ya da liste alır, bir seferde en çok 60 kod, var olan etiketleri atlar; hepsi birlikte yazdırılabilir. Kayıt `POST …/qr/history`.

**Panel telefon bildirimleri** (Web Push, harici paket yok; `src/lib/web-push.ts` ortak). Tablo `panel_push_subscriptions` (kullanıcı başına en çok 10 cihaz; bir uç nokta tek panel kullanıcısına aittir, başka hesap aynı tarayıcıda açınca eskisi silinir). Gönderilen yalnız iki şey: QR formundan 1–3★ puan (`/api/feedback` POST, yanıttan sonra `after()`) ve yeni düşük puanlı Google yorumu (`notifyNewGoogleReviews` sahiplenmesinde; yorum başına 3 günde bir kez). Alıcılar: işletme sahibi + kapsamı işletmeyi içeren aktif ekip üyeleri (`teamMemberCovers`, `getTeamMemberScope` ile aynı kural); durdurulmuş işletme ve silinmeyi bekleyen hesap almaz. E-posta tercihi push'u kapatmaz; cihaz aboneliği kendi onayıdır. Kilit ekranında müşteri adı yok, yalnız yıldız + yorumun ilk satırı. API `/api/notifications/push` (GET anahtar + cihaz sayısı, POST abone, PUT "bu tarayıcı bu kullanıcıya kayıtlı mı", DELETE) + `/push/test` (10 dk'da 3); yalnız `user_token` (yönetici oturumu `USER_ONLY`), başka site koruması, uç nokta yalnız tarayıcı push servisleri. Service worker `/panel-sw.js`, kapsam `/<locale>/dashboard` (fetch işleyicisi yok, önbellek yok). iPhone'da bildirim için panel ana ekrana eklenmeli: panel kendi manifestini (`/panel-tr|en.webmanifest`, başlangıç `/<locale>/dashboard?via=app`) ve PNG simgelerini (`/panel-icon-192|512.png`, `/panel-apple-icon.png`, rozet `/panel-badge-96.png`) dashboard düzeninin `generateMetadata`'sından verir. Arayüz: Hesabım → Bildirimler'deki `PanelPushCard` (aç, test, kapat) ve ana sayfadaki kapatılabilir `PanelPushPrompt` (yalnız açılabilir durumdayken; kapatma `localStorage`). Çıkışta (`UserDashboardShell`) bu tarayıcının aboneliği en çok 1,5 sn beklenerek silinir.

**Baskı kiti** (`src/lib/print-kit.ts` saf + `PrintKitDialog` + `PrintKitSheets`, yazdırma ortak `src/components/panel/print/usePrintHost.ts`; QR sayfasının başında (birden çok kodda "Hepsini yazdır"), QR ayrıntı penceresinde ve oluşturma bitince, `?kit=1` derin bağlantısı). Biçimler A4'e dizilir: masa üçgeni (aynı yüz iki yarıda, üstteki ters, ortadan katlanır), A6 masa kartı ×4, 6 cm çıkartma ×12, adisyon kabı kartı ×10; kesim çizgisi kenarlık katmanıyla (outline baskıda güvenilmez). Masa üçgeni ve masa kartına isteğe bağlı menü QR'ı (menü yayındayken, `SITE_URL/menu/<slug>?source=qr`) ve Wi-Fi QR'ı (`WIFI:` biçimi, `\ ; , : "` kaçışlı) eklenir; Wi-Fi puan vermeye asla bağlanmaz. QR'lar tarayıcıda `qrcode.create()` matrisinden tek SVG yoluna çizilir (`qrMatrixPath`, innerHTML yok), renkler QR'ın kendi renkleri (`ensureScannableDark`). Yazdırma: gövdeye eklenen `#bz-print-kit` kabı + yazdırma CSS'i (diğer her şey gizli, `@page A4 0`), `window.print()`, `afterprint`'te temizlik; sayfa 296,5 mm ve zorunlu kırılma yok (tek sayfa). Kart metni `printKitWordingIssue` ile denetlenir: yıldız sayısı istemek ("5 yıldız verin") ya da puan / yorumla birlikte ödül sözcüğü yazdırmayı kapatır. Ayarlar ve Wi-Fi bilgisi yalnız bu tarayıcıda (`buaze:print-kit:<restaurantId>`), sunucuya gitmez. Kitten yazdırma kurulum listesindeki `qr_printed_shared` adımını işaretler.

**Yakındaki işletmeler** (`src/lib/google-competitors.ts` + `POST /api/restaurants/[id]/google/places/competitors` + `GoogleCompetitorsCard`, Google İşletme Profili sayfasında profil bölümünün altında; Place ID yoksa görünmez). Yalnız düğmeyle; iki faturalı çağrı: Place Details (`location`, `primaryType`, `types`, puan, yorum sayısı) ve Nearby Search (`includedTypes: [tür]`, 1,5 km, `POPULARITY`, 10 sonuç), her biri önce `reservePlacesBudget` ile (işletme, sonra global; `details` + `search` sayaçları). Tür seçimi `pickCompetitorType` (Nearby Search'ün kabul ettiği `COMPETITOR_TYPES`; yoksa sektöre göre). İşletmenin kendisi listeden çıkar, ilk 5 gösterilir; ortalama puan / yorum, puana göre sıra, fark. Her zaman HTTP 200: `ok | none | not_linked | unavailable | no_type | error` (`limit_restaurant | limit_global | upstream`); işletme başına 10 dk'da 4 (yumuşak sınır). Places içeriği hiçbir yere yazılmaz (yalnız istemci belleğinde 10 dk), kartta görünür "Google Maps" atfı; Places verisi AI'a gitmez (§5.1.2).

- **Pazarlama**: `/features/review-management` (telefon bildirimi + `phone-alert` sahnesi), `/features/qr-codes` (baskı kiti, QR raporu + `qr-report` sahnesi), `/features/google-reviews` (yakındaki işletmeler), fiyat karşılaştırma tablosu çekirdek satırları, yardım makaleleri `qr-print-kit`, `qr-point-report`, `phone-notifications`, `nearby-business-comparison`. Google yorumu bildirimi yalnız Business Profile erişimi olan işletmelerde çalıştığı için pazarlamada anılmaz.
- **Yapma**: push'ta pazarlama ya da düşük puan dışı mesaj gönderme; kilit ekranına müşteri adı yazma; panel service worker'ına fetch işleyicisi / önbellek ekleme; bir push uç noktasını iki kullanıcıya bırakma; baskı kitinde Wi-Fi'yi puana bağlama ya da yıldız / ödül çağrısına izin verme; Wi-Fi bilgisini sunucuya gönderme; rakip karşılaştırmasını sayfa açılışında ya da otomatik çalıştırma; Places sonucunu DB / log / tarayıcı depolamasına yazma; QR raporuna tahmini ya da AI çıkarımı ekleme.

## §67 — Arama ve cevap motorları: SEO + GEO + AEO (kanonik, 2026-12-22)

Amaç: aynı doğru cümle sayfada, yapılandırılmış veride ve makine okur kopyada bulunsun. Botlara özel ya da gizli metin yazılmaz; her yüzey görünen içerikten üretilir.

- **Cevap önce**: bölüm başlığı kullanıcının sorusu, ilk paragraf tek başına cevap (40–60 kelime, ürün adıyla başlar, "bu / burada" ile başlamaz). Özellik sayfası "… nedir?", sektör sayfası "Restoranda QR kodla yorum nasıl toplanır?".
- **Sözlük** `/[locale]/glossary`: 30 terim (`src/lib/glossary.ts`, TR + EN), DefinedTermSet; terim başına çapa.
- **`/llms.txt`** kısa liste; **`/llms-full.txt`** (İngilizce) ve **`/tr/llms-full.txt`** (Türkçe): ürün, akış, fiyat, sınırlar, SSS, sözlük, yardım ve blog metinleri tek dosyada. Kaynak `src/lib/seo/llms-full.ts` + `src/app/llms-full.txt/_data.ts`; fiyat veritabanından; paket, blog ve yardım değişince yenilenir (`marketing-revalidate.ts`).
- **Markdown kopyası**: blog yazısı ve yardım makalesinin adresine `.md` eklenir (`/tr/help/quick-start.md`; rota `src/app/md/`, `next.config.ts` rewrite). Sayfa `alternates.types['text/markdown']` ile bildirir; kopya asıl adresi `canonical` başlığıyla gösterir.
- **Gerçek tarihler**: `page-dates.generated.json` git geçmişinden (`scripts/generate-page-facts.mjs`); yardım makaleleri `HELP_ARTICLE_UPDATED`, yardım kategorisi içindeki en yeni makale; blog `updatedAt`; veritabanında kaydı olmayan hukuki metnin tarihi boş kalır, uydurulmaz. Site haritası `lastmod`, `dateModified` ve görünen tarih aynı kaynaktan. Metni değiştirmeden tarih ilerletme.
- **Başlık / açıklama**: `buildPageMetadata`. Başlık 52 karakteri geçerse "| Buaze" eklenmez (≤60); açıklama 110–160 (`metaDescription`). `tests` ve tarama raporu yineleneni yakalar.
- **Görsel**: site haritasında görsel adresleri, `primaryImageOfPage`, sayfa başına paylaşım görseli (`ogImage()`, `scripts/generate-og-images.mjs`).
- **Bağlar**: `RelatedGuides` + `featureForPost` (§51); yönlendirilen yazı hiçbir listede gösterilmez (`isRetiredBlogPost`: blog dizini, RSS, site haritası, llms-full).
- **robots**: yapay zekâ tarayıcıları adıyla izinli; `/auth` engellenmez (noindex'i görebilsinler).
- **Hız** (telefon ölçümü bunun parçası): Sentry sayfadan sonra (§26.1), yalnız 500 ağırlık + Inter latin ön yüklenir (§11), Tailwind yalnız `src/` tarar (`@import "tailwindcss" source("../")`; belgelerdeki sınıf adları CSS'e girmez), sohbet formu ayrı parça (§15.3).
- **Prisma `select`**: var olmayan alan tsc'de yakalanmaz, sorgu çalışırken düşer; `catch` varsa liste sessizce boş kalır (geliştirmede RSS ve site haritası böyle blog yazısız kaldı). `tests/prisma-select-fields.test.ts` bütün sorguları şemayla karşılaştırır.
- **Yapma**: sıralama / "ilk sırada çıkarsınız" vaadi; yalnız bot için sayfa; anahtar kelime dizisi; AggregateRating; `llms-full`'a sayfada olmayan bilgi.

## §68 — Mesai takibi (kanonik, 2026-12-23)

Personel, kapıdaki QR kodu yalnız girerken ve çıkarken okutur (ya da telefonunu NFC etiketine yaklaştırır); sahip panelde kimin içeride olduğunu, geç kalanı ve haftalık raporu görür. Kullanıcı kararları: kod yazdırılıp asılır ve **sabittir**; fotoğrafı evden işe yaramasın diye telefonun **konumu** kapıyla karşılaştırılır; modül denemede ve **en ucuz ücretli üyelikte bile** açıktır, ücretsiz pakette kapalıdır.

- **Veri** (göç `20261223090000_staff_attendance`, yalnız ekleme): `attendance_settings` (işletme başına tekil: çalışma saatleri + geçmişi, tolerans, kapı ve tablet anahtarları, konum kontrolü, yarıçap, haftalık rapor, `pauses` = okutmanın kapalı olduğu zamanlar, `holidays` = işletmenin kapalı olduğu günler), `staff_members` (ad, görev, isteğe bağlı telefon, işletme içinde tekil 4 haneli numara, kendi saatleri, `started_on` / `ended_on`), `staff_shifts` (bir kayıt = bir kalış: giriş, çıkış, nasıl okutuldu, kapıya metre, işaretler, not, elle düzeltme), `staff_leaves` (izin / rapor), `staff_devices` (telefon belirtecinin özeti). Konum koordinatı yalnız **kapı** için saklanır; personelin konumu saklanmaz.
- **Kurallar** `src/lib/attendance.ts` (saf, istemci-güvenli; panel, telefon sayfası, CSV ve mail aynı hesabı kullanır): gün = kişinin planladığı çalışma günü (gece vardiyası başladığı güne aittir, `dayForScan`); geç = ilk girişin plandan sonra ve toleransı aşması (aşınca tamamı yazılır); kapanıştan sonra 3 saat içinde yeniden okutan kişi aynı çalışma gününde kalır (`LastStay`); çıkış unutulmuş = 20 saat geçti ya da kişi yeniden girdi; "büyük olasılıkla unuttu" (`doorState` `ask`) = 12 saat geçti **ve** o günün planı bitti (13 saatlik vardiya bitmeden sorulmaz); saat değişikliği o günden geçerlidir (`hoursHistory`, geçmiş haftalar eski saatle hesaplanır; kişinin listeye eklendiği günden öncesi için geçmiş yazılmaz); izinli günde gelen geç sayılmaz, plan süresi yazılmaz; saati başladıktan sonra eklenen ya da geri dönen kişi o gün geç / gelmedi sayılmaz (`joined`); süre, ekranda yazan dakikalardan hesaplanır (`wholeMinutes`). **Kapalı gün** (`holidays`) kişinin kendi saatinden de önce gelir: kimse beklenmez, gelen yine kaydedilir ve geç sayılmaz, izin sayısına da girmez. Kişiden ilk gününden önce ve son gününden sonra bir şey beklenmez. İlk gün serbesttir: daha önce okutmuş ya da saati girilmiş gün (deneme günü) her yerde saatiyle görünür, plan dışı gün sayılır; listeye eklenmeden önceki günler yalnız saat girilmişse hesaba katılır. Okutmanın kapalı olduğu ya da kişinin listede olmadığı günde geç de erken çıkış da sayılmaz. Raporlu günler toplamda ayrıca tutulur (`sickCount`, `leaveCount`'un içinde): tabloda "izinli" ve "raporlu" ayrı, e-postada "izinli ya da raporlu" (sağlık bilgisi maille gitmez). Son gün, kaydı olan bir günü dışarıda bırakamaz (`BAD_DAY`). Birden çok kişinin beklendiği hâlde kimsenin gelmediği gün raporda "Kontrol edin" listesine düşer (tek düğmeyle tatil olur) ve pazartesi e-postasında yazar.
- **Vardiya planı (2026-12-23)**: her zamanki saat (`hours` / işletme saatleri) temeldir; `staff_day_plans` yalnız ondan ayrılan günleri tutar (kişi + gün tekil, `start` / `end` dakika, ikisi boş = o gün iş yok). Sıra: kapalı gün → günün planı → kişinin saati → işletmenin saati (`HoursSource.days`, `usualHoursOn`). Geç kalma, gelmedi, erken çıkış ve gün sınırı (`dayForScan`) aynı fonksiyondan geçtiği için plan her yerde geçerlidir. Panelde `?tab=plan&day=`: `PlanTab` (vardiya seç → güne dokun; seçim yokken gün penceresi), `usePlanEdits` her dokunuşu 600 ms sonra toplu kaydeder (`PUT …/attendance/plan`, son dokunuş geçerli, sayfadan çıkarken `keepalive`), tek adımlık "Geri al", "Geçen haftayı kopyala" (yalnız bugünden sonraki günler), WhatsApp / yazdırma. Hazır vardiyalar `attendance_settings.shift_types` (en çok 8, ad ≤ 20); güne **saat** yazılır, vardiyayı değiştirmek eski günleri değiştirmez. Yazılabilen aralık tam haftalardır (`plannableDays`: 62 gün geri, 60 gün ileri). Mesajda ve kâğıtta izin ile rapor ayrımı yazmaz ("Boş"). Telefonda gelecek hafta yalnız planlandıysa görünür (`DoorPerson.next`); kapıda kayıt yapmamış telefona izin / rapor günü belli edilmez. Personel geri dönünce (`bringBack`) ayrı kaldığı günlerin planı silinir.
- **Fazla mesai**: pazartesi–pazar çalışması eksi mola, `overtime_hours` (varsayılan 45; 30 / 35 / 40 / 48; 0 = hesaplama) üstü. Mola (`overtime_breaks`): dışarıda okutulan süre yasal en az süreden (4 saate kadar 15 dk, 7,5 saate kadar 30 dk, üstü 60 dk) kısaysa aradaki fark düşülür (`breakMinutes`, `workMinutes`). Hafta, pazar gününün düştüğü aya yazılır (`overtimeFrom` ay başından önceki günleri de yükletir). Rapor kartı, tablo toplamı, CSV'nin toplam satırı ve pazartesi e-postası aynı sayıyı kullanır. Ücret ya da bordro hesabı değildir.
- **Okutmanın kapalı olduğu zaman** (`src/lib/attendance-pauses.ts`): sahip okutmayı durdurunca, modül kapanınca (ücretsiz pakete iniş) ya da işletme duraklatılınca `pauses`'a yazılır; o sırada başlayan vardiyada kimse "gelmedi" ya da "geç" sayılmaz (`closedAt`, gün "Okutma kapalı"). Kapıyı açıp kapatabilen her yeni kod yolu `noteDoorChange(where)` ya da işlem içinde `syncDoorPauses` çağırır (bugünkü yerler: ayar kaydı, `applyModuleSwitchesInTx`, `openMembershipModules`, admin şalterleri + toplu işlem, işletme PUT; pazartesi cron'u hepsini bir kez daha denetler).
- **Kapı** (`src/lib/attendance-door.ts`, `src/app/mesai/`): basılı kod `/mesai/<slug>?k=<22 karakter>`; NFC etiketi aynı adres + `&via=nfc`. Okutma 5 dakikalık imzalı geçişe çevrilir ve anahtar adres çubuğundan silinir. Telefon numarayı bir kez sorar, sonra `bzm_<slug>` çerezi (`Path=/mesai/<slug>`, httpOnly, 400 gün) hatırlar. **Numara tahmin edilebilir**: yalnız numara yazmış bir telefon, kapıda bir kayıt yapana kadar eski saatleri, izin ve rapor günlerini görmez (`toDoorPerson proven`; gördüğü her cümle yalnız plandan gelir, geldi / raporlu / gelmedi ayrımı hiçbir satırdan anlaşılmaz: `planNote`, `held`); yanlış numara adres başına 10 / 10 dk, işletme başına 60 / saat ve numaralar işletme başına sırayla aranır (`find-by-number.ts`), aynı anda gönderilen çok numara sınırı aşamaz. `scan` konumu sunucuda karşılaştırır (`checkDistance`, telefonun hata payı en çok 100 m kişi lehine; 250 m'den kaba konum = belirsiz, `geoStrict` açıkken ret). Aynı dokunuşun tekrarı 2 dk içinde aynı yanıtı verir, kayıt kişi satırı kilitlenerek yazılır; zaten içeride / dışarıda olan kişiye 409 `ALREADY_IN` / `NOT_IN` güncel kartıyla döner.
- **Kapının konumu**: sahip kapının önünde kendi telefonuyla kaydeder (panel telefondaysa doğrudan, bilgisayardaysa 30 dakikalık imzalı bağlantı QR'ı → `/mesai/<slug>/konum?s=`; 100 m'den kaba konum reddedilir). Kaydedilene kadar kontrol çalışmaz ve "Bugün" bunu söyler. Bağlantıyı açan sahip, kaydettiği anda hâlâ yetkiliyse kaydedebilir (`mayStillManage`). Panele girişli sahip kodu kendi telefonuyla denerse "Kod çalışıyor" notu görür.
- **Tablet (isteğe bağlı)** `/mesai/<slug>/ekran?k=<tablet anahtarı>`: 30 saniyede değişen kod; "Numara yazarak giriş" (`keypad`) açılırsa "Telefonum yok" tuşları da görünür. Tuşlar varsayılan kapalıdır: tablet konum sormaz, bağlantıyı bilen biri evden giriş yapabilirdi. "Yalnız tabletteki kod" seçilirse basılı kod ve NFC durur. Anahtar ilk açılışta `bzt_<slug>` çerezine geçer ve adresten silinir; hep istek gövdesinde gider (`/ekran/code` de POST'tur). Sayfa kendini hiç yeniden yüklemez: tek döngü (`screen-loop.ts`) kodu yeniler, kapalı / bağlantı yok / bağlantı değişti durumlarından kendi döner. Tablette numara alan her uç `findStaffAtScreen`'den geçer (tek sayaç: 5 dakikada 15 yanlış → 1 dakika durur). Personel sayfalarının bütün istekleri `_lib/send.ts` ile süre sınırlıdır.
- **Owner sayfası** `/[locale]/dashboard/attendance` (Araçlar; yalnız sahip, `owner`/`manager` ekip üyesi ve yönetici: `canManageAttendance`; diğer roller menüde görmez, API 403): `?tab=today|plan|report|staff|settings&period&day`, veri sunucudan (`attendance-page.ts`, sözleşme `attendance-panel.ts`), kayıttan sonra `router.refresh()`. **Bugün** gün çizelgesi (plan soluk, gerçek siyah, "şimdi" ucu lime, gecikme kırmızı taralı; dakikada bir yenilenir), **Rapor** hafta / ay (cümle, 5 sayı, geç kalanlar, "Kontrol edin", tablo / ay kareleri, CSV, yazdırma), **Personel** (numara, WhatsApp ile gönder, fiş; telefon yalnız WhatsApp'ın açabileceği biçimde kabul edilir, `staffPhone`), **Ayarlar** (kaydedilmemiş çalışma saatleri sekme değişince ve sayfadan geri tuşu ya da aramayla çıkınca durur, bağlantıyla ayrılırken sorulur; tatil takvimi; aydınlatma metninde adres ya da iletişim eksikse söyler, metin o satırı boş bırakmaz, çıkarır: `staff-notice.ts`). "İşten ayrıldı" penceresi son günü sorar (önerilen: son kaydı), içerideyse çıkışını o anın saatiyle yazar (çıkışı büyük olasılıkla unutulmuşsa uydurma saat yazmaz, "çıkış yok" işaretler ve pencere bunu söyler); aynı gün ya da aynı gece vardiyası içinde "Geri al" o çıkışı da geri alır (`reopenLastStay`), önceden elle düzeltilmiş kaydın işareti kalır. Son gün "Ayrılanlar"dan sonra da düzeltilir. Duraklatılmış işletmenin kayıtlarına işletme sayfasındaki "Mesai kayıtları"ndan girilir. Kurulum sihirbazı üç adım: saatler → personel → kapı. Afiş A4 / A5 / çıkartma; yazdırma ortak `src/components/panel/print/usePrintHost.ts` (§66 baskı kiti de bunu kullanır). Kaydeden düğme `BusyButton`'dır (devre dışı kalan düğme klavye odağını kaybeder); kayıt sürerken form `fieldset disabled`. Sözler `attendance-copy.ts` ve `setup-copy.ts`; bir düğmenin adı değişirse `staff-hours-*` yardım makaleleri de değişir.
- **API** `/api/restaurants/[id]/attendance/*` (`settings`, `door`, `place`, `staff[/id]`, `shifts[/id]`, `leave`, `holidays`, `plan`, `export`) ortak kapıdan geçer: `src/lib/attendance-gate.ts` (oturum, yetki, hız sınırı, modül şalteri, hata kodları, `no-store`, `owner.attendance.*` günlük kaydı). Günlüğe telefon, personel numarası ve hastalık yazılmaz. Modül kapalıyken okuma, CSV ve silme açık kalır (kayıtlar işverenindir), diğer değişiklikler 403 `ATTENDANCE_DISABLED`. Saat düzeltmesi, pencere açıldığında görülen saatleri `seen` ile taşır; o arada personel okuttuysa 409 `CHANGED` (yeni saat ezilmez). Yalnız not değişmişse saatlere ve işaretlere dokunulmaz. Yanlış "Yeni giriş yapıyorum" kaydı silinince önceki kayıt kaldığı yerden sürer (`deleteShift`). Personel, işletme ya da hesap silinince etkinlik günlüğündeki ad ve saatler de silinir (`src/lib/attendance-log.ts`). Türkçe CSV `;` ile ayrılır.
- **Haftalık e-posta** (`src/lib/attendance-weekly.ts`, render-only `attendance-weekly`): `weekly-digest` cron'unun içinde, biten pazartesi–pazar haftası; işletme + hafta başına bir kez (`claimOnce`, günlük satırı gönderimden önce yazılır); konu işletme adıyla başlar; hiç okutma yoksa bir kez uyarır, sonra susar; ayarlardan kapanır. Pazartesi gönderilemeyenleri salı günü `lifecycle-emails` cron'u gönderir (`isCatchUpDay`); elle `?only=attendance`.
- **Modül kuralı** (`MEMBERSHIP_MODULES`, `plan-modules-catalog.ts`): tek başına satılmaz, hiçbir paketin listesinde yazmaz; aktif abonelikte (tek modül, ek işletme ya da sözleşme; paketi seçilmemiş yönetici faturası dahil, `openMembershipModules`) her zaman açılır, ücretsiz pakete inince kapanır, kayıtlar silinmez. Göç, bugün ücretsiz olan sahiplerin şalterini kapatır. Deneme / dönem sonu metinlerinde "tek tek ekleyene kadar" listesine girmez, kendi cümlesi vardır (`STAFF_HOURS_LAPSE`, `free-tier.ts`). "Verilerimi indir" dosyasında personel, giriş çıkış ve izinler vardır; numara, telefon belirteci ve kapı anahtarları yoktur.
- **Hukuk**: veri sorumlusu işletme. Personel aydınlatma metni `src/lib/legal/templates/mesai.ts` (genel `/[locale]/mesai-aydinlatma`, işletmeye özel `/mesai/<slug>/aydinlatma`); DPA, gizlilik, KVKK, çerez ve kullanım sözleşmesi cümleleri göç `20261223100000_dpa_staff_hours` ile yayımlı kopyalara gider (metin ↔ göç eşliği `tests/legal-staff-hours.test.ts`). Biyometrik veri yok.
- **Pazarlama**: `/features/attendance` (mesai kartı sahnesi `staff-hours`, görseller `mesai-kapi`, `mesai-telefon`), ana sayfa sekmesi, fiyat tablosu, sektör sayfaları, sözlük (PDKS, puantaj), `llms.txt`. "Hile imkânsız" ya da "bordro yapar" denmez.
- **Yapma**: kodu kendiliğinden değiştirme (kullanıcı kararı: sabit kalır); plana izin / tatil yazma (onlar `staff_leaves` ve `holidays`, plandan önce gelir); fazla mesaiyi ücrete çevirme ya da "yasal hesap" diye anlatma; numarası yazılmış ama kapıda okutmamış telefona kişiye bağlı bir satır, çip ya da cümle gösterme; numara arayan yeni bir ucu `findByNumber` dışında yazma; personelin koordinatını saklama ya da günlüğe / Sentry'ye yazma; sayıyı `buildReport` dışında ikinci kez hesaplama; `staff` / `viewer` rolüne başkalarının saatini gösterme; personele push / SMS gönderme; mesai takibini ek modül olarak satma; `/mesai` sayfalarına analitik, çerez bandı ya da dış betik ekleme (`RootHtml secure`, noindex, `no-referrer`).

## §69 — Personel paneli ve personel tanımlama (kanonik, 2026-12-24)

Çalışanın kendi telefonunda açtığı panel: bugünkü vardiyası, planı, saatleri, izin ve saat düzeltme istekleri. Kimse kayıt olmaz; sahip kişiyi personel listesine ekler ve girişini verir. §68 mesai takibinin parçasıdır (aynı modül, aynı kişiler, ayrı ücret yok).

- **Veri** (göç `20261225090000_staff_access`, yalnız ekleme): `staff_members`'a `email`, `password_hash` / `password_at` / `password_given`, `link_version`, `invited_at` / `invited_via`, `plan_seen_at`; oturum `staff_devices`'ta (`signedInAt`), kapının tanıdığı telefonla aynı satır; `staff_requests` (`leave | sick | time`, `open | approved | declined | withdrawn`). Göç `20261228090000_staff_panel_notice` yayımlı aydınlatma, çerez, gizlilik ve DPA metinlerini günceller. Owner `User` tablosu, çerezi ve JWT'siyle hiçbir bağı yoktur; iki iş yerinde çalışanın iki satırı olur, iş yerleri birbirini görmez.
- **Giriş yolları** (`src/lib/staff-access.ts` saf, `staff-link.ts` imzalı bağlantı, `staff-account.ts` veritabanı): **davet** (e-posta kendiliğinden, WhatsApp hazır mesajla; bir kez, 7 gün), **QR kod** (sahibin ekranında, 15 dk, telefon girince ekranda canlı onay), **şifre** (biz hazırlarız ya da sahip yazar; yalnız o anda görünür, en az 8 karakter; telefon, e-posta ya da numarayla birlikte yazılır). Bağlantıyı **açmak** hiçbir şeyi değiştirmez (mail ve sohbet programları bağlantıları kendileri açar); düğmeye basmak kullanır ve o kişinin bütün açık bağlantılarını kapatır (`linkVersion`). Şifre sıfırlama 60 dk. Kişi başına 8 telefon, tarayıcı başına 5 iş yeri, 180 gün kullanılmayan oturum düşer. "İşten ayrıldı" ve "Panelini kapat" girişleri bitirir; kapıda numara çalışmaya devam eder (ayrılanda çalışmaz).
- **Sahip tarafı** (`dashboard/attendance/_components/`): `PeopleForm` (tek alan "Telefon ya da e-posta", listeyi yapıştır, **Panele nasıl girsinler?** `invite | password | number`), `HandOver` (herkesin girişi hazır bir listede; şifre verilmeden kapatılırsa sorar), `InviteManyDialog`, `AccessDialog` (bağlantı / QR / şifre, açık telefonlar, "Panelini kapat"), `StaffSlips` (kesilen fişler, bağlantı QR'ı ya da şifreyle), `RequestsCard` (Bugün sekmesinin başında; ana sayfada "Sizi bekleyenler" satırı). Metinler `access-copy.ts`; mesajlar `src/lib/staff-words.ts` (`inviteMessage`, işletme adına ek uyumu `inBusiness`).
- **İstekler** (`staff-request-rules.ts` saf, `staff-requests.ts`): izin bugünden 365 gün ileriye, rapor 14 gün geriye, saat düzeltme son 31 güne; bir istekte en çok 60 gün, açıkta en çok 10. Onay, sahibin elle yazmasıyla aynı kurallardan geçer (`setLeave`, `saveShift`) ve tek işlemde yazılır; yanıtlanmış istek değişmez. Raporda hastalık sorulmaz; mailde "gelemeyeceği günleri bildirdi" yazar, sağlık bilgisi mailde ve günlükte yoktur.
- **Panel** `src/app/personel/` (kendi kök düzeni, `secure`, noindex, `no-referrer`, ana ekrana eklenebilir): `/personel` (Bugün), `/plan` (iki haftalık sayfalar, 8 hafta ileri; değişen gün "Değişti" + önceki saat), `/saatler` (ay), `/hesap`; `/giris`, `/katil?t=`, `/sifre`. Uçlar `/personel/api/*` tek çerçeveden geçer (`_lib/route.ts`: aynı site, hız sınırı, Zod, tek yanıt biçimi). Saatler sahibin gördüğü raporla aynı kaynaktan (`staff-panel-data.ts` → `buildReport`). Giriş çıkış panelden yapılmaz: "Kapıdaki kodu okut" yalnız kamerayı açar (`useQrCamera`, sadakat kasasıyla ortak); panele giren telefon kapıda da tanınır (`bzm_<slug>` çerezi).
- **Mailler** render-only `staff-panel.ts` (davet, yeni şifre, istek geldi, istek yanıtlandı); sınırlar `staff-mails.ts` (adres başına günde 6, işletme başına 150; adres sayaç adına yazılmaz, özeti yazılır). İşletme ve kişi adı bağlantıya benziyorsa mailde yazılmaz (`mailName`).
- **Yapma**: personele owner çerezi / rolü verme; davet bağlantısını GET ile kullanma; şifreyi saklama, günlüğe yazma ya da sonradan gösterme; numarayla girişi iş yeri bilinmeden kabul etme (`NEED_PLACE`); istekleri kendiliğinden onaylama; personele push / SMS gönderme; `/personel` sayfalarına analitik ya da çerez bandı ekleme.
