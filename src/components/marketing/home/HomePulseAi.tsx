import Link from 'next/link';
import { SitePhoto } from '../ritim/blocks';

/**
 * Pulse AI section: the printed draft with a pen on it, next to the four
 * steps it goes through. Copy follows §15: drafts only, on request, and
 * the draft goes nowhere until the owner sends it. The one automatic path,
 * Google auto-reply (§54), is named because it is off until the owner turns
 * it on.
 */
const COPY = {
  tr: {
    title: 'Pulse AI taslağı yazar, son sözü siz söylersiniz',
    lead: 'Seçtiğiniz geri bildirim için sıcak, resmi ya da özür dileyen tonda, 2–4 cümlelik bir taslak hazırlar. Taslak siz göndermeden gitmez. Google yorumlarına otomatik yanıt ise yalnız siz açarsanız çalışır.',
    steps: ['Geri bildirim panelinize gelir.', 'Taslağı istersiniz, Pulse AI yazar.', 'Okur, düzenler, gönderirsiniz.', 'Yanıt müşteriye e-postayla gider.'],
    cta: "Pulse AI'ı inceleyin",
  },
  en: {
    title: 'Pulse AI writes the draft, you have the last word',
    lead: 'For the feedback you pick, it prepares a 2–4 sentence draft in a warm, formal or apologetic tone. The draft goes nowhere until you send it. Automatic replies to Google reviews only run if you turn them on.',
    steps: ['Feedback arrives in your panel.', 'You ask for a draft, Pulse AI writes it.', 'You read it, edit it and send it.', 'The reply goes to the customer by e-mail.'],
    cta: 'Explore Pulse AI',
  },
} as const;

export default function HomePulseAi({ locale }: { locale: 'tr' | 'en' }) {
  const c = COPY[locale];
  return (
    <section className="rt-section" aria-labelledby="pulse-ai-title">
      <div className="rt-container">
        <div className="rt-duo">
          <figure className="rt-photo rt-reveal" style={{ aspectRatio: '4 / 3' }}>
            <SitePhoto name="pulse-ai-taslak" locale={locale} sizes="(max-width: 1023px) 100vw, 680px" />
          </figure>
          <div className="rt-duo__text">
            <h2 id="pulse-ai-title" className="rt-t-h2">
              {c.title}
            </h2>
            <p className="rt-t-lead">{c.lead}</p>
            <ol className="rt-ol">
              {c.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <Link className="rt-btn rt-btn--outline" href={`/${locale}/features/pulse-ai`}>
              {c.cta}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
