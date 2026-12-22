import type { Metadata } from 'next';
import VerifyEmailClient from '@/components/auth/VerifyEmailClient';
import { AuthLogo, AuthPhotoPanel, AuthSplit, AuthTitle } from '@/components/auth/auth-ui';
import { authPhoto } from '@/components/auth/auth-photo';
import { getSiteSettings } from '@/lib/site-settings';
import type { Locale } from '@/lib/translations';

type PageParams = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === 'tr' ? 'E-posta onayı' : 'E-mail verification',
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
        title={isTr ? 'E-postanızı onaylıyoruz' : 'Verifying your e-mail'}
        lead={isTr ? 'Bu birkaç saniye sürer.' : 'This takes a few seconds.'}
      />
      <div className="mt-8"><VerifyEmailClient locale={locale} /></div>
    </AuthSplit>
  );
}
