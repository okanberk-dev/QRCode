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
