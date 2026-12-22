import Link from 'next/link';
import { SUPPORT_EMAIL, SUPPORT_HOURS } from '@/lib/company-constants';
import type { Locale } from '@/lib/translations';

const COPY = {
  tr: {
    title: 'Aradığınızı bulamadınız mı?',
    before: 'Bize',
    after: 'adresinden yazın ya da iletişim formunu kullanın.',
    primary: 'İletişime geçin',
    secondary: 'Sık sorulan sorular',
  },
  en: {
    title: 'Didn’t find what you need?',
    before: 'Write to us at',
    after: 'or use the contact form.',
    primary: 'Contact us',
    secondary: 'Read the FAQ',
  },
} as const;

/**
 * Support note shared by every help page: the one public mailbox and the
 * published hours (CLAUDE.md §19.1.2, company-constants). No response-time
 * claims beyond SUPPORT_HOURS.
 */
export default function HelpSupportCta({ locale }: { locale: Locale }) {
  const lang = locale === 'en' ? 'en' : 'tr';
  const copy = COPY[lang];
  return (
    <aside aria-labelledby="help-support-title" className="rt-help-note">
      <h2 id="help-support-title" className="rt-t-h3">
        {copy.title}
      </h2>
      <p>
        {copy.before}{' '}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="rt-link">
          {SUPPORT_EMAIL}
        </a>{' '}
        {copy.after} {SUPPORT_HOURS[lang]}
      </p>
      <div className="rt-btn-group">
        <Link href={`/${lang}/contact`} className="rt-btn rt-btn--solid">
          {copy.primary}
        </Link>
        <Link href={`/${lang}/faq`} className="rt-btn rt-btn--outline">
          {copy.secondary}
        </Link>
      </div>
    </aside>
  );
}
