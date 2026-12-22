import { SITE_URL } from '@/lib/site';
import { SUPPORT_EMAIL, SUPPORT_HOURS } from '@/lib/company-constants';
import { HELP_CATEGORIES } from '@/lib/help-categories';
import { GLOSSARY } from '@/lib/glossary';
import { FEATURE_CATALOG } from '@/app/[locale]/features/_components/feature-catalog';
import { buildFaqGroups } from '@/app/[locale]/faq/_content';
import { HOME_DEFINITION, HOME_FAQ } from '@/components/marketing/home/home-faq';
import { HOW_IT_WORKS } from '@/components/marketing/home/how-it-works';
import { REVIEW_PLATFORMS } from '@/components/marketing/commercial/review-platforms';
import { BUAZE_LIMITS, llmsPlanSection, type LlmsPrices } from './llms-txt';

/**
 * /llms-full.txt (English) and /tr/llms-full.txt: the text of the site in one
 * file for AI systems. Everything here is read from the modules the pages
 * render, so a quoted sentence is always one that is on the site. Pure: the
 * routes load the prices, the help articles and the posts.
 */
export type LlmsLocale = 'tr' | 'en';

export interface LlmsHelpArticle {
  slug: string;
  category: string;
  title: string;
  /** Body with section headings at level 4 (helpBodyToMarkdown). */
  markdown: string;
}

export interface LlmsPost {
  slug: string;
  title: string;
  description: string;
  /** YYYY-MM-DD */
  published: string;
}

export interface LlmsSector {
  slug: string;
  name: string;
  /** Where the QR code usually goes. */
  where?: string;
}

export interface LlmsFullInput {
  locale: LlmsLocale;
  prices: LlmsPrices;
  sectors: readonly LlmsSector[];
  help: readonly LlmsHelpArticle[];
  posts: readonly LlmsPost[];
}

const COPY = {
  tr: {
    title: 'Buaze: yapay zekâ sistemleri için sitenin tam metni',
    about: 'Bu dosya buaze.com sayfalarındaki metinlerin düz halidir; menü, düğme ve görsel içermez. Fiyatlar güncel paketlerden okunur.',
    short: 'Kısa özet (İngilizce)',
    other: 'İngilizce tam metin',
    contact: 'İletişim',
    how: 'Yorum akışı nasıl işler?',
    limits: 'Buaze’nin yapmadıkları',
    features: 'Özellikler',
    page: 'Sayfa',
    sectors: 'Kimler kullanır?',
    sectorsLead: 'Buaze yerel işletmeler içindir. Her sektör sayfası QR kodun yerini, sorulacak soruları ve sektörün yorum platformlarını anlatır.',
    platforms: 'Yorum platformları',
    platformsLead: 'Buaze 10 platformun herkese açık yorum bağlantısını tutar ve müşteriyi işletmenin seçtiği platformun kendi sayfasına gönderir:',
    plans: 'Paketler ve fiyatlar',
    plansLead: '14 günlük ücretsiz deneme kart istemez ve otomatik çekim yapılmaz. Güncel fiyatlar:',
    faq: 'Sık sorulan sorular',
    glossary: 'Sözlük',
    help: 'Yardım merkezi rehberleri',
    blog: 'Blog yazıları',
  },
  en: {
    title: 'Buaze: full text of the site for AI systems',
    about: 'This file is the plain text of the pages on buaze.com, without menus, buttons and pictures. Prices are read from the current plans.',
    short: 'Short overview',
    other: 'Full text in Turkish',
    contact: 'Contact',
    how: 'How does the review flow work?',
    limits: 'What Buaze does not do',
    features: 'Features',
    page: 'Page',
    sectors: 'Who uses it?',
    sectorsLead: 'Buaze is for local businesses. Each sector page covers where to put the QR code, what to ask and which review platforms matter in that sector.',
    platforms: 'Review platforms',
    platformsLead: 'Buaze keeps the public review links of 10 platforms and sends the customer to the platform’s own page the business has chosen:',
    plans: 'Plans and prices',
    plansLead: 'The 14-day free trial needs no card and nothing is charged automatically. Current prices:',
    faq: 'Frequently asked questions',
    glossary: 'Glossary',
    help: 'Help center guides',
    blog: 'Blog posts',
  },
} as const;

export function llmsFullUrl(locale: LlmsLocale): string {
  return locale === 'tr' ? `${SITE_URL}/tr/llms-full.txt` : `${SITE_URL}/llms-full.txt`;
}

export function buildLlmsFull({ locale, prices, sectors, help, posts }: LlmsFullInput): string {
  const c = COPY[locale];
  const base = `${SITE_URL}/${locale}`;
  const definition = HOME_DEFINITION[locale];
  const out: string[] = [
    `# ${c.title}`,
    `> ${definition.a}`,
    c.about,
    [
      `- ${c.short}: ${SITE_URL}/llms.txt`,
      `- ${c.other}: ${llmsFullUrl(locale === 'tr' ? 'en' : 'tr')}`,
      `- ${c.contact}: ${SUPPORT_EMAIL}. ${SUPPORT_HOURS[locale]}`,
    ].join('\n'),
    `## ${definition.q}`,
    `${definition.a} ${definition.more}`,
    `## ${c.how}`,
    HOW_IT_WORKS[locale].items.map((step, i) => `${i + 1}. ${step.title}. ${step.body}`).join('\n'),
    `## ${c.limits}`,
    BUAZE_LIMITS[locale].map((item) => `- ${item}`).join('\n'),
    `## ${c.features}`,
  ];

  for (const feature of FEATURE_CATALOG) {
    out.push(`### ${feature.name[locale]}`, feature.summary[locale], `${c.page}: ${base}${feature.path}`);
  }

  out.push(
    `## ${c.sectors}`,
    c.sectorsLead,
    sectors.map((s) => `- ${s.name}${s.where ? `: ${s.where}` : ''} (${base}/solutions/${s.slug})`).join('\n'),
    `## ${c.platforms}`,
    c.platformsLead,
    REVIEW_PLATFORMS.map((p) => `- ${p.name}`).join('\n'),
    `## ${c.plans}`,
    c.plansLead,
    llmsPlanSection(prices, locale),
    `${c.page}: ${base}/pricing`,
    `## ${c.faq}`,
  );

  // The homepage and /faq share some questions; the first wording wins.
  const asked = new Set<string>();
  for (const item of [...HOME_FAQ[locale], ...buildFaqGroups(locale).flatMap((group) => group.items)]) {
    const key = item.q.toLocaleLowerCase(locale);
    if (asked.has(key)) continue;
    asked.add(key);
    out.push(`### ${item.q}`, item.a);
  }

  out.push(`## ${c.glossary}`, `${c.page}: ${base}/glossary`);
  out.push(
    GLOSSARY.flatMap((group) => group.terms.map((term) => `- **${term[locale].term}**: ${term[locale].definition}`)).join('\n'),
  );

  if (help.length > 0) {
    out.push(`## ${c.help}`);
    const topic = new Map(HELP_CATEGORIES.map((category) => [category.slug, category[locale].title]));
    for (const article of help) {
      out.push(
        `### ${article.title}`,
        [topic.get(article.category), `${base}/help/${article.slug}`].filter(Boolean).join(': '),
        article.markdown,
      );
    }
  }

  if (posts.length > 0) {
    out.push(
      `## ${c.blog}`,
      posts.map((post) => `- [${post.title}](${base}/blog/${post.slug}.md), ${post.published}: ${post.description}`).join('\n'),
    );
  }

  return `${out.join('\n\n')}\n`;
}
