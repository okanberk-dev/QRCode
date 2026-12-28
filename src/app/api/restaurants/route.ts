import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { applyPlanModulesForOwner, moduleSwitches } from '@/lib/plan-modules';
import { FREE_PLAN, FREE_TIER } from '@/lib/free-tier';
import { writePanelAuditLog } from '@/lib/audit-log';
import { getPanelActorFromRequest } from '@/lib/auth';
import { getScopedRestaurantIds } from '@/lib/panel-access';
import { ApiErrors } from '@/lib/api-errors';
import { validateBody } from '@/lib/api/validate';
import { checkProviderUrl, type IntegrationProvider } from '@/lib/integration-domains';
import { isValidEmail, isValidHexColor } from '@/lib/validations';
import { normalizeGoogleReviewInput } from '@/lib/restaurant-google-input';
import {
  buildRestaurantListWhere,
  loadRestaurantListPage,
  parseRestaurantListQuery,
} from '@/lib/admin-restaurants-list';
import {
  businessLimitMessage,
  getOwnerBusinessLimit,
  isBusinessLimitReached,
  ownerBusinessCount,
} from '@/lib/plan-limits';
import { loadPublicRestaurant } from '@/lib/public-restaurant';
import { withServerTiming } from '@/lib/server-timing';

// Stage 28 §38.104 Fix A2 — admin restaurants list cross-tab refresh edge cache.
// Restaurant mutation rare (admin POST/PATCH/DELETE always-fresh, no cache
// directive). 30s fresh + 2min SWR window cross-tab admin tab'ları + page
// reload'larda CDN edge'den döner. `private` directive admin token-isolated
// (CLAUDE.md §38.102 Stage 26 `/api/admin/me` paterni reuse).
const ADMIN_LIST_CACHE_HEADER = 'private, s-maxage=30, stale-while-revalidate=120';

// Field → provider mapping for the eight platform URLs accepted by POST.
// Lets us run the same `checkProviderUrl` hard-error gate the integration
// settings UI uses (CLAUDE.md §19.4) on the create path too — a malicious
// or sloppy owner can't seed the public review surface with a `javascript:`
// or off-domain URL that later flows into `window.location.href`.
const URL_PROVIDER_MAP: Record<string, IntegrationProvider> = {
  googleReviewUrl: 'google',
  yemekSepetiUrl: 'yemeksepeti',
  getirYemekUrl: 'getir',
  trendyolYemekUrl: 'trendyol_go',
  tripAdvisorUrl: 'tripadvisor',
  airbnbUrl: 'airbnb',
  bookingUrl: 'booking',
  yandexUrl: 'yandex',
};

// POST body schema. CLAUDE.md §28.3.1 + §40.5 — `.strict()` mass-assignment
// koruması; tanımlı dışındaki field'lar 400 ile reddedilir. Detaylı
// validation (hex color, email, platform URL provider check) runtime'da
// devam eder — Zod sadece shape + length cap'leri uygular.
const RestaurantPostBody = z
  .object({
    name: z.string().trim().min(1, 'Ad zorunludur').max(200),
    slug: z
      .string()
      .trim()
      .min(1, 'Slug zorunludur')
      .max(60)
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        'Slug sadece küçük harf, rakam ve tire içerebilir',
      ),
    category: z.string().trim().max(100).optional().nullable(),
    address: z.string().trim().max(500).optional().nullable(),
    city: z.string().trim().max(100).optional().nullable(),
    kvkkText: z.string().max(5000).optional().nullable(),
    phone: z.string().max(50).optional().nullable(),
    googlePlaceId: z.string().max(200).optional().nullable(),
    googleReviewUrl: z.string().max(500).optional().nullable(),
    notificationEmail: z.string().max(256).optional().nullable(),
    primaryColor: z.string().max(9).optional().nullable(),
    getirYemekUrl: z.string().max(500).optional().nullable(),
    yemekSepetiUrl: z.string().max(500).optional().nullable(),
    trendyolYemekUrl: z.string().max(500).optional().nullable(),
    tripAdvisorUrl: z.string().max(500).optional().nullable(),
    airbnbUrl: z.string().max(500).optional().nullable(),
    bookingUrl: z.string().max(500).optional().nullable(),
    yandexUrl: z.string().max(500).optional().nullable(),
    userId: z.string().max(100).nullable().optional(),
  })
  .strict();

// GET /api/restaurants - List all restaurants (admin) or get by slug (public)
async function handleGET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const slug = searchParams.get('slug');

  // Public lookup by slug: what /r/[slug] shows (the page itself reads it on
  // the server). Rarely changes, so a minute of cache is fine (§19.3).
  if (slug) {
    try {
      const restaurant = await loadPublicRestaurant(slug);
      if (!restaurant) return ApiErrors.notFound('İşletme bulunamadı');
      return NextResponse.json(restaurant, {
        headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
      });
    } catch (error) {
      const err = error as { code?: string; message?: string };
      console.error('Restaurant lookup error:', {
        slug,
        code: err?.code,
        message: err?.message,
      });
      return ApiErrors.internalError('Sunucu hatası');
    }
  }

  // Admin: List all restaurants
  const actor = await getPanelActorFromRequest(req);
  if (!actor) {
    return ApiErrors.unauthorized();
  }

  try {
    const { searchParams: adminParams } = new URL(req.url);
    // Parsing, scoping and the full-row page live in src/lib/admin-restaurants-list.ts
    // so the server-rendered /admin/restaurants page returns the same rows.
    const query = parseRestaurantListQuery(adminParams);
    const { page, limit, skip } = query;
    const scopedIds = await getScopedRestaurantIds(actor);
    const where = await buildRestaurantListWhere(query, scopedIds);

    // `fields=options`: callers that only fill a picker (id + name) get the
    // same {data, meta} envelope, scope and filters, without the per-row
    // relation counts, the rating groupBy and the wide column set.
    if (adminParams.get('fields') === 'options') {
      const [options, optionsTotal] = await prisma.$transaction([
        prisma.restaurant.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
          select: { id: true, name: true, slug: true, isActive: true, category: true },
        }),
        prisma.restaurant.count({ where }),
      ]);
      return NextResponse.json(
        {
          data: options,
          meta: { total: optionsTotal, page, limit, totalPages: Math.ceil(optionsTotal / limit) },
        },
        { headers: { 'Cache-Control': ADMIN_LIST_CACHE_HEADER } },
      );
    }

    const { data: enriched, total } = await loadRestaurantListPage(where, query);

    return NextResponse.json(
      {
        data: enriched,
        meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
      },
      { headers: { 'Cache-Control': ADMIN_LIST_CACHE_HEADER } },
    );
  } catch (error) {
    console.error('Failed to fetch restaurants:', error);
    return ApiErrors.internalError('İşletmeler çekilemedi');
  }
}

// POST /api/restaurants - Create a new restaurant (admin only)
export async function POST(req: NextRequest) {
  const actor = await getPanelActorFromRequest(req);
  if (!actor) {
    return ApiErrors.unauthorized();
  }

  // Allowlist, blocklist değil. Eskiden yalnızca `manager` reddediliyordu;
  // `team_member` (viewer dahil) ve admin `staff` bu daldan geçip `ownerUserId`
  // hiçbir branch'te set edilmediği için SAHIPSIZ (orphan) ama public/canlı bir
  // işletme yaratabiliyordu (/r/<slug> yayında, owner listesinde görünmez).
  // Owner panel CTA'sı zaten team_member'a gizli — backend artık UI ile eşit.
  if (actor.role !== 'restaurant_owner' && actor.role !== 'superadmin') {
    return ApiErrors.forbidden('Bu işlem için yetkiniz yok');
  }

  try {
    // CLAUDE.md §28.3.1 + §40.5 — `validateBody` + `.strict()` Zod schema.
    // Tanımsız field'lar 400 ile reddedilir (mass assignment koruması).
    // Hex color / email / platform URL check'leri runtime'da devam eder.
    const raw = await req.json().catch(() => null);
    const parsed = validateBody<z.infer<typeof RestaurantPostBody>>(RestaurantPostBody, raw);
    if (!parsed.ok) return parsed.response;
    const {
      name,
      slug,
      category,
      address,
      city,
      kvkkText,
      phone,
      googlePlaceId,
      googleReviewUrl,
      notificationEmail,
      primaryColor,
      getirYemekUrl,
      yemekSepetiUrl,
      trendyolYemekUrl,
      tripAdvisorUrl,
      airbnbUrl,
      bookingUrl,
      yandexUrl,
      userId: bodyUserId,
    } = parsed.data;

    const normalizedGoogle = normalizeGoogleReviewInput(
      typeof googlePlaceId === 'string' && googlePlaceId.trim()
        ? googlePlaceId
        : googleReviewUrl,
    );
    const platformUrlBody = {
      ...parsed.data,
      googleReviewUrl: normalizedGoogle.googleReviewUrl,
    };

    // Validate every platform URL on hard-error severity. Warnings (homepage
    // / not_review_link) pass through the same way the IntegrationCard UI
    // allows them — we only want to block clearly malicious or wrong-domain
    // values here (`wrong_protocol`, `wrong_domain`, `invalid_url`).
    for (const [field, provider] of Object.entries(URL_PROVIDER_MAP)) {
      const value = platformUrlBody[field as keyof typeof platformUrlBody];
      if (typeof value !== 'string' || !value.trim()) continue;
      const result = checkProviderUrl(provider, value);
      if (!result.ok && result.severity === 'error') {
        return ApiErrors.badRequest(
          `${field} geçersiz: ${result.reason}`,
          'INVALID_PLATFORM_URL',
        );
      }
    }

    // primaryColor — must be a hex color. Without this gate an admin could
    // create a restaurant whose primaryColor is an XSS / CSS-injection-shaped
    // value that the public surface echoes into inline styles. PUT had this
    // gate (CLAUDE.md §37.2 E); POST was missing it — drift fix.
    if (primaryColor !== undefined && primaryColor !== null && primaryColor !== '') {
      if (!isValidHexColor(primaryColor)) {
        return ApiErrors.badRequest('Geçersiz renk kodu (#RGB veya #RRGGBB)', 'INVALID_PRIMARY_COLOR');
      }
    }

    // notificationEmail — when set must be a real e-mail capped at 256 chars.
    // Mirrors PUT validation. Without this gate ops/error notification
    // recipients could be arbitrary text injected at create time.
    if (notificationEmail !== undefined && notificationEmail !== null && notificationEmail !== '') {
      if (typeof notificationEmail !== 'string' || !isValidEmail(notificationEmail) || notificationEmail.length > 256) {
        return ApiErrors.badRequest('Geçerli bir bildirim e-postası girin', 'INVALID_NOTIFICATION_EMAIL');
      }
    }

    // Resolve owner. Owners assign to themselves. Superadmin may pass a
    // userId to attach the restaurant to a customer; omitting userId yields
    // an orphan (unassigned) restaurant — logged for audit.
    let ownerUserId: string | null = null;
    if (actor.role === 'restaurant_owner') {
      ownerUserId = actor.id;
      // Plan business limit (CLAUDE.md §15.2). Admins are not capped.
      const limit = await getOwnerBusinessLimit(actor.id);
      if (limit && isBusinessLimitReached(await ownerBusinessCount(actor.id), limit.maxBusinesses)) {
        return NextResponse.json(
          {
            error: businessLimitMessage(limit, 'tr'),
            errorEn: businessLimitMessage(limit, 'en'),
            code: 'PLAN_BUSINESS_LIMIT',
            maxBusinesses: limit.maxBusinesses,
          },
          { status: 403 },
        );
      }
    } else if (actor.role === 'superadmin') {
      if (bodyUserId === null || bodyUserId === undefined || bodyUserId === '') {
        ownerUserId = null;
        console.warn('[RESTAURANTS_POST] Creating orphan restaurant', { admin: actor.id, slug });
      } else {
        if (typeof bodyUserId !== 'string') {
          return ApiErrors.badRequest('Geçersiz userId', 'INVALID_USER_ID');
        }
        const user = await prisma.user.findUnique({ where: { id: bodyUserId }, select: { id: true } });
        if (!user) {
          return ApiErrors.badRequest('Belirtilen kullanıcı bulunamadı', 'INVALID_USER_ID');
        }
        ownerUserId = bodyUserId;
      }
    }

    // Check duplicate slug — explicit select (CLAUDE.md §14.1) so a column
    // drift can't P2022 the create path, and base64 image columns aren't
    // pulled just to test existence.
    const existing = await prisma.restaurant.findUnique({ where: { slug }, select: { id: true } });
    if (existing) {
      return ApiErrors.conflict('Bu slug zaten kullanılıyor');
    }

    const restaurant = await prisma.restaurant.create({
      data: {
        name,
        slug,
        category: category || 'Restoran',
        address: address || null,
        city: typeof city === 'string' && city.trim() ? city.trim() : null,
        kvkkText: typeof kvkkText === 'string' && kvkkText.trim() ? kvkkText : null,
        phone: phone || null,
        googlePlaceId: normalizedGoogle.googlePlaceId,
        googleReviewUrl: normalizedGoogle.googleReviewUrl,
        notificationEmail: notificationEmail || null,
        primaryColor: primaryColor || '#C6F24E',
        getirYemekUrl: getirYemekUrl || null,
        yemekSepetiUrl: yemekSepetiUrl || null,
        trendyolYemekUrl: trendyolYemekUrl || null,
        tripAdvisorUrl: tripAdvisorUrl || null,
        airbnbUrl: airbnbUrl || null,
        bookingUrl: bookingUrl || null,
        yandexUrl: yandexUrl || null,
        userId: ownerUserId,
      },
    });

    // A new branch gets the modules of the owner's plan (§5.2), and the
    // create is audited like the other business writes (§37.2 C).
    if (ownerUserId) {
      const applied = await applyPlanModulesForOwner(ownerUserId).catch((err) => {
        console.error('[restaurants:create] plan modules not applied', {
          restaurantId: restaurant.id,
          error: (err as Error).message,
        });
        return -1;
      });
      // No plan manages modules: a free-plan owner's business starts with the
      // free plan's switches (only Google, no paid modules, §15.2). Other
      // businesses of the owner are left as they are.
      if (applied === 0) {
        const owner = await prisma.user.findUnique({ where: { id: ownerUserId }, select: { plan: true } });
        if (owner?.plan === FREE_PLAN) {
          await prisma.restaurant
            .update({
              where: { id: restaurant.id },
              data: { ...moduleSwitches(FREE_TIER.moduleKeys), menuPublished: false },
            })
            .catch((err) =>
              console.error('[restaurants:create] free plan switches not applied', {
                restaurantId: restaurant.id,
                error: (err as Error).message,
              }),
            );
        }
      }
    }
    await writePanelAuditLog(
      actor,
      actor.source === 'admin' ? 'admin.restaurants.create' : 'restaurant.create',
      ownerUserId ?? restaurant.id,
      { restaurantId: restaurant.id, name: restaurant.name, slug: restaurant.slug },
    ).catch(() => undefined);

    return NextResponse.json(restaurant, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return ApiErrors.conflict('Bu slug zaten kullanılıyor');
    }
    // CLAUDE.md §37.7 — PII-safe error logging.
    console.error('[restaurants:create] failed', {
      actorId: actor.id,
      errorName: error instanceof Error ? error.name : 'unknown',
      errorMessage: error instanceof Error ? error.message.slice(0, 200) : 'non-error',
    });
    return ApiErrors.internalError('İşletme oluşturulamadı');
  }
}

// Server-Timing: auth, db, ratelimit, google, total (CLAUDE.md §56).
export const GET = withServerTiming(handleGET);
