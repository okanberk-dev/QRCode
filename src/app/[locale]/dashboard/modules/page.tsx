import { cookies } from 'next/headers';
import type { Metadata } from 'next';
import type { Locale } from '@/lib/translations';
import { verifyJwt } from '@/lib/auth';
import { actorFromUserPayload, resolveOwnerUserId } from '@/lib/panel-access';
import { loadModuleOverview, moduleOverviewRole } from '@/lib/module-overview-server';
import type { ModuleOverview } from '@/lib/module-overview';
import ModulesView from '@/components/dashboard/modules/ModulesView';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === 'en' ? 'Modules' : 'Modüller' };
}

/**
 * Server data for a plain owner / team member session (CLAUDE.md §40.10).
 * Admin sessions (admin_token) and failures fall back to the client fetch,
 * where the API resolves the acting user.
 */
async function initialOverview(locale: 'tr' | 'en'): Promise<ModuleOverview | undefined> {
  const store = await cookies();
  const userToken = store.get('user_token')?.value;
  if (!userToken || store.get('admin_token')?.value) return undefined;
  try {
    const payload = await verifyJwt(userToken);
    const userId = typeof payload?.userId === 'string' ? payload.userId : null;
    if (!userId) return undefined;
    const actor = actorFromUserPayload({ userId, role: payload?.role, email: payload?.email });
    const ownerId = await resolveOwnerUserId(actor);
    if (!ownerId) return undefined;
    const role = await moduleOverviewRole(actor, ownerId);
    return await loadModuleOverview({ ownerId, role, locale });
  } catch (error) {
    console.error('[ModulesPage] server overview failed', {
      message: error instanceof Error ? error.message : String(error),
    });
    return undefined;
  }
}

/**
 * Modüller — the plan modules with their prices: in the package, paid
 * add-ons, on during the trial, or available for a monthly fee
 * (CLAUDE.md §5.2, §15.2). Not business-scoped. `?add=<module>` (from a
 * module page) opens with that module picked.
 */
export default async function ModulesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<{ add?: string | string[] }>;
}) {
  const [{ locale: rawLocale }, { add }] = await Promise.all([params, searchParams]);
  const locale: 'tr' | 'en' = rawLocale === 'en' ? 'en' : 'tr';
  return (
    <ModulesView
      locale={locale}
      initialData={await initialOverview(locale)}
      preselect={typeof add === 'string' ? add : undefined}
    />
  );
}
