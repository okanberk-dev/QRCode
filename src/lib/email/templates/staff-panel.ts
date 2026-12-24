/**
 * Mails around the staff panel (CLAUDE.md §69): the invitation, a new
 * password, a request for the business and its answer. Render-only (no DB
 * copy); each one answers something that just happened, none is advertising.
 * Whether somebody is ill never stands in a mail.
 */
import { PULSE, FONTS } from '../tokens';
import { pulseLayout } from '../layout';
import { escapeHtml } from '../escape';
import { renderButton, renderEyebrow, renderH1, renderP, spacer } from '../components';
import { firstNameOf, inBusiness, rangeWords } from '@/lib/staff-words';
import type { RequestKind } from '@/lib/staff-request-rules';

type MailLocale = 'tr' | 'en';

export interface RenderedMail {
  subject: string;
  html: string;
  text: string;
}

interface Parts {
  locale: MailLocale;
  subject: string;
  preheader: string;
  label: string;
  title: string;
  lines: string[];
  /** A small card between the text and the button: what it is, and the value. */
  fact?: { label: string; value: string; mono?: boolean };
  buttons: { href: string; label: string }[];
  footnote: string;
  /** Why this mail came. */
  why: string;
}

function mail({ locale, subject, preheader, label, title, lines, fact, buttons, footnote, why }: Parts): RenderedMail {
  const card = fact
    ? `<div style="background:${PULSE.n50};border:1px solid ${PULSE.line};border-radius:16px;padding:16px 20px;">
         ${renderEyebrow(escapeHtml(fact.label))}
         <div style="font-family:${fact.mono ? "'SFMono-Regular',Menlo,Consolas,monospace" : FONTS.body};font-size:${fact.mono ? 24 : 16}px;line-height:1.4;font-weight:600;color:${PULSE.graphite};${fact.mono ? 'letter-spacing:0.08em;' : ''}">${escapeHtml(fact.value)}</div>
       </div>${spacer(24)}`
    : '';
  const content = `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
      <tr>
        <td class="bz-pad" style="padding:40px 40px 44px;">
          ${renderEyebrow(escapeHtml(label))}
          ${spacer(12)}
          ${renderH1(escapeHtml(title))}
          ${spacer(18)}
          ${lines.map((line) => renderP(escapeHtml(line))).join(spacer(8))}
          ${spacer(24)}
          ${card}
          ${buttons.map((button) => renderButton({ href: escapeHtml(button.href), label: escapeHtml(button.label), variant: 'dark', size: 'lg' })).join(spacer(10))}
          ${spacer(24)}
          ${renderP(escapeHtml(footnote), { size: 13, color: PULSE.n500 })}
          ${spacer(8)}
          ${renderP(escapeHtml(why), { size: 13, color: PULSE.n500 })}
        </td>
      </tr>
    </table>`;
  return {
    subject,
    html: pulseLayout({ subject: escapeHtml(subject), preheader: escapeHtml(preheader), content, footer: { locale } }),
    text: [title, '', ...lines, ...(fact ? ['', `${fact.label}: ${fact.value}`] : []), '', ...buttons.map((button) => `${button.label}: ${button.href}`), '', footnote, why].join('\n'),
  };
}

/**
 * A name as it may stand in a mail to somebody we do not know: mail programs
 * turn "kafe.example" into a link, and nobody may send links as a name.
 */
export function mailName(name: string, fallback: string): string {
  const text = name.replace(/\s+/g, ' ').trim();
  return !text || /https?:|www\.|[^\s.]\.[a-z]{2,}(?:\/|\s|$)/i.test(text) ? fallback : text;
}

export interface StaffInviteParams {
  name: string;
  business: string;
  /** Their number for the code at the door. */
  code: string;
  url: string;
}

export function renderStaffInvite(p: StaffInviteParams, locale: MailLocale = 'tr'): RenderedMail {
  const tr = locale === 'tr';
  const business = mailName(p.business, tr ? 'İş yeriniz' : 'Your workplace');
  const first = mailName(firstNameOf(p.name), '');
  const at = business === p.business.trim() ? inBusiness(business) : 'İş yerinizde';
  return mail({
    locale,
    subject: tr ? `${business}: personel paneliniz hazır` : `${business}: your staff panel is ready`,
    preheader: tr ? 'Vardiyalarınız ve çalışma saatleriniz telefonunuzda.' : 'Your shifts and hours on your phone.',
    label: business,
    title: tr ? (first ? `Merhaba ${first}` : 'Merhaba') : first ? `Hello ${first}` : 'Hello',
    lines: tr
      ? [
          `${at} vardiyalarınızı ve çalışma saatlerinizi artık telefonunuzdan görürsünüz. İzin de oradan istenir.`,
          'Daveti telefonunuzda açıp Devam et’e dokunun. Uygulama indirmeniz ya da şifre belirlemeniz gerekmez.',
        ]
      : [
          `See your shifts and hours at ${business} on your phone, and ask for days off there.`,
          'Open the invitation on your phone and tap Continue. There is no app to install and you do not need a password.',
        ],
    fact: { label: tr ? 'Kapıdaki QR kod için numaranız' : 'Your number for the QR code at the door', value: p.code, mono: true },
    buttons: [{ href: p.url, label: tr ? 'Daveti aç' : 'Open the invitation' }],
    footnote: tr
      ? `Bağlantı size özeldir ve 7 gün geçerlidir. ${at} çalışmıyorsanız bu e-postayı yok sayabilirsiniz.`
      : `The link is only for you and works for 7 days. If you do not work at ${business}, you can ignore this email.`,
    why: tr ? `Bu e-posta, ${business} sizi personel listesine eklediği için gönderildi.` : `You received this email because ${business} added you to its staff list.`,
  });
}

export function renderStaffReset(p: { people: { name: string; business: string; url: string }[] }, locale: MailLocale = 'tr'): RenderedMail {
  const tr = locale === 'tr';
  const several = p.people.length > 1;
  const nameOf = (business: string) => mailName(business, tr ? 'İş yeriniz' : 'Your workplace');
  return mail({
    locale,
    subject: tr ? 'Personel paneliniz için yeni şifre' : 'A new password for your staff panel',
    preheader: tr ? 'Bağlantı bir saat geçerlidir.' : 'The link works for one hour.',
    label: tr ? 'Personel paneli' : 'Staff panel',
    title: tr ? 'Yeni şifrenizi belirleyin' : 'Choose a new password',
    lines: tr
      ? [several ? 'Bu e-posta birden çok iş yerinde kayıtlı. Şifresini değiştirmek istediğinizi seçin.' : `${nameOf(p.people[0].business)} personel paneliniz için yeni şifre istendi.`]
      : [several ? 'This address is used at more than one workplace. Choose the one you want a new password for.' : `A new password was requested for your staff panel at ${nameOf(p.people[0].business)}.`],
    buttons: p.people.map(({ business, url }) => ({ href: url, label: several ? nameOf(business) : tr ? 'Şifre belirle' : 'Choose a password' })),
    footnote: tr
      ? 'Bağlantı bir saat geçerlidir ve bir kez kullanılır. İsteği siz yapmadıysanız şifreniz değişmez.'
      : 'The link works once, for one hour. If you did not ask for this, your password stays the same.',
    why: tr ? 'Bu e-posta, personel panelinde yeni şifre istendiği için gönderildi.' : 'You received this email because a new password was requested in the staff panel.',
  });
}

export interface StaffRequestMailParams {
  name: string;
  business: string;
  kind: RequestKind;
  from: string;
  to: string;
  /** "09:00 – 18:05", only for a corrected time. */
  times: string | null;
  url: string;
}

/** To the business: somebody asks for something. */
export function renderStaffRequest(p: StaffRequestMailParams, locale: MailLocale = 'tr'): RenderedMail {
  const tr = locale === 'tr';
  const name = mailName(p.name, tr ? 'Bir çalışanınız' : 'A member of your staff');
  const days = rangeWords(p, locale);
  // "Raporlu" would be health data: the mail only says that the days are in the panel.
  const what = {
    leave: tr ? `${name} izin istiyor` : `${name} asks for time off`,
    sick: tr ? `${name} gelemeyeceği günleri bildirdi` : `${name} cannot come in`,
    time: tr ? `${name} saat düzeltmesi istiyor` : `${name} asks for a corrected time`,
  }[p.kind];
  return mail({
    locale,
    subject: `${what}: ${days}`,
    preheader: tr ? 'Panelde onaylayın ya da reddedin.' : 'Approve or decline it in the panel.',
    label: p.business,
    title: what,
    lines: [tr ? 'İsteği panelde görüp tek dokunuşla yanıtlayabilirsiniz. Yanıtınız personelin panelinde görünür.' : 'See the request in the panel and answer it with one tap. Your answer appears in their panel.'],
    fact: { label: p.from === p.to ? (tr ? 'Gün' : 'Day') : tr ? 'Günler' : 'Days', value: p.times ? `${days}, ${p.times}` : days },
    buttons: [{ href: p.url, label: tr ? 'Panelde aç' : 'Open in the panel' }],
    footnote: tr
      ? 'Bu e-postaları Mesai takibi sayfasının Ayarlar sekmesinden kapatabilirsiniz.'
      : 'You can turn these emails off in the Settings tab of Staff hours.',
    why: tr ? `Bu e-posta ${p.business} bildirim adresine gönderildi.` : `This email was sent to the notification address of ${p.business}.`,
  });
}

/** To the person: the business has answered. */
export function renderStaffAnswer(
  p: { name: string; business: string; kind: RequestKind; from: string; to: string; approved: boolean; answer: string | null; url: string },
  locale: MailLocale = 'tr',
): RenderedMail {
  const tr = locale === 'tr';
  const business = mailName(p.business, tr ? 'İş yeriniz' : 'Your workplace');
  const days = rangeWords(p, locale);
  const thing = p.kind === 'time' ? (tr ? 'Saat düzeltmeniz' : 'Your corrected time') : p.kind === 'leave' ? (tr ? 'İzin isteğiniz' : 'Your time off') : tr ? 'Bildiriminiz' : 'Your notice';
  const title = p.approved ? (tr ? `${thing} onaylandı` : `${thing} was approved`) : tr ? `${thing} onaylanmadı` : `${thing} was not approved`;
  return mail({
    locale,
    subject: `${title}: ${days}`,
    preheader: business,
    label: business,
    title,
    lines: p.answer ? [tr ? `İşletmenizin notu: ${p.answer}` : `Note from your workplace: ${p.answer}`] : [tr ? 'Güncel planınız panelinizde.' : 'Your current plan is in your panel.'],
    fact: { label: p.from === p.to ? (tr ? 'Gün' : 'Day') : tr ? 'Günler' : 'Days', value: days },
    buttons: [{ href: p.url, label: tr ? 'Panelimi aç' : 'Open my panel' }],
    footnote: tr ? 'Bir yanlışlık varsa yöneticinizle konuşun.' : 'If something is wrong, talk to your manager.',
    why: tr ? `Bu e-posta, ${business} isteğinizi yanıtladığı için gönderildi.` : `You received this email because ${business} answered your request.`,
  });
}
