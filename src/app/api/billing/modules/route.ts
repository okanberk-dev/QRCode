import { NextRequest, NextResponse } from 'next/server';
import { getPanelActorFromRequest } from '@/lib/auth';
import { resolveOwnerUserId } from '@/lib/panel-access';
import { withServerTiming } from '@/lib/server-timing';
import { loadModuleOverview, moduleOverviewRole } from '@/lib/module-overview-server';

/**
 * GET /api/billing/modules?locale=tr|en → ModuleOverview (src/lib/module-overview.ts)
 *
 * Every plan module with its status for the workspace (in the package, paid
 * add-on, on during the trial, can be added, closed, waiting for Google
 * access), its monthly add-on price and the next step. Team members get their
 * owner's overview without buttons. No PII: plan names, module keys, prices
 * and checkout links only (CLAUDE.md §5.2, §15.2).
 */
export const dynamic = 'force-dynamic';

// The plan changes right after a card payment (same as /api/billing/summary).
const CACHE = 'private, no-store';

async function handleGET(req: NextRequest) {
  const actor = await getPanelActorFromRequest(req);
  if (!actor) return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers: { 'Cache-Control': CACHE } });

  const ownerId = await resolveOwnerUserId(actor);
  if (!ownerId) {
    return NextResponse.json(
      { error: 'forbidden', hint: 'modules are workspace-scoped' },
      { status: 403, headers: { 'Cache-Control': CACHE } },
    );
  }

  const locale: 'tr' | 'en' = req.nextUrl.searchParams.get('locale') === 'en' ? 'en' : 'tr';
  try {
    const role = await moduleOverviewRole(actor, ownerId);
    const overview = await loadModuleOverview({ ownerId, role, locale });
    return NextResponse.json(overview, { headers: { 'Cache-Control': CACHE } });
  } catch (error) {
    console.error('[billing/modules] overview failed', {
      ownerId,
      message: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: 'internal_error' }, { status: 500, headers: { 'Cache-Control': CACHE } });
  }
}

// Server-Timing: auth, db, total (CLAUDE.md §56).
export const GET = withServerTiming(handleGET);
