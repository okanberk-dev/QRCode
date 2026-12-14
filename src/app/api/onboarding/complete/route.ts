import { NextRequest, NextResponse, after } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getPanelActorFromRequest } from '@/lib/auth';
import { validateBody } from '@/lib/api/validate';
import { sectorIdToLabel } from '@/lib/sectors';
import { ensureOnboardingConsents } from '@/lib/legal/consent';
import { isSupportedLegalLocale, type LegalLocale } from '@/lib/legal/keys';
import { getClientIp } from '@/lib/rate-limit';
import { ApiErrors } from '@/lib/api-errors';
import { googlePlacesConfigured, googleReviewUrlFromPlaceId } from '@/lib/google-business';
import { isValidPlacesApiId, verifyPlaceId } from '@/lib/google-places';
import { reportPlacesFailure } from '@/lib/google-places-budget';
import { ensureFirstQr, sendFirstQrEmail } from '@/lib/onboarding/first-qr';

export const dynamic = 'force-dynamic';

// CLAUDE.md §28.3.1 + §40.5 — bilinen field'lar Zod ile validate, geri kalanı
// `.passthrough()` ile JSON storage'a iletilir (wizard form state ileride
// field eklerse schema güncellemeden çalışır). `.strict()` burada DEĞİL —
// onboarding wizard'ı kırar; mass assignment koruması ise OnboardingProgress
// tablosunun yalnız `data: Json` kolonu olmasıyla doğal sınırlı (Restaurant
// veya User tablolarına yazma yok).
const OnboardingCompleteBody = z
  .object({
    bizName: z.string().trim().max(200).optional(),
    sector: z.string().trim().max(80).optional(),
    city: z.string().trim().max(100).optional(),
    locale: z.string().max(10).optional(),
    // The Google listing picked in the first step (Places search row). Only
    // the Place ID is kept as Google data; name and address were confirmed by
    // the owner in the form and are their own business data from here on.
    placeId: z.string().trim().max(512).nullable().optional(),
    address: z.string().trim().max(300).nullable().optional(),
  })
  .passthrough();

/** First-QR e-mail outcome shown on the wizard's last step. */
type FirstQrEmailState = 'sent' | 'pending' | 'failed' | 'skipped';

/** How long the request waits for the e-mail before answering "on its way". */
const FIRST_QR_EMAIL_WAIT_MS = 6000;

/**
 * Link the picked Google listing: the ID-only Places call (free SKU) confirms
 * it is a place, the same rule as places/select. Any doubt → not linked; the
 * owner can link it later on the platforms page. Without a Places key only the
 * shape check applies (local dev).
 */
async function verifiedPlaceId(raw: unknown): Promise<string | null> {
  if (typeof raw !== 'string' || !isValidPlacesApiId(raw)) return null;
  if (!googlePlacesConfigured()) return raw;
  const result = await verifyPlaceId(raw);
  if (result.ok) return raw;
  if (result.code !== 'NOT_FOUND') {
    reportPlacesFailure(
      { code: result.code, status: result.status, googleStatus: result.googleStatus, reason: result.reason },
      'select',
    );
  }
  return null;
}

export async function POST(req: NextRequest) {
  const actor = await getPanelActorFromRequest(req);
  if (!actor || actor.source !== 'user') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  // Same allowlist as POST /api/restaurants: this endpoint auto-creates a
  // PUBLIC restaurant owned by the caller, so a team_member (incl. viewer)
  // must not be able to mint an orphan live business via onboarding.
  if (actor.role !== 'restaurant_owner') {
    return ApiErrors.forbidden('Bu işlem için yetkiniz yok');
  }

  // Body opsiyonel — finish-later akışında boş POST kabul edilir.
  // Boş body durumunda validate atla — eski davranış intact.
  let body: Record<string, unknown> = {};
  let raw: unknown = null;
  try {
    raw = await req.json();
  } catch {
    /* optional */
  }
  if (raw && typeof raw === 'object') {
    // Size cap (audit §38.B) — `.passthrough()` forwards arbitrary wizard
    // state into the JSON column; bound it so an authenticated user can't
    // stuff a multi-MB blob into onboarding_progress.data.
    if (JSON.stringify(raw).length > 50_000) {
      return NextResponse.json({ error: 'payload_too_large' }, { status: 413 });
    }
    const parsed = validateBody<z.infer<typeof OnboardingCompleteBody>>(OnboardingCompleteBody, raw);
    if (!parsed.ok) return parsed.response;
    body = parsed.data as Record<string, unknown>;
  }
  const dataJson: Prisma.InputJsonValue | undefined =
    Object.keys(body).length > 0 ? (body as Prisma.InputJsonValue) : undefined;

  const row = await prisma.onboardingProgress.upsert({
    where: { userId: actor.id },
    create: {
      userId: actor.id,
      step: 5,
      ...(dataJson === undefined ? {} : { data: dataJson }),
      completedAt: new Date(),
    },
    update: {
      completedAt: new Date(),
      ...(dataJson === undefined ? {} : { data: dataJson }),
    },
  });

  const bodyObj = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const bizNameRaw = typeof bodyObj.bizName === 'string' ? bodyObj.bizName.trim() : '';
  const sector = typeof bodyObj.sector === 'string' ? bodyObj.sector.trim() : '';
  const city = typeof bodyObj.city === 'string' ? bodyObj.city.trim() : '';
  const address = typeof bodyObj.address === 'string' ? bodyObj.address.trim() : '';
  const mailLocale: 'tr' | 'en' = typeof bodyObj.locale === 'string' && bodyObj.locale.toLowerCase() === 'en' ? 'en' : 'tr';

  // Auto-create restaurant ONLY if onboarding data has business name filled in.
  // Skip/finish-later without filling name → no restaurant created.
  let createdRestaurantId: string | null = null;
  let business: { id: string; slug: string; name: string; googleLinked: boolean } | null = null;
  if (bizNameRaw.length >= 2) {
    const existing = await prisma.restaurant.findFirst({
      where: { userId: actor.id },
      orderBy: { createdAt: 'asc' },
      select: { id: true, slug: true, name: true, googlePlaceId: true, googleReviewUrl: true },
    });
    if (existing) {
      let googleLinked = Boolean(existing.googlePlaceId || existing.googleReviewUrl);
      // Returning to the wizard: a listing picked now fills an EMPTY Google
      // link only; an existing link is changed on the platforms page.
      if (!googleLinked) {
        const placeId = await verifiedPlaceId(bodyObj.placeId);
        if (placeId) {
          await prisma.restaurant.update({
            where: { id: existing.id },
            data: { googlePlaceId: placeId, googleReviewUrl: googleReviewUrlFromPlaceId(placeId), googleEnabled: true },
          });
          googleLinked = true;
        }
      }
      business = { id: existing.id, slug: existing.slug, name: existing.name, googleLinked };
    } else {
      const baseSlug = slugify(bizNameRaw) || 'restoran';
      const similar = await prisma.restaurant.findMany({
        where: { slug: { startsWith: baseSlug } },
        select: { slug: true },
      });
      const taken = new Set(similar.map((s) => s.slug));
      let finalSlug = baseSlug;
      let counter = 1;
      while (taken.has(finalSlug)) {
        finalSlug = `${baseSlug}-${counter++}`;
      }
      const placeId = await verifiedPlaceId(bodyObj.placeId);
      const created = await prisma.restaurant.create({
        data: {
          name: bizNameRaw,
          slug: finalSlug,
          userId: actor.id,
          category: sectorIdToLabel(sector),
          primaryColor: '#C6F24E',
          ...(address ? { address } : city ? { address: city } : {}),
          ...(city ? { city } : {}),
          ...(placeId
            ? { googlePlaceId: placeId, googleReviewUrl: googleReviewUrlFromPlaceId(placeId), googleEnabled: true }
            : {}),
        },
        select: { id: true, slug: true, name: true },
      });
      createdRestaurantId = created.id;
      business = { id: created.id, slug: created.slug, name: created.name, googleLinked: placeId !== null };
    }
  }

  // First QR (CLAUDE.md §19.5): record the default QR of the business and,
  // for a business created just now, e-mail the owner the print-ready card.
  // The request waits a few seconds so the last step can say "sent"; a slower
  // send finishes after the response.
  let firstQrEmail: FirstQrEmailState = 'skipped';
  let emailTo: string | null = null;
  if (business) {
    await ensureFirstQr(business);
    if (createdRestaurantId) {
      const owner = await prisma.user.findUnique({
        where: { id: actor.id },
        select: { email: true, name: true },
      });
      if (owner?.email) {
        emailTo = owner.email;
        const sending = sendFirstQrEmail({
          to: owner.email,
          firstName: owner.name,
          restaurantName: business.name,
          restaurantId: business.id,
          slug: business.slug,
          userId: actor.id,
          hasGoogleLink: business.googleLinked,
          locale: mailLocale,
        });
        let timer: ReturnType<typeof setTimeout> | undefined;
        const outcome = await Promise.race<FirstQrEmailState>([
          sending.then((ok) => (ok ? 'sent' : 'failed')),
          new Promise<FirstQrEmailState>((resolve) => {
            timer = setTimeout(() => resolve('pending'), FIRST_QR_EMAIL_WAIT_MS);
          }),
        ]);
        if (timer) clearTimeout(timer);
        firstQrEmail = outcome;
        if (outcome === 'pending') {
          after(async () => {
            await sending;
          });
        }
      }
    }
  }

  // Stage 31b §38.108 — Onboarding consent backfill (skip-if-already-recorded).
  // Register flow (4 checkbox UI) zaten log atıyor; bu helper yalnızca eksik
  // belgeler için yazar. Google sign-in akışı LegalConsent oluşturmuyor —
  // onboarding/complete bu boşluğu kapatır. Fire-and-forget; helper içinde
  // try/catch fail-soft (CLAUDE.md §21.27 paterni).
  {
    const ua = req.headers.get('user-agent');
    const localeCandidate =
      typeof bodyObj.locale === 'string' ? bodyObj.locale.toLowerCase() : 'tr';
    const consentLocale: LegalLocale = isSupportedLegalLocale(localeCandidate)
      ? localeCandidate
      : 'tr';
    void ensureOnboardingConsents({
      userId: actor.id,
      locale: consentLocale,
      ipAddress: getClientIp(req.headers) ?? null,
      userAgent: ua,
    });
  }

  return NextResponse.json({
    step: row.step,
    completedAt: row.completedAt,
    createdRestaurantId,
    business,
    firstQrEmail,
    emailTo,
  });
}

function slugify(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[çÇ]/g, 'c')
    .replace(/[ğĞ]/g, 'g')
    .replace(/[ıİ]/g, 'i')
    .replace(/[öÖ]/g, 'o')
    .replace(/[şŞ]/g, 's')
    .replace(/[üÜ]/g, 'u')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}
