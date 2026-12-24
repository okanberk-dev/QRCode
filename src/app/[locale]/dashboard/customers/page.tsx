import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ChevronLeft, ChevronRight, Users } from 'lucide-react';
import { verifyJwt, isAdminRole } from '@/lib/auth';
import type { PanelActor } from '@/lib/auth';
import { getScopedRestaurantIds, resolveUserPayloadIdentity } from '@/lib/panel-access';
import { getPanelRestaurants } from '../_lib/panel-data';
import { EmptyState, InfoTip, PageHeader } from '@/components/ui';
import type { Locale } from '@/lib/translations';
import { CUSTOMER_GROUPS, isCustomerSegment, type CustomerSegment } from '@/lib/customers';
import { CUSTOMER_LIST_LIMIT, loadCustomerList, parseCustomerPeriod, type CustomerListRow } from '@/lib/customer-list';
import { CustomerDetailDrawer } from './_components/CustomerDetailDrawer';
import CustomersBulkBar from './_components/CustomersBulkBar';
import { CustomersToolbar } from './_components/CustomersToolbar';
import { CustomerRows } from './_components/CustomerRows';

// Owner customers: people who left an e-mail or a phone number with a rating.
// Reads the list on the server (src/lib/customer-list.ts, shared with the CSV
// file); access goes through getScopedRestaurantIds. Anonymous ratings are
// not here.

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 25;
const NEW_CUSTOMER_DAYS = 30;

interface PageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    range?: string;
    search?: string;
    restaurantId?: string;
    page?: string;
    segment?: string;
    showArchived?: string;
  }>;
}

const PAGE_CLASS = 'mx-auto max-w-[1280px] px-4 sm:px-7 py-6 lg:pb-8 lg:pt-4 space-y-3';

export default async function OwnerCustomersPage({ params, searchParams }: PageProps) {
  const { locale: localeParam } = await params;
  const sp = await searchParams;
  const locale: Locale = localeParam === 'en' ? 'en' : 'tr';
  const isTr = locale === 'tr';
  const intLocale = isTr ? 'tr-TR' : 'en-US';
  const loginHref = `/${locale}/auth/login?next=/${locale}/dashboard/customers`;

  const token = (await cookies()).get('user_token')?.value;
  if (!token) redirect(loginHref);
  const payload = await verifyJwt(token);
  if (!payload || typeof payload.userId !== 'string') redirect(loginHref);
  const role = typeof payload.role === 'string' ? payload.role : 'restaurant_owner';
  if (isAdminRole(role)) redirect(loginHref);

  const actor: PanelActor = {
    id: payload.userId as string,
    role,
    restaurantId: null,
    username: null,
    email: null,
    plan: null,
    source: 'user',
  };
  const scopedIds = await getScopedRestaurantIds(actor);
  const title = isTr ? 'Müşteriler' : 'Customers';
  if (scopedIds === null || scopedIds.length === 0) {
    return (
      <div className={PAGE_CLASS}>
        <PageHeader title={title} />
        <div className="bz-card p-6 sm:p-10">
          <EmptyState
            icon={<Users size={22} strokeWidth={1.5} />}
            title={isTr ? 'Henüz işletmeniz yok' : 'No business yet'}
            body={
              isTr
                ? 'İşletmenizi ekleyin; müşterileriniz puan verdikçe burada görünür.'
                : 'Add your business; customers appear here as ratings come in.'
            }
            action={
              <Link href={`/${locale}/dashboard/restaurants/new`} className="bz-btn-primary">
                {isTr ? 'İşletme ekle' : 'Add business'}
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const period = parseCustomerPeriod(sp.range);
  const search = (sp.search || '').trim().slice(0, 100) || null;
  // One business at a time, like every panel page: the one in the address, else
  // the first active one, which is what the switcher shows by default.
  const identity = resolveUserPayloadIdentity({ userId: payload.userId, role: payload.role, email: payload.email });
  const businesses = await getPanelRestaurants(identity.userId, identity.role, identity.email);
  const businessId =
    sp.restaurantId && scopedIds.includes(sp.restaurantId)
      ? sp.restaurantId
      : (businesses.find((b) => b.isActive && scopedIds.includes(b.id))?.id ?? null);
  const segmentRaw = (sp.segment || '').trim().toLowerCase();
  const segment = isCustomerSegment(segmentRaw) ? segmentRaw : null;
  const showArchived = sp.showArchived === '1' || sp.showArchived === 'true';
  const requestedPage = Math.max(1, Number.parseInt(sp.page || '1', 10) || 1);

  const now = new Date();
  let all: CustomerListRow[] = [];
  let truncated = false;
  let errored = false;
  try {
    ({ rows: all, truncated } = await loadCustomerList({
      restaurantIds: businessId ? [businessId] : scopedIds,
      period,
      search,
      now,
    }));
  } catch (error) {
    console.error('[OWNER_CUSTOMERS_PAGE]', error);
    errored = true;
  }

  // The archive is its own list: archived customers are only shown there, so
  // "Geri al" always has something to act on.
  const archivedCount = all.filter((r) => r.archived).length;
  const listed = all.filter((r) => r.archived === showArchived);
  const segmentCounts: Record<'all' | CustomerSegment, number> = { all: listed.length, vip: 0, loyal: 0, new: 0, risk: 0, churned: 0 };
  for (const row of listed) segmentCounts[row.segment] += 1;

  const filtered = segment ? listed.filter((r) => r.segment === segment) : listed;
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // `?page` can point past the end (kept by the business switcher when moving
  // to a smaller business): fall back to the last page.
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * PAGE_SIZE;
  const rows = filtered.slice(offset, offset + PAGE_SIZE);
  // The business comes from the shell's switcher, so it is not a filter here.
  const hasFilter = Boolean(search || segment || period !== 'all' || showArchived);

  function listQuery(over: { page?: number; detail?: string } = {}): string {
    const q = new URLSearchParams();
    if (period !== 'all') q.set('range', period);
    if (search) q.set('search', search);
    if (businessId) q.set('restaurantId', businessId);
    if (segment) q.set('segment', segment);
    if (showArchived) q.set('showArchived', '1');
    const p = over.page ?? page;
    if (p > 1) q.set('page', String(p));
    if (over.detail) q.set('detail', over.detail);
    return q.toString();
  }
  const pageHref = (over: { page?: number; detail?: string }) => {
    const qs = listQuery(over);
    return `/${locale}/dashboard/customers${qs ? `?${qs}` : ''}`;
  };
  const exportHref = (() => {
    const q = new URLSearchParams(listQuery({ page: 1 }));
    if (!isTr) q.set('locale', 'en');
    const qs = q.toString();
    return `/api/customers/export${qs ? `?${qs}` : ''}`;
  })();
  const resetHref = `/${locale}/dashboard/customers${businessId ? `?restaurantId=${encodeURIComponent(businessId)}` : ''}`;

  const fmt = (n: number) => n.toLocaleString(intLocale);
  const countLabel =
    totalPages > 1
      ? `${fmt(offset + 1)}–${fmt(offset + rows.length)} / ${fmt(total)}`
      : isTr
        ? `${fmt(total)} müşteri`
        : `${fmt(total)} ${total === 1 ? 'customer' : 'customers'}`;
  const hasList = !errored && rows.length > 0;

  const numbers = listed.length > 0 ? listNumbers(listed, now, isTr, fmt) : null;

  return (
    <div className={PAGE_CLASS}>
      <PageHeader
        title={title}
        // Wide screens say the same in the row of numbers below.
        subtitle={numbers ? <span className="lg:hidden">{numbers.sentence}</span> : undefined}
        more={
          total > 0
            ? [{ id: 'export', label: isTr ? 'Tabloyu indir' : 'Download table', href: exportHref }]
            : undefined
        }
      />

      {numbers && (
        <dl className="hidden flex-wrap items-baseline gap-x-10 gap-y-2 pb-1 lg:flex">
          {numbers.items.map((item) => (
            <div key={item.label} className="flex items-baseline gap-2">
              <dt className="order-2 flex items-center gap-0.5 text-[14px] text-pn-muted">
                {item.label}
                <InfoTip text={item.info} label={item.label} isTr={isTr} />
              </dt>
              <dd className="pn-num text-[22px] leading-none text-pn-ink">{item.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {(all.length > 0 || hasFilter) && (
        <CustomersToolbar locale={locale} archivedCount={archivedCount} segmentCounts={segmentCounts} />
      )}

      {truncated && !errored && (
        <p className="text-[14px] text-pn-muted">
          {isTr
            ? `En son gelen ${fmt(CUSTOMER_LIST_LIMIT)} müşteri gösteriliyor. Diğerlerini arayarak bulabilirsiniz.`
            : `Showing the ${fmt(CUSTOMER_LIST_LIMIT)} most recent customers. Search to find the others.`}
        </p>
      )}

      {errored && (
        <div className="bz-card p-5 sm:p-6" role="alert">
          <p className="text-[15px] text-pn-ink">{isTr ? 'Müşteriler yüklenemedi.' : 'Customers could not be loaded.'}</p>
          {/* A full load: the client router would show the failed page again. */}
          <a href={pageHref({})} className="bz-btn mt-4">
            {isTr ? 'Yeniden dene' : 'Try again'}
          </a>
        </div>
      )}

      {hasList ? (
        <CustomerRows
          rows={rows}
          locale={locale}
          nowMs={now.getTime()}
          showBusinessName={!businessId && scopedIds.length > 1}
          segment={segment}
          countLabel={countLabel}
          detailHref={(key) => pageHref({ detail: key })}
          footer={totalPages > 1 ? <Pages page={page} totalPages={totalPages} href={(p) => pageHref({ page: p })} isTr={isTr} /> : undefined}
        />
      ) : (
        !errored && (
          <div className="bz-card p-6 sm:p-10">
            <EmptyState
              icon={<Users size={22} strokeWidth={1.5} />}
              {...emptyText({ isTr, segment, showArchived, filtered: hasFilter })}
              action={
                hasFilter ? (
                  <Link href={resetHref} className="bz-btn">
                    {isTr ? 'Filtreleri temizle' : 'Clear filters'}
                  </Link>
                ) : undefined
              }
            />
          </div>
        )
      )}

      {/* Fixed-position overlays: `contents` keeps the page's spacing off them. */}
      <div className="contents">
        <CustomerDetailDrawer locale={locale} />
        <CustomersBulkBar locale={locale} showArchived={showArchived} />
      </div>
    </div>
  );
}

interface ListNumber {
  label: string;
  value: string;
  info: string;
}

/** The numbers of the list: one sentence for a phone, one row for a wide screen. */
function listNumbers(
  rows: CustomerListRow[],
  now: Date,
  isTr: boolean,
  fmt: (n: number) => string,
): { sentence: string; items: ListNumber[] } {
  const newSince = now.getTime() - NEW_CUSTOMER_DAYS * 86_400_000;
  const fresh = rows.filter((r) => r.firstAt.getTime() >= newSince).length;
  const returning = rows.filter((r) => r.ratings >= 2).length;
  const ratings = rows.reduce((sum, r) => sum + r.ratings, 0);
  const average = ratings > 0 ? rows.reduce((sum, r) => sum + r.avgRating * r.ratings, 0) / ratings : 0;
  const unhappy = rows.filter((r) => r.segment === 'risk').length;
  const gone = rows.filter((r) => r.segment === 'churned').length;
  const share = Math.round((returning / rows.length) * 100);
  const decimal = average.toLocaleString(isTr ? 'tr-TR' : 'en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const people = isTr ? `${fmt(rows.length)} müşteri` : `${fmt(rows.length)} ${rows.length === 1 ? 'customer' : 'customers'}`;
  return {
    sentence:
      fresh > 0
        ? isTr
          ? `${people}, ${fmt(fresh)} tanesi son 30 günde geldi`
          : `${people}, ${fmt(fresh)} came in the last 30 days`
        : people,
    items: [
      {
        label: isTr ? 'müşteri' : rows.length === 1 ? 'customer' : 'customers',
        value: fmt(rows.length),
        info: isTr
          ? `E-posta ya da telefon bırakan, KVKK onaylı farklı kişiler. Aynı kişinin tekrar verdiği puanlar tek kişi sayılır. ${fmt(fresh)} tanesi son 30 günde geldi.`
          : `Different people who left an e-mail or phone number and gave consent. Repeat ratings from one person count once. ${fmt(fresh)} came in the last 30 days.`,
      },
      {
        label: isTr ? 'tekrar geldi' : 'came back',
        value: isTr ? `%${share}` : `${share}%`,
        info: isTr
          ? `Birden çok kez puan veren müşterilerin oranı (${fmt(returning)} kişi).`
          : `Share of customers who rated you more than once (${fmt(returning)} people).`,
      },
      {
        label: isTr ? 'ortalama puan' : 'average rating',
        value: decimal,
        info: isTr
          ? 'Listedeki müşterilerin verdiği bütün puanların ortalaması. İletişim formu daha çok düşük puanda açıldığı için genel ortalamanızdan düşük olabilir.'
          : 'Average of every rating these customers gave. The contact form mostly opens for low ratings, so it can be below your overall average.',
      },
      {
        label: isTr ? 'geri kazanılacak' : 'to win back',
        value: fmt(unhappy + gone),
        info: isTr
          ? `Risk ve Kayıp gruplarındaki müşteriler: ${fmt(unhappy)} kişi birkaç kez geldi ve memnun kalmadı, ${fmt(gone)} kişi 90 günden uzun süredir gelmiyor.`
          : `Customers in the At risk and Lost groups: ${fmt(unhappy)} came several times and were unhappy, ${fmt(gone)} have not been back for over 90 days.`,
      },
    ],
  };
}

function emptyText({
  isTr,
  segment,
  showArchived,
  filtered,
}: {
  isTr: boolean;
  segment: CustomerSegment | null;
  showArchived: boolean;
  filtered: boolean;
}): { title: string; body: string } {
  if (!filtered) {
    return {
      title: isTr ? 'Henüz müşteri yok' : 'No customers yet',
      body: isTr
        ? 'Puan verirken e-posta ya da telefon bırakan müşteriler burada görünür.'
        : 'Customers who leave an e-mail or phone number with their rating appear here.',
    };
  }
  const group = CUSTOMER_GROUPS.find((g) => g.key === segment);
  if (group) {
    return {
      title: isTr ? `“${group.tr}” grubunda kimse yok` : `Nobody in “${group.en}”`,
      body: isTr ? group.ruleTr : group.ruleEn,
    };
  }
  if (showArchived) {
    return {
      title: isTr ? 'Arşiv boş' : 'The archive is empty',
      body: isTr ? 'Arşivlediğiniz müşteriler burada durur.' : 'Customers you archive stay here.',
    };
  }
  return {
    title: isTr ? 'Eşleşen müşteri yok' : 'No matching customers',
    body: isTr ? 'Aramayı kısaltın ya da daha uzun bir dönem seçin.' : 'Shorten the search or pick a longer period.',
  };
}

/** Page numbers around the current one, with gaps as null. */
function pageNumbers(page: number, totalPages: number): (number | null)[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const near = [page - 1, page, page + 1].filter((p) => p > 1 && p < totalPages);
  const list: (number | null)[] = [1];
  if (near[0] > 2) list.push(null);
  list.push(...near);
  if (near[near.length - 1] < totalPages - 1) list.push(null);
  list.push(totalPages);
  return list;
}

function Pages({ page, totalPages, href, isTr }: { page: number; totalPages: number; href: (page: number) => string; isTr: boolean }) {
  const step = 'pn-quiet-btn';
  return (
    <nav className="flex items-center justify-center gap-1 border-t border-pn-line p-3 sm:justify-end sm:px-6" aria-label={isTr ? 'Sayfalar' : 'Pages'}>
      {page > 1 && (
        <Link href={href(page - 1)} className={step} aria-label={isTr ? 'Önceki sayfa' : 'Previous page'}>
          <ChevronLeft size={16} strokeWidth={2} />
        </Link>
      )}
      {pageNumbers(page, totalPages).map((p, i) =>
        p === null ? (
          <span key={`gap-${i}`} className="px-1 text-[13px] text-pn-muted" aria-hidden="true">
            …
          </span>
        ) : (
          <Link
            key={p}
            href={href(p)}
            aria-current={p === page ? 'page' : undefined}
            className={`inline-flex h-11 min-w-11 items-center justify-center rounded-full px-2 text-[13px] font-medium tabular-nums transition-colors ${
              p === page ? 'bg-pn-accent text-white' : 'text-pn-ink hover:bg-pn-canvas'
            }`}
          >
            {p}
          </Link>
        ),
      )}
      {page < totalPages && (
        <Link href={href(page + 1)} className={step} aria-label={isTr ? 'Sonraki sayfa' : 'Next page'}>
          <ChevronRight size={16} strokeWidth={2} />
        </Link>
      )}
    </nav>
  );
}
