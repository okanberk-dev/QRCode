import type { Metadata } from 'next';
import Link from 'next/link';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import ContactForm, { type ContactFormCopy } from '@/components/marketing/ContactForm';
import { PageHead, SitePhoto } from '@/components/marketing/ritim/blocks';
import { jsonLdString } from '@/lib/seo/json-ld';
import { buildPageGraph, buildPageMetadata } from '@/lib/seo/page';
import { getCompanyFacts, ORGANIZATION_ID, SUPPORT_HOURS } from '@/lib/company-facts';
import { getTranslations, type Locale } from '@/lib/translations';

/**
 * /contact — one public mailbox (support@buaze.com), one support promise
 * (SUPPORT_HOURS) and the address from the admin legal variables via
 * getCompanyFacts() (NAP parity with the footer and the Organization
 * JSON-LD, CLAUDE.md §19.1.2 + §47). The form comes first on every screen
 * size. ISR: nothing here reads headers()/cookies()/searchParams.
 */

export const revalidate = 3600;

type Lang = 'tr' | 'en';

const META = {
  tr: {
    title: 'İletişim: destek ve plan sorularınız için bize yazın',
    description:
      'Buaze ekibine support@buaze.com adresinden veya bu sayfadaki formla ulaşın. Hafta içi 09:00–18:00 (TSİ), genellikle bir iş günü içinde yanıt veriyoruz.',
  },
  en: {
    title: 'Contact: write to us about support or plans',
    description:
      'Write to the Buaze team at support@buaze.com or use the form on this page. We work weekdays 09:00–18:00 Turkey time and usually reply within one business day.',
  },
} as const;

const COPY = {
  tr: {
    crumb: 'İletişim',
    h1: 'Buaze ekibiyle iletişime geçin',
    lead: 'Sorunuzu aşağıdaki formla ya da e-postayla iletebilirsiniz. Türkçe veya İngilizce yazabilirsiniz.',
    formTitle: 'Mesaj gönderin',
    formNote: 'Ad, e-posta ve mesaj alanları zorunludur.',
    directTitle: 'Doğrudan ulaşın',
    emailLabel: 'E-posta',
    emailNote: 'Destek, plan ve fatura, basın ve iş birliği talepleri için tek adresimiz.',
    hoursLabel: 'Çalışma saatleri',
    addressLabel: 'Adres',
    selfServeTitle: 'Yanıtı hemen arıyorsanız',
    links: [
      { path: '/faq', label: 'Sık sorulan sorular' },
      { path: '/help', label: 'Yardım merkezi' },
      { path: '/press', label: 'Basın kiti' },
    ],
  },
  en: {
    crumb: 'Contact',
    h1: 'Contact the Buaze team',
    lead: 'Send your question with the form below or by e-mail. You can write in Turkish or English.',
    formTitle: 'Send a message',
    formNote: 'Name, e-mail and message are required.',
    directTitle: 'Reach us directly',
    emailLabel: 'E-mail',
    emailNote: 'One address for support, plans and billing, press and partnership requests.',
    hoursLabel: 'Hours',
    addressLabel: 'Address',
    selfServeTitle: 'Looking for a quick answer?',
    links: [
      { path: '/faq', label: 'Frequently asked questions' },
      { path: '/help', label: 'Help center' },
      { path: '/press', label: 'Press kit' },
    ],
  },
} as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const lang: Lang = (await params).locale === 'en' ? 'en' : 'tr';
  return buildPageMetadata({ locale: lang, path: '/contact', ...META[lang] });
}

export default async function ContactPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const lang: Lang = (await params).locale === 'en' ? 'en' : 'tr';
  const t = getTranslations(lang);
  const copy = COPY[lang];
  const company = await getCompanyFacts();

  // Only the strings the client form needs (not the whole translations bundle).
  const formCopy: ContactFormCopy = {
    name: t.contact_form_name,
    email: t.contact_form_email,
    business: t.contact_form_business,
    phone: t.contact_form_phone,
    message: t.contact_form_message,
    submit: t.contact_form_submit,
    successTitle: t.contact_success_title,
    successDesc: t.contact_success_desc,
    successAgain: t.contact_success_again,
    emailPlaceholder: t.contact_email_placeholder,
    messagePlaceholder: t.contact_message_placeholder,
  };

  const jsonLd = buildPageGraph({
    locale: lang,
    path: '/contact',
    type: 'ContactPage',
    name: copy.h1,
    description: META[lang].description,
    photo: 'zarf',
    crumbs: [{ name: copy.crumb }],
    mainEntityId: ORGANIZATION_ID,
  });

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <MarketingNavbar locale={lang} />
      <main id="main-content">
        <PageHead locale={lang} crumbs={[{ label: copy.crumb }]} title={copy.h1} lead={copy.lead} titleId="contact-title" />

        {/* Form first (DOM + mobile), contact details beside it on desktop */}
        <div className="rt-container pb-[72px] lg:pb-[112px]">
          <div className="rt-tool rt-tool--form">
            <section aria-labelledby="contact-form-title" className="rt-form">
              <div>
                <h2 id="contact-form-title" className="rt-form__title">
                  {copy.formTitle}
                </h2>
                <p className="rt-hint mt-2">{copy.formNote}</p>
              </div>
              <ContactForm copy={formCopy} locale={lang} />
            </section>

            <div className="grid gap-12">
              <figure className="rt-photo" style={{ aspectRatio: '4 / 3' }}>
                <SitePhoto name="zarf" locale={lang} sizes="(max-width: 1023px) 92vw, 540px" />
              </figure>

              <section aria-labelledby="contact-direct-title">
                <h2 id="contact-direct-title" className="rt-t-h3">
                  {copy.directTitle}
                </h2>
                <dl className="rt-rows rt-rows--stack mt-5">
                  <div>
                    <dt>{copy.emailLabel}</dt>
                    <dd>
                      <a href={`mailto:${company.supportEmail}`} className="rt-link">
                        {company.supportEmail}
                      </a>
                      <br />
                      {copy.emailNote}
                    </dd>
                  </div>
                  <div>
                    <dt>{copy.hoursLabel}</dt>
                    <dd>{SUPPORT_HOURS[lang]}</dd>
                  </div>
                  <div>
                    <dt>{copy.addressLabel}</dt>
                    <dd>
                      <address className="not-italic">
                        {company.legalName ? (
                          <>
                            {company.legalName}
                            <br />
                          </>
                        ) : null}
                        {company.addressDisplay[lang]}
                        {company.registry ? (
                          <span className="rt-hint mt-1 block">
                            MERSİS {company.registry.mersisNo}, {company.registry.taxOffice} {company.registry.taxNo}
                          </span>
                        ) : null}
                      </address>
                    </dd>
                  </div>
                </dl>
              </section>

              <section aria-labelledby="contact-selfserve-title">
                <h2 id="contact-selfserve-title" className="rt-t-h3">
                  {copy.selfServeTitle}
                </h2>
                <ul className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
                  {copy.links.map((link) => (
                    <li key={link.path}>
                      <Link href={`/${lang}${link.path}`} className="rt-link-arrow">
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        </div>
      </main>
      <MarketingFooter locale={lang} />
    </div>
  );
}
