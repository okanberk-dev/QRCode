import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { loadModuleOverview } from '@/lib/module-overview-server';
import { hasPermission } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

/**
 * The owner's modules as the owner's Modüller page sees them (members:read):
 * package, add-ons, trial and the switches in their businesses. The admin
 * business page shows where each switch comes from; the member page lists
 * them. Read-only (role 'viewer': no buttons); plan names, module keys and
 * prices only, no personal data.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdminFromRequest(req);
  if (!admin) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  // Same gate as the member page (superadmin, or staff with members:read).
  if (!(await hasPermission(admin.id, 'members', 'read'))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const { id } = await params;
  const owner = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true } });
  if (!owner || owner.role !== 'restaurant_owner') {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const overview = await loadModuleOverview({ ownerId: owner.id, role: 'viewer', locale: 'tr' });
  return NextResponse.json(overview, { headers: { 'Cache-Control': 'private, no-store' } });
}
