'use client';

import { Search, X } from 'lucide-react';
import { useMenuCopy } from '../kit/useMenuCopy';
import { ariaKeysFor } from '../menu-keys';

/**
 * Item search. The toolbar shows it always; the phone bar opens it over the
 * category chips (`onClose`). `/` focuses the visible one (`data-menu-search`).
 */
export function SearchField({
  id, query, onQuery, onClose, autoFocus = false, className = '',
}: {
  id: string;
  query: string;
  onQuery: (q: string) => void;
  /** Phone bar: ✕ and Esc clear the text and give the chips back. */
  onClose?: () => void;
  autoFocus?: boolean;
  className?: string;
}) {
  const copy = useMenuCopy();
  return (
    <div className={`relative ${className}`}>
      <Search size={16} strokeWidth={1.9} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-pn-muted" aria-hidden="true" />
      <input
        id={id}
        data-menu-search=""
        type="search"
        value={query}
        // Opened by a tap on the search button: the field is what was asked for.
        autoFocus={autoFocus}
        onChange={(e) => onQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape' || !(query || onClose)) return;
          e.preventDefault();
          e.stopPropagation();
          onQuery('');
          onClose?.();
        }}
        aria-keyshortcuts={ariaKeysFor('search')}
        placeholder={copy.outline.searchPlaceholder}
        aria-label={copy.outline.searchLabel}
        enterKeyHint="search"
        autoComplete="off"
        className="bz-input h-11 w-full !pl-10 !pr-11 [&::-webkit-search-cancel-button]:hidden"
      />
      {(query || onClose) && (
        <button
          type="button"
          onClick={() => {
            onQuery('');
            onClose?.();
          }}
          aria-label={onClose ? copy.outline.closeSearch : copy.outline.clearSearch}
          className="absolute right-0 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-pn-muted hover:text-pn-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
        >
          <X size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
