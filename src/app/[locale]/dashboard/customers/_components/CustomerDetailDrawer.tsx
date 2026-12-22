'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowUpRight, Mail, Phone, X } from 'lucide-react';
import { AlertBanner } from '@/components/ui';
import { SegmentChip } from '@/components/customers/SegmentChip';
import { RatingBadge } from '@/components/dashboard/feedbacks/RatingBadge';
import { feedbackOriginText } from '@/components/dashboard/feedbacks/FeedbackOrigin';
import type { CustomerSegment } from '@/lib/customers';
import { formatRelativeTime } from '@/lib/relative-time';
import { formatClock, resolveDisplayTimeZone } from '@/lib/timezone';
import type { Locale } from '@/lib/translations';

/**
 * One customer in a side panel: how to reach them and everything they wrote,
 * newest first. Opened by `?detail=<key>`, so back closes it and the link can
 * be shared with a colleague.
 */
interface CustomerData {
  customer: { name: string | null; email: string | null; phone: string | null; restaurantName: string | null };
  stats: {
    ratings: number;
    avgRating: number | null;
    firstAt: string | null;
    lastAt: string | null;
    truncated: boolean;
    segment: CustomerSegment;
  };
  feedbacks: Array<{
    id: string;
    rating: number;
    comment: string | null;
    tableNumber: string | null;
    createdAt: string;
    replied: boolean;
  }>;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

function formatDay(iso: string, isTr: boolean): string {
  return new Intl.DateTimeFormat(isTr ? 'tr-TR' : 'en-US', {
    timeZone: resolveDisplayTimeZone(),
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(iso));
}

export function CustomerDetailDrawer({ locale }: { locale: Locale }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const detailKey = searchParams.get('detail');
  const isTr = locale === 'tr';
  const lang = isTr ? 'tr' : 'en';

  const [data, setData] = useState<CustomerData | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const panelRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const open = Boolean(detailKey);

  const close = () => {
    const next = new URLSearchParams(searchParams.toString());
    next.delete('detail');
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const closeFn = useRef(close);
  useEffect(() => {
    closeFn.current = close;
  });

  useEffect(() => {
    if (!detailKey) return;
    let cancelled = false;
    setData(null);
    setFailed(false);
    fetch(`/api/customers/${encodeURIComponent(detailKey)}`)
      .then((res) => (res.ok ? (res.json() as Promise<CustomerData>) : Promise.reject(new Error(String(res.status)))))
      .then((payload) => {
        if (!cancelled) setData(payload);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [detailKey, attempt]);

  // Escape closes, Tab stays inside, the page behind does not scroll and the
  // focus goes back to the row that opened the panel.
  useEffect(() => {
    if (!open) return;
    const openedFrom = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeFn.current();
        return;
      }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const outside = !panelRef.current.contains(active);
      if (e.shiftKey ? active === first || outside : active === last || outside) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => closeRef.current?.focus());
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      openedFrom?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  const customer = data?.customer;
  const stats = data?.stats;
  const nowMs = Date.now();
  const name = customer?.name?.trim() || (isTr ? 'İsimsiz' : 'No name');

  return (
    <>
      {/* Click outside to close; the X is the control for everyone else. */}
      <div aria-hidden="true" onClick={close} className="bz-fade-in fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-panel-title"
        className="bz-elev-3 fixed bottom-0 right-0 top-0 z-[51] flex w-full flex-col overflow-hidden bg-white sm:bottom-2 sm:right-2 sm:top-2 sm:w-[460px] sm:rounded-[32px]"
        style={{ animation: 'cust-drawer-in 180ms cubic-bezier(0.4, 0, 0.2, 1)' }}
      >
        <header className="flex items-start justify-between gap-3 px-5 pb-4 pt-5 sm:px-7 sm:pt-6">
          <div className="min-w-0">
            <h2 id="customer-panel-title" className="truncate text-[24px] font-medium leading-[1.2] tracking-[-0.02em] text-pn-ink">
              {data ? name : failed ? (isTr ? 'Müşteri açılamadı' : 'Could not open the customer') : <Placeholder label={isTr ? 'Müşteri yükleniyor' : 'Loading customer'} />}
            </h2>
            {stats && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-[#737373]">
                <SegmentChip segment={stats.segment} locale={locale} />
                {customer?.restaurantName && <span className="truncate">{customer.restaurantName}</span>}
              </div>
            )}
          </div>
          <button ref={closeRef} type="button" onClick={close} aria-label={isTr ? 'Kapat' : 'Close'} className="bz-btn-icon shrink-0">
            <X size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 pb-6 sm:px-7">
          {failed && (
            <AlertBanner kind="danger">
              <p>{isTr ? 'Bağlantınızı kontrol edip yeniden deneyin.' : 'Check your connection and try again.'}</p>
              <button type="button" onClick={() => setAttempt((n) => n + 1)} className="bz-btn mt-3">
                {isTr ? 'Tekrar dene' : 'Try again'}
              </button>
            </AlertBanner>
          )}

          {!data && !failed && (
            <div className="space-y-3" aria-hidden="true">
              <div className="h-[92px] rounded-[20px] bg-pn-canvas" />
              <div className="h-[110px] rounded-[20px] bg-pn-canvas" />
              <div className="h-[110px] rounded-[20px] bg-pn-canvas" />
            </div>
          )}

          {data && stats && customer && (
            <>
              <dl className="space-y-1.5 text-[14px]">
                {customer.email && (
                  <div className="flex min-w-0 items-center gap-2.5">
                    <dt className="shrink-0 text-[#737373]">
                      <Mail size={16} strokeWidth={2} aria-hidden="true" />
                      <span className="sr-only">{isTr ? 'E-posta' : 'E-mail'}</span>
                    </dt>
                    <dd className="min-w-0 select-all truncate text-pn-ink">{customer.email}</dd>
                  </div>
                )}
                {customer.phone && (
                  <div className="flex min-w-0 items-center gap-2.5">
                    <dt className="shrink-0 text-[#737373]">
                      <Phone size={16} strokeWidth={2} aria-hidden="true" />
                      <span className="sr-only">{isTr ? 'Telefon' : 'Phone'}</span>
                    </dt>
                    <dd className="min-w-0 select-all truncate text-pn-ink">{customer.phone}</dd>
                  </div>
                )}
              </dl>

              <dl className="mt-5 grid grid-cols-3 gap-px overflow-hidden rounded-[20px] bg-pn-line">
                <Fact label={isTr ? 'Puan sayısı' : 'Ratings'} value={String(stats.ratings)} />
                <Fact
                  label={isTr ? 'Ortalama' : 'Average'}
                  value={
                    stats.avgRating === null
                      ? '—'
                      : stats.avgRating.toLocaleString(isTr ? 'tr-TR' : 'en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
                  }
                />
                <Fact label={isTr ? 'Son geliş' : 'Last visit'} value={stats.lastAt ? formatRelativeTime(stats.lastAt, lang, nowMs) : '—'} small />
              </dl>
              {stats.firstAt && stats.ratings > 1 && (
                <p className="mt-3 text-[13px] text-[#737373]">
                  {isTr ? `İlk puanını ${formatDay(stats.firstAt, isTr)} tarihinde verdi.` : `First rated you on ${formatDay(stats.firstAt, isTr)}.`}
                </p>
              )}

              <h3 className="mt-7 text-[16px] font-medium text-pn-ink">{isTr ? 'Yazdıkları' : 'What they wrote'}</h3>
              {stats.truncated && (
                <p className="mt-1 text-[13px] text-[#737373]">
                  {isTr ? `En yeni ${data.feedbacks.length} tanesi gösteriliyor.` : `Showing the newest ${data.feedbacks.length}.`}
                </p>
              )}
              <ol className="mt-3 space-y-2">
                {data.feedbacks.map((fb) => {
                  const point = feedbackOriginText(fb.tableNumber, isTr);
                  const stamp = `${formatDay(fb.createdAt, isTr)}, ${formatClock(fb.createdAt, lang)}`;
                  return (
                    <li key={fb.id}>
                      <Link
                        href={`/${locale}/dashboard/feedbacks?focus=${fb.id}`}
                        className="group flex gap-3 rounded-[20px] bg-pn-canvas p-4 transition-colors hover:bg-[#EFEFEF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
                      >
                        <RatingBadge rating={fb.rating} isTr={isTr} />
                        <span className="min-w-0 flex-1">
                          <span className={`block whitespace-pre-wrap text-[14px] leading-[1.5] ${fb.comment?.trim() ? 'text-pn-ink' : 'text-[#737373]'}`}>
                            {fb.comment?.trim() || (isTr ? 'Yalnız puan verdi, yorum yazmadı.' : 'Rated without writing a comment.')}
                          </span>
                          <span className="mt-1.5 block text-[13px] text-[#737373]">{point ? `${point}, ${stamp}` : stamp}</span>
                          {fb.replied && <span className="mt-1 block text-[13px] text-[#1E7A34]">{isTr ? 'Yanıtladınız' : 'You replied'}</span>}
                        </span>
                        <ArrowUpRight size={18} strokeWidth={2} className="mt-0.5 shrink-0 text-[#9A9A9A] transition-colors group-hover:text-pn-ink" aria-hidden="true" />
                        <span className="sr-only">{isTr ? 'Yorumlarda aç' : 'Open in reviews'}</span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </div>

        {customer && (customer.email || customer.phone) && (
          <footer className="flex gap-2 border-t border-pn-line px-5 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-4 sm:px-7">
            {customer.email && (
              <a href={`mailto:${customer.email}`} className="bz-btn-primary flex-1 justify-center">
                <Mail size={16} strokeWidth={2} aria-hidden="true" />
                {isTr ? 'E-posta yaz' : 'Send e-mail'}
              </a>
            )}
            {customer.phone && (
              <a href={`tel:${customer.phone}`} className={`${customer.email ? 'bz-btn' : 'bz-btn-primary'} flex-1 justify-center`}>
                <Phone size={16} strokeWidth={2} aria-hidden="true" />
                {isTr ? 'Ara' : 'Call'}
              </a>
            )}
          </footer>
        )}
      </aside>
    </>
  );
}

function Placeholder({ label }: { label: string }) {
  return (
    <>
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" className="inline-block h-6 w-44 max-w-full rounded-full bg-pn-canvas align-middle" />
    </>
  );
}

function Fact({ label, value, small = false }: { label: string; value: string; small?: boolean }) {
  return (
    <div className="min-w-0 bg-pn-canvas p-3.5">
      <dt className="text-[13px] text-[#737373]">{label}</dt>
      <dd className={`mt-1 tabular-nums text-pn-ink ${small ? 'text-[14px] leading-[1.4]' : 'pn-num text-[22px] leading-[1.2]'}`}>{value}</dd>
    </div>
  );
}

export default CustomerDetailDrawer;
