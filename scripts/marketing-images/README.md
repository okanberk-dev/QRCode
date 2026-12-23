# Pazarlama görsellerini üreten betikler

Sitedeki fotoğraflar stok değildir: Buaze'nin gerçek kartları ve ekranları, örnek
veriyle ("Örnek Kafe") ve aynı ışıkta Blender'da çizilir. Kart metni, ekran ya da
açı değişince görsel buradan yeniden üretilir. Görsel listesi ve kullanıldıkları
yerler: `docs/design/MARKETING_IMAGES.md`.

## Kurulum (bir kez)

3B modeller ve dokular 1 GB'tan büyüktür, depoya girmez. Klasörü depo dışında bir
çalışma klasörüne kopyalayın:

```bash
cp -r scripts/marketing-images ~/buaze-images && cd ~/buaze-images
export REPO=/path/to/QRCode                 # node_modules ve çıktı klasörü buradan
python3 -m venv venv && ./venv/bin/pip install bpy pillow
./venv/bin/python dl.py                      # Poly Haven (CC0) model, ışık ve dokuları
(cd "$REPO" && npm run dev)                  # ayrı pencerede: yazı tipleri siteden okunur
# site başka bir adresteyse: export SITE=http://localhost:3200
```

## Kullanım

```bash
./render.sh                    # hepsi (4 çekirdekte 1,5–2 saat)
./render.sh sektor-otel zarf   # yalnız adı verilenler
```

Yayınlandıktan sonra depo kökünde sayfa listesini ve paylaşım görsellerini yenileyin:

```bash
node scripts/generate-page-facts.mjs
node scripts/generate-og-images.mjs http://localhost:3000
```

## Dosyalar

| Dosya | İşi |
|---|---|
| `scenes.py` | Her görselin sahnesi; işlev adı görselin adıdır (`sektor_otel` → `sektor-otel`) |
| `lib.py` | Malzeme, ışık, kamera, telefon, kart ve kâğıt parçaları |
| `run.py`, `run_en.py` | Türkçe tam çizim; İngilizcede yalnız yazılı bölgeler yeniden çizilir |
| `textures.cjs` | Kart, çıkartma, fiş ve form baskıları (QR'lar gerçek, içeriği "örnek kart" metni) |
| `statusbar.cjs`, `screens/` | Telefon ekranları: sitenin 390×844 @3x ekran görüntüleri, üstüne durum çubuğu |
| `merge-en.cjs`, `retouch.cjs`, `export.cjs` | İngilizce bölgeyi birleştirir, modeldeki uydurma marka adını siler, JPG'leri `public/images/site`'a yazar |
| `dl.py` | Poly Haven indirmesi |

Telefon ekranını değiştirmek için aynı adla yeni ekran görüntüsünü
`screens/tr` ve `screens/en` altına koyun (1170×2532, WebP). Ekranda yalnız örnek
veri görünmeli. Sayfa kendi saatini gösteriyorsa (`mesai`) durum çubuğunun saatini
`statusbar.cjs`'teki listede aynı yapın. Tek bir ekranı ya da baskıyı yenilemek için adını
verin: `node statusbar.cjs mesai`, `node textures.cjs mesai-poster`.
