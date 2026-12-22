import { SITE_URL } from '@/lib/site';
import type { BodyInput } from '@/lib/help-articles';

/**
 * Markdown copies of blog posts and help articles for AI systems
 * (/{locale}/blog/<slug>.md, /{locale}/help/<slug>.md and /llms-full.txt).
 * Pure functions, no database and no React; tests/markdown-export.test.ts.
 *
 * The Markdown carries the article text and nothing else: no menus, no
 * buttons, no pictures of screens. Links are absolute, so a quoted paragraph
 * still points somewhere.
 */

export type MarkdownLocale = 'tr' | 'en';

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, name: string) => {
    if (name[0] === '#') {
      const code = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return ENTITIES[name.toLowerCase()] ?? match;
  });
}

export function absoluteHref(href: string): string {
  return href.startsWith('/') && !href.startsWith('//') ? `${SITE_URL}${href}` : href;
}

interface HtmlNode {
  tag: string;
  attrs: string;
  children: Array<HtmlNode | string>;
}

const VOID_TAGS = new Set(['br', 'img', 'hr']);
/** Elements whose content is never article text; read, then left out of the tree. */
const SKIPPED_TAGS = new Set(['script', 'style', 'svg']);
const BLOCK_TAGS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'blockquote', 'hr', 'div', 'section', 'table', 'root']);

function parseHtml(html: string): HtmlNode {
  const root: HtmlNode = { tag: 'root', attrs: '', children: [] };
  const stack: HtmlNode[] = [root];
  // Comments come first in the pattern, so a tag inside one is never a tag.
  for (const match of html.matchAll(/<!--[\s\S]*?(?:-->|$)|<(\/)?([a-z][a-z0-9]*)\b([^>]*)>|([^<]+|<)/gi)) {
    const top = stack[stack.length - 1];
    if (match[4] !== undefined) {
      top.children.push(match[4]);
      continue;
    }
    if (match[2] === undefined) continue; // a comment
    const tag = match[2].toLowerCase();
    if (match[1]) {
      const open = stack.map((n) => n.tag).lastIndexOf(tag);
      if (open > 0) stack.length = open;
      continue;
    }
    const node: HtmlNode = { tag, attrs: match[3] ?? '', children: [] };
    if (!SKIPPED_TAGS.has(tag)) top.children.push(node);
    if (!VOID_TAGS.has(tag) && !/\/\s*$/.test(node.attrs)) stack.push(node);
  }
  return root;
}

function attr(node: HtmlNode, name: string): string {
  const match = node.attrs.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'));
  return decodeEntities(match?.[1] ?? match?.[2] ?? '').trim();
}

/** Wrap in a Markdown mark, keeping the outer spaces outside of it. */
function mark(text: string, sign: string): string {
  const inner = text.trim();
  if (!inner) return text;
  return `${/^\s/.test(text) ? ' ' : ''}${sign}${inner}${sign}${/\s$/.test(text) ? ' ' : ''}`;
}

function inline(children: HtmlNode['children'], inCode = false): string {
  return children
    .map((child) => {
      if (typeof child === 'string') {
        const text = decodeEntities(child).replace(/\s+/g, ' ');
        // "&lt;b&gt;" is text in the article; decoded as it is, Markdown would read a tag.
        return inCode ? text : text.replace(/<(?=[a-z/!?])/gi, '&lt;');
      }
      switch (child.tag) {
        case 'br':
          return '\n';
        case 'img':
        case 'hr':
          return '';
        case 'strong':
        case 'b':
          return mark(inline(child.children), '**');
        case 'em':
        case 'i':
          return mark(inline(child.children), '*');
        case 'code':
          return mark(inline(child.children, true), '`');
        case 'a': {
          const text = inline(child.children).trim();
          const href = attr(child, 'href');
          return href && text ? `[${text}](${absoluteHref(href)})` : text;
        }
        default:
          return inline(child.children);
      }
    })
    .join('');
}

function tidyInline(children: HtmlNode['children']): string {
  return inline(children)
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .trim();
}

function listItem(node: HtmlNode, bullet: string): string {
  const nested = node.children.filter((c): c is HtmlNode => typeof c !== 'string' && (c.tag === 'ul' || c.tag === 'ol'));
  const own = node.children.filter((c) => typeof c === 'string' || !nested.includes(c));
  const pad = ' '.repeat(bullet.length + 1);
  const lines = [tidyInline(own), ...nested.map(list)].filter(Boolean).join('\n').split('\n');
  return lines.map((line, i) => (i === 0 ? `${bullet} ${line}` : `${pad}${line}`)).join('\n');
}

function list(node: HtmlNode): string {
  const items = node.children.filter((c): c is HtmlNode => typeof c !== 'string' && c.tag === 'li');
  return items.map((item, i) => listItem(item, node.tag === 'ol' ? `${i + 1}.` : '-')).join('\n');
}

function blocks(children: HtmlNode['children'], headingOffset: number): string[] {
  const out: string[] = [];
  let loose: HtmlNode['children'] = [];
  const flush = () => {
    const text = tidyInline(loose);
    if (text) out.push(text);
    loose = [];
  };
  for (const child of children) {
    if (typeof child === 'string' || !BLOCK_TAGS.has(child.tag)) {
      loose.push(child);
      continue;
    }
    flush();
    if (/^h[1-4]$/.test(child.tag)) {
      const text = tidyInline(child.children).replace(/\n/g, ' ');
      const level = Math.min(6, Number(child.tag[1]) + headingOffset);
      if (text) out.push(`${'#'.repeat(level)} ${text}`);
    } else if (child.tag === 'ul' || child.tag === 'ol') {
      const text = list(child);
      if (text) out.push(text);
    } else if (child.tag === 'blockquote') {
      const inner = blocks(child.children, headingOffset).join('\n\n');
      if (inner) out.push(inner.split('\n').map((line) => (line ? `> ${line}` : '>')).join('\n'));
    } else if (child.tag !== 'hr') {
      out.push(...blocks(child.children, headingOffset));
    }
  }
  flush();
  return out;
}

/**
 * Article HTML (the tag list of blog-content.ts) → Markdown. Pictures and the
 * `[[figure:…]]` markers of animated product screens are left out.
 * `headingOffset` pushes headings down when the text sits inside another file.
 */
export function htmlToMarkdown(html: string, headingOffset = 0): string {
  return blocks(parseHtml(html.replace(/\[\[figure:[a-z0-9-]+\]\]/gi, '')).children, headingOffset).join('\n\n');
}

/** The two inline markers of help texts with absolute links. */
function helpInline(text: string): string {
  return text.replace(/\]\((\/[^)\s]*)\)/g, (_m, path: string) => `](${absoluteHref(path)})`);
}

const HELP_LABELS = {
  tr: { summary: 'Kısaca', checklist: 'Kontrol listesi', faq: 'Sık sorulan sorular', note: 'Not' },
  en: { summary: 'In short', checklist: 'Checklist', faq: 'Frequently asked questions', note: 'Note' },
} as const;

/** Structured help article body → Markdown. `level` is the level of its section headings. */
export function helpBodyToMarkdown(body: BodyInput, locale: MarkdownLocale, level = 2): string {
  const labels = HELP_LABELS[locale];
  const h = '#'.repeat(level);
  const sub = '#'.repeat(level + 1);
  const bullets = (items: readonly string[], ordered = false) =>
    items.map((item, i) => `${ordered ? `${i + 1}.` : '-'} ${helpInline(item)}`).join('\n');

  const out: string[] = [helpInline(body.lead)];
  if (body.keyInsight) out.push(`**${labels.summary}:** ${helpInline(body.keyInsight)}`);
  for (const section of body.sections) {
    out.push(`${h} ${section.title}`);
    for (const paragraph of section.paragraphs ?? []) out.push(helpInline(paragraph));
    if (section.items?.length) out.push(bullets(section.items, section.ordered));
  }
  if (body.policyNote) out.push(`**${labels.note}:** ${helpInline(body.policyNote)}`);
  if (body.checklist.length) out.push(`${h} ${labels.checklist}`, bullets(body.checklist));
  if (body.faq.length) {
    out.push(`${h} ${labels.faq}`);
    for (const item of body.faq) out.push(`${sub} ${item.q}`, helpInline(item.a));
  }
  return out.join('\n\n');
}

const DOC_LABELS = {
  tr: { page: 'Sayfa', updated: 'Güncelleme', published: 'Yayın', author: 'Yazan', publisher: 'Yayıncı' },
  en: { page: 'Page', updated: 'Updated', published: 'Published', author: 'Author', publisher: 'Publisher' },
} as const;

export interface MarkdownDocument {
  locale: MarkdownLocale;
  title: string;
  summary: string;
  /** Path of the HTML page, e.g. `/tr/help/quick-start`. */
  path: string;
  updated?: Date;
  published?: Date;
  author?: string;
  body: string;
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** One article as a complete Markdown file: title, summary, facts, text. */
export function markdownDocument(doc: MarkdownDocument): string {
  const labels = DOC_LABELS[doc.locale];
  const facts = [
    `- ${labels.page}: ${SITE_URL}${doc.path}`,
    ...(doc.author ? [`- ${labels.author}: ${doc.author}`] : []),
    ...(doc.published ? [`- ${labels.published}: ${isoDay(doc.published)}`] : []),
    ...(doc.updated ? [`- ${labels.updated}: ${isoDay(doc.updated)}`] : []),
    `- ${labels.publisher}: Buaze (${SITE_URL})`,
  ];
  return [`# ${doc.title}`, ...(doc.summary ? [`> ${doc.summary}`] : []), facts.join('\n'), doc.body].join('\n\n') + '\n';
}

/** Response headers of a Markdown copy: the HTML page stays the canonical one. */
export function markdownHeaders(path: string): Record<string, string> {
  return {
    'Content-Type': 'text/markdown; charset=utf-8',
    Link: `<${SITE_URL}${path}>; rel="canonical"`,
  };
}
