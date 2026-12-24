import { accountMetadata, renderSignIn, type AccountSearchParams } from '../_components/sign-in-page';

export const dynamic = 'force-dynamic';

export const generateMetadata = accountMetadata('Giriş yap', 'Sign in');

export default function AccountLoginPage({ searchParams }: { searchParams: AccountSearchParams }) {
  return renderSignIn(searchParams, 'login');
}
