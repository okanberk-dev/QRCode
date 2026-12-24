// Signed-out pages of the customer account with one job: sign in, sign up,
// a new password. One narrow column, no hooks.
import type { ReactNode } from 'react';
import type { AccountLocale } from '../account-copy';
import HtmlLang from './HtmlLang';
import { AccountBrand, AccountFoot } from './chrome';

export default function AuthFrame({ locale, query, children }: { locale: AccountLocale; query?: string | null; children: ReactNode }) {
  return (
    <div className="cp-page">
      <HtmlLang locale={locale} />
      <header className="cp-column cp-head">
        <AccountBrand locale={locale} />
      </header>
      <main id="main-content" className="cp-column cp-main pt-[5dvh]">
        {children}
      </main>
      <div className="cp-column pb-6">
        <AccountFoot locale={locale} query={query} />
      </div>
    </div>
  );
}
