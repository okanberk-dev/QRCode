'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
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
    label: (n: RedirectMinRating) => (n === 5 ? '5 yıldız' : '4 ve 5 yıldız'),
    below: (n: RedirectMinRating) => (n === 5 ? '1-4 yıldız' : '1-3 yıldız'),
    note: (below: string) =>
      `${below} verene önce size özel form açılır; yorum sayfasının bağlantısı aynı ekranda durur.`,
    saved: 'Kaydedildi',
    saveError: 'Ayar kaydedilemedi. Yeniden deneyin.',
    groupLabel: 'Yönlendirme eşiği',
  },
  en: {
    label: (n: RedirectMinRating) => (n === 5 ? '5 stars' : '4 and 5 stars'),
    below: (n: RedirectMinRating) => (n === 5 ? '1-4 stars' : '1-3 stars'),
    note: (below: string) =>
      `With ${below}, your private form opens first; the link to the review page stays on the same screen.`,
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
      <div role="radiogroup" aria-labelledby={labelId} aria-label={labelId ? undefined : copy.groupLabel} className="pn-seg max-sm:flex max-sm:w-full max-sm:[&>*]:flex-1">
        {OPTIONS.map((option, index) => {
          const active = selected === option;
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
              className="pn-seg-item"
            >
              {copy.label(option)}
            </button>
          );
        })}
      </div>

      <p className="mt-2 text-[13px] leading-[1.5] text-pn-muted">{copy.note(copy.below(selected))}</p>

      {error && (
        <p role="alert" className="mt-2 text-[13px] text-pn-negative">
          {error}
        </p>
      )}
      {/* Always mounted so the change is announced; takes no space while empty. */}
      <p role="status" aria-live="polite" className="text-[13px] text-pn-positive [&:not(:empty)]:mt-1">
        {saved ? copy.saved : ''}
      </p>
    </div>
  );
}
