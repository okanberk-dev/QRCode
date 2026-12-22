// Signed-out account pages (sign in, sign up, password; CLAUDE.md §61): the
// same split page as the business sign-in, with the legal texts and the
// language switch under the form. Server component.
import Link from 'next/link';
import BuazeLogo from '@/components/marketing/BuazeLogo';
import { AuthPhotoPanel, AuthSplit } from '@/components/auth/auth-ui';
import { customerAuthPhoto } from '@/components/auth/auth-photo';
import { ACCOUNT_COPY, accountLegalLinks, type AccountLocale } from '../account-copy';
import HtmlLang from './HtmlLang';

const FOOT_LINK =
  'inline-flex min-h-[44px] items-center rounded-sm underline decoration-transparent underline-offset-4 transition-colors hover:text-[#0A0A0A] hover:decoration-[#C6F24E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]';

export default function AccountAuthShell({ locale, children }: { locale: AccountLocale; children: React.ReactNode }) {
  const c = ACCOUNT_COPY[locale];
  const legal = accountLegalLinks(locale);
  const logo = (
    <Link
      key="logo"
      href="/hesap"
      className="inline-flex min-h-[44px] items-center gap-2.5 self-start rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] focus-visible:ring-offset-4"
    >
      <BuazeLogo size={32} />
      <span className="text-[20px] font-semibold tracking-[-0.01em] text-[#0A0A0A]">{c.brand}</span>
    </Link>
  );
  return (
    <AuthSplit logo={logo} aside={<AuthPhotoPanel key="photo" photo={customerAuthPhoto(locale)} />}>
      <HtmlLang locale={locale} />
      {children}
      <nav aria-label={c.legal} className="mt-10 flex flex-wrap gap-x-6 border-t border-[#E4E4E0] pt-3 text-[15px] text-[#6B6B6B]">
        <a href={legal.terms} className={FOOT_LINK}>
          {c.terms}
        </a>
        <a href={legal.privacy} className={FOOT_LINK}>
          {c.privacy}
        </a>
        <a href={locale === 'tr' ? '/hesap?lang=en' : '/hesap?lang=tr'} hrefLang={locale === 'tr' ? 'en' : 'tr'} className={FOOT_LINK}>
          {locale === 'tr' ? 'English' : 'Türkçe'}
        </a>
      </nav>
    </AuthSplit>
  );
}
