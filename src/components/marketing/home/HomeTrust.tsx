import Link from 'next/link';
import { DATA_COPY } from '@/lib/legal/subprocessors';
import { SitePhoto } from '../ritim/blocks';

/**
 * Trust — the homepage's single place for the review rules and data
 * handling. Behaviour only, never a certification (spec D2): no "uyumlu",
 * no seals. The review flow is described as it works (D1),
 * and the AI provider is named because data handling is discussed here.
 * The picture says the main rule: five cards, one to five stars, all with
 * the same public review button.
 */

const COPY = {
  tr: {
    title: 'Her puanda aynı ekran',
    lead: 'Google, yalnızca memnun müşterilerden yorum istemeyi yasaklar. Buaze’de bir yıldız da beş yıldız da aynı ekrana gider: yorum düğmesi ve size özel not alanı.',
    rules: [
      'Yorum sayfası kendiliğinden açılmaz; nerede yazacağına müşteri karar verir.',
      'Buaze yorum silmez, gizlemez, değiştirmez; sahte yorum yazmaz, yazdırmaz.',
      'Yorum karşılığında indirim, hediye ya da ödül sunmaz.',
    ],
    rulesLink: 'Google yorum kuralları ve Buaze',
    dataTitle: 'Müşteri verisiyle ne yaparız?',
    data: [
      {
        title: 'Onay',
        body: 'Müşteri formunda KVKK aydınlatma onayı alınır. Geri bildirim formu kampanya izni istemez; anket ve sadakat kartında bu izin ayrı ve işaretsiz bir kutudur.',
      },
      { title: 'Barındırma', body: DATA_COPY.hosting.tr },
      { title: 'Yapay zekâ', body: `Pulse AI taslakları ve analitikteki yapay zekâ konu özetleri için ${DATA_COPY.aiSent.tr}.` },
      {
        title: 'Saklama ve silme',
        body: 'IP adresleri 90 gün sonra anonimleştirilir. Hesap verilerinizi JSON olarak indirebilir, hesabınızı silerseniz 30 gün içinde geri alabilirsiniz.',
      },
    ],
    links: [
      { path: '/kvkk', label: 'KVKK aydınlatma metni' },
      { path: '/veri-isleyici-sozlesmesi', label: 'Veri İşleyici Sözleşmesi' },
    ],
  },
  en: {
    title: 'The same screen at every rating',
    lead: 'Google forbids asking only happy customers for reviews. In Buaze, one star and five stars lead to the same screen: a review button and a private note to you.',
    rules: [
      'The review page never opens on its own; the customer decides where to write.',
      'Buaze does not delete, hide or edit reviews, and does not write fake ones or have them written.',
      'It offers no discount, gift or reward in exchange for a review.',
    ],
    rulesLink: 'Google’s review rules and Buaze',
    dataTitle: 'What do we do with customer data?',
    data: [
      {
        title: 'Consent',
        body: 'The customer form asks for consent under KVKK, Turkey’s data protection law. The feedback form does not ask for marketing consent; surveys and the loyalty card ask for it in a separate, unticked box.',
      },
      { title: 'Hosting', body: DATA_COPY.hosting.en },
      { title: 'Artificial intelligence', body: `For Pulse AI drafts and the AI topic summaries in analytics, ${DATA_COPY.aiSent.en}.` },
      {
        title: 'Retention and deletion',
        body: 'IP addresses are anonymised after 90 days. You can export your account data as JSON, and if you delete your account you can undo it within 30 days.',
      },
    ],
    links: [
      { path: '/privacy', label: 'Privacy policy' },
      { path: '/veri-isleyici-sozlesmesi', label: 'Data Processing Agreement' },
    ],
  },
} as const;

export default function HomeTrust({ locale }: { locale: 'tr' | 'en' }) {
  const copy = COPY[locale];
  const base = `/${locale}`;
  return (
    <section id="trust" className="rt-section" aria-labelledby="trust-title">
      <div className="rt-container">
        <div className="rt-duo rt-duo--flip">
          <div className="rt-duo__text">
            <h2 id="trust-title" className="rt-t-h1">
              {copy.title}
            </h2>
            <p className="rt-t-lead">{copy.lead}</p>
            <ul className="rt-checklist">
              {copy.rules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
            <Link className="rt-link-arrow" href={`${base}/google-compliance`}>
              {copy.rulesLink}
            </Link>
          </div>
          <figure className="rt-photo rt-reveal" style={{ aspectRatio: '4 / 3' }}>
            <SitePhoto name="esit-baglanti" locale={locale} sizes="(max-width: 1023px) 100vw, 680px" />
          </figure>
        </div>

        <div className="rt-answer" style={{ marginTop: 'clamp(56px, 8vw, 104px)' }}>
          <div className="rt-faq__aside">
            <h3 className="rt-t-h3">{copy.dataTitle}</h3>
            {copy.links.map((l) => (
              <Link key={l.path} className="rt-link-arrow" href={`${base}${l.path}`}>
                {l.label}
              </Link>
            ))}
          </div>
          <dl className="rt-rows">
            {copy.data.map((row) => (
              <div key={row.title}>
                <dt>{row.title}</dt>
                <dd>{row.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
