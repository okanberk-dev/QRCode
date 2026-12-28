'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { Star, Check, Loader2, Copy, MessageCircle, Share2, Utensils, ExternalLink } from 'lucide-react';
import { getTranslations, Locale } from '@/lib/translations';
import { randomId } from '@/lib/random-id';
import { LOW_RATING_MAX } from '@/lib/feedback-metrics';
import { buildGoogleReviewUrl } from '@/lib/google-review';
import { resolveBestRedirectPlatform } from '@/lib/platform-redirect-resolver';
import { getRecaptchaToken } from '@/lib/recaptcha-client';
import {
  appendWhatsAppText,
  buildWhatsAppMessage,
  normalizeWhatsAppUrl,
  WHATSAPP_BRAND_GREEN,
} from '@/lib/whatsapp';
import RecaptchaNotice from '@/components/RecaptchaNotice';
import { PlatformChip, PLATFORMS } from '@/components/ui';
import { initialOf } from '@/lib/initial';
import type { PublicRestaurant } from '@/lib/public-restaurant';
import { submitErrorMessage } from './review-locale';

// The rating is saved the moment a star is tapped. The reCAPTCHA token gets
// this long to arrive; without it the save still goes out (the server lets a
// missing token pass), so a slow phone never loses the rating.
const RATING_RECAPTCHA_TIMEOUT_MS = 700;

const RATING_LABELS: Record<Locale, string[]> = {
  tr: ['Çok kötüydü', 'İdare ederdi', 'Ortalama', 'Güzeldi', 'Mükemmel!'],
  en: ['Terrible', 'Poor', 'Okay', 'Good', 'Excellent!'],
};

/** The feedback row this visit saved, and the key that lets it be completed. */
interface SavedRating {
  id: string;
  resumeKey: string | null;
}

// §38.130 Stage 49 — Reference number formatter. Feedback CUID'den derive
// edilir; "BZ-XXX-YYY" pattern. İlk 3 + son 3 char uppercase. Müşteri
// thanks screen'de görür → ileride owner ile iletişimde kayıp önleme.
function formatReferenceNumber(feedbackId: string): string {
  if (feedbackId.length < 6) {
    return `BZ-${feedbackId.toUpperCase()}`;
  }
  const head = feedbackId.slice(0, 3).toUpperCase();
  const tail = feedbackId.slice(-3).toUpperCase();
  return `BZ-${head}-${tail}`;
}

/**
 * The review flow: rate, then the same screen for everybody. The business and
 * the language come from the server (page.tsx), so the first paint is already
 * the page and the tab has its name.
 *
 * Every rating leads to the same two choices, in the same order and words: a
 * public review on the platform and a private note to the business. Nothing
 * opens on its own and nothing depends on the stars. Showing the review page
 * only to happy customers is "review gating", which Google forbids
 * (CLAUDE.md §19.1.1, §51 D1).
 */
export default function ReviewClient({
  restaurant,
  initialLocale,
}: {
  restaurant: PublicRestaurant;
  initialLocale: Locale;
}) {
  const searchParams = useSearchParams();
  const slug = restaurant.slug;

  // The QR's `?platform=` overrides everything; if not present, the
  // restaurant's owner-picked `defaultRedirectPlatform` is used; if neither
  // is set, fall back to Google (legacy default).
  const explicitPlatform = searchParams.get('platform');
  const sourceParam = searchParams.get('source') || 'qr';
  const tableParam = searchParams.get('table') || '';

  const [locale, setLocale] = useState<Locale>(initialLocale);

  // The TR / EN buttons. The choice also goes into the address (`?hl=`), so
  // it survives a reload; rating, text and step stay as they are.
  const chooseLocale = (next: Locale) => {
    setLocale(next);
    setError('');
    const url = new URL(window.location.href);
    url.searchParams.set('hl', next);
    window.history.replaceState(null, '', url);
  };

  // The /r root layout serves lang="tr"; this page picks its language on the
  // client, so keep <html lang> in step (screen readers, CSS uppercase).
  useEffect(() => {
    document.documentElement.lang = locale;
    return () => {
      document.documentElement.lang = 'tr';
    };
  }, [locale]);

  const t = useCallback(
    (key: string): string => {
      const trans = getTranslations(locale) as Record<string, string>;
      return trans[key] || key;
    },
    [locale],
  );

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [comment, setComment] = useState('');
  // KVKK işareti default true — submit-gate olarak işlev görür ("kullanıcı
  // formu submitliyorsa veri işleme rızası action implies consent doktrinine
  // göre verilmiş sayılır" + UI submit'i KVKK işaretsizse kilitler).
  // No marketing opt-in here (2026-11-28, kullanıcı kararı: the low-rating
  // form stays minimal); hasMarketingConsent is always false from this page.
  const [kvkk, setKvkk] = useState(true);
  const [website, setWebsite] = useState(''); // honeypot

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // The rating reached the business; the customer may leave now.
  const [ratingSaved, setRatingSaved] = useState(false);
  // The customer opened the review page (it opens in its own tab).
  const [pageOpened, setPageOpened] = useState(false);
  // Stage 57 §38.138 — Reference number "Kopyala" button feedback state.
  // Click sonrası 1.6sn "Kopyalandı" görünür, sonra reset. Clipboard API
  // başarısız olursa selectable text fallback (input.select()).
  const [refCopied, setRefCopied] = useState(false);
  // §38.130 Stage 49 — POST /api/feedback success response'undan gelen
  // feedback ID. Step 3 (thanks) reference number için kullanılır.
  const [feedbackId, setFeedbackId] = useState<string | null>(null);

  // One visit is one feedback row (src/lib/feedback-resume.ts): the note and
  // the opened page complete the rating that is already saved. The saves run
  // one after another, whatever order the customer taps in.
  const saved = useRef<Promise<SavedRating | null>>(Promise.resolve(null));
  // Moving on replaces the button that had focus: the new heading takes it.
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const firstStep = useRef(true);

  // QR scan tracking — fire-and-forget. SessionStorage
  // dedupe (30dk window) refresh abuse'a karşı; aynı (slug, table, platform)
  // tuple'ı 30dk'da bir kez sayılır. Hata sessizce yutulur — public surface
  // müşteri akışını kesintiye uğratmaz.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const dedupeKey = `bz_qr_scan:${restaurant.slug}:${tableParam || ''}:${explicitPlatform || ''}`;
    try {
      const last = window.sessionStorage.getItem(dedupeKey);
      if (last && Date.now() - parseInt(last, 10) < 30 * 60 * 1000) return;
      window.sessionStorage.setItem(dedupeKey, String(Date.now()));
    } catch {
      // sessionStorage disabled (private mode) — devam, server dedupe yok
      // ama ek hit kabul edilir (rate limit zaten 30/dk koruyor).
    }
    let sid: string | null = null;
    try {
      sid = window.sessionStorage.getItem('bz_qr_scan_sid');
      if (!sid) {
        sid = randomId();
        window.sessionStorage.setItem('bz_qr_scan_sid', sid);
      }
    } catch {
      sid = null;
    }
    fetch('/api/qr-scan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        slug: restaurant.slug,
        tableNumber: tableParam || null,
        platform: explicitPlatform || null,
        source: sourceParam,
        sessionId: sid,
      }),
      keepalive: true,
    }).catch(() => {
      // Silent — scan tracking optional, müşteri akışı engellenmez.
    });
  }, [restaurant.slug, tableParam, explicitPlatform, sourceParam]);

  // Accepts: raw Place ID (ChIJ…), g.page/r/… link, search.google.com
  // writereview link, or a /maps/place/ URL — see buildGoogleReviewUrl.
  //
  // `googleReviewUrl` önce gelir: owner Ayarlar > Platform Bağlantıları'ndan
  // linki elle güncellediğinde SADECE bu alan yazılır (`googlePlaceId` Places
  // doğrulamasına ait ve kasıtlı olarak dokunulmaz). Eskiden burada yalnızca
  // `googlePlaceId` okunuyordu → elle kaydedilen link public akışta hiç
  // kullanılmıyor, müşteri Google yerine başka platforma (veya hiçbir yere)
  // yönlendiriliyordu. Place ID fallback olarak korunur.
  const googleUrl =
    buildGoogleReviewUrl(restaurant.googleReviewUrl ?? null) ??
    buildGoogleReviewUrl(restaurant.googlePlaceId);

  // Wave 4 broken-skip — slug GET'ten gelen son 24 saatlik test sonuçlarını
  // resolver'ın beklediği Map<provider, { ok, checkedAt: Date }> formatına
  // dönüştür. `latestChecks` undefined/boş ise resolver legacy davranış
  // (broken-skip yok, sadece sektör fallback).
  const latestChecksMap = restaurant.latestChecks
    ? new Map(
        Object.entries(restaurant.latestChecks).map(([provider, info]) => [
          provider,
          { ok: info.ok, checkedAt: new Date(info.checkedAt) },
        ]),
      )
    : undefined;

  // Resolver chain (CLAUDE.md §19.4.3): requested → default → sector
  // priority → any active → null. Saf fonksiyon, deterministik.
  const resolution = resolveBestRedirectPlatform({
    restaurant: {
      category: restaurant.category,
      defaultRedirectPlatform: restaurant.defaultRedirectPlatform ?? null,
      googleReviewUrl: googleUrl,
      yemekSepetiUrl: restaurant.yemekSepetiUrl,
      getirYemekUrl: restaurant.getirYemekUrl,
      trendyolYemekUrl: restaurant.trendyolYemekUrl,
      tripAdvisorUrl: restaurant.tripAdvisorUrl,
      airbnbUrl: restaurant.airbnbUrl,
      bookingUrl: restaurant.bookingUrl,
      yandexUrl: restaurant.yandexUrl,
      yelpUrl: restaurant.yelpUrl ?? null,
      foursquareUrl: restaurant.foursquareUrl ?? null,
      googleEnabled: restaurant.googleEnabled ?? true,
      yemekSepetiEnabled: restaurant.yemekSepetiEnabled ?? true,
      getirEnabled: restaurant.getirEnabled ?? true,
      trendyolEnabled: restaurant.trendyolEnabled ?? true,
      tripAdvisorEnabled: restaurant.tripAdvisorEnabled ?? true,
      airbnbEnabled: restaurant.airbnbEnabled ?? true,
      bookingEnabled: restaurant.bookingEnabled ?? true,
      yandexEnabled: restaurant.yandexEnabled ?? true,
      yelpEnabled: restaurant.yelpEnabled ?? true,
      foursquareEnabled: restaurant.foursquareEnabled ?? true,
      externalPlatformsEnabled: restaurant.externalPlatformsEnabled ?? true,
    },
    requestedProvider: explicitPlatform,
    latestChecks: latestChecksMap,
  });

  const targetPlatformUrl = resolution.url;
  const platformId = resolution.provider ?? 'google';
  const platformName = PLATFORMS[platformId]?.label ?? 'Google';

  const visibleRating = hover || rating;
  const labels = RATING_LABELS[locale] ?? RATING_LABELS.tr;

  /** What every request of this visit says about itself. */
  const visit = {
    source: sourceParam,
    branch: restaurant.name,
    tableNumber: tableParam,
    restaurantSlug: slug,
    locale,
  };

  /**
   * Saves the rating without a note, or updates the one already saved: the
   * customer changed the stars or opened the review page. `keepalive`, so a
   * request that has started survives the customer leaving. Never throws.
   */
  const saveRating = (stars: number, openedPage: boolean) => {
    const before = saved.current;
    saved.current = (async () => {
      const previous = await before;
      try {
        const recaptchaToken = previous?.resumeKey
          ? null
          : await Promise.race([
              getRecaptchaToken('feedback_submit').catch(() => null),
              new Promise<null>((resolve) => setTimeout(() => resolve(null), RATING_RECAPTCHA_TIMEOUT_MS)),
            ]);
        const response = await fetch('/api/feedback', {
          method: 'POST',
          headers: feedbackHeaders(previous),
          keepalive: true,
          body: JSON.stringify({
            ...visit,
            rating: stars,
            redirected: true, // = no note (CLAUDE.md §58)
            platform: openedPage ? resolution.provider : null,
            recaptchaToken,
          }),
        });
        if (!response.ok) return previous;
        const result = (await response.json().catch(() => ({}))) as { id?: string; resumeKey?: string | null };
        setRatingSaved(true);
        return result.id ? { id: result.id, resumeKey: result.resumeKey ?? previous?.resumeKey ?? null } : previous;
      } catch {
        // Offline: the note, if one is written, is sent on its own.
        return previous;
      }
    })();
  };

  const handleStarClick = (star: number) => {
    const changed = star !== rating;
    setRating(star);
    if (changed || !ratingSaved) saveRating(star, pageOpened);
    // Long enough to see the stars fill.
    setTimeout(() => setStep(2), 300);
  };

  /** The link itself opens the page in a new tab; this only counts it. */
  const handleOpenReviewPage = () => {
    if (pageOpened || !resolution.provider) return;
    setPageOpened(true);
    fetch('/api/platform-redirect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug, provider: resolution.provider, source: sourceParam }),
      keepalive: true,
    }).catch(() => {
      // Counting is optional; the page opens either way.
    });
    // Once the note is in, the row says more than "opened the page".
    if (step === 2) saveRating(rating, true);
  };

  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    stepHeading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step]);

  // Stage 57 §38.138 — Reference number "Kopyala" button. Clipboard API
  // (HTTPS context'te async) → fallback document.execCommand (legacy).
  // Başarılı → 1.6sn "Kopyalandı" feedback (refCopied state). Hata sessiz
  // yutulur (kullanıcı yine reference numarasını manuel okuyabilir).
  const copyReferenceNumber = async () => {
    if (!feedbackId) return;
    const ref = formatReferenceNumber(feedbackId);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(ref);
      } else {
        // Legacy fallback (HTTP context veya eski browser)
        const ta = document.createElement('textarea');
        ta.value = ref;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setRefCopied(true);
      setTimeout(() => setRefCopied(false), 1600);
    } catch {
      // Silent — clipboard yetkisi reddedildi veya context fail.
    }
  };

  // Stage 57 §38.138 — Web Share API (mobile native share sheet).
  // Browser support: iOS Safari 12+, Android Chrome 89+. Desktop Chrome
  // sınırlı. Fallback: link clipboard'a kopyalanır + alert göster.
  const shareReview = async () => {
    if (typeof window === 'undefined') return;
    // `/r` has no language prefix (`/tr/r/…` is a 404). The link carries no
    // `?hl=` either: whoever opens it sees their own language.
    const url = `${window.location.origin}/r/${slug}`;
    const title = restaurant.name
      ? `${restaurant.name} · ${locale === 'tr' ? 'Görüşünü paylaş' : 'Share your review'}`
      : 'Buaze';
    const text =
      locale === 'tr'
        ? `${restaurant.name} hakkında deneyimini paylaş`
        : `Share your experience about ${restaurant.name}`;
    try {
      if (typeof navigator === 'undefined') return;
      // Stage 60 §38.141 — TypeScript `'share' in nav` narrowing sonrası
      // negative branch'te `nav` tipinden `clipboard` property'si düşürülüyor
      // (TS5+ daha agresif narrowing). Defansif cast: Navigator interface
      // çoğu modern browser'da `clipboard` taşır, runtime check ile guard.
      const nav: Navigator = navigator;
      if ('share' in nav && typeof nav.share === 'function') {
        await nav.share({ title, text, url });
        return;
      }
      // Web Share API yok → URL clipboard fallback
      const clipboard: Clipboard | undefined = (nav as Navigator & { clipboard?: Clipboard }).clipboard;
      if (clipboard?.writeText) {
        await clipboard.writeText(url);
      }
    } catch {
      // User canceled or fail — silent.
    }
  };

  const handleNoteSubmit = async () => {
    if (!comment.trim()) {
      setError(
        locale === 'tr'
          ? 'Göndermek için birkaç cümle yaz.'
          : 'Write a few words before sending.',
      );
      return;
    }
    if (!kvkk) {
      setError(t('feedback_error_kvkk'));
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const [recaptchaToken, previous] = await Promise.all([getRecaptchaToken('feedback_submit'), saved.current]);
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: feedbackHeaders(previous),
        body: JSON.stringify({
          ...visit,
          name: name.trim() || null,
          email: email.trim() || null,
          phone: null,
          comment: comment.trim(),
          hasKvkkConsent: kvkk,
          hasMarketingConsent: false,
          rating,
          platform: resolution.provider || null,
          aspects: null,
          website,
          recaptchaToken,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(submitErrorMessage(result?.code, locale));
        setSubmitting(false);
        return;
      }
      // §38.130 Stage 49 — feedback ID'yi sakla; thanks screen reference
      // number için `formatReferenceNumber` ile derive eder.
      if (result.id) setFeedbackId(result.id);
      setStep(3);
    } catch {
      setError(locale === 'tr' ? 'Bağlantı hatası. İnternetinizi kontrol edin.' : 'Connection error. Check your internet.');
    } finally {
      setSubmitting(false);
    }
  };

  const initial = initialOf(restaurant.name);
  // Only the QR label the owner chose (it may be a table, a room or a desk),
  // otherwise the address; no invented context.
  const headerMeta = tableParam || restaurant.address || 'Buaze';

  return (
    <main
      className="flex min-h-[100dvh] flex-col bg-[#F6F6F6] text-[#111110]"
      // 300 ms tap delay off on iOS Safari; double-tap zoom still works.
      style={{ touchAction: 'manipulation' }}
    >
      <ReviewHeader
        initial={initial}
        name={restaurant.name}
        meta={headerMeta}
        locale={locale}
        onLocaleChange={chooseLocale}
      />

      <ReviewSheet>
        {/* Owner's "temporarily closed" switch (business settings → Çalışma
            saatleri). Feedback stays open: a closed business can still hear
            from a customer who visited earlier. */}
        {restaurant.temporarilyClosed && (
          <div
            role="status"
            className="mb-5 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-[13px] leading-snug text-[#92400E]"
          >
            <strong className="font-semibold">
              {locale === 'tr' ? 'Geçici olarak kapalıyız.' : 'We are temporarily closed.'}
            </strong>
            {restaurant.closedReason ? ` ${restaurant.closedReason}` : ''}
          </div>
        )}

        <section key={step} className="bz-fade-in flex-1">
          {step === 1 && (
            <div>
              <StepProgress current={1} locale={locale} />

              <p className="mt-6 text-[14px] font-semibold text-[#111110]">
                {locale === 'tr' ? 'Merhaba!' : 'Hello!'}
              </p>
              <h2
                ref={stepHeading}
                tabIndex={-1}
                className="mt-1.5 text-[26px] font-bold leading-[1.15] text-[#111110] outline-none"
                style={{ ...HEADING_STYLE, textWrap: 'balance' }}
              >
                {locale === 'tr'
                  ? 'Bugünkü deneyimini nasıl puanlardın?'
                  : 'How was your experience today?'}
              </h2>
              <p className="mt-2.5 text-[14px] leading-[1.55] text-[#737373]">
                {locale === 'tr'
                  ? 'Bir yıldıza dokun, puanın işletmeye iletilir.'
                  : 'Tap a star; your rating goes to the business.'}
              </p>

              {/* Star card. Every star is a >= 52 px tap target (flex-1 of the
                  card width, h-14) and leads to the same next screen. */}
              <div className="mt-6 rounded-[24px] bg-[#F6F6F6] px-2 pb-4 pt-5 sm:px-3">
                <div className="flex items-center justify-between gap-1">
                  {[1, 2, 3, 4, 5].map((s) => {
                    const active = s <= visibleRating;
                    const isHover = s === hover && !rating;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => handleStarClick(s)}
                        onMouseEnter={() => setHover(s)}
                        onMouseLeave={() => setHover(0)}
                        aria-label={`${s} ${locale === 'tr' ? 'yıldız' : 'star'}`}
                        aria-pressed={rating === s}
                        className={`flex h-14 min-w-[44px] flex-1 items-center justify-center rounded-full transition-[scale,background-color] duration-200 ease-out active:scale-90 motion-reduce:transition-none ${
                          active ? 'scale-[1.06]' : ''
                        } ${isHover ? 'bg-white' : ''} ${FOCUS_RING_ON_CANVAS}`}
                      >
                        <Star
                          size={40}
                          strokeWidth={1.5}
                          strokeLinejoin="round"
                          fill={active ? '#111110' : '#D6D6D6'}
                          stroke={active ? '#111110' : '#D6D6D6'}
                          aria-hidden
                        />
                      </button>
                    );
                  })}
                </div>

                <div
                  className="mt-3 flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-center"
                  aria-live="polite"
                >
                  {visibleRating > 0 ? (
                    <span className="bz-fade-in text-[17px] font-semibold text-[#111110]">
                      {labels[visibleRating - 1]}
                    </span>
                  ) : (
                    <span className="text-[13px] text-[#666666]" aria-hidden>
                      ← {locale === 'tr' ? 'seç' : 'pick'} →
                    </span>
                  )}
                </div>
              </div>
              {/* No "continue" button on purpose: handleStarClick advances
                  as soon as a star is chosen. */}
            </div>
          )}

          {step === 2 && (
            <div>
              <StepProgress current={2} locale={locale} />

              {/* The stars they gave, in case a finger slipped. */}
              <div className="mt-5 flex items-center justify-between gap-3">
                <p className="flex min-w-0 items-center gap-2 text-[14px] font-semibold text-[#111110]">
                  <span className="flex gap-0.5" role="img" aria-label={starsLabel(rating, locale)}>
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star key={s} size={18} strokeWidth={0} fill={s <= rating ? '#111110' : '#D6D6D6'} aria-hidden />
                    ))}
                  </span>
                  <span className="truncate">{labels[rating - 1]}</span>
                </p>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className={`-mr-2 inline-flex min-h-[44px] shrink-0 items-center rounded-full px-3 text-[14px] font-semibold text-[#525252] underline decoration-[#D6D6D6] decoration-2 underline-offset-4 transition-colors duration-200 hover:text-[#111110] ${FOCUS_RING}`}
                >
                  {locale === 'tr' ? 'Puanı değiştir' : 'Change rating'}
                </button>
              </div>

              <h2
                ref={stepHeading}
                tabIndex={-1}
                className="mt-3 text-[24px] font-bold leading-[1.2] text-[#111110] outline-none"
                style={{ ...HEADING_STYLE, textWrap: 'balance' }}
              >
                {locale === 'tr' ? 'Teşekkürler. Deneyimini anlatmak ister misin?' : 'Thank you. Would you like to tell us more?'}
              </h2>
              <p className="mt-2 min-h-[21px] text-[14px] leading-[1.5] text-[#525252]" role="status">
                {ratingSaved
                  ? locale === 'tr'
                    ? 'Puanın işletmeye iletildi. Aşağısı isteğe bağlı.'
                    : 'Your rating reached the business. The rest is optional.'
                  : ''}
              </p>

              {/* The same two choices at every rating (see the top of this
                  component): the public review first, then the private note. */}
              {targetPlatformUrl && (
                <div className="mt-5 rounded-[24px] bg-[#F6F6F6] p-4">
                  <p className="text-[16px] font-semibold leading-tight text-[#111110]">
                    {locale === 'tr' ? 'Herkese açık yorum' : 'A public review'}
                  </p>
                  <p className="mt-1 text-[13px] leading-[1.5] text-[#525252]">
                    {locale === 'tr'
                      ? `Yorumunu ${platformName} üzerinde herkes görür.`
                      : `Everyone can see your review on ${platformName}.`}
                  </p>
                  <a
                    href={targetPlatformUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleOpenReviewPage}
                    className={`mt-3 inline-flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-full bg-[#111110] px-5 text-center text-[16px] font-semibold leading-tight text-white transition-[background-color,scale] duration-200 hover:bg-[#2B2B2A] active:scale-[0.98] ${FOCUS_RING_ON_CANVAS}`}
                  >
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white" aria-hidden>
                      <PlatformChip id={platformId} size={18} />
                    </span>
                    {locale === 'tr' ? `${platformName} üzerinde yorum yaz` : `Write a review on ${platformName}`}
                  </a>
                  <p className="text-[13px] leading-[1.5] text-[#525252] [&:not(:empty)]:mt-3" role="status">
                    {pageOpened
                      ? locale === 'tr'
                        ? 'Yorum sayfası yeni sekmede açıldı.'
                        : 'The review page opened in a new tab.'
                      : ''}
                  </p>
                </div>
              )}

              <div className="mt-3 rounded-[24px] bg-[#F6F6F6] p-4">
                <label htmlFor="review-comment" className="block text-[16px] font-semibold leading-tight text-[#111110]">
                  {locale === 'tr' ? 'İşletmeye özel not' : 'A private note to the business'}
                </label>
                <p id="review-comment-hint" className="mt-1 text-[13px] leading-[1.5] text-[#525252]">
                  {locale === 'tr' ? 'Yalnız işletme okur, hiçbir yerde yayınlanmaz.' : 'Only the business reads it; it is not published.'}
                </p>
                <textarea
                  id="review-comment"
                  aria-describedby="review-comment-hint"
                  className="mt-3 block w-full resize-none rounded-[20px] border border-[#8C8C8C] bg-white px-4 py-3.5 text-[16px] leading-[1.5] text-[#111110] outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-[#737373] focus:border-[#111110] focus:shadow-[0_0_0_4px_rgba(17,17,16,0.14)]"
                  placeholder={
                    locale === 'tr'
                      ? 'Ne iyiydi, ne daha iyi olabilirdi?'
                      : 'What was good, what could be better?'
                  }
                  rows={3}
                  maxLength={500}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  onFocus={(event) => {
                    // Mobile keyboard avoidance: centre the textarea so the
                    // submit button stays reachable once the keyboard opens.
                    // Reduced motion → instant scroll.
                    const target = event.currentTarget;
                    const reduceMotion =
                      typeof window !== 'undefined' &&
                      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                    window.requestAnimationFrame(() => {
                      target.scrollIntoView({
                        block: 'center',
                        behavior: reduceMotion ? 'auto' : 'smooth',
                      });
                    });
                  }}
                  style={{ fontFamily: 'inherit' }}
                  enterKeyHint="enter"
                />

              {/* Who wrote it and the consent, once there is a note to send. */}
              {(comment.trim() !== '' || error !== '') && (
              <div className="bz-fade-in">
              <div className="mt-5 flex flex-col gap-4">
                <div>
                  <label htmlFor="review-name" className="mb-2 block px-1 text-[14px] font-semibold text-[#111110]">
                    {locale === 'tr' ? 'Adın' : 'Your name'}{' '}
                    <span className="font-normal text-[#616161]">{locale === 'tr' ? '(isteğe bağlı)' : '(optional)'}</span>
                  </label>
                  <input
                    id="review-name"
                    className={FIELD_CLASS}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    autoCapitalize="words"
                    enterKeyHint="next"
                  />
                </div>
                <div>
                  <label htmlFor="review-email" className="mb-2 block px-1 text-[14px] font-semibold text-[#111110]">
                    {locale === 'tr' ? 'E-posta' : 'Email'}{' '}
                    <span className="font-normal text-[#616161]">{locale === 'tr' ? '(isteğe bağlı)' : '(optional)'}</span>
                  </label>
                  <input
                    id="review-email"
                    className={FIELD_CLASS}
                    type="email"
                    placeholder={locale === 'tr' ? 'ornek@eposta.com' : 'you@example.com'}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    inputMode="email"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="next"
                    aria-describedby="feedback-email-hint"
                  />
                  {/* Why leave an email (CLAUDE.md §57, §58): replies go out by
                      e-mail only, so without one the business cannot answer. */}
                  <p id="feedback-email-hint" className="mt-2 px-1 text-[12.5px] leading-[1.5] text-[#616161]">
                    {locale === 'tr'
                      ? 'İşletme sana yalnızca bu adresten yanıt verebilir.'
                      : 'The business can only reply to you at this address.'}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-1">
                {/* KVKK notice — submit gate; text managed in the admin panel */}
                <label className="flex cursor-pointer items-start gap-3 py-1.5 text-[13px] leading-[1.5] text-[#525252]">
                  <input
                    type="checkbox"
                    checked={kvkk}
                    onChange={(e) => setKvkk(e.target.checked)}
                    className={CHECKBOX_CLASS}
                    aria-required="true"
                  />
                  <span>
                    {locale === 'tr' ? 'Okudum, anladım — ' : 'I have read and understood the '}
                    <a
                      href={`/${locale}/kvkk`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={LEGAL_LINK_CLASS}
                    >
                      {locale === 'tr' ? 'KVKK Aydınlatma Metni' : 'KVKK Privacy Notice'}
                    </a>
                    {locale === 'tr' ? ' ve ' : ' and '}
                    <a
                      href={`/${locale}/acik-riza`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={LEGAL_LINK_CLASS}
                    >
                      {locale === 'tr' ? 'Açık Rıza Metni' : 'Explicit Consent'}
                    </a>
                    {locale === 'tr'
                      ? ' kapsamında verilerimin işlenmesine açık rıza veriyorum.'
                      : ' and grant explicit consent for processing.'}
                  </span>
                </label>
                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  className="pointer-events-none absolute -z-10 opacity-0"
                  aria-hidden="true"
                />

                {error && (
                  <div
                    role="alert"
                    className="mt-2 flex items-start gap-2.5 rounded-2xl bg-[#FEF3F2] px-4 py-3 text-[13px] leading-[1.45] text-[#B42318]"
                  >
                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#D92D20]" aria-hidden />
                    {error}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleNoteSubmit}
                  disabled={submitting || !kvkk}
                  aria-busy={submitting || undefined}
                  className={`mt-4 inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-full bg-[#111110] px-6 text-[16px] font-semibold text-white transition-[background-color,scale] duration-200 hover:bg-[#2B2B2A] active:scale-[0.98] disabled:cursor-not-allowed ${
                    kvkk ? 'disabled:hover:bg-[#111110]' : 'disabled:bg-[#EBEBEB] disabled:text-[#737373]'
                  } ${FOCUS_RING}`}
                >
                  {submitting ? (
                    <>
                      <Loader2 size={18} className="animate-spin" aria-hidden />
                      <span className="sr-only">
                        {locale === 'tr' ? 'Gönderiliyor…' : 'Sending…'}
                      </span>
                    </>
                  ) : locale === 'tr' ? (
                    'Notu gönder'
                  ) : (
                    'Send the note'
                  )}
                </button>

                <RecaptchaNotice locale={locale} className="mt-3 text-center" />

              </div>
              </div>
              )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="bz-fade-in text-center">
              <div className="text-left">
                <StepProgress current={3} locale={locale} />
              </div>

              {/* Success mark — disc + two soft rings (the rings stop
                  under prefers-reduced-motion via the global
                  [style*='bz-done-ring-pulse'] blanket). Deterministic
                  confetti dots: SSR-safe, no Math.random. */}
              <div className="relative mx-auto mt-10" style={{ width: 88, height: 88 }}>
                <span
                  className="pointer-events-none absolute rounded-full"
                  style={{
                    inset: -22,
                    background: 'radial-gradient(circle, rgba(17,17,16,0.18) 0%, transparent 70%)',
                  }}
                  aria-hidden
                />
                <span
                  className="absolute inset-0 rounded-full bg-[#E3F4A6]"
                  style={{ animation: 'bz-done-ring-pulse 1.6s ease-out infinite', transformOrigin: 'center' }}
                  aria-hidden
                />
                <span
                  className="absolute inset-2 rounded-full bg-[#E3F4A6]"
                  style={{ animation: 'bz-done-ring-pulse 1.6s ease-out 0.4s infinite', transformOrigin: 'center' }}
                  aria-hidden
                />
                <div className="absolute inset-0 flex items-center justify-center rounded-full bg-[#111110]">
                  <Check
                    size={40}
                    strokeWidth={3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="text-white"
                    aria-hidden
                  />
                </div>
                {CONFETTI_DOTS.map((dot, i) => (
                  <span
                    key={i}
                    className="pointer-events-none absolute rounded-full"
                    style={{ top: dot.top, left: dot.left, width: dot.size, height: dot.size, background: dot.color }}
                    aria-hidden
                  />
                ))}
              </div>
              <h2
                ref={stepHeading}
                tabIndex={-1}
                className="mt-7 text-[24px] font-bold leading-tight text-[#111110] outline-none"
                style={HEADING_STYLE}
              >
                {locale === 'tr' ? 'Notun ulaştı, teşekkürler' : 'Your note arrived, thank you'}
              </h2>
              <p className="mx-auto mt-2.5 max-w-[320px] text-[14px] leading-[1.6] text-[#737373]">
                {locale === 'tr'
                  ? 'Yazdıklarını yalnız işletme yönetimi okur.'
                  : 'Only the management reads what you wrote.'}
              </p>

              {/* Reference number (derived from the feedback id) + copy. */}
              {feedbackId && (
                <div className="mx-auto mt-6 w-full max-w-[360px] rounded-[24px] bg-[#F6F6F6] p-4 text-left">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[12px] text-[#666666]">
                        {locale === 'tr' ? 'Talep no' : 'Reference'}
                      </div>
                      <div className="mt-0.5 truncate text-[17px] font-semibold tabular-nums tracking-[0.02em] text-[#111110]">
                        {formatReferenceNumber(feedbackId)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={copyReferenceNumber}
                      className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-semibold text-[#111110] transition-colors duration-200 hover:bg-[#F4FBDC] active:scale-95 ${FOCUS_RING_ON_CANVAS}`}
                      aria-live="polite"
                      aria-label={
                        refCopied
                          ? locale === 'tr'
                            ? 'Talep numarası kopyalandı'
                            : 'Reference number copied'
                          : locale === 'tr'
                            ? 'Talep numarasını kopyala'
                            : 'Copy reference number'
                      }
                    >
                      {refCopied ? (
                        <>
                          <Check size={14} strokeWidth={2.6} className="text-[#23863A]" aria-hidden />
                          {locale === 'tr' ? 'Kopyalandı' : 'Copied'}
                        </>
                      ) : (
                        <>
                          <Copy size={14} strokeWidth={2} aria-hidden />
                          {locale === 'tr' ? 'Kopyala' : 'Copy'}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Public review pages, at every rating: the one from the step
                  before unless it was opened, then the others the owner
                  enabled (URL + enabled flag + externalPlatformsEnabled). */}
              {(() => {
                const externalEnabled = restaurant.externalPlatformsEnabled !== false;
                const showTripadvisor =
                  externalEnabled &&
                  resolution.provider !== 'tripadvisor' &&
                  restaurant.tripAdvisorUrl &&
                  restaurant.tripAdvisorEnabled !== false;
                const showYandex =
                  externalEnabled &&
                  resolution.provider !== 'yandex' &&
                  restaurant.yandexUrl &&
                  restaurant.yandexEnabled !== false;
                const showMain = targetPlatformUrl !== null && !pageOpened;
                if (!showMain && !showTripadvisor && !showYandex) return null;
                return (
                  <div className="mx-auto mt-3 w-full max-w-[360px] rounded-[24px] bg-[#F6F6F6] p-2 text-left">
                    <div className="px-3 pb-1 pt-2 text-[12px] text-[#666666]">
                      {locale === 'tr' ? 'Herkese açık yorum' : 'A public review'}
                    </div>
                    {showMain && (
                      <a
                        href={targetPlatformUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={handleOpenReviewPage}
                        className={`flex min-h-[52px] items-center gap-3 rounded-2xl px-3 py-2 transition-colors duration-200 hover:bg-white ${FOCUS_RING_ON_CANVAS}`}
                      >
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white" aria-hidden>
                          <PlatformChip id={platformId} size={20} />
                        </span>
                        <span className="flex-1 text-[14px] font-medium text-[#111110]">
                          {locale === 'tr' ? `${platformName} üzerinde yorum yaz` : `Write a review on ${platformName}`}
                        </span>
                        <ExternalLink size={15} className="text-[#737373]" aria-hidden />
                      </a>
                    )}
                    {showTripadvisor && (
                      <a
                        href={restaurant.tripAdvisorUrl ?? '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`flex min-h-[52px] items-center gap-3 rounded-2xl px-3 py-2 transition-colors duration-200 hover:bg-white ${FOCUS_RING_ON_CANVAS}`}
                      >
                        <span
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white"
                          style={{ background: '#34E0A1' }}
                          aria-hidden
                        >
                          <span className="text-[15px] font-bold leading-none">t</span>
                        </span>
                        <span className="flex-1 text-[14px] font-medium text-[#111110]">
                          {locale === 'tr'
                            ? "Tripadvisor'da da paylaş"
                            : 'Share on Tripadvisor'}
                        </span>
                        <ExternalLink size={15} className="text-[#737373]" aria-hidden />
                      </a>
                    )}
                    {showYandex && (
                      <a
                        href={restaurant.yandexUrl ?? '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`flex min-h-[52px] items-center gap-3 rounded-2xl px-3 py-2 transition-colors duration-200 hover:bg-white ${FOCUS_RING_ON_CANVAS}`}
                      >
                        <span
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#111110]"
                          style={{ background: '#FFCC00' }}
                          aria-hidden
                        >
                          <span className="text-[15px] font-bold leading-none">y</span>
                        </span>
                        <span className="flex-1 text-[14px] font-medium text-[#111110]">
                          {locale === 'tr'
                            ? 'Yandex Haritalarda paylaş'
                            : 'Share on Yandex Maps'}
                        </span>
                        <ExternalLink size={15} className="text-[#737373]" aria-hidden />
                      </a>
                    )}
                  </div>
                );
              })()}

              {/* WhatsApp button the owner switched on for 1–3★ (§19.1): a private
                  channel next to the note, not a review link.
                  The URL is re-validated here, so a bad/cleared URL hides the
                  button even with the toggle on. Opens wa.me in a new tab with
                  a pre-filled message; never auto-redirects. */}
              {(() => {
                if (rating > LOW_RATING_MAX) return null;
                if (!restaurant.whatsappReviewEnabled) return null;
                const normalized = normalizeWhatsAppUrl(restaurant.whatsappUrl ?? '');
                if (!normalized.ok) return null;
                const ref = feedbackId
                  ? formatReferenceNumber(feedbackId)
                  : 'BZ-NEW';
                const message = buildWhatsAppMessage({
                  template: restaurant.whatsappReviewMessage ?? null,
                  restaurantName: restaurant.name,
                  rating,
                  referenceNumber: ref,
                  locale,
                });
                const href = appendWhatsAppText(normalized.url, message);
                return (
                  <div className="mx-auto mt-4 flex w-full max-w-[360px] justify-center">
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={
                        locale === 'tr'
                          ? 'WhatsApp ile iletişime geç'
                          : 'Message us on WhatsApp'
                      }
                      className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#F6F6F6] px-5 text-[14px] font-semibold text-[#111110] transition-colors duration-200 hover:bg-[#F4FBDC] active:scale-[0.98] ${FOCUS_RING}`}
                    >
                      <MessageCircle
                        size={16}
                        strokeWidth={2.2}
                        style={{ color: WHATSAPP_BRAND_GREEN }}
                        aria-hidden
                      />
                      {locale === 'tr'
                        ? 'WhatsApp ile iletişime geç'
                        : 'Message us on WhatsApp'}
                    </a>
                  </div>
                );
              })()}

              {/* Bottom actions: "Back to menu" only when the public menu is
                  live (avoids a 404); "Share" uses the Web Share API with a
                  clipboard fallback. */}
              <div className="mx-auto mt-4 grid w-full max-w-[360px] grid-cols-2 gap-2">
                {restaurant.menuEnabled && restaurant.menuPublished ? (
                  <a
                    href={`/menu/${slug}`}
                    className={`inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full bg-[#F6F6F6] px-3 py-2 text-center text-[14px] font-semibold leading-tight text-[#111110] transition-colors duration-200 hover:bg-[#F4FBDC] active:scale-[0.98] ${FOCUS_RING}`}
                  >
                    <Utensils size={15} strokeWidth={1.8} className="shrink-0" aria-hidden />
                    {locale === 'tr' ? 'Menüye geri dön' : 'Back to menu'}
                  </a>
                ) : (
                  <span aria-hidden />
                )}
                <button
                  type="button"
                  onClick={shareReview}
                  className={`inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full bg-[#111110] px-3 py-2 text-center text-[14px] font-semibold leading-tight text-white transition-colors duration-200 hover:bg-[#2B2B2A] active:scale-[0.98] ${FOCUS_RING}`}
                  style={
                    !restaurant.menuEnabled || !restaurant.menuPublished
                      ? { gridColumn: '1 / -1' }
                      : undefined
                  }
                >
                  <Share2 size={15} strokeWidth={1.8} className="shrink-0" aria-hidden />
                  {locale === 'tr' ? 'Yorumu paylaş' : 'Share review'}
                </button>
              </div>
            </div>
          )}
        </section>

        <footer className="mt-8 text-center text-[12px] text-[#737373]">
          Powered by <span className="font-semibold text-[#111110]">Buaze</span>
        </footer>
      </ReviewSheet>
    </main>
  );
}

/** The key of the rating this visit already saved, for the server to complete. */
function feedbackHeaders(previous: SavedRating | null): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    ...(previous?.resumeKey ? { 'x-feedback-resume': previous.resumeKey } : {}),
  };
}

function starsLabel(rating: number, locale: Locale): string {
  return locale === 'tr' ? `5 üzerinden ${rating} yıldız` : `${rating} out of 5 stars`;
}

// ─────────────────────────────────────────────────────────────
// Visual building blocks
// ─────────────────────────────────────────────────────────────

// Headings use the body font (Inter): the business name is the owner's own
// content, and the site heading face is licensed for Buaze's own pages only
// (CLAUDE.md §11). `:where(h1..h6)` sits in @layer base, so this wins.
const HEADING_STYLE: React.CSSProperties = {
  fontFamily: 'var(--font-body)',
  letterSpacing: '-0.02em',
};

// Keyboard focus — ring offset from white (sheet) or #F6F6F6 (cards).
const FOCUS_RING =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#111110] focus-visible:ring-offset-2 focus-visible:ring-offset-white';
const FOCUS_RING_ON_CANVAS =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#111110] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F6F6F6]';

// 16 px text so iOS Safari never zooms on focus.
const FIELD_CLASS =
  'block h-[52px] w-full rounded-2xl border border-[#8C8C8C] bg-white px-4 text-[16px] font-medium text-[#111110] outline-none transition-[border-color,box-shadow] duration-200 placeholder:font-normal placeholder:text-[#737373] focus:border-[#111110] focus:shadow-[0_0_0_4px_rgba(17,17,16,0.14)]';

const CHECKBOX_CLASS =
  'mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[#111110] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111110]';

const LEGAL_LINK_CLASS =
  'font-medium text-[#111110] underline underline-offset-2 hover:text-[#2B2B2A]';

const CONFETTI_DOTS: { top: number; left: number; size: number; color: string }[] = [
  { top: -8, left: -4, size: 6, color: '#111110' },
  { top: 4, left: 92, size: 4, color: '#000000' },
  { top: 78, left: -10, size: 8, color: '#E3F4A6' },
  { top: 86, left: 96, size: 5, color: '#111110' },
  { top: 48, left: 106, size: 4, color: '#E3F4A6' },
  { top: 28, left: -16, size: 5, color: '#000000' },
];

function StepProgress({ current, locale }: { current: 1 | 2 | 3; locale: Locale }) {
  return (
    <div className="flex items-center gap-3">
      <span className="shrink-0 text-[13px] font-medium tabular-nums text-[#737373]">
        {locale === 'tr' ? 'Adım' : 'Step'} {current} / 3
      </span>
      <div className="flex flex-1 gap-1.5" aria-hidden>
        {[1, 2, 3].map((i) => (
          <span
            key={i}
            className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
              i <= current ? 'bg-[#111110]' : 'bg-[#EBEBEB]'
            }`}
          />
        ))}
      </div>
    </div>
  );
}

// Dark band carrying the business identity. The white sheet below overlaps
// its bottom edge (ReviewSheet -mt-6).
function ReviewHeader({
  initial,
  name,
  meta,
  locale,
  onLocaleChange,
}: {
  initial: string;
  name: string;
  meta: string;
  locale: Locale;
  onLocaleChange: (next: Locale) => void;
}) {
  return (
    <header
      className="shrink-0 bg-[#111110] text-white"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
    >
      <div className="mx-auto flex w-full max-w-[440px] items-center gap-3 px-5 pb-12 pt-5 sm:px-7 sm:pt-8">
        <div
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[20px] font-bold text-[#111110]"
          aria-hidden
        >
          {initial}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[18px] font-semibold leading-tight text-white" style={HEADING_STYLE}>
            {name}
          </h1>
          <p className="mt-1 truncate text-[13px] leading-tight text-white/80">{meta}</p>
        </div>
        <LanguageSwitch locale={locale} onChange={onLocaleChange} />
      </div>
    </header>
  );
}

const LANGUAGES: { locale: Locale; short: string; name: string }[] = [
  { locale: 'tr', short: 'TR', name: 'Türkçe' },
  { locale: 'en', short: 'EN', name: 'English' },
];

function LanguageSwitch({
  locale,
  onChange,
}: {
  locale: Locale;
  onChange: (next: Locale) => void;
}) {
  return (
    <div
      role="group"
      aria-label={locale === 'tr' ? 'Dil' : 'Language'}
      className="-mr-1.5 flex shrink-0 items-center"
    >
      {LANGUAGES.map((option) => {
        const active = option.locale === locale;
        return (
          // 44 px tap target around a smaller visible pill.
          <button
            key={option.locale}
            type="button"
            lang={option.locale}
            aria-label={option.name}
            aria-pressed={active}
            onClick={() => onChange(option.locale)}
            className="group flex h-11 min-w-[44px] items-center justify-center focus:outline-none"
          >
            <span
              className={`rounded-full px-3 py-1.5 text-[13px] font-semibold leading-none transition-colors duration-200 group-focus-visible:ring-2 group-focus-visible:ring-white group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-[#111110] ${
                active ? 'bg-white text-[#111110]' : 'text-white/80 group-hover:bg-white/15 group-hover:text-white'
              }`}
            >
              {option.short}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// White sheet: full-bleed with rounded top on phones, a floating 440 px card
// on wider screens.
function ReviewSheet({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`relative z-[1] -mt-6 flex w-full min-w-0 flex-1 flex-col rounded-t-[28px] bg-white px-5 pt-6 sm:mx-auto sm:mb-10 sm:max-w-[440px] sm:flex-none sm:rounded-[28px] sm:px-7 sm:pt-7 ${className}`}
      style={{ paddingBottom: 'max(28px, calc(env(safe-area-inset-bottom, 0px) + 20px))' }}
    >
      {children}
    </div>
  );
}
