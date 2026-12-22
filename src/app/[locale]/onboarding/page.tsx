'use client';

// Onboarding wizard (CLAUDE.md §19.5): three steps.
//   1. Business — find the listing on Google (Places search) or type it.
//   2. Sector — guessed from Google's category, editable.
//   3. First QR — the business is created, its default QR is recorded and the
//      print-ready card is e-mailed (POST /api/onboarding/complete); the real
//      card is shown here with PDF / PNG downloads.
// `?place=` + `?q=` (from the free Google profile check) open step 1 with the
// search run and that listing selected.

import { useCallback, useEffect, useRef, useState, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Check,
  Download,
  FileText,
  Loader2,
  Mail,
  MapPin,
  QrCode,
  Search,
} from 'lucide-react';
import { AuthLogo, FIELD, LABEL, TEXT_LINK } from '@/components/auth/auth-ui';
import type { Locale } from '@/lib/translations';
import { AlertBanner, PlatformChip } from '@/components/ui';
import { SECTORS, getSectorById } from '@/lib/sectors';
import { getSectorPlatforms } from '@/lib/sector-platforms';
import { safeNextPath } from '@/lib/safe-next';
import { isValidPlacesApiId, type PlacesSearchResultRow } from '@/lib/google-places';
import { readOnboardingPlaceParams } from '@/lib/google-profile-check';
import { cityFromAddress, guessSectorFromCategory } from '@/lib/onboarding/place-prefill';

type StepId = 'business' | 'sector' | 'qr';

interface Props {
  params: Promise<{ locale: Locale }>;
}

interface OnboardingState {
  bizName: string;
  sector: string;
  city: string;
  address: string;
  /** Google listing picked in step 1; null = typed by hand. */
  placeId: string | null;
}

interface CompleteResult {
  business: { id: string; slug: string; name: string; googleLinked: boolean } | null;
  firstQrEmail: 'sent' | 'pending' | 'failed' | 'skipped';
  emailTo: string | null;
}

const INITIAL: OnboardingState = {
  bizName: '',
  sector: '',
  city: '',
  address: '',
  placeId: null,
};

const STEPS: { id: StepId; label: { tr: string; en: string } }[] = [
  { id: 'business', label: { tr: 'İşletme', en: 'Business' } },
  { id: 'sector', label: { tr: 'Sektör', en: 'Sector' } },
  { id: 'qr', label: { tr: 'İlk QR', en: 'First QR' } },
];

/** Keys of the saved draft this version understands (older drafts carry more). */
function pickDraft(saved: Record<string, unknown>, base: OnboardingState): OnboardingState {
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : null);
  return {
    bizName: str(saved.bizName, 200) ?? base.bizName,
    sector: str(saved.sector, 80) ?? base.sector,
    city: str(saved.city, 100) ?? base.city,
    address: str(saved.address, 300) ?? base.address,
    placeId: typeof saved.placeId === 'string' && isValidPlacesApiId(saved.placeId) ? saved.placeId : base.placeId,
  };
}

export default function OnboardingPage({ params }: Props) {
  const { locale } = use(params);
  const isTr = locale === 'tr';
  const router = useRouter();
  const [step, setStep] = useState<StepId>('business');
  const [saving, setSaving] = useState(false);
  const [data, setData] = useState<OnboardingState>(INITIAL);
  const [loaded, setLoaded] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);
  // Sector suggested from the picked listing's Google category (note on step 2).
  const [guessedSector, setGuessedSector] = useState<string | null>(null);
  const [completeResult, setCompleteResult] = useState<CompleteResult | null>(null);
  const [completeError, setCompleteError] = useState<string | null>(null);
  // `?place=` / `?q=` from the free profile check (read once, on mount).
  const [handoff, setHandoff] = useState<{ placeId: string | null; query: string | null }>({ placeId: null, query: null });

  const currentIdx = STEPS.findIndex((s) => s.id === step);

  // Each step starts at the top (the "Continue" button sits at the bottom).
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [step]);

  useEffect(() => {
    let cancelled = false;
    const fromCheck = readOnboardingPlaceParams(window.location.search);
    setHandoff(fromCheck);
    const hasHandoff = Boolean(fromCheck.placeId || fromCheck.query);

    const load = async () => {
      try {
        const [stateRes, restaurantsRes] = await Promise.all([
          fetch('/api/onboarding/state'),
          fetch('/api/restaurants?fields=options'),
        ]);
        if (cancelled) return;

        let next: OnboardingState = { ...INITIAL };

        if (restaurantsRes.ok) {
          const payload = await restaurantsRes.json();
          const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
          // Oldest business first: the one /api/onboarding/complete continues with.
          const first = rows[rows.length - 1] ?? null;
          if (first && typeof first.name === 'string') next.bizName = first.name;
        }

        if (stateRes.ok) {
          const saved = await stateRes.json();
          const savedData = saved?.data && typeof saved.data === 'object' ? (saved.data as Record<string, unknown>) : null;
          if (savedData) next = pickDraft(savedData, next);
          // The checked listing replaces a draft's earlier pick.
          if (hasHandoff && fromCheck.placeId && next.placeId !== fromCheck.placeId) next = { ...next, placeId: null };
          // Never reopen the last step from a draft: it is reached by creating
          // the business. A visitor coming from the profile check starts at
          // step 1, where the listing they checked is selected.
          if (!hasHandoff && typeof saved?.step === 'number' && saved.step >= 2) setStep('sector');
        }

        if (!cancelled) setData(next);
      } catch {
        // Keep the empty wizard usable even if prefill endpoints fail.
      } finally {
        if (!cancelled) setLoaded(true);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const update = useCallback(
    <K extends keyof OnboardingState>(key: K, value: OnboardingState[K]) => setData((prev) => ({ ...prev, [key]: value })),
    [],
  );

  const selectPlace = useCallback((place: PlacesSearchResultRow) => {
    setStepError(null);
    const guess = guessSectorFromCategory(place.category);
    setGuessedSector(guess);
    setData((prev) => ({
      ...prev,
      placeId: place.placeId,
      bizName: place.displayName.slice(0, 200),
      address: (place.formattedAddress ?? '').slice(0, 300),
      city: cityFromAddress(place.formattedAddress) ?? prev.city,
      sector: prev.sector || guess || '',
    }));
  }, []);

  const saveDraft = async (nextStep: number) => {
    try {
      await fetch('/api/onboarding/state', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ step: nextStep, data }),
      });
    } catch {
      /* ignore */
    }
  };

  // After the wizard: a deep link (`?next=`, e.g. a plan's checkout) when one
  // was carried here, otherwise the dashboard. Read at click time (no
  // useSearchParams: this page renders without a Suspense boundary).
  const goAfterOnboarding = () => {
    const next = safeNextPath(new URLSearchParams(window.location.search).get('next'));
    if (next) {
      window.location.href = next;
      return;
    }
    router.push(`/${locale}/dashboard`);
  };

  // Creates the business (once) and moves to the QR step.
  const complete = async () => {
    setSaving(true);
    setCompleteError(null);
    try {
      const res = await fetch('/api/onboarding/complete', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...data, locale }),
      });
      const body = (await res.json().catch(() => null)) as Partial<CompleteResult> | null;
      if (!res.ok || !body?.business) {
        setCompleteError(isTr ? 'İşletmeniz oluşturulamadı. Tekrar deneyin.' : 'Your business could not be created. Please try again.');
        return false;
      }
      setCompleteResult({
        business: body.business,
        firstQrEmail: body.firstQrEmail ?? 'skipped',
        emailTo: typeof body.emailTo === 'string' ? body.emailTo : null,
      });
      setStep('qr');
      return true;
    } catch {
      setCompleteError(isTr ? 'Bağlantı hatası. Tekrar deneyin.' : 'Connection error. Please try again.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const goNext = async () => {
    setStepError(null);
    if (step === 'business') {
      if (data.bizName.trim().length < 2) {
        setStepError(isTr ? 'İşletmenizi seçin ya da adını yazın.' : 'Pick your business or type its name.');
        return;
      }
      setSaving(true);
      await saveDraft(2);
      setSaving(false);
      setStep('sector');
      return;
    }
    if (step === 'sector') {
      await saveDraft(3);
      await complete();
    }
  };

  // "Sonra tamamla": steps 1–2 save the draft only (no business is created);
  // on the last step the business already exists.
  const skipLater = async () => {
    if (step !== 'qr') {
      setSaving(true);
      await saveDraft(currentIdx + 1);
    }
    goAfterOnboarding();
  };

  const titles: Record<StepId, { tr: string; en: string }> = {
    business: { tr: 'İşletmenizi bulalım', en: 'Let’s find your business' },
    sector: { tr: 'Hangi sektördesiniz?', en: 'Which sector?' },
    qr: { tr: 'QR kodunuz hazır', en: 'Your QR code is ready' },
  };
  const leads: Record<StepId, { tr: string; en: string }> = {
    business: {
      tr: 'İşletmenizi Google’da bulun; Google yorum bağlantınızı biz hazırlayalım. Google’da kaydınız yoksa adını yazmanız yeterli.',
      en: 'Find your business on Google and we prepare your Google review link. If it isn’t on Google, just type its name.',
    },
    sector: {
      tr: 'Sektörünüze göre önerilen yorum platformlarını ve şablonları gösteriyoruz.',
      en: 'We show the review platforms and templates suggested for your sector.',
    },
    qr: {
      tr: 'Kartı indirin, yazdırın ve müşterilerinizin göreceği bir yere koyun.',
      en: 'Download the card, print it and put it where your customers will see it.',
    },
  };

  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <header className="mx-auto flex w-full max-w-[920px] items-center justify-between gap-4 px-5 py-6 sm:px-10">
        <AuthLogo locale={locale} />
        <button
          onClick={skipLater}
          disabled={saving}
          className={`min-h-[44px] text-[16px] disabled:opacity-50 ${TEXT_LINK}`}
        >
          {step === 'qr' ? (isTr ? 'Panele geç' : 'Go to panel') : isTr ? 'Sonra tamamla' : 'Finish later'}
        </button>
      </header>

      <main className="flex flex-1 flex-col">
        <section className="mx-auto w-full max-w-[920px] flex-1 px-5 pb-16 pt-6 sm:px-10 sm:pt-10">
          <ol className="grid grid-cols-3 gap-2 sm:gap-3" aria-label={isTr ? 'Kurulum adımları' : 'Setup steps'}>
            {STEPS.map((s, i) => {
              const done = i < currentIdx;
              const active = i === currentIdx;
              return (
                <li key={s.id} aria-current={active ? 'step' : undefined}>
                  <span
                    aria-hidden="true"
                    className={`block h-1 rounded-full ${active ? 'bg-[#0A0A0A]' : done ? 'bg-[#C6F24E]' : 'bg-[#E5E5E3]'}`}
                  />
                  <span className={`mt-3 block text-[15px] leading-[1.4] ${active ? 'font-medium text-[#0A0A0A]' : 'text-[#737373]'}`}>
                    {i + 1}. {s.label[isTr ? 'tr' : 'en']}
                  </span>
                </li>
              );
            })}
          </ol>

          <h1 className="mt-10 text-[36px] font-medium leading-[1.1] tracking-[-0.025em] text-[#0A0A0A] sm:mt-14 sm:text-[44px]">
            {titles[step][isTr ? 'tr' : 'en']}
          </h1>
          <p className="mb-8 mt-4 max-w-[620px] text-[17px] leading-[1.6] text-[#525252]">{leads[step][isTr ? 'tr' : 'en']}</p>

          <div className="rounded-[28px] bg-[#F5F5F3] p-5 sm:p-8">
            {step === 'business' && (
              <BusinessStep
                isTr={isTr}
                loaded={loaded}
                data={data}
                update={update}
                handoff={handoff}
                onHandoffUsed={() => setHandoff({ placeId: null, query: null })}
                onSelect={selectPlace}
              />
            )}
            {step === 'sector' && (
              <SectorStep isTr={isTr} data={data} update={update} guessed={guessedSector !== null && data.sector === guessedSector} />
            )}
            {step === 'qr' && completeResult?.business && (
              <QrStep isTr={isTr} locale={locale} result={completeResult} />
            )}
            {stepError ? (
              <p role="alert" className="mt-4 text-[15px] text-[#B91C1C]">
                {stepError}
              </p>
            ) : null}
            {completeError ? (
              <div className="mt-4">
                <AlertBanner kind="danger">{completeError}</AlertBanner>
              </div>
            ) : null}
          </div>

          <div className="mt-6 flex items-center justify-between gap-3">
            {step === 'qr' || currentIdx === 0 ? (
              <span />
            ) : (
              <button
                onClick={() => {
                  setStepError(null);
                  if (currentIdx > 0) setStep(STEPS[currentIdx - 1].id);
                }}
                disabled={saving}
                className="inline-flex min-h-[54px] items-center rounded-full border border-[#D4D4D4] px-7 text-[16px] font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2"
              >
                {isTr ? 'Geri' : 'Back'}
              </button>
            )}
            {step === 'qr' ? (
              <button
                onClick={goAfterOnboarding}
                className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-8 text-[16px] font-semibold text-white transition-colors hover:bg-[#262626] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2"
              >
                {isTr ? 'Paneli aç' : 'Open the panel'}
              </button>
            ) : (
              <button
                onClick={goNext}
                disabled={saving || !loaded}
                className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-8 text-[16px] font-semibold text-white transition-colors hover:bg-[#262626] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2 disabled:opacity-60"
              >
                {saving && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
                {step === 'sector'
                  ? saving
                    ? isTr
                      ? 'QR kodunuz hazırlanıyor…'
                      : 'Preparing your QR code…'
                    : isTr
                      ? 'İşletmemi oluştur'
                      : 'Create my business'
                  : isTr
                    ? 'Devam'
                    : 'Continue'}
              </button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

// ─── Step 1: Business (Google search or by hand) ──────────────
type SearchState = 'idle' | 'searching' | 'done' | 'unavailable';

function BusinessStep({
  isTr,
  loaded,
  data,
  update,
  handoff,
  onHandoffUsed,
  onSelect,
}: {
  isTr: boolean;
  loaded: boolean;
  data: OnboardingState;
  update: <K extends keyof OnboardingState>(k: K, v: OnboardingState[K]) => void;
  handoff: { placeId: string | null; query: string | null };
  /** The hand-off search runs once per page load, not on every return to step 1. */
  onHandoffUsed: () => void;
  onSelect: (place: PlacesSearchResultRow) => void;
}) {
  const [manual, setManual] = useState(false);
  const [query, setQuery] = useState('');
  const [state, setState] = useState<SearchState>('idle');
  const [results, setResults] = useState<PlacesSearchResultRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const autoRan = useRef(false);
  const currentName = data.bizName;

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
          if (body?.code === 'GOOGLE_PLACES_NOT_CONFIGURED') {
            setState('unavailable');
            setManual(true);
            // Keep what was typed: it becomes the business name field.
            if (!currentName.trim()) update('bizName', q.slice(0, 200));
            return;
          }
          setState('done');
          setResults([]);
          setError(
            res.status === 429
              ? isTr
                ? 'Çok fazla arama yaptınız. Biraz sonra tekrar deneyin ya da adı elle yazın.'
                : 'Too many searches. Try again later or type the name.'
              : isTr
                ? 'Google araması şu an çalışmıyor. İşletmenizin adını elle yazabilirsiniz.'
                : 'Google search isn’t working right now. You can type your business name.',
          );
          return;
        }
        const places = Array.isArray(body?.places) ? body.places.slice(0, 6) : [];
        setResults(places);
        setState('done');
        if (places.length === 0) {
          setError(
            isTr
              ? 'Sonuç bulunamadı. Adı kısaltmayı ya da semt eklemeyi deneyin.'
              : 'No results. Try a shorter name or add the area.',
          );
          return;
        }
        if (preselect) {
          const match = places.find((p) => p.placeId === preselect);
          if (match) onSelect(match);
        }
      } catch {
        setState('done');
        setError(isTr ? 'Bağlantı hatası. Tekrar deneyin.' : 'Connection error. Please try again.');
      }
    },
    [isTr, onSelect, update, currentName],
  );

  // Hand-off from the free profile check: run the visitor's search once and
  // select the listing they checked. Otherwise seed the box with the name.
  useEffect(() => {
    if (!loaded || autoRan.current) return;
    autoRan.current = true;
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
      <div className="space-y-4">
        <div className="flex items-start gap-4 rounded-[20px] bg-white p-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0A0A0A] text-[#C6F24E]">
            <Check size={16} strokeWidth={3} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[18px] font-medium text-[#0A0A0A]">{data.bizName}</p>
            {data.address ? (
              <p className="mt-1 flex items-start gap-1.5 text-[15px] text-[#525252]">
                <MapPin size={16} className="mt-1 shrink-0" aria-hidden="true" />
                {data.address}
              </p>
            ) : null}
            <p className="mt-2 text-[15px] font-medium text-[#3F6212]">
              {isTr ? 'Google yorum bağlantınız hazır.' : 'Your Google review link is ready.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              update('placeId', null);
              setQuery(data.bizName);
            }}
            className={`min-h-[44px] shrink-0 text-[16px] ${TEXT_LINK}`}
          >
            {isTr ? 'Değiştir' : 'Change'}
          </button>
        </div>
        <FormRow label={isTr ? 'Panelde görünecek ad' : 'Name shown in the panel'}>
          <input
            value={data.bizName}
            onChange={(e) => update('bizName', e.target.value.slice(0, 200))}
            className={inputCls}
          />
        </FormRow>
      </div>
    );
  }

  if (manual) {
    return (
      <div className="space-y-4">
        {state === 'unavailable' ? (
          <p className="text-[16px] leading-[1.6] text-[#525252]">
            {isTr ? 'Google araması şu an kapalı. İşletmenizin adını yazın.' : 'Google search is off right now. Type your business name.'}
          </p>
        ) : null}
        <FormRow label={isTr ? 'İşletme adı' : 'Business name'}>
          <input
            value={data.bizName}
            onChange={(e) => update('bizName', e.target.value.slice(0, 200))}
            placeholder={isTr ? 'örn. Moda Kahvecisi' : 'e.g. Moda Coffee'}
            className={inputCls}
            autoComplete="organization"
          />
        </FormRow>
        <FormRow label={isTr ? 'Şehir' : 'City'}>
          <input
            value={data.city}
            onChange={(e) => update('city', e.target.value.slice(0, 100))}
            placeholder={isTr ? 'İstanbul' : 'Istanbul'}
            className={inputCls}
            autoComplete="address-level2"
          />
        </FormRow>
        {state !== 'unavailable' ? (
          <button
            type="button"
            onClick={() => setManual(false)}
            className={`inline-flex min-h-[44px] items-center text-[16px] ${TEXT_LINK}`}
          >
            {isTr ? 'Google’da arayın' : 'Search on Google'}
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void search(query);
        }}
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        <label className="block min-w-0 flex-1">
          <span className={LABEL}>{isTr ? 'İşletme adı ve semt' : 'Business name and area'}</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isTr ? 'örn. Moda Kahvecisi Kadıköy' : 'e.g. Moda Coffee Kadıköy'}
            className={inputCls}
            maxLength={180}
            enterKeyHint="search"
            autoComplete="organization"
          />
        </label>
        <button
          type="submit"
          disabled={state === 'searching'}
          className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-8 text-[16px] font-semibold text-white transition-colors hover:bg-[#262626] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2 disabled:opacity-60"
        >
          {state === 'searching' ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Search size={18} aria-hidden="true" />}
          {isTr ? 'Google’da ara' : 'Search Google'}
        </button>
      </form>

      <div aria-live="polite">
        {error ? <p className="text-[15px] text-[#B91C1C]">{error}</p> : null}
        {results.length > 0 ? (
          <ul className="mt-2 space-y-2">
            {results.map((place) => (
              <li key={place.placeId}>
                <button
                  type="button"
                  onClick={() => onSelect(place)}
                  className="flex w-full items-center gap-4 rounded-[20px] border border-transparent bg-white px-5 py-4 text-left transition-colors hover:border-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[17px] font-medium text-[#0A0A0A]">{place.displayName}</span>
                    {place.formattedAddress ? (
                      <span className="mt-0.5 block truncate text-[15px] text-[#525252]">{place.formattedAddress}</span>
                    ) : null}
                    {place.category ? (
                      <span className="mt-0.5 block text-[14px] text-[#737373]">
                        {place.category}
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0 text-[15px] font-medium text-[#0A0A0A] underline decoration-[#C6F24E] decoration-2 underline-offset-4">
                    {isTr ? 'Bu benim işletmem' : 'This is mine'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <button
        type="button"
        onClick={() => {
          setManual(true);
          if (!data.bizName && query.trim()) update('bizName', query.trim().slice(0, 200));
        }}
        className={`inline-flex min-h-[44px] items-center text-left text-[16px] ${TEXT_LINK}`}
      >
        {isTr ? 'İşletmem Google’da yok ya da listede çıkmıyor' : 'My business isn’t on Google or doesn’t show up'}
      </button>
    </div>
  );
}

// ─── Step 2: Sector ──────────────────────────────────────────
function SectorStep({
  isTr,
  data,
  update,
  guessed,
}: {
  isTr: boolean;
  data: OnboardingState;
  update: <K extends keyof OnboardingState>(k: K, v: OnboardingState[K]) => void;
  guessed: boolean;
}) {
  const allowedPlatforms = getSectorPlatforms(getSectorById(data.sector)?.label);

  return (
    <div className="space-y-4">
      {guessed && data.sector ? (
        <p className="text-[16px] leading-[1.6] text-[#525252]">
          {isTr ? 'Google’daki kategorinize göre seçtik; değiştirebilirsiniz.' : 'We picked this from your Google category; you can change it.'}
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={isTr ? 'Sektör' : 'Sector'}>
        {SECTORS.map((s) => {
          const selected = data.sector === s.id;
          return (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => update('sector', s.id)}
              className={`flex items-start gap-3 rounded-[20px] border bg-white p-5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] ${
                selected ? 'border-[#0A0A0A]' : 'border-transparent hover:border-[#A3A3A3]'
              }`}
            >
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-medium text-[#0A0A0A]">
                  {s.display[isTr ? 'tr' : 'en']}
                </p>
                <p className="mt-1 text-[14px] leading-[1.5] text-[#525252]">{s.sub[isTr ? 'tr' : 'en']}</p>
              </div>
              {selected && (
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0A0A0A] text-[#C6F24E]">
                  <Check size={12} strokeWidth={3} />
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div aria-live="polite">
        <span className={LABEL}>{isTr ? 'Bu sektörde önerilen yorum platformları' : 'Review platforms suggested for this sector'}</span>
        <div className="flex flex-wrap gap-2">
          {Array.from(allowedPlatforms).map((platform) => (
            <PlatformChip key={platform} id={platform} size={20} withLabel />
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Step 3: First QR (real card) ────────────────────────────
function QrStep({ isTr, locale, result }: { isTr: boolean; locale: Locale; result: CompleteResult }) {
  const business = result.business!;
  const base = `/api/restaurants/${encodeURIComponent(business.id)}/qr`;
  const [imageFailed, setImageFailed] = useState(false);

  const emailLine =
    result.emailTo && result.firstQrEmail === 'sent'
      ? isTr
        ? `QR kartınızı ${result.emailTo} adresine de gönderdik (PDF ve PNG).`
        : `We also sent the QR card to ${result.emailTo} (PDF and PNG).`
      : result.emailTo && result.firstQrEmail === 'pending'
        ? isTr
          ? `QR kartınız ${result.emailTo} adresine gönderiliyor.`
          : `The QR card is on its way to ${result.emailTo}.`
        : null;

  return (
    <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-start">
      <ConfettiBurst />
      <div className="order-2 space-y-4 sm:order-1">
        <p className="text-[16px] leading-[1.65] text-[#404040]">
          {isTr
            ? 'Müşteriniz kodu okutup puan verir. Belirlediğiniz eşik ve üzerindeki puanlarda Google yorum sayfanız açılır; eşiğin altında müşteri önce size yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur.'
            : 'Your customer scans the code and rates. At or above the threshold you set, your Google review page opens; below it, the customer can write to you first and the public review link stays on the same screen.'}
        </p>

        {business.googleLinked ? (
          <p className="flex items-center gap-2 text-[16px] font-medium text-[#3F6212]">
            <Check size={16} strokeWidth={3} aria-hidden="true" />
            {isTr ? 'Google yorum sayfanız bağlandı.' : 'Your Google review page is linked.'}
          </p>
        ) : (
          <AlertBanner kind="warn">
            {isTr ? 'Google yorum sayfanız henüz bağlı değil. ' : 'Your Google review page is not linked yet. '}
            <Link
              href={`/${locale}/dashboard/platforms?restaurantId=${encodeURIComponent(business.id)}`}
              className="font-semibold underline"
            >
              {isTr ? 'Platform bağlantılarından seçin' : 'Pick it in Platform links'}
            </Link>
          </AlertBanner>
        )}

        {emailLine ? (
          <p className="flex items-start gap-2 text-[16px] leading-[1.6] text-[#525252]">
            <Mail size={18} className="mt-1 shrink-0" aria-hidden="true" />
            {emailLine}
          </p>
        ) : null}

        <div className="flex flex-col gap-2 sm:flex-row">
          <a
            href={`${base}/pdf?locale=${locale}`}
            download
            className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-full bg-[#C6F24E] px-6 text-[16px] font-semibold text-[#0A0A0A] transition-colors hover:bg-[#A8D62E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2"
          >
            <FileText size={18} aria-hidden="true" />
            {isTr ? 'PDF indir (A5)' : 'Download PDF (A5)'}
          </a>
          <a
            href={`${base}?format=png&width=1200`}
            download
            className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-full border border-[#D4D4D4] bg-white px-6 text-[16px] font-semibold text-[#0A0A0A] transition-colors hover:border-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2"
          >
            <Download size={18} aria-hidden="true" />
            {isTr ? 'PNG indir' : 'Download PNG'}
          </a>
        </div>
        <p className="text-[15px] leading-[1.6] text-[#737373]">
          {isTr
            ? 'Masa ya da şube için ayrı QR kodlarını paneldeki QR kodları sayfasından oluşturabilirsiniz.'
            : 'You can create separate QR codes for tables or branches on the QR codes page in the panel.'}
        </p>
      </div>

      <div className="order-1 sm:order-2">
        {imageFailed ? (
          <div className="mx-auto flex aspect-[3/4] w-full max-w-[360px] items-center justify-center rounded-2xl border border-dashed border-[#D4D4D4] bg-[#FAFAFA] text-[#A3A3A3]">
            <QrCode size={64} aria-hidden="true" />
          </div>
        ) : (
          <img
            src={`${base}?format=png&width=800`}
            alt={isTr ? `${business.name} QR kodu` : `${business.name} QR code`}
            width={800}
            height={1066}
            decoding="async"
            onError={() => setImageFailed(true)}
            className="mx-auto block h-auto w-full max-w-[360px] rounded-2xl shadow-[0_24px_56px_-20px_rgba(0,0,0,0.18)]"
          />
        )}
      </div>
    </div>
  );
}

// ─── Lightweight confetti burst — DOM-only, no deps ──────────
type ConfettiParticle = {
  i: number;
  angle: number;
  distance: number;
  delay: number;
  size: number;
  rot: number;
};

function ConfettiBurst() {
  // Compute random parameters once on mount; re-renders (e.g. from React
  // strict mode's double invoke) must not re-randomise them or the animation
  // restarts with different physics mid-flight.
  const [particles, setParticles] = useState<ConfettiParticle[]>([]);
  const [done, setDone] = useState(false);
  useEffect(() => {
    setParticles(
      Array.from({ length: 40 }, (_, i) => ({
        i,
        angle: (i / 40) * 360 + Math.random() * 20 - 10,
        distance: 180 + Math.random() * 220,
        delay: Math.random() * 80,
        size: 6 + Math.random() * 6,
        rot: Math.random() * 720 - 360,
      })),
    );
    const t = setTimeout(() => setDone(true), 1400);
    return () => clearTimeout(t);
  }, []);

  const colors = ['#C6F24E', '#0A0A0A', '#A8D62E', '#EAF9B8', '#FFFFFF'];
  const reduced =
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reduced || done) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden="true">
      {particles.map((p) => {
        const color = colors[p.i % colors.length];
        return (
          <span
            key={p.i}
            className="absolute left-1/2 top-1/2"
            style={{
              width: p.size,
              height: p.size * 0.4,
              background: color,
              transform: 'translate(-50%, -50%)',
              borderRadius: 2,
              animation: `confettiFly 1000ms cubic-bezier(0.2, 0.8, 0.2, 1) ${p.delay}ms forwards`,
              ['--cf-x' as string]: `${Math.cos((p.angle * Math.PI) / 180) * p.distance}px`,
              ['--cf-y' as string]: `${Math.sin((p.angle * Math.PI) / 180) * p.distance}px`,
              ['--cf-rot' as string]: `${p.rot}deg`,
            }}
          />
        );
      })}
    </div>
  );
}

// ─── Shared bits ─────────────────────────────────────────────
const inputCls = FIELD;

function FormRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      {children}
    </label>
  );
}
