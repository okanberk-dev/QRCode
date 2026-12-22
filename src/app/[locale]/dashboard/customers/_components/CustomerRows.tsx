import type { ReactNode } from 'react';
import Link from 'next/link';
import { Mail, Phone } from 'lucide-react';
import { SegmentChip } from '@/components/customers/SegmentChip';
import { RatingBadge } from '@/components/dashboard/feedbacks/RatingBadge';
import { feedbackOriginText } from '@/components/dashboard/feedbacks/FeedbackOrigin';
import type { CustomerListRow } from '@/lib/customer-list';
import { formatRelativeTime } from '@/lib/relative-time';
import type { Locale } from '@/lib/translations';

/**
 * The customer list: who they are, the last thing they wrote and how to reach
 * them. One markup for every width (container query): a row on desktop, a
 * stacked card on phones. The name is a stretched link, so the whole row opens
 * the detail panel; the tick box and the contact buttons sit above it.
 *
 * The tick boxes are plain inputs read by CustomersBulkBar (`data-customer-key`,
 * `data-select-all`).
 */
export function CustomerRows({
  rows,
  locale,
  nowMs,
  showBusinessName,
  countLabel,
  detailHref,
  footer,
}: {
  rows: CustomerListRow[];
  locale: Locale;
  /** Reference time for "2 saat önce". */
  nowMs: number;
  /** Several businesses in one list: the name goes under the contact. */
  showBusinessName: boolean;
  /** "12 müşteri" */
  countLabel: string;
  detailHref: (key: string) => string;
  footer?: ReactNode;
}) {
  const isTr = locale === 'tr';
  const decimal = new Intl.NumberFormat(isTr ? 'tr-TR' : 'en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  return (
    <section className="bz-card @container/list overflow-hidden p-0" aria-label={isTr ? 'Müşteri listesi' : 'Customer list'}>
      <div className="flex items-center justify-between gap-3 border-b border-pn-line px-4 sm:px-6">
        <label className="flex min-h-[48px] cursor-pointer items-center gap-3 text-[13px] text-[#525252]">
          <input type="checkbox" data-select-all className="h-4 w-4 cursor-pointer accent-pn-ink" />
          {isTr ? 'Hepsini seç' : 'Select all'}
        </label>
        <span className="text-[13px] tabular-nums text-[#737373]">{countLabel}</span>
      </div>

      <ul className="divide-y divide-pn-line">
        {rows.map((row) => {
          const name = row.name?.trim() || (isTr ? 'İsimsiz' : 'No name');
          const contact = row.email || row.phone;
          const point = feedbackOriginText(row.lastPoint, isTr);
          const when = formatRelativeTime(row.lastAt.toISOString(), isTr ? 'tr' : 'en', nowMs);
          const times = isTr ? `${row.ratings} puan` : `${row.ratings} ${row.ratings === 1 ? 'rating' : 'ratings'}`;
          const average = isTr ? `ort. ${decimal.format(row.avgRating)}` : `avg. ${decimal.format(row.avgRating)}`;
          return (
            <li
              key={row.key}
              className={`relative grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 px-4 py-4 transition-colors hover:bg-pn-canvas has-[input:checked]:bg-pn-accent-soft max-sm:hover:bg-white sm:px-6 @3xl/list:grid-cols-[auto_minmax(0,16rem)_minmax(0,1fr)_auto] @3xl/list:items-center @3xl/list:gap-x-5 ${
                row.archived ? 'opacity-70' : ''
              }`}
            >
              <div className="flex items-center gap-1 @3xl/list:gap-2">
                <label className="relative z-10 -ml-3.5 flex h-11 w-11 cursor-pointer items-center justify-center">
                  <input
                    type="checkbox"
                    data-customer-key={row.key}
                    aria-label={isTr ? `${name}, seç` : `Select ${name}`}
                    className="h-4 w-4 cursor-pointer accent-pn-ink"
                  />
                </label>
                <RatingBadge rating={row.lastRating} isTr={isTr} />
              </div>

              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-2">
                  <Link
                    href={detailHref(row.key)}
                    scroll={false}
                    className="min-w-0 truncate text-[15px] font-medium text-pn-ink after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-[16px] focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-pn-accent"
                  >
                    {name}
                  </Link>
                  <span className="shrink-0">
                    <SegmentChip segment={row.segment} locale={locale} size="sm" />
                  </span>
                </div>
                {contact && <p className="mt-0.5 truncate text-[13px] text-[#737373]">{contact}</p>}
                {showBusinessName && row.restaurantName && (
                  <p className="mt-0.5 truncate text-[13px] text-[#737373]">{row.restaurantName}</p>
                )}
              </div>

              <div className="col-start-2 mt-2.5 min-w-0 @3xl/list:col-start-auto @3xl/list:mt-0">
                <p className={`line-clamp-2 text-[14px] leading-[1.45] ${row.lastComment ? 'text-pn-ink' : 'text-[#737373]'}`}>
                  {row.lastComment?.trim() || (isTr ? 'Yalnız puan verdi, yorum yazmadı.' : 'Rated without writing a comment.')}
                </p>
                <p className="mt-1 text-[13px] text-[#737373]">
                  {[point, when].filter(Boolean).join(', ')}
                </p>
              </div>

              <div className="col-start-2 mt-3 flex items-center justify-between gap-3 @3xl/list:col-start-auto @3xl/list:mt-0 @3xl/list:justify-end @3xl/list:gap-5">
                <p className="text-[13px] text-[#525252] @3xl/list:text-right">
                  <span className="@3xl/list:block @3xl/list:text-pn-ink">{times}</span>
                  <span className="@3xl/list:hidden">, </span>
                  <span className="@3xl/list:mt-0.5 @3xl/list:block @3xl/list:text-[#737373]">{average}</span>
                </p>
                <div className="relative z-10 flex shrink-0 gap-1.5 @3xl/list:w-[86px] @3xl/list:justify-end">
                  {row.email && (
                    <a
                      href={`mailto:${row.email}`}
                      className="bz-btn-icon"
                      aria-label={isTr ? `${name}, e-posta yaz` : `Email ${name}`}
                      title={isTr ? 'E-posta yaz' : 'Email'}
                    >
                      <Mail size={16} strokeWidth={2} aria-hidden="true" />
                    </a>
                  )}
                  {row.phone && (
                    <a
                      href={`tel:${row.phone}`}
                      className="bz-btn-icon"
                      aria-label={isTr ? `${name}, ara` : `Call ${name}`}
                      title={isTr ? 'Ara' : 'Call'}
                    >
                      <Phone size={16} strokeWidth={2} aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {footer}
    </section>
  );
}
