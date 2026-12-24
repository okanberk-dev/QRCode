// The customer's loyalty card (CLAUDE.md §60, §61). The token in the URL is
// the card's secret: no-store, no referrer, not indexed, no third-party
// script (secure root). The QR on the card is the card link itself, so staff
// can scan it and the customer can reopen it.
//
// Who comes back (the phone or the account knows the card, a scan, the home
// screen) gets the card at once. A phone that never saw it gets the welcome
// screen after a scan, and the business's full header from a plain link.
//
// Staff mode: a panel user with access to this business (owner, team,
// admin) who opens the link — usually by scanning the customer's QR with
// the phone's own camera — gets the counter screen for this customer
// (src/lib/loyalty-staff.ts). `?view=customer` shows them the customer's
// card instead, without saving anything on their phone.
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { notFound } from 'next/navigation';
import type { Metadata, Viewport } from 'next';
import { cardQrImage, loadPublicLoyaltyCard, toPublicCardDto } from '@/lib/loyalty-server';
import { arrivalCookieName, cardCookieName } from '@/lib/loyalty-device';
import { portalPalette, readLoyaltyPortal } from '@/lib/loyalty-portal';
import { getCustomerFromCookies } from '@/lib/customer-auth';
import { ROOT_VIEWPORT } from '@/lib/root-metadata';
import ArrivalSplash from '@/components/loyalty/ArrivalSplash';
import { portalStyle } from '@/components/loyalty/portal-style';
import { loadStaffCard, pickCardView, staffPanelHref } from '@/lib/loyalty-staff';
import { vapidPublicKey } from '@/lib/web-push';
import { pickPublicLocale } from '../../../loyalty-public';
import CardView from './CardView';
import StaffCounterView from './StaffCounterLazy';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ slug: string; token: string }>;
  searchParams: Promise<{ lang?: string; new?: string; ekle?: string; via?: string; view?: string; from?: string }>;
}

const getCard = cache((token: string) => loadPublicLoyaltyCard(token));
/** Null for customers (no panel cookie: no work). */
const getStaff = cache((token: string, slug: string) => loadStaffCard(token, slug));

async function staffFor(params: PageProps['params'], searchParams: PageProps['searchParams']) {
  const [{ slug, token }, sp] = await Promise.all([params, searchParams]);
  if (sp.view === 'customer') return null;
  return getStaff(token, slug);
}

const isScan = (via: string | undefined) => via === 'qr' || via === 'nfc';

/** The phone (or the account) has opened this card before, or the customer just made it. */
const isKnown = cache(async (slug: string, token: string, justJoined: boolean, via: string | undefined) => {
  if (justJoined || via === 'app') return true;
  if ((await cookies()).get(cardCookieName(slug))?.value === token) return true;
  const [card, account] = await Promise.all([getCard(token), getCustomerFromCookies()]);
  return Boolean(account && card?.member.customerAccountId === account.id);
});

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { slug, token } = await params;
  const staff = await staffFor(params, searchParams);
  if (staff) {
    return {
      title: `Kasa modu — ${staff.restaurantName}`,
      robots: { index: false, follow: false },
      referrer: 'no-referrer',
      formatDetection: { telephone: false },
    };
  }
  const card = await getCard(token);
  const name = card && card.program.slug === slug ? card.program.restaurant.name : null;
  const dark = card !== null && readLoyaltyPortal(card.program.portal).theme === 'dark';
  return {
    title: name ? `${name} — ${card!.program.name}` : 'Sadakat kartı',
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
    formatDetection: { telephone: false },
    ...(name
      ? {
          manifest: `/l/${slug}/k/${token}/app-manifest`,
          appleWebApp: { capable: true, title: name.slice(0, 30), statusBarStyle: dark ? ('black-translucent' as const) : ('default' as const) },
          icons: { apple: `/l/${slug}/app-icon?size=180` },
        }
      : {}),
  };
}

/** The browser bar continues the top of the page: the page itself, or the header's band on the first visit. */
export async function generateViewport({ params, searchParams }: PageProps): Promise<Viewport> {
  const [{ slug, token }, sp] = await Promise.all([params, searchParams]);
  if (await staffFor(params, searchParams)) return { ...ROOT_VIEWPORT, themeColor: '#111110' };
  const card = await getCard(token);
  if (!card) return ROOT_VIEWPORT;
  const pal = portalPalette(readLoyaltyPortal(card.program.portal).theme, card.program.accentColor);
  const slim = sp.view === 'customer' || isScan(sp.via) || (await isKnown(slug, token, sp.new === '1', sp.via));
  return { ...ROOT_VIEWPORT, themeColor: slim ? pal.bg : pal.band };
}

export default async function LoyaltyCardPage({ params, searchParams }: PageProps) {
  const { slug, token } = await params;
  const sp = await searchParams;
  const staff = await getStaff(token, slug);
  if (staff && pickCardView({ staffAccess: true, viewParam: sp.view }) === 'staff') {
    const staffLocale = pickPublicLocale(sp.lang, (await headers()).get('accept-language'));
    return (
      <StaffCounterView
        locale={staffLocale}
        restaurantId={staff.restaurantId}
        restaurantName={staff.restaurantName}
        moduleEnabled={staff.moduleEnabled}
        panelHref={staffPanelHref(staff, staffLocale)}
        customerHref={`/l/${slug}/k/${token}?view=customer${staffLocale === 'en' ? '&lang=en' : ''}`}
        program={staff.program}
        member={staff.member}
        access={staff.access}
        arrival={sp.from !== 'customer'}
      />
    );
  }

  const card = await getCard(token);
  if (!card || card.program.slug !== slug) notFound();
  const [account, qr, jar, head] = await Promise.all([getCustomerFromCookies(), cardQrImage(slug, token), cookies(), headers()]);
  const locale = pickPublicLocale(sp.lang ?? (account?.locale === 'en' ? 'en' : undefined), head.get('accept-language'));
  const dto = toPublicCardDto(card);
  const pal = portalPalette(dto.portal.theme, card.program.accentColor);
  const justJoined = sp.new === '1';
  const isNew = !staff && !(await isKnown(slug, token, justJoined, sp.via));

  return (
    <div style={portalStyle(dto.portal, card.program.accentColor)}>
      {isNew && isScan(sp.via) && !jar.has(arrivalCookieName(slug)) && (
        <ArrivalSplash
          locale={locale}
          slug={slug}
          businessName={dto.business.name}
          logoUrl={dto.portal.logoUrl}
          accentColor={card.program.accentColor}
          band={pal.band}
          onBand={pal.onBand}
          line={dto.member.firstName ? (locale === 'tr' ? `Hoş geldiniz, ${dto.member.firstName}` : `Welcome, ${dto.member.firstName}`) : locale === 'tr' ? 'Hoş geldiniz' : 'Welcome'}
        />
      )}
      <CardView
        locale={locale}
        token={token}
        slug={slug}
        initial={dto}
        qr={qr}
        renderedAt={new Date().toISOString()}
        firstVisit={isNew && !isScan(sp.via)}
        justJoined={justJoined}
        adopt={sp.ekle === '1' && account !== null && card.member.customerAccountId === null}
        viewer={{ signedIn: Boolean(account), owns: Boolean(account && card.member.customerAccountId === account.id) }}
        staffHref={staff ? `/l/${slug}/k/${token}?from=customer${locale === 'en' ? '&lang=en' : ''}` : null}
        pushKey={vapidPublicKey()}
      />
    </div>
  );
}
