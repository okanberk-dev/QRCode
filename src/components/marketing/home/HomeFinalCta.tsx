import Image from 'next/image';
import Link from 'next/link';
import { RtCapture } from '../ritim/interactive';
import { Scribble } from '../ritim/icons';
import { SITE_VIDEOS, img } from '../ritim/media';
import { TRIAL_FACTS } from '@/lib/company-constants';
import { getHomeStartPrice } from './home-start-price';

/**
 * Closing band. Two CTAs only; the facts are TRIAL_FACTS (14-day trial, no
 * card at sign-up, no automatic charge). Under them, one line with the
 * cheapest plan's price read from the active plans (and, when a plan can add
 * modules, that modules can be added), linking to /pricing; the line is left
 * out when the plans cannot be read. No module prices are printed here.
 */

const COPY = {
  tr: {
    title: 'QR kodla geri bildirim toplamaya bugün başlayın',
    facts: [...TRIAL_FACTS.tr],
    primary: 'Ücretsiz deneyin',
    secondary: 'Fiyatları inceleyin',
    startsAt: (price: string) => `Paketler işletme başına ${price}/ay'dan başlar.`,
    addons: 'Paketinizde olmayan modülleri ayrıca ekleyebilirsiniz.',
    plansLink: 'Paketleri inceleyin',
  },
  en: {
    title: 'Start collecting feedback with QR codes today',
    facts: [...TRIAL_FACTS.en],
    primary: 'Start free trial',
    secondary: 'See pricing',
    startsAt: (price: string) => `Plans start at ${price}/month per business.`,
    addons: 'Modules your plan does not include can be added separately.',
    plansLink: 'See the plans',
  },
} as const;

export default async function HomeFinalCta({ locale }: { locale: 'tr' | 'en' }) {
  const copy = COPY[locale];
  const tr = locale === 'tr';
  const start = await getHomeStartPrice(locale);
  return (
    <section className="rt-closing" aria-labelledby="final-cta-title">
      {SITE_VIDEOS.closing ? (
        <video autoPlay muted loop playsInline poster={img('restoran-aksam')} aria-hidden="true" className="rt-img-fill" style={{ zIndex: -2 }}>
          <source src={SITE_VIDEOS.closing} type="video/mp4" />
        </video>
      ) : (
        <Image src={img('restoran-aksam')} alt="" fill sizes="(max-width: 1320px) 100vw, 1320px" />
      )}
      <div className="rt-closing__inner">
        <h2 id="final-cta-title" className="rt-t-display">
          {tr ? 'Hadi ' : "Let's get "}
          <Scribble>{tr ? 'başlayalım' : 'started'}</Scribble>
        </h2>
        <p className="rt-t-lead" style={{ color: '#fff' }}>
          {copy.title}
        </p>
        <ul className="rt-checklist rt-checklist--white">
          {copy.facts.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
        <RtCapture
          locale={locale}
          button={copy.primary}
          placeholder={tr ? 'E-posta adresiniz*' : 'Your e-mail*'}
          label={tr ? 'E-posta adresi' : 'E-mail address'}
        />
        <p className="rt-hero__note">
          {start ? (
            <>
              {copy.startsAt(start.price)} {start.addons ? `${copy.addons} ` : ''}
              <Link href={`/${locale}/pricing`}>{copy.plansLink}</Link>
            </>
          ) : (
            <Link href={`/${locale}/pricing`}>{copy.secondary}</Link>
          )}
        </p>
      </div>
    </section>
  );
}
