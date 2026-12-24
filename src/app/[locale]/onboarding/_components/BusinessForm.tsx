'use client';

// The one form of the first run: the business on Google (or typed by hand)
// and what kind of place it is. Google's category fills the kind in; name,
// address and city become the owner's own data once they confirm the form.

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronRight, Loader2 } from 'lucide-react';
import { FIELD, LABEL, TEXT_LINK } from '@/components/auth/auth-ui';
import { SECTORS } from '@/lib/sectors';
import type { PlacesSearchResultRow } from '@/lib/google-places';
import { cityFromAddress, guessSectorFromCategory } from '@/lib/onboarding/place-prefill';

export interface OnboardingBusiness {
  bizName: string;
  sector: string;
  city: string;
  address: string;
  /** The Google listing that was picked; null = typed by hand. */
  placeId: string | null;
}

/** What the free Google profile check hands over. */
export interface Handoff {
  placeId: string | null;
  query: string | null;
}

type SearchState = 'idle' | 'searching' | 'done' | 'off';

interface Props {
  isTr: boolean;
  /** The saved draft has been read. */
  loaded: boolean;
  data: OnboardingBusiness;
  change: (patch: Partial<OnboardingBusiness>) => void;
  /** Name and city are typed instead of searched. */
  typing: boolean;
  setTyping: (on: boolean) => void;
  handoff: Handoff;
  /** The handed-over search runs once per page load. */
  onHandoffUsed: () => void;
}

export default function BusinessForm({ isTr, loaded, data, change, typing, setTyping, handoff, onHandoffUsed }: Props) {
  const [query, setQuery] = useState('');
  const [state, setState] = useState<SearchState>('idle');
  const [results, setResults] = useState<PlacesSearchResultRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const { bizName, sector, city } = data;

  const pick = useCallback(
    (place: PlacesSearchResultRow) =>
      change({
        placeId: place.placeId,
        bizName: place.displayName.slice(0, 200),
        address: (place.formattedAddress ?? '').slice(0, 300),
        city: cityFromAddress(place.formattedAddress) ?? city,
        sector: guessSectorFromCategory(place.category) ?? sector,
      }),
    [change, city, sector],
  );

  const search = useCallback(
    async (text: string, preselect: string | null = null) => {
      const q = text.replace(/\s+/g, ' ').trim();
      if (q.length < 2) {
        setError(isTr ? 'En az 2 harf yazın.' : 'Type at least 2 letters.');
        return;
      }
      setError(null);
      setState('searching');
      try {
        const res = await fetch('/api/google/places/search', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ query: q.slice(0, 180), locale: isTr ? 'tr' : 'en' }),
        });
        const body = (await res.json().catch(() => null)) as { places?: PlacesSearchResultRow[]; code?: string } | null;
        if (!res.ok) {
          setResults([]);
          if (body?.code === 'GOOGLE_PLACES_NOT_CONFIGURED') {
            // Keep what was typed: it becomes the business name.
            setState('off');
            setTyping(true);
            if (!bizName.trim()) change({ bizName: q.slice(0, 200) });
            return;
          }
          setState('done');
          setError(
            res.status === 429
              ? isTr
                ? 'Çok fazla arama yaptınız. Biraz sonra tekrar deneyin ya da adı kendiniz yazın.'
                : 'Too many searches. Try again later or type the name yourself.'
              : isTr
                ? 'Google araması şu an çalışmıyor. Adı kendiniz yazabilirsiniz.'
                : 'Google search isn’t working right now. You can type the name yourself.',
          );
          return;
        }
        const places = Array.isArray(body?.places) ? body.places.slice(0, 6) : [];
        setResults(places);
        setState('done');
        if (places.length === 0) {
          setError(isTr ? 'Sonuç yok. Adı kısaltmayı ya da semt eklemeyi deneyin.' : 'No results. Try a shorter name or add the area.');
          return;
        }
        const match = preselect ? places.find((p) => p.placeId === preselect) : undefined;
        if (match) pick(match);
      } catch {
        setState('done');
        setError(isTr ? 'Bağlantı kurulamadı. Tekrar deneyin.' : 'Connection error. Please try again.');
      }
    },
    [isTr, pick, change, setTyping, bizName],
  );

  // From the free profile check: run that search once and pick the listing.
  // Otherwise the box starts with the name from an earlier visit.
  useEffect(() => {
    if (!loaded || started.current) return;
    started.current = true;
    if (data.placeId) return;
    if (handoff.query) {
      setQuery(handoff.query);
      onHandoffUsed();
      void search(handoff.query, handoff.placeId);
      return;
    }
    if (data.bizName) setQuery(data.bizName);
  }, [loaded, handoff, data.placeId, data.bizName, search, onHandoffUsed]);

  if (data.placeId) {
    return (
      <div className="space-y-7">
        <div className="flex items-start gap-4 rounded-[24px] bg-[#F5F5F3] p-5 sm:p-6">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0A0A0A] text-[#C6F24E]">
            <Check size={15} strokeWidth={3} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-medium leading-[1.4] text-[#0A0A0A]">
              {isTr ? 'Google yorum bağlantınız hazır' : 'Your Google review link is ready'}
            </p>
            {data.address && <p className="mt-1 text-[15px] leading-[1.5] text-[#525252]">{data.address}</p>}
          </div>
          <button
            type="button"
            onClick={() => {
              setQuery(data.bizName);
              change({ placeId: null });
            }}
            className={`-my-1 min-h-[44px] shrink-0 text-[16px] ${TEXT_LINK}`}
          >
            {isTr ? 'Değiştir' : 'Change'}
          </button>
        </div>
        <Row label={isTr ? 'QR kartında yazacak ad' : 'Name on the QR card'}>
          <input value={data.bizName} onChange={(e) => change({ bizName: e.target.value.slice(0, 200) })} className={FIELD} autoComplete="organization" />
        </Row>
        <Kind isTr={isTr} value={data.sector} onChange={(id) => change({ sector: id })} />
      </div>
    );
  }

  if (typing) {
    return (
      <div className="space-y-7">
        {state === 'off' && (
          <p className="text-[16px] leading-[1.6] text-[#525252]">
            {isTr ? 'Google araması şu an kapalı, adı siz yazın. Google’ı sonra panelden bağlarsınız.' : 'Google search is off right now, so type the name. You can link Google later in the panel.'}
          </p>
        )}
        <Row label={isTr ? 'İşletme adı' : 'Business name'}>
          <input
            value={data.bizName}
            onChange={(e) => change({ bizName: e.target.value.slice(0, 200) })}
            placeholder={isTr ? 'örn. Moda Kahvecisi' : 'e.g. Moda Coffee'}
            className={FIELD}
            autoComplete="organization"
          />
        </Row>
        <Row label={isTr ? 'Şehir (isteğe bağlı)' : 'City (optional)'}>
          <input value={data.city} onChange={(e) => change({ city: e.target.value.slice(0, 100) })} className={FIELD} autoComplete="address-level2" />
        </Row>
        <Kind isTr={isTr} value={data.sector} onChange={(id) => change({ sector: id })} />
        {state !== 'off' && (
          <button type="button" onClick={() => setTyping(false)} className={`inline-flex min-h-[44px] items-center text-[16px] ${TEXT_LINK}`}>
            {isTr ? 'Google’da arayın' : 'Search on Google'}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void search(query);
        }}
      >
        <label htmlFor="onboarding-search" className={LABEL}>
          {isTr ? 'İşletme adı ve semt' : 'Business name and area'}
        </label>
        <div className="relative">
          <input
            id="onboarding-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isTr ? 'örn. Moda Kahvecisi Kadıköy' : 'e.g. Moda Coffee Kadıköy'}
            className={`${FIELD} !pr-[104px] [&::-webkit-search-cancel-button]:hidden`}
            maxLength={180}
            enterKeyHint="search"
            autoComplete="organization"
          />
          <button
            type="submit"
            disabled={state === 'searching'}
            aria-busy={state === 'searching' || undefined}
            className="absolute right-[5px] top-[5px] inline-flex h-11 min-w-[84px] items-center justify-center rounded-[12px] bg-[#0A0A0A] px-5 text-[16px] font-semibold text-white transition-colors hover:bg-[#262626] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2 disabled:opacity-60"
          >
            {state === 'searching' ? <Loader2 size={18} className="animate-spin" aria-label={isTr ? 'Aranıyor' : 'Searching'} /> : isTr ? 'Ara' : 'Search'}
          </button>
        </div>
      </form>

      <div aria-live="polite">
        {error && <p className="text-[15px] leading-[1.5] text-[#B91C1C]">{error}</p>}
        {results.length > 0 && (
          <>
            <p className={LABEL}>{isTr ? 'Hangisi sizin?' : 'Which one is yours?'}</p>
            <ul className="divide-y divide-[#E5E5E3] overflow-hidden rounded-[24px] bg-[#F5F5F3]">
              {results.map((place) => (
                <li key={place.placeId}>
                  <button
                    type="button"
                    onClick={() => pick(place)}
                    className="flex min-h-[72px] w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-[#EDEDEA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0A0A0A]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[17px] font-medium text-[#0A0A0A]">{place.displayName}</span>
                      {place.formattedAddress && <span className="mt-0.5 block truncate text-[15px] text-[#525252]">{place.formattedAddress}</span>}
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-[#737373]" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[13px] text-[#6B6B6B]">{isTr ? 'Sonuçlar: Google Maps' : 'Results: Google Maps'}</p>
          </>
        )}
      </div>

      <button
        type="button"
        onClick={() => {
          setTyping(true);
          if (!data.bizName && query.trim()) change({ bizName: query.trim().slice(0, 200) });
        }}
        className={`inline-flex min-h-[44px] items-center text-left text-[16px] ${TEXT_LINK}`}
      >
        {isTr ? 'Google’da yok, kendim yazacağım' : 'It isn’t on Google, I’ll type it'}
      </button>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      {children}
    </label>
  );
}

/** Decides which review platforms and templates the panel suggests; can be changed later. */
function Kind({ isTr, value, onChange }: { isTr: boolean; value: string; onChange: (id: string) => void }) {
  const name = useId();
  return (
    <fieldset>
      <legend className={LABEL}>{isTr ? 'İşletme türü' : 'Kind of business'}</legend>
      <div className="flex flex-wrap gap-2">
        {SECTORS.map((s) => (
          <label key={s.id} className="cursor-pointer">
            <input type="radio" name={name} value={s.id} checked={value === s.id} onChange={() => onChange(s.id)} className="peer sr-only" />
            <span className="inline-flex min-h-[44px] items-center rounded-full border border-[#D4D4D4] bg-white px-5 text-[16px] text-[#0A0A0A] transition-colors hover:border-[#0A0A0A] peer-checked:border-[#0A0A0A] peer-checked:bg-[#0A0A0A] peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-[#0A0A0A] peer-focus-visible:ring-offset-2">
              {s.display[isTr ? 'tr' : 'en']}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
