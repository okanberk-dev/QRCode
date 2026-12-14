import { pulseLayout } from '../layout';
import { escapeHtml } from '../escape';
import { renderButton } from '../components';
import { lcPage, lcSection, lcHero, lcFootnote, lcHasName } from './lifecycle-ui';

// Render-only (CLAUDE.md §21.26): the first-week return reminder, once per
// owner, to accounts that have not opened the panel since their first day
// (src/lib/week1-return.ts). The variant follows where the owner stopped.

export type Week1Variant = 'setup' | 'qr' | 'ratings';

export interface Week1ReturnParams {
  firstName?: string | null;
  variant: Week1Variant;
  restaurantName: string | null;
  /** QR ratings of the business so far ('ratings' variant). */
  ratings: number;
  ctaUrl: string;
}

interface VariantCopy {
  subject: (p: Week1ReturnParams) => string;
  preheader: string;
  title: (p: Week1ReturnParams) => string;
  body: (p: Week1ReturnParams) => string;
  cta: string;
}

const COPY: Record<'tr' | 'en', Record<Week1Variant, VariantCopy> & { eyebrow: string; footnote: string }> = {
  tr: {
    eyebrow: 'Buaze kurulumu',
    footnote: 'Bu hatırlatmayı Buaze hesabınızı açtığınız için yalnızca bir kez gönderiyoruz.',
    setup: {
      subject: () => 'İşletmenizi ekleyin, QR kodunuz hazır olsun',
      preheader: 'İşletmenizi Google’da bulup seçin; ilk QR kodunuzu e-postanıza gönderelim.',
      title: () => 'İşletmenizi henüz eklemediniz',
      body: () =>
        'Buaze hesabınızı açtınız ama işletmenizi henüz eklemediniz. İşletmenizi Google’da bulup seçin; Google yorum bağlantınızı hazırlarız ve ilk QR kodunuzu baskıya hazır olarak e-postanıza göndeririz.',
      cta: 'Kuruluma devam edin',
    },
    qr: {
      subject: () => 'QR kodunuz ilk puanı bekliyor',
      preheader: 'Kodu kasaya, masaya ya da adisyon kabına koyun.',
      title: () => 'QR kodunuz hazır, ilk puanı bekliyor',
      body: (p) =>
        `${p.restaurantName ?? 'İşletmeniz'} için QR kodunuz hazır ama henüz puan gelmedi. Kodu kasaya, masaya ya da adisyon kabına koyduğunuzda müşterileriniz okutup puan verebilir.`,
      cta: 'QR kodumu açın',
    },
    ratings: {
      subject: (p) => `${p.restaurantName ?? 'İşletmeniz'} için ${p.ratings} puan geldi`,
      preheader: 'Puanları ve müşterilerin size yazdıklarını panelde görün.',
      title: (p) => (p.ratings === 1 ? 'İlk müşteri puanınız geldi' : `${p.ratings} müşteri puan verdi`),
      body: (p) =>
        `${p.restaurantName ?? 'İşletmeniz'} için gelen puanları ve müşterilerin size yazdıklarını panelde görebilirsiniz. Düşük puan bırakıp e-posta adresini yazan müşterilere panelden yanıt verebilirsiniz.`,
      cta: 'Puanları görün',
    },
  },
  en: {
    eyebrow: 'Buaze setup',
    footnote: 'We send this reminder only once, because you opened a Buaze account.',
    setup: {
      subject: () => 'Add your business and get your QR code',
      preheader: 'Find and select your business on Google; we e-mail you your first QR code.',
      title: () => 'You haven’t added your business yet',
      body: () =>
        'You opened a Buaze account but haven’t added your business yet. Find and select it on Google; we prepare your Google review link and e-mail you your first QR code, ready to print.',
      cta: 'Continue the setup',
    },
    qr: {
      subject: () => 'Your QR code is waiting for its first rating',
      preheader: 'Put it at the counter, on the table or in the bill folder.',
      title: () => 'Your QR code is ready for its first rating',
      body: (p) =>
        `Your QR code for ${p.restaurantName ?? 'your business'} is ready, but no ratings have come in yet. Once it is at the counter, on the table or in the bill folder, customers can scan it and rate.`,
      cta: 'Open my QR code',
    },
    ratings: {
      subject: (p) => `${p.ratings} ${p.ratings === 1 ? 'rating' : 'ratings'} for ${p.restaurantName ?? 'your business'}`,
      preheader: 'See the ratings and what customers wrote to you in the panel.',
      title: (p) => (p.ratings === 1 ? 'Your first customer rating is in' : `${p.ratings} customers rated you`),
      body: (p) =>
        `You can see the ratings for ${p.restaurantName ?? 'your business'} and what customers wrote to you in the panel. You can reply from the panel to customers who left a low rating and their e-mail address.`,
      cta: 'See the ratings',
    },
  },
};

export function renderWeek1Return(
  params: Week1ReturnParams,
  locale: 'tr' | 'en' = 'tr',
): { subject: string; html: string; text: string } {
  const all = COPY[locale === 'en' ? 'en' : 'tr'];
  const copy = all[params.variant];
  const first = lcHasName(params.firstName) ? String(params.firstName).trim().split(/\s+/)[0]! : null;
  const subject = copy.subject(params);
  const greeting = first ? (locale === 'en' ? `Hi ${first},` : `Merhaba ${first},`) : null;

  const intro = [greeting, copy.body(params)].filter((p): p is string => Boolean(p)).map(escapeHtml);
  const content = lcPage([
    lcHero({ eyebrow: escapeHtml(all.eyebrow), title: escapeHtml(copy.title(params)), titleSize: 30, intro }),
    lcSection(renderButton({ href: escapeHtml(params.ctaUrl), label: escapeHtml(copy.cta), variant: 'dark', size: 'lg' }), {
      padding: '24px 40px 32px',
    }),
    lcFootnote(escapeHtml(all.footnote)),
  ]);

  const text = [
    all.eyebrow,
    '',
    copy.title(params),
    '',
    ...(greeting ? [greeting, ''] : []),
    copy.body(params),
    '',
    `→ ${copy.cta}: ${params.ctaUrl}`,
    '',
    all.footnote,
  ].join('\n');

  return { subject, html: pulseLayout({ subject, preheader: copy.preheader, content, footer: { locale } }), text };
}
