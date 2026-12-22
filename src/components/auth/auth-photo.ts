import { siteImage } from '@/components/marketing/ritim/media';
import type { AuthPhoto } from './auth-ui';

/** The picture of the password and e-mail verification pages. */
export function authPhoto(locale: string): AuthPhoto {
  const isTr = locale !== 'en';
  const image = siteImage('masa-karti-kafe-dikey', isTr ? 'tr' : 'en');
  return {
    src: image.src,
    alt: image.alt,
    title: isTr ? 'Müşteriniz masadan puan verir' : 'Your customer rates you from the table',
    text: isTr
      ? 'Buaze geri bildirimi panele taşır, yorum sayfanıza giden yolu kısaltır.'
      : 'Buaze brings the feedback into your panel and shortens the way to your review page.',
  };
}

/** The picture next to the customer sign-in, on /auth/login and on /hesap. */
export function customerAuthPhoto(locale: string): AuthPhoto {
  const isTr = locale !== 'en';
  const image = siteImage('sadakat-karti', isTr ? 'tr' : 'en');
  return {
    src: image.src,
    alt: image.alt,
    title: isTr ? 'Sadakat kartlarınız tek yerde' : 'All your loyalty cards in one place',
    text: isTr
      ? 'Kartınızı kasada okutun, damganız telefonunuzdaki karta işlensin. Uygulama indirmeniz gerekmez.'
      : 'Show your card at the till and the stamp lands on the card on your phone. No app to install.',
  };
}
