'use client';

// First run (CLAUDE.md §19.5.1): one form, then the finished QR code.
//   1. The business: found on Google by its name, or typed; with its kind.
//   2. POST /api/onboarding/complete creates it, records its first QR and
//      e-mails the print-ready card; the same card is shown here to download.
// `?place=` + `?q=` (from the free Google profile check) open with the search
// run and that listing picked. "Sonra tamamla" keeps what was typed so far.

import { use, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { AuthLogo, BUTTON_DARK, TEXT_LINK } from '@/components/auth/auth-ui';
import type { Locale } from '@/lib/translations';
import { safeNextPath } from '@/lib/safe-next';
import { isValidPlacesApiId } from '@/lib/google-places';
import { readOnboardingPlaceParams } from '@/lib/google-profile-check';
import { getSectorById } from '@/lib/sectors';
import BusinessForm, { type Handoff, type OnboardingBusiness } from './_components/BusinessForm';
import FirstQr, { type CompleteResult } from './_components/FirstQr';

const EMPTY: OnboardingBusiness = { bizName: '', sector: '', city: '', address: '', placeId: null };

type Screen = 'search' | 'typing' | 'found' | 'ready';

const WORDS: Record<Screen, Record<'tr' | 'en', { title: string; lead: string }>> = {
  search: {
    tr: { title: 'İşletmenizi bulalım', lead: 'Google’da adıyla arayın; yorum bağlantınız ve QR kodunuz hazır gelsin.' },
    en: { title: 'Let’s find your business', lead: 'Search for it on Google by name; your review link and QR code come ready.' },
  },
  typing: {
    tr: { title: 'İşletmenizi tanıyalım', lead: 'Adını ve türünü yazın, QR kodunuzu hazırlayalım.' },
    en: { title: 'Tell us about your business', lead: 'Give us its name and kind, and we make your QR code.' },
  },
  found: {
    tr: { title: 'İşletmenizi bulduk', lead: 'Ad ve tür doğruysa QR kodunuzu hazırlayalım.' },
    en: { title: 'We found it', lead: 'If the name and kind are right, let’s make your QR code.' },
  },
  ready: {
    tr: { title: 'QR kodunuz hazır', lead: 'Yazdırın ve müşterilerinizin göreceği bir yere koyun.' },
    en: { title: 'Your QR code is ready', lead: 'Print it and put it where your customers will see it.' },
  },
};

/** Keys of the saved draft this version understands (older drafts carry more). */
function pickDraft(saved: Record<string, unknown>, base: OnboardingBusiness): OnboardingBusiness {
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : null);
  return {
    bizName: str(saved.bizName, 200) ?? base.bizName,
    sector: str(saved.sector, 80) ?? base.sector,
    city: str(saved.city, 100) ?? base.city,
    address: str(saved.address, 300) ?? base.address,
    placeId: typeof saved.placeId === 'string' && isValidPlacesApiId(saved.placeId) ? saved.placeId : base.placeId,
  };
}

export default function OnboardingPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = use(params);
  const isTr = locale === 'tr';
  const router = useRouter();
  const [data, setData] = useState<OnboardingBusiness>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CompleteResult | null>(null);
  // `?place=` / `?q=` from the free profile check (read once, on mount).
  const [handoff, setHandoff] = useState<Handoff>({ placeId: null, query: null });
  const [typing, setTyping] = useState(false);
  const screen: Screen = result ? 'ready' : data.placeId ? 'found' : typing ? 'typing' : 'search';
  const words = WORDS[screen][isTr ? 'tr' : 'en'];

  // What was tapped is gone on the next screen: start at its title, for the
  // eye and for a screen reader.
  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef<Screen>(screen);
  useEffect(() => {
    if (shown.current === screen) return;
    shown.current = screen;
    window.scrollTo({ top: 0, behavior: 'auto' });
    title.current?.focus({ preventScroll: true });
  }, [screen]);

  useEffect(() => {
    let cancelled = false;
    const fromCheck = readOnboardingPlaceParams(window.location.search);
    setHandoff(fromCheck);

    const load = async () => {
      try {
        const [stateRes, restaurantsRes] = await Promise.all([
          fetch('/api/onboarding/state'),
          fetch('/api/restaurants?fields=options'),
        ]);
        if (cancelled) return;
        let next = EMPTY;
        if (restaurantsRes.ok) {
          const payload = await restaurantsRes.json();
          const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
          // Oldest business first: the one /api/onboarding/complete continues with.
          const first = rows[rows.length - 1] ?? null;
          if (first && typeof first.name === 'string') next = { ...next, bizName: first.name };
        }
        if (stateRes.ok) {
          const saved = await stateRes.json();
          if (saved?.data && typeof saved.data === 'object') next = pickDraft(saved.data as Record<string, unknown>, next);
          // The checked listing replaces a draft's earlier pick.
          if (fromCheck.placeId && next.placeId !== fromCheck.placeId) next = { ...next, placeId: null };
        }
        if (!cancelled) setData(next);
      } catch {
        // The form works empty as well.
      } finally {
        if (!cancelled) setLoaded(true);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const change = useCallback((patch: Partial<OnboardingBusiness>) => {
    setError(null);
    setData((prev) => ({ ...prev, ...patch }));
  }, []);

  // After the first run: a deep link (`?next=`, e.g. a plan's checkout) when
  // one was carried here, otherwise the panel. Read at click time (no
  // useSearchParams: this page renders without a Suspense boundary).
  const leave = () => {
    const next = safeNextPath(new URLSearchParams(window.location.search).get('next'));
    if (next) {
      window.location.href = next;
      return;
    }
    router.push(`/${locale}/dashboard`);
  };

  const finishLater = async () => {
    if (!result) {
      setSaving(true);
      await fetch('/api/onboarding/state', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ step: 1, data }),
      }).catch(() => undefined);
    }
    leave();
  };

  const create = async () => {
    if (data.bizName.trim().length < 2) {
      setError(isTr ? 'İşletmenizin adını yazın.' : 'Type your business name.');
      return;
    }
    if (!getSectorById(data.sector)) {
      setError(isTr ? 'İşletme türünü seçin.' : 'Pick the kind of business.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/onboarding/complete', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...data, locale }),
      });
      const body = (await res.json().catch(() => null)) as Partial<CompleteResult> | null;
      if (!res.ok || !body?.business) throw new Error('not created');
      setResult({
        business: body.business,
        firstQrEmail: body.firstQrEmail ?? 'skipped',
        emailTo: typeof body.emailTo === 'string' ? body.emailTo : null,
      });
    } catch {
      setError(isTr ? 'İşletmeniz oluşturulamadı. Tekrar deneyin.' : 'Your business could not be created. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <header className={`mx-auto flex w-full items-center justify-between gap-4 px-5 py-6 sm:px-10 ${result ? 'max-w-[1000px]' : 'max-w-[680px]'}`}>
        <AuthLogo locale={locale} />
        {!result && (
          <button type="button" onClick={finishLater} disabled={saving} className={`min-h-[44px] text-[16px] disabled:opacity-50 ${TEXT_LINK}`}>
            {isTr ? 'Sonra tamamla' : 'Finish later'}
          </button>
        )}
      </header>

      <main className={`mx-auto w-full flex-1 px-5 pb-16 pt-6 sm:px-10 sm:pt-12 ${result ? 'max-w-[1000px]' : 'max-w-[680px]'}`}>
        <h1
          ref={title}
          tabIndex={-1}
          className="text-[36px] font-medium leading-[1.1] tracking-[-0.025em] text-[#0A0A0A] outline-none sm:text-[44px]"
          style={{ textWrap: 'balance' }}
        >
          {words.title}
        </h1>
        <p className="mt-4 text-[17px] leading-[1.6] text-[#525252]" style={{ textWrap: 'pretty' }}>
          {words.lead}
        </p>

        {result ? (
          <FirstQr isTr={isTr} locale={locale} result={result} onDone={leave} />
        ) : (
          <>
            <div className="mt-8">
              <BusinessForm
                isTr={isTr}
                loaded={loaded}
                data={data}
                change={change}
                typing={typing}
                setTyping={setTyping}
                handoff={handoff}
                onHandoffUsed={() => setHandoff({ placeId: null, query: null })}
              />
            </div>
            <p role="alert" className="mt-5 text-[15px] leading-[1.5] text-[#B91C1C] empty:hidden">
              {error}
            </p>
            {screen !== 'search' && (
              <button type="button" onClick={create} disabled={saving || !loaded} aria-busy={saving || undefined} className={`${BUTTON_DARK} mt-8`}>
                {saving && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
                {saving ? (isTr ? 'Hazırlanıyor…' : 'Preparing…') : isTr ? 'QR kodumu hazırla' : 'Create my QR code'}
              </button>
            )}
          </>
        )}
      </main>
    </div>
  );
}
