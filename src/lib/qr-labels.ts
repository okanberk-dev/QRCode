// Labels of the rating QR codes: the `table` part of the printed link, shown
// in the QR list, the report, the low-rating e-mail and the CSV file
// (CLAUDE.md §66). Pure and client-safe.

export type QrLabelLocale = 'tr' | 'en';

export const QR_LABEL_MAX = 20;

/** Codes one request may create ("Masa 1" to "Masa 60"). */
export const QR_BATCH_MAX = 60;

/** Letters (Turkish included), digits, space, "-" and "_". */
const LABEL_RE = /^[\p{L}\p{N} _-]+$/u;

/**
 * The label field while someone types: a separator that cannot be used turns
 * into "-", anything else that cannot be used is left out. The space at the
 * end stays, so the next word can follow it.
 */
export function cleanQrLabelInput(value: string): string {
  return value
    .normalize('NFC')
    .replace(/[./\\,;:&+|]+/g, '-')
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .replace(/ {2,}/g, ' ')
    .replace(/^ +/, '')
    .slice(0, QR_LABEL_MAX);
}

/**
 * The label as it is saved. "Masa 4" and "Table 4" are kept as "4": the
 * lists add the word in the reader's language (`qrPointLabel`), so one table
 * never ends up as two rows. Null when nothing is left.
 */
export function normalizeQrLabelText(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const text = cleanQrLabelInput(value).trim();
  if (!text) return null;
  const table = /^(?:masa|table) (\d{1,4})$/i.exec(text);
  return table ? table[1] : text;
}

/**
 * Which spot a label names, to find a code that already exists: "Masa-4"
 * from the days before spaces, "masa 4" and "4" are one table.
 */
export function qrLabelKey(label: string | null | undefined): string {
  const text = (label ?? '').normalize('NFC').trim().toLowerCase();
  const table = /^(?:masa|table)[ _-]?(\d{1,4})$/.exec(text);
  return table ? table[1] : text;
}

/** What the server accepts, older labels ("A1", "Teras-3") included. */
export function isValidQrLabel(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= QR_LABEL_MAX &&
    LABEL_RE.test(value)
  );
}

// ─── a row of codes at once ("Masa 1" to "Masa 20") ──────────────────────

export interface QrBatchPlan {
  /** "Masa", "Teras", "Oda"… Empty means tables. */
  prefix: string;
  from: number;
  to: number;
}

export type QrBatchIssue = 'numbers' | 'order' | 'too_many' | 'too_long';

const isTablePrefix = (prefix: string) => /^(?:masa|table)?$/i.test(prefix.trim());

export function qrBatchIssue(plan: QrBatchPlan): QrBatchIssue | null {
  const { from, to } = plan;
  if (![from, to].every((n) => Number.isInteger(n) && n >= 1 && n <= 9999)) return 'numbers';
  if (to < from) return 'order';
  if (to - from + 1 > QR_BATCH_MAX) return 'too_many';
  if (!isTablePrefix(plan.prefix) && `${cleanQrLabelInput(plan.prefix).trim()} ${to}`.length > QR_LABEL_MAX) return 'too_long';
  return null;
}

/** The labels a plan makes, in order. Empty while the plan has an issue. */
export function qrBatchLabels(plan: QrBatchPlan): string[] {
  if (qrBatchIssue(plan)) return [];
  const prefix = cleanQrLabelInput(plan.prefix).trim();
  return Array.from({ length: plan.to - plan.from + 1 }, (_, i) => {
    const n = plan.from + i;
    return isTablePrefix(prefix) ? String(n) : `${prefix} ${n}`;
  });
}

export function qrBatchIssueText(issue: QrBatchIssue, locale: QrLabelLocale): string {
  const tr = locale === 'tr';
  switch (issue) {
    case 'numbers':
      return tr ? 'Numaralar 1 ile 9999 arasında olmalı.' : 'Numbers must be between 1 and 9999.';
    case 'order':
      return tr ? 'Son numara ilk numaradan küçük olamaz.' : 'The last number cannot be smaller than the first.';
    case 'too_many':
      return tr
        ? `Bir seferde en çok ${QR_BATCH_MAX} kod oluşturulur. Kalanını ikinci turda ekleyin.`
        : `You can create up to ${QR_BATCH_MAX} codes at once. Add the rest in a second round.`;
    case 'too_long':
      return tr
        ? `Ad ve numara birlikte en çok ${QR_LABEL_MAX} karakter olabilir.`
        : `The name and number together can be ${QR_LABEL_MAX} characters at most.`;
  }
}
