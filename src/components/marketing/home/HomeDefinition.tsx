import Link from 'next/link';
import { AnswerBlock } from '../ritim/blocks';
import { HOME_DEFINITION } from './home-faq';

/**
 * "Buaze nedir?" — one self-contained definition near the top of the page:
 * the short answer in large type, then what is measurable about the product.
 * The question and answer also open the FAQPage JSON-LD (page.tsx). Facts are
 * only ones the product guarantees (§51).
 */
const FACTS = {
  tr: [
    { value: '10', label: 'yorum platformunun bağlantısı tek panelde, her gün kontrol edilir' },
    { value: '14 gün', label: 'ücretsiz deneme; Premium paketindeki her şey açık, kredi kartı istenmez' },
    { value: '1–5 yıldız', label: 'her puanda aynı ekran: yorum düğmesi ve size özel not' },
    { value: 'TR + EN', label: 'müşteri ekranı, panel ve Pulse AI taslakları iki dilde' },
  ],
  en: [
    { value: '10', label: 'review platforms linked in one panel, checked every day' },
    { value: '14 days', label: 'free trial with everything in Premium on, no credit card' },
    { value: '1–5 stars', label: 'the same screen at every rating: a review button and a private note' },
    { value: 'TR + EN', label: 'customer screen, panel and Pulse AI drafts in two languages' },
  ],
} as const;

export default function HomeDefinition({ locale }: { locale: 'tr' | 'en' }) {
  const d = HOME_DEFINITION[locale];
  return (
    <section id="buaze-nedir" className="rt-section" aria-labelledby="definition-title">
      <div className="rt-container">
        <AnswerBlock id="definition-title" title={d.q} answer={d.a}>
          <p>{d.more}</p>
          <p>
            <Link className="rt-link-arrow" href={`/${locale}/how-it-works`}>
              {locale === 'tr' ? 'Ayrıntılı anlatım' : 'Read the full explanation'}
            </Link>
          </p>
        </AnswerBlock>
        <dl className="rt-facts" style={{ marginTop: 'clamp(48px, 6vw, 80px)' }}>
          {FACTS[locale].map((f) => (
            <div key={f.label}>
              <dt>{f.label}</dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
