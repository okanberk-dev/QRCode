// "Mavi" — a two-colour menu: one strong colour (ultramarine by default) and
// paper. The business name is the logo, set large in an italic serif;
// everything else is a quiet grotesk, category names in lower case. Photo-led
// categories become square colour cards in a horizontal row, the rest a
// wine-list style list. The renderer lives in src/components/menu/designs/mavi/.
//
// Layout, colours and type follow a Behance UI concept the owner chose
// (2026-12); its name, logo, illustrations and text are not used. The owner's
// name, logo, cover and photos fill those places.

import { BLACK, contrast, ensureAll, mixHex, TEXT_MIN, UI_MIN } from '../menu-palette';
import type { MenuDesignDef, MenuDesignTokens } from './types';

export const MAVI_DEFAULT_ACCENT = '#003FE1';

/** Paper tones (option `paper`). */
export const MAVI_PAPERS = {
  paper: '#FAFAFA',
  cream: '#F5EFE4',
  white: '#FFFFFF',
} as const;

/** Dark ink used on light colour fills (a lime or a yellow), never on paper. */
const FILL_INK = '#0B0B12';

export const MAVI_SANS = "var(--font-inter, system-ui), system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
export const MAVI_SERIF = "var(--font-m-instrument, Georgia), Georgia, 'Times New Roman', serif";

const WORDMARK: Record<string, { font: string; style: 'italic' | 'normal'; weight: string; track: string }> = {
  italic: { font: MAVI_SERIF, style: 'italic', weight: '400', track: '-0.01em' },
  serif: { font: MAVI_SERIF, style: 'normal', weight: '400', track: '-0.015em' },
  sans: { font: MAVI_SANS, style: 'normal', weight: '500', track: '-0.05em' },
};

/**
 * The colour fill (opening, cards, splash) and the text on it. Paper text on
 * the owner's colour when it reads; else the colour darkened a little (at
 * most 30 %) so paper text still reads; else dark ink on the untouched colour
 * (light colours); else the colour darkened until paper text reads.
 */
export function maviFill(accent: string, paper: string): { fill: string; onFill: string; adjusted: boolean } {
  if (contrast(paper, accent) >= TEXT_MIN) return { fill: accent, onFill: paper, adjusted: false };
  for (let i = 1; i <= 15; i += 1) {
    const c = mixHex(accent, BLACK, i / 50);
    if (contrast(paper, c) >= TEXT_MIN) return { fill: c, onFill: paper, adjusted: true };
  }
  if (contrast(FILL_INK, accent) >= TEXT_MIN) return { fill: accent, onFill: FILL_INK, adjusted: false };
  return { fill: ensureAll(accent, [paper], TEXT_MIN, BLACK).color, onFill: paper, adjusted: true };
}

function tokens({ accent, options }: { accent: string; options: Readonly<Record<string, string>> }): MenuDesignTokens {
  const paper = MAVI_PAPERS[options.paper as keyof typeof MAVI_PAPERS] ?? MAVI_PAPERS.paper;
  const fill = maviFill(accent, paper);
  const text = ensureAll(accent, [paper], TEXT_MIN, BLACK);
  const muted = ensureAll(mixHex(text.color, paper, 0.3), [paper], TEXT_MIN, text.color).color;
  const pale = ensureAll(mixHex(text.color, paper, 0.55), [paper], UI_MIN, text.color).color;
  const rule = mixHex(text.color, paper, 0.84);
  const onFillMuted = ensureAll(mixHex(fill.onFill, fill.fill, 0.3), [fill.fill], TEXT_MIN, fill.onFill).color;
  const word = WORDMARK[options.wordmark] ?? WORDMARK.italic;

  return {
    scheme: 'light',
    themeColor: fill.fill,
    accentAdjusted: text.adjusted || fill.adjusted,
    accentText: text.color,
    vars: {
      '--font-heading': 'var(--font-menu-heading)',
      '--font-menu-heading': word.font,
      '--m-font-body': MAVI_SANS,
      '--m-word-style': word.style,
      '--m-word-weight': word.weight,
      '--m-word-track': word.track,
      '--m-case': options.case === 'asis' ? 'none' : 'lowercase',
      '--m-bg': paper,
      '--m-ink': text.color,
      '--m-muted': muted,
      '--m-pale': pale,
      '--m-rule': rule,
      '--m-fill': fill.fill,
      '--m-on-fill': fill.onFill,
      '--m-on-fill-muted': onFillMuted,
      '--m-focus': text.color,
      '--m-nav-h': '52px',
    },
  };
}

export const MAVI: MenuDesignDef = {
  id: 'mavi',
  label: { tr: 'Mavi', en: 'Blue' },
  vibe: { tr: 'Kafe · Şarap barı · Bistro', en: 'Café · Wine bar · Bistro' },
  summary: {
    tr: 'İki renk: güçlü bir renk ve kâğıt. Adınız büyük italik yazıyla, fotoğraflı kategoriler renkli kartlarda.',
    en: 'Two colours: one strong colour and paper. Your name in large italics, photo-led categories on colour cards.',
  },
  defaultAccent: MAVI_DEFAULT_ACCENT,
  options: [
    {
      key: 'paper',
      label: { tr: 'Zemin', en: 'Background' },
      values: [
        { id: 'paper', label: { tr: 'Kırık beyaz', en: 'Off-white' } },
        { id: 'cream', label: { tr: 'Krem', en: 'Cream' } },
        { id: 'white', label: { tr: 'Beyaz', en: 'White' } },
      ],
      default: 'paper',
    },
    {
      key: 'wordmark',
      label: { tr: 'Ad yazısı', en: 'Name style' },
      values: [
        { id: 'italic', label: { tr: 'İtalik', en: 'Italic' } },
        { id: 'serif', label: { tr: 'Düz serif', en: 'Upright serif' } },
        { id: 'sans', label: { tr: 'Sade', en: 'Plain' } },
      ],
      default: 'italic',
    },
    {
      key: 'brand',
      label: { tr: 'Açılışta', en: 'In the opening' },
      hint: { tr: 'Logo seçiliyse açılışta adınızın yerine logonuz görünür.', en: 'With Logo, your logo replaces your name in the opening.' },
      values: [
        { id: 'name', label: { tr: 'İşletme adı', en: 'Business name' } },
        { id: 'logo', label: { tr: 'Logo', en: 'Logo' } },
      ],
      default: 'name',
      needs: 'logo',
    },
    {
      key: 'hero',
      label: { tr: 'Açılış', en: 'Opening' },
      hint: {
        tr: 'Tam ekranda kategoriler açılışın altında listelenir; dokunan kategoriye geçer.',
        en: 'Full screen lists the categories at the bottom of the opening; a tap jumps to one.',
      },
      values: [
        { id: 'full', label: { tr: 'Tam ekran', en: 'Full screen' } },
        { id: 'compact', label: { tr: 'Kısa', en: 'Short' } },
      ],
      default: 'full',
    },
    {
      key: 'items',
      label: { tr: 'Ürünler', en: 'Items' },
      hint: {
        tr: 'Otomatik: ürünlerinin çoğu fotoğraflı kategoriler kart, diğerleri liste olur.',
        en: 'Automatic: categories where most items have a photo become cards, the rest a list.',
      },
      values: [
        { id: 'auto', label: { tr: 'Otomatik', en: 'Automatic' } },
        { id: 'list', label: { tr: 'Liste', en: 'List' } },
        { id: 'cards', label: { tr: 'Kartlar', en: 'Cards' } },
      ],
      default: 'auto',
    },
    {
      key: 'photos',
      label: { tr: 'Fotoğraflar', en: 'Photos' },
      values: [
        { id: 'mono', label: { tr: 'Tek renk', en: 'One colour' } },
        { id: 'natural', label: { tr: 'Doğal renk', en: 'Natural colour' } },
      ],
      default: 'mono',
    },
    {
      key: 'case',
      label: { tr: 'Başlıklar', en: 'Headings' },
      values: [
        { id: 'lower', label: { tr: 'küçük harf', en: 'lower case' } },
        { id: 'asis', label: { tr: 'Yazdığım gibi', en: 'As typed' } },
      ],
      default: 'lower',
    },
  ],
  tokens,
};
