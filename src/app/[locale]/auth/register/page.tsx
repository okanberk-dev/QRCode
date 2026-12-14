import type { Metadata } from 'next';
import { getTranslations } from '@/lib/translations';
import type { Locale } from '@/lib/translations';
import RegisterForm from '@/components/auth/RegisterForm';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifyUserTokenForLayout } from '@/lib/auth';
import { getSiteSettings } from '@/lib/site-settings';
import { TRIAL_FACTS } from '@/lib/company-constants';
import { nextFromSearchParams } from '@/lib/safe-next';

import BuazeLogo from '@/components/marketing/BuazeLogo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === 'tr' ? 'Ücretsiz Kayıt Ol' : 'Sign Up for Free',
    description: locale === 'tr'
      ? '14 gün boyunca Buaze\'yi ücretsiz deneyin. Kredi kartı gerekmez, anında başlayın.'
      : 'Try Buaze free for 14 days. No credit card required, start instantly.',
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
        'Pulse AI, AI analitik, dijital menü, anketler ve sadakat kartı 14 gün boyunca açık',
        ...TRIAL_FACTS.tr.slice(1),
        'Deneme bitince ücretsiz Genel pakette devam edersiniz; modülleri tek tek eklersiniz',
      ]
    : [
        'Pulse AI, AI analytics, the digital menu, surveys and the loyalty card are on for 14 days',
        ...TRIAL_FACTS.en.slice(1),
        'After the trial you continue on the free General plan and add modules one by one',
      ];

  return (
    <div className="min-h-screen bg-white font-sans lg:grid lg:grid-cols-2">
      {/* LEFT — Lime hero */}
      <div className="relative flex flex-col justify-between bg-[#C6F24E] px-6 py-8 sm:px-10 sm:py-12 lg:min-h-screen lg:px-14 lg:py-12">
        <Link href={`/${locale}`} className="inline-flex items-center gap-2 self-start group">
          <BuazeLogo size={32} variant="on-lime" imageUrl={logoUrl} />
          <span
            className="text-[20px] font-medium tracking-[-0.03em] text-[#0A0A0A]"
            style={{ fontFamily: 'var(--font-heading)' }}
          >
            buaze<span>.</span>
          </span>
        </Link>

        <div className="py-6 lg:py-8">
          {invited ? null : (
            <span className="pulse-eyebrow text-[#0A0A0A] inline-block">
              {isTr ? '14 GÜN ÜCRETSİZ' : '14 DAYS FREE'}
            </span>
          )}
          <h2
            className="mt-4 text-[32px] sm:text-[52px] lg:text-[64px] font-medium leading-[0.98] tracking-[-0.035em] text-[#0A0A0A]"
            style={{ fontFamily: 'var(--font-heading)' }}
          >
            {isTr ? (
              <>Nabzınızı<br className="hidden sm:inline" /> duymaya<br className="hidden sm:inline" /> başlayın</>
            ) : (
              <>Start listening<br className="hidden sm:inline" /> to your<br className="hidden sm:inline" /> pulse</>
            )}
          </h2>

          {invited ? null : (
            <>
              <p className="mt-6 text-[13px] font-semibold text-[#0A0A0A]">
                {isTr ? 'Denemede neler var' : 'What the trial includes'}
              </p>
              <ul className="mt-3 space-y-2.5">
                {included.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5 text-[14px] font-medium leading-[1.45] text-[#0A0A0A]">
                    <span className="mt-[1px] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[#0A0A0A] text-[#C6F24E]">
                      <Check size={11} strokeWidth={3} />
                    </span>
                    {feat}
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-[13px] text-[#0A0A0A]/75">
                {isTr ? 'Paketleri ve modül fiyatlarını ' : 'See the plans and module prices on the '}
                <Link href={`/${locale}/pricing`} className="font-semibold text-[#0A0A0A] underline underline-offset-2">
                  {isTr ? 'fiyatlandırma sayfasında' : 'pricing page'}
                </Link>
                {isTr ? ' görebilirsiniz.' : '.'}
              </p>
            </>
          )}
        </div>

        <p className="hidden pulse-eyebrow text-[#0A0A0A]/70 lg:block">© {new Date().getFullYear()} BUAZE</p>
      </div>

      {/* RIGHT — Form */}
      <div className="flex flex-col justify-center bg-white px-6 py-10 sm:px-10 sm:py-12 lg:px-16 lg:py-12">
        <div className="mx-auto w-full max-w-[400px]">
          <h1
            className="text-[36px] sm:text-[38px] font-medium leading-[1] tracking-[-0.03em] text-[#0A0A0A]"
            style={{ fontFamily: 'var(--font-heading)' }}
          >
            {invited
              ? isTr ? 'Hesap oluşturun' : 'Create your account'
              : isTr ? 'Ücretsiz hesap oluşturun' : 'Create your free account'}
          </h1>
          <p className="mt-2.5 text-[14px] text-[#737373]">
            {invited
              ? isTr
                ? 'Davet edildiğiniz ekibe katılmak için hesabınızı oluşturun.'
                : 'Create your account to join the team that invited you.'
              : isTr
                ? 'Hesabınızı oluşturun, işletmenizi ekleyin ve ilk QR kodunuzu indirin. İşletme bilgilerini bir sonraki adımda sorarız.'
                : 'Create your account, add your business and download your first QR code. We ask for your business details in the next step.'}
          </p>

          <div className="mt-7">
            <RegisterForm locale={locale} t={t} />
          </div>
        </div>
      </div>
    </div>
  );
}
