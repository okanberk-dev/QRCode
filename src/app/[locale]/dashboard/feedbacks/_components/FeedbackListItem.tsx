'use client';

import { needsReply, redirectBadgeLabel } from '@/lib/feedback-metrics';
import type { Locale } from '@/lib/translations';
import { feedbackOriginText } from '@/components/dashboard/feedbacks/FeedbackOrigin';
import { RatingBadge } from '@/components/dashboard/feedbacks/RatingBadge';
import { feedbackStatuses } from './feedback-status';
import type { FeedbackRow } from './types';
import { formatDateTime, timeAgoLabel } from './utils';

interface FeedbackListItemProps {
  feedback: FeedbackRow;
  isActive: boolean;
  isPulsed: boolean;
  locale: Locale;
  /** Show the business name — only when the owner is viewing all businesses. */
  showBusiness: boolean;
  onSelect: (id: string) => void;
}

/**
 * Review row: rating, name, one status word, how long ago; under it at most two
 * lines of what the customer wrote with the QR point on the right. Hairlines
 * between rows, no fill of its own; the open review is tinted, an unread one
 * carries a small dot.
 */
export function FeedbackListItem({
  feedback: r,
  isActive,
  isPulsed,
  locale,
  showBusiness,
  onSelect,
}: FeedbackListItemProps) {
  const isTr = locale === 'tr';
  // Stage 13 (§38.83) — eski feedback'lerde isRead undefined → okunmamış.
  const isUnread = r.isRead === false || r.isRead === undefined;
  const customerLabel = r.customerName || (isTr ? 'İsimsiz müşteri' : 'Unnamed customer');
  const stateLabel = r.isReplied
    ? isTr
      ? 'yanıtlandı'
      : 'replied'
    : r.isPending
      ? isTr
        ? 'beklemede'
        : 'pending'
      : isUnread
        ? isTr
          ? 'okunmamış'
          : 'unread'
        : needsReply(r)
          ? isTr
            ? 'yanıt bekliyor'
            : 'awaiting reply'
          : null;
  const status = feedbackStatuses(r, isTr)[0];
  const place = [showBusiness ? r.restaurant?.name : null, feedbackOriginText(r.tableNumber, isTr)]
    .filter(Boolean)
    .join(', ');

  return (
    <li data-feedback-id={r.id}>
      <button
        id={`feedback-option-${r.id}`}
        type="button"
        role="option"
        aria-selected={isActive}
        aria-label={[customerLabel, `${r.rating}/5`, stateLabel].filter(Boolean).join(', ')}
        onClick={() => onSelect(r.id)}
        className={`flex min-h-[64px] w-full items-start gap-3 px-4 py-2.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pn-ink ${
          isActive ? 'bg-pn-accent-soft' : 'hover:bg-[#F6F6F6]'
        } ${isPulsed ? 'ring-2 ring-inset ring-pn-ink' : ''}`}
      >
        <RatingBadge rating={r.rating} isTr={isTr} size="md" className="mt-0.5" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 truncate text-[15px] font-medium leading-[22px] text-pn-ink">{customerLabel}</span>
            {status && <span className={`shrink-0 text-[13px] ${status.className}`}>{status.label}</span>}
            <time
              dateTime={r.createdAt}
              title={formatDateTime(r.createdAt, locale)}
              className="ml-auto inline-flex shrink-0 items-center gap-1.5 pl-1 text-[13px] text-pn-muted"
            >
              {isUnread && (
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full bg-pn-accent"
                  title={isTr ? 'Okunmamış' : 'Unread'}
                />
              )}
              {timeAgoLabel(r.createdAt, locale)}
            </time>
          </span>
          <span className="flex items-baseline gap-3 text-[14px] leading-[20px] text-pn-muted">
            <span className="line-clamp-2 min-w-0 flex-1 break-words">
              {r.redirected
                ? redirectBadgeLabel(r.platform, isTr)
                : r.comment || (isTr ? 'Yalnız puan verdi' : 'Rating only')}
            </span>
            {place && <span className="max-w-[40%] shrink-0 truncate text-[13px]">{place}</span>}
          </span>
        </span>
      </button>
    </li>
  );
}

export default FeedbackListItem;
