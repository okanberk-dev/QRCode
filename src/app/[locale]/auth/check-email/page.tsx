import type { Metadata } from 'next';
import CheckEmailClient from '@/components/auth/CheckEmailClient';
import { AuthLogo, AuthPhotoPanel, AuthSplit, AuthTitle } from '@/components/auth/auth-ui';
import { authPhoto } from '@/components/auth/auth-photo';
import { getSiteSettings } from '@/lib/site-settings';
import type { Locale } from '@/lib/translations';

type PageParams = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === 'tr' ? 'E-postanızı onaylayın' : 'Verify your e-mail',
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
        title={isTr ? 'Gelen kutunuza bakın' : 'Check your inbox'}
        lead={isTr ? 'Size bir onay e-postası gönderdik. Hesabınızı açmak için e-postadaki bağlantıya tıklayın; bağlantı 24 saat geçerlidir.' : 'We sent you a verification e-mail. Click the link in it to open your account; the link is valid for 24 hours.'}
      />
      <div className="mt-8"><CheckEmailClient locale={locale} /></div>
    </AuthSplit>
  );
}
