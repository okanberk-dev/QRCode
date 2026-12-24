# Yerel deneme ortamı

Panelleri gerçekçi verilerle açıp bakmak için. Yalnız bu makinedeki veritabanıyla çalışır; canlıya dokunmaz.

```bash
npm install
bash scripts/local-demo/setup.sh          # PostgreSQL, göçler, metinler, örnek veri
NODE_OPTIONS=--max-old-space-size=5600 npx next dev -p 3000 &
node scripts/local-demo/dev-keeper.mjs --watch &   # next dev'in bozduğu .next dosyalarını onarır
```

| Kim | Giriş | Şifre |
|---|---|---|
| Üç işletmeli sahip (deneme) | `owner@test.local` | `Test1234!` |
| Tek işletmeli sahip | `tek@test.local` | `Test1234!` |
| İşletmesi olmayan yeni sahip | `yeni@test.local` | `Test1234!` |
| Ekip yöneticisi | `sef@test.local` | `Test1234!` |
| Müşteri (`/hesap`) | `musteri@test.local`, kartsız `bos@test.local` | `Test1234!` |
| Yönetim (`/admin`) | `yerel` | `Test1234!` |

Personel paneli girişi: sahip hesabıyla Mesai takibi → Personel → kişi → Panel erişimi'nden şifre verin.

```bash
# Ekran görüntüsü: konsol hatası ve yatay taşmayı da yazar
node scripts/local-demo/shots.mjs --as owner --out /tmp/look --vp 390,1440 "/tr/dashboard==home" "/tr/dashboard/qr==qr"
# Kontrast, dokunma alanı, 12 px altı yazı
node scripts/local-demo/a11y.mjs --as owner --vp 390 "/tr/dashboard==home"
```

- `next dev` bellek dolunca kendini yeniden başlatır; o sırada gelen 404/500 geçicidir, tekrar deneyin.
- Google Places, Firebase, PayNKolay ve yapay zekâ anahtarları yerelde yoktur; o yanıtlar Playwright `route()` ile taklit edilir.
- `seed.ts` yeniden çalışınca `@test.local` hesaplarını ve `demo-` işletmelerini siler, baştan kurar.
