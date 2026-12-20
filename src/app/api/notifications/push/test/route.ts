// "Test bildirimi gönder" (CLAUDE.md §66): one message to every device of
// the signed-in panel user, so they can see notifications actually arrive.
import { NextRequest, NextResponse } from 'next/server';
import { getPanelActorFromRequest } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { isCrossSiteRequest } from '@/lib/request-origin';
import { vapidKeys } from '@/lib/web-push';
import { pushToPanelUser, testPushMessage } from '@/lib/panel-push';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store' };

export async function POST(req: NextRequest) {
  if (isCrossSiteRequest(req.headers)) return NextResponse.json({ error: 'forbidden' }, { status: 403, headers: NO_STORE });
  const actor = await getPanelActorFromRequest(req);
  if (!actor) return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers: NO_STORE });
  if (actor.source !== 'user') {
    return NextResponse.json({ error: 'forbidden', code: 'USER_ONLY' }, { status: 403, headers: NO_STORE });
  }
  if (!vapidKeys()) {
    return NextResponse.json({ error: 'push_unavailable', code: 'PUSH_UNAVAILABLE' }, { status: 503, headers: NO_STORE });
  }
  const limit = await rateLimit(`panel-push-test:${actor.id}`, 3, 10 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'rate_limit', code: 'RATE_LIMIT', retryAfterSeconds: limit.retryAfterSeconds },
      { status: 429, headers: NO_STORE },
    );
  }
  const sent = await pushToPanelUser(actor.id, testPushMessage);
  return NextResponse.json({ sent }, { headers: NO_STORE });
}
