'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  BadgeCheck,
  ChevronRight,
  Clock,
  ExternalLink,
  MessageSquare,
  Plug,
  QrCode,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';
import CopyUrlButton from '@/components/dashboard/CopyUrlButton';
import { AlertBanner, Badge, PageHeader, type BadgeKind } from '@/components/ui';
import { QrGlyph } from '@/components/panel/qr/QrGlyph';
import { getSectorByLabel } from '@/lib/sectors';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { PLATFORM_LINKS_LABEL } from '@/lib/platform-management';
import {
  describeLinkSummary,
  parseLatestChecksPayload,
  summarizeReviewPlatformLinks,
  type PlatformLinkSummary,
} from '@/lib/platform-link-status';
import DetailLoading from './loading';

/**
 * One business: what is in it, each with its count and the way in, and next
 * to it the page its customers see (QR, address, open).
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

  useEffect(() => {
    if (skipFirstFetchRef.current) {
      skipFirstFetchRef.current = false;
      return;
    }
    let cancelled = false;
    const load = async () => {
      try {
        // Link checks are advisory — a failed read only means "not checked yet".
        const [res, checksRes] = await Promise.all([
          fetch(`/api/restaurants/${id}`),
          fetch(`/api/restaurants/${id}/integrations/checks`).catch(() => null),
        ]);
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || (isTr ? 'İşletme yüklenemedi.' : 'Failed to load.'));
        }
        const json = await res.json();
        const checks = parseLatestChecksPayload(
          checksRes && checksRes.ok ? await checksRes.json().catch(() => null) : null,
        );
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
  const status: { kind: BadgeKind; label: string } = data.temporarilyClosed
    ? { kind: 'warn', label: isTr ? 'Geçici olarak kapalı' : 'Temporarily closed' }
    : data.isActive
      ? { kind: 'ok', label: isTr ? 'Aktif' : 'Active' }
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

  const areas: Array<{ id: string; label: string; note: string; href: string; icon: LucideIcon; count?: number }> = [
    {
      id: 'feedbacks',
      label: isTr ? 'Yorumlar' : 'Reviews',
      note: isTr ? 'Puanlar ve müşterilerin yazdıkları' : 'Ratings and what customers wrote',
      href: `/${locale}/dashboard/feedbacks${scope}`,
      icon: MessageSquare,
      count: data.feedbacks,
    },
    {
      id: 'qr',
      label: isTr ? 'QR kodları' : 'QR codes',
      note: isTr ? 'Oluşturulan kodlar ve hangisinin çalıştığı' : 'The codes you made and which ones work',
      href: `/${locale}/dashboard/qr${scope}`,
      icon: QrCode,
      count: data.qrGenerations,
    },
    {
      id: 'platforms',
      label: isTr ? PLATFORM_LINKS_LABEL.tr : PLATFORM_LINKS_LABEL.en,
      note: data.isActive
        ? describeLinkSummary(data.platformLinks, locale)
        : isTr
          ? 'Düzenlemek için önce işletmeyi etkinleştirin.'
          : 'Reactivate the business to edit its links.',
      href: platformLinksHref,
      icon: Plug,
    },
    {
      id: 'google',
      label: isTr ? 'Google İşletme Profili' : 'Google Business Profile',
      note: isTr ? 'Google puanı ve eksik bilgiler' : 'Google rating and missing details',
      href: `/${locale}/dashboard/google-profile${scope}`,
      icon: BadgeCheck,
    },
    {
      id: 'menu',
      label: isTr ? 'Menü' : 'Menu',
      note: isTr ? 'Kategoriler, ürünler ve görünüm' : 'Categories, items and design',
      href: `/${locale}/dashboard/restaurants/${id}/menu`,
      icon: UtensilsCrossed,
      count: data.menuItems,
    },
    // The menu opens staff hours for active businesses only; the kept records
    // of a paused one are reached from here (CLAUDE.md §68).
    ...(!data.isActive && data.staff
      ? [
          {
            id: 'attendance',
            label: isTr ? 'Mesai kayıtları' : 'Staff hours',
            note: isTr ? 'Personelin giriş çıkışları, tablo olarak indirilebilir' : 'Times in and out, to read or download as a table',
            href: `/${locale}/dashboard/attendance${scope}`,
            icon: Clock,
            count: data.staff,
          },
        ]
      : []),
  ];

  return (
    <div className="mx-auto max-w-[1280px] px-4 sm:px-7 py-6 lg:pb-8 lg:pt-4">
      <PageHeader
        trail={trail}
        crumb={data.name}
        // Long names wrap instead of clipping at 375px.
        title={<span className="break-words [overflow-wrap:anywhere]">{data.name}</span>}
        badge={
          <Badge kind={status.kind} dot>
            {status.label}
          </Badge>
        }
        description={isTr ? `${category}, ${added} tarihinde eklendi.` : `${category}, added on ${added}.`}
        actions={
          <Link href={settingsHref} className="bz-btn-primary inline-flex min-h-[44px] items-center">
            {isTr ? 'Ayarlar' : 'Settings'}
          </Link>
        }
      />

      {data.temporarilyClosed && (
        <div className="mb-2.5">
          <AlertBanner kind="warn">
            {isTr
              ? 'Müşteri sayfası şu an kapalı görünüyor. Yeniden açmak için Ayarlar içindeki Çalışma saatleri bölümüne gidin.'
              : 'The customer page shows as closed right now. Reopen it under Settings, Opening hours.'}
          </AlertBanner>
        </div>
      )}

      <div className="grid items-start gap-2.5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="bz-card min-w-0 px-5 py-2 sm:px-6" aria-label={isTr ? 'Bu işletme' : 'This business'}>
          <ul className="pn-list">
            {areas.map((area) => {
              const Icon = area.icon;
              return (
                <li key={area.id}>
                  <Link href={area.href} className="pn-list-row !min-h-[76px]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pn-canvas text-pn-ink" aria-hidden="true">
                      <Icon size={18} strokeWidth={1.8} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium leading-5">{area.label}</span>
                      <span className="mt-1 block text-[13px] leading-[1.4] text-[#737373]">{area.note}</span>
                    </span>
                    {area.count !== undefined && (
                      <span className="shrink-0 text-[18px] font-medium leading-none">{number.format(area.count)}</span>
                    )}
                    <ChevronRight size={18} className="shrink-0 text-[#8A8A8A]" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        {/* What the customer opens: the code, the address, the page. */}
        <section className="bz-card min-w-0 p-5 sm:p-6" aria-labelledby="biz-page-title">
          <h2 id="biz-page-title" className="pn-card-title text-pn-ink">
            {isTr ? 'Müşteri sayfası' : 'Customer page'}
          </h2>
          <div className="mt-4 rounded-[20px] bg-pn-canvas p-6">
            <QrGlyph
              url={publicUrl}
              label={isTr ? `${data.name} müşteri sayfasının QR kodu` : `QR code of the ${data.name} customer page`}
              className="mx-auto w-[148px] rounded-[12px]"
            />
          </div>
          <div className="mt-4 flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-[14px] text-pn-ink" title={publicUrl}>
              {publicUrl.replace(/^https?:\/\/(www\.)?/, '')}
            </p>
            <CopyUrlButton url={publicUrl} locale={locale} className="h-11 w-11" />
            <a
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="bz-btn-icon h-11 w-11"
              aria-label={isTr ? 'Müşteri sayfasını yeni sekmede aç' : 'Open the customer page in a new tab'}
              title={isTr ? 'Sayfayı aç' : 'Open the page'}
            >
              <ExternalLink size={16} strokeWidth={2} />
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
