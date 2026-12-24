import type { ReactNode } from 'react';
import Link from 'next/link';
import { Mail, Phone, Star } from 'lucide-react';
import { customerGroupLabel, type CustomerSegment } from '@/lib/customers';
import type { CustomerListRow } from '@/lib/customer-list';
import { formatRelativeTime } from '@/lib/relative-time';
import type { Locale } from '@/lib/translations';
import { CustomerSelect } from './CustomerSelect';

/**
 * The customer list: who they are, when they last came, how they rate and the
 * last thing they wrote. One markup for every width (container query): two
 * lines on a phone, one line of columns on a wide screen. The name is a
 * stretched link, so the whole row opens the detail panel; the tick box and
 * the contact buttons sit above it.
 *
 * The tick boxes are plain inputs read by CustomersBulkBar (`data-customer-key`,
 * `data-select-all`). Phones show them only after "Seç" (CustomerSelect); then
 * the tick box covers the row, so a tap selects instead of opening.
 */
const TICK = 'h-[18px] w-[18px] cursor-pointer accent-pn-ink';
/** Phones: only while selecting. */
const SELECT_ONLY = 'hidden group-data-[selecting=true]/customers:flex @3xl/list:flex';

export function CustomerRows({
  rows,
  locale,
  nowMs,
  showBusinessName,
  segment,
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
  /** The group the list is limited to; its name is then left off the rows. */
  segment: CustomerSegment | null;
  /** "12 müşteri" */
  countLabel: string;
  detailHref: (key: string) => string;
  footer?: ReactNode;
}) {
  const isTr = locale === 'tr';
  const decimal = new Intl.NumberFormat(isTr ? 'tr-TR' : 'en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  return (
    <CustomerSelect
      isTr={isTr}
      countLabel={countLabel}
      selectAll={
        <label className={`${SELECT_ONLY} min-h-[44px] cursor-pointer items-center gap-3 text-[14px] text-pn-muted`}>
          <input type="checkbox" data-select-all className={TICK} />
          {isTr ? 'Hepsini seç' : 'Select all'}
        </label>
      }
    >
      <ul className="divide-y divide-pn-line border-t border-pn-line">
        {rows.map((row) => {
          const name = row.name?.trim() || (isTr ? 'İsimsiz' : 'No name');
          const contact = row.email || row.phone;
          const comment = row.lastComment?.trim();
          const when = formatRelativeTime(row.lastAt.toISOString(), isTr ? 'tr' : 'en', nowMs);
          const times = isTr ? `${row.ratings} puan` : `${row.ratings} ${row.ratings === 1 ? 'rating' : 'ratings'}`;
          // "Yeni" is every second row: only the groups that say something.
          const group = row.segment !== 'new' && row.segment !== segment ? row.segment : null;
          const business = showBusinessName ? row.restaurantName : null;
          return (
            <li
              key={row.key}
              className={`relative flex min-h-[72px] items-center gap-3 px-5 py-3 transition-colors hover:bg-pn-canvas has-[input:checked]:bg-pn-accent-soft max-sm:hover:bg-transparent max-sm:has-[input:checked]:bg-pn-accent-soft sm:px-6 @3xl/list:gap-5 ${
                row.archived ? 'text-pn-muted' : ''
              }`}
            >
              <label
                className={`${SELECT_ONLY} relative z-10 -ml-3 -mr-1 h-11 w-9 shrink-0 cursor-pointer items-center justify-center max-sm:static max-sm:after:absolute max-sm:after:inset-0 max-sm:after:z-10 max-sm:after:content-['']`}
              >
                <input
                  type="checkbox"
                  data-customer-key={row.key}
                  aria-label={isTr ? `${name}, seç` : `Select ${name}`}
                  className={TICK}
                />
              </label>

              <div className="min-w-0 flex-1 @3xl/list:max-w-[16rem] @3xl/list:flex-none @3xl/list:basis-[16rem]">
                <p className="flex min-w-0 items-baseline gap-2">
                  <Link
                    href={detailHref(row.key)}
                    scroll={false}
                    className="min-w-0 truncate text-[15px] font-medium text-pn-ink after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-[16px] focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-pn-accent"
                  >
                    {name}
                  </Link>
                  {group && (
                    <span className={`shrink-0 text-[13px] ${group === 'risk' ? 'text-pn-negative' : 'text-pn-muted'}`}>
                      {customerGroupLabel(group, locale)}
                    </span>
                  )}
                </p>
                <p className="mt-0.5 truncate text-[14px] text-pn-muted @3xl/list:hidden">{comment || contact}</p>
                <p className="mt-0.5 hidden truncate text-[13px] text-pn-muted @3xl/list:block">
                  {[contact, business].filter(Boolean).join(', ')}
                </p>
              </div>

              <p className="hidden min-w-0 flex-1 truncate text-[14px] @3xl/list:block">
                <span className={comment ? 'text-pn-ink' : 'text-pn-muted'}>
                  {comment || (isTr ? 'Yorum yazmadı' : 'No comment')}
                </span>
              </p>

              <div className="shrink-0 text-right @3xl/list:w-[120px]">
                <p className="text-[13px] leading-[1.4] text-pn-muted @3xl/list:text-[14px] @3xl/list:text-pn-ink">{when}</p>
                <p
                  className={`mt-0.5 flex items-center justify-end gap-1 text-[14px] @3xl/list:text-[13px] ${
                    row.avgRating < 3 ? 'text-pn-negative' : 'text-pn-ink'
                  }`}
                >
                  <span className="hidden text-pn-muted @3xl/list:inline">{times},</span>
                  <span className="sr-only">{isTr ? 'ortalama puan' : 'average rating'}</span>
                  {decimal.format(row.avgRating)}
                  <Star size={12} strokeWidth={0} className="fill-current" aria-hidden="true" />
                </p>
              </div>

              <div className="relative z-10 hidden w-[92px] shrink-0 justify-end gap-1 @3xl/list:flex">
                {row.email && (
                  <a
                    href={`mailto:${row.email}`}
                    className="pn-quiet-btn"
                    aria-label={isTr ? `${name}, e-posta yaz` : `Email ${name}`}
                    title={isTr ? 'E-posta yaz' : 'Email'}
                  >
                    <Mail size={17} aria-hidden="true" />
                  </a>
                )}
                {row.phone && (
                  <a
                    href={`tel:${row.phone}`}
                    className="pn-quiet-btn"
                    aria-label={isTr ? `${name}, ara` : `Call ${name}`}
                    title={isTr ? 'Ara' : 'Call'}
                  >
                    <Phone size={17} aria-hidden="true" />
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {footer}
    </CustomerSelect>
  );
}
