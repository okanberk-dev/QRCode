# Buaze pazarlama sitesi tasarımı

> Son güncelleme: 2026-12-22 (CLAUDE.md §62). Kod: `src/components/marketing/ritim/`
> — `ritim.css` (değişken + bileşen), `blocks.tsx` (sunucu blokları),
> `interactive.tsx` (istemci adaları), `icons.tsx`, `media.ts` (görsel kaydı).
> Kapsam: üst menüsü `.rt-header` olan sayfalar. Panel (`docs/design/DASHBOARD_DESIGN.md`),
> `/r`, `/menu`, `/l`, `/hesap` ayrı tasarımlardır. Giriş, kayıt, onboarding ve hata
> sayfaları `src/components/auth/auth-ui.tsx` ile aynı dili kullanır.

---

## 1. Yaklaşım

Sitenin konusu, masada duran bir QR kartı ve onu okutan müşteridir. Tasarım bu iki
nesneyi öne çıkarır, geri kalan her şey sakin kalır.

1. **Görsel ürünün kendisidir.** Kart, telefon, panel ekranı; örnek veriyle, aynı ışıkta. Stok fotoğraf yok (`MARKETING_IMAGES.md`).
2. **Tek vurgu rengi.** Lime yalnız birincil düğmede, bağlantı altı çizgisinde ve nabız çizgisinde durur. Zemin beyaz, ikinci zemin taş (`#F5F5F3`).
3. **Cevap önce gelir.** Bölüm başlığı çoğu yerde bir sorudur; altındaki ilk paragraf soruyu 40–60 kelimede tek başına yanıtlar, ayrıntı sonra gelir. Okuyan da yapay zekâ da aynı cümleyi alır.
4. **Liste çizgiyle ayrılır, kutuyla değil.** Yetenekler, satırlar ve sözlük ince çizgili listelerdir. Kart yalnız başka bir sayfaya giden görselli bağlantılarda kullanılır.
5. **Adımlar nabız çizgisinde.** Sıralı adımlar (yalnız gerçekten sıralıysa) logodaki nabız çizgisiyle bağlanır; sitenin tek süsü budur.
6. **Hareket azdır.** Görsel kaydırınca çerçevesine oturur (`rt-reveal`), ürün sahneleri ekrandayken oynar. Her karta hover animasyonu, bölüm başına kayma yok.

**Kullanılmaz:** başlık üstü büyük harf etiket, mono yazıyla küçük etiket, başlıkta
tek kelimeyi renkli ya da italik yapmak, düğme ve bağlantı sonuna ok eklemek, orta
nokta ile dizilmiş bilgi satırı, 01/02/03 numaraları (sıra yoksa), gradyan zemin,
kart gölgesi, mühür ve ödül rozeti, dekor ikonları.

---

## 2. Değişkenler (`ritim.css` başı)

| Renk | Değer | Nerede |
|---|---|---|
| `--rt-brand-600` | `#C6F24E` | Birincil düğme (yazı grafit), hover `--rt-brand-hover` `#A8D62E` |
| `--rt-brand-300` | `#C6F24E` | Bağlantı altı çizgisi, koyu zeminde vurgu, metin seçimi |
| `--rt-brand-700` | `#0A0A0A` | Bağlantı, çerçeveli düğme |
| `--rt-brand-950` | `#0A0A0A` | Kapanış paneli, alt bilgi |
| `--rt-ink-900` / `-700` / `-500` | `#0A0A0A` / `#525252` / `#6B6B6B` | Metin / açıklama / soluk (taş zeminde de 4,5:1) |
| `--rt-line` | `#E4E4E0` | İnce çizgi |
| `--rt-cream` | `#F5F5F3` | Taş zemin; görsellerdeki maket zeminiyle aynı ton |

Beyaz zeminde lime yazı ve ince lime çizgi kullanılmaz (okunmaz).

| Yazı | Masaüstü | ≤1279 | Telefon |
|---|---|---|---|
| Ana sayfa H1 (`rt-hero__title`) | 84/82 | 68/68 | 46/47 |
| Kapanış (`rt-t-display`) | 72/72 | 58/60 | 42/44 |
| Sayfa ve bölüm başlığı (`rt-t-h1`) | 54/57 | 46/50 | 35/39 |
| Alt bölüm (`rt-t-h2`) | 42/46 | 38/42 | 30/35 |
| Satır, kart (`rt-t-h3`) | 28/33 | — | 24/30 |
| Açıklama (`rt-t-lead`) | 19/30 | — | 17/27 |
| Metin | 16/25 | — | 16/25 |
| Uzun yazı (`rt-prose`) | 18/30, 68 karakter | — | 17/28 |

Başlıklar **Clash Display 500**, metin **Inter**. Başka ağırlık ve yazı tipi yok:
Clash 600/700 ve JetBrains Mono ön yüklenmez, yalnız kullanan sayfa indirir.
Türkçe Ğ ğ İ Ş ş ve ₺ `src/fonts/inter-turkish` dosyasından gelir (3,4 KB).

Yerleşim: `.rt-container` 1320 px (yan boşluk 32, telefonda 20 → içerik 1256 px);
bölümler arası 136 px, telefonda 80 px. Köşe: düğme 100, büyük panel 32, görsel 28,
kart 20 px. Gölge yalnız açılan menüde.

---

## 3. Bloklar

| Blok | Nerede tanımlı | Kural |
|---|---|---|
| `PhotoHero` | `blocks.tsx` | Yazı solda, görsel sağ kenara kadar taşar. H1 anahtar kelimeyle başlar, sonda nokta yok |
| `PageHead` | `blocks.tsx` | Görselsiz sayfa başı: araç, fiyat, uzun metin |
| `Breadcrumbs` | `blocks.tsx` | Görünen yol; `BreadcrumbList` ile aynı dizi |
| `AnswerBlock` | `blocks.tsx` | "… nedir?" başlığı + 40–60 kelimelik cevap + ayrıntı |
| `PulseSteps` | `blocks.tsx` | Nabız çizgili adımlar; `HowTo` verisi aynı diziden |
| `LinkCards` | `blocks.tsx` | Görselli bağlantı kartı; bütün kart tek bağlantı |
| `ClosingPanel` | `blocks.tsx` | `<main>`'in son bloğu; alt bilgi alt kenarına biner |
| `SitePhoto` | `blocks.tsx` | Görsel; alt metni kayıttan alır, İngilizcesi varsa onu gösterir |
| `rt-ruled`, `rt-rows`, `rt-terms`, `rt-facts` | `ritim.css` | İnce çizgili listeler: yetenek, başlık + açıklama, sözlük, ürün gerçekleri |
| `RelatedGuides` | `RelatedGuides.tsx` | Konunun blog yazıları ve yardım rehberleri (`src/lib/related-guides.ts`) |
| `SceneShowcase` / `ProductScene` | `src/components/product-scenes` | Kodla çizilmiş, oynayan panel ekranları (CLAUDE.md §51) |
| `RtStickyFeature`, `RtSegmented`, `RtCapture` | `interactive.tsx` | Yapışkan adımlar, sekme, e-posta yakalama; içerik sunucuda hazır |
| `FaqList` | `commercial/FaqList.tsx` | `<details>`; `FAQPage` verisi aynı diziden |
| `ComparisonTable`, `PlanComparisonTable` | `commercial/`, kök | İnce çizgili tablo, vurgulu sütun taş zeminde. 1024 px altında yöntem karşılaştırması soru soru bloklara dizilir; yana kaymaz |

Düğmeler: `rt-btn--primary` (lime), `--outline`, `--solid` (grafit). Bir bölümde en
çok bir birincil düğme. Metin bağlantısı `rt-link` ya da `rt-link-arrow` (adı eskiden
kaldı; ok çizmez, lime altı çizilidir).

---

## 4. Sayfa şablonları

- **Ana sayfa** (`src/components/marketing/home/*`): hero → müşteri ekranını deneyin → Buaze nedir → özellikler → nasıl çalışır → Pulse AI → güven → sektörler → platformlar → yorumların ötesinde → ücretsiz QR → fiyat özeti → SSS → kapanış.
- **Özellik** (`FeaturePageLayout`): hero → nedir → yetenekler → adımlar → ekranlar → gerçekler → sektörler → hangi pakette → SSS → rehberler → ilgili özellikler → kapanış.
- **Sektör** (`SolutionPageLayout`): hero → "… nasıl toplanır?" → QR yerleşimi → panel → platformlar → sorular ve şablonlar → (kişisel veri) → SSS → rehberler → ilgili sektörler → kapanış.
- **Hukuki metin** (`legal-route.tsx` + `src/lib/legal/public-pages.ts`): özet, yapışkan içindekiler, `rt-prose`.
- **Blog, yardım, sözlük**: `PageHead` + çizgili liste; yazı sayfasında yan sütunda içindekiler, sonda ürün sayfası.
- **Alt bilgi** (`MarketingFooter`): grafit zemin, gruplu bağlantılar, bülten, şirket kimliği (`getCompanyFacts`), çerez tercihleri, dil.

---

## 5. Yeni sayfa

1. Önce şablona bakın; elle konteyner, renk ve gölge yazmayın.
2. Başlıklar soru ya da konu; ilk paragraf tek başına cevap.
3. Görsel `media.ts` kaydından. Ürünü göstermeyen görsel eklenmez.
4. `buildPageMetadata` + `buildPageGraph` (`src/lib/seo/page.ts`); JSON-LD `jsonLdString` ile.
5. `node scripts/generate-public-routes.mjs`, `node scripts/generate-page-facts.mjs`, `node scripts/generate-og-images.mjs`.
6. 390 ve 1440 px'te bakın: yatay taşma, iki satıra kırılan düğme, alt alta gelen iki birincil düğme olmamalı.
7. Hareket azaltma açıkken ve JavaScript kapalıyken içerik eksiksiz görünmeli.

## 6. Metin

CLAUDE.md §51: yorum akışı tek doğru anlatımla, doğrulanamayan rakam ve isimli alıntı
yok, resmi "siz", tek iletişim adresi `support@buaze.com`, yapay zekâ sağlayıcısı
"Anthropic, yedek olarak OpenAI", fiyat veritabanından.

## 7. Erişilebilirlik

- Odak halkası 2 px grafit, 3 px boşluk; "İçeriğe geç" bağlantısı.
- Metin en az 4,5:1; ölçüm Lighthouse erişilebilirlik 100.
- Menü `aria-expanded` / `aria-controls`, Esc kapatır; kapalı panel `inert`.
- Oynayan her sahnede durdurma düğmesi (WCAG 2.2.2).
