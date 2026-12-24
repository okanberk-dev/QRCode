import { accountMetadata, renderSignIn, type AccountSearchParams } from '../_components/sign-in-page';

export const dynamic = 'force-dynamic';

export const generateMetadata = accountMetadata('Hesap oluştur', 'Create account');

export default function AccountRegisterPage({ searchParams }: { searchParams: AccountSearchParams }) {
  return renderSignIn(searchParams, 'register');
}
