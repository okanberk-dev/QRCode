'use client';

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import LoginForm from './LoginForm';
import AuthView from '@/app/hesap/_components/AuthView';
import { AuthPhotoPanel, AuthSplit, AuthTitle, BUTTON_DARK, NOTE, type AuthPhoto } from './auth-ui';
import type { Locale } from '@/lib/translations';

export type LoginAudience = 'business' | 'customer';

type LoginCopy = Parameters<typeof LoginForm>[0]['t'];

const COPY = {
  tr: {
    title: 'Giriş yapın',
    choose: 'Hesap türü',
    business: 'İşletme',
    customer: 'Müşteri',
    businessLead: 'Panelinize girin: yorumlar, QR kodları, menü ve raporlar.',
    customerLead: 'Katıldığınız işletmelerin sadakat kartları, damgalarınız ve ödülleriniz. Hesap ücretsizdir.',
    signedIn: (email: string) => `Müşteri hesabınızla giriş yaptınız (${email}).`,
    myCards: 'Kartlarıma git',
  },
  en: {
    title: 'Sign in',
    choose: 'Account type',
    business: 'Business',
    customer: 'Customer',
    businessLead: 'Open your panel: reviews, QR codes, menu and reports.',
    customerLead: 'The loyalty cards, stamps and rewards of every business you joined. The account is free.',
    signedIn: (email: string) => `You are signed in to your customer account (${email}).`,
    myCards: 'Go to my cards',
  },
} as const;

/**
 * The sign-in page body: an "İşletme / Müşteri" switch above the form, the
 * business form (panel, /api/auth/*) or the customer form (Buaze customer
 * account, /api/customer/auth/*; CLAUDE.md §61), and a picture on the right
 * that follows the choice. The choice is kept in the URL (`?hesap=musteri`), so a
 * link can open the customer side directly and a refresh keeps it.
 */
export default function LoginSwitcher({
  locale,
  t,
  initial,
  customerEmail,
  logo,
  photos,
}: {
  locale: Locale;
  t: LoginCopy;
  initial: LoginAudience;
  /** Set when a customer session already exists on this device. */
  customerEmail: string | null;
  logo: ReactNode;
  photos: Record<LoginAudience, AuthPhoto>;
}) {
  const c = COPY[locale === 'en' ? 'en' : 'tr'];
  const [audience, setAudience] = useState<LoginAudience>(initial);
  const id = useId();
  const tabs = useRef<Record<LoginAudience, HTMLButtonElement | null>>({ business: null, customer: null });

  const choose = useCallback((next: LoginAudience, focus = false) => {
    setAudience(next);
    if (focus) tabs.current[next]?.focus();
  }, []);

  // Keep the choice in the URL without a navigation (no re-render of the page).
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (audience === 'customer') url.searchParams.set('hesap', 'musteri');
      else url.searchParams.delete('hesap');
      window.history.replaceState(window.history.state, '', url);
    } catch {
      // URL APIs missing: the switch still works, it just is not remembered.
    }
  }, [audience]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const next: LoginAudience =
        e.key === 'Home' ? 'business' : e.key === 'End' ? 'customer' : audience === 'business' ? 'customer' : 'business';
      choose(next, true);
    }
  };

  const options: { key: LoginAudience; label: string }[] = [
    { key: 'business', label: c.business },
    { key: 'customer', label: c.customer },
  ];

  return (
    <AuthSplit logo={logo} aside={<AuthPhotoPanel key={audience} photo={photos[audience]} />}>
      <AuthTitle title={c.title} lead={audience === 'business' ? c.businessLead : c.customerLead} />

      <div role="tablist" aria-label={c.choose} onKeyDown={onKeyDown} className="mt-8 grid grid-cols-2 gap-1 rounded-full bg-[#F5F5F3] p-1.5">
        {options.map(({ key, label }) => {
          const selected = audience === key;
          return (
            <button
              key={key}
              ref={(el) => {
                tabs.current[key] = el;
              }}
              type="button"
              role="tab"
              id={`${id}-tab-${key}`}
              aria-selected={selected}
              aria-controls={`${id}-panel-${key}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => choose(key)}
              className={`min-h-[46px] rounded-full px-4 text-[16px] font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2 motion-reduce:transition-none ${
                selected ? 'bg-[#0A0A0A] text-white' : 'text-[#525252] hover:text-[#0A0A0A]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`${id}-panel-business`} aria-labelledby={`${id}-tab-business`} hidden={audience !== 'business'} className="mt-8">
        <LoginForm locale={locale} t={t} onCustomerSignIn={() => choose('customer', true)} />
      </div>

      <div role="tabpanel" id={`${id}-panel-customer`} aria-labelledby={`${id}-tab-customer`} hidden={audience !== 'customer'} className="mt-8">
        {customerEmail ? (
          <div className="space-y-5">
            <p className={NOTE}>{c.signedIn(customerEmail)}</p>
            <a href={`/hesap${locale === 'en' ? '?lang=en' : ''}`} className={BUTTON_DARK}>
              {c.myCards}
            </a>
          </div>
        ) : (
          <AuthView locale={locale === 'en' ? 'en' : 'tr'} mode="login" next="/hesap" embedded />
        )}
      </div>
    </AuthSplit>
  );
}
