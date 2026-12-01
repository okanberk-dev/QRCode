import { parsePriceInput } from '@/lib/format';

/**
 * The ROI calculator's own monthly cost field (shown when no plan prices
 * load), read in major units: TL on the Turkish page, USD on the English one,
 * the same unit as plan prices and everything the server, the PDF and both
 * e-mails show (src/lib/roi/roi-model.ts). parsePriceInput returns minor units
 * (kuruş / cents), so the result is divided by 100: "999" → 999, not 99900.
 * Accepts "1.250" (TR thousands) and "1,250.50" (EN). Empty or invalid → null.
 */
export function parseRoiCustomCost(text: string): number | null {
  if (text.trim() === '') return null;
  const minor = parsePriceInput(text);
  return minor === null ? null : minor / 100;
}
