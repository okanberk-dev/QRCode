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

export function businessLegalVars(b: LegalBusinessInfo, locale: LegalLocale, key?: LegalDocumentKey): Record<string, string> {
  const tr = locale !== 'en';
  const contact = [b.portal.legalEmail, b.phone].map(plainLegalValue).filter(Boolean).join(' · ');
  // Staff ask the people they work for, customers ask at the counter.
  const ask =
    key === 'mesai-aydinlatma'
      ? genericBusinessVars(locale, key).ISLETME_ILETISIM
      : tr
        ? 'işletmenin kasası ve iletişim bilgileri'
        : 'the business’s counter and contact details';
  return {
    ISLETME_ADI: plainLegalValue(b.portal.legalName) || plainLegalValue(b.name) || (tr ? 'İşletme' : 'The business'),
    ISLETME_ADRESI:
      plainLegalValue(b.portal.legalAddress) || plainLegalValue(b.address) || (tr ? 'İşletmenin adresi' : 'the business’s address'),
    ISLETME_ILETISIM: contact || ask,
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

export async function loadLoyaltyLegal(
  key: LegalDocumentKey,
  locale: LegalLocale,
  business?: LegalBusinessInfo | null,
): Promise<LegalDocumentSnapshot> {
  const doc = await loadActiveLegalDocumentRendered(key, locale);
  const vars = business ? businessLegalVars(business, locale, key) : genericBusinessVars(locale, key);
  return {
    ...doc,
    title: substituteLegalVariables(doc.title, vars),
    description: substituteLegalVariables(doc.description, vars),
    content: substituteLegalVariables(doc.content, vars),
  };
}
