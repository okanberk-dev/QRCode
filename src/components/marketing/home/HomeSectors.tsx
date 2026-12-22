import Link from 'next/link';
import PlatformLogo from '../PlatformLogo';
import { SitePhoto } from '../ritim/blocks';
import { SECTOR_IMAGE } from '../ritim/media';
import { REVIEW_PLATFORMS } from '../commercial/review-platforms';
import { RELATED_SOLUTIONS_LIST, SECTOR_COUNT } from '@/lib/related-solutions';
import { SECTOR_PLATFORMS, type SectorKey } from '@/lib/sector-platforms';

/**
 * Sectors — six picture cards, one per sector page: the card in that kind of
 * business, where the QR code goes and the review platforms the owner panel
 * suggests there. Names and page existence come from RELATED_SOLUTIONS_LIST
 * (same labels as the menus and /solutions), platforms from SECTOR_PLATFORMS
 * (the whitelist the panel uses). "Where" lines are placement suggestions.
 */
const FEATURED: readonly { slug: string; sector: SectorKey; where: { tr: string; en: string } }[] = [
  { slug: 'restaurants', sector: 'food', where: { tr: 'Masada, adisyonda ve pakette', en: 'On tables, bills and takeaway bags' } },
  { slug: 'delivery', sector: 'delivery', where: { tr: 'Pakette ve sipariş kartında', en: 'On packages and order cards' } },
  { slug: 'hotels', sector: 'hospitality', where: { tr: 'Odada, resepsiyonda ve oda kartı kılıfında', en: 'In rooms, at the front desk and on key card holders' } },
  { slug: 'healthcare', sector: 'clinic', where: { tr: 'Danışmada ve bekleme salonunda', en: 'At reception and in the waiting room' } },
  { slug: 'beauty-salon', sector: 'spa', where: { tr: 'Kasada ve ayna önünde', en: 'At the front desk and mirror stations' } },
  { slug: 'retail', sector: 'retail', where: { tr: 'Kasada, fişte ve poşette', en: 'At checkout, on receipts and bags' } },
];

const COPY = {
  tr: {
    title: 'QR kod her işletmede başka yerde durur',
    lead: 'Kodun yeri ve öne çıkan yorum platformu sektöre göre değişir. Panel, sektörünüze uygun platformları kendisi gösterir.',
    all: `${SECTOR_COUNT} sektörün hepsi`,
    platforms: 'Öne çıkan platformlar:',
  },
  en: {
    title: 'The QR code goes somewhere else in every business',
    lead: 'Where the code sits and which review platform matters most depends on the industry. The panel shows the platforms that fit yours.',
    all: `All ${SECTOR_COUNT} industries`,
    platforms: 'Main platforms:',
  },
} as const;

/** SECTOR_PLATFORMS ids → the logo and name used across the site. */
const PLATFORM = new Map(REVIEW_PLATFORMS.map((p) => [p.key, p] as const));

export default function HomeSectors({ locale }: { locale: 'tr' | 'en' }) {
  const copy = COPY[locale];
  const base = `/${locale}`;
  const existing = new Map(RELATED_SOLUTIONS_LIST.map((entry) => [entry.slug, entry] as const));
  const sectors = FEATURED.flatMap((f) => {
    const entry = existing.get(f.slug);
    return entry ? [{ ...f, name: locale === 'tr' ? entry.tr : entry.en }] : [];
  });

  return (
    <section id="industries" className="rt-section" aria-labelledby="industries-title">
      <div className="rt-container">
        <div className="rt-section-head">
          <div className="rt-section-head__text">
            <h2 id="industries-title" className="rt-t-h1">
              {copy.title}
            </h2>
            <p className="rt-t-lead">{copy.lead}</p>
          </div>
          <Link className="rt-btn rt-btn--outline" href={`${base}/solutions`}>
            {copy.all}
          </Link>
        </div>
        <ul className="rt-cards rt-cards--3">
          {sectors.map((s) => {
            const platforms = SECTOR_PLATFORMS[s.sector].flatMap((id) => PLATFORM.get(id === 'trendyol' ? 'trendyol_go' : id) ?? []).slice(0, 5);
            return (
              <li key={s.slug}>
                <Link className="rt-card" href={`${base}/solutions/${s.slug}`}>
                  <span className="rt-card__media">
                    <SitePhoto name={SECTOR_IMAGE[s.slug]} locale={locale} decorative sizes="(max-width: 767px) 76vw, (max-width: 1023px) 46vw, 402px" />
                  </span>
                  <div className="rt-card__body">
                    <h3 className="rt-card__title">{s.name}</h3>
                    <p className="rt-card__text">{s.where[locale]}</p>
                    <div className="rt-card__logos">
                      <span className="sr-only">
                        {copy.platforms} {platforms.map((p) => p.name).join(', ')}
                      </span>
                      {platforms.map((p) => (
                        <PlatformLogo key={p.key} id={p.logo} size={26} rounded={8} />
                      ))}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
