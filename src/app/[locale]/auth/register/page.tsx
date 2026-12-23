import type { Metadata } from 'next';
import { getTranslations } from '@/lib/translations';
import type { Locale } from '@/lib/translations';
import RegisterForm from '@/components/auth/RegisterForm';
import Image from 'next/image';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifyUserTokenForLayout } from '@/lib/auth';
import { getSiteSettings } from '@/lib/site-settings';
import { TRIAL_FACTS } from '@/lib/company-constants';
import { nextFromSearchParams } from '@/lib/safe-next';
import { AuthLogo, AuthPhotoPanel, AuthSplit, AuthTitle, TEXT_LINK } from '@/components/auth/auth-ui';
import { siteImage } from '@/components/marketing/ritim/media';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === 'tr' ? '14 gün ücretsiz deneyin' : 'Start a 14-day free trial',
    description: locale === 'tr'
      ? 'Buaze hesabınızı açın ve 14 gün boyunca ücretsiz deneyin. Kredi kartı gerekmez, otomatik çekim yapılmaz.'
      : 'Create your Buaze account and try it free for 14 days. No credit card and no automatic charge.',
    robots: { index: false, follow: false },
  };
}

export default async function RegisterPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  // `?next=` / `?redirect=` (same-origin only): where a signed-in visitor goes,
  // and where RegisterForm continues after sign-up (e.g. a plan's checkout).
  const sp = await searchParams;
  const next = nextFromSearchParams(sp);
  // A team invite (?inviteToken=) joins the owner's workspace: no own trial
  // (CLAUDE.md §15.2, `User.plan = 'team'`), so the trial list is not shown.
  const invited = typeof sp.inviteToken === 'string' && sp.inviteToken.length > 0;

  // Auth check: Redirect to dashboard (or the deep link) if already logged in.
  // §38.189 hotfix — see login/page.tsx; same redirect-loop guard.
  const cookieStore = await cookies();
  const token = cookieStore.get('user_token')?.value;
  if (token) {
    const payload = await verifyUserTokenForLayout(token);
    if (payload && typeof payload.userId === 'string') {
      redirect(next ?? `/${locale}/dashboard`);
    }
  }

  const t = getTranslations(locale);
  const { logoUrl } = await getSiteSettings();
  const isTr = locale === 'tr';

  // What the 14-day trial includes (CLAUDE.md §15.2, §51): TRIAL_FACTS for
  // the card / charge facts, then the modules that are on during the trial and
  // what happens to a single-business account afterwards (src/lib/free-tier.ts).
  // Google review replies are not listed: they depend on Google's access approval.
  const included = isTr
    ? [
        'Pulse AI, AI analitik, dijital menü, anketler, sadakat kartı ve mesai takibi 14 gün boyunca açık',
        ...TRIAL_FACTS.tr.slice(1),
        'Deneme bitince ücretsiz Genel pakette devam edersiniz; modülleri tek tek eklersiniz',
      ]
    : [
        'Pulse AI, AI analytics, the digital menu, surveys, the loyalty card and staff hours are on for 14 days',
        ...TRIAL_FACTS.en.slice(1),
        'After the trial you continue on the free General plan and add modules one by one',
      ];

  const lang = isTr ? 'tr' : 'en';
  const kit = siteImage('qr-seti', lang);
  const cafe = siteImage('masa-karti-kafe-dikey', lang);

  const includedList = (
    <>
      <h2 className="text-[24px] font-medium leading-[1.25] tracking-[-0.02em]">
        {isTr ? 'Denemede neler var' : 'What the trial includes'}
      </h2>
      <ul className="mt-4 divide-y divide-[#DCDCD8] border-t border-[#0A0A0A]">
        {included.map((line) => (
          <li key={line} className="py-3 text-[16px] leading-[1.55] text-[#404040]">
            {line}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[16px]">
        <Link href={`/${locale}/pricing`} className={TEXT_LINK}>
          {isTr ? 'Paket ve modül fiyatlarını görün' : 'See plan and module prices'}
        </Link>
      </p>
    </>
  );

  // An invited team member joins an existing workspace: no trial of their
  // own, so the page shows only the picture.
  const aside = invited ? (
    <AuthPhotoPanel
      photo={{
        src: cafe.src,
        alt: cafe.alt,
        title: isTr ? 'Ekibinizin çalışma alanına katılın' : 'Join your team’s workspace',
        text: isTr
          ? 'Hesabınızı oluşturduğunuzda davet edildiğiniz işletmenin paneli açılır.'
          : 'Once your account is ready, the panel of the business that invited you opens.',
      }}
    />
  ) : (
    <div className="flex h-full flex-col overflow-hidden rounded-[36px] bg-[#F5F5F3]">
      <div className="relative min-h-[220px] flex-1">
        <Image src={kit.src} alt={kit.alt} fill priority sizes="(max-width: 1023px) 1px, 50vw" className="object-cover" />
      </div>
      <div className="p-10 xl:p-14">{includedList}</div>
    </div>
  );

  return (
    <AuthSplit logo={<AuthLogo locale={locale} logoUrl={logoUrl} />} aside={aside}>
      <AuthTitle
        title={invited ? (isTr ? 'Hesap oluşturun' : 'Create your account') : isTr ? 'Ücretsiz hesap oluşturun' : 'Create your free account'}
        lead={
          invited
            ? isTr
              ? 'Davet edildiğiniz ekibe katılmak için hesabınızı oluşturun.'
              : 'Create your account to join the team that invited you.'
            : isTr
              ? 'Sonraki adımda işletmenizi ekler, ilk QR kodunuzu indirirsiniz.'
              : 'Next you add your business and download your first QR code.'
        }
      />
      <div className="mt-8">
        <RegisterForm locale={locale} t={t} />
      </div>
      {invited ? null : <section className="mt-12 lg:hidden">{includedList}</section>}
    </AuthSplit>
  );
}
