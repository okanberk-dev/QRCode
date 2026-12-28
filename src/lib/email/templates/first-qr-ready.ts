import { PULSE, FONTS } from '../tokens';
import { pulseLayout } from '../layout';
import { escapeHtml } from '../escape';
import { renderP, renderButton, spacer } from '../components';
import { LC_TABLE, lcPage, lcSection, lcHero, lcChip, lcCard, lcTextLink, lcFootnote, lcHasName } from './lifecycle-ui';

// Render-only (CLAUDE.md §21.26): sent once, right after the onboarding wizard
// creates the business (src/lib/onboarding/first-qr.ts). The A5 PDF and the
// PNG of the card are attachments; the copy is inline TR/EN.

export interface FirstQrReadyParams {
  firstName?: string | null;
  restaurantName: string;
  /** Panel QR page of the business. */
  qrPageUrl: string;
  /** Platform links page (shown when no Google review page is linked yet). */
  platformsUrl: string;
  hasGoogleLink: boolean;
}

const COPY = {
  tr: {
    subject: (name: string) => `QR kodunuz hazır: ${name}`,
    preheader: 'Baskıya hazır A5 PDF ve PNG ekte. Kasaya ya da masaya koyun.',
    eyebrow: 'İlk QR kodunuz',
    title: (first: string | null) => (first ? `${first}, QR kodunuz hazır` : 'QR kodunuz hazır'),
    intro: (name: string) => `${name} için QR kartınızı ekte gönderdik: baskıya hazır A5 PDF ve PNG.`,
    flow:
      'Müşteriniz kodu okutup puan verir. Belirlediğiniz eşik ve üzerindeki puanlarda Google yorum sayfanız açılır; eşiğin altında müşteri önce size yazabilir ve herkese açık yorum bağlantısı aynı ekranda durur. Düşük puanda size e-posta gelir.',
    noGoogleTitle: 'Google yorum sayfanız henüz bağlı değil',
    noGoogleBody: 'İşletmenizi Platform bağlantıları sayfasında Google’da aratıp seçin; QR kodunuz değişmez.',
    noGoogleLink: 'Google kaydımı seçeyim',
    tips: [
      ['Görünür bir yere koyun', 'Kasa, masa ya da adisyon kabı: müşterinin beklerken baktığı yer.'],
      ['Basmadan önce deneyin', 'Kodu iki farklı telefonla okutup sayfanın açıldığını kontrol edin.'],
      ['Kısaca hatırlatın', 'Hesabı getirirken “Deneyiminizi paylaşmak isterseniz QR kod burada” demeniz yeter.'],
    ] as const,
    cta: 'QR sayfasını açın',
    footnote: 'Masa ya da şube için ayrı QR kodlarını panelden oluşturabilirsiniz. Bu e-postayı Buaze hesabınızı kurduğunuz için aldınız.',
  },
  en: {
    subject: (name: string) => `Your QR code is ready: ${name}`,
    preheader: 'A print-ready A5 PDF and a PNG are attached. Put it at the counter or on the table.',
    eyebrow: 'Your first QR code',
    title: (first: string | null) => (first ? `${first}, your QR code is ready` : 'Your QR code is ready'),
    intro: (name: string) => `We attached the QR card for ${name}: a print-ready A5 PDF and a PNG.`,
    flow:
      'Your customer scans the code and rates. At or above the threshold you set, your Google review page opens; below it, the customer can write to you first and the public review link stays on the same screen. You get an e-mail for low ratings.',
    noGoogleTitle: 'Your Google review page is not linked yet',
    noGoogleBody: 'Search for your business on the Platform links page and select it; your QR code stays the same.',
    noGoogleLink: 'Select my Google listing',
    tips: [
      ['Put it where people look', 'The counter, the table or the bill folder: where customers look while they wait.'],
      ['Test before printing', 'Scan the code with two different phones and check that the page opens.'],
      ['Mention it briefly', 'When you bring the bill, “if you’d like to share your experience, the QR code is here” is enough.'],
    ] as const,
    cta: 'Open the QR page',
    footnote: 'You can create separate QR codes for tables or branches in the panel. You received this e-mail because you set up your Buaze account.',
  },
} as const;

export function renderFirstQrReady(
  params: FirstQrReadyParams,
  locale: 'tr' | 'en' = 'tr',
): { subject: string; html: string; text: string } {
  const copy = COPY[locale === 'en' ? 'en' : 'tr'];
  const name = params.restaurantName.trim() || 'Buaze';
  const first = lcHasName(params.firstName) ? String(params.firstName).trim().split(/\s+/)[0]! : null;
  const subject = copy.subject(name);

  const tipRows = copy.tips
    .map(([title, body], i) => {
      const border = `${i === 0 ? `border-top:1px solid ${PULSE.n200};` : ''}border-bottom:1px solid ${PULSE.n200};`;
      return `
      <tr>
        <td valign="top" width="52" style="width:52px;padding:18px 16px 18px 0;${border}">${lcChip(String(i + 1), { size: 34, fontSize: 14 })}</td>
        <td valign="top" style="padding:16px 0 18px;${border}">
          <div style="font-family:${FONTS.heading};font-size:16px;font-weight:600;line-height:1.35;color:${PULSE.graphite};">${escapeHtml(title)}</div>
          ${spacer(6)}
          ${renderP(escapeHtml(body), { size: 14 })}
        </td>
      </tr>`;
    })
    .join('');

  const googleCard = params.hasGoogleLink
    ? ''
    : lcSection(
        lcCard(
          `<div style="font-family:${FONTS.heading};font-size:15px;font-weight:600;color:${PULSE.graphite};">${escapeHtml(copy.noGoogleTitle)}</div>${spacer(6)}${renderP(escapeHtml(copy.noGoogleBody), { size: 14 })}${lcTextLink(params.platformsUrl, escapeHtml(copy.noGoogleLink))}`,
          { bg: '#FFFBEB', border: '#FDE68A' },
        ),
        { padding: '20px 40px 0' },
      );

  const content = lcPage([
    lcHero({
      eyebrow: escapeHtml(copy.eyebrow),
      title: escapeHtml(copy.title(first)),
      titleSize: 32,
      intro: [escapeHtml(copy.intro(name)), escapeHtml(copy.flow)],
    }),
    googleCard,
    lcSection(`<table ${LC_TABLE} width="100%">${tipRows}</table>`, { padding: '24px 40px 8px' }),
    lcSection(renderButton({ href: escapeHtml(params.qrPageUrl), label: escapeHtml(copy.cta), variant: 'dark', size: 'lg' }), {
      padding: '24px 40px 32px',
    }),
    lcFootnote(escapeHtml(copy.footnote)),
  ]);

  const text = [
    copy.eyebrow,
    '',
    copy.title(first),
    '',
    copy.intro(name),
    '',
    copy.flow,
    '',
    ...(params.hasGoogleLink ? [] : [copy.noGoogleTitle, copy.noGoogleBody, `→ ${params.platformsUrl}`, '']),
    ...copy.tips.flatMap(([title, body], i) => [`${i + 1}. ${title}`, body, '']),
    `→ ${copy.cta}: ${params.qrPageUrl}`,
    '',
    copy.footnote,
  ].join('\n');

  return {
    subject,
    html: pulseLayout({ subject, preheader: copy.preheader, content, footer: { locale } }),
    text,
  };
}
