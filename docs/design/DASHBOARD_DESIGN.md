# Buaze panelleri — "Pano" tasarım sistemi

> Kaynak: iki Behance konsepti harmanlandı.
> **Fintora** ("Modern Fintech CRM & SaaS Dashboard", Sriraj Mohan, 2026):
> düzen, renk, yazı tipi, kart ve grafik dili — 18 görsel 3840 px
> genişlikte incelendi (`#111110`, `#F6F6F6`, `#FFFFFF`; Plus Jakarta Sans; 1440 px tuval, 20 px kenar,
> 16 px oluk). **lumin** ("Online Bank / Finance SaaS", Mikalai Haluza,
> 2024): yalnız gri kesirli sayılar ve kayan hap kaldı; koyu/ışımalı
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
2. **Her şey solda.** Etiketli menü logo, bildirim, işletme seçici, arama ve
   bütün sayfaları taşır; sayfanın üstünde ikinci bir satır yoktur. Menü
   daraltılınca günlük sayfalar, arama ve bildirim üst satıra geçer.
3. **Siyah tek iştir.** Siyah hap yalnız sayfanın ana eylemi ve menüde
   bulunduğunuz yerdir; sayfada en çok bir siyah düğme olur. Dönem, sekme,
   filtre gibi seçiciler sakindir: yumuşak zemin, seçili parça beyaz.
4. **Lime vurgudur, yazı değil.** `#C6F24E` siyah üstünde ikon ve nokta,
   seçili çubuk, küçük sayı rozeti. Lime zeminde yazı siyah; beyaz ya da gri
   zeminde lime yazı yok (okunmaz).
5. **Hap ve daire.** Metinli her düğme hap, ikonlu her düğme daire. Tuvalde
   beyaz, beyaz kart içinde gri. Çerçeve yok; yalnız içine yazılan alanın
   çerçevesi vardır.
6. **Plus Jakarta Sans, orta kalınlık.** Başlıklar ve büyük sayılar 500,
   gövde 400. Büyük harf etiket, mono yazı yok. İkincil metnin tek rengi
   vardır (`pn-muted`).
7. **Tek satır başlık.** Sayfa adı solda, ana eylem aynı satırda sağda.
   Menüden doğrudan açılan sayfada yol göstergesi yok; iç sayfada vardır.
8. **Bir sayı bir kez.** Sayfanın en önemli verisi tek beyaz kartta: büyük
   sayı, önceki döneme göre değişim, onu oluşturan sayılar. Aynı sayı ikinci
   kez yazılmaz; koyu dolgulu kahraman kart ve kısayol hapı yok.
9. **Liste çizgiyle ayrılır.** Gerçek listeler (`pn-list`) kart içinde ince
   çizgili satırlardır; gri kutu (`pn-row`) yalnız tek başına duran bir-üç
   satır içindir.
10. **Sakin hareket.** Seçici parçası kayar, düğme basınca %3 küçülür, sayfa
    içeriği hemen durur. Kartlar hover'da kalkmaz.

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
| `pn-muted` | `#616161` | Bütün ikincil metin (beyaz ve gri zeminde 4,5:1) |
| `pn-positive` / `-soft` | `#1E7A33` / `#E6F7EA` | Olumlu yazı / zemini |
| `pn-negative` / `-soft` | `#C9271B` / `#FDECEC` | Olumsuz yazı / zemini |
| `pn-warn` / `-soft` | `#8A5A00` / `#FFF4D6` | Uyarı yazı / zemini |

| CSS değişkeni | Değer | Kullanım |
|---|---|---|
| `--pn-control` | `#8C8C8C` | İçine yazılan ya da işaretlenen alanın kenarı (3:1) |
| `--pn-ring` | 2 px beyaz + 2 px siyah | Tek odak halkası |
| `--pn-seg` / `--pn-seg-shadow` | %5,5 siyah / ince gölge | Sakin seçicinin zemini / seçili parçası |

Siyah `#000000` (`--pn-deep`) koyu yüzeylerdir: seçim çubuğu, bildirim.
Yazı rengi yalnız tokendır (`text-pn-ink`, `text-pn-muted`,
`text-pn-positive`, `text-pn-negative`, `text-pn-warn`); elle yazılmış hex
yazı rengini `tests/pano-guard.test.ts` yakalar. Bir şeyin iyi ya da kötü
olduğunu renk tek başına söylemez, yanında kelime ya da işaret vardır.
Grafik kütüphanesine hex gerekirse: siyah `#111110`, lime `#C6F24E`, açık
gri `#E0E0E0`.
Müşterinin seçtiği renkler (işletme rengi, menü vurgusu, sadakat kartı,
QR, anket vurgusu) veridir; panel paletine çevrilmez.

---

## 3. Tipografi — Plus Jakarta Sans

| Rol | Boyut | Ağırlık |
|---|---|---|
| Sayfa başlığı (`PAGE_TITLE_CLASS`) | 30 px (tablet 28, telefon 26) | 500, -0,02em |
| Kart başlığı (`pn-card-title`) | 20 / 26 | 500 |
| Büyük sayı (`pn-num`, StatCard) | 28–48 px | 500, -0,025em, kesir gri |
| Gövde | 14 / 20 | 400 |
| Düğme / seçici | 14 / 20 | 500 |
| Küçük / tarih | 13 px | 400, `pn-muted` |
| Rozet, menü bölüm adı | 12 px | 500 |

Sayfa başlığı başka boyda yazılmaz; kendi h1'ini çizen sayfa
`PAGE_TITLE_CLASS`'ı alır. En küçük yazı 12 px'tir.

---

## 4. Ölçüler

| Öğe | Değer |
|---|---|
| Sol menü | 256 px açık, 76 px daraltılmış; satır 42 px, ikon kutusu 34 px |
| Üst satır (yalnız menü daraltılınca) | 80 px; sekme hapı 44 px |
| Yuvarlak düğme (üst satır, sayfa başı) | 46 px |
| Kartlar arası | 12 px |
| Kart iç boşluğu | 20–28 px (telefonda 20) |
| Kart köşesi | 24 px; kart içi gri kutu 18 px |
| Liste satırı | `pn-list-row` en az 64 px, ince çizgi; `pn-row` gri, 16 px köşe |
| Düğme | 44 px (küçük 36 px; telefonda en az 44) |
| Seçici (`Segmented`, `Tabs`) | 36 px parça, 3 px iç boşluk; telefonda 44 px |
| Yazı alanı | 46 px hap, 1 px `--pn-control`; telefonda yazı 16 px |
| Menü / popover | 24 px köşe, madde 44 px |
| Modal | 28–32 px köşe |

---

## 5. Bileşenler

### 5.1 Kabuk (masaüstü ≥1024)
```
┌───────────────┬─────────────────────────────────────────────────────┐
│ ◆ buaze    🔔 │  Yorumlar                     [Dışa aktar] [● Ana iş] │
│ [K] Moda    ⌄ │  Bugün 4 puan geldi.                                  │
│ ⌕ Ara     ⌘K │  ┌──────────────┐┌──────────────┐                     │
│ ▪ Panel       │  │     kart     ││     kart     │                     │
│   Yorumlar  3 │  └──────────────┘└──────────────┘                     │
│   QR kodları  │  ┌──────────────────────────────┐                     │
│   Analitik    │  │             kart             │                     │
│ Yönetim …     │  └──────────────────────────────┘                     │
│ Araçlar …     │                                                       │
│ (A) Ayşe  ⌄ ⇤│                                                       │
└───────────────┴─────────────────────────────────────────────────────┘
```
- **Sol menü** (`PanelRail`): beyaz, 28 px köşeli, tuvalden 10 px içeride
  yüzen panel. Yukarıdan aşağı: logo + bildirim, işletme seçici (owner),
  arama alanı (⌘K / Ctrl K), başlıklı bölümler, altta kullanıcı kartı ve
  menüyü daraltma. İlk bölüm günlük sayfalardır ve başlık taşımaz (owner:
  Panel, Yorumlar, QR kodları, Analitik; admin: Panel, Yorumlar, İşletmeler);
  sonra owner'da Yönetim ve Araçlar, admin'de `admin-nav.ts`'teki her grup.
  Satır = 34 px ikon kutusu + ad; hover gri, bulunduğunuz sayfa siyah + beyaz
  yazı + lime ikon. "Yorumlar" okunmamış düşük puan sayısını taşır.
  Kullanıcı kartı menüsünü açar: Hesabım, Faturalama, Bildirimler, Yardım,
  Çıkış.
- **Daraltma** (`panel-menu.ts`): 1440 px'ten genişte açık, altında daraltılmış
  başlar; kişinin seçimi `localStorage` `buaze:panel:sidebar`'da kalır.
  Daraltılmış menüde ad ipucunda görünür (`RailTip`: fare ve klavye odağı,
  Esc kapatır; admin'de her grup tek düğmedir, sayfaları yana açılır) ve **üst satır** (`PanelTopNav`)
  belirir: günlük sayfaların hapları, arama, bildirim.
  Menü açıkken üst satır çizilmez, sayfa yukarıdan başlar.
- Pencere 950 px'ten kısaysa satırlar sıklaşır; yine sığmazsa liste kendi
  içinde kayar ve alt kenarı solar.
- Sayfa kendi sütununda kayar (CLAUDE.md §42.5.1).

### 5.2 Sayfa başlığı (`PageHeader`)
| Prop | Ne |
|---|---|
| `title`, `badge` | Sayfa adı ve yanındaki durum ("Yayında") |
| `actions` | **Tek** ana eylem, başlıkla aynı satırda |
| `more` | İkincil işler (indir, yazdır, arşivle): en çok ikisi masaüstünde sakin düğme, telefonda ve daha fazlaysa "…" menüsü (`HeaderMore`) |
| `subtitle` | Durumu tek cümleyle ("Bugün 4 puan geldi."), her ekranda |
| `description` | Sayfa ne işe yarar; telefonda gizli |
| `trail`, `crumb` | Yalnız iç sayfada: üst sayfalara yol göstergesi; telefonda "‹ üst sayfa" |

Uzun başlık ya da geniş düğme eylemi kendiliğinden alt satıra indirir.
Büyük harf üst etiket ve ayrı "geri dön" bağlantısı yoktur.

### 5.3 Butonlar
| Sınıf | Görünüm |
|---|---|
| `bz-btn-primary` | Siyah hap, beyaz yazı (sayfada en çok bir) |
| `bz-btn-lime` | Lime hap, siyah yazı (yalnız siyah yüzey üstünde) |
| `bz-btn` / `bz-btn-ghost` | Tuvalde beyaz hap, kart/menü/pencere içinde gri hap; çerçeve yok |
| `bz-btn-danger` | Beyaz hap, kırmızı yazı |
| `bz-btn-icon` | 40 px daire; tuvalde beyaz, kartta gri |
| `pn-icon-btn` | 46 px beyaz daire (üst satır, sayfa başlığı) |
| `pn-arrow-btn`, `pn-quiet-btn` | 44 px dokunma alanı, dururken zeminsiz gri ikon (↗, kapat); hover gri daire |
| `pn-side-item` | Sol menü satırı: 34 px ikon kutusu + isim, aktif siyah + lime ikon |

### 5.4 Kartlar
- `bz-card`: beyaz, 24 px. Baş `pn-card-head`: `pn-card-title` + yanında en
  çok bir şey (↗, "Tümü", dönem seçici). Kartın gösterdiğini değiştiren
  başlık `pn-title-btn`'dur ("Son 30 gün ⌄").
- **Ana sayfa** (`src/components/dashboard/home/`): `RatingOverviewCard`
  (dönemin ortalama puanı, onu oluşturan sayılar, gün gün çubuklar),
  `WaitingCard` ("Sizi bekleyenler": en çok birkaç iş, her satır o işi yapan
  sayfaya gider), `TopicsCard` (müşterilerin konuştukları). İşletme yoksa
  `WelcomeCard`, ilk puan gelmediyse `FirstRunCard`; aynı anda tek kurulum
  kartı.
- `AnalyticsKpiGrid`: sayılar tek kartta ince çizgilerle ayrılır (telefonda
  2 sütun). Hiçbirinin değişimi yoksa değişim satırı hiç çizilmez.
- `pn-list` + `pn-list-row`: gerçek liste (yorum, QR noktası, platform);
  bağlantı satırı hover'da iki yana 12 px taşan yuvarlak şerit olur.
- `pn-row`: tek başına duran bir-üç satır (ikon dairesi + ad + değer).
- `pn-share`: satırın altında ince pay çubuğu.
- **Kutu genişliği**: yan menü açık ya da dar olabildiği için kart içindeki
  sütunlar ekrana değil kutuya bakar (`@container` + `@min-[620px]:…`).
  `RatingOverviewCard` 440 / 620 px'te, işletmeler tablosu 860 px'te (altında
  kart listesi) düzen değiştirir. Yeni çok sütunlu kartta `sm:` / `lg:` yazma.
- Boş durum (`EmptyState`) kart içindeyse kendi kutusunu çizmez; her zaman ne
  yapılacağını söyler.

### 5.5 Sayı (`PanoNumber`)
Tam kısım siyah, ondalık ve önek/sonek gri. `StatCard` ve analitik KPI'ları.

### 5.6 Rozet (`bz-badge`)
24 px hap. `ok` yeşil yazı açık yeşil zemin, `danger` kırmızı yazı açık
kırmızı zemin, `lime` siyah zemin beyaz yazı, `dark` koyu zemin + lime nokta.

### 5.7 Seçiciler: `Segmented` ve `Tabs`
Tek görünüm, iki iş. Zemin yumuşak hap (`--pn-seg`), seçili parça beyaz ve ince
gölgeli; siyah hap değildir.
- `Segmented`: sayfanın gösterdiğini değiştiren 2–5 kısa seçim (dönem, bu
  işletme / tüm işletmeler, liste / takvim). `href` verilen parça bağlantıdır,
  seçim adreste durur. `fill` telefonda tam genişlik.
- `Tabs`: kendi paneli olan bölümler (`role="tablist"`, ok tuşları). Sayı
  rozet değil, adın yanında gri sayıdır (`pn-tab-count`).
Seçim kartları (tema, yazı tipi, durum, şablon) beyaz kalır; seçili olan 2 px
siyah halka + açık lime zemin. İlerleme çubuğunun dolgusu siyah.

**Yorumlar kaynak seçici** (`ReviewSourceSwitch`): Yorumlar sayfasının QR
geri bildirimleri ile Google yorumları aynı sayfanın iki bölümüdür. Beyaz
seçici içinde iki bölüm; aktif bölüm beyaz + sayı.
Owner gelen kutusunda araç çubuğu iki satırdır: [kaynak seçici · arama ·
"Filtreler" (sayılı, tarih/puan/platform/durum penceresini açar)] ve altında
sakin durum sekmeleri (`InboxStatusTabs variant="soft"`: pasif gri metin,
aktif beyaz hap). Başlık, araç çubuğu ve kartlar diğer sayfalarla aynı sol
çizgidedir. Yanıt kutusunun başlığında "AI taslağı" + "Şablonlar"; yapay zekâ yalnız bu düğmelerle çalışır, yorum
açılınca kendiliğinden taslak ya da özet üretilmez.

### 5.8 Menü, popover, komut paleti
Beyaz, çerçevesiz, 24 px köşe, yumuşak gölge; madde 44 px, 12 px köşe,
hover ve seçili gri. Komut paleti: 52 px gri arama hapı + gri kapat dairesi,
satırlar 16 px köşe, aktif satırda ikon dairesi siyah.

### 5.9 Grafik
Çubuklar yuvarlak; ana seri siyah, ikinci seri lime; seçili çubuk lime +
taralı, pasif çubuklar açık gri; ipucu siyah yuvarlak kutu (değer önünde lime nokta);
ızgara düz ince gri (kesikli çizgi hedef ya da sınır demektir); eksen çizgisi yok.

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
güvenli alan boşluklu, `data-wizard-bar` taşır (alt menü ona yer açar).
640 px'ten itibaren sayfa renginde bir şeridin üstünde durur: altından kayan
satırlar çubuğun altında yeniden görünmez. Kaydırma alanı 100 px pay bırakır.
- **Geri hareketi** (`useStepHistory`): telefonun geri hareketi ve tarayıcının
  geri düğmesi bir önceki adıma döner, sihirbazdan çıkarmaz. Son adım
  kaydedilince önce `leave()`, sonra yönlendirme.
- **Taslak** (`useWizardDraft`, `src/lib/wizard-draft.ts`): yarım kalan form bu
  tarayıcıda bir hafta durur; geri gelince "Kaldığınız yerden devam
  ediyorsunuz" notu ve baştan başlama. Şifre ve gizli bağlantı taslağa
  yazılmaz.
- Son düğme işin adını söyler ("Menüyü oluştur"); "Tamam" ve "Gönder" yok.

### 5.11 Arama (`SearchTrigger` + palet)
Menüde arama alanı (menü daraltılmışsa üst satırda; ⌘K / Ctrl K çipi). Palet:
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
| Üst satır hapı | 260 ms `cubic-bezier(.32,.72,0,1)` | aktif sayfaya kayar |
| Seçici parçası | 160 ms | zemin ve yazı rengi |
| Hover | 200 ms | zemin rengi |
| Basma | 120 ms | `scale(.97)` |
| Sol menü daralt/aç | 240 ms | genişlik kayar; daraltılmışta isim ipucunda |
| Menü açılışı | 200 ms | ölçek .96→1 + saydamlık |
| Telefonda menü | 340 ms | düğmenin olduğu köşeden büyür; üç çizgi çarpıya döner |

`prefers-reduced-motion: reduce` → hepsi kapalı.

---

## 7. Mobil (<1024)

- Sol menü ve üst satır yok; üstte beyaz bar (işletme adı / seçici, arama,
  bildirim), altta alt menü (`pn-dock`).
- Telefonda (<640) tuval beyaz, kartlar gri `#F6F6F6`; kart içindeki
  butonlar ve satırlar beyaz. Menüler alttan açılır, üstte tutamaç.
- **Alt menü** (`PanelMobileNav`, `pn-dock`, 2026-12-22): iki parça, kenarlardan
  12 px içeride, en çok 440 px, 62 px yüksek. (1) Beyaz çubuk: günlük 4 sayfa,
  simge + ad; bulunduğunuz sayfanın arkasında **tek siyah hap** durur ve
  sayfalar arasında kayar (240 ms), simgesi lime. Hap dokunuşa hemen cevap verir, sayfa yüklenince yerleşir.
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
| `src/components/panel/pano/PanelRail.tsx` | Etiketli, daraltılabilir sol menü (`RailSection`); dar menüde adlar `RailTip.tsx` |
| `src/components/panel/pano/panel-menu.ts` | Menü açık mı, daraltılmış mı (cihazdaki seçim + ekran genişliği) |
| `src/components/panel/pano/PanelTopNav.tsx` | Menü daraltılınca üst satır, `MenuLinks` |
| `src/components/panel/pano/PanelMobileNav.tsx` | Telefon ve tablet: üst bar, alt menü (`pn-dock`), menü penceresi (`pn-menu`) |
| `src/components/notifications/useLowRatingCount.ts` | Menülerdeki okunmamış düşük puan sayısı (zilden gelir, ek istek yok) |
| `src/components/ui/PageHeader.tsx`, `HeaderMore.tsx` | Sayfa başlığı ve ikincil işler |
| `src/components/ui/Segmented.tsx`, `Tabs.tsx` | Sakin seçiciler |
| `src/components/panel/pano/PanelBreadcrumb.tsx` | İç sayfalarda yol göstergesi |
| `src/components/panel/pano/PanoNumber.tsx` | Kesri gri sayı |
| `src/components/panel/search/` | `SearchTrigger`, `PaletteFrame`, `search-utils.ts` |
| `src/components/ui/WizardSteps.tsx`, `useStepHistory.ts`, `useWizardDraft.ts` | Sihirbaz kiti, geri hareketi, taslak |
| `src/components/panel/pano/sentence-case.ts` | Büyük harf etiketleri cümle düzenine çevirir |
| `src/components/dashboard/UserDashboardShell.tsx` | Owner kabuğu |
| `src/components/admin/AdminPanoChrome.tsx` | Admin kabuğu (admin-nav.ts'ten) |
| `src/components/dashboard/home/` | Ana sayfa: `RatingOverviewCard`, `WaitingCard`, `TopicsCard`, `WelcomeCard`, `FirstRunCard` |
| `src/components/dashboard/analytics/` | `AnalyticsKpiGrid` (sayı kartları), `BreakdownCards` (dökümler) |
| `src/components/panel/qr/` | QR penceresi, QR noktası listesi, yazdırma kiti |
| `src/components/panel/print/usePrintHost.ts` | Ortak yazdırma (baskı kiti, kapı afişi, personel fişleri) |
| `src/components/panel/nfc/NfcDialog.tsx` | NFC etiketine yazma (sadakat kartı, mesai takibi) |
| `src/app/[locale]/dashboard/attendance/_components/` | Mesai takibi ve personel tanımlama (CLAUDE.md §68, §69) |
| `src/components/root/fonts.ts` | `--font-jakarta` |
| `.claude/skills/panel-design/SKILL.md` | Yeni panel ekranı yazarken kurallar |
| `tests/pano-design.test.ts`, `tests/pano-guard.test.ts` | Sayı / cümle düzeni; panel dosyalarında eski renk ve elle yazılmış yazı rengi yasağı |

**Güvenlik ağı** (`pano.css` sonu) yalnız eski işaretleme içindir: satır
içi segment kontrolleri (bir izin içindeki — `bg-pn-canvas`, `tablist`,
`group` ya da ızgara olmayan `radiogroup` — doğrudan çocuk, `bg-white` /
`shadow-sm` aktif öğe) `Segmented` görünümünü alır; kart ızgarasındaki
seçim kartlarına dokunmaz, küçük kart başlıkları 20 px olur,
`.uppercase` ve `.pulse-eyebrow` büyük harf yazmaz, büyük tabular sayılar
500 olur, kart ızgarası 12 px aralık alır. Yeni kod buna güvenmez.

---

## 9. Yapma

- Panelde emekli vurguları (Fintora yeşili `#78FC90` / `#5CF07A`, lumin
  lime `#D7FE03`, mor `#5D3EBC` ailesi) ya da `pulse-eyebrow` yazma (koruma
  testi kırılır). Lime için `pn-*` tokenlarını kullan (`bg-pn-olive`,
  `var(--pn-green)`). Müşterinin marka/menü renk varsayılanları ve resmi
  platform renkleri istisnadır (testteki listeye eklenir).
- Sayfada ikinci siyah düğme, siyah seçici, geri düğmesi, köşeli düğme,
  büyük harf etiket, kart gölgesi ya da dış çerçeve ekleme.
- Yazı rengini elle (`text-[#737373]`) yazma; `text-pn-muted` ve durum
  tokenları var.
- Kabuğa ikinci bir menü, sayfaya kendi işletme seçicisini ekleme.
- Beyaz zemine lime yazı yazma (okunmaz); lime zeminde yazı siyah,
  siyah zeminde yazı beyaz ya da lime.
- Mor, eski yeşil ya da başka bir marka rengini panel vurgusu yapma; vurgu siyah +
  limedir. Müşterinin seçtiği renkler veridir, değişmez.
- Referansların logosunu, adını, fotoğraflarını ya da metnini kullanma.
