import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifyJwt } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { resolveUserPayloadIdentity } from '@/lib/panel-access';
import { getPanelRestaurants } from '../_lib/panel-data';
import AccountSettingsClient from './AccountSettingsClient';
import { panelTitle } from '@/lib/panel-title';

export const dynamic = 'force-dynamic';

export const generateMetadata = panelTitle('Hesabım', 'Account');

interface RestaurantOption {
  id: string;
  name: string;
}

interface UserProfile {
  email: string;
  name: string | null;
  scheduledDeletionAt: string | null;
}

export default async function AccountSettingsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = rawLocale === 'en' ? 'en' : 'tr';

  // Auth — owner panel allows user_token (workspace owner) or admin_token
  // (admin viewing owner UI per dashboard/layout.tsx admin bypass).
  const cookieStore = await cookies();
  const userToken = cookieStore.get('user_token')?.value;
  const adminToken = cookieStore.get('admin_token')?.value;

  let initialRestaurants: RestaurantOption[] | undefined;
  let initialProfile: UserProfile | null | undefined;
  let initialTeamCount: number | undefined;

  // Only hydrate from user_token — admin_token sessions hit the same client
  // shell but data should remain client-fetched (admin actor scope is
  // managed by the existing /api endpoints). This avoids leaking admin-side
  // restaurant lists when the admin is impersonating a different workspace.
  if (userToken && !adminToken) {
    try {
      const payload = await verifyJwt(userToken);
      const userId = typeof payload?.userId === 'string' ? payload.userId : null;
      if (userId) {
        // Same scope the API resolves (CLAUDE.md §38.240): `where: { userId }`
        // gave an invited team member an empty list, and the client-fetch
        // path (`/api/restaurants?status=all`) returned a different set than
        // this one, so the "İşletme" usage count changed with the load path.
        // The business list is request-memoised (React cache): on a hard load
        // the layout has already read it. Same scope + order, first 100.
        const identity = resolveUserPayloadIdentity({
          userId,
          role: payload?.role,
          email: payload?.email,
        });
        const restaurants = (
          await getPanelRestaurants(identity.userId, identity.role, identity.email)
        )
          .slice(0, 100)
          .map((restaurant) => ({ id: restaurant.id, name: restaurant.name }));
        const [profile, teamCount] = await prisma.$transaction([
          prisma.user.findUnique({
            where: { id: userId },
            // scheduledDeletionAt drives the Security → danger zone state;
            // without it a hydrated page showed a pending deletion as "none".
            select: { email: true, name: true, scheduledDeletionAt: true },
          }),
          prisma.teamMember.count({ where: { ownerId: userId } }),
        ]);
        initialRestaurants = restaurants;
        initialProfile = profile
          ? {
              email: profile.email,
              name: profile.name,
              scheduledDeletionAt: profile.scheduledDeletionAt?.toISOString() ?? null,
            }
          : null;
        initialTeamCount = teamCount;
      }
    } catch (error) {
      console.error('[AccountSettingsPage] hydration failed', error);
      // Soft-fail: client refetches on mount.
    }
  }

  // Redirect if no token at all (defensive — layout already gates).
  if (!userToken && !adminToken) {
    redirect(`/${locale}/auth/login`);
  }

  return (
    <AccountSettingsClient
      initialRestaurants={initialRestaurants}
      initialProfile={initialProfile}
      initialTeamCount={initialTeamCount}
    />
  );
}
