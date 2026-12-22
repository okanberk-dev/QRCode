import Link from 'next/link';
import { RtCapture } from '../ritim/interactive';
import { ClosingPanel } from '../ritim/blocks';
import { TRIAL_FACTS } from '@/lib/company-constants';
import { getHomeStartPrice } from './home-start-price';

/**
 * Closing panel: one action (e-mail → sign-up). The facts are TRIAL_FACTS
 * (14-day trial, no card at sign-up, no automatic charge). The small line
 * says what the account costs afterwards: when the cheapest plan is free
 * (Genel) it says so; otherwise it prints that plan's price. Left out when
 * the plans cannot be read.
 */

const COPY = {
  tr: {
    title: 'İlk kartınızı bugün masaya koyun',
    lead: 'Hesabınızı açın, işletmenizi ekleyin, QR kartınızı yazdırın.',
    button: 'Ücretsiz deneyin',
    placeholder: 'E-posta adresiniz',
    label: 'E-posta adresi',
    free: 'Deneme bitince ücretsiz Genel pakette devam edersiniz; modülleri isterseniz tek tek eklersiniz.',
    startsAt: (price: string) => `Paketler işletme başına aylık ${price} ile başlar.`,
    link: 'Fiyatları görün',
  },
  en: {
    title: 'Put your first card on the table today',
    lead: 'Open an account, add your business, print your QR card.',
    button: 'Start free trial',
    placeholder: 'Your e-mail',
    label: 'E-mail address',
    free: 'After the trial you continue on the free General plan; add modules one by one if you want them.',
    startsAt: (price: string) => `Plans start at ${price} per business per month.`,
    link: 'See pricing',
  },
} as const;

export default async function HomeFinalCta({ locale }: { locale: 'tr' | 'en' }) {
  const copy = COPY[locale];
  const start = await getHomeStartPrice(locale);
  return (
    <ClosingPanel id="final-cta-title" locale={locale} title={copy.title} lead={copy.lead} facts={TRIAL_FACTS[locale]}>
      <RtCapture locale={locale} button={copy.button} placeholder={copy.placeholder} label={copy.label} />
      <p className="rt-hero__note">
        {start ? `${start.free ? copy.free : copy.startsAt(start.price)} ` : null}
        <Link href={`/${locale}/pricing`}>{copy.link}</Link>
      </p>
    </ClosingPanel>
  );
}
