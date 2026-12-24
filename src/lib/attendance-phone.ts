/**
 * The phone of a staff member (CLAUDE.md §68), used for one thing: sending
 * them their number over WhatsApp. A number with a digit missing or too many
 * opens a chat with nobody, so it is refused while the owner still has it in
 * front of them. Pure and client-safe: form, pasted list and API ask here.
 */
import { formatPhoneForDisplay, normalizePhone } from '@/lib/loyalty';

/** "0532 123 45 67" → "+905321234567"; null = not a number somebody can be reached at. */
export function staffPhone(raw: string): string | null {
  const text = raw.trim();
  const digits = text.replace(/\D/g, '');
  // Without a country code it is a Turkish number: ten digits, with or without the 0 or the 90 in front.
  if (!/^(?:\+|00)/.test(text)) return /^(?:90|0)?([2-5]\d{9})$/.test(digits) ? `+90${digits.slice(-10)}` : null;
  const phone = normalizePhone(text);
  if (!phone || phone.startsWith('+0')) return null;
  return phone.startsWith('+90') && !/^\+90[2-5]\d{9}$/.test(phone) ? null : phone;
}

/** "+905321234567" → "0532 123 45 67", the way people in Türkiye say, type and look for it. */
export const staffPhoneText = (phone: string | null | undefined): string => formatPhoneForDisplay(phone).replace(/^\+90 /, '0');
