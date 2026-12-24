import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { verifyJwt } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getStaticHelpArticles } from '@/lib/help-articles';
import { detectSector } from '@/lib/sector-platforms';
import { actorFromUserPayload, getTeamMemberRole } from '@/lib/panel-access';
import { getPanelRestaurants } from '../_lib/panel-data';
import GuideClient, { type GuideArticle } from './_components/GuideClient';

/**
 * Kılavuz — what an owner wants to do, the screen for it and the article
 * that explains it (src/lib/guide-tasks.ts), with one search over both.
 * The article list is a light projection: the bodies stay on the server.
 */

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: (await params).locale === 'en' ? 'Guide' : 'Kılavuz' };
}

/** Which setup steps of the guide this business has behind it. */
async function doneSteps(restaurantId: string): Promise<string[]> {
  const row = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    select: {
      googleReviewUrl: true,
      yemekSepetiUrl: true,
      getirYemekUrl: true,
      trendyolYemekUrl: true,
      tripAdvisorUrl: true,
      airbnbUrl: true,
      bookingUrl: true,
      yandexUrl: true,
      yelpUrl: true,
      foursquareUrl: true,
      _count: { select: { qrGenerations: true } },
    },
  });
  if (!row) return [];
  const { _count, ...links } = row;
  return ['business', ...(Object.values(links).some((link) => link?.trim()) ? ['platforms'] : []), ...(_count.qrGenerations > 0 ? ['qr'] : [])];
}

/**
 * What the guide leaves out and what is already done for the business in the
 * bar. A clinic has no menu or loyalty card in its panel menu, and staff hours
 * are for owners and managers (§68), so the guide does not send anyone there.
 */
async function forThisBusiness(restaurantId: string | undefined): Promise<{ hidden: string[]; done: string[] }> {
  const nothing = { hidden: [], done: [] };
  try {
    const token = (await cookies()).get('user_token')?.value;
    const payload = token ? await verifyJwt(token) : null;
    if (typeof payload?.userId !== 'string') return nothing;
    const restaurants = await getPanelRestaurants(
      payload.userId,
      typeof payload.role === 'string' ? payload.role : 'restaurant_owner',
      typeof payload.email === 'string' ? payload.email : null,
    );
    const active = restaurants.find((r) => r.id === restaurantId) ?? restaurants[0];
    const role = payload.role === 'team_member' ? await getTeamMemberRole(actorFromUserPayload({ userId: payload.userId, role: payload.role, email: payload.email })) : 'owner';
    return {
      hidden: [
        ...(active && detectSector(active.category) === 'clinic' ? ['menu', 'loyalty'] : []),
        ...(role === 'owner' || role === 'manager' ? [] : ['attendance']),
      ],
      done: active ? await doneSteps(active.id) : [],
    };
  } catch {
    return nothing;
  }
}

export default async function GuidePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ restaurantId?: string }>;
}) {
  const [{ locale: raw }, { restaurantId }] = await Promise.all([params, searchParams]);
  const locale = raw === 'en' ? 'en' : 'tr';
  const articles: GuideArticle[] = getStaticHelpArticles(locale).map((a) => ({
    slug: a.slug,
    title: a.title,
    excerpt: a.excerpt,
    tags: a.searchTags.join(' '),
  }));
  return <GuideClient locale={locale} articles={articles} {...(await forThisBusiness(restaurantId))} />;
}
