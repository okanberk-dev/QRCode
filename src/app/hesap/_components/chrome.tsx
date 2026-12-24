// Head and foot of the /hesap pages. No hooks.
import BuazeLogo from '@/components/marketing/BuazeLogo';
import { ACCOUNT_COPY, accountLegalLinks, type AccountLocale } from '../account-copy';

/** `title`: the heading of the page stands here instead of our name. */
export function AccountBrand({ locale, title }: { locale: AccountLocale; title?: string }) {
  const link = (
    <a href={locale === 'en' ? '/hesap?lang=en' : '/hesap'} className="inline-flex min-h-[44px] items-center gap-2.5 text-[17px] font-semibold tracking-[-0.02em]">
      <BuazeLogo size={26} />
      {title ?? ACCOUNT_COPY[locale].brand}
    </a>
  );
  return title ? <h1>{link}</h1> : link;
}

/**
 * Legal texts and, for somebody without an account, the other language.
 * `query`: what the address has to keep when the language changes; null
 * leaves the language out.
 */
export function AccountFoot({ locale, query = '' }: { locale: AccountLocale; query?: string | null }) {
  const c = ACCOUNT_COPY[locale];
  const legal = accountLegalLinks(locale);
  const other = locale === 'tr' ? 'en' : 'tr';
  return (
    <footer>
      <nav aria-label={c.legal} className="flex flex-wrap gap-x-5 px-1">
        <a href={legal.terms} className="cp-link">
          {c.terms}
        </a>
        <a href={legal.privacy} className="cp-link">
          {c.privacy}
        </a>
        {query !== null && (
          <a href={`?lang=${other}${query}`} hrefLang={other} lang={other} className="cp-link">
            {other === 'en' ? 'English' : 'Türkçe'}
          </a>
        )}
      </nav>
    </footer>
  );
}
