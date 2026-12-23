import type { ReactElement, ReactNode } from 'react';
import { legalLinkHref } from './public-pages';

/**
 * Hukuki metin gövdesini React element ağacına çevirir. Tam markdown
 * değil — sadece şu primitive'leri tanır:
 *
 *   ## H2 başlığı           → <h2 id="slug">  (hover anchor link)
 *   ### H3 başlığı          → <h3 id="slug">  (hover anchor link)
 *   "- " bullet liste       → <ul><li>
 *   "1. " numbered liste    → <ol><li>
 *   | a | b | + |---|---|   → <table>  (ilk satır başlık)
 *   `**bold**` inline       → <strong>
 *   `'inline-term'`         → <code>          (tek-tırnak içine alınmış teknik terim)
 *   `[metin](/yol)`         → <a href="/{locale}/yol">  (yalnız site içi yol)
 *   Boş satır               → yeni paragraf
 *
 * Öğeler sınıfsız çıkar; görünümü saran sınıf verir: panel ön izlemesi ve
 * işletme sayfaları `.prose-legal`, site `.rt-prose.rt-legal`.
 *
 * XSS açısından güvenli: kullanıcı içeriği değil, admin yazar; React default
 * escape eder. Inline regex'ler eşleşmeyen kalıbı düz metin olarak bırakır.
 *
 * Anchor slug'ları stable: sadece içerik değişirse değişir. Aynı başlığın
 * sayfada birden fazla geçmesi olasılığı düşük; çakışma olursa "-2" suffix
 * eklenir. ID değeri client-side scroll target ve copy-link icon için.
 */

// Tek tırnak çevreli teknik terim ('user_token', 'admin_token' gibi).
// Boş tırnak ('') ve apostrof'u (don't, it's) yutmamak için içerik
// en az 1 karakter, sadece [\w-]+ kabul edilir; tipik teknik terimler.
//
// `[metin](/yol)` — site içi bağlantı. Şablonlar locale'siz yol yazar
// (`/gizlilik`); burada aktif locale ile önek alır. Eskiden bu kalıp
// tanınmıyordu ve sayfada ham "[Gizlilik Politikası](/gizlilik)" metni
// görünüyordu.
const INLINE_PATTERN = /(\*\*[^*\n]+?\*\*|'[\w-]+'|\[[^\]\n]+\]\(\/[a-z0-9-]*\))/g;
const LINK_TOKEN = /^\[([^\]\n]+)\]\((\/[a-z0-9-]*)\)$/;

function renderInline(text: string, baseKey: string, locale: 'tr' | 'en'): ReactNode[] {
  const out: ReactNode[] = [];
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  // reset lastIndex for stateful global regex
  INLINE_PATTERN.lastIndex = 0;
  while ((m = INLINE_PATTERN.exec(text)) !== null) {
    if (m.index > lastIdx) {
      out.push(text.slice(lastIdx, m.index));
    }
    const token = m[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      out.push(
        <strong key={`${baseKey}-strong-${i++}`}>{token.slice(2, -2)}</strong>,
      );
    } else if (token.startsWith("'") && token.endsWith("'")) {
      out.push(<code key={`${baseKey}-code-${i++}`}>{token.slice(1, -1)}</code>);
    } else if (LINK_TOKEN.test(token)) {
      const [, label, path] = token.match(LINK_TOKEN)!;
      out.push(
        <a key={`${baseKey}-link-${i++}`} href={legalLinkHref(path, locale)}>
          {label}
        </a>,
      );
    } else {
      out.push(token);
    }
    lastIdx = m.index + token.length;
  }
  if (lastIdx < text.length) {
    out.push(text.slice(lastIdx));
  }
  return out;
}

const TABLE_RULE = /^\|(\s*:?-{3,}:?\s*\|)+\s*$/;

/** A row of cells followed by the |---|---| line: a table starts here. */
function startsTable(lines: string[], i: number): boolean {
  return lines[i].startsWith('|') && TABLE_RULE.test(lines[i + 1] ?? '');
}

function tableCells(line: string): string[] {
  return line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
}

function slugify(input: string): string {
  return input
    .toLocaleLowerCase('tr-TR')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

interface HeadingMeta {
  level: 2 | 3;
  text: string;
  id: string;
}

export interface RenderLegalResult {
  blocks: ReactElement[];
  headings: HeadingMeta[];
}

export function renderLegalContent(content: string, locale: 'tr' | 'en' = 'tr'): ReactElement[] {
  return renderLegalContentWithToc(content, locale).blocks;
}

export function renderLegalContentWithToc(
  content: string,
  locale: 'tr' | 'en' = 'tr',
): RenderLegalResult {
  const blocks: ReactElement[] = [];
  const headings: HeadingMeta[] = [];
  const usedIds = new Map<string, number>();
  const lines = content.split('\n');

  const ensureUniqueId = (raw: string): string => {
    const base = slugify(raw) || 'section';
    const count = usedIds.get(base) ?? 0;
    usedIds.set(base, count + 1);
    return count === 0 ? base : `${base}-${count + 1}`;
  };

  let i = 0;
  let key = 0;
  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === '') {
      i++;
      continue;
    }

    if (line.startsWith('## ')) {
      const text = line.slice(3).trim();
      const id = ensureUniqueId(text);
      headings.push({ level: 2, text, id });
      blocks.push(
        <h2 key={`h2-${key++}`} id={id}>
          {renderInline(text, `h2-${id}`, locale)}
          {/* The '#' is drawn by CSS (::before) so it never becomes part of
              the heading text that search engines and screen readers read. */}
          <a
            href={`#${id}`}
            aria-label={locale === 'en' ? `Link to the section “${text}”` : `${text} bölümüne bağlantı`}
            className="legal-anchor"
          />
        </h2>,
      );
      i++;
      continue;
    }

    if (line.startsWith('### ')) {
      const text = line.slice(4).trim();
      const id = ensureUniqueId(text);
      headings.push({ level: 3, text, id });
      blocks.push(
        <h3 key={`h3-${key++}`} id={id}>
          {renderInline(text, `h3-${id}`, locale)}
          <a
            href={`#${id}`}
            aria-label={locale === 'en' ? `Link to the subsection “${text}”` : `${text} alt bölümüne bağlantı`}
            className="legal-anchor"
          />
        </h3>,
      );
      i++;
      continue;
    }

    // Bullet list (- ...)
    if (line.startsWith('- ')) {
      const items: string[] = [];
      while (i < lines.length && lines[i].startsWith('- ')) {
        items.push(lines[i].slice(2).trim());
        i++;
      }
      blocks.push(
        <ul key={`ul-${key++}`}>
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ul-${key}-${idx}`, locale)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Numbered list (1. ... / 2. ...) — ardışık ve `\d+\. ` ile başlayan satırlar.
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\d+\.\s+/, '').trim());
        i++;
      }
      blocks.push(
        <ol key={`ol-${key++}`}>
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ol-${key}-${idx}`, locale)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    if (startsTable(lines, i)) {
      const head = tableCells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].startsWith('|')) {
        rows.push(tableCells(lines[i]));
        i++;
      }
      const id = `table-${key++}`;
      blocks.push(
        <div key={id} className="legal-table">
          <table>
            <thead>
              <tr>
                {head.map((cell, c) => (
                  <th key={c} scope="col">
                    {renderInline(cell, `${id}-h-${c}`, locale)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => (
                    <td key={c}>{renderInline(cell, `${id}-${r}-${c}`, locale)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Paragraph — boş olmayan ardışık satırları birleştir
    const paraLines: string[] = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].startsWith('## ') &&
      !lines[i].startsWith('### ') &&
      !lines[i].startsWith('- ') &&
      !/^\d+\.\s+/.test(lines[i]) &&
      !startsTable(lines, i)
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    const para = paraLines.join(' ');
    blocks.push(
      <p key={`p-${key++}`}>
        {renderInline(para, `p-${key}`, locale)}
      </p>,
    );
  }

  return { blocks, headings };
}
