'use client';

import { AlertBanner, EmptyState, ErrorState } from '@/components/ui';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import type { Locale } from '@/lib/translations';
import type { DegradedMeta, FeedbackRow } from './types';
import { FeedbackListItem } from './FeedbackListItem';

interface FeedbackListProps {
  locale: Locale;
  loading: boolean;
  filteredList: FeedbackRow[];
  activeId: string | null;
  pulsedId: string | null;
  hasActiveFilter: boolean;
  onResetFilters: () => void;
  /** Show the business name on each row (owner viewing all businesses). */
  showBusiness: boolean;
  onSelect: (id: string) => void;
  degraded: DegradedMeta | null;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  /** İlk sayfa fetch'i başarısız — "Yorum yok" yerine hata + retry göster. */
  listError: boolean;
  /** "Daha fazla" fetch'i başarısız — buton altında inline uyarı. */
  loadMoreError: boolean;
  onRetryList: () => void;
}

/** Skeleton row — same anatomy as FeedbackListItem (badge · name/time · comment). */
export function FeedbackListSkeletonRow() {
  return (
    <div className="flex h-[84px] items-start gap-3 border-t border-pn-line px-4 py-3 first:border-t-0" aria-hidden="true">
      <SkBox className="h-10 w-10 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1 space-y-2 pt-0.5">
        <div className="flex items-center justify-between gap-3">
          <SkBox className="h-4 w-32" />
          <SkBox className="h-3 w-12" />
        </div>
        <SkBox className="h-3 w-full" />
        <SkBox className="h-3 w-2/3" />
      </div>
    </div>
  );
}

export function FeedbackList({
  locale,
  loading,
  filteredList,
  activeId,
  pulsedId,
  hasActiveFilter,
  onResetFilters,
  showBusiness,
  onSelect,
  degraded,
  hasMore,
  loadingMore,
  onLoadMore,
  listError,
  loadMoreError,
  onRetryList,
}: FeedbackListProps) {
  const isTr = locale === 'tr';

  const focusFeedbackOption = (id: string) => {
    window.requestAnimationFrame(() => {
      document.getElementById(`feedback-option-${id}`)?.focus();
    });
  };

  const selectByKeyboard = (targetIndex: number) => {
    if (filteredList.length === 0) return;
    const boundedIndex = Math.max(0, Math.min(filteredList.length - 1, targetIndex));
    const nextId = filteredList[boundedIndex]?.id;
    if (!nextId) return;
    onSelect(nextId);
    focusFeedbackOption(nextId);
  };

  const handleListKeyDown = (event: React.KeyboardEvent<HTMLUListElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const currentIndex = activeId
      ? filteredList.findIndex((feedback) => feedback.id === activeId)
      : -1;
    if (event.key === 'Home') {
      selectByKeyboard(0);
      return;
    }
    if (event.key === 'End') {
      selectByKeyboard(filteredList.length - 1);
      return;
    }
    const nextIndex =
      currentIndex === -1
        ? event.key === 'ArrowUp'
          ? filteredList.length - 1
          : 0
        : currentIndex + (event.key === 'ArrowDown' ? 1 : -1);
    selectByKeyboard(nextIndex);
  };

  return (
    <div
      id="feedback-list"
      className="flex min-h-0 flex-col"
      role="region"
      aria-label={isTr ? 'Yorum listesi' : 'Review list'}
      aria-busy={loading || undefined}
    >
      {degraded && (
        <div className="px-4 py-2">
          <AlertBanner kind="warn">
            {isTr
              ? degraded.joinFilters
                ? 'Yanıt ve işaret filtreleri şu an kullanılamıyor, veritabanı güncellemesi bekleniyor.'
                : `${degraded.joins ? 'Yanıt ve işaret durumu' : 'Etiket filtreleri'} şu an kullanılamıyor, veritabanı güncellemesi bekleniyor.`
              : degraded.joinFilters
                ? 'Filters (reply / flag) temporarily unavailable, database update pending.'
                : `${degraded.joins ? 'Reply/flag status' : 'Tag filters'} temporarily unavailable, database update pending.`}
          </AlertBanner>
        </div>
      )}

      {loading ? (
        <div>
          <span className="sr-only" role="status">
            {isTr ? 'Yorumlar yükleniyor' : 'Loading reviews'}
          </span>
          {Array.from({ length: 6 }).map((_, i) => (
            <FeedbackListSkeletonRow key={i} />
          ))}
        </div>
      ) : listError ? (
        <div className="p-2">
          <ErrorState
            title={isTr ? 'Yorumlar yüklenemedi' : 'Could not load reviews'}
            body={
              isTr
                ? 'Liste sunucudan alınamadı. Bu, yorumunuz olmadığı anlamına gelmez.'
                : 'The list could not be fetched. This does not mean you have no reviews.'
            }
            onRetry={onRetryList}
            retryLabel={isTr ? 'Yeniden dene' : 'Try again'}
          />
        </div>
      ) : (
        <>
          {filteredList.length === 0 ? (
            <div className="p-2">
              <EmptyState
                title={hasActiveFilter ? (isTr ? 'Eşleşen yorum yok' : 'No matching reviews') : isTr ? 'Henüz yorum yok' : 'No reviews yet'}
                body={
                  hasMore
                    ? isTr
                      ? 'Aşağıdan daha eski yorumları yükleyebilirsiniz.'
                      : 'You can load older reviews below.'
                    : hasActiveFilter
                      ? undefined
                      : isTr
                        ? 'QR kodunuz okutulup puan verildikçe burada görünür.'
                        : 'They show up here as customers scan your QR code.'
                }
                action={
                  hasActiveFilter ? (
                    <button type="button" onClick={onResetFilters} className="bz-btn">
                      {isTr ? 'Filtreleri temizle' : 'Clear filters'}
                    </button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <ul
              role="listbox"
              className="pn-list"
              aria-label={isTr ? 'Yorumlar' : 'Reviews'}
              aria-activedescendant={activeId ? `feedback-option-${activeId}` : undefined}
              onKeyDown={handleListKeyDown}
            >
              {filteredList.map((r) => (
                <FeedbackListItem
                  key={r.id}
                  feedback={r}
                  isActive={activeId === r.id}
                  isPulsed={pulsedId === r.id}
                  locale={locale}
                  showBusiness={showBusiness}
                  onSelect={onSelect}
                />
              ))}
            </ul>
          )}
          {/* "Daha fazla göster" — only for inboxes over one page (100). */}
          {hasMore && (
            <div className="flex flex-col items-center gap-2 px-3 py-4">
              <button
                type="button"
                onClick={onLoadMore}
                disabled={loadingMore}
                aria-busy={loadingMore || undefined}
                className="bz-btn"
              >
                {isTr ? 'Daha eskileri göster' : 'Show older ones'}
              </button>
              {loadMoreError && (
                <p role="alert" className="text-[13px] text-pn-negative">
                  {isTr
                    ? 'Sonraki sayfa yüklenemedi. Yeniden deneyin.'
                    : 'Could not load the next page. Try again.'}
                </p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default FeedbackList;
