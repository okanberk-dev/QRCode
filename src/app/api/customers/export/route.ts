import { NextRequest, NextResponse } from 'next/server';
import { getPanelActorFromRequest } from '@/lib/auth';
import { hasPermission } from '@/lib/rbac';
import { getScopedRestaurantIds } from '@/lib/panel-access';
import { customerGroupLabel, isCustomerSegment } from '@/lib/customers';
import { loadCustomerList, parseCustomerPeriod } from '@/lib/customer-list';
import { csvCell } from '@/lib/csv-safe';
import { feedbackPointText } from '@/lib/qr-performance';
import { dayKeyInZone } from '@/lib/period-window';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { withServerTiming } from '@/lib/server-timing';

// The customer list as a CSV file: the same loader and the same query
// parameters as /dashboard/customers, so the file holds exactly the customers
// on screen (group and archive included). UTF-8 with BOM for Excel.

const HEADER = {
  tr: ['Ad', 'E-posta', 'Telefon', 'İşletme', 'Grup', 'Puan sayısı', 'Ortalama puan', 'Son puanı', 'Son yazdığı', 'QR noktası', 'İlk geliş', 'Son geliş'],
  en: ['Name', 'E-mail', 'Phone', 'Business', 'Group', 'Ratings', 'Average rating', 'Last rating', 'Last comment', 'QR point', 'First visit', 'Last visit'],
} as const;

async function handleGET(req: NextRequest) {
  const actor = await getPanelActorFromRequest(req);
  if (!actor) return NextResponse.json({ error: 'Yetkisiz' }, { status: 401 });
  // Admin accounts need the same `customers:read` grant as
  // /api/admin/customers/export. Superadmins (null scope) use that one.
  if (actor.source === 'admin' && !(await hasPermission(actor.id, 'customers', 'read'))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const scopedIds = await getScopedRestaurantIds(actor);
  if (scopedIds === null) return NextResponse.json({ error: 'Yetkisiz' }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const locale = searchParams.get('locale') === 'en' ? 'en' : 'tr';
  const requested = searchParams.get('restaurantId');
  const segmentRaw = (searchParams.get('segment') || '').trim().toLowerCase();
  const segment = isCustomerSegment(segmentRaw) ? segmentRaw : null;
  const showArchived = searchParams.get('showArchived') === '1' || searchParams.get('showArchived') === 'true';

  try {
    const now = new Date();
    const { rows } = await loadCustomerList({
      restaurantIds: requested && scopedIds.includes(requested) ? [requested] : scopedIds,
      period: parseCustomerPeriod(searchParams.get('range')),
      search: (searchParams.get('search') || '').trim().slice(0, 100) || null,
      now,
    });
    const timeZone = resolveDisplayTimeZone();
    const lines = [HEADER[locale].map(csvCell).join(',')];
    for (const r of rows) {
      if (r.archived !== showArchived || (segment && r.segment !== segment)) continue;
      lines.push(
        [
          r.name,
          r.email,
          r.phone,
          r.restaurantName,
          customerGroupLabel(r.segment, locale),
          r.ratings,
          r.avgRating.toFixed(1),
          r.lastRating,
          r.lastComment,
          feedbackPointText(r.lastPoint, locale),
          dayKeyInZone(r.firstAt, timeZone),
          dayKeyInZone(r.lastAt, timeZone),
        ]
          .map(csvCell)
          .join(','),
      );
    }
    const fileName = `${locale === 'en' ? 'customers' : 'musteriler'}-${dayKeyInZone(now, timeZone)}.csv`;
    return new NextResponse(`\uFEFF${lines.join('\n')}`, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('[OWNER_CUSTOMERS_EXPORT]', error);
    return NextResponse.json({ error: 'CSV oluşturulamadı' }, { status: 500 });
  }
}

// Server-Timing: auth, db, ratelimit, google, total (CLAUDE.md §56).
export const GET = withServerTiming(handleGET);
