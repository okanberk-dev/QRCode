/**
 * Loyalty, customer-account and staff-hours legal texts (CLAUDE.md §60, §61,
 * §68) rendered with the business as data controller. The admin-editable
 * documents carry {{ISLETME_ADI}} / {{ISLETME_ADRESI}} / {{ISLETME_ILETISIM}};
 * a business's own pages (/l/<slug>/kosullar, /l/<slug>/aydinlatma,
 * /mesai/<slug>/aydinlatma) fill them with that business's details (Müşteri
 * paneli → Yasal bilgiler), the general pages with a neutral phrase.
 */
import { loadActiveLegalDocumentRendered, type LegalDocumentSnapshot } from '@/lib/legal/loader';
import type { LegalDocumentKey, LegalLocale } from '@/lib/legal/keys';
import { substituteLegalVariables } from '@/lib/legal/variables';
import type { LoyaltyPortal } from '@/lib/loyalty-portal';

export interface LegalBusinessInfo {
  name: string;
  address: string | null;
  phone: string | null;
  portal: Pick<LoyaltyPortal, 'legalName' | 'legalAddress' | 'legalEmail'>;
}

/** Business-entered text inside a legal document: one line, no markup the renderer would act on. */
export function plainLegalValue(value: string | null | undefined): string {
  return (value ?? '').replace(/[\r\n]+/g, ' ').replace(/[*#\[\]`|<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 240);
}

/**
 * Customers find a neutral phrase where a detail is missing (it is on the
 * join page or at the counter). Staff know where they work: their notice
 * leaves the line out (an empty value, see `fill`).
 */
export function businessLegalVars(b: LegalBusinessInfo, locale: LegalLocale, key?: LegalDocumentKey): Record<string, string> {
  const tr = locale !== 'en';
  const staff = key === 'mesai-aydinlatma';
  const contact = [b.portal.legalEmail, b.phone].map(plainLegalValue).filter(Boolean).join(staff ? ', ' : ' · ');
  return {
    ISLETME_ADI: plainLegalValue(b.portal.legalName) || plainLegalValue(b.name) || (tr ? 'İşletme' : 'The business'),
    ISLETME_ADRESI:
      plainLegalValue(b.portal.legalAddress) || plainLegalValue(b.address) || (staff ? '' : tr ? 'İşletmenin adresi' : 'the business’s address'),
    ISLETME_ILETISIM: contact || (staff ? '' : tr ? 'işletmenin kasası ve iletişim bilgileri' : 'the business’s counter and contact details'),
  };
}

export function genericBusinessVars(locale: LegalLocale, key?: LegalDocumentKey): Record<string, string> {
  const tr = locale !== 'en';
  if (key === 'mesai-aydinlatma') {
    return {
      ISLETME_ADI: tr ? 'İşveren işletme' : 'the employer',
      ISLETME_ADRESI: tr ? 'işletmenin adresi' : 'the address of the business',
      ISLETME_ILETISIM: tr ? 'işletme yönetimi' : 'the management of the business',
    };
  }
  return {
    ISLETME_ADI: tr ? 'Programın sahibi işletme' : 'The business that runs the programme',
    ISLETME_ADRESI: tr ? 'işletmenin katılım sayfasında yazılı adres' : 'the address shown on the business’s join page',
    ISLETME_ILETISIM: tr ? 'işletmenin katılım sayfasında yazılı iletişim bilgileri' : 'the contact details on the business’s join page',
  };
}

/** Takes out what a missing detail stands in: its line in a list, "(…)" after a word, a short "Address: …." sentence. */
function withoutDetail(text: string, name: string): string {
  const mark = `\\{\\{${name}\\}\\}`;
  return text
    .replace(new RegExp(`^[-*] [^\\n]*${mark}[^\\n]*(?:\\n|$)`, 'gm'), '')
    .replace(new RegExp(` \\(${mark}\\)`, 'g'), '')
    .replace(new RegExp(` [^.:\\n]+: ${mark}\\.`, 'g'), '');
}

/** The text with the details in place, and without the places of the ones that are empty. */
export function fillLegalText(text: string, vars: Record<string, string>): string {
  const missing = Object.keys(vars).filter((name) => vars[name] === '');
  return substituteLegalVariables(missing.reduce(withoutDetail, text), vars);
}

export async function loadLoyaltyLegal(
  key: LegalDocumentKey,
  locale: LegalLocale,
  business?: LegalBusinessInfo | null,
): Promise<LegalDocumentSnapshot> {
  const doc = await loadActiveLegalDocumentRendered(key, locale);
  const vars = business ? businessLegalVars(business, locale, key) : genericBusinessVars(locale, key);
  return {
    ...doc,
    title: fillLegalText(doc.title, vars),
    description: fillLegalText(doc.description, vars),
    content: fillLegalText(doc.content, vars),
  };
}
