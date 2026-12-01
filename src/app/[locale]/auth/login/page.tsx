import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getTranslations, type Locale } from '@/lib/translations';
import { verifyUserTokenForLayout } from '@/lib/auth';
import { getCustomerFromCookies } from '@/lib/customer-auth';
import { getSiteSettings } from '@/lib/site-settings';
import { nextFromSearchParams } from '@/lib/safe-next';
import BuazeLogo from '@/components/marketing/BuazeLogo';
import LoginSwitcher, { type LoginAudience } from '@/components/auth/LoginSwitcher';
import { ProductScene } from '@/components/product-scenes/ProductScene';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === 'tr' ? 'Giriş Yap' : 'Log In',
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

/** Right-hand hero, one per audience: what the account is for, plus a live sample screen. */
function Hero({
  eyebrow,
  title,
  body,
  scene,
}: {
  eyebrow: string;
  title: string;
  body: string;
  scene: React.ReactNode;
}) {
  // One wrapper element: a fragment would reach the client switcher as an
  // unkeyed array (React key warning).
  return (
    <div className="flex h-full w-full flex-col justify-between gap-10">
      <div className="pointer-events-none absolute right-0 top-0 h-[500px] w-[500px] -translate-y-1/2 translate-x-1/2 rounded-full bg-[#C6F24E]/10 blur-[120px]" />
      <div className="relative z-10 inline-flex items-center gap-2 self-start rounded-full border border-[#C6F24E]/30 bg-[#C6F24E]/15 px-3 py-1.5">
        <span className="pulse-heartbeat h-1.5 w-1.5 rounded-full bg-[#C6F24E]" />
        <span className="pulse-eyebrow text-[#C6F24E]">{eyebrow}</span>
      </div>
      <div className="relative z-10 max-w-[520px]">
        <p
          className="text-[38px] font-medium leading-[1.02] tracking-[-0.03em] text-white xl:text-[46px]"
          style={{ fontFamily: 'var(--font-heading)' }}
        >
          {title}
        </p>
        <p className="mt-5 max-w-[440px] text-[15px] leading-[1.6] text-white/70">{body}</p>
      </div>
      <div className="relative z-10 w-full max-w-[480px]">{scene}</div>
    </div>
  );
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
  const isTr = locale === 'tr';

  const logo = (
    <Link key="logo" href={`/${locale}`} className="group inline-flex items-center gap-2 self-start">
      <BuazeLogo size={32} imageUrl={logoUrl} />
      <span
        className="text-[20px] font-medium tracking-[-0.03em] text-[#0A0A0A]"
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        buaze<span className="text-[#C6F24E]">.</span>
      </span>
    </Link>
  );

  // Elements handed to the client switcher carry keys (React warns otherwise).
  const footer = <p key="footer" className="pulse-eyebrow text-[#A3A3A3]">© {new Date().getFullYear()} BUAZE</p>;

  const heroes = {
    business: (
      <Hero
        key="business"
        eyebrow={isTr ? 'İŞLETME PANELİ' : 'BUSINESS PANEL'}
        title={isTr ? 'Yorumlar, uyarılar ve yanıt taslakları tek panelde.' : 'Reviews, alerts and reply drafts in one panel.'}
        body={
          isTr
            ? 'Müşteriniz QR kodu okutup puan verir; düşük puanlar e-postayla bildirilir. Pulse AI taslakları siz onaylamadan gönderilmez.'
            : 'Customers scan the QR code and rate you; low ratings arrive by e-mail. Pulse AI drafts are never sent without your approval.'
        }
        scene={<ProductScene figure="qr-flow" lang={locale} />}
      />
    ),
    customer: (
      <Hero
        key="customer"
        eyebrow={isTr ? 'BUAZE MÜŞTERİ HESABI' : 'BUAZE CUSTOMER ACCOUNT'}
        title={isTr ? 'Sadakat kartlarınız tek yerde.' : 'All your loyalty cards in one place.'}
        body={
          isTr
            ? 'Kartınızı kasada okutun; damga telefonunuzdaki karta anında düşer. Uygulama indirmeniz gerekmez.'
            : 'Show your card at the till; the stamp lands on the card on your phone at once. No app to install.'
        }
        scene={<ProductScene figure="loyalty-card" lang={locale} />}
      />
    ),
  };

  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] bg-white px-6 py-10 sm:px-10 lg:px-16">
          {logo}
        </div>
      }
    >
      <LoginSwitcher
        locale={locale}
        t={t}
        initial={initialAudience(sp.hesap ?? sp.type)}
        customerEmail={customer?.email ?? null}
        logo={logo}
        footer={footer}
        heroes={heroes}
      />
    </Suspense>
  );
}
