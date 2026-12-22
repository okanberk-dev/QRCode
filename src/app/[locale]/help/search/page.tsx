import type { Metadata } from 'next';
import { Suspense } from 'react';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import HelpSearchBar from '@/components/marketing/HelpSearchBar';
import { PageHead } from '@/components/marketing/ritim/blocks';
import type { Locale } from '@/lib/translations';
import { CATEGORY_BY_SLUG, HELP_CATEGORIES } from '@/lib/help-categories';
import { normalizeHelpSearchText } from '@/lib/help-search';
import HelpSupportCta from '../_components/HelpSupportCta';
import HelpTopicGrid from '../_components/HelpTopicGrid';
import HelpSearchResults, {
  HelpSearchQueryBar,
  type HelpSearchEntry,
  type HelpSearchTopic,
} from '../_components/HelpSearchResults';
import { countByCategory, helpLabels, loadHelpArticleList } from '../_lib/help-data';

/**
 * /help/search — static page (no searchParams on the server, §35.12.3).
 * The query is read on the client from ?q= and matched against the index
 * built here. Not indexed (robots noindex); robots.txt also disallows ?q=.
 */

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const isTr = locale !== 'en';
  return {
    title: isTr ? 'Yardım merkezinde arama: rehber ve yanıt bulun' : 'Help center search: find guides and answers',
    description: isTr
      ? 'Buaze yardım merkezindeki rehberlerde arama yapın: kurulum, QR kodları, yorum yönetimi, platform bağlantıları, ekip, faturalandırma ve KVKK konuları.'
      : 'Search the Buaze help center guides: setup, QR codes, review management, platform links, your team, billing, privacy and data protection topics.',
    robots: { index: false, follow: true },
  };
}

export default async function HelpSearchPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const lang = locale === 'en' ? 'en' : 'tr';
  const labels = helpLabels(lang);

  const list = await loadHelpArticleList(lang);
  const counts = countByCategory(list);
  const entries: HelpSearchEntry[] = list.map((item) => ({
    slug: item.slug,
    categoryTitle: CATEGORY_BY_SLUG[item.category]?.[lang].title ?? '',
    title: item.title,
    excerpt: item.excerpt,
    searchText: item.searchText,
    titleText: normalizeHelpSearchText(item.title),
  }));
  const topics: HelpSearchTopic[] = HELP_CATEGORIES.filter((category) => (counts[category.slug] ?? 0) > 0).map(
    (category) => ({ slug: category.slug, title: category[lang].title, count: counts[category.slug] ?? 0 }),
  );

  const copy = lang === 'tr' ? { h1: 'Yardım merkezinde ara', crumb: 'Arama' } : { h1: 'Search the help center', crumb: 'Search' };

  return (
    <div className="min-h-screen bg-white">
      <MarketingNavbar locale={lang} />
      <main id="main-content">
        <PageHead
          locale={lang}
          crumbs={[{ label: labels.helpCenter, href: `/${lang}/help` }, { label: copy.crumb }]}
          title={copy.h1}
        >
          <Suspense fallback={<HelpSearchBar locale={lang} />}>
            <HelpSearchQueryBar locale={lang} />
          </Suspense>
        </PageHead>

        <section className="rt-container min-h-[320px]">
          {/* Static HTML (and no-JS visitors) get the topic list; the client
              swaps in results once it has read ?q=. */}
          <Suspense fallback={<HelpTopicGrid locale={lang} topics={topics} />}>
            <HelpSearchResults locale={lang} entries={entries} topics={topics} />
          </Suspense>
        </section>

        <div className="rt-container py-[72px] lg:py-[112px]">
          <HelpSupportCta locale={lang} />
        </div>
      </main>
      <MarketingFooter locale={lang} />
    </div>
  );
}
