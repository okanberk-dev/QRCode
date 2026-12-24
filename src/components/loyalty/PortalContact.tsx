// How to reach the business (CLAUDE.md §61): one line per way. Open on the
// join page, in a sheet on the card page. No hooks.
import { Camera, Globe, MapPin, MessageCircle, Phone, ThumbsUp, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import { safeExternalUrl, telHref, type LoyaltyPortal } from '@/lib/loyalty-portal';
import { Row } from './customer/pieces';

export interface PortalBusiness {
  name: string;
  menuUrl: string | null;
  address: string | null;
  phone: string | null;
  website: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  whatsappUrl: string | null;
}

interface ContactLine {
  icon: LucideIcon;
  label: string;
  value?: string;
  href: string;
  external: boolean;
}

/** What the business has filled in and chose to show. */
export function contactLines(portal: LoyaltyPortal, business: PortalBusiness, locale: 'tr' | 'en'): ContactLine[] {
  const tr = locale === 'tr';
  const lines: ContactLine[] = [];
  const add = (icon: LucideIcon, label: string, href: string | null, value?: string, external = true) => {
    if (href) lines.push({ icon, label, href, value, external });
  };
  if (portal.showMenu) add(UtensilsCrossed, tr ? 'Menü' : 'Menu', business.menuUrl);
  if (portal.showContact) {
    add(Phone, tr ? 'Ara' : 'Call', telHref(business.phone), business.phone ?? undefined, false);
    if (business.address) {
      add(MapPin, tr ? 'Yol tarifi' : 'Directions', `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.address)}`, business.address);
    }
    const website = safeExternalUrl(business.website);
    add(Globe, tr ? 'Web sitesi' : 'Website', website, website ? new URL(website).hostname.replace(/^www\./, '') : undefined);
  }
  if (portal.showSocial) {
    add(MessageCircle, 'WhatsApp', safeExternalUrl(business.whatsappUrl));
    add(Camera, 'Instagram', safeExternalUrl(business.instagramUrl));
    add(ThumbsUp, 'Facebook', safeExternalUrl(business.facebookUrl));
  }
  return lines;
}

export default function PortalContact({ lines, preview = false }: { lines: ContactLine[]; preview?: boolean }) {
  return (
    <div className="cp-rows">
      {lines.map((line) => (
        <Row key={line.label} icon={line.icon} label={line.label} value={line.value} href={preview ? undefined : line.href} external={line.external} />
      ))}
    </div>
  );
}
