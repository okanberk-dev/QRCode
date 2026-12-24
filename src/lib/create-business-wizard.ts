import { getSectorPlatforms } from '@/lib/sector-platforms';

/** The API takes 60; six are kept for "-" and a random ending. */
const SLUG_MAX = 54;

export function isValidBusinessSlug(slug: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

export function getCreateBusinessPlatformIds(category: string): string[] {
  return Array.from(getSectorPlatforms(category));
}

/** "Kahve Durağı Moda" → "kahve-duragi-moda"; empty when nothing usable is left. */
export function businessSlugFrom(name: string): string {
  const slug = name
    .toLocaleLowerCase('tr')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug.slice(0, SLUG_MAX).replace(/-+$/, '');
}

/**
 * Page addresses to try for a new business, in order: the name, then the name
 * with a number while the address is taken, and a random ending as the last
 * resort. The owner is never asked; the address can be changed in the settings.
 */
export function businessSlugCandidates(name: string, random: () => number = Math.random): string[] {
  const base = businessSlugFrom(name) || 'isletme';
  const tail = Math.floor(random() * 36 ** 5)
    .toString(36)
    .padStart(5, '0');
  const list = [2, 3, 4, 5].map((n) => `${base}-${n}`);
  return base === 'isletme' ? [`${base}-${tail}`] : [base, ...list, `${base}-${tail}`];
}
