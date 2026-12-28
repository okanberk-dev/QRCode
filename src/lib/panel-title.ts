import type { Metadata } from 'next';

/**
 * `generateMetadata` of a panel page: its name in the tab ("Yorumlar | Buaze",
 * the suffix comes from the root template) and no indexing.
 *
 *   export const generateMetadata = panelTitle('Yorumlar', 'Reviews');
 */
export function panelTitle(tr: string, en: string) {
  return async ({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> => ({
    title: (await params).locale === 'en' ? en : tr,
    robots: { index: false, follow: false },
  });
}
