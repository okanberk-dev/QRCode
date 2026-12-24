// Shared server parts of the /hesap pages (CLAUDE.md §61).
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { pickPublicLocale } from '@/lib/public-locale';
import { getCustomerFromCookies, type CustomerSessionAccount } from '@/lib/customer-auth';
import { safeNextPath } from '@/lib/customer-account';
import { loadPublicLoyaltyProgram } from '@/lib/loyalty-server';
import type { AccountLocale } from '../account-copy';
import AuthFrame from './AuthFrame';
import AuthView from './AuthView';

export type AccountSearchParams = Promise<Record<string, string | string[] | undefined>>;

export function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** `?lang=` wins, then the account's own language, then the browser's. */
export async function accountLocale(lang: string | undefined, account: CustomerSessionAccount | null): Promise<AccountLocale> {
  if (account && lang !== 'tr' && lang !== 'en') return account.locale === 'en' ? 'en' : 'tr';
  return pickPublicLocale(lang, (await headers()).get('accept-language'));
}

/** The title of the tab, in the reader's language. */
export function accountMetadata(tr: string, en: string) {
  return async ({ searchParams }: { searchParams: AccountSearchParams }): Promise<Metadata> => {
    const locale = await accountLocale(one((await searchParams).lang), await getCustomerFromCookies());
    return { title: locale === 'en' ? en : tr, robots: { index: false, follow: false } };
  };
}

/** Sign in or sign up. Somebody who already is goes on to `?next=`. */
export async function renderSignIn(searchParams: AccountSearchParams, mode: 'login' | 'register') {
  const sp = await searchParams;
  const next = safeNextPath(one(sp.next));
  if (await getCustomerFromCookies()) redirect(next);

  const locale = await accountLocale(one(sp.lang), null);
  const slug = /^\/l\/([a-z0-9-]{1,80})/.exec(next)?.[1];
  const business = slug && (await loadPublicLoyaltyProgram(slug))?.restaurant.name;
  const intro = business
    ? locale === 'tr'
      ? `${business} kartınız hesabınızda saklanacak.`
      : `Your ${business} card will be kept in your account.`
    : null;
  return (
    <AuthFrame locale={locale} query={next === '/hesap' ? '' : `&next=${encodeURIComponent(next)}`}>
      <AuthView locale={locale} mode={one(sp.mode) === 'kayit' ? 'register' : mode} next={next} intro={intro} />
    </AuthFrame>
  );
}
