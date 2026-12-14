'use client';

// Free Google profile check (/solutions/google-profile-check): search a
// business, pick it, see its Google rating, review count and the six profile
// checks. No account. Results live in React state only (CLAUDE.md §5.1.2);
// the "this is my business" button carries just the Place ID into sign-up.

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, Check, Copy, ExternalLink, Loader2, MapPin, QrCode, Search, Star } from 'lucide-react';
import { googleReviewLinkFor, qrGeneratorReviewHref } from '@/lib/google-review-link';
import { preloadRecaptcha, getRecaptchaToken } from '@/lib/recaptcha-client';
import {
  normalizeProfileQuery,
  profileCheckSignupHref,
  type ProfileCheckLocale,
  type ProfileCheckResult,
} from '@/lib/google-profile-check';
import type { PlacesSearchResultRow } from '@/lib/google-places';

type Phase = 'idle' | 'searching' | 'results' | 'checking' | 'report';

const COPY = {
  tr: {
    title: 'İşletmenizi bulun',
    label: 'İşletme adı ve semt',
    hint: 'Adı ve semti birlikte yazın; örneğin “Moda Kahvecisi Kadıköy”.',
    placeholder: 'İşletme adı, semt',
    search: 'İşletmemi bul',
    searching: 'Aranıyor…',
    resultsTitle: (n: number) => `${n} sonuç bulundu. İşletmenizi seçin.`,
    none: 'Sonuç bulunamadı. Adı kısaltmayı ya da semt eklemeyi deneyin.',
    pick: 'Analiz et',
    checking: 'Profil inceleniyor…',
    tempClosed: 'Geçici olarak kapalı',
    permClosed: 'Kalıcı olarak kapandı',
    rating: 'Google puanı',
    noRating: 'Puan yok',
    reviews: 'Yorum',
    profile: 'Profil kontrolü',
    profileValue: (done: number, total: number) => `${done}/${total} tamam`,
    checklistTitle: 'Profilinizde ne var, ne eksik?',
    openMaps: 'Google Haritalar’da görün',
    attribution: 'Veriler: Google Maps. Yazdığınız arama kaydedilmez.',
    linkTitle: 'Google yorum bağlantınız',
    linkBody:
      'Bu bağlantı müşterinin Google’da yorum yazma penceresini doğrudan açar. Web sitenize, e-postalarınıza ya da masadaki karta koyabilirsiniz.',
    linkLabel: 'Yorum bağlantısı',
    linkCopy: 'Bağlantıyı kopyalayın',
    linkCopied: 'Bağlantı kopyalandı.',
    linkCopyFailed: 'Kopyalanamadı. Bağlantıyı seçip kopyalayın.',
    linkQr: 'Ücretsiz QR kartına çevirin',
    linkNote: 'Google, yorum karşılığında indirim ya da hediye verilmesine izin vermez.',
    ctaEyebrow: 'Bu işletme sizin mi?',
    ctaTitle: 'Profilinizi Buaze ile takip edin',
    ctaBody:
      'Ücretsiz hesap açın: bu Google kaydını işletmenize bağlarız, ilk QR kodunuz hemen hazır olur ve e-postanıza gönderilir. Müşteri QR kodu okutup puan verir; belirlediğiniz eşik ve üzerindeki puanlarda Google yorum sayfanız açılır, eşiğin altında müşteri önce size yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur.',
    ctaPrimary: 'Ücretsiz başlayın',
    ctaSecondary: 'Başka bir işletme arayın',
    tooShort: 'En az 2 harf yazın.',
    network: 'Bağlantı hatası. Tekrar deneyin.',
  },
  en: {
    title: 'Find your business',
    label: 'Business name and area',
    hint: 'Type the name and the area together, for example “Moda Coffee Kadıköy”.',
    placeholder: 'Business name, area',
    search: 'Find my business',
    searching: 'Searching…',
    resultsTitle: (n: number) => `${n} results. Pick your business.`,
    none: 'No results. Try a shorter name or add the area.',
    pick: 'Check',
    checking: 'Checking the profile…',
    tempClosed: 'Temporarily closed',
    permClosed: 'Permanently closed',
    rating: 'Google rating',
    noRating: 'No rating',
    reviews: 'Reviews',
    profile: 'Profile check',
    profileValue: (done: number, total: number) => `${done} of ${total} done`,
    checklistTitle: 'What your profile has and what it misses',
    openMaps: 'View on Google Maps',
    attribution: 'Data: Google Maps. Your search is not stored.',
    linkTitle: 'Your Google review link',
    linkBody:
      'This link opens the Google window where a customer writes a review. Put it on your website, in your e-mails or on a card at the table.',
    linkLabel: 'Review link',
    linkCopy: 'Copy the link',
    linkCopied: 'Link copied.',
    linkCopyFailed: 'Could not copy. Select the link and copy it.',
    linkQr: 'Turn it into a free QR card',
    linkNote: 'Google does not allow discounts or gifts in exchange for reviews.',
    ctaEyebrow: 'Is this your business?',
    ctaTitle: 'Keep an eye on your profile with Buaze',
    ctaBody:
      'Open a free account: we link this Google listing to your business, your first QR code is ready right away and sent to your e-mail. Customers scan it and rate; at or above the threshold you set, your Google review page opens; below it, the customer can write to you first and the public review link stays on the same screen.',
    ctaPrimary: 'Start free',
    ctaSecondary: 'Search another business',
    tooShort: 'Type at least 2 letters.',
    network: 'Connection error. Please try again.',
  },
} as const;

const LABEL = 'block text-[14px] font-semibold text-[#0A0A0A]';
const HINT = 'mt-1 text-[13px] leading-[1.5] text-[#737373]';
const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F24E] focus-visible:ring-offset-2';
const BTN = `inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold transition-colors ${FOCUS}`;

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: unknown };
    return typeof body?.error === 'string' && body.error ? body.error : fallback;
  } catch {
    return fallback;
  }
}

async function captchaToken(action: string): Promise<string | null> {
  try {
    return await getRecaptchaToken(action);
  } catch {
    return null;
  }
}

export default function GoogleProfileCheck({ locale }: { locale: ProfileCheckLocale }) {
  const copy = COPY[locale === 'en' ? 'en' : 'tr'];
  const [query, setQuery] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<PlacesSearchResultRow[]>([]);
  const [result, setResult] = useState<ProfileCheckResult | null>(null);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const reportHeading = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (phase === 'report') reportHeading.current?.focus();
  }, [phase]);

  const fmtRating = (n: number) =>
    n.toLocaleString(locale === 'en' ? 'en-US' : 'tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const fmtCount = (n: number) => n.toLocaleString(locale === 'en' ? 'en-US' : 'tr-TR');

  async function runSearch(event?: React.FormEvent) {
    event?.preventDefault();
    const q = normalizeProfileQuery(query);
    if (!q) {
      setError(copy.tooShort);
      return;
    }
    setError(null);
    setResult(null);
    setPhase('searching');
    try {
      const res = await fetch('/api/public/google-profile/search', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: q, locale, recaptchaToken: await captchaToken('google_profile_search') }),
      });
      if (!res.ok) {
        setError(await readError(res, copy.network));
        setPhase('idle');
        return;
      }
      const data = (await res.json()) as { places?: PlacesSearchResultRow[] };
      const places = Array.isArray(data.places) ? data.places : [];
      setResults(places);
      setPhase('results');
      if (places.length === 0) setError(copy.none);
    } catch {
      setError(copy.network);
      setPhase('idle');
    }
  }

  async function runCheck(placeId: string) {
    setError(null);
    setCheckingId(placeId);
    setPhase('checking');
    try {
      const res = await fetch('/api/public/google-profile/check', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ placeId, locale, recaptchaToken: await captchaToken('google_profile_check') }),
      });
      if (!res.ok) {
        setError(await readError(res, copy.network));
        setPhase('results');
        return;
      }
      const data = (await res.json()) as { result?: ProfileCheckResult };
      if (!data.result) {
        setError(copy.network);
        setPhase('results');
        return;
      }
      setResult(data.result);
      setPhase('report');
    } catch {
      setError(copy.network);
      setPhase('results');
    } finally {
      setCheckingId(null);
    }
  }

  function reset() {
    setResult(null);
    setResults([]);
    setError(null);
    setPhase('idle');
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  const busy = phase === 'searching' || phase === 'checking';

  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12">
      {/* Search */}
      <div className="rounded-[20px] border border-[#EDEDED] bg-[#FAFAFA] p-6 sm:p-8">
        <h2 className="text-[22px] leading-[1.25] text-[#0A0A0A] sm:text-[24px]">{copy.title}</h2>
        <form className="mt-6" onSubmit={runSearch} noValidate>
          <label htmlFor="gpc-query" className={LABEL}>
            {copy.label}
          </label>
          <p id="gpc-query-hint" className={HINT}>
            {copy.hint}
          </p>
          <input
            ref={inputRef}
            id="gpc-query"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => preloadRecaptcha()}
            placeholder={copy.placeholder}
            maxLength={180}
            autoComplete="organization"
            enterKeyHint="search"
            aria-describedby="gpc-query-hint"
            className="mt-2 min-h-[48px] w-full rounded-[12px] border border-[#E5E5E5] bg-white px-4 py-3 text-[16px] text-[#0A0A0A] outline-none transition-colors placeholder:text-[#A3A3A3] focus:border-[#0A0A0A] focus-visible:ring-2 focus-visible:ring-[#C6F24E] focus-visible:ring-offset-1"
          />
          <button
            type="submit"
            disabled={busy}
            className={`${BTN} mt-4 w-full bg-[#0A0A0A] text-white hover:bg-[#1A1A1A] disabled:opacity-60`}
          >
            {phase === 'searching' ? (
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <Search size={16} aria-hidden="true" />
            )}
            {phase === 'searching' ? copy.searching : copy.search}
          </button>
        </form>

        <div aria-live="polite">
          {error ? (
            <p role="alert" className="mt-4 flex items-start gap-1.5 text-[14px] leading-[1.5] text-[#B91C1C]">
              <AlertCircle size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
              {error}
            </p>
          ) : null}
          {results.length > 0 && phase !== 'idle' ? (
            <>
              <p className="mt-6 text-[13px] font-medium text-[#525252]">{copy.resultsTitle(results.length)}</p>
              <ul className="mt-3 space-y-2">
                {results.map((place) => {
                  const selected = result?.placeId === place.placeId;
                  const loading = checkingId === place.placeId;
                  return (
                    <li key={place.placeId}>
                      <button
                        type="button"
                        onClick={() => void runCheck(place.placeId)}
                        disabled={busy}
                        aria-current={selected ? 'true' : undefined}
                        className={`flex w-full items-center gap-3 rounded-[14px] border bg-white px-4 py-3 text-left transition-colors disabled:cursor-wait ${
                          selected ? 'border-[#0A0A0A]' : 'border-[#EDEDED] hover:border-[#0A0A0A]'
                        } ${FOCUS}`}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-semibold text-[#0A0A0A]">{place.displayName}</span>
                          {place.formattedAddress ? (
                            <span className="mt-0.5 block truncate text-[13px] text-[#737373]">{place.formattedAddress}</span>
                          ) : null}
                          <span className="mt-1 flex flex-wrap gap-1.5">
                            {place.category ? (
                              <span className="rounded-full bg-[#F2F2F2] px-2 py-0.5 text-[12px] text-[#525252]">{place.category}</span>
                            ) : null}
                            {place.businessStatus === 'CLOSED_TEMPORARILY' ? (
                              <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[12px] text-[#92400E]">{copy.tempClosed}</span>
                            ) : null}
                            {place.businessStatus === 'CLOSED_PERMANENTLY' ? (
                              <span className="rounded-full bg-[#FEE2E2] px-2 py-0.5 text-[12px] text-[#991B1B]">{copy.permClosed}</span>
                            ) : null}
                          </span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 text-[14px] font-semibold text-[#0A0A0A]">
                          {loading ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : null}
                          {copy.pick}
                          {!loading ? <ArrowRight size={14} aria-hidden="true" /> : null}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : null}
          {phase === 'checking' ? <p className="sr-only">{copy.checking}</p> : null}
        </div>
      </div>

      {/* Report */}
      <div className="min-w-0">
        {result ? (
          <Report
            result={result}
            locale={locale}
            query={normalizeProfileQuery(query)}
            headingRef={reportHeading}
            fmtRating={fmtRating}
            fmtCount={fmtCount}
            onReset={reset}
          />
        ) : (
          <ReportPlaceholder locale={locale} loading={phase === 'checking'} />
        )}
      </div>
    </div>
  );
}

function ReportPlaceholder({ locale, loading }: { locale: ProfileCheckLocale; loading: boolean }) {
  const isTr = locale !== 'en';
  const rows = isTr
    ? ['Telefon', 'Web sitesi', 'Çalışma saatleri', 'Fotoğraflar', 'İşletme durumu', 'Kategori']
    : ['Phone', 'Website', 'Opening hours', 'Photos', 'Business status', 'Category'];
  return (
    <div
      aria-hidden={!loading}
      aria-busy={loading || undefined}
      className="rounded-[20px] border border-dashed border-[#D4D4D4] bg-white p-6 sm:p-8"
    >
      <p className="text-[15px] font-semibold text-[#0A0A0A]">
        {loading
          ? isTr
            ? 'Profil inceleniyor…'
            : 'Checking the profile…'
          : isTr
            ? 'Rapor burada görünecek'
            : 'Your report appears here'}
      </p>
      <p className="mt-1 text-[14px] leading-[1.55] text-[#737373]">
        {isTr
          ? 'Google puanınız, yorum sayınız ve profilinizdeki altı temel bilgi.'
          : 'Your Google rating, review count and six basics of your profile.'}
      </p>
      <ul className="mt-6 space-y-3">
        {rows.map((label) => (
          <li key={label} className="flex items-center gap-3">
            <span className={`h-7 w-7 shrink-0 rounded-full bg-[#F2F2F2] ${loading ? 'animate-pulse' : ''}`} />
            <span className="text-[14px] text-[#A3A3A3]">{label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Report({
  result,
  locale,
  query,
  headingRef,
  fmtRating,
  fmtCount,
  onReset,
}: {
  result: ProfileCheckResult;
  locale: ProfileCheckLocale;
  query: string | null;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  fmtRating: (n: number) => string;
  fmtCount: (n: number) => string;
  onReset: () => void;
}) {
  const copy = COPY[locale === 'en' ? 'en' : 'tr'];
  const { report } = result;
  return (
    <article aria-labelledby="gpc-report-title" className="space-y-4">
      <div className="rounded-[20px] border border-[#EDEDED] bg-white p-6 sm:p-8">
        {result.category ? <p className="pulse-eyebrow text-[#737373]">{result.category}</p> : null}
        <h2
          id="gpc-report-title"
          ref={headingRef}
          tabIndex={-1}
          className="mt-2 text-balance text-[24px] leading-[1.2] text-[#0A0A0A] outline-none sm:text-[28px]"
        >
          {result.name ?? '—'}
        </h2>
        {result.address ? (
          <p className="mt-2 flex items-start gap-1.5 text-[14px] leading-[1.5] text-[#525252]">
            <MapPin size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
            {result.address}
          </p>
        ) : null}
        {result.mapsUri ? (
          <a
            href={result.mapsUri}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className={`mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-sm text-[14px] font-semibold text-[#0A0A0A] underline decoration-[#C6F24E] decoration-2 underline-offset-4 ${FOCUS}`}
          >
            {copy.openMaps}
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        ) : null}

        <dl className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-[14px] bg-[#FAFAFA] p-4">
            <dt className="text-[13px] text-[#737373]">{copy.rating}</dt>
            <dd className="mt-1 flex items-center gap-1.5 text-[26px] font-semibold tracking-[-0.02em] text-[#0A0A0A]">
              {result.rating !== null ? (
                <>
                  {fmtRating(result.rating)}
                  <Star size={18} aria-hidden="true" className="fill-[#0A0A0A] text-[#0A0A0A]" />
                </>
              ) : (
                <span className="text-[18px] font-medium text-[#737373]">{copy.noRating}</span>
              )}
            </dd>
          </div>
          <div className="rounded-[14px] bg-[#FAFAFA] p-4">
            <dt className="text-[13px] text-[#737373]">{copy.reviews}</dt>
            <dd className="mt-1 text-[26px] font-semibold tracking-[-0.02em] text-[#0A0A0A]">{fmtCount(result.ratingCount)}</dd>
          </div>
          <div className="rounded-[14px] bg-[#EAF9B8] p-4">
            <dt className="text-[13px] text-[#3F3F46]">{copy.profile}</dt>
            <dd className="mt-1 text-[26px] font-semibold tracking-[-0.02em] text-[#0A0A0A]">
              {copy.profileValue(report.done, report.total)}
            </dd>
          </div>
        </dl>

        <h3 className="mt-8 text-[18px] leading-[1.3] text-[#0A0A0A]">{copy.checklistTitle}</h3>
        <ul className="mt-4 divide-y divide-[#EDEDED] border-y border-[#EDEDED]">
          {report.items.map((item) => (
            <li key={item.id} className="flex gap-3 py-4">
              <span
                aria-hidden="true"
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${
                  item.state === 'done'
                    ? 'bg-[#C6F24E] text-[#0A0A0A]'
                    : item.state === 'critical'
                      ? 'bg-[#FEE2E2] text-[#B91C1C]'
                      : 'bg-[#FEF3C7] text-[#92400E]'
                }`}
              >
                {item.state === 'done' ? <Check size={14} strokeWidth={3} /> : '!'}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <p className="text-[15px] font-semibold text-[#0A0A0A]">
                    {item.label}
                    <span className="sr-only">
                      {item.state === 'done'
                        ? locale === 'en'
                          ? ': done'
                          : ': tamam'
                        : locale === 'en'
                          ? ': missing'
                          : ': eksik'}
                    </span>
                  </p>
                  {item.value ? <p className="min-w-0 truncate text-[14px] text-[#525252]">{item.value}</p> : null}
                </div>
                {item.help ? <p className="mt-1 text-[14px] leading-[1.55] text-[#525252]">{item.help}</p> : null}
              </div>
            </li>
          ))}
        </ul>
        {report.reviewTip ? (
          <p className="mt-4 rounded-[14px] bg-[#FAFAFA] p-4 text-[14px] leading-[1.55] text-[#333333]">{report.reviewTip}</p>
        ) : null}
        <p className="mt-4 text-[12px] text-[#737373]">{copy.attribution}</p>
      </div>

      <ReviewLinkCard result={result} locale={locale} />

      <aside
        aria-labelledby="gpc-cta-title"
        className="rounded-[20px] bg-[#0A0A0A] p-6 text-white sm:p-8"
      >
        <p className="pulse-eyebrow text-[#C6F24E]">{copy.ctaEyebrow}</p>
        <h3 id="gpc-cta-title" className="mt-3 text-balance text-[22px] leading-[1.2] sm:text-[26px]">
          {copy.ctaTitle}
        </h3>
        <p className="mt-3 text-[15px] leading-[1.65] text-white/75">{copy.ctaBody}</p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <a
            href={profileCheckSignupHref(locale, result.placeId, query)}
            rel="nofollow"
            className={`${BTN} bg-[#C6F24E] text-[#0A0A0A] hover:bg-[#A8D62E]`}
          >
            {copy.ctaPrimary}
            <ArrowRight size={16} aria-hidden="true" />
          </a>
          <button type="button" onClick={onReset} className={`${BTN} border border-white/25 text-white hover:border-white`}>
            {copy.ctaSecondary}
          </button>
        </div>
      </aside>
    </article>
  );
}

function ReviewLinkCard({ result, locale }: { result: ProfileCheckResult; locale: ProfileCheckLocale }) {
  const copy = COPY[locale === 'en' ? 'en' : 'tr'];
  const link = googleReviewLinkFor(result.placeId);
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    if (status !== 'copied') return;
    const handle = window.setTimeout(() => setStatus('idle'), 2500);
    return () => window.clearTimeout(handle);
  }, [status]);

  // A permanently closed business gets no review prompt.
  if (!link || result.businessStatus === 'CLOSED_PERMANENTLY') return null;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link as string);
      setStatus('copied');
    } catch {
      inputRef.current?.select();
      setStatus('failed');
    }
  }

  return (
    <section aria-labelledby="gpc-link-title" className="rounded-[20px] border border-[#EDEDED] bg-white p-6 sm:p-8">
      <h3 id="gpc-link-title" className="text-[18px] leading-[1.3] text-[#0A0A0A]">
        {copy.linkTitle}
      </h3>
      <p className="mt-2 text-[14px] leading-[1.6] text-[#525252]">{copy.linkBody}</p>
      <label htmlFor="gpc-review-link" className="sr-only">
        {copy.linkLabel}
      </label>
      <input
        ref={inputRef}
        id="gpc-review-link"
        type="text"
        readOnly
        value={link}
        onFocus={(e) => e.currentTarget.select()}
        className="mt-4 min-h-[48px] w-full rounded-[12px] border border-[#E5E5E5] bg-[#FAFAFA] px-4 py-3 font-mono text-[13px] text-[#333333] outline-none focus:border-[#0A0A0A] focus-visible:ring-2 focus-visible:ring-[#C6F24E] focus-visible:ring-offset-1"
      />
      <div className="mt-3 flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={() => void copyLink()}
          className={`${BTN} border border-[#0A0A0A] bg-white text-[#0A0A0A] hover:bg-[#F2F2F2]`}
        >
          {status === 'copied' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          {copy.linkCopy}
        </button>
        <a
          href={qrGeneratorReviewHref(locale, result.placeId, result.name)}
          rel="nofollow"
          className={`${BTN} bg-[#0A0A0A] text-white hover:bg-[#1A1A1A]`}
        >
          <QrCode size={16} aria-hidden="true" />
          {copy.linkQr}
        </a>
      </div>
      <p aria-live="polite" className="mt-2 min-h-[20px] text-[13px] text-[#525252]">
        {status === 'copied' ? copy.linkCopied : status === 'failed' ? copy.linkCopyFailed : ''}
      </p>
      <p className="mt-1 text-[12px] leading-[1.5] text-[#737373]">{copy.linkNote}</p>
    </section>
  );
}
