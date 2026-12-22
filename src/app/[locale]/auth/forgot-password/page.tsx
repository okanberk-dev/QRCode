import type { Metadata } from 'next';
import ForgotPasswordForm from '@/components/auth/ForgotPasswordForm';
import { AuthLogo, AuthPhotoPanel, AuthSplit, AuthTitle } from '@/components/auth/auth-ui';
import { authPhoto } from '@/components/auth/auth-photo';
import { getSiteSettings } from '@/lib/site-settings';
import type { Locale } from '@/lib/translations';

type PageParams = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === 'tr' ? 'Şifremi unuttum' : 'Forgot password',
    robots: { index: false, follow: false },
  };
}

export const dynamic = 'force-dynamic';

export default async function Page({ params }: PageParams) {
  const { locale } = await params;
  const { logoUrl } = await getSiteSettings();
  const isTr = locale === 'tr';

  return (
    <AuthSplit logo={<AuthLogo locale={locale} logoUrl={logoUrl} />} aside={<AuthPhotoPanel photo={authPhoto(locale)} />}>
      <AuthTitle
        title={isTr ? 'Şifrenizi sıfırlayın' : 'Reset your password'}
        lead={isTr ? 'E-posta adresinizi yazın; size sıfırlama bağlantısı ve 6 haneli bir kod gönderelim.' : 'Enter your e-mail and we will send you a reset link with a 6-digit code.'}
      />
      <div className="mt-8"><ForgotPasswordForm locale={locale} /></div>
    </AuthSplit>
  );
}
