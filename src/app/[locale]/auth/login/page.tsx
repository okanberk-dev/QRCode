import type { Metadata } from 'next';
import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getTranslations, type Locale } from '@/lib/translations';
import { verifyUserTokenForLayout } from '@/lib/auth';
import { getCustomerFromCookies } from '@/lib/customer-auth';
import { getSiteSettings } from '@/lib/site-settings';
import { nextFromSearchParams } from '@/lib/safe-next';
import { AuthLogo, type AuthPhoto } from '@/components/auth/auth-ui';
import LoginSwitcher, { type LoginAudience } from '@/components/auth/LoginSwitcher';
import { siteImage } from '@/components/marketing/ritim/media';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === 'tr' ? 'Giriş yapın' : 'Sign in',
    description:
      locale === 'tr'
        ? 'İşletme paneline ya da sadakat kartlarınızın bulunduğu Buaze müşteri hesabına giriş yapın.'
        : 'Sign in to your business panel or to the Buaze customer account that keeps your loyalty cards.',
    robots: { index: false, follow: false },
  };
}

function initialAudience(value: string | string[] | undefined): LoginAudience {
  const v = Array.isArray(value) ? value[0] : value;
  return v === 'musteri' || v === 'customer' ? 'customer' : 'business';
}

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const sp = await searchParams;

  // Already signed in to the panel → straight to the deep link (`?next=` /
  // `?redirect=`, same-origin only) or the dashboard. Must match the
  // dashboard layout's `verifyUserTokenForLayout` (§38.189: a bare `verifyJwt`
  // here caused a redirect loop for revoked sessions).
  const cookieStore = await cookies();
  const token = cookieStore.get('user_token')?.value;
  if (token) {
    const payload = await verifyUserTokenForLayout(token);
    if (payload && typeof payload.userId === 'string') {
      redirect(nextFromSearchParams(sp) ?? `/${locale}/dashboard`);
    }
  }

  const customer = await getCustomerFromCookies().catch(() => null);
  const t = getTranslations(locale);
  const { logoUrl } = await getSiteSettings();
  const lang = locale === 'en' ? 'en' : 'tr';
  const isTr = lang === 'tr';

  // An element handed to the client switcher carries a key (React warns otherwise).
  const logo = <AuthLogo key="logo" locale={locale} logoUrl={logoUrl} />;

  const business = siteImage('masa-karti-kafe-dikey', lang);
  const customerPhoto = siteImage('sadakat-karti', lang);
  const photos: Record<LoginAudience, AuthPhoto> = {
    business: {
      src: business.src,
      alt: business.alt,
      title: isTr ? 'Yorumlar, uyarılar ve yanıt taslakları tek panelde' : 'Reviews, alerts and reply drafts in one panel',
      text: isTr
        ? 'Düşük puan geldiğinde e-postayla haber alırsınız. Pulse AI taslağı siz onaylamadan gönderilmez.'
        : 'You hear about a low rating by e-mail. A Pulse AI draft is never sent without your approval.',
    },
    customer: {
      src: customerPhoto.src,
      alt: customerPhoto.alt,
      title: isTr ? 'Sadakat kartlarınız tek yerde' : 'All your loyalty cards in one place',
      text: isTr
        ? 'Kartınızı kasada okutun, damganız telefonunuzdaki karta işlensin. Uygulama indirmeniz gerekmez.'
        : 'Show your card at the till and the stamp lands on the card on your phone. No app to install.',
    },
  };

  return (
    <Suspense fallback={<div className="min-h-dvh bg-white px-5 pt-5 sm:px-10 lg:px-14 lg:pt-8">{logo}</div>}>
      <LoginSwitcher
        locale={locale}
        t={t}
        initial={initialAudience(sp.hesap ?? sp.type)}
        customerEmail={customer?.email ?? null}
        logo={logo}
        photos={photos}
      />
    </Suspense>
  );
}
