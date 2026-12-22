import Link from 'next/link';
import FaqList from '../commercial/FaqList';
import { SUPPORT_EMAIL, SUPPORT_HOURS } from '@/lib/company-constants';
import { HOME_FAQ } from './home-faq';

/**
 * Homepage FAQ — HOME_FAQ feeds this list and the FAQPage JSON-LD in
 * src/app/[locale]/page.tsx. Native <details>: every answer is in the server
 * HTML and works without JavaScript.
 */
const COPY = {
  tr: {
    title: 'Sık sorulan sorular',
    all: 'Tüm soruları görün',
    contact: 'Aradığınız yanıt yoksa yazın:',
  },
  en: {
    title: 'Frequently asked questions',
    all: 'See all questions',
    contact: 'Can’t find your answer? Write to us:',
  },
} as const;

export default function HomeFaq({ locale }: { locale: 'tr' | 'en' }) {
  const copy = COPY[locale];
  return (
    <section id="faq" className="rt-section" aria-labelledby="faq-title">
      <div className="rt-container">
        <div className="rt-faq">
          <div className="rt-faq__aside">
            <h2 id="faq-title" className="rt-t-h2">
              {copy.title}
            </h2>
            <Link className="rt-link-arrow" href={`/${locale}/faq`}>
              {copy.all}
            </Link>
            <p className="rt-t-sm rt-t-muted">
              {copy.contact}
              <br />
              <a className="rt-link" href={`mailto:${SUPPORT_EMAIL}`}>
                {SUPPORT_EMAIL}
              </a>
              <br />
              {SUPPORT_HOURS[locale]}
            </p>
          </div>
          <FaqList items={HOME_FAQ[locale]} idPrefix="soru" />
        </div>
      </div>
    </section>
  );
}
