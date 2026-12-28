import { getImageProps } from 'next/image';
import Link from 'next/link';
import { RtCapture } from '../ritim/interactive';
import { siteImage } from '../ritim/media';
import { trialFactsLine } from '@/lib/company-constants';

/**
 * Homepage hero (CLAUDE.md §62): the product in its real place — the QR
 * rating card on a restaurant table and the rating screen on a phone. The
 * copy sits on the dark half of the picture; phones get their own portrait
 * version with the objects under the text (art direction via <picture>).
 * The H1 keeps the keyword-led title (§35.11). Server component; the only
 * client part is the e-mail capture.
 */
const COPY = {
  tr: {
    title: 'Google yorumlarınızı QR kodla toplayın',
    subtitle:
      'Müşteriniz masadaki kartı okutur, puanını verir. Her müşteri herkese açık yorum bağlantınızı görür; belirlediğiniz eşiğin altında önce size özel geri bildirim yazabilir.',
    label: 'E-posta adresi',
    placeholder: 'E-posta adresiniz',
    button: 'Ücretsiz deneyin',
    noteLink: 'KVKK aydınlatma metni',
    more: 'Müşteri ekranını şimdi deneyin',
  },
  en: {
    title: 'Collect Google reviews with QR codes',
    subtitle:
      'Your customer scans the card on the table and gives a rating. Every customer sees your public review link; below the threshold you set, they can write to you privately first.',
    label: 'E-mail address',
    placeholder: 'Your e-mail',
    button: 'Start free trial',
    noteLink: 'Privacy notice',
    more: 'Try the customer screen now',
  },
} as const;

export default function HeroCinematic({ locale }: { locale: 'tr' | 'en' }) {
  const c = COPY[locale];
  const wide = siteImage('masa-karti-kafe', locale);
  const tall = siteImage('masa-karti-kafe-dikey', locale);
  const shared = { alt: wide.alt, sizes: '100vw', priority: true } as const;
  const desktop = getImageProps({ ...shared, src: wide.src, width: wide.width, height: wide.height }).props;
  const phone = getImageProps({ ...shared, src: tall.src, width: tall.width, height: tall.height }).props;
  return (
    <section className="rt-hero" aria-labelledby="hero-title">
      <picture className="rt-hero__media">
        <source media="(max-width: 767px)" srcSet={phone.srcSet} sizes="100vw" />
        <source media="(min-width: 768px)" srcSet={desktop.srcSet} sizes="100vw" />
        {/* eslint-disable-next-line jsx-a11y/alt-text -- alt comes from getImageProps */}
        <img {...desktop} fetchPriority="high" />
      </picture>
      <div className="rt-container">
        <div className="rt-hero__content">
          <h1 id="hero-title" className="rt-hero__title">
            {c.title}
          </h1>
          <p className="rt-hero__sub">{c.subtitle}</p>
          <RtCapture locale={locale} button={c.button} placeholder={c.placeholder} label={c.label} />
          <p className="rt-hero__note">
            {trialFactsLine(locale)}
            <br />
            <Link href={`/${locale}/kvkk`} prefetch={false}>
              {c.noteLink}
            </Link>
          </p>
          <a className="rt-hero__more" href="#deneyin">
            {c.more}
          </a>
        </div>
      </div>
    </section>
  );
}
