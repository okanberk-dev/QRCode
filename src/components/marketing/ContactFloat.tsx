'use client';

import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Loader2, X } from 'lucide-react';
import BuazeLogo from '@/components/marketing/BuazeLogo';
import { useMarketingAuth } from '@/hooks/useMarketingAuth';

const TEASER_DELAY_MS = 6000;
const SESSION_DISMISS_KEY = 'buaze.contact-float.bubble.dismissed';

type FormProps = { locale: 'tr' | 'en'; open: boolean; since: number; onClose: () => void };

/**
 * The round "write to us" button of the marketing site (CLAUDE.md §15.3).
 * It opens a small form that posts to /api/contact and is answered by
 * e-mail; it is not a live chat and never looks like one (no online dot, no
 * unread count, no named operator). The form is downloaded when it is first
 * opened and then stays on the page, so closing it keeps what was typed.
 *
 * Hidden on auth, invitation, onboarding, dashboard and /contact (which has
 * the full form) and for signed-in visitors. On phones it waits until the visitor
 * scrolls half a screen, so it never covers the hero's sign-up button.
 */
export function ContactFloat({ locale }: { locale: string }) {
  const pathname = usePathname();
  const base = `/${locale}`;
  const current = pathname.replace(/\/+$/, '') || '/';
  const isTr = locale === 'tr';

  const hiddenByPath =
    current.startsWith(`${base}/auth`) ||
    current.startsWith(`${base}/onboarding`) ||
    current.startsWith(`${base}/dashboard`) ||
    current.startsWith(`${base}/accept-invite`) ||
    current === `${base}/contact`;
  // No auth probe on routes where the button never renders (dashboard pages
  // would otherwise hit /api/auth/me on every load for nothing).
  const { isLoggedIn, pending: authPending } = useMarketingAuth(!hiddenByPath);

  const [Form, setForm] = useState<ComponentType<FormProps> | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [teaser, setTeaser] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // The bot check counts from here, not from the moment the form opens.
  const [since] = useState(() => Date.now());

  // A one-line invitation next to the button, once per session.
  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = sessionStorage.getItem(SESSION_DISMISS_KEY) === '1';
    } catch {
      /* storage blocked: show it for this page only */
    }
    if (dismissed) return;
    const timer = window.setTimeout(() => setTeaser(true), TEASER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  // Not while the footer is on screen, where it would cover the newsletter
  // consent text and the legal links.
  const [footerInView, setFooterInView] = useState(false);
  useEffect(() => {
    const footer = document.getElementById('site-footer');
    if (!footer || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      setFooterInView(Boolean(entries[entries.length - 1]?.isIntersecting));
    });
    observer.observe(footer);
    return () => observer.disconnect();
  }, [pathname]);

  const [pastFold, setPastFold] = useState(false);
  useEffect(() => {
    const update = () => setPastFold(window.scrollY > window.innerHeight * 0.5);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [pathname]);

  const closeForm = useCallback(() => {
    setOpen(false);
    window.setTimeout(() => buttonRef.current?.focus(), 0);
  }, []);

  if (hiddenByPath || authPending || isLoggedIn) return null;

  const dismissTeaser = () => {
    setTeaser(false);
    try {
      sessionStorage.setItem(SESSION_DISMISS_KEY, '1');
    } catch {
      /* ignore */
    }
  };

  const openForm = async () => {
    dismissTeaser();
    setFailed(false);
    if (!Form) {
      setBusy(true);
      try {
        const mod = await import('./ContactFloatForm');
        setForm(() => mod.default);
      } catch {
        // Offline, or a new version replaced the file: the full page has the same form.
        setFailed(true);
        return;
      } finally {
        setBusy(false);
      }
    }
    setOpen(true);
  };

  const bubble =
    'bz-fade-in flex items-center rounded-full bg-white pl-5 pr-1 shadow-[0_10px_30px_-12px_rgba(10,10,10,0.35)] ring-1 ring-[#0A0A0A]/10';

  return (
    <>
      {Form ? <Form locale={isTr ? 'tr' : 'en'} open={open} since={since} onClose={closeForm} /> : null}

      {/* Anchored at bottom: 0 with padding for the safe area: iOS Safari moves
          `bottom: env(...)` while its toolbar slides, padding only grows. Out of
          the way while the cookie card is open in the same corner. */}
      <div
        className={`fixed bottom-0 right-4 z-50 flex items-center gap-3 pb-[calc(16px+env(safe-area-inset-bottom,0px))] transition-[opacity,transform] duration-300 ease-out md:bottom-6 md:right-6 md:pb-0 [html[data-cookie-card]_&]:hidden ${
          open ? 'hidden' : ''
        } ${pastFold ? '' : 'max-md:pointer-events-none max-md:translate-y-4 max-md:opacity-0'}`}
      >
        {failed ? (
          <div className={bubble} role="status">
            <Link
              href={`${base}/contact`}
              className="inline-flex min-h-[48px] items-center rounded-full pr-4 text-[15px] font-medium text-[#0A0A0A] underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]"
            >
              {isTr ? 'Form açılamadı, iletişim sayfasından yazın' : 'The form did not open, use the contact page'}
            </Link>
          </div>
        ) : teaser && !footerInView ? (
          <div className={bubble}>
            <button
              type="button"
              onClick={() => void openForm()}
              className="min-h-[48px] rounded-full text-[15px] font-medium text-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]"
            >
              {isTr ? 'Sorunuz mu var?' : 'Have a question?'}
            </button>
            <button
              type="button"
              onClick={dismissTeaser}
              aria-label={isTr ? 'Kapat' : 'Dismiss'}
              className="grid h-11 w-11 place-items-center rounded-full text-[#525252] transition-colors hover:text-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]"
            >
              <X size={16} aria-hidden />
            </button>
          </div>
        ) : null}

        <button
          ref={buttonRef}
          type="button"
          onClick={() => void openForm()}
          disabled={busy}
          aria-label={isTr ? 'Bize yazın' : 'Write to us'}
          className="grid h-[60px] w-[60px] place-items-center rounded-full bg-[#C6F24E] shadow-[0_10px_28px_-10px_rgba(10,10,10,0.45)] transition-colors duration-200 hover:bg-[#A8D62E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2"
        >
          {busy ? <Loader2 size={24} className="animate-spin" aria-hidden /> : <BuazeLogo size={29} variant="on-lime" />}
        </button>
      </div>
    </>
  );
}
