import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { ApiErrors } from '@/lib/api-errors';
import { getAdminFromRequest } from '@/lib/auth';
import { validateBody } from '@/lib/api/validate';
import { writeAdminAuditLog } from '@/lib/audit-log';
import { revalidateModuleAddonPrices } from '@/lib/marketing-revalidate';
import { PLAN_MODULES, type PlanModuleKey } from '@/lib/plan-modules-catalog';
import { MODULE_ADDON_CATALOG, type ModuleAddonRow } from '@/lib/module-addons';
import { getModuleAddonRows, invalidateModuleAddonRows } from '@/lib/module-addons-server';

export const dynamic = 'force-dynamic';

/**
 * Paid add-on module prices (CLAUDE.md §5.2, §15.2). Superadmin only.
 * GET → every catalogue module with its price and state (catalogue order).
 * PUT → { addons: [{ key, priceTry, priceUsd, isActive }] }; a module not in the
 * body is left as it is. Prices are monthly (yearly = 10 months); a null or 0
 * TL price means "not sold". Running subscriptions keep their add-ons; the new
 * price applies to the next payment.
 */

const KEYS = PLAN_MODULES.map((m) => m.key) as [PlanModuleKey, ...PlanModuleKey[]];

const Body = z
  .object({
    addons: z
      .array(
        z
          .object({
            key: z.enum(KEYS),
            priceTry: z.number().int().min(0).max(100_000).nullable(),
            priceUsd: z.number().int().min(0).max(10_000).nullable(),
            isActive: z.boolean(),
          })
          .strict(),
      )
      .min(1)
      .max(KEYS.length),
  })
  .strict();

type AddonWithNames = ModuleAddonRow & { nameTr: string; nameEn: string };

function withNames(rows: readonly ModuleAddonRow[]): AddonWithNames[] {
  return PLAN_MODULES.map((m) => {
    const row = rows.find((r) => r.key === m.key) ?? MODULE_ADDON_CATALOG.find((r) => r.key === m.key)!;
    return { ...row, key: m.key, nameTr: m.tr, nameEn: m.en };
  });
}

const NO_STORE = { 'Cache-Control': 'no-store, must-revalidate' };

export async function GET(req: NextRequest) {
  const admin = await getAdminFromRequest(req);
  if (!admin) return ApiErrors.unauthorized();
  if (admin.role !== 'superadmin') return ApiErrors.forbidden();
  invalidateModuleAddonRows();
  return NextResponse.json({ addons: withNames(await getModuleAddonRows()) }, { headers: NO_STORE });
}

export async function PUT(req: NextRequest) {
  const admin = await getAdminFromRequest(req);
  if (!admin) return ApiErrors.unauthorized();
  if (admin.role !== 'superadmin') return ApiErrors.forbidden();

  const body = await req.json().catch(() => null);
  const parsed = validateBody<z.infer<typeof Body>>(Body, body);
  if (!parsed.ok) return parsed.response;
  const keys = parsed.data.addons.map((a) => a.key);
  if (new Set(keys).size !== keys.length) return ApiErrors.badRequest('Aynı modül birden fazla kez gönderildi');

  try {
    invalidateModuleAddonRows();
    const before = await getModuleAddonRows();
    await prisma.$transaction(
      parsed.data.addons.map((a) => {
        const def = MODULE_ADDON_CATALOG.find((r) => r.key === a.key)!;
        const data = { priceTry: a.priceTry || null, priceUsd: a.priceUsd || null, isActive: a.isActive };
        return prisma.moduleAddon.upsert({
          where: { key: a.key },
          create: { key: a.key, sortOrder: def.sortOrder, ...data },
          update: data,
          select: { key: true },
        });
      }),
    );
    invalidateModuleAddonRows();
    const after = await getModuleAddonRows();
    // /pricing, the homepage and the feature pages print add-on prices.
    revalidateModuleAddonPrices();
    await writeAdminAuditLog({
      actorId: String(admin.id),
      actorSource: 'admin',
      action: 'admin.module_addons.update',
      targetId: null,
      payload: {
        before: before.filter((r) => keys.includes(r.key)),
        after: after.filter((r) => keys.includes(r.key)),
      },
    });
    return NextResponse.json({ addons: withNames(after) }, { headers: NO_STORE });
  } catch (error) {
    console.error('[/api/admin/module-addons PUT] failed', { message: (error as Error).message });
    return ApiErrors.internalError('Ek modül fiyatları kaydedilemedi');
  }
}
