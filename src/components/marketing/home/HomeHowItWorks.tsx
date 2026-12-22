import { RtStickyFeature, type StickyItem } from '../ritim/interactive';
import { siteImage, type SiteImageName } from '../ritim/media';

/**
 * How it works — four steps in the order they happen, each with its own
 * picture: on wide screens one sticky picture cross-fades with the active
 * step, below 1024 px every step shows its picture under the text.
 * The review flow is told once, the D1 way (§51): at or above the owner's
 * threshold the chosen platform's review page opens; below it the customer
 * can write privately first, and the public link stays on the same screen.
 */
const COPY: Record<'tr' | 'en', { title: string; lead: string; items: { title: string; body: string; photo: SiteImageName; focus?: string }[] }> = {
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
        body: '1–3 yıldızlık her yeni geri bildirimde e-posta alırsınız; isterseniz telefonunuza da bildirim düşer. Her pazartesi haftalık özet gelir.',
        photo: 'bildirim-telefon',
      },
      {
        title: 'Yanıtlar, takip edersiniz',
        body: 'Özel geri bildirimler tek kutuda toplanır. Müşteri e-posta bıraktıysa yanıtınızı yazar ya da Pulse AI’dan taslak ister, e-postayla gönderirsiniz.',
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
        body: 'You get an e-mail for every new 1–3 star rating, and a phone notification if you turn it on. A weekly summary arrives every Monday.',
        photo: 'bildirim-telefon',
      },
      {
        title: 'You reply and follow up',
        body: 'Private feedback collects in one inbox. If the customer left an e-mail address, you write a reply, or ask Pulse AI for a draft, and send it by e-mail.',
        photo: 'yorum-telefon',
      },
    ],
  },
};

export default function HomeHowItWorks({ locale }: { locale: 'tr' | 'en' }) {
  const c = COPY[locale];
  const items: StickyItem[] = c.items.map(({ photo, ...item }) => {
    const image = siteImage(photo, locale);
    return { ...item, img: image.src, alt: image.alt };
  });
  return (
    <section id="nasil-calisir" className="rt-section" aria-labelledby="how-title">
      <div className="rt-container">
        <RtStickyFeature
          head={
            <>
              <h2 id="how-title" className="rt-t-h1">
                {c.title}
              </h2>
              <p className="rt-t-lead">{c.lead}</p>
            </>
          }
          items={items}
        />
      </div>
    </section>
  );
}
