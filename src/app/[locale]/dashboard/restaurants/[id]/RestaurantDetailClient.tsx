'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { copyToClipboard } from '@/lib/clipboard';
import { AlertBanner, Badge, PageHeader, type BadgeKind } from '@/components/ui';
import { QrGlyph } from '@/components/panel/qr/QrGlyph';
import { getSectorByLabel } from '@/lib/sectors';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { PLATFORM_LINKS_LABEL } from '@/lib/platform-management';
import {
  parseLatestChecksPayload,
  summarizeReviewPlatformLinks,
  type PlatformLinkSummary,
} from '@/lib/platform-link-status';
import DetailLoading from './loading';

/**
 * One business: how its last 30 days went, the QR code of the page its
 * customers see, then the way into everything it has.
 * Backend contract (`/api/restaurants/[id]`) unchanged.
 */

interface RestaurantSummary {
  id: string;
  name: string;
  slug: string;
  category: string;
  isActive: boolean;
  temporarilyClosed: boolean;
  createdAt: string;
  updatedAt: string;
  feedbacks: number;
  menuItems: number;
  qrGenerations: number;
  /** People on record in "Mesai takibi"; unknown when a team member opens the page. */
  staff?: number;
  /** The last 30 days; null when the numbers could not be read. */
  recent: { ratings: number; avg: number | null; scans: number } | null;
  /** Review-link summary for the "Platform bağlantıları" row. */
  platformLinks: PlatformLinkSummary;
}

interface RestaurantDetailClientProps {
  initialData?: RestaurantSummary | null;
}

export default function RestaurantDetailClient({ initialData }: RestaurantDetailClientProps) {
  const params = useParams();
  const locale = params.locale === 'en' ? 'en' : 'tr';
  const isTr = locale === 'tr';
  const id = params.id as string;

  // §40.10 server-hydration — initialData undefined ise client'ta fetch yapılır,
  // doluysa çift skeleton flash önlenir (loading.tsx → mount → data hazır).
  const [data, setData] = useState<RestaurantSummary | null>(initialData ?? null);
  const [loading, setLoading] = useState(initialData === undefined);
  const skipFirstFetchRef = useRef(initialData !== undefined);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (skipFirstFetchRef.current) {
      skipFirstFetchRef.current = false;
      return;
    }
    let cancelled = false;
    const load = async () => {
      try {
        // Link checks are advisory — a failed read only means "not checked yet".
        const [res, checksRes, perfRes] = await Promise.all([
          fetch(`/api/restaurants/${id}`),
          fetch(`/api/restaurants/${id}/integrations/checks`).catch(() => null),
          fetch(`/api/restaurants/${id}/qr/performance?days=30`).catch(() => null),
        ]);
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || (isTr ? 'İşletme yüklenemedi.' : 'Failed to load.'));
        }
        const json = await res.json();
        const checks = parseLatestChecksPayload(
          checksRes && checksRes.ok ? await checksRes.json().catch(() => null) : null,
        );
        const totals = perfRes?.ok ? (await perfRes.json().catch(() => null))?.totals : null;
        if (cancelled) return;
        setData({
          id: json.id,
          name: json.name,
          slug: json.slug,
          category: json.category ?? 'Restoran',
          isActive: json.isActive ?? true,
          temporarilyClosed: json.temporarilyClosed ?? false,
          createdAt: json.createdAt,
          updatedAt: json.updatedAt,
          feedbacks: json._count?.feedbacks ?? 0,
          menuItems: json._count?.menuItems ?? 0,
          qrGenerations: json._count?.qrGenerations ?? 0,
          recent: totals ? { ratings: totals.ratings ?? 0, avg: totals.avgRating ?? null, scans: totals.scans ?? 0 } : null,
          platformLinks: summarizeReviewPlatformLinks(
            { ...json, category: json.category ?? null },
            checks,
          ),
        });
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'error');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [id, isTr]);

  // Client-fetch path (impersonation / team member): render the segment
  // skeleton instead of a blank page while the request is in flight.
  if (loading) return <DetailLoading />;

  const trail = [{ label: isTr ? 'İşletmeler' : 'Businesses', href: `/${locale}/dashboard/restaurants` }];

  if (error || !data) {
    return (
      <div className="mx-auto max-w-[1280px] px-4 sm:px-7 py-6 lg:pb-8 lg:pt-4">
        <PageHeader trail={trail} title={isTr ? 'İşletme açılamadı' : 'Could not open the business'} />
        <AlertBanner kind="danger">{error || (isTr ? 'İşletme bulunamadı.' : 'Not found.')}</AlertBanner>
      </div>
    );
  }

  // Locale-aware status badge (the shared BusinessStatusBadge is TR-only).
  // An open business needs no word for it.
  const status: { kind: BadgeKind; label: string } | null = data.temporarilyClosed
    ? { kind: 'warn', label: isTr ? 'Geçici olarak kapalı' : 'Temporarily closed' }
    : data.isActive
      ? null
      : { kind: 'off', label: isTr ? 'Devre dışı' : 'Disabled' };
  const scope = `?restaurantId=${encodeURIComponent(data.id)}`;
  const settingsHref = `/${locale}/dashboard/restaurants/${id}/settings`;
  // The platform pages only open active businesses (the business switcher
  // cannot select a disabled one, so they would show another business). A
  // disabled business's row goes to "Durum ve silme", where it is
  // reactivated, and says so.
  const platformLinksHref = data.isActive
    ? `/${locale}/dashboard/platforms${scope}`
    : `${settingsHref}?section=status`;
  // Same origin on server and client (a `window` check printed `/r/slug` in
  // the SSR HTML and an absolute URL after hydration → mismatch). Mirrors the
  // settings page: env app URL, falling back to the production host when the
  // env is missing or points at localhost.
  const envAppUrl = (process.env.NEXT_PUBLIC_APP_URL || '').trim().replace(/\/+$/, '');
  const publicBase =
    envAppUrl && !/localhost|127\.0\.0\.1/i.test(envAppUrl) ? envAppUrl : 'https://www.buaze.com';
  const publicUrl = `${publicBase}/r/${data.slug}`;
  // Business time zone (CLAUDE.md §46): the server renders this page, so a
  // browser-local date would not match it and break hydration.
  const added = new Intl.DateTimeFormat(isTr ? 'tr-TR' : 'en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: resolveDisplayTimeZone(),
  }).format(new Date(data.createdAt));
  const number = new Intl.NumberFormat(isTr ? 'tr-TR' : 'en-US');
  // Same label as the business switcher: the stored (Turkish) category, or
  // the sector's English name on /en.
  const category = isTr ? data.category : getSectorByLabel(data.category)?.display.en ?? data.category;

  const { connected, issue } = data.platformLinks;
  const areas: Array<{ id: string; label: string; href: string; value?: string; bad?: boolean }> = [
    {
      id: 'feedbacks',
      label: isTr ? 'Yorumlar' : 'Reviews',
      href: `/${locale}/dashboard/feedbacks${scope}`,
      value: number.format(data.feedbacks),
    },
    {
      id: 'qr',
      label: isTr ? 'QR kodları' : 'QR codes',
      href: `/${locale}/dashboard/qr${scope}`,
      value: number.format(data.qrGenerations),
    },
    {
      id: 'platforms',
      label: isTr ? PLATFORM_LINKS_LABEL.tr : PLATFORM_LINKS_LABEL.en,
      href: platformLinksHref,
      bad: data.isActive && issue > 0,
      value: !data.isActive
        ? isTr ? 'Önce işletmeyi açın' : 'Reopen the business first'
        : issue > 0
          ? isTr ? `${issue} tanesi açılmıyor` : `${issue} not opening`
          : connected > 0
            ? isTr ? `${connected} bağlı` : `${connected} connected`
            : isTr ? 'Bağlı değil' : 'Not connected',
    },
    {
      id: 'google',
      label: isTr ? 'Google İşletme Profili' : 'Google Business Profile',
      href: `/${locale}/dashboard/google-profile${scope}`,
    },
    {
      id: 'menu',
      label: isTr ? 'Menü' : 'Menu',
      href: `/${locale}/dashboard/restaurants/${id}/menu`,
      value: isTr ? `${number.format(data.menuItems)} ürün` : `${number.format(data.menuItems)} items`,
    },
    // The menu opens staff hours for active businesses only; the kept records
    // of a paused one are reached from here (CLAUDE.md §68).
    ...(!data.isActive && data.staff
      ? [
          {
            id: 'attendance',
            label: isTr ? 'Mesai kayıtları' : 'Staff hours',
            href: `/${locale}/dashboard/attendance${scope}`,
            value: isTr ? `${number.format(data.staff)} kişi` : `${number.format(data.staff)} people`,
          },
        ]
      : []),
    { id: 'settings', label: isTr ? 'İşletme ayarları' : 'Business settings', href: settingsHref },
  ];

  const recent = data.recent;
  const numbers = recent
    ? [
        {
          label: isTr ? 'Ortalama' : 'Average',
          value: recent.avg === null ? '—' : recent.avg.toLocaleString(isTr ? 'tr-TR' : 'en-US', { minimumFractionDigits: 1 }),
        },
        { label: isTr ? 'Puan' : 'Ratings', value: number.format(recent.ratings) },
        { label: isTr ? 'Okutma' : 'Scans', value: number.format(recent.scans) },
      ]
    : [];

  const copy = async () => {
    if (!(await copyToClipboard(publicUrl))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="mx-auto max-w-[1280px] px-4 sm:px-7 py-6 lg:pb-8 lg:pt-4">
      <PageHeader
        trail={trail}
        crumb={data.name}
        // Long names wrap instead of clipping at 375px.
        title={<span className="break-words [overflow-wrap:anywhere]">{data.name}</span>}
        badge={status ? <Badge kind={status.kind}>{status.label}</Badge> : undefined}
        description={isTr ? `${category}, ${added} tarihinde eklendi.` : `${category}, added on ${added}.`}
        actions={
          data.isActive ? (
            <Link href={`/${locale}/dashboard${scope}`} className="bz-btn-primary">
              {isTr ? 'Panele geç' : 'Open dashboard'}
            </Link>
          ) : (
            <Link href={`${settingsHref}?section=status`} className="bz-btn-primary">
              {isTr ? 'Yeniden aç' : 'Reopen'}
            </Link>
          )
        }
      />

      {data.temporarilyClosed && (
        <div className="mb-3">
          <AlertBanner kind="warn">
            {isTr ? 'Müşteri sayfanız şu an kapalı görünüyor. ' : 'Your customer page shows as closed right now. '}
            <Link href={`${settingsHref}?section=operations`} className="font-medium underline underline-offset-2">
              {isTr ? 'Çalışma saatlerini aç' : 'Open the opening hours'}
            </Link>
          </AlertBanner>
        </div>
      )}

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[auto_1fr]">
        <section className="bz-card min-w-0 p-5 sm:p-6" aria-labelledby="biz-recent-title">
          <h2 id="biz-recent-title" className="pn-card-title text-pn-ink">
            {isTr ? 'Son 30 gün' : 'Last 30 days'}
          </h2>
          {recent && (recent.ratings > 0 || recent.scans > 0) ? (
            <dl className="mt-4 grid grid-cols-3">
              {numbers.map((item, i) => (
                <div key={item.label} className={`min-w-0 ${i > 0 ? 'border-l border-pn-line pl-4 sm:pl-5' : ''}`}>
                  <dt className="truncate text-[13px] text-pn-muted">{item.label}</dt>
                  <dd className="pn-num mt-1.5 text-[28px] leading-none text-pn-ink sm:text-[32px]">{item.value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-1 text-[14px] leading-[1.5] text-pn-muted">
              {recent
                ? isTr ? 'Henüz puan ya da okutma yok.' : 'No ratings or scans yet.'
                : isTr ? 'Sayılar yüklenemedi.' : 'The numbers could not be loaded.'}
            </p>
          )}
        </section>

        {/* What the customer opens: the code, the address, the page. */}
        <section className="bz-card min-w-0 p-5 sm:p-6 lg:row-span-2" aria-labelledby="biz-page-title">
          <h2 id="biz-page-title" className="pn-card-title text-pn-ink">
            {isTr ? 'Müşteri sayfası' : 'Customer page'}
          </h2>
          <div className="mt-4 flex items-center gap-5 lg:block">
            <QrGlyph
              url={publicUrl}
              label={isTr ? `${data.name} müşteri sayfasının QR kodu` : `QR code of the ${data.name} customer page`}
              className="w-[116px] shrink-0 rounded-[12px] ring-1 ring-pn-line lg:mx-auto lg:w-[180px]"
            />
            <div className="min-w-0 flex-1 lg:mt-4">
              <p className="[overflow-wrap:anywhere] text-[14px] text-pn-ink" title={publicUrl}>
                {publicUrl.replace(/^https?:\/\/(www\.)?/, '')}
              </p>
              <div className="flex flex-wrap gap-x-4">
                <Link href={`/${locale}/dashboard/qr${scope}&kit=1`} className={TEXT_ACTION}>
                  {isTr ? 'Yazdır' : 'Print'}
                </Link>
                <button type="button" onClick={() => void copy()} className={TEXT_ACTION}>
                  <span aria-live="polite">{copied ? (isTr ? 'Kopyalandı' : 'Copied') : isTr ? 'Kopyala' : 'Copy'}</span>
                </button>
                <a href={publicUrl} target="_blank" rel="noopener noreferrer" className={TEXT_ACTION}>
                  {isTr ? 'Sayfayı aç' : 'Open the page'}
                  <span className="sr-only">{isTr ? ' (yeni sekmede)' : ' (new tab)'}</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        <section className="bz-card min-w-0 px-5 py-2 sm:px-6" aria-label={isTr ? 'Bu işletmede' : 'In this business'}>
          <ul className="pn-list">
            {areas.map((area) => (
              <li key={area.id}>
                <Link href={area.href} prefetch={false} className="pn-list-row !min-h-[56px] justify-between !py-2">
                  <span className="min-w-0 text-[15px] font-medium">{area.label}</span>
                  {area.value !== undefined && (
                    <span className={`shrink-0 text-[14px] ${area.bad ? 'text-pn-negative' : 'text-pn-muted'}`}>{area.value}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

const TEXT_ACTION =
  'inline-flex min-h-[44px] min-w-[44px] items-center rounded-full text-[14px] text-pn-ink underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-pn-accent';
