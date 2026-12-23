import type { LegalDocumentKey, LegalLocale } from './keys';

/**
 * Where each legal document lives on the public site. One list for the
 * routes, the "other legal texts" index at the end of every document, the
 * links inside documents and the cache refresh after an admin edit; these
 * used to be separate maps and had drifted apart (an edit to the terms never
 * refreshed /terms).
 */
export type LegalPageGroup = 'use' | 'privacy' | 'purchase' | 'customer';

interface LegalPublicPage {
  key: LegalDocumentKey;
  slug: Record<LegalLocale, string>;
  group: LegalPageGroup;
}

const same = (slug: string): Record<LegalLocale, string> => ({ tr: slug, en: slug });

export const LEGAL_PUBLIC_PAGES: readonly LegalPublicPage[] = [
  { key: 'kullanim-sartlari', slug: same('terms'), group: 'use' },
  { key: 'kullanim-sozlesmesi', slug: same('kullanim-sozlesmesi'), group: 'use' },
  { key: 'kabul-edilebilir-kullanim', slug: same('kabul-edilebilir-kullanim'), group: 'use' },
  { key: 'icerik-moderasyon', slug: same('icerik-moderasyon'), group: 'use' },
  { key: 'gizlilik-politikasi', slug: { tr: 'gizlilik', en: 'privacy' }, group: 'privacy' },
  { key: 'kvkk-aydinlatma', slug: same('kvkk'), group: 'privacy' },
  { key: 'cerez-politikasi', slug: same('cookie'), group: 'privacy' },
  { key: 'acik-riza', slug: same('acik-riza'), group: 'privacy' },
  { key: 'ticari-ileti', slug: same('ticari-ileti'), group: 'privacy' },
  { key: 'veri-isleyici-sozlesmesi', slug: same('veri-isleyici-sozlesmesi'), group: 'privacy' },
  { key: 'veri-ihlali-mudahale', slug: same('veri-ihlali-mudahale'), group: 'privacy' },
  { key: 'mesafeli-hizmet-sozlesmesi', slug: same('mesafeli-hizmet-sozlesmesi'), group: 'purchase' },
  { key: 'iade-iptal-politikasi', slug: same('iade-iptal-politikasi'), group: 'purchase' },
  { key: 'musteri-hesabi-kosullari', slug: same('musteri-hesabi-kosullari'), group: 'customer' },
  { key: 'musteri-hesabi-aydinlatma', slug: same('musteri-hesabi-aydinlatma'), group: 'customer' },
  { key: 'sadakat-uyelik-kosullari', slug: same('sadakat-uyelik-kosullari'), group: 'customer' },
  { key: 'sadakat-aydinlatma', slug: same('sadakat-aydinlatma'), group: 'customer' },
  { key: 'sadakat-isletme-eki', slug: same('sadakat-isletme-eki'), group: 'customer' },
  { key: 'mesai-aydinlatma', slug: same('mesai-aydinlatma'), group: 'privacy' },
];

export const LEGAL_PAGE_GROUPS: readonly { id: LegalPageGroup; title: Record<LegalLocale, string> }[] = [
  { id: 'use', title: { tr: 'Kullanım', en: 'Using Buaze' } },
  { id: 'privacy', title: { tr: 'Kişisel veriler', en: 'Personal data' } },
  { id: 'purchase', title: { tr: 'Satın alma', en: 'Purchases' } },
  { id: 'customer', title: { tr: 'Sadakat ve müşteri hesabı', en: 'Loyalty and customer accounts' } },
];

const BY_KEY = new Map(LEGAL_PUBLIC_PAGES.map((page) => [page.key, page]));

/** Path under /{locale}, e.g. '/gizlilik' in Turkish and '/privacy' in English. */
export function legalPagePath(key: LegalDocumentKey, locale: LegalLocale): string {
  return `/${BY_KEY.get(key)?.slug[locale] ?? key}`;
}

/**
 * Full path for a link written inside a document. Documents name each other
 * by key or by either language's slug (`/kullanim-sartlari`, `/gizlilik`);
 * anything else is an ordinary page of the site. The result always starts with
 * the language, and what an admin typed is encoded, so it cannot become an
 * outside address or a script.
 */
export function legalLinkHref(path: string, locale: LegalLocale): string {
  const name = path.replace(/^\//, '');
  const page = LEGAL_PUBLIC_PAGES.find((item) => item.key === name || item.slug.tr === name || item.slug.en === name);
  if (page) return `/${locale}/${page.slug[locale]}`;
  return `/${locale}${name ? `/${encodeURI(name)}` : ''}`;
}
