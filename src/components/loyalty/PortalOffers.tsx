// The business's campaign texts (CLAUDE.md §61). One is a card; more slide
// sideways. No hooks.
import type { PortalOffer } from '@/lib/loyalty-portal';

export default function PortalOffers({ offers, locale }: { offers: PortalOffer[]; locale: 'tr' | 'en' }) {
  if (offers.length === 0) return null;
  const single = offers.length === 1;
  return (
    <section>
      <h2 className="text-[17px]">{locale === 'tr' ? 'İşletmeden haberler' : 'News from the business'}</h2>
      <ul className={single ? 'mt-3' : '-mx-4 mt-3 flex snap-x snap-mandatory scroll-px-4 gap-2.5 overflow-x-auto px-4 [scrollbar-width:none]'}>
        {offers.map((offer) => (
          <li key={offer.id} className={`cp-card ${single ? '' : 'w-[82%] shrink-0 snap-start'}`}>
            {offer.badge && <span className="cp-chip mb-2.5">{offer.badge}</span>}
            <p className="text-[16px] font-semibold leading-[1.35] tracking-[-0.01em]">{offer.title}</p>
            {offer.body && <p className="cp-quiet mt-1 whitespace-pre-line">{offer.body}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
