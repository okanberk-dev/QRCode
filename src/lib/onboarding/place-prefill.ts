// Onboarding prefill from a Google Places search row (pure, client-safe).
//
// The owner picks their listing in the first onboarding step; we prefill the
// city and guess the sector from Google's category. The owner can change both
// (the prefilled values become their own business data, same rule as the
// "Yeni işletme" page, CLAUDE.md §38.236).

import type { SectorOptionId } from '@/lib/sectors';

const COUNTRY_SEGMENTS = new Set(['türkiye', 'turkiye', 'turkey', 'tr']);

/**
 * City of a Turkish Google address ("…, 34710 Kadıköy/İstanbul, Türkiye" →
 * "İstanbul"). Other formats return null; the city is optional.
 */
export function cityFromAddress(address: string | null | undefined): string | null {
  if (typeof address !== 'string') return null;
  const segments = address
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length === 0) return null;
  if (COUNTRY_SEGMENTS.has(segments[segments.length - 1]!.toLocaleLowerCase('tr'))) segments.pop();
  const last = segments[segments.length - 1];
  if (!last || !last.includes('/')) return null;
  const city = last.slice(last.lastIndexOf('/') + 1).trim();
  if (city.length < 2 || city.length > 60 || /\d/.test(city)) return null;
  return city;
}

// Checked in order: the first sector with a matching keyword wins. Short words
// match whole words only ("bar" must not match "barber"); longer ones also
// match Turkish suffixed forms ("restoranı", "oteli"). Multi-word entries
// match as a phrase.
const SECTOR_KEYWORDS: ReadonlyArray<readonly [SectorOptionId, readonly string[]]> = [
  ['fitness', ['spor salonu', 'fitness', 'gym', 'pilates', 'yoga', 'crossfit']],
  ['otel', ['otel', 'hotel', 'pansiyon', 'hostel', 'motel', 'resort', 'tatil köyü', 'konaklama', 'apart']],
  // Stems where Turkish softens the last consonant (klinik → kliniği, butik → butiği).
  ['klinik', ['klini', 'clinic', 'diş hekimi', 'dişçi', 'dentist', 'dental', 'doktor', 'doctor', 'hastane', 'hospital', 'veteriner', 'veterinary', 'tıp merkezi', 'medical', 'polikl', 'eczane', 'pharmacy']],
  ['hukuk', ['avukat', 'hukuk', 'lawyer', 'law firm', 'attorney', 'noter']],
  ['spa', ['spa', 'kuaför', 'berber', 'güzellik', 'beauty', 'hair', 'barber', 'nail', 'masaj', 'massage', 'cilt bakım']],
  ['egitim', ['okul', 'school', 'kurs', 'course', 'akademi', 'academy', 'eğitim', 'education', 'dershane', 'kreş', 'üniversite', 'university']],
  // Before retail: "coffee shop" is a café, not a store.
  ['restoran', ['restoran', 'restaurant', 'lokanta', 'kafe', 'cafe', 'café', 'kahve', 'coffee', 'bistro', 'meyhane', 'pizza', 'burger', 'kebap', 'kebab', 'döner', 'pastane', 'fırın', 'bakery', 'bar', 'pub', 'steakhouse', 'yemek', 'balık', 'tatlı', 'çay bahçesi']],
  ['perakende', ['mağaza', 'store', 'shop', 'market', 'butik', 'butiğ', 'boutique', 'giyim', 'clothing', 'çiçekçi', 'florist', 'kitabevi', 'bookstore', 'süpermarket', 'supermarket']],
];

function normalizeWords(value: string): string {
  return ` ${value
    .toLocaleLowerCase('tr')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;
}

/** Sector option id for a Google category such as "Kafe" or "Diş Kliniği"; null when unclear. */
export function guessSectorFromCategory(category: string | null | undefined): SectorOptionId | null {
  if (typeof category !== 'string' || !category.trim()) return null;
  const text = normalizeWords(category);
  const words = text.trim().split(' ');
  for (const [sector, keywords] of SECTOR_KEYWORDS) {
    for (const keyword of keywords) {
      if (keyword.includes(' ')) {
        if (text.includes(` ${keyword} `)) return sector;
      } else if (words.some((w) => w === keyword || (keyword.length >= 4 && w.startsWith(keyword)))) {
        return sector;
      }
    }
  }
  return null;
}
