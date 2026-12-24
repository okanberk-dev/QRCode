import { redirect } from 'next/navigation';
import { getCustomerFromCookies, toCustomerDto } from '@/lib/customer-auth';
import HtmlLang from '../_components/HtmlLang';
import ProfileView from '../_components/ProfileView';
import { accountLocale, accountMetadata, one, type AccountSearchParams } from '../_components/sign-in-page';

export const dynamic = 'force-dynamic';

export const generateMetadata = accountMetadata('Hesabım', 'My account');

export default async function ProfilePage({ searchParams }: { searchParams: AccountSearchParams }) {
  const account = await getCustomerFromCookies();
  if (!account) redirect('/hesap/giris?next=/hesap/profil');
  const locale = await accountLocale(one((await searchParams).lang), account);
  return (
    <>
      <HtmlLang locale={locale} />
      <ProfileView locale={locale} account={toCustomerDto(account)} />
    </>
  );
}
