// Customer sign-out (CLAUDE.md §61). `{ all: true }` signs out every device.
// The account's cards leave this phone too: signed out, /hesap would show
// them to the next person who picks it up.
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { clearCustomerCookie, getCustomerFromRequest } from '@/lib/customer-auth';
import { refuseCrossSite } from '@/lib/customer-route';
import { clearCardCookie } from '@/lib/loyalty-device';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const crossSite = refuseCrossSite(req);
  if (crossSite) return crossSite;
  const body = (await req.json().catch(() => ({}))) as { all?: unknown };
  const account = await getCustomerFromRequest(req);
  const cards = account
    ? await prisma.loyaltyMember.findMany({
        where: { customerAccountId: account.id },
        select: { cardToken: true, program: { select: { slug: true } } },
      })
    : [];
  if (account && body?.all === true) {
    await prisma.customerAccount.update({ where: { id: account.id }, data: { tokenVersion: { increment: 1 } } });
  }
  const res = NextResponse.json({ ok: true, cards: cards.map((card) => card.cardToken) }, { headers: { 'Cache-Control': 'private, no-store' } });
  clearCustomerCookie(res);
  for (const card of cards) clearCardCookie(res, card.program.slug);
  return res;
}
