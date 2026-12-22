import Link from 'next/link';
import PlatformLogo from '../PlatformLogo';
import { REVIEW_PLATFORMS } from '../commercial/review-platforms';
import { ProductScene } from '@/components/product-scenes/ProductScene';

/**
 * "Platform bağlantıları" — the only homepage section that lists the 10
 * review platforms, each with its logo (real HTML names beside them). The
 * animated sample screen on the right is the panel's link check
 * (src/components/product-scenes): Buaze stores the links and sends the
 * customer on to a review page; it imports no reviews.
 */

const COPY = {
  tr: {
    title: 'Müşterinizi doğru yorum sayfasına gönderin',
    lead: '10 yorum platformundaki bağlantılarınız tek yerde durur ve her gün otomatik kontrol edilir. Yorumlar ilgili platformda yazılır ve orada kalır.',
    listLabel: 'Desteklenen yorum platformları',
    google: 'Google için ayrıca puanınızı, yorum sayınızı ve Google’ın gösterdiği en fazla 5 yorumu panelde görürsünüz.',
    link: 'Platform bağlantılarını inceleyin',
  },
  en: {
    title: 'Send customers to the right review page',
    lead: 'Your links on 10 review platforms live in one place and are checked automatically every day. Reviews are written on each platform and stay there.',
    listLabel: 'Supported review platforms',
    google: 'For Google, the panel also shows your rating, review count and up to 5 reviews that Google returns.',
    link: 'See platform links',
  },
} as const;

export default function HomePlatforms({ locale }: { locale: 'tr' | 'en' }) {
  const copy = COPY[locale];
  return (
    <section id="platforms" className="rt-section" aria-labelledby="platforms-title">
      <div className="rt-container">
        <div className="rt-duo rt-duo--even">
          <div className="rt-duo__text">
            <h2 id="platforms-title" className="rt-t-h1">
              {copy.title}
            </h2>
            <p className="rt-t-lead">{copy.lead}</p>
            <ul aria-label={copy.listLabel} className="rt-logo-list">
              {REVIEW_PLATFORMS.map((platform) => (
                <li key={platform.key}>
                  <PlatformLogo id={platform.logo} size={28} rounded={8} />
                  {platform.name}
                </li>
              ))}
            </ul>
            <p className="rt-t-muted">{copy.google}</p>
            <Link className="rt-link-arrow" href={`/${locale}/integrations`}>
              {copy.link}
            </Link>
          </div>
          <ProductScene figure="platform-links" lang={locale} />
        </div>
      </div>
    </section>
  );
}
