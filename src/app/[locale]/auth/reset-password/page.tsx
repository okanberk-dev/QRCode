import type { Metadata } from 'next';
import { Suspense } from 'react';
import ResetPasswordForm from '@/components/auth/ResetPasswordForm';
import { AuthLogo, AuthPhotoPanel, AuthSplit, AuthTitle } from '@/components/auth/auth-ui';
import { authPhoto } from '@/components/auth/auth-photo';
import { getSiteSettings } from '@/lib/site-settings';
import type { Locale } from '@/lib/translations';

type PageParams = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === 'tr' ? 'Yeni şifre belirleyin' : 'Set a new password',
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
        title={isTr ? 'Yeni şifre belirleyin' : 'Set a new password'}
        lead={isTr ? 'E-postanıza gelen 6 haneli kodu ve yeni şifrenizi yazın.' : 'Enter the 6-digit code from your e-mail and your new password.'}
      />
      <div className="mt-8">
        <Suspense fallback={<div className="min-h-[420px]" />}>
          <ResetPasswordForm locale={locale} />
        </Suspense>
      </div>
    </AuthSplit>
  );
}
