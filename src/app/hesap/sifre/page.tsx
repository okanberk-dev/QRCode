import AuthFrame from '../_components/AuthFrame';
import PasswordView from '../_components/PasswordView';
import { accountLocale, accountMetadata, one, type AccountSearchParams } from '../_components/sign-in-page';

// Forgot password (no token) and set a new one from the e-mail link (CLAUDE.md §61).
export const dynamic = 'force-dynamic';

export const generateMetadata = accountMetadata('Şifre', 'Password');

export default async function AccountPasswordPage({ searchParams }: { searchParams: AccountSearchParams }) {
  const sp = await searchParams;
  const token = one(sp.token);
  const locale = await accountLocale(one(sp.lang), null);
  return (
    <AuthFrame locale={locale} query={token ? null : ''}>
      <PasswordView locale={locale} token={token && token.length < 2000 ? token : null} />
    </AuthFrame>
  );
}
