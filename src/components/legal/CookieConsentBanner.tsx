'use client';

/**
 * Cookie consent banner + settings dialog (KVKK Kurul kararı, GDPR Art. 7,
 * ePrivacy Directive).
 *
 * Four categories:
 *  - essential: always on (session, security, language)
 *  - analytics: Google Analytics + Yandex Metrica (ConditionalAnalytics reads it)
 *  - marketing: ad measurement (no consumer today)
 *  - personalization: panel preferences (no consumer today)
 *
 * Behaviour:
 *  - First visit (no `bz_cookie_consent` in localStorage): the card shows.
 *    "Tümünü kabul et" / "Yalnızca zorunlu" decide in one click; "Tercihleri
 *    yönet" opens the settings dialog with per-category switches. Everything
 *    except essential starts off.
 *  - Phones: a short version of the card, shown once the visitor scrolls past
 *    half of the first screen (like the chat button) and never on a sign-in
 *    form; right away it covered the sign-up form of the home page. Nothing
 *    optional runs before a decision, so waiting grants nothing.
 *  - Withdrawal / change at any time (GDPR Art. 7(3)): the footer's "Çerez
 *    tercihleri" button fires OPEN_COOKIE_PREFERENCES_EVENT and the settings
 *    dialog opens with the stored choices — without the card when a decision
 *    already exists. The cookie policy promises this link. Turning analytics
 *    off expires the GA / Yandex cookies and reloads the page, so tracking
 *    stops immediately.
 *  - The settings dialog moves focus inside, keeps Tab inside, closes on
 *    Escape or backdrop, and returns focus to the control that opened it.
 *
 * SSR-safe: nothing renders until mount (localStorage). Loaded client-only by
 * LazyCookieConsentBanner in the root layout.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { X } from 'lucide-react';

import {
  readCookieConsent,
  writeCookieConsent,
  type CookieConsentState,
} from './cookie-consent-storage';
import {
  COOKIE_PREFERENCES_PENDING_FLAG,
  OPEN_COOKIE_PREFERENCES_EVENT,
} from '@/components/marketing/footer/events';

export { readCookieConsent, type CookieConsentState };

export interface CookieConsentBannerProps {
  /** Fallback before mount; the real locale is read from the URL. */
  locale?: 'tr' | 'en';
}

/**
 * The site's i18n lives in the path (`/en/...`); surfaces without a locale
 * segment use `?hl=`. Default Turkish.
 */
function detectLocaleFromBrowser(): 'tr' | 'en' {
  if (typeof window === 'undefined') return 'tr';
  try {
    const path = window.location.pathname;
    if (/^\/en(\/|$)/.test(path)) return 'en';
    if (/^\/tr(\/|$)/.test(path)) return 'tr';
    const search = new URLSearchParams(window.location.search);
    const hl = (search.get('hl') || search.get('lang') || '').toLowerCase();
    if (hl === 'en') return 'en';
    if (hl === 'tr') return 'tr';
  } catch {
    /* exotic environment */
  }
  return 'tr';
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** First-party cookies set by Google Analytics (_ga*, _gid, _gat*) and Yandex Metrica (_ym*). */
const ANALYTICS_COOKIE = /^(_ga|_gid|_gat|_ym)/;

/**
 * After analytics consent is withdrawn: expire the analytics cookies (on the
 * host and on the parent domain, where both tools set them) and reload, so
 * the scripts already running on this page stop at once instead of on the
 * next full page load (GDPR Art. 7(3) — withdrawing must actually stop it).
 */
function stopAnalyticsNow() {
  try {
    const host = window.location.hostname;
    const parts = host.split('.');
    const domains = ['', host, `.${host}`];
    if (parts.length > 2) domains.push(`.${parts.slice(-2).join('.')}`);
    const names = document.cookie
      .split(';')
      .map((part) => part.split('=')[0]?.trim() ?? '')
      .filter((name) => ANALYTICS_COOKIE.test(name));
    for (const name of names) {
      for (const domain of domains) {
        document.cookie = `${name}=; Max-Age=0; path=/${domain ? `; domain=${domain}` : ''}`;
      }
    }
  } catch {
    /* cookies blocked: nothing was stored either */
  }
  window.location.reload();
}

export default function CookieConsentBanner({ locale: serverLocale = 'tr' }: CookieConsentBannerProps) {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [personalization, setPersonalization] = useState(false);
  const [locale, setLocale] = useState<'tr' | 'en'>(serverLocale);
  const isTr = locale === 'tr';

  const dialogRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  // Inside the owner panel and the onboarding wizard the card would sit on
  // top of wizard footers and save bars (it covered "İleri" on phones and
  // "Devam" on desktop). No decision = analytics stay off, so hiding it there
  // grants nothing; it shows again on the site.
  const pathname = usePathname();
  const inPanel = /^\/(tr|en)\/(dashboard|onboarding)(\/|$)/.test(pathname ?? '');
  const onSignInForm = /^\/(tr|en)\/(auth|accept-invite)(\/|$)/.test(pathname ?? '');
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    setMounted(true);
    // Inside an iframe (embed widget) the parent site runs its own consent.
    try {
      if (window.self !== window.top) return;
    } catch {
      return; // cross-origin iframe
    }
    // Short customer flows (QR review `/r/...`, public survey `/s/...`) and
    // the staff console `/admin` skip the card: without a stored decision
    // ConditionalAnalytics keeps analytics off, so nothing is granted.
    const path = window.location.pathname;
    if (/^\/r\//.test(path) || /^\/s\//.test(path) || /^\/admin(\/|$)/.test(path)) return;
    // The owner panel hides the card too (see `inPanel` below); the stored
    // decision is still read here so the settings dialog opens with it.

    setLocale(detectLocaleFromBrowser());
    const existing = readCookieConsent();
    if (!existing) {
      setVisible(true);
    } else {
      setAnalytics(existing.analytics);
      setMarketing(existing.marketing);
      setPersonalization(existing.personalization);
    }
  }, []);

  const openSettings = useCallback(() => {
    returnFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setShowCustomize(true);
  }, []);

  // Footer "Çerez tercihleri" — reopen the settings with the stored choices.
  useEffect(() => {
    const flags = window as unknown as Record<string, unknown>;
    const onOpen = () => {
      flags[COOKIE_PREFERENCES_PENDING_FLAG] = false;
      setLocale(detectLocaleFromBrowser());
      const existing = readCookieConsent();
      setAnalytics(existing?.analytics ?? false);
      setMarketing(existing?.marketing ?? false);
      setPersonalization(existing?.personalization ?? false);
      openSettings();
    };
    window.addEventListener(OPEN_COOKIE_PREFERENCES_EVENT, onOpen);
    // Pressed before this lazy chunk mounted.
    if (flags[COOKIE_PREFERENCES_PENDING_FLAG]) onOpen();
    return () => window.removeEventListener(OPEN_COOKIE_PREFERENCES_EVENT, onOpen);
  }, [openSettings]);

  const closeSettings = useCallback(() => {
    setShowCustomize(false);
  }, []);

  // Dialog: initial focus, Escape, Tab kept inside, focus returned on close.
  useEffect(() => {
    if (!showCustomize) return;
    const dialog = dialogRef.current;
    const focusTimer = window.setTimeout(() => dialog?.focus(), 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeSettings();
        return;
      }
      if (e.key !== 'Tab' || !dialog) return;
      const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === dialog)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const returnTo = returnFocusRef.current;
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKey);
      if (returnTo && returnTo.isConnected) returnTo.focus();
    };
  }, [showCustomize, closeSettings]);

  // Phones wait for the first scroll; from 640 px up the card has free space.
  useEffect(() => {
    if (!visible || revealed) return;
    const wide = window.matchMedia('(min-width: 640px)');
    const check = () => {
      if (wide.matches || window.scrollY > window.innerHeight * 0.5) setRevealed(true);
    };
    check();
    window.addEventListener('scroll', check, { passive: true });
    wide.addEventListener('change', check);
    return () => {
      window.removeEventListener('scroll', check);
      wide.removeEventListener('change', check);
    };
  }, [visible, revealed]);

  const cardVisible = visible && revealed && !inPanel;
  // The chat button sits in the same corner and steps aside while the card is open.
  useEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute('data-cookie-card', mounted && cardVisible);
    return () => root.removeAttribute('data-cookie-card');
  }, [mounted, cardVisible]);

  if (!mounted || (!cardVisible && !showCustomize)) return null;

  const acceptAll = () => {
    writeCookieConsent({ analytics: true, marketing: true, personalization: true });
    setVisible(false);
  };
  const onlyEssential = () => {
    const hadAnalytics = readCookieConsent()?.analytics === true;
    writeCookieConsent({ analytics: false, marketing: false, personalization: false });
    setVisible(false);
    if (hadAnalytics) stopAnalyticsNow();
  };
  const saveCustom = () => {
    const hadAnalytics = readCookieConsent()?.analytics === true;
    writeCookieConsent({ analytics, marketing, personalization });
    setShowCustomize(false);
    setVisible(false);
    if (hadAnalytics && !analytics) stopAnalyticsNow();
  };
  const acceptAllFromModal = () => {
    setAnalytics(true);
    setMarketing(true);
    setPersonalization(true);
    writeCookieConsent({ analytics: true, marketing: true, personalization: true });
    setShowCustomize(false);
    setVisible(false);
  };

  // Short legal slugs — there is no `/[locale]/legal/` segment.
  const cookiePolicyHref = `/${locale}/cookie`;

  return (
    <>
      {cardVisible ? (
        <div
          role="region"
          aria-labelledby="cookie-banner-title"
          // On the right from `sm` up: the forms people come for (home page,
          // sign-in, sign-up) are on the left.
          className={`fixed bottom-3 left-3 right-3 z-[100] sm:bottom-6 sm:left-auto sm:right-6 sm:w-[420px] ${
            onSignInForm ? 'max-sm:hidden' : ''
          }`}
          style={{
            paddingBottom: 'env(safe-area-inset-bottom)',
            animation: 'bz-cookie-card-in 480ms cubic-bezier(0.2, 0.8, 0.2, 1)',
          }}
        >
          <div className="rounded-[24px] bg-white px-4 pb-1 pt-4 text-[#0A0A0A] shadow-[0_24px_70px_-20px_rgba(10,10,10,0.4)] ring-1 ring-[#0A0A0A]/10 sm:rounded-[28px] sm:px-6 sm:pb-3 sm:pt-6">
            <p id="cookie-banner-title" className="text-[17px] font-semibold leading-[1.35] max-sm:sr-only">
              {isTr ? 'Çerez tercihleriniz' : 'Your cookie choices'}
            </p>
            <p className="text-[14px] leading-[1.5] text-[#525252] sm:mt-2 sm:text-[15px] sm:leading-[1.6]">
              <span className="max-sm:hidden">
                {isTr ? 'Sitenin çalışması için zorunlu çerezleri kullanırız. ' : 'We use essential cookies to run the site. '}
              </span>
              {isTr
                ? 'Ziyaret istatistikleri ile pazarlama ve kişiselleştirme çerezleri yalnızca onay verirseniz çalışır.'
                : 'Visit statistics, marketing and personalization cookies only run if you allow them.'}
            </p>

            {/* Refusing is as easy and as visible as accepting. */}
            <div className="mt-3 grid grid-cols-2 gap-2 sm:mt-5">
              <button type="button" onClick={onlyEssential} className={CHOICE_BUTTON}>
                {isTr ? 'Yalnızca zorunlu' : 'Essential only'}
              </button>
              <button type="button" onClick={acceptAll} className={CHOICE_BUTTON}>
                {isTr ? 'Tümünü kabul et' : 'Accept all'}
              </button>
            </div>
            <div className="flex items-center justify-center gap-6 text-[14px] text-[#525252] sm:text-[15px]">
              <Link href={cookiePolicyHref} className={CARD_LINK}>
                {isTr ? 'Çerez politikası' : 'Cookie policy'}
              </Link>
              <button type="button" onClick={openSettings} aria-haspopup="dialog" className={CARD_LINK}>
                {isTr ? 'Tercihleri yönet' : 'Manage preferences'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {showCustomize ? (
        <div className="fixed inset-0 z-[101] flex items-end justify-center bg-black/40 sm:items-center" onClick={closeSettings}>
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cookie-customize-title"
            tabIndex={-1}
            className="flex max-h-[92dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-t-[28px] bg-white text-[#0A0A0A] outline-none sm:rounded-[28px]"
            onClick={(e) => e.stopPropagation()}
            style={{
              animation: 'bz-cookie-card-in 420ms cubic-bezier(0.2, 0.8, 0.2, 1)',
              paddingBottom: 'env(safe-area-inset-bottom)',
            }}
          >
            <div className="flex items-start justify-between gap-3 pl-6 pr-3 pt-6 sm:pl-8 sm:pr-4">
              <div>
                <h2 id="cookie-customize-title" className="text-[24px] font-medium leading-[1.2] tracking-[-0.02em]">
                  {isTr ? 'Çerez tercihleriniz' : 'Your cookie preferences'}
                </h2>
                <p className="mt-2 text-[15px] leading-[1.6] text-[#525252]">
                  {isTr
                    ? 'Kararınızı dilediğiniz zaman sitenin altındaki “Çerez tercihleri” bağlantısından değiştirebilirsiniz.'
                    : 'You can change this at any time from the “Cookie preferences” link at the bottom of the site.'}{' '}
                  <Link href={cookiePolicyHref} className="text-[#0A0A0A] underline underline-offset-2">
                    {isTr ? 'Çerez politikası' : 'Cookie policy'}
                  </Link>
                </p>
              </div>
              <button
                type="button"
                onClick={closeSettings}
                aria-label={isTr ? 'Kapat' : 'Close'}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#0A0A0A] transition-colors hover:bg-[#F5F5F3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]"
              >
                <X size={20} aria-hidden />
              </button>
            </div>

            <div className="mt-4 min-h-0 flex-1 divide-y divide-[#E6E6E4] overflow-y-auto px-6 sm:px-8">
              <CategoryRow
                label={isTr ? 'Zorunlu' : 'Essential'}
                description={
                  isTr
                    ? 'Oturum, güvenlik ve dil seçimi. Bunlar olmadan site çalışmaz.'
                    : 'Session, security and language. The site cannot work without them.'
                }
                requiredLabel={isTr ? 'Her zaman açık' : 'Always on'}
                checked
                onChange={() => {}}
              />
              <CategoryRow
                label={isTr ? 'Analitik' : 'Analytics'}
                description={
                  isTr
                    ? 'Ziyaret istatistikleri (Google Analytics, Yandex Metrica). Hangi sayfaların kullanıldığını anlamamıza yardımcı olur.'
                    : 'Visit statistics (Google Analytics, Yandex Metrica). They help us see which pages are used.'
                }
                checked={analytics}
                onChange={setAnalytics}
              />
              <CategoryRow
                label={isTr ? 'Pazarlama' : 'Marketing'}
                description={
                  isTr
                    ? 'Reklam ölçümü. Şu anda kullanılmıyor; kullanılmaya başlanırsa yalnızca onayınızla çalışır.'
                    : 'Advertising measurement. Not used today; if that changes, it will only run with your consent.'
                }
                checked={marketing}
                onChange={setMarketing}
              />
              <CategoryRow
                label={isTr ? 'Kişiselleştirme' : 'Personalization'}
                description={
                  isTr
                    ? 'Paneli önceki tercihlerinize göre düzenler. Şu anda kullanılmıyor; kullanılmaya başlanırsa yalnızca onayınızla çalışır.'
                    : 'Adapts the panel to your earlier choices. Not used today; if that changes, it will only run with your consent.'
                }
                checked={personalization}
                onChange={setPersonalization}
              />
            </div>

            <div className="grid grid-cols-2 gap-2 px-6 pb-6 pt-4 sm:px-8 sm:pb-8">
              <button type="button" onClick={saveCustom} className={CHOICE_BUTTON}>
                {isTr ? 'Seçimi kaydet' : 'Save choices'}
              </button>
              <button type="button" onClick={acceptAllFromModal} className={CHOICE_BUTTON}>
                {isTr ? 'Tümünü kabul et' : 'Accept all'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

const CHOICE_BUTTON =
  'flex min-h-[48px] items-center justify-center rounded-full bg-[#F1F1EE] px-3 text-center text-[15px] font-semibold leading-tight text-[#0A0A0A] transition-colors hover:bg-[#E4E4E0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2';

const CARD_LINK =
  'flex min-h-[44px] items-center rounded-full underline underline-offset-4 transition-colors hover:text-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]';

/** One category: name, what it does, switch. Essential cookies have no switch. */
function CategoryRow({
  label,
  description,
  requiredLabel,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  requiredLabel?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-start gap-x-6 py-4">
      <div>
        <p className="text-[16px] font-semibold">{label}</p>
        <p className="mt-1 text-[14px] leading-[1.55] text-[#525252]">{description}</p>
      </div>
      {requiredLabel ? (
        <span className="pt-0.5 text-[14px] text-[#525252]">{requiredLabel}</span>
      ) : (
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={label}
          onClick={() => onChange(!checked)}
          className={`relative mt-0.5 h-7 w-12 rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2 ${
            checked ? 'bg-[#0A0A0A]' : 'bg-[#C9C9C5]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`absolute left-1 top-1 h-5 w-5 rounded-full transition-[transform,background-color] duration-200 ${
              checked ? 'translate-x-5 bg-[#C6F24E]' : 'bg-white'
            }`}
          />
        </button>
      )}
    </div>
  );
}
