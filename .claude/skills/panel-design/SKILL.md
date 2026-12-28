---
name: panel-design
description: Buaze owner ve admin panellerinde (src/app/admin, src/app/[locale]/dashboard, src/components/{dashboard,admin,panel,ui}) yeni ekran, kart, buton, tablo, grafik ya da form yazarken veya mevcut bir panel ekranını düzenlerken kullan. "Pano" tasarım sisteminin (Fintora + lumin harmanı, siyah + Pulse lime + beyaz palet) renk tokenlarını, buton ailesini, kart yapısını, gezinme düzenini, hareket kurallarını ve yasaklarını verir.
---

# Panel tasarımı — Pano

Tam ölçüler: `docs/design/DASHBOARD_DESIGN.md`. Kod: `src/components/panel/pano/`.
Bu dosya yazarken bakılacak kısa kural listesidir.

## Başlamadan
1. Ekran `.bz-panel` kökünün altında mı? (owner `/[locale]/dashboard/*`, admin `/admin/*`) Değilse bu skill geçerli değil.
2. Önce var olan parçaya bak: `PageHeader` (+ `more`), `Segmented`, `Tabs`, `StatCard`, `Badge`, `Modal`, `PulseSelect`, `PulseMenu`, `APSwitch`, `EmptyState`, `PanoNumber`, `AnalyticsKpiGrid` (sayı kartı), `VolumeChart`, `WizardSteps` + `useStepHistory` + `useWizardDraft`, `SettingsCard`, `ReviewSourceSwitch`.
3. Sayfa sarmalayıcısı: `mx-auto max-w-[1440px] px-4 sm:px-7 py-6 lg:py-8` + bölümler arası `space-y-3` (12 px) ya da `grid gap-3`.
4. Gezinme: günlük ana sayfa → `UserDashboardShell` `navItems` (menünün başlıksız ilk bölümü, en çok 4: Panel, Yorumlar, QR, Analitik); yönetim/araç sayfası → menü bölümü (`railSections`); hesap → menünün altındaki kullanıcı kartı; admin → `admin-nav.ts`. Telefonda aynı liste alt menüye (`pn-dock`) ve menü penceresine (`pn-menu`) kendiliğinden dağılır. Aynı konunun ikinci kaynağı (ör. Google yorumları) ayrı sayfa değil, sayfa içi seçicidir. Kabuğa menü, sayfaya işletme seçici ekleme.

## Sayfa başı
- Sekme başlığı: `export const generateMetadata = panelTitle('Yorumlar', 'Reviews')` (`src/lib/panel-title.ts`); `'use client'` sayfada klasörün `layout.tsx`'ine.
- `PageHeader`: `title` + **tek** `actions` (ana eylem). İkincil işler `more` dizisi (indir, yazdır, arşivle). Durum cümlesi `subtitle`; açıklama `description` (telefonda gizli). `trail` yalnız iç sayfada.
- Kendi h1'ini çizen sayfa `PAGE_TITLE_CLASS` kullanır.

## Renk — yalnız token
| Sınıf | Anlam |
|---|---|
| `bg-pn-canvas` | Gri tuval / kart içi gri yüzey |
| `bg-white` | Kart |
| `text-pn-ink` / `text-pn-muted` | Metin / bütün ikincil metin |
| `text-pn-positive` / `-negative` / `-warn` (+ `bg-…-soft`) | Durum; yanında her zaman kelime ya da işaret |
| `bg-pn-accent text-white` | Siyah: ana düğme ve bulunduğunuz menü satırı |
| `hover:bg-pn-accent-hover` | Siyah hover / basılı |
| `bg-pn-accent-soft` | Açık lime: seçili kart, sakin not kutusu |
| `bg-pn-olive text-pn-ink` | Lime vurgu: siyah üstündeki ikon, seçili çubuk, ikinci seri (CSS'te `var(--pn-green)`) |
| `border-pn-line` | Ayraç; yazı alanının kenarı `--pn-control` |

Elle yazı rengi (`text-[#737373]`), emekli vurgular (`#78FC90`, `#5CF07A`, `#D7FE03`, mor `#5D3EBC` ailesi) ve `pulse-eyebrow` yazma — `tests/pano-guard.test.ts` kırılır.
Recharts'a hex gerekirse: siyah `#111110`, lime `#C6F24E`, açık gri `#E0E0E0`.
Siyah zeminde yazı beyaz; lime zeminde siyah; beyaz ya da gri zeminde lime yazı yok.
Müşterinin seçtiği renkler (işletme rengi, menü vurgusu, sadakat kartı, QR, anket vurgusu) veridir, değiştirme.

## Düğme ve seçici
- Ana eylem → `bz-btn-primary` (siyah hap). Sayfada en çok bir tane; pencere kendi içinde bir tane.
- İkincil → `bz-btn` (tuvalde beyaz, kartta gri; çerçeve yok). Yalnız ikon → `bz-btn-icon`; kartın köşesindeki ↗ / kapat → `pn-arrow-btn`, `pn-quiet-btn`.
- Dönem, bu işletme / tümü, liste / takvim → `Segmented`. Kendi paneli olan bölümler → `Tabs`. İkisi de sakindir; siyah seçici yazma.
- Köşeli düğme yok (`rounded-lg` / `rounded-md`). Aç-kapa → `APSwitch`, tek seçim alanı → `PulseSelect`, satır menüsü → `PulseMenu`.

## Kart ve liste
- İçerik → `bz-card p-5 sm:p-6`. Baş → `pn-card-head` + `<h2 className="pn-card-title">` + yanında en çok bir şey.
- Sayfanın en önemli verisi → tek beyaz ana kart (`RatingOverviewCard`). Aynı sayıyı sayfada iki kez yazma.
- Gerçek liste → `pn-list` + `pn-list-row` (ince çizgi). Tek başına bir-üç satır → `pn-row` (gri).
- Seçim kartı (tema, şablon, durum) → beyaz; seçili olan 2 px siyah halka + `bg-pn-accent-soft`.
- Kart içi sütunlar kutunun genişliğine bakar (`@container` + `@min-[…px]:`), `sm:` / `lg:` ekranı ölçer ve yan menü açıkken yanılır.
- Boş durum ne yapılacağını söyler ve tek düğmesi vardır.

## Sihirbaz
- `WizardSteps` (+ `surface="card"` pencere içinde, `locale`), adım başına tek beyaz kart. Alt çubuk: gri "Geri" + siyah ana hap ("İleri", son adımda işin adı); `data-wizard-bar` taşır. Vazgeçme "Vazgeç".
- Telefonun geri hareketi bir adım geri: `useStepHistory`; kaydedince önce `leave()`.
- Yarım kalan form: `useWizardDraft` (bir hafta, bu tarayıcı). Şifre ve gizli bağlantı yazma.

## Tipografi
- Plus Jakarta Sans. Başlık ve büyük sayı `font-medium` (500); gövde 400; en küçük 12 px.
- Büyük sayı: `<PanoNumber value="37.201,00" />`; kesir otomatik gri.
- Cümle düzeni: `uppercase`, harf aralığı, `bz-mono` yok.

## Hareket
- Süreler `pano.css`'ten: 120 ms basma, 160–200 ms hover ve seçici, 240–260 ms kayma; `prefers-reduced-motion` altında kapalı.
- Kartlara hover'da kaldırma, sayfaya giriş animasyonu ekleme.

## Yapay zekâ
- AI çağrısı yalnız kullanıcı bir düğmeye basınca ("Taslak oluştur", "AI taslağı", "Özet çıkar"). Sayfa ya da kayıt açılınca kendiliğinden AI çalıştırma (CLAUDE.md §15).

## Kontrol listesi (bitirmeden)
- [ ] `node --import tsx --test tests/pano-guard.test.ts tests/pano-design.test.ts` geçiyor.
- [ ] Sayfada tek siyah düğme; ikon düğmelerin `aria-label`'ı var.
- [ ] 320 ve 390 px: tek sütun, yatay taşma yok, dokunma alanı ≥ 44 px, yazı alanı 16 px; 820 ve 1440 px'te de bakıldı.
- [ ] Boş, yükleniyor, hata ve yetkisiz hali var; metinler TR + EN.
- [ ] Odak halkası görünür; kontrast AA.
- [ ] `loading.tsx` sayfa sarmalayıcısıyla aynı (CLAUDE.md §40.10).
