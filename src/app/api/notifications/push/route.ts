// Panel notifications on / off for this browser (CLAUDE.md §66). The
// subscription belongs to the signed-in panel user (owner or team member);
// admin sessions cannot subscribe (they are not the business's people).
// Only the browsers' own push services are accepted as endpoints (the server
// later POSTs there: no SSRF).
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getPanelActorFromRequest } from '@/lib/auth';
import { validateBody } from '@/lib/api/validate';
import { prisma } from '@/lib/prisma';
import { rateLimit } from '@/lib/rate-limit';
import { isCrossSiteRequest } from '@/lib/request-origin';
import { isAllowedPushEndpoint, validPushKeys, vapidPublicKey } from '@/lib/web-push';
import {
  deletePanelPushSubscription,
  panelPushLocale,
  savePanelPushSubscription,
} from '@/lib/panel-push';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store' };

const Subscribe = z
  .object({
    endpoint: z.string().min(10).max(1000),
    keys: z.object({ p256dh: z.string().min(80).max(120), auth: z.string().min(16).max(40) }).strict(),
    locale: z.enum(['tr', 'en']).optional(),
  })
  .strict();
const Unsubscribe = z.object({ endpoint: z.string().min(10).max(1000) }).strict();
const Status = z.object({ endpoint: z.string().min(10).max(1000) }).strict();

async function userActor(req: NextRequest): Promise<NextResponse | { userId: string }> {
  if (isCrossSiteRequest(req.headers)) return NextResponse.json({ error: 'forbidden' }, { status: 403, headers: NO_STORE });
  const actor = await getPanelActorFromRequest(req);
  if (!actor) return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers: NO_STORE });
  if (actor.source !== 'user') {
    return NextResponse.json({ error: 'forbidden', code: 'USER_ONLY' }, { status: 403, headers: NO_STORE });
  }
  const limit = await rateLimit(`panel-push:${actor.id}`, 30, 60 * 60_000);
  if (!limit.allowed) return NextResponse.json({ error: 'rate_limit', code: 'RATE_LIMIT' }, { status: 429, headers: NO_STORE });
  return { userId: actor.id };
}

/** Public key for the browser + how many devices this user has turned on. */
export async function GET(req: NextRequest) {
  const actor = await getPanelActorFromRequest(req);
  if (!actor) return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers: NO_STORE });
  const publicKey = vapidPublicKey();
  const devices =
    actor.source === 'user' ? await prisma.panelPushSubscription.count({ where: { userId: actor.id } }) : 0;
  return NextResponse.json(
    { available: Boolean(publicKey), publicKey, devices, userOnly: actor.source !== 'user' },
    { headers: NO_STORE },
  );
}

/** Turn on (or refresh) this browser's subscription. */
export async function POST(req: NextRequest) {
  if (!vapidPublicKey()) {
    return NextResponse.json({ error: 'push_unavailable', code: 'PUSH_UNAVAILABLE' }, { status: 503, headers: NO_STORE });
  }
  const g = await userActor(req);
  if (g instanceof NextResponse) return g;
  const parsed = validateBody<z.infer<typeof Subscribe>>(Subscribe, await req.json().catch(() => null));
  if (!parsed.ok) return parsed.response;
  const { endpoint, keys, locale } = parsed.data;
  if (!isAllowedPushEndpoint(endpoint) || !validPushKeys(keys.p256dh, keys.auth)) {
    return NextResponse.json({ error: 'invalid_subscription', code: 'INVALID_SUBSCRIPTION' }, { status: 400, headers: NO_STORE });
  }
  await savePanelPushSubscription(g.userId, { endpoint, p256dh: keys.p256dh, auth: keys.auth }, panelPushLocale(locale));
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}

/** Is this browser's subscription saved for the signed-in user? */
export async function PUT(req: NextRequest) {
  const g = await userActor(req);
  if (g instanceof NextResponse) return g;
  const parsed = validateBody<z.infer<typeof Status>>(Status, await req.json().catch(() => null));
  if (!parsed.ok) return parsed.response;
  const row = await prisma.panelPushSubscription.findUnique({
    where: { userId_endpoint: { userId: g.userId, endpoint: parsed.data.endpoint } },
    select: { id: true },
  });
  return NextResponse.json({ subscribed: Boolean(row) }, { headers: NO_STORE });
}

export async function DELETE(req: NextRequest) {
  const g = await userActor(req);
  if (g instanceof NextResponse) return g;
  const parsed = validateBody<z.infer<typeof Unsubscribe>>(Unsubscribe, await req.json().catch(() => null));
  if (!parsed.ok) return parsed.response;
  await deletePanelPushSubscription(g.userId, parsed.data.endpoint);
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
