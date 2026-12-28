/**
 * Glossary of review management, QR feedback and staff hours terms
 * (/{locale}/glossary).
 *
 * One list feeds the visible page, its DefinedTermSet JSON-LD and
 * /llms-full.txt. Rules:
 * - A definition stands on its own: it says what the thing is in the first
 *   sentence and still makes sense when it is quoted without the page.
 * - Terms that are also metrics in the panel (satisfaction gap, reply time,
 *   rating rate) match `src/lib/feedback-metrics.ts` and
 *   `src/lib/qr-performance.ts`.
 * - No product claims beyond what the code does (CLAUDE.md §51).
 */
export type GlossaryLocale = 'tr' | 'en';

export interface GlossaryTermCopy {
  term: string;
  /** Plain text, two or three sentences. */
  definition: string;
}

export interface GlossaryTerm {
  /** Anchor on the page, the same in both languages. */
  id: string;
  tr: GlossaryTermCopy;
  en: GlossaryTermCopy;
  /** Page that goes further, path under /{locale}. */
  link?: { path: string | { tr: string; en: string }; tr: string; en: string };
}

export interface GlossaryGroup {
  id: string;
  tr: string;
  en: string;
  terms: readonly GlossaryTerm[];
}

export const GLOSSARY: readonly GlossaryGroup[] = [
  {
    id: 'reviews',
    tr: 'Yorumlar ve itibar',
    en: 'Reviews and reputation',
    terms: [
      {
        id: 'review-management',
        tr: {
          term: 'Yorum yönetimi',
          definition:
            'Müşterilerin yazdığı yorumları ve verdiği puanları toplama, okuma, yanıtlama ve işletmede düzeltmeye çevirme işidir. Google gibi sitelerdeki herkese açık yorumları da, müşterinin yalnız işletmeye yazdığı özel geri bildirimi de kapsar.',
        },
        en: {
          term: 'Review management',
          definition:
            'Collecting, reading and answering customer reviews and ratings, and turning them into changes in the business. It covers public reviews on sites such as Google as well as private feedback a customer writes only to the business.',
        },
        link: { path: '/features/review-management', tr: 'Buaze’de yorum yönetimi', en: 'Review management in Buaze' },
      },
      {
        id: 'online-reputation',
        tr: {
          term: 'Online itibar yönetimi',
          definition:
            'Bir işletmenin arama sonuçlarında, haritalarda ve yorum sitelerinde nasıl göründüğünü izleme ve iyileştirme çalışmasıdır. Yorum sayısı, ortalama puan, yorumlara verilen yanıtlar ve profildeki bilgilerin doğruluğu bu görünümün parçalarıdır.',
        },
        en: {
          term: 'Online reputation management',
          definition:
            'Watching and improving how a business appears in search results, on maps and on review sites. The number of reviews, the average rating, the replies to reviews and the accuracy of the profile are all part of it.',
        },
      },
      {
        id: 'private-feedback',
        tr: {
          term: 'Özel geri bildirim',
          definition:
            'Müşterinin yalnız işletmeye yazdığı, internette yayımlanmayan yorumdur. İşletme sorunu ilk ağızdan öğrenir ve müşteri e-posta adresini bıraktıysa ona yanıt yazabilir. Herkese açık yorumun yerine geçmez; müşteri isterse ikisini de yazar.',
        },
        en: {
          term: 'Private feedback',
          definition:
            'A comment the customer writes only to the business and that is not published online. The business hears about the problem first-hand and can answer when the customer left an e-mail address. It does not replace a public review; a customer can write both.',
        },
      },
      {
        id: 'review-gating',
        tr: {
          term: 'Yorum filtreleme (review gating)',
          definition:
            'Yalnız memnun müşterileri herkese açık yoruma yönlendirip memnun olmayanları bundan uzak tutma uygulamasıdır. Google, olumlu yorumların seçilerek istenmesine ve olumsuz yorumların engellenmesine izin vermez; herkese açık yorum bağlantısı her müşterinin önünde durmalıdır.',
        },
        en: {
          term: 'Review gating',
          definition:
            'Sending only happy customers to public review pages and keeping unhappy ones away from them. Google does not allow businesses to ask selectively for positive reviews or to discourage negative ones; the public review link has to be there for every customer.',
        },
        link: { path: '/google-compliance', tr: 'Google’ın yorum kuralları', en: 'Google’s review rules' },
      },
      {
        id: 'incentivised-review',
        tr: {
          term: 'Teşvikli yorum',
          definition:
            'Karşılığında indirim, hediye, puan ya da para verilen yorumdur. Google ve diğer büyük platformlar buna izin vermez: yorum silinebilir, işletme profiline kısıtlama gelebilir. Yorum istemek serbesttir, karşılığında bir şey vermek değildir.',
        },
        en: {
          term: 'Incentivised review',
          definition:
            'A review given in return for a discount, a gift, points or money. Google and the other large platforms do not allow it: the review can be removed and the business profile restricted. Asking for a review is fine; giving something for it is not.',
        },
      },
      {
        id: 'fake-review',
        tr: {
          term: 'Sahte yorum',
          definition:
            'Gerçek bir deneyime dayanmayan yorumdur. İşletmenin kendine yazdığı ya da yazdırdığı övgü de, rakibe yazılan uydurma şikâyet de buna girer. Platform kurallarına aykırıdır ve fark edildiğinde silinir.',
        },
        en: {
          term: 'Fake review',
          definition:
            'A review that is not based on a real experience. Praise a business writes or buys for itself counts, and so does an invented complaint about a competitor. It breaks platform rules and is removed when it is found.',
        },
      },
      {
        id: 'ai-reply-draft',
        tr: {
          term: 'Yapay zekâ yanıt taslağı',
          definition:
            'Yazılımın müşteri yorumuna bakarak önerdiği yanıt metnidir. Göndermeden önce bir kişi okur, düzeltir ve onaylar; böylece yanıt yorumda gerçekten yazanlara ve işletmenin yapabileceklerine uyar.',
        },
        en: {
          term: 'AI reply draft',
          definition:
            'A reply that software suggests after reading the customer’s comment. A person reads, corrects and approves it before it is sent, so the reply matches what the customer actually wrote and what the business can do.',
        },
        link: { path: '/features/pulse-ai', tr: 'Pulse AI yanıt taslakları', en: 'Pulse AI reply drafts' },
      },
    ],
  },
  {
    id: 'qr',
    tr: 'QR kod ve puanlama',
    en: 'QR codes and ratings',
    terms: [
      {
        id: 'qr-feedback',
        tr: {
          term: 'QR kodla geri bildirim',
          definition:
            'Müşterinin masadaki, kasadaki ya da paketteki QR kodu telefon kamerasıyla okutup açılan sayfada puan ve yorum bırakmasıdır. Uygulama indirmek ya da üye olmak gerekmez.',
        },
        en: {
          term: 'QR feedback',
          definition:
            'Feedback a customer leaves by scanning a QR code on the table, at the counter or on a package with the phone camera and rating the visit on the page that opens. No app and no account are needed.',
        },
        link: { path: '/how-it-works', tr: 'QR kodla yorum toplama nasıl işler?', en: 'How QR feedback works' },
      },
      {
        id: 'static-qr-code',
        tr: {
          term: 'Statik QR kod',
          definition:
            'Gideceği adres doğrudan kodun içine yazılı olan QR koddur. Basıldıktan sonra hedefi değiştirilemez ve kaç kez okutulduğu görülmez. Kartvizit ya da Wi-Fi bilgisi gibi değişmeyen içerik için uygundur.',
        },
        en: {
          term: 'Static QR code',
          definition:
            'A QR code with the destination address written into the code itself. The destination cannot be changed after printing and the number of scans is unknown. It suits content that does not change, such as a business card or Wi-Fi details.',
        },
        link: { path: '/solutions/qr-generator', tr: 'Ücretsiz QR kod oluşturucu', en: 'Free QR code generator' },
      },
      {
        id: 'dynamic-qr-code',
        tr: {
          term: 'Dinamik QR kod',
          definition:
            'Önce sizin yönettiğiniz bir ara sayfaya giden QR koddur. Hedefi sonradan değiştirebilirsiniz, kodu yeniden basmanız gerekmez; kaç kez okutulduğu da bu ara sayfada sayılır.',
        },
        en: {
          term: 'Dynamic QR code',
          definition:
            'A QR code that first opens a page you control. You can change where it leads without printing a new code, and that page also counts how often the code is scanned.',
        },
        link: { path: '/features/qr-codes', tr: 'Paneldeki QR kodları', en: 'QR codes in the panel' },
      },
      {
        id: 'rating-threshold',
        tr: {
          term: 'Yönlendirme eşiği',
          definition:
            'Puan veren müşterinin önce hangi ekranı göreceğini belirleyen yıldız sayısıdır. Buaze’de 4 ya da 5 olarak ayarlanır: eşik ve üzerinde seçilen platformun yorum sayfası açılır, altında müşteri önce işletmeye yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur.',
        },
        en: {
          term: 'Rating threshold',
          definition:
            'The number of stars that decides which screen a customer sees first after rating. In Buaze it is 4 or 5: at or above it the review page of the chosen platform opens; below it the customer can write to the business first, with the public review link on the same screen.',
        },
        link: { path: '/help/redirect-threshold', tr: 'Eşik nasıl ayarlanır?', en: 'How to set the threshold' },
      },
      {
        id: 'rating-rate',
        tr: {
          term: 'Puan verme oranı',
          definition:
            'QR kodu okutanların yüzde kaçının puan verdiğini gösterir: puan sayısı okutma sayısına bölünür. Düşükse önce kartın yeri, sonra üzerindeki yazı gözden geçirilir.',
        },
        en: {
          term: 'Rating rate',
          definition:
            'The share of people who scan a QR code and go on to give a rating: ratings divided by scans. When it is low, look at where the card stands first and at the text on it second.',
        },
        link: { path: '/help/qr-point-report', tr: 'QR noktası raporu', en: 'The QR point report' },
      },
      {
        id: 'nfc-tag',
        tr: {
          term: 'NFC etiketi',
          definition:
            'Telefon yaklaştırılınca bir web adresini açan küçük çiptir; QR kodun dokunmalı karşılığıdır. Çıkartma, kart ya da anahtarlık olarak masaya ve kasaya konabilir.',
        },
        en: {
          term: 'NFC tag',
          definition:
            'A small chip that opens a web address when a phone is held close to it: the touch version of a QR code. It comes as a sticker, a card or a key fob for the table or the counter.',
        },
      },
    ],
  },
  {
    id: 'google',
    tr: 'Google ve yerel arama',
    en: 'Google and local search',
    terms: [
      {
        id: 'google-business-profile',
        tr: {
          term: 'Google İşletme Profili',
          definition:
            'Bir işletmenin Google Arama ve Haritalar’da görünen ücretsiz kaydıdır. Ad, adres, çalışma saatleri, fotoğraflar, yorumlar ve ortalama puan burada yer alır. Eski adı Google My Business’tır.',
        },
        en: {
          term: 'Google Business Profile',
          definition:
            'The free listing of a business on Google Search and Maps. It holds the name, address, opening hours, photos, reviews and the average rating. It used to be called Google My Business.',
        },
        link: { path: '/solutions/google-profile-check', tr: 'Ücretsiz profil analizi', en: 'Free profile check' },
      },
      {
        id: 'google-review-link',
        tr: {
          term: 'Google yorum bağlantısı',
          definition:
            'Açıldığında doğrudan işletmenin Google’daki “yorum yaz” penceresini gösteren adrestir. İşletmenin Place ID’siyle oluşturulur; QR koda, e-postaya ya da web sitesine konabilir.',
        },
        en: {
          term: 'Google review link',
          definition:
            'An address that opens the “write a review” window of a business on Google directly. It is built from the business’s Place ID and can go into a QR code, an e-mail or a website.',
        },
        link: { path: '/help/google-review-link', tr: 'Bağlantı nasıl eklenir?', en: 'How to add the link' },
      },
      {
        id: 'place-id',
        tr: {
          term: 'Place ID',
          definition:
            'Google’ın haritadaki her yere verdiği benzersiz kimliktir. Aynı adı taşıyan şubeleri birbirinden ayırır; yorum bağlantısı ve profil bilgileri bu kimlikle bulunur.',
        },
        en: {
          term: 'Place ID',
          definition:
            'The unique identifier Google gives to every place on the map. It tells branches with the same name apart; the review link and the profile details are found with it.',
        },
        link: {
          path: '/help/google-maps-link-vs-place-id',
          tr: 'Harita bağlantısı ve Place ID farkı',
          en: 'Maps link vs Place ID',
        },
      },
      {
        id: 'local-seo',
        tr: {
          term: 'Yerel SEO',
          definition:
            'Bir işletmenin “yakınımdaki kafe” gibi konuma bağlı aramalarda ve haritada görünmesi için yapılan çalışmadır. Google yerel sonuçları alaka düzeyi, mesafe ve bilinirliğe göre sıralar; yorum sayısı ve puan bilinirliğin parçasıdır.',
        },
        en: {
          term: 'Local SEO',
          definition:
            'The work that helps a business appear in location searches such as “café near me” and on the map. Google ranks local results by relevance, distance and prominence; review count and rating are part of prominence.',
        },
      },
    ],
  },
  {
    id: 'metrics',
    tr: 'Memnuniyet ölçüleri',
    en: 'Satisfaction metrics',
    terms: [
      {
        id: 'average-rating',
        tr: {
          term: 'Ortalama puan',
          definition:
            'Verilen yıldızların toplamının puan sayısına bölümüdür. Az sayıda puan varken tek bir yeni puan ortalamayı belirgin biçimde değiştirir; bu yüzden puan sayısıyla birlikte okunur.',
        },
        en: {
          term: 'Average rating',
          definition:
            'The sum of the stars divided by the number of ratings. While there are only a few ratings, a single new one moves the average noticeably, so read it together with the number of ratings.',
        },
      },
      {
        id: 'satisfaction-gap',
        tr: {
          term: 'Memnuniyet farkı',
          definition:
            'Memnun müşterilerin oranı ile memnun olmayanların oranı arasındaki farktır. Buaze’de 5 yıldız verenlerin yüzdesinden 1–3 yıldız verenlerin yüzdesi çıkarılır; 4 yıldız iki tarafa da sayılmaz. Sonuç −100 ile +100 arasındadır.',
        },
        en: {
          term: 'Satisfaction gap',
          definition:
            'The difference between the share of happy and unhappy customers. In Buaze it is the percentage of 5-star ratings minus the percentage of 1–3-star ratings; 4 stars count for neither side. The result is between −100 and +100.',
        },
        link: { path: '/features/analytics-reports', tr: 'Analitik ve raporlar', en: 'Analytics and reports' },
      },
      {
        id: 'nps',
        tr: {
          term: 'Tavsiye skoru (NPS)',
          definition:
            '“Bizi bir arkadaşınıza önerir misiniz?” sorusuna 0–10 arası verilen yanıtlardan hesaplanır: 9 ve 10 verenlerin yüzdesinden 0–6 verenlerin yüzdesi çıkarılır. Sonuç −100 ile +100 arasındadır.',
        },
        en: {
          term: 'Net Promoter Score (NPS)',
          definition:
            'A score from the 0–10 answers to “Would you recommend us to a friend?”: the percentage of 9s and 10s minus the percentage of 0–6 answers. The result is between −100 and +100.',
        },
        link: { path: '/features/surveys', tr: 'Anketler', en: 'Surveys' },
      },
      {
        id: 'csat',
        tr: {
          term: 'Müşteri memnuniyeti puanı (CSAT)',
          definition:
            'Belirli bir deneyimden hemen sonra sorulan “Ne kadar memnun kaldınız?” sorusunda olumlu yanıtların yüzdesidir. 5’li ölçekte genellikle 4 ve 5 verenler olumlu sayılır.',
        },
        en: {
          term: 'Customer satisfaction score (CSAT)',
          definition:
            'The percentage of positive answers to “How satisfied were you?”, asked right after a specific experience. On a five-point scale, 4 and 5 usually count as positive.',
        },
      },
      {
        id: 'reply-time',
        tr: {
          term: 'Yanıt süresi',
          definition:
            'Yorumun geldiği andan ilk yanıta kadar geçen süredir. Buaze ortalama yerine ortanca (medyan) değeri gösterir; böylece haftalar sonra yanıtlanan tek bir yorum sonucu bozmaz.',
        },
        en: {
          term: 'Reply time',
          definition:
            'The time between a review arriving and the first reply. Buaze shows the median instead of the average, so a single review answered weeks later does not distort the result.',
        },
      },
    ],
  },
  {
    id: 'operations',
    tr: 'Menü, sadakat ve denetim',
    en: 'Menu, loyalty and checks',
    terms: [
      {
        id: 'qr-menu',
        tr: {
          term: 'QR menü',
          definition:
            'Müşterinin masadaki QR kodu okutarak telefonunda açtığı dijital menüdür. Fiyat ve ürün değişiklikleri yeniden baskı gerektirmeden görünür; tükenen ürün o an işaretlenebilir.',
        },
        en: {
          term: 'QR menu',
          definition:
            'A digital menu the customer opens on a phone by scanning the QR code on the table. Price and item changes show up without reprinting, and a sold-out item can be marked at once.',
        },
        link: { path: '/features/menu', tr: 'QR menü oluşturma', en: 'Building a QR menu' },
      },
      {
        id: 'digital-loyalty-card',
        tr: {
          term: 'Dijital sadakat kartı',
          definition:
            'Kâğıt kartın yerini alan, müşterinin telefonunda açılan damga ya da puan kartıdır. Her ziyarette damga veya puan eklenir, yeterli sayıya ulaşınca ödül verilir. Yorum yazmanın karşılığı olarak kullanılmaz.',
        },
        en: {
          term: 'Digital loyalty card',
          definition:
            'A stamp or points card that replaces the paper one and opens on the customer’s phone. Each visit adds a stamp or points, and enough of them earn a reward. It is not used as a reward for writing reviews.',
        },
        link: { path: '/features/loyalty', tr: 'Sadakat kartı', en: 'Loyalty card' },
      },
      {
        id: 'audit-checklist',
        tr: {
          term: 'Denetim listesi',
          definition:
            'Açılış, temizlik ya da hijyen gibi işlerin madde madde kontrol edildiği listedir. Her maddeye evet–hayır, puan ya da fotoğrafla yanıt verilir; sonuç kaydedildiği için şubeler ve tarihler karşılaştırılabilir.',
        },
        en: {
          term: 'Audit checklist',
          definition:
            'A list for checking work such as opening, cleaning or hygiene item by item. Each item gets a yes or no, a score or a photo; because results are saved, branches and dates can be compared.',
        },
        link: { path: '/features/audit-center', tr: 'Denetim Merkezi', en: 'Audit center' },
      },
    ],
  },
  {
    id: 'staff',
    tr: 'Personel ve çalışma süresi',
    en: 'Staff and working time',
    terms: [
      {
        id: 'time-and-attendance',
        tr: {
          term: 'Personel devam kontrol (PDKS)',
          definition:
            'Çalışanların işe giriş ve çıkış saatlerini kaydeden düzendir; adı personel devam kontrol sisteminin kısaltmasıdır. Kart, parmak izi, QR kod ya da NFC etiketiyle yapılabilir. KVKK’ya göre parmak izi ve yüz gibi biyometrik veriler özel niteliktedir; aynı iş bunlar olmadan yapılabiliyorsa o yol seçilmelidir.',
        },
        en: {
          term: 'Time and attendance (PDKS)',
          definition:
            'A way of recording when employees arrive at work and leave; in Türkiye it is known by the abbreviation PDKS. It can use cards, fingerprints, QR codes or NFC tags. Under Turkish data protection law, fingerprints and faces are sensitive biometric data, so a method that works without them should be preferred.',
        },
        link: { path: '/features/attendance', tr: 'QR kodla mesai takibi', en: 'Staff hours with a QR code' },
      },
      {
        id: 'timesheet',
        tr: {
          term: 'Puantaj',
          definition:
            'Her çalışanın bir dönemde hangi gün kaç saat çalıştığını, hangi günler izinli ya da raporlu olduğunu gösteren çizelgedir. Bordro bu çizelgeye bakılarak hazırlanır. Giriş çıkış kaydı puantajın kaynağıdır; ücret ve fazla çalışma hesabı ayrı bir iştir.',
        },
        en: {
          term: 'Timesheet',
          definition:
            'A table that shows how many hours each employee worked on each day of a period, and which days were days off or sick leave. Payroll is prepared from it. Records of arrivals and departures feed the timesheet; working out pay and overtime is a separate job.',
        },
        link: { path: '/help/staff-hours-report', tr: 'Mesai raporu nasıl okunur?', en: 'How to read the staff hours report' },
      },
      {
        id: 'shift-schedule',
        tr: {
          term: 'Vardiya çizelgesi',
          definition:
            'Hangi çalışanın hangi gün, hangi saatler arasında çalışacağını gösteren haftalık ya da aylık plandır. Geç kalma ve eksik gün bu plana göre anlaşılır. Çizelge duvara asılabilir, mesajla gönderilebilir ya da her çalışanın kendi telefonunda açılabilir.',
        },
        en: {
          term: 'Shift schedule',
          definition:
            'A weekly or monthly plan, also called a rota, that shows who works on which day and between which hours. Late arrivals and missed days are read against it. It can hang on the wall, go out as a message or open on each employee’s own phone.',
        },
        link: { path: '/help/staff-shift-plan', tr: 'Vardiya planı nasıl yapılır?', en: 'How to plan shifts' },
      },
    ],
  },
  {
    id: 'data',
    tr: 'Kişisel veriler ve izinler',
    en: 'Personal data and consent',
    terms: [
      {
        id: 'kvkk',
        tr: {
          term: 'KVKK',
          definition:
            '6698 sayılı Kişisel Verilerin Korunması Kanunu’nun kısaltmasıdır. Müşteriden ad, e-posta ya da telefon alan işletme, bunları hangi amaçla kullandığını bir aydınlatma metniyle açıklamak zorundadır.',
        },
        en: {
          term: 'KVKK',
          definition:
            'Türkiye’s personal data protection law, no. 6698. A business that collects a customer’s name, e-mail or phone number has to explain in a privacy notice what it uses them for.',
        },
        link: { path: '/help/kvkk-consent-data', tr: 'Formlarda KVKK', en: 'KVKK in the forms' },
      },
      {
        id: 'marketing-consent',
        tr: {
          term: 'Ticari ileti onayı',
          definition:
            'Müşteriye e-posta, SMS ya da aramayla kampanya duyurmadan önce alınması gereken izindir. Türkiye’de 6563 sayılı Kanun kapsamındadır ve onaylar İleti Yönetim Sistemi’ne (İYS) kaydedilir. Onay kutusu boş gelir, müşteri kendisi işaretler.',
        },
        en: {
          term: 'Marketing consent',
          definition:
            'The permission a business needs before it announces offers by e-mail, SMS or phone. In Türkiye it falls under law no. 6563 and consents are recorded in the national message management system (İYS). The box starts empty and the customer ticks it.',
        },
      },
    ],
  },
];

export const GLOSSARY_TERM_COUNT = GLOSSARY.reduce((n, group) => n + group.terms.length, 0);

export function glossaryLinkPath(link: NonNullable<GlossaryTerm['link']>, locale: GlossaryLocale): string {
  return typeof link.path === 'string' ? link.path : link.path[locale];
}
