import type { BlogFigureKey } from '@/lib/blog-figures';

/**
 * What each product scene shows, in both languages. Blog posts print it as
 * the figure caption ("ŞEKİL n · title. body"); marketing pages put the same
 * text next to the scene. Every sentence describes how Buaze works today
 * (CLAUDE.md §51): sample data is labelled, no outcome promises.
 */
export type SceneLang = 'tr' | 'en';

export interface SceneText {
  title: string;
  body: string;
}

export const SCENE_COPY: Record<BlogFigureKey, Record<SceneLang, SceneText>> = {
  'qr-flow': {
    tr: {
      title: 'QR ile puan',
      body: 'Müşteri QR kodu okutur ve puan verir. Belirlediğiniz eşikte (varsayılan 5★) seçtiğiniz platformun yorum sayfası açılır; daha düşük puanda müşteri önce size yazabilir ve herkese açık yorum bağlantısı aynı ekranda kalır.',
    },
    en: {
      title: 'Rating by QR',
      body: 'The customer scans the QR code and gives a rating. At your threshold (5★ by default) the review page of the platform you chose opens; below it the customer can write to you first, and the public review link stays on the same screen.',
    },
  },
  'reply-inbox': {
    tr: {
      title: 'Yanıt kutusu',
      body: "Düşük puanlı geri bildirimi açın, isterseniz Pulse AI'dan taslak isteyin, düzenleyip müşteriye e-postayla gönderin. Taslak siz göndermeden hiçbir yere gitmez.",
    },
    en: {
      title: 'Reply inbox',
      body: 'Open a low-rated piece of feedback, ask Pulse AI for a draft if you like, edit it and email it to the customer. The draft goes nowhere until you send it.',
    },
  },
  'google-profile': {
    tr: {
      title: 'Google profili',
      body: 'İşletmenizin adını yazıp seçtiğinizde puanınız, yorum sayınız ve 6 maddelik profil kontrol listesi görünür; Google yorum bağlantınız da hazırlanır.',
    },
    en: {
      title: 'Google profile',
      body: 'Type and pick your business name to see your rating, review count and a six-item profile checklist; your Google review link is prepared as well.',
    },
  },
  'platform-links': {
    tr: {
      title: 'Platform bağlantıları',
      body: 'Google, Yemeksepeti, Getir, Uber Eats Trendyol Go, Tripadvisor ve 5 platform daha. Kayıtlı yorum linkleriniz her gün kontrol edilir; ana sayfaya giden ya da açılmayan bir link olduğunda panel size söyler.',
    },
    en: {
      title: 'Platform links',
      body: 'Google, Yemeksepeti, Getir, Uber Eats Trendyol Go, Tripadvisor and 5 more platforms. Your saved review links are checked every day; the panel tells you when one points to a home page or stops opening.',
    },
  },
  'loyalty-card': {
    tr: {
      title: 'Sadakat kartı',
      body: 'Kasada müşterinin kartını kendi telefonunuzun kamerasıyla okutursunuz; damga, müşterinin telefonundaki karta anında düşer. Kart yalnız ziyaret içindir, yorumla bağlantısı yoktur.',
    },
    en: {
      title: 'Loyalty card',
      body: "At the till you scan the customer's card with your own phone camera; the stamp lands on the card on their phone at once. The card is for visits only and has nothing to do with reviews.",
    },
  },
  'qr-menu': {
    tr: {
      title: 'QR menü',
      body: 'Müşteri kategoriler arasında gezinir, alerjenleri her üründe görür. Servis görünümünde tek dokunuşla “Tükendi” işaretlediğiniz ürün menüde hemen öyle görünür.',
    },
    en: {
      title: 'QR menu',
      body: 'Guests move between categories and see allergens on every item. Mark an item sold out with one tap in the service view and the menu shows it at once.',
    },
  },
  'menu-analytics': {
    tr: {
      title: 'Menü analitiği',
      body: 'Hangi ürünün çok görüntülenip az açıldığını görürsünüz; fotoğrafını ya da açıklamasını buna göre yenilersiniz. Rakamlar örnektir.',
    },
    en: {
      title: 'Menu analytics',
      body: 'See which items get many views but few opens, then refresh their photo or description. The numbers are an example.',
    },
  },
  survey: {
    tr: {
      title: 'Anket',
      body: 'Her soru kendi ekranında; yıldız, 0–10 tavsiye, çoktan seçmeli ve metin soruları telefonda rahatça yanıtlanır.',
    },
    en: {
      title: 'Survey',
      body: 'One question per screen; star, 0–10 recommend, multiple-choice and text questions are easy to answer on a phone.',
    },
  },
  'recommend-score': {
    tr: {
      title: 'Tavsiye skoru',
      body: '9–10 verenlerin oranından 0–6 verenlerin oranı çıkarılır. Grafikteki 50 yanıt örnek veridir.',
    },
    en: {
      title: 'Recommend score',
      body: 'The share of 9–10 answers minus the share of 0–6 answers. The 50 answers in the chart are sample data.',
    },
  },
  audit: {
    tr: {
      title: 'Denetim Merkezi',
      body: 'Ekibiniz kontrol listesini giriş yapmadan, paylaştığınız bağlantıdan telefonda doldurur: evet/hayır, seçim, fotoğraf ve ölçek soruları. Gönderince puan hesaplanır ve sonuç panelinize düşer.',
    },
    en: {
      title: 'Audit Center',
      body: 'Your team fills in the checklist on a phone from a link you share, without signing in: yes/no, choice, photo and scale questions. On submit the score is calculated and the result lands in your panel.',
    },
  },
  'rating-analytics': {
    tr: {
      title: 'Puan analitiği',
      body: 'Her gün kaç puan geldiğini, bunların kaçının yorum sayfasına yönlendirme, kaçının size özel geri bildirim olduğunu görürsünüz. Memnuniyet farkı, 5 yıldız verenlerin oranından 1–3 yıldız verenlerin oranının çıkarılmasıyla bulunur. Rakamlar örnektir.',
    },
    en: {
      title: 'Rating analytics',
      body: 'You see how many ratings arrive each day, and how many of them sent the customer to a review page or came to you as private feedback. Happy vs unhappy is the share of 5-star ratings minus the share of 1–3-star ratings. The numbers are sample data.',
    },
  },
  'branch-report': {
    tr: {
      title: 'Şube raporu',
      body: 'Şubelerinizi son 7, 30 ya da 90 gün için yan yana görürsünüz: yorum sayısı, puan ve değişimi, yanıt oranı ve bozuk bağlantılar. Raporu yazdırabilir ya da PDF olarak kaydedebilirsiniz. Rakamlar örnektir.',
    },
    en: {
      title: 'Location report',
      body: 'You see your locations side by side for the last 7, 30 or 90 days: review count, rating and its change, reply rate and broken links. You can print the report or save it as a PDF. The numbers are sample data.',
    },
  },
  'qr-report': {
    tr: {
      title: 'Hangi QR çalışıyor?',
      body: 'Her QR etiketi için okutma, puan, puan verme oranı ve ortalama puanı yan yana görürsünüz. Hiç okutulmayan ya da çok okutulduğu hâlde az puan alan QR için panel ne yapabileceğinizi yazar. Rakamlar örnektir.',
    },
    en: {
      title: 'Which QR works?',
      body: 'For each QR label you see scans, ratings, rating rate and average rating side by side. When a QR is never scanned, or scanned often but rarely rated, the panel tells you what to try. The numbers are sample data.',
    },
  },
  'phone-alert': {
    tr: {
      title: 'Telefon bildirimi',
      body: '1–3 yıldızlık bir geri bildirim geldiğinde telefonunuza bildirim düşer; kilit ekranında müşteri adı yazmaz. Bildirime dokununca yorum panelde açılır, yanıtı oradan yazarsınız. Bildirimi her cihazda ayrı açarsınız.',
    },
    en: {
      title: 'Phone notification',
      body: 'When 1–3 star feedback arrives, a notification lands on your phone; the lock screen shows no customer name. Tap it to open the review in your panel and reply there. You turn notifications on separately on each device.',
    },
  },
  'staff-hours': {
    tr: {
      title: 'Giriş, çıkış ve gün çizelgesi',
      body: 'Personel kapıdaki kodu okutup “Giriş yap” düğmesine dokunur; saat, telefonundaki mesai kartına basılır. Siz de gün çizelgesinde satırının dolduğunu görürsünüz: planlanan saat soluk, gerçek çalışma dolu, gecikme kırmızı çizgili görünür. Adlar ve saatler örnektir.',
    },
    en: {
      title: 'Check-in, check-out and the day line',
      body: 'A staff member scans the code at the door and taps “Check in”; the time is stamped on the time card on their phone. On your day line their row fills as they work: planned hours are pale, real hours solid and a late start is hatched in red. Names and times are sample data.',
    },
  },
  'staff-panel': {
    tr: {
      title: 'Personel paneli ve izin isteği',
      body: 'Çalışan kendi telefonunda vardiyasını görür ve izin ister. İstek sizin “Bugün” sekmenizde bekler; onayladığınız anda onun planında “İzinli” yazar. Kimin panelini kullandığı, kime davet gittiği personel listesinde görünür. Adlar ve saatler örnektir.',
    },
    en: {
      title: 'The staff panel and a leave request',
      body: 'An employee sees their shifts on their own phone and asks for leave. The request waits on your “Today” tab; once you approve it, their plan says “On leave”. The staff list shows who uses their panel and who has been invited. Names and times are sample data.',
    },
  },
};
