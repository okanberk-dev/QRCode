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
    eyebrow: 'Platform bağlantıları',
    title: 'Müşterinizi seçtiğiniz platformun yorum sayfasına gönderin',
    lead: '10 yorum platformundaki bağlantılarınızı tek yerden yönetirsiniz; Buaze bu bağlantıları her gün otomatik olarak kontrol eder. Yorumlar ilgili platformda yazılır ve orada kalır.',
    listLabel: 'Desteklenen yorum platformları',
    google:
      "Google için ayrıca puanınızı, yorum sayınızı ve Google'ın gösterdiği en fazla 5 yorumu panelde görürsünüz.",
    link: 'Platform bağlantıları hakkında',
  },
  en: {
    eyebrow: 'Platform links',
    title: 'Send customers to the review page you choose',
    lead: 'Manage your links on 10 review platforms from one place; Buaze checks them automatically every day. Reviews are written on each platform and stay there.',
    listLabel: 'Supported review platforms',
    google: 'For Google, the panel also shows your rating, review count and up to 5 reviews that Google returns.',
    link: 'About platform links',
  },
} as const;

export default function HomePlatforms({ locale }: { locale: 'tr' | 'en' }) {
  const copy = COPY[locale];
  return (
    <section id="platforms" className="rt-section rt-reveal" aria-labelledby="platforms-title">
      <div className="rt-container">
        <div className="rt-promo-split">
          <div className="rt-mini-head" style={{ gap: 20 }}>
            <p className="rt-script rt-script--md">{copy.eyebrow}</p>
            <h2 id="platforms-title" className="rt-t-h2">
              {copy.title}
            </h2>
            <p className="rt-t-lead">{copy.lead}</p>
            <p className="rt-eyebrow">{copy.listLabel}</p>
            <ul className="rt-chips rt-chips--sm" style={{ justifyContent: 'flex-start', margin: 0 }}>
              {REVIEW_PLATFORMS.map((platform) => (
                <li key={platform.key} className="rt-chip" style={{ gap: 10, paddingLeft: 10 }}>
                  <PlatformLogo id={platform.logo} size={22} rounded={7} />
                  {platform.name}
                </li>
              ))}
            </ul>
            <p className="rt-t-muted">{copy.google}</p>
            <Link className="rt-link-arrow" href={`/${locale}/integrations`}>
              {copy.link}
            </Link>
          </div>
          <div className="rt-promo-split__media">
            <ProductScene figure="platform-links" lang={locale} />
          </div>
        </div>
      </div>
    </section>
  );
}
