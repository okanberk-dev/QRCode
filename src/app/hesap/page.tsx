import { redirect } from 'next/navigation';
import { listCustomerCards, safeNextPath } from '@/lib/customer-account';
import { getCustomerFromCookies, toCustomerDto } from '@/lib/customer-auth';
import HtmlLang from './_components/HtmlLang';
import PhoneWallet from './_components/PhoneWallet';
import SignedInWallet from './_components/SignedInWallet';
import { accountLocale, accountMetadata, one, renderSignIn, type AccountSearchParams } from './_components/sign-in-page';
import { ACCOUNT_COPY, type AccountNotice } from './account-copy';

// The customer's wallet (CLAUDE.md §61). Signed out: the cards this phone
// knows, or the sign-in form.
export const dynamic = 'force-dynamic';

export const generateMetadata = accountMetadata('Kartlarım', 'My cards');

export default async function WalletPage({ searchParams }: { searchParams: AccountSearchParams }) {
  const sp = await searchParams;
  const account = await getCustomerFromCookies();
  const next = safeNextPath(one(sp.next));
  const locale = await accountLocale(one(sp.lang), account);
  const c = ACCOUNT_COPY[locale];
  const verified = one(sp.verified);

  const notice: AccountNotice | null =
    one(sp.deleted) === '1'
      ? { tone: 'good', text: c.deleted }
      : verified === '1'
        ? { tone: 'good', text: c.verifiedOk }
        : verified === '0'
          ? { tone: 'bad', text: c.verifiedFail }
          : null;

  if (account) {
    if (next !== '/hesap') redirect(next);
    return (
      <>
        <HtmlLang locale={locale} />
        <SignedInWallet
          locale={locale}
          account={toCustomerDto(account)}
          cards={await listCustomerCards(account.id)}
          now={new Date().toISOString()}
          notice={notice}
          adopt={one(sp.ekle) === '1'}
        />
      </>
    );
  }

  // Somebody on the way to one card came to sign in, not to look at a wallet.
  if (next !== '/hesap' || one(sp.mode) === 'kayit') return renderSignIn(searchParams, 'login');
  return (
    <>
      <HtmlLang locale={locale} />
      <PhoneWallet locale={locale} notice={notice} />
    </>
  );
}
