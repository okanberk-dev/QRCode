// A business's customer page as a new customer sees it (CLAUDE.md §61):
// header, the way in, then what the business wrote about itself. One drawing
// for the join page and the owner's live preview, so what the business
// designs is exactly what the customer sees. No hooks, no fetch.
import type { LoyaltyStampShape } from '@/lib/loyalty';
import type { LoyaltyPortal } from '@/lib/loyalty-portal';
import PortalContact, { contactLines, type PortalBusiness } from './PortalContact';
import PortalFooter from './PortalFooter';
import PortalHeader from './PortalHeader';
import PortalOffers from './PortalOffers';
import { portalStyle } from './portal-style';

export default function LoyaltyPortalFrame({
  locale,
  slug,
  portal,
  business,
  accentColor,
  programName,
  stampShape,
  preview = false,
  info,
  children,
}: {
  locale: 'tr' | 'en';
  slug: string;
  portal: LoyaltyPortal;
  business: PortalBusiness;
  accentColor: string | null;
  programName: string;
  stampShape: LoyaltyStampShape;
  /** Owner preview: links do nothing, no wide-screen look. */
  preview?: boolean;
  /** "How it works" (PortalRewardsInfo). */
  info?: React.ReactNode;
  /** The way in and the card. */
  children: React.ReactNode;
}) {
  const tr = locale === 'tr';
  const contact = contactLines(portal, business, locale);
  return (
    <div className="cp-page" style={{ ...portalStyle(portal, accentColor), ...(preview ? { minHeight: '100%' } : null) }}>
      <PortalHeader
        portal={portal}
        businessName={business.name}
        programName={programName}
        accentColor={accentColor}
        stampShape={stampShape}
        preview={preview}
      />
      <main className="cp-column cp-main grid grid-cols-1 content-start gap-9">
        {children}
        {portal.welcome && <p className="whitespace-pre-line text-[17px] leading-[1.5]">{portal.welcome}</p>}
        <PortalOffers offers={portal.offers} locale={locale} />
        {info && (
          <section>
            <h2 className="mb-2 text-[17px]">{tr ? 'Nasıl çalışır?' : 'How it works'}</h2>
            {info}
          </section>
        )}
        {contact.length > 0 && (
          <section>
            <h2 className="mb-3 text-[17px]">{tr ? 'İletişim' : 'Contact'}</h2>
            <PortalContact lines={contact} preview={preview} />
          </section>
        )}
        <PortalFooter locale={locale} slug={slug} businessName={business.name} preview={preview} />
      </main>
    </div>
  );
}
