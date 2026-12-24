import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ApiErrors } from '@/lib/api-errors';
import { getAdminFromRequest } from '@/lib/auth';
import { writeAdminAuditLog } from '@/lib/audit-log';
import { revalidatePricing } from '@/lib/marketing-revalidate';
import {
  FRANCHISE_CONTACT_PATH,
  PLAN_CATALOG,
  RETIRED_PLAN_MATCH_NAMES,
  catalogOwnedPlanData,
  catalogPlanData,
} from '@/lib/plan-catalog';
import { keepExtraBusinessesInUse } from '@/lib/plan-limits';
import { applyPlanModulesForPlan } from '@/lib/plan-modules';
import { seedMissingModuleAddons } from '@/lib/module-addons-server';

export const dynamic = 'force-dynamic';

// Fields shown in the audit before/after summary.
const SUMMARY_SELECT = {
  id: true,
  nameEn: true,
  priceTry: true,
  priceYearlyTry: true,
  priceUsd: true,
  maxBusinesses: true,
  maxExtraBusinesses: true,
  extraBusinessPriceTry: true,
  moduleKeys: true,
  modulesManaged: true,
  isFeatured: true,
  contactSales: true,
} as const;

// Recommended lineup from src/lib/plan-catalog.ts (CLAUDE.md §15.2).
// Without `force` an existing table is left alone. With `force`, the catalog
// tiers (Standart, Premium, Franchise) are updated in place (matched by English
// name, so subscription links keep their plan id) and missing tiers are created; nothing is deleted.
// Existing tiers get only the catalog-owned fields (names, descriptions,
// prices, bullets, modules, business limit); discount, button, visibility,
// payment provider and order keep the admin's values. The extra-business cap
// never drops below what an active or past_due subscriber pays for (they renew
// with the same number; the plan PATCH refuses it with PLAN_EXTRAS_IN_USE).
// The catalog's featured tier becomes the only featured plan. Retired tiers
// (Genel, Başlangıç, Büyüme; RETIRED_PLAN_MATCH_NAMES) are set inactive and not
// featured: their subscribers keep renewing their own plan.
export async function POST(req: NextRequest) {
  const admin = await getAdminFromRequest(req);
  if (!admin) return ApiErrors.unauthorized();
  if (admin.role !== 'superadmin') return ApiErrors.forbidden();

  const body = await req.json().catch(() => ({}));
  const force = body?.force === true;

  try {
    const existing = await prisma.subscriptionPlan.count();
    if (existing > 0 && !force) {
      return NextResponse.json({
        success: true,
        skipped: true,
        existing,
        message:
          'Tablo zaten dolu (admin değişikliklerini korumak için no-op). Önerilen yapıyı uygulamak için { force: true } gönderin.',
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const before = await tx.subscriptionPlan.findMany({ select: SUMMARY_SELECT });
      let created = 0;
      let updated = 0;
      const touched: string[] = [];
      const featured: string[] = [];
      for (const plan of PLAN_CATALOG) {
        const matches = before.filter((r) => plan.matchNames.includes(r.nameEn.trim().toLowerCase()));
        if (matches.length === 0) {
          const row = await tx.subscriptionPlan.create({ data: catalogPlanData(plan), select: { id: true } });
          touched.push(row.id);
          if (plan.isFeatured) featured.push(row.id);
          created++;
          continue;
        }
        for (const match of matches) {
          const inUse = await tx.billingSubscription.aggregate({
            where: { subscriptionPlanId: match.id, status: { in: ['active', 'past_due'] }, extraBusinesses: { gt: 0 } },
            _max: { extraBusinesses: true },
          });
          await tx.subscriptionPlan.update({
            where: { id: match.id },
            data: {
              ...keepExtraBusinessesInUse(catalogOwnedPlanData(plan), inUse._max.extraBusinesses ?? 0),
              // A contact-sales plan (Franchise) is never paid by card and books a meeting.
              ...(plan.contactSales
                ? {
                    paymentProvider: 'manual',
                    buttonTextTr: 'Görüşme planlayın',
                    buttonTextEn: 'Book a meeting',
                    buttonHref: FRANCHISE_CONTACT_PATH,
                  }
                : {}),
            },
            select: { id: true },
          });
          touched.push(match.id);
          if (plan.isFeatured) featured.push(match.id);
          updated++;
        }
      }
      // Retired tiers leave the pricing page; the rows stay for their subscribers.
      const retiredIds = before
        .filter((r) => RETIRED_PLAN_MATCH_NAMES.includes(r.nameEn.trim().toLowerCase()) && !touched.includes(r.id))
        .map((r) => r.id);
      if (retiredIds.length > 0) {
        await tx.subscriptionPlan.updateMany({
          where: { id: { in: retiredIds } },
          data: { isActive: false, isFeatured: false },
        });
      }
      if (featured.length > 0) {
        await tx.subscriptionPlan.updateMany({
          where: { isFeatured: true, id: { notIn: featured } },
          data: { isFeatured: false },
        });
        await tx.subscriptionPlan.updateMany({
          where: { id: { in: featured } },
          data: { isFeatured: true },
        });
      }
      const after = await tx.subscriptionPlan.findMany({ select: SUMMARY_SELECT });
      return { before, after, created, updated, touched };
    });

    // Add-on module prices (§5.2), read when an older subscription renews: only missing rows are created.
    const addonsCreated = await seedMissingModuleAddons().catch((err: Error) => {
      console.error('[plans seed] module add-ons not seeded', { error: err.message });
      return 0;
    });

    // Owners already on these plans get the plan's modules (§5.2).
    let modulesApplied = 0;
    for (const id of result.touched) {
      modulesApplied += await applyPlanModulesForPlan(id).catch((err: Error) => {
        console.error('[plans seed] modules not applied', { planId: id, error: err.message });
        return 0;
      });
    }
    revalidatePricing();

    const beforeById = new Map(result.before.map((r) => [r.id, r]));
    await writeAdminAuditLog({
      actorId: String(admin.id),
      actorSource: 'admin',
      action: 'admin.plans.seed',
      targetId: null,
      payload: {
        force,
        created: result.created,
        updated: result.updated,
        modulesApplied,
        addonsCreated,
        plans: result.after
          .filter((r) => result.touched.includes(r.id) || beforeById.get(r.id)?.isFeatured !== r.isFeatured)
          .map((r) => ({ id: r.id, before: beforeById.get(r.id) ?? null, after: r })),
      },
    });

    return NextResponse.json(
      { success: true, created: result.created, updated: result.updated, modulesApplied, addonsCreated, force },
      { headers: { 'Cache-Control': 'no-store, must-revalidate' } },
    );
  } catch (error) {
    console.error('[plans seed] failed', error);
    return ApiErrors.internalError('Planlar örneklenemedi');
  }
}
