import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { validateBody } from '@/lib/api/validate';
import { prisma } from '@/lib/prisma';
import { getPanelActorFromRequest } from '@/lib/auth';
import { canAccessRestaurant, canWriteRestaurant } from '@/lib/panel-access';
import { REVIEW_PROVIDERS } from '@/lib/platform-redirect-resolver';
import { isContrastRisky } from '@/lib/qr-colors';
import { QR_BATCH_MAX, isValidQrLabel, normalizeQrLabelText, qrLabelKey } from '@/lib/qr-labels';
import { qrAppUrl, reviewQrUrl } from '@/lib/qr-link';
import { dedupeQrRows } from '@/lib/qr-signature';
import { rateLimit } from '@/lib/rate-limit';
import { isExternalReviewProvider } from '@/lib/restaurant-features';
import { withServerTiming } from '@/lib/server-timing';

/** What the QR lists show of a saved code. */
const ROW_SELECT = {
  id: true,
  restaurantId: true,
  qrUrl: true,
  tableNumber: true,
  platform: true,
  serviceType: true,
  type: true,
  // Nullable: the code was made in the default black and white.
  darkColor: true,
  lightColor: true,
  createdAt: true,
} as const;

async function handleGET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getPanelActorFromRequest(req);
  if (!actor) {
    return NextResponse.json({ error: 'Yetkisiz erişim' }, { status: 401 });
  }

  const { id } = await params;

  try {
    const hasAccess = await canAccessRestaurant(actor, id);
    if (!hasAccess) {
      return NextResponse.json({ error: 'Yetkisiz erişim' }, { status: 403 });
    }

    const history = await getFeedbackQrHistory(id);
    // Stage 87 §38.167 — restaurant-scoped QR generation history;
    // cache header private 30s/120sw (QR generation periyodik, panel
    // sayfası medium-frequency view). §38.100 paterni reuse.
    return NextResponse.json(dedupeQrRows(history), {
      status: 200,
      headers: {
        'Cache-Control': 'private, s-maxage=30, stale-while-revalidate=120',
      },
    });
  } catch (error) {
    console.error('QR history fetch error:', error);
    return NextResponse.json({ error: 'QR geçmişi alınamadı' }, { status: 500 });
  }
}

async function getFeedbackQrHistory(restaurantId: string) {
  try {
    return await prisma.qrGeneration.findMany({
      where: { restaurantId, type: 'feedback' },
      orderBy: { createdAt: 'desc' },
      take: 500,
      select: ROW_SELECT,
    });
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code !== 'P2021' && code !== 'P2022') throw error;

    const legacyRows = await prisma.qrGeneration.findMany({
      where: { restaurantId },
      orderBy: { createdAt: 'desc' },
      take: 500,
      select: {
        id: true,
        restaurantId: true,
        qrUrl: true,
        tableNumber: true,
        platform: true,
        createdAt: true,
      },
    }).catch((fallbackError) => {
      if ((fallbackError as { code?: string })?.code === 'P2021') return [];
      throw fallbackError;
    });

    return legacyRows.map((row) => ({
      ...row,
      serviceType: null,
      type: 'feedback',
      darkColor: null,
      lightColor: null,
    }));
  }
}

// Server-Timing: auth, db, ratelimit, google, total (CLAUDE.md §56).
export const GET = withServerTiming(handleGET);

const HEX = /^#[0-9a-fA-F]{6}$/;

const CreateBody = z
  .object({
    /** One entry per code; null is the business's general code. */
    labels: z.array(z.string().max(60).nullable()).min(1).max(QR_BATCH_MAX),
    platform: z.enum(REVIEW_PROVIDERS).nullable().optional(),
    dark: z.string().regex(HEX).nullable().optional(),
    light: z.string().regex(HEX).nullable().optional(),
  })
  .strict();

const refuse = (status: number, code: string, error: string) => NextResponse.json({ error, code }, { status });

/**
 * POST /api/restaurants/[id]/qr/history: saves one code or a whole row of
 * table codes ("Masa 1" to "Masa 20") and returns them in the order asked.
 *
 * A code that is already in the list is not added twice. Asked for alone, it
 * takes the colours just picked; inside a row it stays as it is, so adding
 * tables 11-20 by asking for 1-20 cannot repaint the first ten.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getPanelActorFromRequest(req);
  if (!actor?.id) return refuse(401, 'UNAUTHORIZED', 'Oturumunuz sona erdi. Yeniden giriş yapın.');

  const { id } = await params;
  if (!(await canWriteRestaurant(actor, id))) {
    return refuse(403, 'FORBIDDEN', 'Bu işletme için QR oluşturma yetkiniz yok.');
  }

  const limit = await rateLimit(`qr:create:${actor.id}`, 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Çok fazla istek. Biraz bekleyip tekrar deneyin.', code: 'RATE_LIMITED' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }

  const parsed = validateBody<z.infer<typeof CreateBody>>(CreateBody, await req.json().catch(() => null));
  if (!parsed.ok) return parsed.response;
  const { data } = parsed;

  const labels: Array<string | null> = [];
  for (const raw of data.labels) {
    const label = normalizeQrLabelText(raw);
    if (raw?.trim() && !(label && isValidQrLabel(label))) {
      return refuse(400, 'INVALID_LABEL', 'Etikette harf, rakam, boşluk, tire ve alt çizgi kullanın (en çok 20 karakter).');
    }
    labels.push(label);
  }
  const platform = data.platform ?? null;
  const colours = data.dark && data.light ? { dark: data.dark.toUpperCase(), light: data.light.toUpperCase() } : null;
  if (colours && isContrastRisky(colours.dark, colours.light)) {
    return refuse(400, 'LOW_CONTRAST', 'Bu iki renk birbirine çok yakın, telefonlar kodu okuyamaz.');
  }

  try {
    const restaurant = await prisma.restaurant.findUnique({
      where: { id },
      select: { slug: true, isActive: true, externalPlatformsEnabled: true },
    });
    if (!restaurant) return refuse(404, 'NOT_FOUND', 'İşletme bulunamadı.');
    if (!restaurant.isActive) {
      return refuse(409, 'BUSINESS_PAUSED', 'Bu işletme duraklatılmış. Yeni QR için önce etkinleştirin.');
    }
    if (platform && !restaurant.externalPlatformsEnabled && isExternalReviewProvider(platform)) {
      return refuse(403, 'PLATFORM_LOCKED', 'Google dışındaki yorum sayfaları bu işletmede kapalı.');
    }

    const single = labels.length === 1;
    const colourData = { darkColor: colours?.dark ?? null, lightColor: colours?.light ?? null };

    const result = await prisma.$transaction(async (tx) => {
      const saved = await tx.qrGeneration.findMany({
        where: { restaurantId: id, type: 'feedback', platform, serviceType: null },
        orderBy: { createdAt: 'desc' },
        take: 1000,
        select: ROW_SELECT,
      });
      const byLabel = new Map<string, (typeof saved)[number]>();
      for (const row of saved) {
        const key = qrLabelKey(row.tableNumber);
        if (!byLabel.has(key)) byLabel.set(key, row);
      }

      const existing = new Set<string>();
      const missing = new Map<string, string | null>();
      for (const label of labels) {
        const key = qrLabelKey(label);
        if (byLabel.has(key)) existing.add(key);
        else if (!missing.has(key)) missing.set(key, label);
      }

      if (single && existing.size === 1) {
        const [key] = existing;
        const row = await tx.qrGeneration.update({
          where: { id: byLabel.get(key)!.id },
          data: { ...colourData, createdAt: new Date() },
          select: ROW_SELECT,
        });
        byLabel.set(key, row);
      }
      if (missing.size > 0) {
        const created = await tx.qrGeneration.createManyAndReturn({
          data: [...missing.values()].map((tableNumber) => ({
            restaurantId: id,
            type: 'feedback',
            platform,
            tableNumber,
            qrUrl: reviewQrUrl(qrAppUrl(), restaurant.slug, { table: tableNumber, platform }),
            ...colourData,
          })),
          select: ROW_SELECT,
        });
        for (const row of created) byLabel.set(qrLabelKey(row.tableNumber), row);
      }

      const rows = [...new Set(labels.map(qrLabelKey))].map((key) => byLabel.get(key)!);
      return { rows, created: missing.size, existing: existing.size };
    });

    return NextResponse.json(result, { status: result.created > 0 ? 201 : 200 });
  } catch (error) {
    console.error('[QR] codes could not be saved', {
      restaurantId: id,
      code: (error as { code?: string })?.code ?? null,
      errorName: error instanceof Error ? error.name : typeof error,
    });
    return refuse(500, 'SAVE_FAILED', 'QR kodu kaydedilemedi. Tekrar deneyin.');
  }
}
