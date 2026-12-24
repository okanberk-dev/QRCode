'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { Check, Loader2, Star } from 'lucide-react';
import { AlertBanner } from '@/components/ui';
import { REDIRECT_MIN_RATING_OPTIONS, normalizeRedirectMinRating, type RedirectMinRating } from '@/lib/constants';

interface RedirectThresholdPickerProps {
  restaurantId: string;
  /** Stored threshold. NULL / drifted values fall back to the default (5). */
  initialValue: number | null;
  locale: 'tr' | 'en';
  /** Id of a visible label element; falls back to an aria-label. */
  labelId?: string;
  /** Fires after a successful PUT so the parent can keep its row in sync. */
  onSaved?: (next: RedirectMinRating) => void;
}

const SAVED_NOTICE_MS = 2500;

/** Stricter option first (it is the default). */
const OPTIONS: readonly RedirectMinRating[] = [...REDIRECT_MIN_RATING_OPTIONS].sort((a, b) => b - a);

const COPY = {
  tr: {
    label: (n: RedirectMinRating) => (n === 5 ? '5 yıldız verene' : '4 ve 5 yıldız verene'),
    below: (n: RedirectMinRating) => (n === 5 ? '1-4 yıldız' : '1-3 yıldız'),
    note: (below: string) =>
      `${below} verene önce size özel form açılır. Herkese açık yorum linki de aynı ekranda durur; müşteri dilediğini kullanır.`,
    saved: 'Kaydedildi',
    saveError: 'Ayar kaydedilemedi. Tekrar deneyin.',
    groupLabel: 'Yönlendirme eşiği',
  },
  en: {
    label: (n: RedirectMinRating) => (n === 5 ? 'After 5 stars' : 'After 4 or 5 stars'),
    below: (n: RedirectMinRating) => (n === 5 ? '1-4 stars' : '1-3 stars'),
    note: (below: string) =>
      `With ${below}, your private form opens first. The public review link stays on the same screen; the customer picks either.`,
    saved: 'Saved',
    saveError: 'Could not save the setting. Try again.',
    groupLabel: 'Rating threshold',
  },
} as const;

/**
 * Which rating opens a public review page (`Restaurant.redirectMinRating`,
 * default 5). Saves itself like `<DefaultRedirectPicker>`: optimistic, PUT to
 * /api/restaurants/[id], back to the old value with an inline error on
 * failure.
 *
 * Keyboard: WAI-ARIA radio group — roving tabindex (only the checked option
 * is in the tab order), arrow keys move + select.
 */
export default function RedirectThresholdPicker({
  restaurantId,
  initialValue,
  locale,
  labelId,
  onSaved,
}: RedirectThresholdPickerProps) {
  const copy = COPY[locale] ?? COPY.tr;
  const [selected, setSelected] = useState<RedirectMinRating>(normalizeRedirectMinRating(initialValue));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState<RedirectMinRating | null>(null);
  const [isPending, startTransition] = useTransition();
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const savedTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (savedTimer.current) window.clearTimeout(savedTimer.current);
    },
    [],
  );

  const persist = (next: RedirectMinRating) => {
    if (next === selected || isPending) return;
    const previous = selected;
    setSelected(next); // optimistic
    setPending(next);
    setError(null);
    setSaved(false);

    startTransition(async () => {
      try {
        const res = await fetch(`/api/restaurants/${restaurantId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ redirectMinRating: next }),
        });
        if (!res.ok) {
          setSelected(previous); // revert — never leave the UI claiming a save that failed
          setError(copy.saveError);
          return;
        }
        onSaved?.(next);
        setSaved(true);
        if (savedTimer.current) window.clearTimeout(savedTimer.current);
        savedTimer.current = window.setTimeout(() => setSaved(false), SAVED_NOTICE_MS);
      } catch {
        setSelected(previous);
        setError(copy.saveError);
      } finally {
        setPending(null);
      }
    });
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = OPTIONS.length;
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % count;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + count) % count;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = count - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    optionRefs.current[nextIndex]?.focus();
    persist(OPTIONS[nextIndex]);
  };

  return (
    <div>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        aria-label={labelId ? undefined : copy.groupLabel}
        className="grid gap-2"
      >
        {OPTIONS.map((option, index) => {
          const active = selected === option;
          const busy = isPending && pending === option;
          return (
            <button
              key={option}
              ref={(node) => {
                optionRefs.current[index] = node;
              }}
              type="button"
              role="radio"
              aria-checked={active}
              tabIndex={active ? 0 : -1}
              // aria-disabled (not `disabled`) while saving: a disabled button
              // would drop keyboard focus mid arrow-key navigation.
              aria-disabled={isPending || undefined}
              onClick={() => persist(option)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={`flex min-h-[52px] items-center gap-3 rounded-[16px] px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-2 aria-disabled:cursor-wait ${
                active ? 'bg-pn-accent-soft ring-[1.5px] ring-inset ring-pn-accent' : 'bg-pn-canvas hover:bg-[#EBEBEB]'
              }`}
            >
              <span className="min-w-0 flex-1 text-[14px] font-medium text-pn-ink">{copy.label(option)}</span>
              <span aria-hidden="true" className="flex shrink-0 gap-0.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    size={14}
                    strokeWidth={0}
                    className={`fill-current ${star <= option ? 'text-pn-ink' : 'text-[#D6D6D6]'}`}
                  />
                ))}
              </span>
              <span
                aria-hidden="true"
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                  active ? 'bg-pn-accent text-white' : 'shadow-[inset_0_0_0_1.5px_#C4C4C4]'
                }`}
              >
                {busy ? (
                  <Loader2 size={12} className="animate-spin" strokeWidth={2.4} />
                ) : active ? (
                  <Check size={12} strokeWidth={3} />
                ) : null}
              </span>
            </button>
          );
        })}
      </div>

      <p className="mt-3 text-[13px] leading-[1.55] text-pn-muted">{copy.note(copy.below(selected))}</p>

      {error && (
        <div className="mt-3">
          <AlertBanner kind="danger" onDismiss={() => setError(null)}>
            {error}
          </AlertBanner>
        </div>
      )}
      {/* Always mounted so the change is announced; takes no space while empty. */}
      <p
        role="status"
        aria-live="polite"
        className="flex items-center gap-1 text-[13px] font-medium text-pn-positive [&:not(:empty)]:mt-2"
      >
        {saved && (
          <>
            <Check size={13} strokeWidth={2.5} aria-hidden="true" />
            {copy.saved}
          </>
        )}
      </p>
    </div>
  );
}
