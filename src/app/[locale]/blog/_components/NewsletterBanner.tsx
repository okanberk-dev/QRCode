import NewsletterSignup from '@/components/marketing/NewsletterSignup';
import { SitePhoto } from '@/components/marketing/ritim/blocks';

const COPY = {
  tr: {
    title: 'Yeni yazılar ayda bir e-postanızda',
    body: 'Son yazılarımızı ayda bir e-postayla gönderiyoruz. Her e-postada abonelikten çıkma bağlantısı bulunur.',
  },
  en: {
    title: 'New posts by e-mail, once a month',
    body: 'We send our latest posts once a month. Every e-mail has an unsubscribe link.',
  },
} as const;

/** Newsletter panel under the blog list and every post. */
export default function NewsletterBanner({ locale }: { locale: 'tr' | 'en' }) {
  const copy = COPY[locale];
  return (
    <section aria-labelledby="newsletter-title" className="rt-container">
      <div className="rt-banner">
        <div className="rt-banner__text">
          <h2 id="newsletter-title" className="rt-t-h2">
            {copy.title}
          </h2>
          <p className="rt-t-lead">{copy.body}</p>
          <div className="w-full max-w-[480px]">
            <NewsletterSignup locale={locale} source="blog_inline" />
          </div>
        </div>
        <div className="rt-banner__img">
          <SitePhoto name="zarf" locale={locale} decorative sizes="(max-width: 1023px) 92vw, 628px" />
        </div>
      </div>
    </section>
  );
}
