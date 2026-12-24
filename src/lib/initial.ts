/**
 * The letter in a name circle. A Turkish "i" becomes "İ": `toUpperCase()` alone gives
 * "İpek" and "ilkay" two different letters. Names are Turkish in every panel language.
 */
export function initialOf(name: string | null | undefined, fallback = '?'): string {
  const first = [...(name ?? '').trim()][0];
  return first ? first.toLocaleUpperCase('tr-TR') : fallback;
}
