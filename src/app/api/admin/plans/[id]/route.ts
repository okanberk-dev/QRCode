import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ApiErrors } from '@/lib/api-errors';
import { getAdminFromRequest } from '@/lib/auth';
import { writeAdminAuditLog } from '@/lib/audit-log';
import { revalidatePricing } from '@/lib/marketing-revalidate';
import { normalizeModuleKeys } from '@/lib/plan-modules-catalog';
import { applyPlanModulesForPlan } from '@/lib/plan-modules';
import { toAdminRow } from '@/lib/subscription-plans';


/** Optional positive whole number (extra-business fields); '' / null / ≤ 0 = null. */
function optionalPositiveInt(value: unknown, max: number): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 ? Math.min(max, Math.floor(n)) : null;
}

export const dynamic = 'force-dynamic';

const ALLOWED_PERIODS = new Set(['month', 'year', 'one-time']);
const ALLOWED_DISCOUNT_TYPES = new Set(['percent', 'fixed']);
// CLAUDE.md §44 — 'paynkolay' = owner pays by card (TRY price required).
const ALLOWED_PAYMENT_PROVIDERS = new Set(['manual', 'paynkolay']);

function asString(v: unknown, max = 1000): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}
function asInt(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.trunc(v);
  if (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v))) {
    return Math.trunc(Number(v));
  }
  return null;
}
function asStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((s) => (typeof s === 'string' ? s.trim() : ''))
    .filter((s) => s.length > 0)
    .slice(0, 30);
}

// Stored values the PATCH may change; read before the update for the module
// comparison and the audit before/after (§14.1 explicit select).
const PLAN_AUDIT_SELECT = {
  nameTr: true,
  nameEn: true,
  descriptionTr: true,
  descriptionEn: true,
  priceTry: true,
  priceUsd: true,
  priceYearlyTry: true,
  priceYearlyUsd: true,
  period: true,
  featuresTr: true,
  featuresEn: true,
  buttonTextTr: true,
  buttonTextEn: true,
  buttonHref: true,
  isActive: true,
  isFeatured: true,
  sortOrder: true,
  discountActive: true,
  discountType: true,
  discountValue: true,
  discountLabelTr: true,
  discountLabelEn: true,
  paymentProvider: true,
  moduleKeys: true,
  modulesManaged: true,
  maxBusinesses: true,
  extraBusinessPriceTry: true,
  extraBusinessPriceUsd: true,
  maxExtraBusinesses: true,
  contactSales: true,
} as const;

/** Same module list, ignoring order, duplicates and unknown keys. */
function sameModuleKeys(a: unknown, b: unknown): boolean {
  return normalizeModuleKeys(a).join(',') === normalizeModuleKeys(b).join(',');
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await getAdminFromRequest(req);
  if (!admin) return ApiErrors.unauthorized();
  if (admin.role !== 'superadmin') return ApiErrors.forbidden();

  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data: Record<string, any> = {};
  const errors: string[] = [];

  if (body.nameTr !== undefined) {
    const v = asString(body.nameTr, 80);
    if (!v) errors.push('TR ad boş olamaz.');
    else data.nameTr = v;
  }
  if (body.nameEn !== undefined) {
    const v = asString(body.nameEn, 80);
    if (!v) errors.push('EN ad boş olamaz.');
    else data.nameEn = v;
  }
  if (body.descriptionTr !== undefined) {
    const v = asString(body.descriptionTr, 500);
    if (!v) errors.push('TR açıklama boş olamaz.');
    else data.descriptionTr = v;
  }
  if (body.descriptionEn !== undefined) {
    const v = asString(body.descriptionEn, 500);
    if (!v) errors.push('EN açıklama boş olamaz.');
    else data.descriptionEn = v;
  }
  if (body.priceTry !== undefined) {
    const p = asInt(body.priceTry);
    if (p == null || p < 0) errors.push('TRY fiyatı geçersiz.');
    else data.priceTry = p;
  }
  if (body.priceUsd !== undefined) {
    const p = asInt(body.priceUsd);
    data.priceUsd = p != null && p >= 0 ? p : null;
  }
  // Yıllık fiyat override (CLAUDE.md §15.2). null/undefined ise public
  // sayfa formula fallback (aylık × 12 × 0.8) uygular.
  if (body.priceYearlyTry !== undefined) {
    const p = asInt(body.priceYearlyTry);
    data.priceYearlyTry = p != null && p >= 0 ? p : null;
  }
  if (body.priceYearlyUsd !== undefined) {
    const p = asInt(body.priceYearlyUsd);
    data.priceYearlyUsd = p != null && p >= 0 ? p : null;
  }
  if (body.period !== undefined) {
    const period = asString(body.period, 20);
    if (!ALLOWED_PERIODS.has(period)) errors.push('Geçersiz periyot.');
    else data.period = period;
  }
  if (body.featuresTr !== undefined) data.featuresTr = asStringArray(body.featuresTr);
  if (body.featuresEn !== undefined) data.featuresEn = asStringArray(body.featuresEn);
  if (body.buttonTextTr !== undefined) data.buttonTextTr = asString(body.buttonTextTr, 60) || 'Başla';
  if (body.buttonTextEn !== undefined) data.buttonTextEn = asString(body.buttonTextEn, 60) || 'Start';
  if (body.buttonHref !== undefined) data.buttonHref = asString(body.buttonHref, 200) || '/auth/register';
  if (typeof body.isActive === 'boolean') data.isActive = body.isActive;
  if (typeof body.isFeatured === 'boolean') data.isFeatured = body.isFeatured;
  if (body.sortOrder !== undefined) {
    const o = asInt(body.sortOrder);
    if (o != null) data.sortOrder = o;
  }
  if (typeof body.discountActive === 'boolean') data.discountActive = body.discountActive;
  if (body.discountType !== undefined) {
    const t = asString(body.discountType, 16);
    data.discountType = t && ALLOWED_DISCOUNT_TYPES.has(t) ? t : null;
  }
  if (body.discountValue !== undefined) {
    const v = asInt(body.discountValue);
    data.discountValue = v != null && v >= 0 ? v : null;
  }
  if (body.discountLabelTr !== undefined) {
    data.discountLabelTr = asString(body.discountLabelTr, 40) || null;
  }
  if (body.discountLabelEn !== undefined) {
    data.discountLabelEn = asString(body.discountLabelEn, 40) || null;
  }

  // ── Payment provider routing (CLAUDE.md §44, Stage 140 §38.220) ──
  if (body.paymentProvider !== undefined) {
    const provider = asString(body.paymentProvider, 20);
    if (!ALLOWED_PAYMENT_PROVIDERS.has(provider)) {
      errors.push('Geçersiz ödeme sağlayıcı.');
    } else {
      data.paymentProvider = provider;
    }
  }
  if (body.moduleKeys !== undefined) data.moduleKeys = normalizeModuleKeys(body.moduleKeys);
  if (body.modulesManaged !== undefined) data.modulesManaged = body.modulesManaged === true;
  if (body.maxBusinesses !== undefined) {
    const n = Number(body.maxBusinesses);
    data.maxBusinesses = body.maxBusinesses === null || body.maxBusinesses === '' || !Number.isFinite(n) || n < 1
      ? null
      : Math.min(1000, Math.floor(n));
  }

  // Extra businesses on top of the limit (CLAUDE.md §15.2).
  if (body.extraBusinessPriceTry !== undefined) data.extraBusinessPriceTry = optionalPositiveInt(body.extraBusinessPriceTry, 100000);
  if (body.extraBusinessPriceUsd !== undefined) data.extraBusinessPriceUsd = optionalPositiveInt(body.extraBusinessPriceUsd, 10000);
  if (body.maxExtraBusinesses !== undefined) data.maxExtraBusinesses = optionalPositiveInt(body.maxExtraBusinesses, 1000);
  // Contact-sales plan (Franchise, CLAUDE.md §15.2): no public price, no card payment.
  if (body.contactSales !== undefined) data.contactSales = body.contactSales === true;
  if (errors.length) return NextResponse.json({ error: errors.join(' ') }, { status: 400 });

  try {
    const before = await prisma.subscriptionPlan.findUnique({ where: { id }, select: PLAN_AUDIT_SELECT });
    if (!before) return ApiErrors.notFound('Plan bulunamadı');

    const nextContact = data.contactSales !== undefined ? data.contactSales : before.contactSales;
    const nextProvider = data.paymentProvider !== undefined ? data.paymentProvider : before.paymentProvider;
    const touchesSale = data.contactSales !== undefined || data.paymentProvider !== undefined;
    if (touchesSale && nextContact && nextProvider === 'paynkolay') {
      return NextResponse.json(
        { error: 'Görüşmeli paket kartla ödenemez; ödeme sağlayıcısını "manual" seçin.' },
        { status: 400 },
      );
    }

    // A card plan on sale needs its own TL price (Genel, the retired plan, has none: it stays off sale).
    const nextPriceTry = data.priceTry !== undefined ? data.priceTry : before.priceTry;
    const nextActive = data.isActive !== undefined ? data.isActive : before.isActive;
    if (
      (touchesSale || data.priceTry !== undefined || data.isActive !== undefined) &&
      nextActive && !nextContact && nextProvider === 'paynkolay' && !(nextPriceTry > 0)
    ) {
      return NextResponse.json(
        { error: 'Kartla ödenen paket satışa açılırken aylık TL fiyatı zorunlu.' },
        { status: 400 },
      );
    }

    // Subscribers who pay for extra businesses renew with the same number: the
    // add-on cannot drop below what they use or lose its lira price (renewals
    // would have no amount to charge).
    // A contact-sales or uncapped plan (Franchise) has no extra-business
    // add-on to renew: an admin bills it, so the guard does not apply.
    const nextMaxBusinesses = data.maxBusinesses !== undefined ? data.maxBusinesses : before.maxBusinesses;
    if (
      !nextContact &&
      nextMaxBusinesses != null &&
      (data.maxExtraBusinesses !== undefined || data.extraBusinessPriceTry !== undefined)
    ) {
      const inUse = await prisma.billingSubscription.aggregate({
        where: { subscriptionPlanId: id, status: { in: ['active', 'past_due'] }, extraBusinesses: { gt: 0 } },
        _max: { extraBusinesses: true },
      });
      const used = inUse._max.extraBusinesses ?? 0;
      const nextMax = data.maxExtraBusinesses !== undefined ? data.maxExtraBusinesses : before.maxExtraBusinesses;
      const nextTry = data.extraBusinessPriceTry !== undefined ? data.extraBusinessPriceTry : before.extraBusinessPriceTry;
      if (used > 0 && ((nextMax ?? 0) < used || nextTry == null)) {
        return NextResponse.json(
          {
            error: 'PLAN_EXTRAS_IN_USE',
            code: 'PLAN_EXTRAS_IN_USE',
            inUse: used,
            message: `Bu pakette ${used} ek işletme için ödeme yapan abone var. Ek işletme sınırı ${used}'den az olamaz ve TL fiyatı boş bırakılamaz.`,
          },
          { status: 409, headers: { 'Cache-Control': 'no-store, must-revalidate' } },
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (data.isFeatured === true) {
        await tx.subscriptionPlan.updateMany({
          where: { isFeatured: true, NOT: { id } },
          data: { isFeatured: false },
        });
      }
      return tx.subscriptionPlan.update({ where: { id }, data });
    });
    revalidatePricing();

    // A plan that manages modules re-applies them to its active subscribers
    // (§5.2), but only when the module list or the managed flag really changed:
    // re-applying also unpublishes menus and deletes pending AI drafts.
    const modulesChanged =
      (data.moduleKeys !== undefined && !sameModuleKeys(before.moduleKeys, data.moduleKeys)) ||
      (data.modulesManaged !== undefined && data.modulesManaged !== before.modulesManaged);
    let modulesApplied: number | null = 0;
    if (updated.modulesManaged && modulesChanged) {
      modulesApplied = await applyPlanModulesForPlan(id).catch((err: Error) => {
        console.error('[admin/plans] module re-apply failed', { planId: id, error: err.message });
        return null;
      });
    }

    const changed = Object.keys(data).filter(
      (key) =>
        JSON.stringify(before[key as keyof typeof before]) !==
        JSON.stringify(updated[key as keyof typeof updated]),
    );
    await writeAdminAuditLog({
      actorId: String(admin.id),
      actorSource: 'admin',
      action: 'admin.plans.update',
      targetId: id,
      payload: {
        nameEn: updated.nameEn,
        before: Object.fromEntries(changed.map((k) => [k, before[k as keyof typeof before]])),
        after: Object.fromEntries(changed.map((k) => [k, updated[k as keyof typeof updated]])),
        modulesApplied,
      },
    });

    return NextResponse.json(
      { data: toAdminRow(updated), revalidated: true, modulesApplied },
      {
        headers: {
          // §40.6 mutation paterni — bu response edge cache'lenmesin
          // (Stage 108 §38.188 admin GET cache header eklemiş ama
          // PATCH/POST/DELETE response'larında no-store yoktu). Owner UI
          // PATCH sonrası fresh `/api/admin/plans` GET attığında 30s
          // edge cache'inde eski tutar görmesin.
          'Cache-Control': 'no-store, must-revalidate',
        },
      },
    );
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === 'P2025') return ApiErrors.notFound('Plan bulunamadı');
    console.error('[/api/admin/plans PATCH] failed:', error);
    return ApiErrors.internalError('Plan güncellenemedi');
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await getAdminFromRequest(req);
  if (!admin) return ApiErrors.unauthorized();
  if (admin.role !== 'superadmin') return ApiErrors.forbidden();

  const { id } = await params;
  try {
    const plan = await prisma.subscriptionPlan.findUnique({ where: { id }, select: PLAN_AUDIT_SELECT });
    if (!plan) return ApiErrors.notFound('Plan bulunamadı');

    // Deleting would drop the tier link of paying owners (onDelete: SetNull),
    // so their next payment and plan limits would fall back to the legacy
    // bucket. Hiding the plan (isActive = false) keeps them intact.
    // Also count owners still in renewal grace (past_due), owners who lapsed
    // in the last 7 days (settlement re-anchors to the same plan) and card
    // payments started in the last 48 h: a deleted plan would make their
    // settlement fail (billing_subscriptions has an FK to the plan).
    const recentCutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const [subscriberCount, pendingPayments] = await prisma.$transaction([
      prisma.billingSubscription.count({
        where: {
          subscriptionPlanId: id,
          OR: [
            { status: { in: ['active', 'past_due'] } },
            { status: 'canceled', renewsAt: { gte: recentCutoff } },
          ],
        },
      }),
      prisma.billingPayment.count({
        where: {
          subscriptionPlanId: id,
          status: 'pending',
          createdAt: { gte: new Date(Date.now() - 48 * 60 * 60 * 1000) },
        },
      }),
    ]);
    const activeSubscribers = subscriberCount + pendingPayments;
    if (activeSubscribers > 0) {
      return NextResponse.json(
        {
          error: 'PLAN_HAS_ACTIVE_SUBSCRIBERS',
          code: 'PLAN_HAS_ACTIVE_SUBSCRIBERS',
          activeSubscribers,
          message: `Bu pakette ${activeSubscribers} aktif abone ya da süren ödeme var. Paketi silmek yerine pasife alın; aboneler paketlerini korur.`,
        },
        { status: 409, headers: { 'Cache-Control': 'no-store, must-revalidate' } },
      );
    }

    await prisma.subscriptionPlan.delete({ where: { id } });
    revalidatePricing();
    await writeAdminAuditLog({
      actorId: String(admin.id),
      actorSource: 'admin',
      action: 'admin.plans.delete',
      targetId: id,
      payload: { before: plan, after: null },
    });
    return NextResponse.json(
      { success: true, revalidated: true },
      { headers: { 'Cache-Control': 'no-store, must-revalidate' } },
    );
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === 'P2025') return ApiErrors.notFound('Plan bulunamadı');
    console.error('[/api/admin/plans DELETE] failed:', error);
    return ApiErrors.internalError('Plan silinemedi');
  }
}
