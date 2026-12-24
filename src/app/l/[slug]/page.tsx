// Loyalty join page (CLAUDE.md §60, §61): the business's own page with the
// way in on the first screen, then the card, rewards, campaigns, contact.
// Linked from the counter QR (`?source=qr`) and NFC tags (`?source=nfc`).
// Not indexed.
//
// Returning customers skip the form: when the signed-in account or this
// phone (httpOnly cookie, src/lib/loyalty-device.ts) already has a card
// here, the scan opens that card. `?new=1` opens the form anyway (a second
// person on the same phone).
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import type { Metadata, Viewport } from 'next';
import { prisma } from '@/lib/prisma';
import { activeRewards, earnRuleLine, joinLine, loyaltyCardPath, normalizeKind, readLoyaltyTiers, readStampShape } from '@/lib/loyalty';
import { loadPublicLoyaltyProgram, publicBusiness } from '@/lib/loyalty-server';
import { portalPalette, readLoyaltyPortal } from '@/lib/loyalty-portal';
import { getCustomerFromCookies } from '@/lib/customer-auth';
import { arrivalCookieName, cardCookieName, readCardCookie } from '@/lib/loyalty-device';
import { ROOT_VIEWPORT } from '@/lib/root-metadata';
import LoyaltyPortalFrame from '@/components/loyalty/LoyaltyPortalFrame';
import PortalRewardsInfo from '@/components/loyalty/PortalRewardsInfo';
import ArrivalSplash from '@/components/loyalty/ArrivalSplash';
import LoyaltyCardFace from '@/components/loyalty/LoyaltyCardFace';
import { JOIN_COPY, pickPublicLocale } from '../loyalty-public';
import JoinView from './JoinView';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lang?: string; source?: string; new?: string }>;
}

const getProgram = cache((slug: string) => loadPublicLoyaltyProgram(slug));

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const program = await getProgram(slug);
  return {
    title: program ? `${program.restaurant.name} — ${program.name}` : 'Buaze',
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
    formatDetection: { telephone: false },
  };
}

/** The phone's browser bar takes the business colour. */
export async function generateViewport({ params }: PageProps): Promise<Viewport> {
  const { slug } = await params;
  const program = await getProgram(slug);
  if (!program) return ROOT_VIEWPORT;
  const pal = portalPalette(readLoyaltyPortal(program.portal).theme, program.accentColor);
  return { ...ROOT_VIEWPORT, themeColor: pal.band };
}

function arrivalSource(value: string | undefined): 'qr' | 'nfc' | 'link' | null {
  return value === 'qr' || value === 'nfc' || value === 'link' ? value : null;
}

export default async function LoyaltyJoinPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const sp = await searchParams;
  const program = await getProgram(slug);
  if (!program) notFound();
  const account = await getCustomerFromCookies();
  const jar = await cookies();
  const source = arrivalSource(sp.source);
  const via = source ? `?via=${source}` : '';
  const someoneElse = sp.new === '1';

  if (!someoneElse) {
    // 1) The signed-in Buaze account has a card here.
    if (account) {
      const own = await prisma.loyaltyMember.findFirst({
        where: { programId: program.id, customerAccountId: account.id },
        select: { cardToken: true },
      });
      if (own) redirect(`${loyaltyCardPath(program.slug, own.cardToken)}${via}`);
    }
    // 2) This phone opened a card here before.
    const remembered = readCardCookie(jar.get(cardCookieName(program.slug))?.value);
    if (remembered) {
      const card = await prisma.loyaltyMember.findFirst({
        where: { programId: program.id, cardToken: remembered },
        select: { cardToken: true },
      });
      if (card) redirect(`${loyaltyCardPath(program.slug, card.cardToken)}${via}`);
    }
  }

  const locale = pickPublicLocale(sp.lang ?? (account?.locale === 'en' ? 'en' : undefined), (await headers()).get('accept-language'));
  const kind = normalizeKind(program.kind);
  const rewards = activeRewards(program.rewards);
  const portal = readLoyaltyPortal(program.portal);
  const business = publicBusiness(program);
  const pal = portalPalette(portal.theme, program.accentColor);
  const stampShape = readStampShape(program.stampShape);
  const line = joinLine({ ...program, rewards }, locale);

  return (
    <>
      {(source === 'qr' || source === 'nfc') && !jar.has(arrivalCookieName(program.slug)) && (
        <ArrivalSplash
          locale={locale}
          slug={program.slug}
          businessName={business.name}
          logoUrl={portal.logoUrl}
          accentColor={program.accentColor}
          band={pal.band}
          onBand={pal.onBand}
          line={portal.headline ?? (locale === 'tr' ? 'Hoş geldiniz' : 'Welcome')}
        />
      )}
      <LoyaltyPortalFrame
        locale={locale}
        slug={program.slug}
        portal={portal}
        business={business}
        accentColor={program.accentColor}
        programName={program.name}
        stampShape={stampShape}
        info={
          <PortalRewardsInfo
            locale={locale}
            kind={kind}
            earnLine={earnRuleLine(program, locale)}
            rewards={rewards}
            birthdayReward={program.birthdayReward}
            tiers={readLoyaltyTiers(program.tiers)}
            terms={program.terms}
            branchNames={business.branchNames}
          />
        }
      >
        <div>
          {line && <p className="mx-auto mb-5 mt-4 max-w-[22em] text-balance text-center text-[19px] font-semibold leading-[1.3] tracking-[-0.02em]">{line}</p>}
          <JoinView
            locale={locale}
            slug={program.slug}
            source={source ?? 'link'}
            account={
              account && {
                firstName: account.firstName,
                lastName: account.lastName,
                phone: account.phone,
                email: account.email,
                hasBirthday: account.birthMonth != null && account.birthDay != null,
              }
            }
            someoneElse={someoneElse}
            asksBirthday={program.birthdayReward !== null}
          />
        </div>
        <LoyaltyCardFace
          businessName={business.name}
          programName={program.name}
          kind={kind}
          balance={program.welcomeBonus}
          rewards={rewards}
          accentColor={program.accentColor}
          stampShape={stampShape}
          logoUrl={portal.logoUrl}
          status={JOIN_COPY[locale].preview}
          locale={locale}
        />
      </LoyaltyPortalFrame>
    </>
  );
}
