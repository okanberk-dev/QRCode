import { Star } from 'lucide-react';
import { Modal, PulseSelect } from '@/components/ui';
import type { InboxFilterState } from './inbox-client';

/** Number of filters that are on (the search has its own field). */
export function inboxFilterCount(filter: InboxFilterState): number {
  return (filter.stars.length > 0 ? 1 : 0) + (filter.text !== 'all' ? 1 : 0) + (filter.from || filter.to ? 1 : 0);
}

/** "Filtreler" of the Google reply inbox: stars, with or without text, dates. Every control applies at once. */
export function InboxFilters({
  filter,
  onChange,
  onClear,
  onClose,
  locale,
}: {
  filter: InboxFilterState;
  onChange: (patch: Partial<InboxFilterState>) => void;
  onClear: () => void;
  onClose: () => void;
  locale: 'tr' | 'en';
}) {
  const isTr = locale === 'tr';
  const label = 'mb-1.5 block text-[14px] text-pn-ink';
  return (
    <Modal
      title={isTr ? 'Filtreler' : 'Filters'}
      onClose={onClose}
      size={460}
      footer={
        <>
          {inboxFilterCount(filter) > 0 && (
            <button type="button" onClick={onClear} className="bz-btn">
              {isTr ? 'Filtreleri temizle' : 'Clear filters'}
            </button>
          )}
          <button type="button" onClick={onClose} className="bz-btn-primary">
            {isTr ? 'Yorumları göster' : 'Show reviews'}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <fieldset>
          <legend className={label}>{isTr ? 'Puan' : 'Rating'}</legend>
          <div className="flex flex-wrap gap-2">
            {[5, 4, 3, 2, 1].map((n) => {
              const on = filter.stars.includes(n);
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={on}
                  aria-label={isTr ? `${n} yıldız` : `${n} ${n === 1 ? 'star' : 'stars'}`}
                  onClick={() =>
                    onChange({
                      stars: on ? filter.stars.filter((s) => s !== n) : [...filter.stars, n].sort((a, b) => a - b),
                    })
                  }
                  className={`inline-flex h-11 min-w-[52px] items-center justify-center gap-1 rounded-full border px-3 text-[15px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-ink ${
                    on ? 'border-pn-ink bg-pn-accent-soft font-medium text-pn-ink' : 'border-pn-line-strong text-pn-ink hover:border-pn-ink'
                  }`}
                >
                  {n}
                  <Star size={12} fill="currentColor" strokeWidth={0} aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </fieldset>
        <div>
          <span id="google-filter-text" className={label}>
            {isTr ? 'Yorum metni' : 'Review text'}
          </span>
          <PulseSelect
            value={filter.text}
            onChange={(v) => onChange({ text: v as InboxFilterState['text'] })}
            options={[
              { value: 'all', label: isTr ? 'Bütün yorumlar' : 'All reviews' },
              { value: 'with', label: isTr ? 'Metin yazılanlar' : 'With text' },
              { value: 'without', label: isTr ? 'Yalnız puan verilenler' : 'Rating only' },
            ]}
            aria-labelledby="google-filter-text"
            className="w-full"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className={label}>{isTr ? 'Başlangıç' : 'From'}</span>
            <input
              type="date"
              className="bz-input w-full min-w-0"
              value={filter.from}
              max={filter.to || undefined}
              onChange={(e) => onChange({ from: e.target.value })}
            />
          </label>
          <label>
            <span className={label}>{isTr ? 'Bitiş' : 'To'}</span>
            <input
              type="date"
              className="bz-input w-full min-w-0"
              value={filter.to}
              min={filter.from || undefined}
              onChange={(e) => onChange({ to: e.target.value })}
            />
          </label>
        </div>
      </div>
    </Modal>
  );
}
