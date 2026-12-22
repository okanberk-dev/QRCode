import type { SiteImageName } from '@/components/marketing/ritim/media';

/**
 * The four steps of the QR review flow, in the order they happen. Read by the
 * homepage section (HomeHowItWorks) and /llms-full.txt.
 */
export const HOW_IT_WORKS: Record<'tr' | 'en', { title: string; lead: string; items: { title: string; body: string; photo: SiteImageName; focus?: string }[] }> = {
  tr: {
    title: 'QR kodla yorum toplama nasıl işler?',
    lead: 'Teknik bilgi gerekmez. Kodu panelden oluşturur, masaya koyarsınız; gerisi dört adımdır.',
    items: [
      {
        title: 'QR kodunuzu yerleştirin',
        body: 'Panelden QR kod oluşturun, isterseniz masa ya da oda etiketi ekleyin. Baskı kiti masa kartı, çıkartma ve adisyon kartını hazır verir.',
        photo: 'adisyon-kabi',
      },
      {
        title: 'Müşteri puan verir',
        body: 'Belirlediğiniz eşikte ve üzerinde (varsayılan 5 yıldız) seçtiğiniz platformun yorum sayfası açılır. Eşiğin altında müşteri önce size yazabilir; herkese açık yorum bağlantısı aynı ekranda durur.',
        photo: 'masa-karti-kafe-dikey',
        focus: '50% 88%',
      },
      {
        title: 'Düşük puanda haberiniz olur',
        body: '1–3 yıldızlık her yeni geri bildirimde e-posta alırsınız; isterseniz telefonunuza da bildirim düşer. Geri bildirim gelen haftalarda her pazartesi bir özet alırsınız.',
        photo: 'bildirim-telefon',
      },
      {
        title: 'Yanıtlar, takip edersiniz',
        body: 'Özel geri bildirimler tek kutuda toplanır. 1–3 yıldız veren müşteri e-posta bıraktıysa yanıtınızı yazar ya da Pulse AI’dan taslak ister, e-postayla gönderirsiniz.',
        photo: 'yorum-telefon',
      },
    ],
  },
  en: {
    title: 'How does collecting reviews with a QR code work?',
    lead: 'No technical skills needed. You create the code in the panel and put it on the table; the rest is four steps.',
    items: [
      {
        title: 'Place your QR code',
        body: 'Create a QR code in the panel, with a table or room label if you like. The print kit gives you table cards, stickers and check cards ready to print.',
        photo: 'adisyon-kabi',
      },
      {
        title: 'The customer rates you',
        body: 'At or above the threshold you set (5 stars by default), your chosen platform’s review page opens. Below it, the customer can write to you first; the public review link stays on the same screen.',
        photo: 'masa-karti-kafe-dikey',
        focus: '50% 88%',
      },
      {
        title: 'You hear about low ratings',
        body: 'You get an e-mail for every new piece of 1–3 star feedback, and a phone notification if you turn it on. In weeks with feedback, a summary arrives every Monday.',
        photo: 'bildirim-telefon',
      },
      {
        title: 'You reply and follow up',
        body: 'Private feedback collects in one inbox. If a customer who gave 1–3 stars left an e-mail address, you write a reply, or ask Pulse AI for a draft, and send it by e-mail.',
        photo: 'yorum-telefon',
      },
    ],
  },
};
