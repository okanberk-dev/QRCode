import type { Metadata } from 'next';
import LegalDocumentPage from '@/components/marketing/LegalDocumentPage';
import type { LegalDocumentKey } from '@/lib/legal/keys';
import { loadActiveLegalDocument } from '@/lib/legal/loader';
import { genericBusinessVars, loadLoyaltyLegal } from '@/lib/legal/loyalty-legal';
import { legalPagePath } from '@/lib/legal/public-pages';
import { loadLegalVariableMap, substituteLegalVariables } from '@/lib/legal/variables';
import { metaDescription } from '@/lib/seo/meta-description';
import { buildPageMetadata, type PageLocale } from '@/lib/seo/page';

type LegalPageParams = { params: Promise<{ locale: string }> };

const pageLocale = (value: string): PageLocale => (value === 'en' ? 'en' : 'tr');

/**
 * The summary for search results. The document names the company by its full
 * registered name, which alone fills a third of a result; here the brand is
 * enough.
 */
async function searchDescription(key: LegalDocumentKey, locale: PageLocale): Promise<string> {
  const [doc, vars] = await Promise.all([loadActiveLegalDocument(key, locale), loadLegalVariableMap()]);
  const summary = substituteLegalVariables(doc.description, { ...vars, ...genericBusinessVars(locale, key), COMPANY_NAME: 'Buaze' }).trim();
  // One-line summaries leave half of the space in a search result empty.
  const more = locale === 'tr' ? 'Metnin tamamını bu sayfada okuyabilir ve yazdırabilirsiniz.' : 'Read the full text on this page or print it.';
  return metaDescription(summary.length < 110 ? `${summary.replace(/[.\s]*$/, '.')} ${more}` : summary);
}

/**
 * Metadata and page of one legal document. A route file is:
 *
 *   const route = legalRoute('kvkk-aydinlatma');
 *   export const revalidate = 86400;
 *   export const generateMetadata = route.generateMetadata;
 *   export default route.Page;
 */
export function legalRoute(key: LegalDocumentKey) {
  /**
   * The published text. When the database cannot be read this throws, so that
   * Next.js keeps the page it has instead of caching the built-in wording.
   */
  async function load(locale: PageLocale) {
    const [doc, description] = await Promise.all([loadLoyaltyLegal(key, locale), searchDescription(key, locale)]);
    if (doc.readFailed) throw new Error(`Legal text could not be read: ${key} (${locale})`);
    return { doc, description };
  }

  async function generateMetadata({ params }: LegalPageParams): Promise<Metadata> {
    const locale = pageLocale((await params).locale);
    const { doc, description } = await load(locale);
    const tr = `/tr${legalPagePath(key, 'tr')}`;
    const en = `/en${legalPagePath(key, 'en')}`;
    return {
      ...buildPageMetadata({ locale, path: legalPagePath(key, locale), title: doc.title, description }),
      // The privacy policy has its own address in each language.
      alternates: { canonical: locale === 'tr' ? tr : en, languages: { tr, en, 'x-default': tr } },
    };
  }

  async function Page({ params }: LegalPageParams) {
    const locale = pageLocale((await params).locale);
    const { doc, description } = await load(locale);
    return <LegalDocumentPage locale={locale} documentKey={key} doc={doc} metaDescription={description} />;
  }

  return { generateMetadata, Page };
}
