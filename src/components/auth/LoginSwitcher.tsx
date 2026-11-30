'use client';

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Store, WalletCards } from 'lucide-react';
import LoginForm from './LoginForm';
import AuthView from '@/app/hesap/_components/AuthView';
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
    customerLead: 'Katıldığınız işletmelerin sadakat kartları, damgalarınız ve ödülleriniz tek yerde. Hesap ücretsizdir.',
    signedIn: (email: string) => `Müşteri hesabınızla giriş yaptınız (${email}).`,
    myCards: 'Kartlarıma git',
  },
  en: {
    title: 'Sign in',
    choose: 'Account type',
    business: 'Business',
    customer: 'Customer',
    businessLead: 'Open your panel: reviews, QR codes, menu and reports.',
    customerLead: 'The loyalty cards, stamps and rewards of every business you joined, in one place. The account is free.',
    signedIn: (email: string) => `You are signed in to your customer account (${email}).`,
    myCards: 'Go to my cards',
  },
} as const;

/**
 * The sign-in page body: an "İşletme / Müşteri" switch above the form, the
 * business form (panel, /api/auth/*) or the customer form (Buaze customer
 * account, /api/customer/auth/*; CLAUDE.md §61), and a hero on the right that
 * follows the choice. The choice is kept in the URL (`?hesap=musteri`), so a
 * link can open the customer side directly and a refresh keeps it.
 */
export default function LoginSwitcher({
  locale,
  t,
  initial,
  customerEmail,
  logo,
  footer,
  heroes,
}: {
  locale: Locale;
  t: LoginCopy;
  initial: LoginAudience;
  /** Set when a customer session already exists on this device. */
  customerEmail: string | null;
  logo: ReactNode;
  footer: ReactNode;
  heroes: Record<LoginAudience, ReactNode>;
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

  const options: { key: LoginAudience; label: string; Icon: typeof Store }[] = [
    { key: 'business', label: c.business, Icon: Store },
    { key: 'customer', label: c.customer, Icon: WalletCards },
  ];

  return (
    <div className="min-h-[100dvh] bg-white font-sans lg:grid lg:grid-cols-2">
      <div className="flex min-h-[100dvh] flex-col justify-between bg-white px-6 py-10 sm:px-10 sm:py-12 lg:px-16 lg:py-12">
        {logo}

        <div className="mx-auto w-full max-w-[420px] py-10">
          <h1
            className="text-[34px] font-medium leading-[1.04] tracking-[-0.03em] text-[#0A0A0A] sm:text-[44px]"
            style={{ fontFamily: 'var(--font-heading)' }}
          >
            {c.title}
          </h1>

          <div
            role="tablist"
            aria-label={c.choose}
            onKeyDown={onKeyDown}
            className="mt-6 grid grid-cols-2 gap-1 rounded-full bg-[#F2F2F2] p-1"
          >
            {options.map(({ key, label, Icon }) => {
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
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-full px-4 text-[14.5px] font-semibold transition-[background-color,color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2 motion-reduce:transition-none ${
                    selected
                      ? 'bg-white text-[#0A0A0A] shadow-[0_1px_2px_rgba(10,10,10,0.08),0_4px_12px_-4px_rgba(10,10,10,0.18)]'
                      : 'text-[#525252] hover:text-[#0A0A0A]'
                  }`}
                >
                  <Icon size={17} strokeWidth={2} aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </div>

          <p className="mt-4 text-[14.5px] leading-[1.55] text-[#525252]">
            {audience === 'business' ? c.businessLead : c.customerLead}
          </p>

          <div
            role="tabpanel"
            id={`${id}-panel-business`}
            aria-labelledby={`${id}-tab-business`}
            hidden={audience !== 'business'}
            className="mt-7"
          >
            {/* Same frame as the customer form: grey card with white fields on
                phones, grey fields on the white page from 640 px. */}
            <div className="rounded-[24px] bg-[#F6F6F6] p-5 sm:bg-transparent sm:p-0">
              <LoginForm locale={locale} t={t} onCustomerSignIn={() => choose('customer', true)} />
            </div>
          </div>

          <div
            role="tabpanel"
            id={`${id}-panel-customer`}
            aria-labelledby={`${id}-tab-customer`}
            hidden={audience !== 'customer'}
            className="mt-7"
          >
            {customerEmail ? (
              <div className="rounded-[24px] bg-[#F6F6F6] p-5">
                <p className="text-[14.5px] leading-[1.55] text-[#0A0A0A]">{c.signedIn(customerEmail)}</p>
                <a
                  href={`/hesap${locale === 'en' ? '?lang=en' : ''}`}
                  className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#0A0A0A] px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#1A1A1A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-2"
                >
                  {c.myCards}
                </a>
              </div>
            ) : (
              <AuthView locale={locale === 'en' ? 'en' : 'tr'} mode="login" next="/hesap" embedded />
            )}
          </div>
        </div>

        {footer}
      </div>

      <div className="relative hidden overflow-hidden bg-[#0A0A0A] text-white lg:flex">
        <div key={audience} className="flex w-full px-12 py-12 xl:px-14">
          {heroes[audience]}
        </div>
      </div>
    </div>
  );
}
