// A5 print PDF of a business's default QR card (no table label, no platform):
// the same file the onboarding e-mail attaches (src/lib/onboarding/first-qr.ts).
// Read-only: does not touch the QR history.

import { NextRequest, NextResponse } from 'next/server';
import { getPanelActorFromRequest } from '@/lib/auth';
import { canAccessRestaurant } from '@/lib/panel-access';
import { prisma } from '@/lib/prisma';
import { rateLimit } from '@/lib/rate-limit';
import { buildQrPrintFiles, qrFileStem } from '@/lib/onboarding/first-qr';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getPanelActorFromRequest(req);
  if (!actor) return NextResponse.json({ error: 'Yetkisiz erişim' }, { status: 401 });

  const { id } = await params;
  if (!(await canAccessRestaurant(actor, id))) {
    return NextResponse.json({ error: 'Yetkisiz erişim' }, { status: 403 });
  }

  const limit = await rateLimit(`qr:pdf:${actor.id}`, 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Çok fazla istek. Lütfen biraz bekleyin.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }

  const restaurant = await prisma.restaurant.findUnique({
    where: { id },
    select: { name: true, slug: true, isActive: true },
  });
  if (!restaurant) return NextResponse.json({ error: 'İşletme bulunamadı' }, { status: 404 });
  if (!restaurant.isActive) {
    return NextResponse.json({ error: 'Bu işletme pasif durumda.' }, { status: 409 });
  }

  const locale = new URL(req.url).searchParams.get('locale') === 'en' ? 'en' : 'tr';
  try {
    const { pdf } = await buildQrPrintFiles({ restaurantName: restaurant.name, slug: restaurant.slug, locale });
    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Length': String(pdf.length),
        'Content-Disposition': `attachment; filename="${qrFileStem(restaurant.slug)}.pdf"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('[qr pdf] render failed', {
      restaurantId: id,
      errorName: err instanceof Error ? err.name : typeof err,
    });
    return NextResponse.json({ error: 'PDF oluşturulamadı.' }, { status: 500 });
  }
}
