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
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Download,
  FileText,
  Loader2,
  Mail,
  MapPin,
  QrCode,
  Search,
  Store,
} from 'lucide-react';
import BuazeLogo from '@/components/marketing/BuazeLogo';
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

const STEPS: { id: StepId; label: { tr: string; en: string }; icon: React.ComponentType<{ size?: number }> }[] = [
  { id: 'business', label: { tr: 'İşletme', en: 'Business' }, icon: Store },
  { id: 'sector', label: { tr: 'Sektör', en: 'Sector' }, icon: Compass },
  { id: 'qr', label: { tr: 'İlk QR', en: 'First QR' }, icon: QrCode },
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
    <div className="flex min-h-screen flex-col bg-[#FAFAFA]">
      <header className="sticky top-0 z-20 border-b border-[#EDEDED] bg-white px-4 py-4 sm:px-10">
        <div className="mx-auto flex w-full max-w-[1040px] items-center justify-between">
          <Link href={`/${locale}`} className="flex items-center gap-2.5">
            <BuazeLogo size={32} />
            <span
              className="text-[18px] font-medium tracking-[-0.03em] text-[#0A0A0A]"
              style={{ fontFamily: 'var(--font-heading)' }}
            >
              buaze<span className="text-[#C6F24E]">.</span>
            </span>
          </Link>
          <button
            onClick={skipLater}
            disabled={saving}
            className="min-h-[44px] text-[13px] font-semibold text-[#0A0A0A] transition-opacity hover:opacity-70 disabled:opacity-50"
          >
            {step === 'qr' ? (isTr ? 'Panele geç' : 'Go to panel') : isTr ? 'Sonra tamamla' : 'Finish later'}
          </button>
        </div>
      </header>

      <main className="flex flex-1 flex-col">
        <section className="mx-auto w-full max-w-[1040px] flex-1 px-4 py-8 sm:px-10 sm:py-12">
          <div className="mb-6">
            <p className="pulse-eyebrow text-[#737373]">
              {isTr ? 'ADIM' : 'STEP'} {currentIdx + 1} / {STEPS.length}
            </p>
            <h1
              className="mt-2 text-[32px] font-medium leading-[1.08] tracking-[-0.035em] text-[#0A0A0A] sm:text-[44px]"
              style={{ fontFamily: 'var(--font-heading)' }}
            >
              {titles[step][isTr ? 'tr' : 'en']}
            </h1>
            <p className="mt-2 max-w-[560px] text-[14px] text-[#737373]">{leads[step][isTr ? 'tr' : 'en']}</p>
          </div>

          <ol className="mb-6 flex items-start" aria-label={isTr ? 'Kurulum adımları' : 'Setup steps'}>
            {STEPS.map((s, i) => {
              const done = i < currentIdx;
              const active = i === currentIdx;
              return (
                <li key={s.id} className="flex min-w-0 flex-1 items-start" aria-current={active ? 'step' : undefined}>
                  <div className="flex min-w-0 flex-col items-center gap-2">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-full text-[15px] font-semibold transition-all ${
                        done
                          ? 'bg-[#C6F24E] text-[#0A0A0A]'
                          : active
                            ? 'bg-[#0A0A0A] text-[#C6F24E] ring-[6px] ring-[#C6F24E]/25'
                            : 'border-2 border-[#EDEDED] bg-[#F5F5F5] text-[#A3A3A3]'
                      }`}
                      style={{ fontFamily: 'var(--font-heading)' }}
                    >
                      {done ? <Check size={16} strokeWidth={2.5} /> : i + 1}
                    </div>
                    <span
                      className={`pulse-eyebrow hidden whitespace-nowrap sm:inline ${active ? 'text-[#0A0A0A]' : done ? 'text-[#16A34A]' : 'text-[#A3A3A3]'}`}
                    >
                      {s.label[isTr ? 'tr' : 'en']}
                    </span>
                  </div>
                  {i < STEPS.length - 1 && (
                    <div className={`mt-[18px] h-0.5 flex-1 ${done ? 'bg-[#C6F24E]' : 'bg-[#EDEDED]'}`} />
                  )}
                </li>
              );
            })}
          </ol>

          <div className="rounded-3xl border border-[#EDEDED] bg-white p-5 shadow-[0_8px_24px_rgba(10,10,10,0.04)] sm:p-8">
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
              <p role="alert" className="mt-4 text-[14px] text-[#B91C1C]">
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
            {step === 'qr' ? (
              <span />
            ) : (
              <button
                onClick={() => {
                  setStepError(null);
                  if (currentIdx > 0) setStep(STEPS[currentIdx - 1].id);
                }}
                disabled={currentIdx === 0 || saving}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#E5E5E5] px-5 py-2.5 text-[13px] font-medium text-[#525252] transition-colors hover:border-[#0A0A0A] hover:text-[#0A0A0A] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowLeft size={14} /> {isTr ? 'Geri' : 'Back'}
              </button>
            )}
            {step === 'qr' ? (
              <button
                onClick={goAfterOnboarding}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#0A0A0A] px-6 py-3 text-[14px] font-semibold text-white hover:bg-[#1A1A1A]"
              >
                {isTr ? 'Paneli aç' : 'Open the panel'}
                <ArrowRight size={14} />
              </button>
            ) : (
              <button
                onClick={goNext}
                disabled={saving || !loaded}
                className="pulse-btn-dark inline-flex min-h-[44px] items-center gap-1.5 rounded-full disabled:opacity-50"
              >
                {saving && <Loader2 size={13} className="animate-spin" />}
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
                {!saving && <ArrowRight size={13} />}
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
        <div className="flex items-start gap-3 rounded-2xl border border-[#0A0A0A] bg-[#F7FDE8] p-4 sm:p-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0A0A0A] text-[#C6F24E]">
            <Check size={16} strokeWidth={3} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[16px] font-semibold text-[#0A0A0A]">{data.bizName}</p>
            {data.address ? (
              <p className="mt-0.5 flex items-start gap-1 text-[13px] text-[#525252]">
                <MapPin size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                {data.address}
              </p>
            ) : null}
            <p className="mt-2 text-[13px] font-medium text-[#3F6212]">
              {isTr ? 'Google yorum bağlantınız hazır.' : 'Your Google review link is ready.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              update('placeId', null);
              setQuery(data.bizName);
            }}
            className="min-h-[44px] shrink-0 text-[13px] font-semibold text-[#0A0A0A] underline decoration-[#C6F24E] decoration-2 underline-offset-4"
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
          <p className="text-[13px] text-[#525252]">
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
            className="inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-semibold text-[#0A0A0A] underline decoration-[#C6F24E] decoration-2 underline-offset-4"
          >
            <Search size={14} aria-hidden="true" />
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
          <span className="pulse-eyebrow text-[#737373]">{isTr ? 'İşletme adı ve semt' : 'Business name and area'}</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isTr ? 'örn. Moda Kahvecisi Kadıköy' : 'e.g. Moda Coffee Kadıköy'}
            className={`${inputCls} mt-1`}
            maxLength={180}
            enterKeyHint="search"
            autoComplete="organization"
          />
        </label>
        <button
          type="submit"
          disabled={state === 'searching'}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#0A0A0A] px-5 text-[14px] font-semibold text-white hover:bg-[#1A1A1A] disabled:opacity-60"
        >
          {state === 'searching' ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
          {isTr ? 'Google’da ara' : 'Search Google'}
        </button>
      </form>

      <div aria-live="polite">
        {error ? <p className="text-[14px] text-[#B91C1C]">{error}</p> : null}
        {results.length > 0 ? (
          <ul className="mt-2 space-y-2">
            {results.map((place) => (
              <li key={place.placeId}>
                <button
                  type="button"
                  onClick={() => onSelect(place)}
                  className="flex w-full items-center gap-3 rounded-xl border border-[#EDEDED] bg-white px-4 py-3 text-left transition-colors hover:border-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F24E]"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-[#0A0A0A]">{place.displayName}</span>
                    {place.formattedAddress ? (
                      <span className="mt-0.5 block truncate text-[13px] text-[#737373]">{place.formattedAddress}</span>
                    ) : null}
                    {place.category ? (
                      <span className="mt-1 inline-block rounded-full bg-[#F2F2F2] px-2 py-0.5 text-[12px] text-[#525252]">
                        {place.category}
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0 text-[13px] font-semibold text-[#0A0A0A]">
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
        className="inline-flex min-h-[44px] items-center text-[13px] font-semibold text-[#525252] underline decoration-[#D4D4D4] underline-offset-4 hover:text-[#0A0A0A]"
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
        <p className="text-[13px] text-[#525252]">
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
              className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
                selected ? 'border-[#0A0A0A] bg-[#EAF9B8]' : 'border-[#EDEDED] bg-white hover:border-[#0A0A0A]'
              }`}
            >
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-[#0A0A0A]" style={{ fontFamily: 'var(--font-space-grotesk)' }}>
                  {s.display[isTr ? 'tr' : 'en']}
                </p>
                <p className="mt-0.5 text-[12px] text-[#737373]">{s.sub[isTr ? 'tr' : 'en']}</p>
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
        <span className="pulse-eyebrow block text-[#737373]">{isTr ? 'Bu sektörde görünecek' : 'Visible in this sector'}</span>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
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
        <p className="text-[15px] leading-[1.6] text-[#333333]">
          {isTr
            ? 'Müşteriniz kodu okutup puan verir. Belirlediğiniz eşik ve üzerindeki puanlarda Google yorum sayfanız açılır; eşiğin altında müşteri önce size yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur.'
            : 'Your customer scans the code and rates. At or above the threshold you set, your Google review page opens; below it, the customer can write to you first and the public review link stays on the same screen.'}
        </p>

        {business.googleLinked ? (
          <p className="flex items-center gap-2 text-[14px] font-medium text-[#3F6212]">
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
          <p className="flex items-start gap-2 text-[14px] text-[#525252]">
            <Mail size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            {emailLine}
          </p>
        ) : null}

        <div className="flex flex-col gap-2 sm:flex-row">
          <a
            href={`${base}/pdf?locale=${locale}`}
            download
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#C6F24E] px-5 text-[14px] font-semibold text-[#0A0A0A] hover:bg-[#A8D62E]"
          >
            <FileText size={15} aria-hidden="true" />
            {isTr ? 'PDF indir (A5)' : 'Download PDF (A5)'}
          </a>
          <a
            href={`${base}?format=png&width=1200`}
            download
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[#E5E5E5] bg-white px-5 text-[14px] font-semibold text-[#0A0A0A] hover:border-[#0A0A0A]"
          >
            <Download size={15} aria-hidden="true" />
            {isTr ? 'PNG indir' : 'Download PNG'}
          </a>
        </div>
        <p className="text-[13px] text-[#737373]">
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
const inputCls = 'bz-input';

function FormRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="pulse-eyebrow text-[#737373]">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}
