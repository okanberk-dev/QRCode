'use client';

// Free Google profile check (/solutions/google-profile-check): search a
// business, pick it, see its Google rating, review count and the six profile
// checks. No account. Results live in React state only (CLAUDE.md §5.1.2);
// the "this is my business" button carries just the Place ID into sign-up.

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Loader2, Star } from 'lucide-react';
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
    ctaTitle: 'Bu işletme sizin mi? Profilinizi Buaze ile takip edin',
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
    ctaTitle: 'Is this your business? Keep an eye on it with Buaze',
    ctaBody:
      'Open a free account: we link this Google listing to your business, your first QR code is ready right away and sent to your e-mail. Customers scan it and rate; at or above the threshold you set, your Google review page opens; below it, the customer can write to you first and the public review link stays on the same screen.',
    ctaPrimary: 'Start free',
    ctaSecondary: 'Search another business',
    tooShort: 'Type at least 2 letters.',
    network: 'Connection error. Please try again.',
  },
} as const;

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
    <div className="rt-tool rt-tool--narrow">
      {/* Search */}
      <div className="rt-form">
        <h2 className="rt-form__title">{copy.title}</h2>
        <form className="grid gap-4" onSubmit={runSearch} noValidate>
          <div className="rt-field">
            <label htmlFor="gpc-query">{copy.label}</label>
            <p id="gpc-query-hint" className="rt-hint">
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
              className="rt-input"
            />
          </div>
          <button type="submit" disabled={busy} className="rt-btn rt-btn--primary rt-btn--block">
            {phase === 'searching' ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : null}
            {phase === 'searching' ? copy.searching : copy.search}
          </button>
        </form>

        {/* Read aloud: this line is always on the page, only its text changes. */}
        <p className="sr-only" role="status">
          {phase === 'checking' ? copy.checking : results.length > 0 && phase === 'results' ? copy.resultsTitle(results.length) : ''}
        </p>
        <div className="grid gap-4 empty:hidden">
          {error ? (
            <p role="alert" className="rt-error">
              <AlertCircle size={16} aria-hidden="true" />
              {error}
            </p>
          ) : null}
          {results.length > 0 && phase !== 'idle' ? (
            <>
              <p className="rt-hint">{copy.resultsTitle(results.length)}</p>
              <ul className="rt-picks">
                {results.map((place) => {
                  const selected = result?.placeId === place.placeId;
                  const loading = checkingId === place.placeId;
                  const closed =
                    place.businessStatus === 'CLOSED_TEMPORARILY'
                      ? copy.tempClosed
                      : place.businessStatus === 'CLOSED_PERMANENTLY'
                        ? copy.permClosed
                        : null;
                  return (
                    <li key={place.placeId}>
                      <button
                        type="button"
                        onClick={() => void runCheck(place.placeId)}
                        disabled={busy}
                        aria-current={selected ? 'true' : undefined}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{place.displayName}</span>
                          {place.formattedAddress ? <span className="rt-hint block truncate">{place.formattedAddress}</span> : null}
                          {place.category || closed ? (
                            <span className="rt-hint block truncate">
                              {place.category}
                              {place.category && closed ? ', ' : ''}
                              {closed ? <strong className="font-semibold text-[#92400E]">{closed}</strong> : null}
                            </span>
                          ) : null}
                        </span>
                        <span className="rt-picks__go">
                          {loading ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null}
                          {copy.pick}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : null}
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
  const wait = isTr ? 'Profil inceleniyor…' : 'Checking the profile…';
  const idle = isTr ? 'Raporunuz burada görünür' : 'Your report appears here';
  return (
    <div aria-hidden={!loading} aria-busy={loading || undefined} className="grid gap-6 lg:pt-12">
      <div>
        <p className="rt-t-h3">{loading ? wait : idle}</p>
        <p className="rt-t-muted mt-2">
          {isTr
            ? 'Google puanınız, yorum sayınız ve profilinizdeki altı temel bilgi.'
            : 'Your Google rating, review count and six basics of your profile.'}
        </p>
      </div>
      <ul className={`rt-lines !mt-0 ${loading ? 'animate-pulse' : ''}`}>
        {rows.map((label) => (
          <li key={label} className="flex items-center justify-between gap-4">
            {label}
            <span className="h-2.5 w-24 rounded-full bg-[var(--rt-line)]" />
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
    <article aria-labelledby="gpc-report-title" className="grid gap-12">
      <div>
        <h2 id="gpc-report-title" ref={headingRef} tabIndex={-1} className="rt-t-h2 outline-none">
          {result.name ?? '—'}
        </h2>
        <p className="rt-t-muted mt-3">
          {[result.category, result.address].filter(Boolean).join(', ')}
          {result.mapsUri ? (
            <>
              {' '}
              <a href={result.mapsUri} target="_blank" rel="noopener noreferrer nofollow" className="rt-link">
                {copy.openMaps}
              </a>
            </>
          ) : null}
        </p>

        <dl className="rt-facts mt-8 !grid-cols-1 sm:!grid-cols-3">
          <div>
            <dt>{copy.rating}</dt>
            <dd className="flex items-center gap-2">
              {result.rating !== null ? (
                <>
                  {fmtRating(result.rating)}
                  <Star size={28} aria-hidden="true" className="fill-[#0A0A0A] text-[#0A0A0A]" />
                </>
              ) : (
                <span className="text-[26px]">{copy.noRating}</span>
              )}
            </dd>
          </div>
          <div>
            <dt>{copy.reviews}</dt>
            <dd>{fmtCount(result.ratingCount)}</dd>
          </div>
          <div>
            <dt>{copy.profile}</dt>
            <dd>{copy.profileValue(report.done, report.total)}</dd>
          </div>
        </dl>

        <h3 className="rt-t-h3 mt-10">{copy.checklistTitle}</h3>
        <ul className="rt-lines !mt-5">
          {report.items.map((item) => (
            <li key={item.id} className="flex gap-4">
              <span
                aria-hidden="true"
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${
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
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="font-semibold text-[#0A0A0A]">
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
                  {item.value ? <p className="min-w-0 truncate text-[15px]">{item.value}</p> : null}
                </div>
                {item.help ? <p className="mt-1 text-[15px] leading-[24px]">{item.help}</p> : null}
              </div>
            </li>
          ))}
        </ul>
        {report.reviewTip ? <p className="rt-answer__note mt-6">{report.reviewTip}</p> : null}
        <p className="rt-hint mt-6">{copy.attribution}</p>
      </div>

      <ReviewLinkCard result={result} locale={locale} />

      <aside aria-labelledby="gpc-cta-title" className="grid gap-5 rounded-[var(--rt-r-xl)] bg-[#0A0A0A] p-[clamp(28px,3.4vw,48px)] text-white">
        <h3 id="gpc-cta-title" className="rt-t-h3 text-balance">
          {copy.ctaTitle}
        </h3>
        <p style={{ color: 'rgba(255,255,255,.82)' }}>{copy.ctaBody}</p>
        <div className="rt-btn-group">
          <a href={profileCheckSignupHref(locale, result.placeId, query)} rel="nofollow" className="rt-btn rt-btn--primary">
            {copy.ctaPrimary}
          </a>
          <button type="button" onClick={onReset} className="rt-btn rt-btn--ghost-white">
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
    <section aria-labelledby="gpc-link-title" className="rt-form">
      <div>
        <h3 id="gpc-link-title" className="rt-form__title">
          {copy.linkTitle}
        </h3>
        <p className="rt-t-muted mt-2">{copy.linkBody}</p>
      </div>
      <div className="rt-field">
        <label htmlFor="gpc-review-link">{copy.linkLabel}</label>
        <input
          ref={inputRef}
          id="gpc-review-link"
          type="text"
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          className="rt-input rt-input--mono"
        />
      </div>
      <div className="rt-btn-group">
        <button type="button" onClick={() => void copyLink()} className="rt-btn rt-btn--outline">
          {copy.linkCopy}
        </button>
        <a href={qrGeneratorReviewHref(locale, result.placeId, result.name)} rel="nofollow" className="rt-btn rt-btn--solid">
          {copy.linkQr}
        </a>
      </div>
      <p className="rt-hint" aria-live="polite">
        {status === 'copied' ? copy.linkCopied : status === 'failed' ? copy.linkCopyFailed : copy.linkNote}
      </p>
    </section>
  );
}
