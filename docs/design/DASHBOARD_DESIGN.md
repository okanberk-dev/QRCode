# Buaze panelleri — "Pano" tasarım sistemi

> Kaynak: iki Behance konsepti harmanlandı.
> **Fintora** ("Modern Fintech CRM & SaaS Dashboard", Sriraj Mohan, 2026):
> düzen, renk, yazı tipi, kart ve grafik dili — 18 görsel 3840 px
> genişlikte incelendi (`#111110`, `#F6F6F6`, `#FFFFFF`; Plus Jakarta Sans; 1440 px tuval, 20 px kenar,
> 16 px oluk). **lumin** ("Online Bank / Finance SaaS", Mikalai Haluza,
> 2024): yalnız kayan sekme hapı ve gri kesirli sayılar kaldı; koyu/ışımalı
> kahraman kart, üst üste binen kartlar ve kısayol kutuları 2026-11-28'de kaldırıldı.
> **Renk (2026-11-28):** siyah `#111110` dolgu, Pulse lime `#C6F24E` vurgu,
> beyaz kart, `#F6F6F6` tuval. Denenip geri alınanlar: mor + beyaz
> (2026-11-27) ve Fintora yeşili `#78FC90` (2026-11-28, bir gün).
> İçerik, logo ve marka Buaze'nindir. Referansların logosu, adı ("Greyola",
> "lumin"), avatar fotoğrafları, illüstrasyonları ve metinleri kullanılmaz.
>
> Kod: `src/components/panel/pano/`. Kapsam: `.bz-panel` kökünün olduğu
> sayfalar (owner `/[locale]/dashboard/*`, admin `/admin/*`). Pazarlama
> "Ritim" (`MARKETING_DESIGN.md`), `/r`, `/menu`, `/l`, `/hesap`, auth ve
> e-postalar bu sistemi kullanmaz.

---

## 1. Tasarım dili — 10 kural

1. **Gri tuval, beyaz kartlar.** Zemin `#F6F6F6`; her içerik bloğu
   çerçevesiz beyaz, 24 px köşeli karttır. Gölge yok.
2. **Solda etiketli menü, üstte hap sekmeler.** Günlük 4 sayfa üstte beyaz
   haplar; yönetim, araçlar, hesap ve admin sayfa grupları solda ikon +
   isimle (daraltılınca ikon + ipucu). Aktif olan her yerde siyah dolar,
   yazısı beyaz; aktif menü satırının ikonu lime.
3. **Siyah, lime, beyaz.** Siyah `#111110` (ana buton, aktif hap, ikon
   dairesi), lime `#C6F24E` (vurgu: siyah üstünde ikon/nokta, lime zemin
   üstünde siyah yazı), açık lime `#F4FBDC` (seçili satır, sakin not),
   beyaz kart, tuval `#F6F6F6`. Siyah zeminde yazı beyaz, lime zeminde
   yazı siyah; beyaz zeminde lime yazı yok (okunmaz).
4. **Hap ve daire.** Metinli her buton hap; ikonlu her buton dairedir.
   Tuvalde beyaz, beyaz kart içinde gri (`#F6F6F6`). Çerçeve yok.
5. **Plus Jakarta Sans, orta kalınlık.** Başlıklar ve büyük sayılar 500;
   gövde 400. Büyük harf etiket yok.
6. **Sayının kesri gri.** `37.201,00` → `37.201` siyah, `,00` gri.
7. **Klasörlü yol göstergesi.** Sayfa başlığının üstünde
   "📁 Panel → 📁 Yorumlar"; geri butonu yok.
8. **Tek ana kart.** Sayfanın en önemli verisi beyaz kartta: büyük sayı,
   önceki döneme göre değişim, onu oluşturan sayılar ve gün gün çubuklar.
   Aynı sayı sayfada iki kez yazılmaz; rengi olan sayı kendi noktasını taşır,
   ayrı lejant gerekmez. Koyu dolgulu kahraman kart ve kısayol hapları yok.
9. **Taralı grafik.** Çubuk ve ilerleme göstergelerinde dolmayan / seçili
   olmayan kısım 45° çizgili gridir; seçili çubuk lime + taralı, ipucu siyah hap.
10. **Sakin hareket.** Aktif sekme hapı sekmeler arasında kayar (420 ms);
    ok butonu hover'da siyah dolup 45° döner; basınca her buton %3 küçülür.

---

## 2. Renkler

Tokenlar `globals.css` `@theme` bloğunda `--color-pn-*` (Tailwind
`bg-pn-accent`, `text-pn-ink`, `border-pn-line`…). Panel dışında Pulse
değerleri, panelde (`:root:has(.bz-panel)`) aşağıdakiler; paylaşılan
bileşenler iki yüzeyde de doğru rengi alır.

| Token | Panel | Kullanım |
|---|---|---|
| `pn-accent` | `#111110` | Siyah: ana buton, aktif sekme/hap, ikon dairesi, grafik ana seri |
| `pn-accent-hover` | `#2B2B2A` | Siyah buton hover / basılı |
| `pn-accent-soft` | `#F4FBDC` | Açık lime: seçili liste satırı, sakin not kutusu |
| `pn-accent-ink` | `#111110` | Beyaz üstünde vurgu metni / ikon |
| `pn-olive` | `#C6F24E` | Lime: ikinci veri serisi, seçili çubuk, siyah üstünde ikon |
| `pn-canvas` | `#F6F6F6` | Tuval, kart içi gri yüzey ve butonlar |
| `pn-line` / `pn-line-strong` | `#EBEBEB` / `#E0E0E0` | Ayraç, input çerçevesi |
| `pn-ink` | `#111110` | Metin; ipucu (tooltip), bildirim (toast), telefon çerçevesi |
| `pn-ink-2` / `pn-ink-3` | `#1C1C1B` / `#2B2B2A` | Nötr koyu katmanlar |

Siyah `#000000` (`--pn-deep`) koyu yüzeylerdir: seçim çubuğu, deneme
bandı, bildirim. Üstünde vurgu lime `#C6F24E` (`--pn-green`), birincil
buton lime hap + siyah yazı (`bz-btn-lime`). İkincil metin `#737373`,
soluk metin `#9A9A9A`, olumsuz `#D92D20` (rozet `#D92D20` / `#FDECEC`).
Durum renkleri anlamını korur: olumlu `#23863A` (açık zeminde), olumsuz
`#D92D20`. Grafik kütüphanesine hex gerekirse: siyah `#111110`, lime
`#C6F24E`, açık gri `#E0E0E0`.
Müşterinin seçtiği renkler (işletme rengi, menü vurgusu, sadakat kartı,
QR, anket vurgusu) veridir; panel paletine çevrilmez.

---

## 3. Tipografi — Plus Jakarta Sans

| Rol | Boyut | Ağırlık |
|---|---|---|
| H1 sayfa başlığı | 34 px (mobil 28) | 500, -0,02em |
| H1 kompakt | 30 px (mobil 24) | 500 |
| Kart başlığı (`pn-card-title`) | 20 / 26 | 500 |
| Büyük sayı (`pn-num`, StatCard) | 36–48 px | 500, -0,025em, kesir gri |
| Gövde | 14 / 20 | 400 |
| Buton / sekme | 14 / 20 | 500 |
| Küçük / tarih | 13 px | 400, `#9A9A9A` |
| Rozet | 12 px | 500 |

---

## 4. Ölçüler

| Öğe | Değer |
|---|---|
| Sol menü genişliği | 256 px açık, 76 px daraltılmış; satır 42 px, ikon kutusu 34 px |
| Üst satır yüksekliği | 80 px; sekme hapı 44 px, aralık 8 px |
| Üst satır daire butonları / avatar | 46 px |
| Kartlar arası | 10 px |
| Kart iç boşluğu | 20–28 px (mobil 20) |
| Kart köşesi | 24 px; koyu kart 28 px; kart içi gri kutu 18 px |
| Liste satırı (`pn-row`) | gri, 16 px köşe, 40 px ikon dairesi |
| Kart içi daire buton (↗) | 44 px gri |
| Buton | 44 px (küçük 36 px) |
| Input | 46 px hap, `1px pn-line` |
| Menü / popover | 24 px köşe, madde 44 px |
| Modal | 28–32 px köşe |

---

## 5. Bileşenler

### 5.1 Kabuk (masaüstü ≥1024)
```
┌──────┬──────────────────────────────────────────────────────────────┐
│ ◆    │ [Panel] (Yorumlar) (QR) (Analitik)                     [+ QR][⌕][🔔][●] │ 80px
│      │                                                              │
│ (👥) │  📁 Panel → 📁 Yorumlar                                       │
│ (🍴) │  Yorumlar                               (⌕)(⚙)[📅 Son 7 gün ⌄]│
│ (🎁) │  ┌────────┐┌────────┐┌────────┐                              │
│ (📖) │  │  kart  ││  kart  ││  kart  │                              │
│      │                                                              │
│ (🎧) │                                                              │
└──────┴──────────────────────────────────────────────────────────────┘
```
- **Sol menü** (`PanelRail`): üstte logo + "buaze", altında işletme seçici
  (owner), sonra başlıklı bölümler — owner: Genel (Panel, Yorumlar, QR,
  Analitik; üst sekmelerle aynı sayfalar), Yönetim (Platform bağlantıları,
  İşletmeler), Araçlar (Müşteriler, Menü, Sadakat, Anketler, Denetim,
  Kılavuz); admin: her sayfa grubu bir bölüm.
  Beyaz, 28 px köşeli yüzen panel (tuvalden 10 px içeride). Satır = 34 px
  ikon kutusu + isim; hover gri, aktif satır siyah + beyaz yazı + lime ikon.
  Altta kullanıcı kartı (avatar + ad + ikinci satır; owner'da Hesabım'a,
  admin'de Profilim'e gider) ve yanında yuvarlak düğmeler: Yardım merkezi
  (owner) ve menüyü daralt.
  1440 px altında varsayılan daraltılmış (76 px, ikon + ipucu; admin
  grupları sağa açılan menü); seçim `localStorage` `buaze:panel:sidebar`.
  Pencere 950 px'ten kısaysa satırlar sıklaşır, böylece liste kısa
  ekranlarda da kaymadan sığar; yine de sığmazsa kendi içinde kayar.
  "Yorumlar" satırı okunmamış düşük puan sayısını taşır (`lowRatingBadge`).
- **Üst satır** (`PanelTopNav`): tuvalin üstünde 4 beyaz hap (Panel,
  Yorumlar, QR, Analitik; Google yorumları Yorumlar'ın içinde); aktif sekme tek bir siyah hap, sekmeler
  arasında kayar. Sağda "QR oluştur" beyaz hap (≥1280), arama alanı
  (`SearchTrigger`, ≥1280 hap, altında daire), bildirim, avatar.
- Sayfa, sekme satırının altında kendi sütununda kayar (§42.5.1).

### 5.2 Sayfa başlığı (`PageHeader`)
Klasörlü yol göstergesi (`PanelBreadcrumb`: "Panel → sayfa adı", ilk adım
panel ana sayfasına bağlantı; `crumb` prop'u son adımı değiştirir,
`crumb={false}` gizler), altında H1, sağda aynı hizada eylemler (daire
butonlar, tarih hapı, siyah ana eylem). Mobilde yol göstergesi gizli.

### 5.3 Butonlar
| Sınıf | Görünüm |
|---|---|
| `bz-btn-primary` | Siyah hap, beyaz yazı (sayfada en çok bir) |
| `bz-btn-lime` | Lime hap, siyah yazı (siyah yüzey üstünde ya da basılı filtre) |
| `bz-btn` / `bz-btn-ghost` | Tuvalde beyaz hap, kart/menü/pencere içinde gri hap; çerçeve yok |
| `bz-btn-danger` | Beyaz hap, kırmızı yazı |
| `bz-btn-icon` | 40 px daire; tuvalde beyaz, kartta gri |
| `pn-icon-btn` | 46 px beyaz daire (üst satır, sayfa başlığı) |
| `pn-arrow-btn` | 44 px gri daire, ↗; hover siyah + 45° döner |
| `pn-side-item` | Sol menü satırı: 34 px ikon kutusu + isim, aktif siyah + lime ikon |

### 5.4 Kartlar
- `bz-card`: beyaz, 24 px. Başlık `pn-card-title` + gri tarih satırı,
  sağda ↗ ya da tarih hapı.
- `RatingOverviewCard` (ana sayfa): dönemin ortalama puanı büyük, yanında onu
  oluşturan üç sayı (Puan, Yönlendirme, Geri bildirim), altında gün gün
  çubuklar. İki seri rengi sayının yanındaki noktada durur; değişim hapı
  (`pn-change`) her sayının altındadır.
- `AnalyticsKpiGrid`: sayılar tek kartta ince çizgilerle ayrılır (telefonda
  2 sütun). Hiçbirinin değişimi yoksa değişim satırı hiç çizilmez.
- Boş durum (`EmptyState`) kart içindeyse kendi kutusunu çizmez.
- `pn-row`: gri liste satırı (ikon dairesi + isim + değer/↗).

### 5.5 Sayı (`PanoNumber`)
Tam kısım siyah, ondalık ve önek/sonek gri. `StatCard` ve analitik KPI'ları.

### 5.6 Rozet (`bz-badge`)
24 px hap. `ok` yeşil yazı açık yeşil zemin, `danger` kırmızı yazı açık
kırmızı zemin, `lime` siyah zemin beyaz yazı, `dark` koyu zemin + lime nokta.

### 5.7 Sekmeler / segment
Beyaz haplar arası 8 px, aktif siyah hap (beyaz yazı). Kart/menü içinde pasif sekmenin
zemini yok (Fintora "All / Unread"). Seçim kartları (tema, yazı tipi, durum,
şablon kartı) beyaz kalır; seçili olan 2 px siyah halka ve açık lime
zeminle işaretlenir. İlerleme çubuğunun dolgusu siyah (`ProgressBar`
varsayılanı), siyah yüzeyde lime.

**Yorumlar kaynak seçici** (`ReviewSourceSwitch`): Yorumlar sayfasının QR
geri bildirimleri ile Google yorumları aynı sayfanın iki bölümüdür. Beyaz
kapsül içinde iki bölüm; aktif bölüm siyah hap + lime ikon dairesi + sayı.
Owner gelen kutusunda araç çubuğu iki satırdır: [kaynak seçici · arama ·
"Filtreler" (sayılı, tarih/puan/platform/durum penceresini açar)] ve altında
sakin durum sekmeleri (`InboxStatusTabs variant="soft"`: pasif gri metin,
aktif beyaz hap). Başlık, araç çubuğu ve kartlar diğer sayfalarla aynı sol
çizgidedir (24 px). Yanıt kutusunun başlığında "AI taslağı" (siyah hap, lime
kıvılcım) + "Şablonlar"; yapay zekâ yalnız bu düğmelerle çalışır, yorum
açılınca kendiliğinden taslak ya da özet üretilmez.

### 5.8 Menü, popover, komut paleti
Beyaz, çerçevesiz, 24 px köşe, yumuşak gölge; madde 44 px, 12 px köşe,
hover ve seçili gri. Komut paleti: 52 px gri arama hapı + gri kapat dairesi,
satırlar 16 px köşe, aktif satırda ikon dairesi siyah.

### 5.9 Grafik
Çubuklar yuvarlak; ana seri siyah, ikinci seri lime; seçili çubuk lime +
taralı, pasif çubuklar açık gri; ipucu siyah yuvarlak kutu (değer önünde lime nokta);
ızgara kesikli `pn-line`; eksen çizgisi yok.

**Gün çizelgesi** (`dashboard/attendance/_components/TodayTab.tsx`): bir günün
zamanını kişi kişi gösterir. Saatler yalnız en üstte, kişi başına bir şerit;
plan soluk bant (`#EBEBEB`), gerçek süre 10 px siyah çubuk, sürüyorsa ucu lime
ve dikey "şimdi" çizgisinde biter, gecikme ince kırmızı tarama. Durum sağda
sözle yazar (renk tek başına anlam taşımaz). Telefonda şerit adın altındadır.
**Ay kareleri** (`day-mark.tsx`): çalıştı dolu siyah, geç kaldı kırmızı nokta,
çıkış yok / gelmedi kırmızı çerçeve, izinli gri, sıradaki gün soluk çerçeve;
üstünde açıklama satırı bulunur.

### 5.10 Sihirbazlar (`WizardSteps` kiti)
Masaüstünde adım hapları (28 px numara dairesi; aktif siyah + beyaz, biten
beyaz + siyah tik, sıradaki beyaz + gri); telefonda "Adım 2 / 3 · Maddeler"
satırı + ince siyah ilerleme. `surface="card"` beyaz kart/pencere içinde
pasif hapları gri yapar, `locale` telefon metnini seçer. Adım gövdesi tek
beyaz kart (20 px başlık + tek satır gri yardım); seçim satırları gri, seçili
olan açık lime + 1,5 px siyah halka + siyah tik; özet adımı döküm satırları.
Alt çubuk: gri "Geri" + siyah ana hap; telefonda tam genişlik, alta yapışık,
güvenli alan boşluklu.

### 5.11 Arama (`SearchTrigger` + palet)
Üst satırda beyaz arama hapı (ipucu metni + ⌘K / Ctrl K çipi). Palet:
masaüstünde ortada 640 px beyaz pencere, telefonda tam ekran. Boş sorguda
"Hızlı işlemler" ve "Son açılanlar" (`buaze:palette:recent:owner|admin`,
yalnız panel yolları, yorum metni saklanmaz); yazınca Sayfalar (kendi ikonu
+ tek satır açıklama, ham yol yok), İşletmeler (işletme renkli kısaltma),
Yorumlar (5 küçük yıldız, isim, göreli tarih, eşleşme vurgulu kesit).
Grup başlıkları cümle düzeninde + sayı. Kod `src/components/panel/search/`.

### 5.12 Yan panel (çekmece)
Masaüstünde ekran kenarından 8 px içeride, 32 px köşeli beyaz panel;
mobilde tam ekran.

### 5.13 Saat alanı ve yazdırma
- Saat girişi `ClockField` (`dashboard/attendance/_components/`): her tarayıcıda
  24 saat; "8", "830", "24:00" anlaşılır. Tarayıcının kendi `type="time"`
  alanını kullanma, İngilizce tarayıcıda "09:00 AM" yazar.
- Panelden kâğıda çıkan her şey `usePrintHost` (`src/components/panel/print/`):
  sayfa, gövdeye eklenen ayrı bir kapta çizilir, yazdırınca silinir. A4'e
  dizilen parçalar mm ile ölçülür, kod vektördür.

---

## 6. Hareket

| Ne | Süre | Davranış |
|---|---|---|
| Sekme hapı | 420 ms `cubic-bezier(.32,.72,0,1)` | aktif sekmeye kayar |
| Hover | 200 ms | zemin rengi |
| Basma | 120 ms | `scale(.97)` |
| Ok butonu | 260 ms | siyah dolar, ↗ 45° döner |
| Sol menü daralt/aç | 320 ms | genişlik kayar; daraltılmışta isim ipucunda |
| Menü açılışı | 200 ms | ölçek .96→1 + saydamlık |
| Telefonda menü | 340 ms | düğmenin olduğu köşeden büyür; üç çizgi çarpıya döner |
| Sayfa girişi | 360 ms | içerik 8 px aşağıdan, rota değişiminde bir kez |

`prefers-reduced-motion: reduce` → hepsi kapalı.

---

## 7. Mobil (<1024)

- Sol menü ve sekme satırı yok; üstte beyaz bar (logo, arama, bildirim),
  altta alt menü (`pn-dock`).
- Telefonda (<640) tuval beyaz, kartlar gri `#F6F6F6`; kart içindeki
  butonlar ve satırlar beyaz. Menüler alttan açılır, üstte tutamaç.
- **Alt menü** (`PanelMobileNav`, `pn-dock`, 2026-12-22): iki parça, kenarlardan
  12 px içeride, en çok 440 px, 62 px yüksek. (1) Beyaz çubuk: günlük 4 sayfa,
  simge + ad; bulunduğunuz sayfanın arkasında **tek siyah hap** durur ve
  sekmeler arasında kayar (420 ms; masaüstündeki sekmelerin aynısı), simgesi
  lime. Hap dokunuşa hemen cevap verir, sayfa yüklenince yerleşir.
  "Yorumlar"da okunmamış düşük puan sayısı kırmızı yazar. (2) Yanında yuvarlak
  "Menü" düğmesi: beyaz; sayfa menüdeyse siyah; menü açıkken lime ve çarpı.
  Arkasında sayfa tuval rengine solar, yazıların altından içerik görünmez.
- **Menü** (`pn-menu`): düğmeden yukarı büyüyen beyaz pencere (30 px köşe).
  İşletme seçici, "Yönetim" ve "Araçlar" iki sütunlu karolar (simge + ad,
  54 px; tek kalan son karo tüm satırı kaplar), altta hesap satırı ve
  Faturalama / Bildirimler / Yardım / Çıkış. 390×664 ekranda kaymadan sığar.
  Alt menü açıkken de yerindedir; arka plana, çarpıya ya da Escape'e basınca
  kapanır, odak düğmeye döner.
- `--dash-bottom-nav-h` alt menünün kapladığı yüksekliktir (62 px + alt boşluk
  + 8 px); yapışkan çubuklar, bildirimler ve sayfa sonu bunun üstünde kalır.
  Sihirbazın kendi alt çubuğu ekrandayken (`[data-wizard-bar]`) alt menü
  çekilir, üstteki çubukta menü düğmesi görünür.

---

## 8. Kod haritası

| Dosya | İçerik |
|---|---|
| `src/components/panel/pano/pano.css` | Panel kapsamı: tokenlar, yazı tipi, `bz-*` yeniden tanımı, `pn-*` parçalar, hareket, güvenlik ağı |
| `src/components/panel/pano/PanelRail.tsx` | Etiketli, daraltılabilir sol menü (`RailSection`) |
| `src/components/panel/pano/PanelTopNav.tsx` | Kayan haplı sekme satırı, `MenuLinks` |
| `src/components/panel/pano/PanelMobileNav.tsx` | Telefon ve tablet: üst bar, alt menü (`pn-dock`), menü penceresi (`pn-menu`) |
| `src/components/notifications/useLowRatingCount.ts` | Menülerdeki okunmamış düşük puan sayısı (zilden gelir, ek istek yok) |
| `src/components/panel/pano/PanelBreadcrumb.tsx` | Klasörlü yol göstergesi |
| `src/components/panel/pano/PanoNumber.tsx` | Kesri gri sayı |
| `src/components/panel/search/` | `SearchTrigger`, `PaletteFrame`, `search-utils.ts` |
| `src/components/ui/WizardSteps.tsx` | Sihirbaz kiti (adım hapları, adım kartı, seçim satırı, alt çubuk) |
| `src/components/panel/pano/sentence-case.ts` | Büyük harf etiketleri cümle düzenine çevirir |
| `src/components/dashboard/UserDashboardShell.tsx` | Owner kabuğu |
| `src/components/admin/AdminPanoChrome.tsx` | Admin kabuğu (admin-nav.ts'ten) |
| `src/components/dashboard/home/` | Ana sayfa kartları: `RatingOverviewCard`, `WaitingCard`, `HomeBreakdowns`, `FirstRunCard` |
| `src/components/dashboard/analytics/AnalyticsKpiGrid.tsx` | Sayı kartları (analitik, müşteriler) |
| `src/components/panel/qr/` | QR penceresi, QR noktası listesi, yazdırma kiti |
| `src/components/panel/print/usePrintHost.ts` | Ortak yazdırma (baskı kiti, kapı afişi, personel fişleri) |
| `src/components/panel/nfc/NfcDialog.tsx` | NFC etiketine yazma (sadakat kartı, mesai takibi) |
| `src/app/[locale]/dashboard/attendance/_components/` | Mesai takibi: gün çizelgesi, rapor, personel, ayarlar, kurulum (CLAUDE.md §68) |
| `src/components/root/fonts.ts` | `--font-jakarta` |
| `.claude/skills/panel-design/SKILL.md` | Yeni panel ekranı yazarken kurallar |
| `tests/pano-design.test.ts`, `tests/pano-guard.test.ts` | Sayı / cümle düzeni; panel dosyalarında eski renk yasağı |

**Güvenlik ağı** (`pano.css` sonu) yalnız eski işaretleme içindir: satır
içi segment kontrolleri (bir izin içindeki — `bg-pn-canvas`, `tablist`,
`group` ya da ızgara olmayan `radiogroup` — doğrudan çocuk, `bg-white` /
`shadow-sm` aktif öğe) siyah hap olur (`data-tone="soft"` hariç); kart ızgarasındaki seçim kartlarına
dokunmaz, küçük kart başlıkları 20 px olur,
`.uppercase` ve `.pulse-eyebrow` büyük harf yazmaz, büyük tabular sayılar
500 olur, kart ızgarası 10 px aralık alır. Yeni kod buna güvenmez.

---

## 9. Yapma

- Panelde emekli vurguları (Fintora yeşili `#78FC90` / `#5CF07A`, lumin
  lime `#D7FE03`, mor `#5D3EBC` ailesi) ya da `pulse-eyebrow` yazma (koruma
  testi kırılır). Lime için `pn-*` tokenlarını kullan (`bg-pn-olive`,
  `var(--pn-green)`). Müşterinin marka/menü renk varsayılanları ve resmi
  platform renkleri istisnadır (testteki listeye eklenir).
- Geri butonu, köşeli buton, büyük harf etiket, kart gölgesi ya da dış
  çerçeve ekleme.
- Beyaz zemine lime yazı yazma (okunmaz); lime zeminde yazı siyah,
  siyah zeminde yazı beyaz ya da lime.
- Mor, eski yeşil ya da başka bir marka rengini panel vurgusu yapma; vurgu siyah +
  limedir. Müşterinin seçtiği renkler veridir, değişmez.
- Referansların logosunu, adını, fotoğraflarını ya da metnini kullanma.
