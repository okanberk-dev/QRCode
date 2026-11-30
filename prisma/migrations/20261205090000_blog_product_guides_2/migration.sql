-- Blog: three more product guides, TR + EN (CLAUDE.md §51, §38.289).
-- Topics the live blog did not cover: replying to reviews with AI (Pulse AI),
-- review management for multi-location businesses, getting a Google review
-- link. Every product claim matches the shipped features; no invented numbers.
-- ON CONFLICT DO NOTHING: re-running never overwrites a post an admin edited.

INSERT INTO "blog_posts" (
  "id", "slug", "locale", "title", "description", "content", "date", "read_time",
  "author", "author_role", "cover_image", "tags", "is_active", "translation_group_id",
  "created_at", "updated_at"
) VALUES

-- 1 · Replying to reviews with AI (TR)
(
  'bzpost_ai_reply_tr',
  'yapay-zeka-ile-yorum-yaniti-nasil-yazilir',
  'tr',
  $bz$Yapay Zekâ ile Yorum Yanıtı Nasıl Yazılır? Taslaktan Gönderime$bz$,
  $bz$Yapay zekâ ile yorum yanıtı yazmanın doğru yolu: taslağı ne zaman isteyeceğiniz, neyi düzelteceğiniz ve gönderimden önce hangi kontrollerin yapıldığı.$bz$,
  $bz$<p>Her yoruma tek tek yanıt yazmak zaman alır. Yanıtsız kalan yorumlar ise müşteriye "burada kimse okumuyor" mesajı verir. Yapay zekâ bu arayı kapatır: ilk taslağı saniyeler içinde yazar, siz düzeltip gönderirsiniz. Ama taslak yalnız bir başlangıçtır; mutfakta ne olduğunu, kimin ilgilendiğini, neyi değiştirdiğinizi siz bilirsiniz.</p>
<p>Bu rehberde yapay zekâyla yorum yanıtı yazmanın doğru yolunu ve Buaze'de <strong>Pulse AI</strong>'ın nasıl çalıştığını anlatıyoruz.</p>

<h2>Yapay zekâ taslağı ne zaman işe yarar</h2>
<p>Taslak en çok üç durumda zaman kazandırır: çok sayıda yorum aldığınızda, aynı konular sık tekrar ettiğinde ve öfkeli bir müşteriye hangi tonla yazacağınızı kestiremediğinizde. Sakin, kısa ve kişisel bir ilk metin hazır olunca yanıtı göndermek kolaylaşır.</p>
<p>Taslağın bilmediği şey, olayın kendisidir. Yapay zekâ yalnız müşterinin yazdığını okur. "Ödemeyi iade ettik" ya da "akşam vardiyasındaki ekiple konuştuk" gibi somut bilgiyi siz eklersiniz; yanıtı inandırıcı yapan da bu cümlelerdir.</p>

<h2>Taslağı nasıl isteyin</h2>
<p>Buaze'de taslak yalnız siz istediğinizde yazılır; bir yorumu açmak yapay zekâyı çalıştırmaz. Yorumun altındaki yanıt kutusunda <strong>AI taslağı</strong> düğmesine basın: daha önce hazırlanmış bir taslak varsa kutuya gelir, yoksa yeni bir tane yazılır.</p>
<ul>
<li><strong>Tonu seçin:</strong> samimi, resmi ya da özür ağırlıklı. Ton değişince taslak yeniden yazılır.</li>
<li><strong>Beğenmediyseniz:</strong> "Yeniden öner" ile başka bir taslak isteyin ya da metni doğrudan düzeltin.</li>
<li><strong>Çok sayıda düşük puan birikti mi:</strong> gelen kutusunun üstündeki "AI taslakları" ile yanıtsız düşük puanlı yorumlara topluca taslak hazırlatın. Hiçbiri siz göndermeden gitmez.</li>
</ul>
<p>Taslak kısa tutulur: genellikle iki ile dört cümle. Pulse AI'dan sizin yerinize ikram ya da indirim sözü vermemesi istenir; böyle bir teklif yapacaksanız onu kendiniz eklersiniz.</p>

<h2>Göndermeden önce taslağı düzeltin</h2>
<p>Her taslağı göndermeden önce şu soruları sorun:</p>
<ul>
<li>Müşterinin yazdığı somut şeye değiniyor mu, yoksa her yoruma uyacak genel bir cümle mi?</li>
<li>Bilmediğiniz ya da yapmadığınız bir şeyi söylüyor mu?</li>
<li>Ne değişti, kim ilgilendi? Bu bilgiyi eklediniz mi?</li>
<li>Savunmaya geçiyor ya da müşteriyi suçluyor mu?</li>
<li>Bir önceki yanıtınızla aynı cümlelerle mi başlıyor?</li>
</ul>
<p>İyi bir yanıt kısa, kişisel ve somuttur. Uzun bir özür metni çoğu zaman kısa bir "haklısınız, şunu değiştirdik" cümlesinden daha az ikna eder.</p>

<h2>Hangi yanıtlar gönderilmez</h2>
<p>Buaze üzerinden giden her yanıt, gönderilmeden önce kontrol edilir. Şunlardan biri varsa yanıt gönderilmez ve kutunun altında nedeni yazar:</p>
<ul>
<li>Tehdit, nefret söylemi, küfür ya da hakaret,</li>
<li>Dava, polis gibi müşteriyi yıldırmaya yönelik ifadeler,</li>
<li>Yorumu silme ya da puanı değiştirme isteği, "5 yıldız verirseniz" gibi karşılık teklifleri,</li>
<li>TC kimlik numarası, kart numarası, IBAN gibi kişisel veriler,</li>
<li>İşletmenizin kayıtlı siteleri ve platform sayfaları dışındaki bağlantılar.</li>
</ul>
<p>Bu kontroller hem yapay zekânın yazdığı taslağa hem de sizin yazdığınız metne uygulanır. Ayrıca her gönderimde, yanıtın içeriğinden sizin sorumlu olduğunuzu bir onay kutusuyla belirtirsiniz.</p>

<h2>Düşük puana yanıt: kısa bir kalıp</h2>
<p>Düşük puanlı bir yoruma yanıt yazarken dört adım yeterlidir:</p>
<ol>
<li><strong>Teşekkür edin</strong> ve müşterinin adını kullanın.</li>
<li><strong>Yaşananı kabul edin.</strong> Gerekiyorsa özür dileyin; bahane üretmeyin.</li>
<li><strong>Ne yaptığınızı söyleyin.</strong> Somut bir değişiklik ya da atacağınız adım.</li>
<li><strong>Kapıyı açık bırakın.</strong> Tekrar gelmesini ya da size yazmasını isteyin.</li>
</ol>
<p>Örnek: "Merhaba, yazdığınız için teşekkür ederiz. Siparişinizin geç gelmesi kabul edilebilir değil, özür dileriz. Akşam saatlerinde mutfak sırasını yeniden düzenledik. Bir sonraki ziyaretinizde bizi yeniden denemenizi isteriz."</p>

<h2>Yanıt e-postayla mı, Google'da mı?</h2>
<p>QR ile gelen geri bildirime verdiğiniz yanıt, müşteri e-posta adresini bıraktıysa e-postayla gider. E-posta bırakmayan müşteriye yanıt yazılamaz; panelde bunu söyleyen bir not görürsünüz ve müşteri telefon bıraktıysa onu arayabilirsiniz.</p>
<p>Google yorumlarına verilen yanıtlar herkese açıktır. Buaze'den Google'a yanıt göndermek Google erişim onayına bağlıdır. Herkese açık bir yanıta sipariş numarası, telefon ya da adres gibi kişisel bilgiler yazmayın.</p>

<h2>Verileriniz</h2>
<p>Taslak hazırlanırken yorum metni yapay zekâ sağlayıcımıza (Anthropic, yedek olarak OpenAI) gönderilir. Bu yalnız siz bir taslak istediğinizde olur. Taslak, siz onaylayıp göndermedikçe müşteriye ulaşmaz.</p>

<h2>Buaze'de Pulse AI</h2>
<p>Pulse AI, <a href="/tr/pricing">Büyüme ve Zincir paketlerinde</a> yer alır. Başlangıç paketinde yanıt kutusu ve yanıt şablonları vardır: sık yazdığınız yanıtları şablon olarak kaydeder, tek tıkla kutuya koyarsınız; şablonlar da aynı kontrollerden geçer. Ayrıntılar <a href="/tr/features/pulse-ai">Pulse AI</a> sayfasında; Buaze'yi 14 gün ücretsiz deneyebilirsiniz.</p>$bz$,
  '30 Kasım 2026',
  '4 dk okuma',
  'Buaze Ekibi',
  $bz$Buaze ürün ekibi$bz$,
  '/images/site/ai-panel.jpg',
  ARRAY['yapay zekâ', 'yorum yanıtı', 'Pulse AI', 'rehber'],
  true,
  'bz-guide-ai-reply',
  now(),
  now()
),

-- 1 · Replying to reviews with AI (EN)
(
  'bzpost_ai_reply_en',
  'how-to-reply-to-reviews-with-ai',
  'en',
  $bz$How to Reply to Customer Reviews with AI: From Draft to Send$bz$,
  $bz$The right way to answer customer reviews with AI: when to ask for a draft, what to fix before sending and which checks run before a reply goes out.$bz$,
  $bz$<p>Writing a reply to every review takes time. Reviews left unanswered tell customers that nobody is reading. AI closes that gap: it writes the first draft in seconds, and you correct it and send it. But a draft is only a starting point: you know what happened in the kitchen, who dealt with it and what you changed.</p>
<p>This guide explains the right way to reply to reviews with AI and how <strong>Pulse AI</strong> works in Buaze.</p>

<h2>When an AI draft helps</h2>
<p>A draft saves the most time in three situations: when you get many reviews, when the same topics keep coming back, and when you are not sure what tone to take with an angry customer. With a calm, short and personal first version ready, sending a reply becomes easy.</p>
<p>What the draft does not know is the event itself. AI only reads what the customer wrote. Concrete facts such as "we refunded the payment" or "we spoke with the evening shift" come from you, and those are the sentences that make a reply believable.</p>

<h2>How to ask for a draft</h2>
<p>In Buaze a draft is written only when you ask for one; opening a review does not run the AI. In the reply box under the review, press <strong>AI draft</strong>: if a draft was prepared earlier it is placed in the box, otherwise a new one is written.</p>
<ul>
<li><strong>Pick the tone:</strong> warm, formal or apologetic. Changing the tone rewrites the draft.</li>
<li><strong>Not happy with it:</strong> ask for another one with "Suggest again", or edit the text directly.</li>
<li><strong>Many low ratings piled up:</strong> use "AI drafts" above the inbox to prepare drafts for the unanswered low ratings in one go. None of them is sent until you send it.</li>
</ul>
<p>Drafts are kept short: usually two to four sentences. Pulse AI is told not to promise a free item or a discount on your behalf; if you want to make such an offer, you add it yourself.</p>

<h2>Fix the draft before sending</h2>
<p>Before sending a draft, ask yourself:</p>
<ul>
<li>Does it mention the concrete thing the customer wrote about, or is it a sentence that would fit any review?</li>
<li>Does it say something you do not know or did not do?</li>
<li>What changed, and who dealt with it? Did you add that?</li>
<li>Does it get defensive or blame the customer?</li>
<li>Does it start with the same words as your previous reply?</li>
</ul>
<p>A good reply is short, personal and concrete. A long apology usually convinces less than a short "you are right, here is what we changed".</p>

<h2>Which replies are not sent</h2>
<p>Every reply sent through Buaze is checked before it goes out. If it contains any of the following, it is not sent and the reason is shown under the box:</p>
<ul>
<li>Threats, hate speech, swearing or insults,</li>
<li>Wording meant to intimidate the customer, such as lawsuits or the police,</li>
<li>Asking the customer to delete a review or change a rating, or offers such as "if you give us 5 stars",</li>
<li>Personal data such as national ID numbers, card numbers or IBANs,</li>
<li>Links other than your business's registered website and platform pages.</li>
</ul>
<p>These checks apply both to the AI draft and to text you write yourself. With every send you also confirm, with a checkbox, that you are responsible for the content of the reply.</p>

<h2>Replying to a low rating: a short pattern</h2>
<p>Four steps are enough when you reply to a low rating:</p>
<ol>
<li><strong>Thank them</strong> and use the customer's name.</li>
<li><strong>Acknowledge what happened.</strong> Apologise if needed; do not make excuses.</li>
<li><strong>Say what you did.</strong> A concrete change or the step you will take.</li>
<li><strong>Leave the door open.</strong> Invite them back or ask them to write to you.</li>
</ol>
<p>Example: "Hello, thank you for writing to us. Your order arriving late is not acceptable, and we apologise. We have reorganised the kitchen queue for the evening hours. We would like you to give us another try on your next visit."</p>

<h2>Reply by e-mail or on Google?</h2>
<p>A reply to feedback that came in through a QR code goes out by e-mail if the customer left an e-mail address. A customer who left no e-mail address cannot be answered; the panel shows a note saying so, and if the customer left a phone number you can call them.</p>
<p>Replies to Google reviews are public. Sending Google replies from Buaze depends on Google access approval. Never put personal details such as an order number, a phone number or an address in a public reply.</p>

<h2>Your data</h2>
<p>To prepare a draft, the review text is sent to our AI provider (Anthropic, with OpenAI as a backup). This happens only when you ask for a draft. A draft never reaches the customer unless you approve it and send it.</p>

<h2>Pulse AI in Buaze</h2>
<p>Pulse AI is part of the <a href="/en/pricing">Growth and Scale plans</a>. The Starter plan has the reply box and reply templates: you save the replies you write often as templates and put them in the box with one click; templates go through the same checks. More on the <a href="/en/features/pulse-ai">Pulse AI</a> page; you can try Buaze free for 14 days.</p>$bz$,
  'November 30, 2026',
  '4 min read',
  'Buaze Team',
  $bz$Buaze product team$bz$,
  '/images/site/ai-panel.jpg',
  ARRAY['AI', 'review replies', 'Pulse AI', 'guide'],
  true,
  'bz-guide-ai-reply',
  now(),
  now()
),

-- 2 · Multi-location review management (TR)
(
  'bzpost_multi_location_tr',
  'cok-subeli-isletmelerde-yorum-yonetimi',
  'tr',
  $bz$Çok Şubeli İşletmelerde Yorum Yönetimi: Pratik Rehber$bz$,
  $bz$Çok şubeli işletmede yorumlar nasıl yönetilir? Şube başına QR kodu, doğru kişiye bildirim, yetkiler, platform linkleri, şube raporu ve ortak sadakat kartı.$bz$,
  $bz$<p>Tek şubede yorumları takip etmek kolaydır: bildirim gelir, siz bakarsınız. Şube sayısı arttıkça iş değişir. Hangi şubenin puanı düşüyor, hangi müdür düşük puanlı yorumdan haberdar oldu, hangi şubenin Google bağlantısı bozuk? Bu soruların cevabı tek bir ekranda yoksa sorunlar ancak puan düştükten sonra fark edilir.</p>
<p>Bu rehberde çok şubeli işletmelerde yorumları nasıl düzenli tutacağınızı adım adım anlatıyoruz.</p>

<h2>Her şubenin kendi yorum sayfası vardır</h2>
<p>Google'da her şubenin ayrı bir İşletme Profili ve ayrı yorumları vardır. Yemeksepeti, Getir ve Uber Eats Trendyol Go'da da her şubenin kendi sayfası bulunur. Bu yüzden ilk kural şudur: müşteriyi yemek yediği şubenin sayfasına gönderin. Bir şubenin müşterisinin yorumu başka bir şubenin sayfasına düşerse iki şubenin puanı da yanlış ölçülür.</p>

<h2>Her şubeye kendi QR kodu</h2>
<p>Buaze'de her şube ayrı bir işletme olarak eklenir ve kendi QR kodlarını alır. Masa, kasa ya da paket için ayrı QR basabilir, her QR'a en çok 20 karakterlik bir etiket verebilirsiniz (örneğin "bahce" ya da "masa-12"). Geri bildirim hangi QR'dan geldiyse etiketiyle birlikte görünür; sorunun salonda mı, pakette mi olduğunu ayırırsınız.</p>
<p>Akış her şubede aynıdır: müşteri QR'ı okutup puan verir; belirlediğiniz eşik ve üzerindeki puanda şubenin seçtiğiniz platformdaki yorum sayfası açılır; eşiğin altında müşteri önce size özel geri bildirim yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur.</p>

<h2>Bildirimleri doğru kişiye yönlendirin</h2>
<p>Düşük puan uyarısı, şubenin ayarlarındaki bildirim e-postasına gider. Her şubeye o şubenin müdürünün adresini yazarsanız uyarı doğrudan ilgilenecek kişiye ulaşır; adres yazılmamışsa uyarı hesap sahibine gelir. Merkezdeki ekip de her şubenin durumunu panelden izler.</p>

<h2>Ekip ve yetkiler</h2>
<p>Ekibinize dört rolden birini verirsiniz: Sahip, Yönetici, Personel ya da Görüntüleyici. Bir ekip üyesini yalnız sorumlu olduğu şubelerle sınırlayabilirsiniz; bir şube müdürü yalnız kendi şubesinin yorumlarını ve QR kodlarını görür. Görüntüleyici rolü değişiklik yapamaz; raporları takip eden ama yanıt yazmayan kişiler için uygundur.</p>

<h2>Tek ekrandan tüm şubeler</h2>
<p>Şubeler arasında geçiş sol menüdeki işletme seçicisiyle yapılır; işletme sayısı arttıkça seçicide arama ve son kullanılan işletmeler çıkar. Hangi sayfadaysanız, seçtiğiniz şubenin aynı sayfası açılır.</p>
<p>İşletmeler tablosu tüm şubeleri yan yana gösterir: son 30 gündeki yorum sayısı ve ortalama puan, bekleyen düşük puanlar, platform bağlantılarının durumu ve son yorum. "Dikkat" sekmesi ilgilenilmesi gereken şubeleri ayırır; "Panele geç" o şubenin paneline götürür.</p>

<h2>Platform bağlantılarını toplu kontrol edin</h2>
<p>Platform bağlantıları sayfasındaki "Tüm işletmeler" görünümü, her şubenin her platformdaki bağlantı durumunu tek tabloda gösterir. "Yalnız düzeltilecekler" filtresi sorunlu satırları öne çıkarır; "Tüm işletmeleri kontrol et" bütün bağlantıları sırayla dener. Bağlantılar ayrıca her gün otomatik kontrol edilir ve bozuk olanlar işaretlenir.</p>
<p>Instagram, Facebook ve WhatsApp gibi şubelerin ortak kullandığı bağlantıları bir kez girip diğer şubelere uygulayabilirsiniz. Yorum platformlarında bu seçenek yoktur, çünkü her şubenin kendi sayfası vardır.</p>

<h2>Şube raporu</h2>
<p>Şube raporu son 7, 30 ya da 90 günü şube şube karşılaştırır: yorum sayısı, ortalama puan ve değişimi, düşük puanlar ve yanıt oranı, QR okutma, platforma yönlendirme ve bozuk bağlantılar. Raporu yazdırabilir ya da PDF olarak kaydedebilirsiniz.</p>
<p>Raporu düzenli bir toplantının gündemi yapın: ortalamadan sapan şubeyi konuşun, iyi giden şubenin ne yaptığını diğerlerine anlatın.</p>

<h2>Şubelerde geçerli tek sadakat kartı</h2>
<p>Sadakat kartını zincir olarak kurarsanız müşterinin tek kartı tüm şubelerde geçerli olur. Kart, ödüller ve müşterinin gördüğü sayfa ana işletmeden yönetilir; kasa işlemleri her şubede yapılır ve işlemin hangi şubede yapıldığı kaydedilir. Sadakat kartı yorumlardan bağımsızdır: damga yalnız ziyaret için verilir, yorum ya da puan karşılığında verilmez.</p>

<h2>Buaze'de çok şubeli kullanım</h2>
<p>Başlangıç paketi 1 işletme, Büyüme paketi 3 işletme, Zincir paketi 10 işletme içerir; daha fazla şube için bizimle iletişime geçin. Ayrıntılar <a href="/tr/features/multi-location">çok şubeli işletmeler</a> ve <a href="/tr/pricing">fiyatlandırma</a> sayfalarında.</p>$bz$,
  '30 Kasım 2026',
  '4 dk okuma',
  'Buaze Ekibi',
  $bz$Buaze ürün ekibi$bz$,
  '/images/site/restoran-masalar.jpg',
  ARRAY['çok şubeli işletme', 'yorum yönetimi', 'rehber'],
  true,
  'bz-guide-multi-location',
  now() - interval '1 minute',
  now()
),

-- 2 · Multi-location review management (EN)
(
  'bzpost_multi_location_en',
  'review-management-for-multi-location-businesses',
  'en',
  $bz$Multi-Location Review Management: A Practical Guide$bz$,
  $bz$Managing reviews across locations: a QR code per location, alerts to the right person, permissions, platform links, a location report and one loyalty card.$bz$,
  $bz$<p>Following reviews at one location is easy: an alert arrives and you look at it. With more locations the job changes. Which location's rating is dropping, which manager knows about a low rating, which location's Google link is broken? If those answers are not on one screen, problems are noticed only after the rating has fallen.</p>
<p>This guide explains, step by step, how to keep reviews in order across several locations.</p>

<h2>Every location has its own review page</h2>
<p>On Google, every location has its own Business Profile and its own reviews. On Yemeksepeti, Getir and Uber Eats Trendyol Go, every location has its own page too. So the first rule is: send the customer to the page of the location they visited. If one location's customer reviews another location's page, both ratings are measured wrongly.</p>

<h2>A QR code for every location</h2>
<p>In Buaze, every location is added as its own business and gets its own QR codes. You can print separate codes for tables, the till or delivery bags, and give each one a label of up to 20 characters (for example "garden" or "table-12"). Feedback shows the label of the QR code it came from, so you can tell whether a problem is in the dining room or in delivery.</p>
<p>The flow is the same at every location: the customer scans the QR code and rates the visit; at or above the threshold you set, the location's review page on the platform you chose opens; below it, the customer can first write private feedback to you, and the public review link stays on the same screen.</p>

<h2>Send alerts to the right person</h2>
<p>Low-rating alerts go to the notification e-mail in the location's settings. If you enter each location manager's address, the alert reaches the person who will deal with it; if no address is set, the alert goes to the account owner. Head office can still follow every location in the panel.</p>

<h2>Team and permissions</h2>
<p>You give each team member one of four roles: Owner, Manager, Staff or Viewer. You can limit a team member to the locations they are responsible for, so a location manager sees only that location's reviews and QR codes. The Viewer role cannot change anything; it suits people who follow reports but do not write replies.</p>

<h2>All locations on one screen</h2>
<p>You switch between locations with the business switcher in the left menu; as the number of businesses grows, the switcher gains search and recently used businesses. Whatever page you are on, the same page opens for the location you pick.</p>
<p>The businesses table shows every location side by side: review count and average rating for the last 30 days, pending low ratings, the state of platform links and the latest review. An attention tab separates the locations that need a look, and "Open panel" takes you to that location's panel.</p>

<h2>Check platform links in bulk</h2>
<p>The all-businesses view on the platform links page shows the link state of every location on every platform in one table. A filter brings the rows that need fixing to the front, and "Check all businesses" tests every link in turn. Links are also checked automatically every day, and broken ones are marked.</p>
<p>Links that locations share, such as Instagram, Facebook and WhatsApp, can be entered once and applied to the other locations. Review platforms do not have this option, because every location has its own page.</p>

<h2>Location report</h2>
<p>The location report compares the last 7, 30 or 90 days location by location: review count, average rating and its change, low ratings and reply rate, QR scans, platform redirects and broken links. You can print the report or save it as a PDF.</p>
<p>Make the report the agenda of a regular meeting: talk about the location that drifts from the average, and share what the best location does with the others.</p>

<h2>One loyalty card for every location</h2>
<p>If you set the loyalty card up as a chain, a customer's single card works at every location. The card, the rewards and the page the customer sees are managed from the main business; till actions happen at each location, and the location of every action is recorded. The loyalty card is separate from reviews: stamps are given for visits only, never for a review or a rating.</p>

<h2>Multiple locations in Buaze</h2>
<p>The Starter plan includes 1 business, Growth 3 businesses and Scale 10 businesses; for more locations, get in touch with us. More on the <a href="/en/features/multi-location">multi-location</a> and <a href="/en/pricing">pricing</a> pages.</p>$bz$,
  'November 30, 2026',
  '4 min read',
  'Buaze Team',
  $bz$Buaze product team$bz$,
  '/images/site/restoran-masalar.jpg',
  ARRAY['multi-location', 'review management', 'guide'],
  true,
  'bz-guide-multi-location',
  now() - interval '1 minute',
  now()
),

-- 3 · Google review link (TR)
(
  'bzpost_review_link_tr',
  'google-yorum-linki-nasil-alinir',
  'tr',
  $bz$Google Yorum Linki Nasıl Alınır? Adım Adım Rehber$bz$,
  $bz$Google yorum linki nasıl alınır? İşletme Profili'nden, Place ID ile ya da Buaze'de işletme adınızı arayarak yorum bağlantısını oluşturun, test edin ve paylaşın.$bz$,
  $bz$<p>Memnun bir müşteri yorum yazmak istese bile çoğu zaman vazgeçer: Haritalar'da işletmenizi bulmak, doğru şubeyi seçmek ve "Yorum yaz" düğmesini aramak birkaç adım sürer. <strong>Google yorum linki</strong> bu adımları kaldırır; müşteri bağlantıya dokununca doğrudan sizin yorum pencereniz açılır.</p>
<p>Bu rehberde yorum linkini almanın üç yolunu, linki nasıl test edeceğinizi ve nerede paylaşacağınızı anlatıyoruz.</p>

<h2>Google yorum linki nedir</h2>
<p>Google yorum linki, müşteriyi işletmenizin Google yorum penceresine götüren bağlantıdır. İki biçimi vardır: Google İşletme Profili'nin verdiği kısa bağlantı (genellikle <code>g.page/r/</code> ile başlar) ve işletmenizin Place ID'siyle kurulan uzun bağlantı:</p>
<p><code>https://search.google.com/local/writereview?placeid=...</code></p>
<p>İkisi de aynı yere çıkar. Önemli olan, bağlantının doğru işletmeye, birden çok şubeniz varsa doğru şubeye ait olmasıdır.</p>

<h2>Yöntem 1: Google İşletme Profili'nden</h2>
<p>İşletme profilinizin sahibi ya da yöneticisiyseniz en kolay yol budur:</p>
<ol>
<li>Profili yöneten Google hesabıyla oturum açın.</li>
<li>Google'da işletme adınızı aratın ya da Google Haritalar uygulamasında profilinizi açın.</li>
<li>Yönetim seçenekleri arasındaki "Yorum isteyin" bölümünden bağlantıyı kopyalayın.</li>
</ol>
<p>Google menü adlarını zaman zaman değiştirir; seçeneği bulamazsanız profil yönetim ekranında "yorum" kelimesini içeren bölüme bakın.</p>

<h2>Yöntem 2: Place ID ile bağlantı oluşturma</h2>
<p>Profilin sahibi değilseniz ya da bağlantıyı kendiniz kurmak istiyorsanız Place ID kullanın:</p>
<ol>
<li>Google'ın Place ID Finder aracında işletmenizi bulun.</li>
<li>Genellikle <code>ChIJ</code> ile başlayan kimliği kopyalayın.</li>
<li>Kimliği şu adresin sonuna ekleyin: <code>https://search.google.com/local/writereview?placeid=</code></li>
</ol>
<p>Aynı adla birden çok kayıt çıkabilir; adresi kontrol ederek doğru şubeyi seçtiğinizden emin olun.</p>

<h2>Yöntem 3: Buaze'de işletme adınızı arayarak</h2>
<p>Buaze'de Yorumlar sayfasının Google yorumları bölümünde ya da Platform bağlantıları sayfasında Google'ı açıp işletme adınızı yazın ve listeden işletmenizi seçin. Buaze seçtiğiniz kaydı Google'a doğrulatır, yorum bağlantısını oluşturur ve QR akışınıza ekler. Bunun için Google hesabınızla giriş yapmanız gerekmez.</p>
<p>Aynı ekranda Google puanınızı, yorum sayınızı, son yorumlarınızdan birkaçını ve profilinizin eksiklerini gösteren altı maddelik kontrol listesini görürsünüz.</p>

<h2>Linki test edin</h2>
<p>Bağlantıyı paylaşmadan önce gizli bir tarayıcı penceresinde ve telefonunuzda açın. Yorum penceresi işletmenizin adıyla açılmalı. Birden çok şubeniz varsa her şubenin bağlantısını ayrı ayrı deneyin.</p>
<p>Buaze kayıtlı bağlantılarınızı her gün otomatik kontrol eder; bozulan bir bağlantı panelde işaretlenir.</p>

<h2>Linki nerede paylaşmalı</h2>
<p>Bağlantıyı müşterinin deneyimi taze iken göreceği yerlere koyun:</p>
<ul>
<li>Masadaki ya da kasadaki QR kod,</li>
<li>Fiş ve adisyon kabı,</li>
<li>Paket siparişlerdeki kart,</li>
<li>E-posta imzası, web siteniz ve sosyal medya hesaplarınız.</li>
</ul>
<p>Buaze'de QR akışı şöyle işler: müşteri QR'ı okutup puan verir; belirlediğiniz eşik ve üzerindeki puanda Google yorum sayfanız açılır; eşiğin altında müşteri önce size özel geri bildirim yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur.</p>

<h2>Diğer platformların yorum bağlantıları</h2>
<p>Yemeksepeti, Getir, Uber Eats Trendyol Go, Tripadvisor, Booking, Airbnb, Yandex, Yelp ve Foursquare için işletmenizin o platformdaki kendi sayfasının bağlantısını kullanın; platformun ana sayfasını değil. Buaze bağlantıyı kaydederken alan adını kontrol eder; bağlantı platformun ana sayfasına ya da yorum içermeyen bir sayfaya gidiyorsa sizi uyarır.</p>

<h2>Kurallar: herkese aynı bağlantı</h2>
<p>Google, yalnız memnun olduğunu düşündüğünüz müşterilerden yorum istemeyi ve yorum karşılığında indirim, ikram ya da ödül vermeyi yasaklar. Bağlantıyı her müşteriye aynı şekilde sunun. Buaze yorumları düzenlemez, gizlemez, silmez ve yorum karşılığında ödül vermez. Ayrıntılar <a href="/tr/features/google-reviews">Google yorumları</a> sayfasında.</p>$bz$,
  '30 Kasım 2026',
  '3 dk okuma',
  'Buaze Ekibi',
  $bz$Buaze ürün ekibi$bz$,
  '/images/site/qr-telefon.jpg',
  ARRAY['Google yorumları', 'yorum linki', 'rehber'],
  true,
  'bz-guide-review-link',
  now() - interval '2 minutes',
  now()
),

-- 3 · Google review link (EN)
(
  'bzpost_review_link_en',
  'how-to-get-a-google-review-link',
  'en',
  $bz$How to Get Your Google Review Link: Step-by-Step Guide$bz$,
  $bz$How to get a Google review link: from your Business Profile, with a Place ID or by searching your business name in Buaze. Then test the link and share it.$bz$,
  $bz$<p>Even a happy customer who wants to write a review often gives up: finding your business on Maps, picking the right location and looking for the "Write a review" button takes several steps. A <strong>Google review link</strong> removes those steps; the customer taps the link and your review window opens straight away.</p>
<p>This guide covers three ways to get the link, how to test it and where to share it.</p>

<h2>What a Google review link is</h2>
<p>A Google review link takes the customer to your business's Google review window. It comes in two forms: the short link your Google Business Profile gives you (it usually starts with <code>g.page/r/</code>) and a long link built from your business's Place ID:</p>
<p><code>https://search.google.com/local/writereview?placeid=...</code></p>
<p>Both lead to the same place. What matters is that the link belongs to the right business and, if you have several locations, to the right location.</p>

<h2>Method 1: From your Google Business Profile</h2>
<p>If you own or manage the business profile, this is the easiest way:</p>
<ol>
<li>Sign in with the Google account that manages the profile.</li>
<li>Search for your business name on Google, or open your profile in the Google Maps app.</li>
<li>Copy the link from the "Ask for reviews" option among the management tools.</li>
</ol>
<p>Google renames its menus from time to time; if you cannot find the option, look for the section that mentions reviews on the profile management screen.</p>

<h2>Method 2: Build the link with a Place ID</h2>
<p>If you do not own the profile, or prefer to build the link yourself, use the Place ID:</p>
<ol>
<li>Find your business in Google's Place ID Finder tool.</li>
<li>Copy the ID, which usually starts with <code>ChIJ</code>.</li>
<li>Add it to the end of this address: <code>https://search.google.com/local/writereview?placeid=</code></li>
</ol>
<p>Several listings can share a name; check the address to make sure you picked the right location.</p>

<h2>Method 3: Search your business name in Buaze</h2>
<p>In Buaze, open the Google reviews section of the Reviews page, or Google on the platform links page, type your business name and pick your business from the list. Buaze has Google confirm the listing you picked, creates the review link and adds it to your QR flow. You do not need to sign in with your Google account for this.</p>
<p>On the same screen you see your Google rating, your review count, a few of your latest reviews and a six-point checklist that shows what your profile is missing.</p>

<h2>Test the link</h2>
<p>Before sharing the link, open it in a private browser window and on your phone. The review window should open with your business's name. If you have several locations, test each location's link separately.</p>
<p>Buaze checks your saved links automatically every day; a link that stops working is marked in the panel.</p>

<h2>Where to share the link</h2>
<p>Put the link where customers see it while the visit is still fresh:</p>
<ul>
<li>The QR code on the table or at the till,</li>
<li>The receipt and the bill folder,</li>
<li>The card in delivery bags,</li>
<li>Your e-mail signature, your website and your social media accounts.</li>
</ul>
<p>In Buaze, the QR flow works like this: the customer scans the QR code and rates the visit; at or above the threshold you set, your Google review page opens; below it, the customer can first write private feedback to you, and the public review link stays on the same screen.</p>

<h2>Review links for other platforms</h2>
<p>For Yemeksepeti, Getir, Uber Eats Trendyol Go, Tripadvisor, Booking, Airbnb, Yandex, Yelp and Foursquare, use the link to your business's own page on that platform, not the platform's home page. Buaze checks the domain when you save a link, and warns you if the link points to the platform's home page or to a page without reviews.</p>

<h2>The rule: the same link for everyone</h2>
<p>Google does not allow asking only the customers you think are happy for reviews, or giving discounts, free items or rewards in return for reviews. Offer the link to every customer in the same way. Buaze does not edit, hide or delete reviews, and gives no rewards for reviews. More on the <a href="/en/features/google-reviews">Google reviews</a> page.</p>$bz$,
  'November 30, 2026',
  '3 min read',
  'Buaze Team',
  $bz$Buaze product team$bz$,
  '/images/site/qr-telefon.jpg',
  ARRAY['Google reviews', 'review link', 'guide'],
  true,
  'bz-guide-review-link',
  now() - interval '2 minutes',
  now()
)

ON CONFLICT ("slug", "locale") DO NOTHING;
