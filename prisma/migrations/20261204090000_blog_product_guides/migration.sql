-- Blog: four product-adjacent guides, TR + EN (CLAUDE.md §51, §38.284).
-- Topics the live blog did not cover: digital loyalty card, QR menu,
-- customer satisfaction survey, Google Business Profile optimisation.
-- Every product claim matches the shipped features; no invented numbers.
-- ON CONFLICT DO NOTHING: re-running never overwrites a post an admin edited.

INSERT INTO "blog_posts" (
  "id", "slug", "locale", "title", "description", "content", "date", "read_time",
  "author", "author_role", "cover_image", "tags", "is_active", "translation_group_id",
  "created_at", "updated_at"
) VALUES

-- 1 · Digital loyalty card (TR)
(
  'bzpost_loyalty_guide_tr',
  'dijital-sadakat-karti-nasil-kurulur',
  'tr',
  $bz$Dijital Sadakat Kartı Nasıl Kurulur? İşletmeler İçin Rehber$bz$,
  $bz$Telefonda açılan dijital sadakat kartı nasıl kurulur? Damga mı puan mı, ödül nasıl seçilir, kasada nasıl işler ve kişisel verilerde nelere dikkat edilir?$bz$,
  $bz$<p>Kasanın yanındaki kâğıt damga kartı yıllardır işe yarıyor: on kahvede bir kahve, beş tıraşta bir bakım. Ama kâğıt kart kaybolur, cüzdanda unutulur ve kimin ne sıklıkla geldiğini size hiç söylemez. <strong>Dijital sadakat kartı</strong> aynı fikri müşterinin telefonuna taşır: kart kaybolmaz, ödül hazır olduğunda müşteri bunu görür ve siz düzenli gelen müşterilerinizi tanırsınız.</p>
<p>Bu rehberde dijital sadakat kartını sıfırdan nasıl kuracağınızı, damga ile puan arasında nasıl seçim yapacağınızı ve kasada süreci nasıl hızlı tutacağınızı anlatıyoruz.</p>

<h2>Damga mı, puan mı?</h2>
<p>İki model de işe yarar; seçim, sattığınız şeyin yapısına bağlıdır.</p>
<ul>
<li><strong>Damga kartı:</strong> Her ziyarette bir damga, belirli sayıda damgada ödül. Kahve, tıraş, yıkama gibi fiyatı birbirine yakın ve sık tekrarlanan hizmetler için en anlaşılır modeldir. Müşteri "üç damgam kaldı" diye düşünür.</li>
<li><strong>Puan kartı:</strong> Ziyaret başına ya da harcanan tutara göre puan. Sepet tutarı ziyaretten ziyarete çok değişen restoran ve mağazalar için daha adildir.</li>
</ul>
<p>Emin değilseniz damga ile başlayın. Anlatması bir cümle sürer ve kasada hata payı düşüktür.</p>

<h2>Ödülü doğru seçin</h2>
<p>Ödül, müşterinin gerçekten istediği ve sizin için maliyeti öngörülebilir bir şey olmalı. Birkaç kural:</p>
<ul>
<li><strong>Ulaşılabilir olsun.</strong> Ödüle ulaşmak için gereken ziyaret sayısı, düzenli bir müşterinin birkaç haftada tamamlayabileceği kadar olmalı. Çok uzak bir ödül motive etmez.</li>
<li><strong>Ara ödül ekleyin.</strong> Küçük bir ara ödül (ör. 5 damgada tatlı) ve daha büyük bir son ödül (ör. 10 damgada ana yemek) müşteriyi yolda tutar.</li>
<li><strong>Hoş geldin jesti düşünün.</strong> Karta katılana ilk damgayı hediye etmek, kartın boş başlamasını önler.</li>
<li><strong>Kuralları baştan yazın.</strong> Bakiyenin ne zaman sona erdiği, ödülün hangi ürünlerde kullanılabileceği ve başka kampanyalarla birleşip birleşmediği müşterinin kart sayfasında açıkça görünmeli.</li>
</ul>

<h2>Kasada nasıl işler?</h2>
<p>Sadakat kartı kasada en fazla birkaç saniye sürmeli; yoksa yoğun saatte unutulur. Akış şöyle olmalı:</p>
<ol>
<li>Müşteri kasadaki QR kodu okutur ya da NFC etiketine telefonunu yaklaştırır ve kartını açar. Uygulama indirmesine gerek yoktur.</li>
<li>Çalışan, müşterinin kartındaki QR kodu kendi telefonunun kamerasıyla okutur.</li>
<li>Tek dokunuşla ziyaret eklenir ya da ödül kullanılır; müşterinin ekranındaki kart anında güncellenir.</li>
</ol>
<p>Aynı müşterinin birkaç dakika içinde iki kez damga almasını önlemek için ziyaretler arasında kısa bir bekleme süresi tanımlamak iyi bir önlemdir.</p>

<h2>Sadakat kartını yorumlarla bağlamayın</h2>
<p>Bir kural özellikle önemli: damga, puan ya da hediye <strong>yalnız ziyaret ve alışveriş için</strong> verilmeli. "Google'da yorum yazana bir damga" gibi bir uygulama, Google'ın yorum karşılığında avantaj sunmayı yasaklayan kurallarına aykırıdır; bu yorumlar kaldırılabilir ve işletme profiline kısıtlama gelebilir. Sadakat programı ile yorum toplama iki ayrı iş olarak kalmalı.</p>

<h2>Kişisel veriler ve kampanya izni</h2>
<p>Sadakat kartı müşteriden ad gibi bilgiler ister. Bu verilerin veri sorumlusu işletmenizdir; bu yüzden:</p>
<ul>
<li>Yalnız gerçekten ihtiyaç duyduğunuz bilgiyi isteyin. Telefon numarası ya da doğum tarihi zorunlu olmak zorunda değil.</li>
<li>Katılım ekranında aydınlatma metnine ve üyelik koşullarına bağlantı verin.</li>
<li>Kampanya e-postası göndermek istiyorsanız ayrı ve işaretsiz bir onay kutusuyla izin alın; izin vermeyen müşteri de kartı kullanabilmeli.</li>
<li>Ticari elektronik ileti mevzuatından (6563 sayılı Kanun ve İleti Yönetim Sistemi) doğan yükümlülüklerinizi kontrol edin.</li>
</ul>

<h2>Birden fazla şubeniz varsa</h2>
<p>Müşteri için en kötü deneyim, bir şubede biriktirdiği damganın diğerinde geçmemesidir. Şubeler arasında tek kart kullanın: kart ayarları merkezden yönetilsin, her şube kendi kasasında damga versin.</p>

<h2>Başarıyı nasıl ölçersiniz?</h2>
<ul>
<li><strong>Katılım:</strong> Kasadan geçen müşterilerin ne kadarı karta katılıyor?</li>
<li><strong>Tekrar ziyaret:</strong> Kart sahipleri ne sıklıkla geri geliyor?</li>
<li><strong>Kullanılan ödüller:</strong> Ödüller kullanılıyorsa hedef doğru; hiç kullanılmıyorsa ödül fazla uzak olabilir.</li>
</ul>

<h2>Buaze ile dijital sadakat kartı</h2>
<p>Buaze'nin <a href="/tr/features/loyalty">sadakat kartı</a> damga ya da puan kartı olarak kurulur. Müşteri kartını kasadaki QR kod ya da NFC etiketiyle telefonunda açar; Google hesabıyla ya da yalnız adını ve soyadını yazarak katılabilir, telefon numarası zorunlu değildir. Kartı telefonunuzun kamerasıyla okutup ziyaret ekler, ödülü verirsiniz; damga müşterinin ekranına anında düşer. Doğum günü hediyesi, ödül hazır bildirimi, şubelerde tek kart ve yalnız onay veren üyelere giden geri çağırma e-postası da var. Kart yorumlarla bağlantılı değildir.</p>$bz$,
  '30 Kasım 2026',
  '6 dk okuma',
  'Buaze Ekibi',
  $bz$Buaze ürün ekibi$bz$,
  '/images/site/kafe-sayac.jpg',
  ARRAY['sadakat kartı', 'müşteri bağlılığı', 'rehber'],
  true,
  'bz-guide-loyalty',
  now() - interval '1 minute',
  now()
),

-- 1 · Digital loyalty card (EN)
(
  'bzpost_loyalty_guide_en',
  'digital-loyalty-card-guide',
  'en',
  $bz$How to Set Up a Digital Loyalty Card for Your Small Business$bz$,
  $bz$A practical guide to digital loyalty cards: stamps or points, choosing rewards, a fast checkout flow, and what to watch for with personal data and review rules.$bz$,
  $bz$<p>The paper stamp card by the till has worked for years: buy ten coffees, get one free; five haircuts, one treatment. But paper cards get lost, stay forgotten in wallets and never tell you who comes back and how often. A <strong>digital loyalty card</strong> moves the same idea onto the customer's phone: the card can't be lost, the customer sees when a reward is ready, and you get to know your regulars.</p>
<p>This guide covers how to set one up from scratch, how to choose between stamps and points, and how to keep the checkout step fast.</p>

<h2>Stamps or points?</h2>
<p>Both work; the right choice depends on what you sell.</p>
<ul>
<li><strong>Stamp card:</strong> one stamp per visit, a reward after a set number of stamps. The clearest model for frequent purchases at similar prices, such as coffee, haircuts or car washes. Customers think "three stamps to go".</li>
<li><strong>Points card:</strong> points per visit or per amount spent. Fairer for restaurants and shops where the basket size varies a lot from visit to visit.</li>
</ul>
<p>If you're unsure, start with stamps. They take one sentence to explain and leave little room for mistakes at the till.</p>

<h2>Choose the right reward</h2>
<p>The reward should be something customers actually want, with a cost you can predict. A few rules:</p>
<ul>
<li><strong>Keep it within reach.</strong> A regular customer should be able to earn it within a few weeks. A reward that feels far away doesn't motivate anyone.</li>
<li><strong>Add a smaller reward on the way.</strong> A small reward (a dessert at 5 stamps) and a bigger one (a main course at 10) keep people going.</li>
<li><strong>Consider a welcome gift.</strong> A first stamp on joining means nobody starts with an empty card.</li>
<li><strong>Write the rules down.</strong> When the balance expires, which items the reward covers and whether it combines with other offers should be clear on the customer's card page.</li>
</ul>

<h2>How it works at the till</h2>
<p>A loyalty step should take a few seconds at most, or it gets skipped at busy times. The flow should look like this:</p>
<ol>
<li>The customer scans the QR code at the counter or taps their phone on an NFC tag and opens their card. No app to install.</li>
<li>A staff member scans the QR code on the customer's card with their own phone's camera.</li>
<li>One tap adds the visit or redeems the reward, and the card on the customer's screen updates straight away.</li>
</ol>
<p>A short cooldown between visits stops the same customer collecting two stamps within a few minutes.</p>

<h2>Keep loyalty separate from reviews</h2>
<p>One rule matters most: stamps, points and gifts are for <strong>visits and purchases only</strong>. "A stamp for every Google review" breaks Google's rules against offering anything in return for reviews; those reviews can be removed and the business profile restricted. Keep your loyalty programme and your review requests as two separate things.</p>

<h2>Personal data and marketing consent</h2>
<p>A loyalty card asks customers for details such as their name. Your business is responsible for that data under data protection law (KVKK in Turkey, GDPR in the EU), so:</p>
<ul>
<li>Only ask for what you need. A phone number or date of birth doesn't have to be required.</li>
<li>Link to your privacy notice and membership terms on the sign-up screen.</li>
<li>If you want to send marketing emails, ask for permission with a separate checkbox that starts unticked; customers who say no should still be able to use the card.</li>
<li>Check the commercial email rules that apply in your country.</li>
</ul>

<h2>If you have several locations</h2>
<p>The worst experience for a customer is stamps that only count at one branch. Use a single card across locations: manage the card settings centrally and let each branch add stamps at its own till.</p>

<h2>How to measure success</h2>
<ul>
<li><strong>Sign-ups:</strong> what share of customers at the till join the card?</li>
<li><strong>Return visits:</strong> how often do cardholders come back?</li>
<li><strong>Rewards redeemed:</strong> if rewards get used, the target is right; if nobody reaches them, the reward may be too far away.</li>
</ul>

<h2>Digital loyalty cards with Buaze</h2>
<p>Buaze's <a href="/en/features/loyalty">loyalty card</a> works as a stamp or points card. Customers open it on their phone with the QR code or an NFC tag at the counter; they can join with their Google account or just their first and last name, and a phone number isn't required. You scan the card with your phone's camera to add visits and give rewards, and the stamp appears on the customer's screen straight away. Birthday gifts, reward-ready notifications, one card across branches and a win-back email that only goes to members who opted in are included. The card has no link to reviews.</p>$bz$,
  'November 30, 2026',
  '6 min read',
  'Buaze Team',
  $bz$Buaze product team$bz$,
  '/images/site/kafe-sayac.jpg',
  ARRAY['loyalty card', 'customer retention', 'guide'],
  true,
  'bz-guide-loyalty',
  now() - interval '1 minute',
  now()
),

-- 2 · QR menu (TR)
(
  'bzpost_qrmenu_guide_tr',
  'qr-menu-nasil-hazirlanir',
  'tr',
  $bz$QR Menü Nasıl Hazırlanır? Restoran ve Kafeler İçin Rehber$bz$,
  $bz$Restoran ve kafeler için QR menü hazırlama rehberi: kategoriler, ürün açıklamaları, fotoğraflar, alerjen bilgisi, karekodun yeri ve fiyat listesi kuralları.$bz$,
  $bz$<p>QR menü, masadaki bir karekodu okutan misafirin menünüzü kendi telefonunda açmasıdır. Basılı menünün yerini tamamen almaz ama onun yapamadığı şeyleri yapar: fiyatı bir dakikada güncellersiniz, biten ürünü anında "tükendi" olarak işaretlersiniz, ürünlere fotoğraf ve alerjen bilgisi eklersiniz.</p>
<p>Bu rehberde iyi bir QR menünün nasıl hazırlandığını, karekodun nereye konacağını ve mevzuatta nelere dikkat etmeniz gerektiğini anlatıyoruz.</p>

<h2>1. Kategorileri misafirin gözüyle sıralayın</h2>
<p>Menüyü mutfağın değil misafirin sırasına göre kurun: başlangıçlar, ana yemekler, tatlılar, içecekler. Telefon ekranında uzun bir liste yorucudur; bu yüzden:</p>
<ul>
<li>Kategori sayısını makul tutun ve adlarını kısa yazın.</li>
<li>En çok sipariş edilen kategorileri üste alın.</li>
<li>Mevsimlik ürünleri ya da günün yemeklerini ayrı bir kategoride gösterin.</li>
</ul>

<h2>2. Ürün adı, açıklama ve fiyat</h2>
<p>Telefonda okunan menüde her kelime yer kaplar. Ürün adı tanıdık olsun; açıklama içeriği ve pişirme biçimini bir iki cümlede anlatsın. "Ev yapımı", "odun ateşinde" gibi bir ayrıntı ürünü ayırt eder; uzun hikâyeler ise kaydırmayı zorlaştırır. Fiyatları tutarlı biçimde yazın ve porsiyon farkı varsa açıkça belirtin.</p>

<h2>3. Fotoğraflar</h2>
<p>İyi bir fotoğraf açıklamadan çok şey anlatır. Tüm ürünleri fotoğraflamak zorunda değilsiniz; en çok satanlardan ve imza ürünlerinizden başlayın.</p>
<ul>
<li>Gün ışığında ya da iyi aydınlatılmış bir yerde çekin.</li>
<li>Tüm ürünlerde benzer açı ve arka plan kullanın; menü daha düzenli görünür.</li>
<li>Fotoğraf gerçek porsiyonu göstersin. Beklentiyi karşılamayan bir fotoğraf olumsuz yoruma dönüşebilir.</li>
</ul>

<h2>4. Alerjen ve içerik bilgisi</h2>
<p>Gluten, süt ürünleri, kuruyemiş gibi alerjenleri ürünün yanında açıkça belirtin. Vejetaryen, vegan ya da acılı gibi etiketler misafirin aradığını hızla bulmasını sağlar. Bilgiyi her tarif değişikliğinde güncelleyin; eski bir alerjen bilgisi, hiç bilgi olmamasından daha risklidir.</p>

<h2>5. Biten ürünü hemen işaretleyin</h2>
<p>Menüde görünüp mutfakta olmayan ürün, garsonla misafir arasında hayal kırıklığı yaratır. QR menüde biten ürünü servis sırasında "tükendi" yapın, ertesi gün tekrar satışa açın.</p>

<h2>6. Karekodu nereye koymalı?</h2>
<ul>
<li><strong>Masada:</strong> Masa kartı, peçetelik ya da masa üstü stand. Misafir oturur oturmaz görmeli.</li>
<li><strong>Girişte:</strong> Kapı önündeki menü panosunun yanında, içeri girmeden menüye bakmak isteyenler için.</li>
<li><strong>Paket siparişte:</strong> Poşete eklenen küçük bir kartla menü bir sonraki siparişe kadar elde kalsın.</li>
</ul>
<p>Karekodu masadan rahatça okunacak büyüklükte basın, koyu renkli kodu açık zemine yerleştirin ve baskıdan önce birkaç farklı telefonla deneyin. Kodun yanına kısa bir açıklama ekleyin: "Menüyü görmek için okutun."</p>

<h2>7. Fiyat listesi kurallarını unutmayın</h2>
<p>Fiyat Etiketi Yönetmeliği'nde Ekim 2025'te yapılan değişiklikle lokanta, restoran, kafe ve pastanelerde masalardaki fiyat listelerinin karekodla da gösterilebileceği düzenlendi. Ancak işletme girişinde fiyat listesi bulundurma ve müşteri istediğinde fiyat listesini ayrıca sunma gibi yükümlülükler devam ediyor. QR menüyü bu kuralların yerine değil, yanında kullanın ve güncel metni Ticaret Bakanlığı duyurularından kontrol edin.</p>

<h2>8. Menüyü güncel tutun ve ölçün</h2>
<p>QR menünün en büyük avantajı güncel kalabilmesidir; bunu kullanın. Fiyat değişikliğini aynı gün yansıtın, yeni ürünü eklediğiniz anda gösterin. Menü analitiği varsa hangi ürünlerin görüntülendiğine ve tıklandığına bakın: çok görüntülenip az tıklanan bir ürünün fotoğrafı ya da açıklaması iyileştirilebilir.</p>

<h2>Buaze ile QR menü</h2>
<p>Buaze'nin <a href="/tr/features/menu">QR Menü</a> düzenleyicisinde kategorileri ve ürünleri sürükleyip bırakarak sıralarsınız; elinizdeki listeyi yapıştırarak ya da hazır bir şablonla başlayabilirsiniz. 12 menü stili, ürün fotoğrafları, 12 rozet ve 12 alerjen etiketi var. Biten ürünü servis görünümünde tek dokunuşla "tükendi" yaparsınız. Menüye özel QR kodu PNG ya da SVG olarak indirir, menü analitiğinde hangi ürünlerin ilgi gördüğünü izlersiniz. Menü sipariş almaz; misafiriniz menüye bakar, siparişi her zamanki gibi verir.</p>$bz$,
  '30 Kasım 2026',
  '5 dk okuma',
  'Buaze Ekibi',
  $bz$Buaze ürün ekibi$bz$,
  '/images/site/menu-telefon.jpg',
  ARRAY['QR menü', 'restoran', 'rehber'],
  true,
  'bz-guide-qr-menu',
  now() - interval '2 minutes',
  now()
),

-- 2 · QR menu (EN)
(
  'bzpost_qrmenu_guide_en',
  'how-to-create-a-qr-code-menu',
  'en',
  $bz$How to Create a QR Code Menu for Your Restaurant or Café$bz$,
  $bz$A step-by-step guide to QR code menus: categories, item descriptions, photos, allergen information, where to place the code and the price-list rules to check.$bz$,
  $bz$<p>A QR code menu lets guests scan a code on the table and open your menu on their own phone. It doesn't fully replace a printed menu, but it does what print can't: you update a price in a minute, mark an item as sold out the moment it runs out, and add photos and allergen information to your dishes.</p>
<p>This guide covers how to build a good QR menu, where to put the code and which rules to check.</p>

<h2>1. Order categories the way guests read</h2>
<p>Build the menu in the order guests think, not the order the kitchen works: starters, mains, desserts, drinks. A long list is tiring on a phone screen, so:</p>
<ul>
<li>Keep the number of categories reasonable and their names short.</li>
<li>Put the most-ordered categories at the top.</li>
<li>Show seasonal items or daily specials in a category of their own.</li>
</ul>

<h2>2. Item names, descriptions and prices</h2>
<p>Every word takes space on a phone. Use familiar item names and describe ingredients and cooking method in a sentence or two. A detail like "homemade" or "wood-fired" sets a dish apart; long stories make scrolling harder. Write prices consistently and state portion differences clearly.</p>

<h2>3. Photos</h2>
<p>A good photo says more than a description. You don't need a photo of everything; start with your best sellers and signature dishes.</p>
<ul>
<li>Shoot in daylight or a well-lit spot.</li>
<li>Use a similar angle and background for every dish so the menu looks tidy.</li>
<li>Show the real portion. A photo that oversells can turn into a negative review.</li>
</ul>

<h2>4. Allergens and ingredients</h2>
<p>Mark allergens such as gluten, dairy and nuts clearly next to each dish. Labels like vegetarian, vegan or spicy help guests find what they want quickly. Update the information whenever a recipe changes; outdated allergen information is riskier than none.</p>

<h2>5. Mark sold-out items straight away</h2>
<p>A dish that's on the menu but not in the kitchen frustrates guests and staff alike. With a QR menu, mark it as sold out during service and put it back on sale the next day.</p>

<h2>6. Where to put the QR code</h2>
<ul>
<li><strong>On the table:</strong> a table card, napkin holder or stand, visible as soon as guests sit down.</li>
<li><strong>At the entrance:</strong> next to the menu board, for people who want to look before they come in.</li>
<li><strong>With takeaway orders:</strong> a small card in the bag keeps your menu at hand until the next order.</li>
</ul>
<p>Print the code large enough to scan comfortably from the table, place a dark code on a light background and test it with a few different phones before printing. Add a short line next to it: "Scan to see the menu."</p>

<h2>7. Check the price-list rules</h2>
<p>Many countries have rules about how restaurants display prices. In Turkey, for example, an October 2025 change to the Price Tag Regulation allows price lists on tables to be shown by QR code, while the duties to display a price list at the entrance and to provide one when a customer asks remain. Use your QR menu alongside these rules, not instead of them, and check the current rules where you operate.</p>

<h2>8. Keep it current and measure it</h2>
<p>The biggest advantage of a QR menu is that it can stay current, so use it. Change prices the same day and show new dishes as soon as you add them. If you have menu analytics, look at which items get viewed and clicked: a dish that's viewed often but rarely opened may need a better photo or description.</p>

<h2>QR menus with Buaze</h2>
<p>In Buaze's <a href="/en/features/menu">QR Menu</a> editor you arrange categories and items by drag and drop, and you can start by pasting your existing list or from a ready-made template. There are 12 menu styles, product photos, 12 badges and 12 allergen labels. In the service view, one tap marks an item as sold out. You download a dedicated menu QR code as PNG or SVG and see which items get attention in menu analytics. The menu doesn't take orders; guests look at it and order as usual.</p>$bz$,
  'November 30, 2026',
  '5 min read',
  'Buaze Team',
  $bz$Buaze product team$bz$,
  '/images/site/menu-telefon.jpg',
  ARRAY['QR menu', 'restaurant', 'guide'],
  true,
  'bz-guide-qr-menu',
  now() - interval '2 minutes',
  now()
),

-- 3 · Customer satisfaction survey (TR)
(
  'bzpost_survey_guide_tr',
  'musteri-memnuniyeti-anketi-nasil-hazirlanir',
  'tr',
  $bz$Müşteri Memnuniyeti Anketi Nasıl Hazırlanır? Örnek Sorular$bz$,
  $bz$Kısa ve işe yarayan bir müşteri memnuniyeti anketinin kuralları: soru sayısı, puan ölçekleri, tavsiye skoru (NPS) ve sektörlere göre örnek sorular.$bz$,
  $bz$<p>Yıldız puanı genel memnuniyeti özetler ama nedenini söylemez. Misafir yemeği mi beğenmedi, beklemekten mi sıkıldı, fiyatı mı yüksek buldu? <strong>Müşteri memnuniyeti anketi</strong> bu soruları ayrı ayrı sorarak neyi düzeltmeniz gerektiğini gösterir. İyi bir anketin sırrı ise uzunluğu değil, kısalığıdır.</p>

<h2>Anket ne kadar uzun olmalı?</h2>
<p>Müşteri anketi gönüllü olarak, çoğu zaman ayakta ya da masadan kalkarken dolduruyor. Her ek soru, yarıda bırakma ihtimalini artırır. Pratik bir kural: <strong>iki dakikada bitmeyen anket fazla uzundur.</strong> Çoğu işletme için 3–6 soru yeterlidir. Her soruyu "bu cevapla ne yapacağım?" diye sınayın; cevabıyla bir şey yapmayacağınız soruyu çıkarın.</p>

<h2>Doğru soru tipini seçin</h2>
<ul>
<li><strong>Yıldız (1–5):</strong> Yemek, servis, temizlik gibi tek bir konuyu puanlatmak için. Hızlı ve herkesçe anlaşılır.</li>
<li><strong>Tavsiye (0–10):</strong> "Bizi bir arkadaşınıza önerme olasılığınız nedir?" sorusu. Genel bağlılığın iyi bir göstergesidir.</li>
<li><strong>Çoktan seçmeli:</strong> "Hangi öğün için geldiniz?" gibi, cevabın birkaç seçenekle sınırlı olduğu sorular.</li>
<li><strong>Kısa ya da uzun metin:</strong> "Neyi daha iyi yapabilirdik?" Anketin sonunda tek bir açık uçlu soru, puanların nedenini anlatır.</li>
</ul>

<h2>Tavsiye skoru (NPS) nasıl hesaplanır?</h2>
<p>0–10 tavsiye sorusunun cevapları üç gruba ayrılır: 9–10 verenler <em>tavsiye edenler</em>, 7–8 verenler <em>kararsızlar</em>, 0–6 verenler <em>tavsiye etmeyenler</em>. Tavsiye skoru, tavsiye edenlerin yüzdesinden tavsiye etmeyenlerin yüzdesi çıkarılarak bulunur; sonuç −100 ile +100 arasındadır. Tek bir sayıya takılmayın: skorun zaman içindeki yönü ve tavsiye etmeyenlerin metin cevapları daha çok şey söyler.</p>

<h2>Soru yazarken yapılan hatalar</h2>
<ul>
<li><strong>Yönlendiren soru:</strong> "Harika servisimizi nasıl buldunuz?" yerine "Servisi nasıl değerlendirirsiniz?" yazın.</li>
<li><strong>İki soruyu bir arada sormak:</strong> "Yemek ve servis nasıldı?" sorusunun cevabı ikisini birbirinden ayırmaz. Her soru tek konuyu sorsun.</li>
<li><strong>Ölçekleri karıştırmak:</strong> Bir soruda 5 yıldız, ötekinde 10 puan kullanmak karşılaştırmayı zorlaştırır. Aynı türdeki sorularda aynı ölçeği kullanın.</li>
<li><strong>Zorunlu açık uçlu soru:</strong> Metin alanını isteğe bağlı bırakın.</li>
</ul>

<h2>Sektörlere göre örnek sorular</h2>
<h3>Restoran ve kafe</h3>
<ul>
<li>Yemeğin lezzetini nasıl değerlendirirsiniz? (1–5)</li>
<li>Siparişiniz ne kadar sürede geldi? (çoktan seçmeli)</li>
<li>Fiyatlar aldığınız lezzet ve porsiyonla uyumlu muydu? (1–5)</li>
<li>Menüde görmek istediğiniz bir şey var mı? (kısa metin)</li>
</ul>
<h3>Otel</h3>
<ul>
<li>Odanın temizliğini nasıl değerlendirirsiniz? (1–5)</li>
<li>Giriş işlemleri ne kadar kolaydı? (1–5)</li>
<li>Konaklamanızı daha iyi yapacak tek şey neydi? (uzun metin)</li>
</ul>
<h3>Güzellik salonu ve klinik</h3>
<ul>
<li>Randevu saatinde hizmet alabildiniz mi? (çoktan seçmeli)</li>
<li>Uzmanımız beklentilerinizi dinledi mi? (1–5)</li>
<li>Bizi bir arkadaşınıza önerme olasılığınız nedir? (0–10)</li>
</ul>
<p>Sağlık hizmetlerinde ankete sağlık durumunu anlatan sorular koymayın; deneyimi ölçen sorularla yetinin.</p>

<h2>Anketi ne zaman ve nerede sunmalı?</h2>
<p>Deneyim tazeyken sorun: restoranda hesap gelirken, otelde check-out sırasında, salonda hizmet bittiğinde. Anket bağlantısını masa kartına, adisyon kabına ya da kasaya koyacağınız bir QR kodla paylaşın. Katılımı bir indirime bağlamak cevapları çarpıtabilir; ankete katılmayı gönüllü ve kolay tutun.</p>

<h2>Kişisel veriler</h2>
<p>Ankette ad, e-posta ya da telefon sormanız gerekmiyorsa sormayın. İletişim bilgisi isteyecekseniz nedenini yazın ve aydınlatma metnine bağlantı verin; kampanya izni istiyorsanız ayrı ve işaretsiz bir onay kutusu kullanın.</p>

<h2>Sonuçları işe dönüştürün</h2>
<p>Anket, sonuçları okunduğunda değer kazanır. Her hafta puanların ortalamasına ve en düşük puanlı soruya bakın; metin cevaplarda tekrar eden konuları not edin. Bir değişiklik yaptıktan sonra aynı soruyla etkisini ölçün.</p>

<h2>Buaze ile anketler</h2>
<p>Buaze'de <a href="/tr/features/surveys">anketleri</a> yıldız, 0–10 tavsiye, kısa ve uzun metin ile çoktan seçmeli sorularla kurarsınız; isterseniz "Masa servisi sonrası", "Konaklama sonrası" ya da "Randevu sonrası" gibi 8 hazır şablondan biriyle başlarsınız. Anketi QR kod ya da bağlantıyla paylaşır, yanıtları ve tavsiye skorunu panelde görür, CSV olarak indirirsiniz.</p>$bz$,
  '30 Kasım 2026',
  '5 dk okuma',
  'Buaze Ekibi',
  $bz$Buaze ürün ekibi$bz$,
  '/images/site/musteri-telefon.jpg',
  ARRAY['anket', 'müşteri memnuniyeti', 'rehber'],
  true,
  'bz-guide-survey',
  now() - interval '3 minutes',
  now()
),

-- 3 · Customer satisfaction survey (EN)
(
  'bzpost_survey_guide_en',
  'customer-satisfaction-survey-questions',
  'en',
  $bz$Customer Satisfaction Survey: How to Write One, With Examples$bz$,
  $bz$How to write a short customer satisfaction survey: question count, rating scales, the 0–10 recommend score (NPS) and example questions by industry.$bz$,
  $bz$<p>A star rating sums up how satisfied a customer is, but not why. Did the guest dislike the food, get tired of waiting, or find the price too high? A <strong>customer satisfaction survey</strong> asks these questions one by one and shows you what to fix. The secret of a good survey isn't length, it's brevity.</p>

<h2>How long should a survey be?</h2>
<p>Customers fill in surveys voluntarily, often standing up or on their way out. Every extra question makes it more likely they give up halfway. A practical rule: <strong>if it takes more than two minutes, it's too long.</strong> For most businesses, 3–6 questions are enough. Test each question with "what will I do with the answer?" and drop the ones you won't act on.</p>

<h2>Pick the right question type</h2>
<ul>
<li><strong>Stars (1–5):</strong> for rating a single topic such as food, service or cleanliness. Quick and understood by everyone.</li>
<li><strong>Recommend (0–10):</strong> "How likely are you to recommend us to a friend?" A good indicator of overall loyalty.</li>
<li><strong>Multiple choice:</strong> questions with a few possible answers, such as "Which meal did you come for?"</li>
<li><strong>Short or long text:</strong> "What could we have done better?" One open question at the end explains the scores.</li>
</ul>

<h2>How the recommend score (NPS) works</h2>
<p>Answers to the 0–10 question fall into three groups: 9–10 are <em>promoters</em>, 7–8 are <em>passives</em> and 0–6 are <em>detractors</em>. The score is the percentage of promoters minus the percentage of detractors, so it ranges from −100 to +100. Don't fixate on one number: the direction of the score over time and what detractors write tell you more.</p>

<h2>Common mistakes when writing questions</h2>
<ul>
<li><strong>Leading questions:</strong> write "How would you rate the service?" instead of "How was our excellent service?"</li>
<li><strong>Two questions in one:</strong> the answer to "How were the food and service?" can't separate the two. Ask about one thing at a time.</li>
<li><strong>Mixed scales:</strong> five stars on one question and ten points on another make comparison hard. Use the same scale for similar questions.</li>
<li><strong>Required open questions:</strong> keep text fields optional.</li>
</ul>

<h2>Example questions by industry</h2>
<h3>Restaurants and cafés</h3>
<ul>
<li>How would you rate the taste of your meal? (1–5)</li>
<li>How long did your order take to arrive? (multiple choice)</li>
<li>Were the prices in line with the taste and portion? (1–5)</li>
<li>Is there anything you'd like to see on the menu? (short text)</li>
</ul>
<h3>Hotels</h3>
<ul>
<li>How would you rate the cleanliness of your room? (1–5)</li>
<li>How easy was check-in? (1–5)</li>
<li>What one thing would have made your stay better? (long text)</li>
</ul>
<h3>Beauty salons and clinics</h3>
<ul>
<li>Were you seen at your appointment time? (multiple choice)</li>
<li>Did our specialist listen to what you wanted? (1–5)</li>
<li>How likely are you to recommend us to a friend? (0–10)</li>
</ul>
<p>In healthcare, don't ask about a patient's health in a satisfaction survey; stick to questions about the experience.</p>

<h2>When and where to ask</h2>
<p>Ask while the experience is fresh: when the bill arrives, at hotel check-out, or when a salon appointment ends. Share the survey link with a QR code on a table card, in the bill folder or at the counter. Tying participation to a discount can skew the answers; keep it voluntary and easy.</p>

<h2>Personal data</h2>
<p>If you don't need a name, email or phone number, don't ask for one. If you do ask for contact details, say why and link to your privacy notice; for marketing permission, use a separate checkbox that starts unticked.</p>

<h2>Turn results into action</h2>
<p>A survey is only worth something when someone reads the results. Each week, look at the average scores and the lowest-rated question, and note the topics that keep coming up in written answers. After you change something, measure the effect with the same question.</p>

<h2>Surveys with Buaze</h2>
<p>In Buaze you build <a href="/en/features/surveys">surveys</a> with star, 0–10 recommend, short and long text and multiple-choice questions, starting from one of 8 templates such as "After table service", "After the stay" or "After the appointment" if you like. You share the survey by QR code or link, see the answers and the recommend score in the panel and export them as CSV.</p>$bz$,
  'November 30, 2026',
  '5 min read',
  'Buaze Team',
  $bz$Buaze product team$bz$,
  '/images/site/musteri-telefon.jpg',
  ARRAY['survey', 'customer satisfaction', 'guide'],
  true,
  'bz-guide-survey',
  now() - interval '3 minutes',
  now()
),

-- 4 · Google Business Profile (TR)
(
  'bzpost_gbp_guide_tr',
  'google-isletme-profili-nasil-optimize-edilir',
  'tr',
  $bz$Google İşletme Profili Nasıl Optimize Edilir? Kontrol Listesi$bz$,
  $bz$Google İşletme Profilinizi eksiksiz hale getirmek için kontrol listesi: ad, kategori, çalışma saatleri, fotoğraflar, açıklama, yorumlar ve yanıtlar.$bz$,
  $bz$<p>Birisi "yakınımdaki kahvaltı" ya da işletmenizin adını aradığında Google'ın gösterdiği kart, çoğu zaman web sitenizden önce görülür. Puan, yorumlar, fotoğraflar, çalışma saatleri ve yol tarifi tek bakışta oradadır. <strong>Google İşletme Profili</strong> (eski adıyla Google Benim İşletmem) bu kartı sizin yönetmenizi sağlar. Eksik ya da yanlış bir profil, müşterinin kapınıza gelmeden vazgeçmesine yol açabilir.</p>
<p>Google, yerel sonuçları öncelikle üç şeye göre sıraladığını söyler: <strong>alaka düzeyi</strong>, <strong>mesafe</strong> ve <strong>öne çıkma</strong>. Mesafeyi değiştiremezsiniz; ama eksiksiz ve güncel bir profil alaka düzeyini, yorumlar ve canlı tutulan bir profil de öne çıkmayı destekler. Aşağıdaki listeyi sırayla gözden geçirin.</p>

<h2>1. Profili sahiplenin ve doğrulayın</h2>
<p>Profiliniz başkası tarafından açılmış ya da hiç sahiplenilmemiş olabilir. Google Haritalar'da işletmenizi bulun, kart üzerinden sahiplik isteyin ve Google'ın sunduğu yöntemle doğrulayın. Doğrulanmamış bir profilde yapabilecekleriniz sınırlıdır.</p>

<h2>2. İşletme adını gerçek adınızla yazın</h2>
<p>Ad alanına tabeladaki ve faturadaki adınızı yazın. "En iyi kahvaltı Kadıköy" gibi anahtar kelimeler eklemek Google kurallarına aykırıdır ve profilin askıya alınmasına yol açabilir.</p>

<h2>3. Kategoriyi doğru seçin</h2>
<p>Ana kategori, profilinizin hangi aramalarda görüneceğini en çok etkileyen alanlardan biridir. İşinizi en dar ve doğru anlatan kategoriyi seçin ("Restoran" yerine "Balık restoranı" gibi); sunduğunuz diğer hizmetler için ek kategoriler ekleyin.</p>

<h2>4. Adres, telefon ve web sitesi</h2>
<p>Adres, telefon ve web sitesi profilde, web sitenizde ve diğer platformlarda aynı biçimde yazılmalı. Tutarsız bilgi hem müşteriyi hem Google'ı şaşırtır. Telefon yoksa müşteri sizi arayamaz; web sitesi yoksa menüye ya da rezervasyona ulaşamaz.</p>

<h2>5. Çalışma saatleri ve özel günler</h2>
<p>Saatler profilde en çok bakılan bilgilerdendir. Normal saatlerin yanında bayram ve yılbaşı gibi günler için özel saatleri önceden girin. Kapalı olduğunuz bir saatte "açık" görünmek, kapıdan dönen ve büyük olasılıkla olumsuz yorum yazan bir müşteri demektir.</p>

<h2>6. Fotoğraflar</h2>
<p>Dış cephe, iç mekân, ürünler ve ekip fotoğrafları müşterinin işletmeyi gelmeden tanımasını sağlar. Birkaç fotoğrafla başlayın ve düzenli olarak yenilerini ekleyin. Müşterilerin eklediği fotoğraflar da profilde görünür; bu yüzden kendi fotoğraflarınızın güncel ve iyi aydınlatılmış olması önemlidir.</p>

<h2>7. İşletme açıklaması</h2>
<p>En çok 750 karakterlik açıklama alanında ne sunduğunuzu, sizi farklı kılan şeyi ve hizmet verdiğiniz bölgeyi sade bir dille anlatın. Bağlantı, indirim ya da kampanya yazmayın; açıklama işletmeyi anlatmak içindir.</p>

<h2>8. Ürünler, hizmetler ve özellikler</h2>
<p>Menü, hizmet listesi ve "tekerlekli sandalyeyle erişilebilir giriş", "açık alanda oturma" gibi özellikler müşterinin aradığını bulmasını kolaylaştırır. Sunmadığınız bir özelliği işaretlemeyin.</p>

<h2>9. Güncellemeler paylaşın</h2>
<p>Yeni menü, etkinlik ya da çalışma saati değişikliği gibi haberleri profil güncellemesi olarak paylaşın. Düzenli paylaşım, profilin canlı olduğunu gösterir.</p>

<h2>10. Yorum isteyin ve her yoruma yanıt verin</h2>
<p>Yorum sayısı ve yorumların ne kadar yeni olduğu, müşterinin güven duymasını etkiler. Her müşteriye, deneyim tazeyken kolay bir yoldan yorum bağlantısı sunun; yalnız memnun olduğunu düşündüğünüz müşterilerden yorum istemeyin ve yorum karşılığında indirim ya da hediye vermeyin. Gelen her yoruma yanıt verin: olumlu yoruma kısa bir teşekkür, olumsuz yoruma özür ve somut bir adım. Ayrıntılar için <a href="/tr/blog/olumsuz-musteri-yorumlarini-yonetme">olumsuz yorumları yönetme</a> yazımıza bakın.</p>

<h2>Buaze ile profil kontrolü</h2>
<p>Buaze'nin <a href="/tr/features/google-reviews">Google yorumları</a> sayfasında işletmenizi adıyla arayıp seçersiniz; Google puanınız, yorum sayınız, Google'ın paylaştığı en fazla 5 yorum ve 6 maddelik bir profil kontrol listesi (telefon, web sitesi, çalışma saatleri, fotoğraflar, işletme durumu, kategori) panelde görünür. Google yorum bağlantınız otomatik oluşur ve QR akışınıza eklenir: müşteri QR kodu okutup puan verir, belirlediğiniz eşik ve üzerindeki puanlarda Google yorum sayfanız açılır; eşiğin altında müşteri önce size yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur.</p>$bz$,
  '30 Kasım 2026',
  '6 dk okuma',
  'Buaze Ekibi',
  $bz$Buaze ürün ekibi$bz$,
  '/images/site/restoran-aydinlik.jpg',
  ARRAY['Google İşletme Profili', 'yerel SEO', 'rehber'],
  true,
  'bz-guide-gbp',
  now() - interval '4 minutes',
  now()
),

-- 4 · Google Business Profile (EN)
(
  'bzpost_gbp_guide_en',
  'google-business-profile-optimization-checklist',
  'en',
  $bz$Google Business Profile Optimization: A 10-Step Checklist$bz$,
  $bz$A 10-step checklist for a complete Google Business Profile: name, category, hours, photos, description, attributes, updates, reviews and replies.$bz$,
  $bz$<p>When someone searches "breakfast near me" or your business name, the card Google shows is often seen before your website. Rating, reviews, photos, opening hours and directions are all there at a glance. Your <strong>Google Business Profile</strong> is how you manage that card. An incomplete or outdated profile can make customers give up before they ever reach your door.</p>
<p>Google says it ranks local results mainly on three things: <strong>relevance</strong>, <strong>distance</strong> and <strong>prominence</strong>. You can't change distance, but a complete, current profile supports relevance, and reviews plus an active profile support prominence. Work through the list below in order.</p>

<h2>1. Claim and verify your profile</h2>
<p>Your profile may have been created by someone else or never claimed at all. Find your business on Google Maps, request ownership from the business card and verify it with the method Google offers. There's little you can do with an unverified profile.</p>

<h2>2. Use your real business name</h2>
<p>Enter the name on your sign and invoices. Adding keywords such as "Best Breakfast Downtown" breaks Google's guidelines and can get the profile suspended.</p>

<h2>3. Choose the right category</h2>
<p>Your primary category is one of the fields that most affects which searches you appear in. Pick the narrowest category that accurately describes your business ("Seafood restaurant" rather than "Restaurant") and add secondary categories for other services you offer.</p>

<h2>4. Address, phone and website</h2>
<p>Write your address, phone number and website the same way on your profile, your website and other platforms. Inconsistent details confuse both customers and Google. Without a phone number customers can't call; without a website they can't reach your menu or bookings.</p>

<h2>5. Opening hours and special days</h2>
<p>Hours are among the most-viewed details on a profile. Besides your regular hours, add special hours for holidays in advance. Showing as "open" when you're closed means a customer turned away at the door, who is quite likely to write a negative review.</p>

<h2>6. Photos</h2>
<p>Exterior, interior, product and team photos help customers get to know you before they visit. Start with a few and add new ones regularly. Photos customers upload appear on your profile too, which is why your own should be current and well lit.</p>

<h2>7. Business description</h2>
<p>Use the description field (up to 750 characters) to say what you offer, what makes you different and the area you serve, in plain language. Don't add links, discounts or promotions; the description is for describing the business.</p>

<h2>8. Products, services and attributes</h2>
<p>Menus, service lists and attributes such as "wheelchair-accessible entrance" or "outdoor seating" help customers find what they need. Don't tick attributes you don't offer.</p>

<h2>9. Post updates</h2>
<p>Share news such as a new menu, an event or a change in hours as profile updates. Regular posts show the profile is active.</p>

<h2>10. Ask for reviews and reply to every one</h2>
<p>How many reviews you have and how recent they are affects whether customers trust you. Offer every customer an easy way to leave a review while the experience is fresh; don't ask only the customers you think are happy, and don't offer discounts or gifts in return for reviews. Reply to every review: a short thank-you for positive ones, an apology and a concrete step for negative ones. See our guide to <a href="/en/blog/handling-negative-customer-reviews">handling negative reviews</a> for more.</p>

<h2>Profile checks with Buaze</h2>
<p>On Buaze's <a href="/en/features/google-reviews">Google reviews</a> page you search for your business by name and pick it; your Google rating, review count, up to 5 reviews Google shares and a 6-item profile checklist (phone, website, opening hours, photos, business status, category) appear in the panel. Your Google review link is created automatically and added to your QR flow: customers scan the QR code and rate their visit; at or above the threshold you set, your Google review page opens, and below it the customer can write to you first, with the public review link on the same screen.</p>$bz$,
  'November 30, 2026',
  '6 min read',
  'Buaze Team',
  $bz$Buaze product team$bz$,
  '/images/site/restoran-aydinlik.jpg',
  ARRAY['Google Business Profile', 'local SEO', 'guide'],
  true,
  'bz-guide-gbp',
  now() - interval '4 minutes',
  now()
)

ON CONFLICT ("slug", "locale") DO NOTHING;
