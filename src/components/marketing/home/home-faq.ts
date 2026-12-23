/**
 * Homepage FAQ — one array feeds both the visible accordion (HomeFaq) and the
 * FAQPage JSON-LD in src/app/[locale]/page.tsx, so structured data always
 * matches what is on the page (spec D12).
 *
 * Every answer is true for the product today (spec D1/D2/D8): the review
 * flow is described with the owner's threshold, compliance is described as
 * behaviour (never "uyumlu/certified"), prices are not printed here (they
 * live in the plan table), and the AI provider is named where data is
 * discussed.
 */

import { DATA_COPY } from '@/lib/legal/subprocessors';

export interface HomeFaqItem {
  q: string;
  a: string;
}

/**
 * "Buaze nedir?" — the visible definition near the top of the homepage
 * (HomeDefinition) and the first question of the FAQPage JSON-LD.
 */
export const HOME_DEFINITION: Record<'tr' | 'en', HomeFaqItem & { more: string }> = {
  tr: {
    q: 'Buaze nedir?',
    a: 'Buaze, işletmelerin QR kodla müşteri geri bildirimi ve Google yorumu toplamasını sağlayan bir yazılımdır. Müşteri masadaki ya da kasadaki kodu okutup puan verir; işletme bütün geri bildirimleri, uyarıları ve 10 yorum platformundaki bağlantılarını tek panelden yönetir.',
    more: 'Restoran, kafe, otel, klinik, kuaför ve mağazalar kullanabilir. QR kod akışı, geri bildirim kutusu, uyarılar ve analitik ücretsiz Genel pakettedir; dijital menü, Pulse AI yanıt taslakları, anket ve sadakat kartı gibi modüller tek tek eklenir. Kapıdaki QR kodla personel giriş çıkışını tutan mesai takibi, ücretli her üyeliğe dahildir. Buaze yorum silmez, gizlemez ve yorum karşılığında ödül sunmaz.',
  },
  en: {
    q: 'What is Buaze?',
    a: 'Buaze is software that lets businesses collect customer feedback and Google reviews with QR codes. The customer scans the code on the table or at the counter and gives a rating; the business handles all feedback, alerts and its links on 10 review platforms from one panel.',
    more: 'Restaurants, cafés, hotels, clinics, salons and shops can use it. The QR flow, the feedback inbox, alerts and analytics are in the free General plan; modules such as the digital menu, Pulse AI reply drafts, surveys and the loyalty card are added one by one. Staff hours, where the team checks in and out with a QR code at the door, come with every paid membership. Buaze does not delete or hide reviews and offers no reward for them.',
  },
};

export const HOME_FAQ: Record<'tr' | 'en', readonly HomeFaqItem[]> = {
  tr: [
    {
      q: 'QR kodu okutan müşteri uygulama indirir mi, üye olur mu?',
      a: 'Hayır. Müşteri QR kodu telefonunun kamerasıyla okutur, puan ekranı tarayıcıda açılır; uygulama indirmez, üye olmaz. Eşiğin altındaki puanda ad ve e-posta alanları isteğe bağlıdır. E-posta bırakırsa yanıtınızı yalnız o adresten alır.',
    },
    {
      q: "Buaze, Google'ın yorum kurallarına göre nasıl çalışır?",
      a: 'Buaze yorum silmez, gizlemez veya değiştirmez; sahte yorum yazmaz ve yorum karşılığında indirim, hediye ya da ödül sunmaz. Herkese açık yorum bağlantısı her puanda gösterilir: eşik ve üzerindeki puanlarda yorum sayfası açılır, eşiğin altında ise bağlantı özel geri bildirim formuyla aynı ekranda yer alır. Eşiği 4 ya da 5 yıldız olarak siz belirlersiniz.',
    },
    {
      q: 'Buaze’yi nasıl kurarım?',
      a: 'Hesabınızı açıp işletmenizi ekleyin. Google işletme profilinizi adıyla aratıp seçtiğinizde Buaze, Google yorum bağlantınızı oluşturur; isterseniz diğer platformların bağlantılarını da eklersiniz. Ardından QR kodunuzu PNG olarak indirir ya da panelin baskı kitiyle masa kartı, çıkartma veya adisyon kartı olarak yazdırır, masaya, adisyona veya pakete yerleştirirsiniz. Düşük puan geldiğinde e-posta alırsınız; isterseniz telefonunuza da bildirim düşer. Teknik bilgi gerekmez.',
    },
    {
      q: 'Pulse AI yanıtları kendiliğinden gönderir mi?',
      a: `Hayır. Pulse AI yalnızca 2–4 cümlelik bir yanıt taslağı hazırlar; sıcak, resmi veya özür dileyen tonu seçersiniz, taslak Türkçe ya da İngilizce olur. Taslağı düzenler, gönderip göndermeyeceğinize siz karar verirsiniz. Taslağı hazırlamak için ${DATA_COPY.aiSent.tr}.`,
    },
    {
      q: 'Sadakat kartı yorumlarla bağlantılı mı?',
      a: 'Hayır. Sadakat kartı yalnız ziyaret ve alışverişle dolar; yorum ya da puan karşılığında damga, indirim veya ödül verilmez. Müşteri kasadaki QR ya da NFC etiketiyle uygulama indirmeden katılır, personel kartını telefonla okutup damga ekler. Şubelerinizi ana işletmenin kartına bağlarsanız tek kart hepsinde geçerli olur.',
    },
    {
      q: 'Buaze ücretli mi, deneme süresi var mı?',
      a: '14 gün ücretsiz deneyebilirsiniz; kayıt sırasında kredi kartı istenmez; deneme süresince Pulse AI, AI analitik, dijital menü, anketler, sadakat kartı ve mesai takibi de açıktır. Deneme bitince hesabınız ücretsiz Genel pakette devam eder (işletmeleriniz açık kalır; Google yönlendirmesi, geri bildirim kutusu, uyarılar ve analitik); menü, Pulse AI, sadakat kartı gibi modülleri tek tek aylık ücretle eklersiniz; mesai takibi ücretli her üyeliğe dahildir. Genel bir işletmeyi kapsar; yeni işletme eklemek aylık ücretlidir; dönem ortasında modülleri ya da işletme sayısını değiştirirseniz kalan günlerinizin değeri yeni döneme aktarılır. Kartla ödeme Türk lirası olarak alınır, otomatik çekim yoktur; her ödeme bir ay ya da bir yıl açar. Güncel fiyatlar fiyatlandırma sayfasındadır.',
    },
  ],
  en: [
    {
      q: 'Does the customer have to install an app or sign up?',
      a: 'No. The customer scans the QR code with the phone camera and the rating screen opens in the browser; there is no app and no account. Below your threshold, the name and e-mail fields are optional. If they leave an e-mail address, your reply reaches them only there.',
    },
    {
      q: "How does Buaze work with Google's review rules?",
      a: 'Buaze does not delete, hide or edit reviews, does not write fake reviews and offers no discount, gift or reward in exchange for a review. The public review link is shown at every rating: at or above your threshold the review page opens, and below it the link appears on the same screen as the private feedback form. You set the threshold at 4 or 5 stars.',
    },
    {
      q: 'How do I set it up?',
      a: 'Create an account and add your business. Search for your Google Business Profile by name and select it, and Buaze builds your Google review link; you can add the links of other platforms too. Then download your QR code as PNG or print it with the panel’s print kit as table cards, stickers or check presenter cards, and place it on tables, bills or packages. Low ratings send you an e-mail, and a phone notification if you turn it on. No technical skills are needed.',
    },
    {
      q: 'Does Pulse AI ever send a reply without me?',
      a: `No. Pulse AI only prepares a 2–4 sentence reply draft; you choose a warm, formal or apologetic tone, and the draft is written in Turkish or English. You edit it and decide whether to send it. To write the draft, ${DATA_COPY.aiSent.en}.`,
    },
    {
      q: 'Is the loyalty card linked to reviews?',
      a: 'No. The loyalty card fills with visits and purchases only; no stamp, discount or reward is given for a review or a rating. Customers join with the QR or an NFC tag at the counter without an app, and staff scan their card with a phone to add a stamp. Link your branches to the main business’s card and one card works at all of them.',
    },
    {
      q: 'How much does it cost, and is there a free trial?',
      a: 'You can try Buaze free for 14 days, with no credit card at sign-up; Pulse AI, AI analytics, the digital menu, surveys, the loyalty card and staff hours are switched on during the trial too. When the trial ends your account continues on the free General plan (your businesses stay open; Google links, the feedback inbox, alerts and analytics); you add modules such as the menu, Pulse AI and the loyalty card one by one for a monthly price; staff hours come with every paid membership. General includes one business; adding a new one has a monthly price; if you change your modules or the number of businesses in the middle of a period, the value of your remaining days moves to the new period. Card payments are taken in Turkish lira and nothing is charged automatically; each payment opens one month or one year. Current prices are on the pricing page.',
    },
  ],
};
