// First QR code of a new business (onboarding, CLAUDE.md §19.5).
//
// When the onboarding wizard creates the business we also:
//   1. record its default feedback QR (the same row the QR wizard saves with
//      `save=1`: no table label, no platform), so the panel lists it and the
//      activation checklist counts it;
//   2. e-mail the owner the print-ready card: an A5 PDF and a PNG.
// Both are best-effort: a failure never blocks onboarding.

import { prisma } from '@/lib/prisma';
import { composePremiumQrPng } from '@/lib/qr-premium-png';
import { sendResendEmail } from '@/lib/email-internal';
import { renderFirstQrReady } from '@/lib/email/templates/first-qr-ready';
import { renderQrPrintPdf } from './qr-print-pdf';

/** Public app origin of QR links; the same rule as GET /api/restaurants/[id]/qr. */
export function qrAppUrl(env: Record<string, string | undefined> = process.env): string {
  const normalized = env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '');
  if (normalized && !/localhost|127\.0\.0\.1/i.test(normalized)) return normalized;
  return 'https://www.buaze.com';
}

/** The default feedback QR link of a business (no table label, no platform). */
export function defaultQrUrl(slug: string, appUrl: string = qrAppUrl()): string {
  return `${appUrl}/r/${slug}?source=qr`;
}

/** "buaze.com/r/slug" line printed under the QR on the card. */
export function qrFooterHost(qrUrl: string): string {
  try {
    const u = new URL(qrUrl);
    const path = u.pathname.replace(/^\/+|\/+$/g, '');
    const host = u.hostname.replace(/^www\./, '');
    return path ? `${host}/${path}` : host;
  } catch {
    return 'buaze.com';
  }
}

/** Records the default QR when the business has none yet. True when a row was created. */
export async function ensureFirstQr(restaurant: { id: string; slug: string }): Promise<boolean> {
  try {
    const existing = await prisma.qrGeneration.count({ where: { restaurantId: restaurant.id } });
    if (existing > 0) return false;
    await prisma.qrGeneration.create({
      data: {
        restaurantId: restaurant.id,
        qrUrl: defaultQrUrl(restaurant.slug),
        tableNumber: null,
        platform: null,
        type: 'feedback',
      },
    });
    return true;
  } catch (err) {
    console.error('[onboarding] first QR not recorded', {
      restaurantId: restaurant.id,
      errorName: err instanceof Error ? err.name : typeof err,
    });
    return false;
  }
}

/** PNG card (1200 px) and its A5 PDF sheet for printing. */
export async function buildQrPrintFiles(params: {
  restaurantName: string;
  slug: string;
  locale: 'tr' | 'en';
}): Promise<{ png: Buffer; pdf: Buffer }> {
  const qrUrl = defaultQrUrl(params.slug);
  const png = await composePremiumQrPng({
    data: qrUrl,
    size: 1200,
    restaurantName: params.restaurantName,
    qrHost: qrFooterHost(qrUrl),
    locale: params.locale,
  });
  const pdf = await renderQrPrintPdf(png, params.restaurantName);
  return { png, pdf };
}

/** File name stem: "qr-<slug>" (the slug is already ASCII). */
export function qrFileStem(slug: string): string {
  return `qr-${slug.replace(/[^a-z0-9-]/gi, '').slice(0, 60) || 'buaze'}`;
}

/**
 * E-mails the owner the first QR card (PDF + PNG attached). Returns false on
 * any failure (files, render or Resend); the caller decides what to say.
 */
export async function sendFirstQrEmail(params: {
  to: string;
  firstName: string | null;
  restaurantName: string;
  restaurantId: string;
  slug: string;
  userId: string;
  hasGoogleLink: boolean;
  locale: 'tr' | 'en';
}): Promise<boolean> {
  try {
    const appUrl = qrAppUrl();
    const files = await buildQrPrintFiles({
      restaurantName: params.restaurantName,
      slug: params.slug,
      locale: params.locale,
    });
    const mail = renderFirstQrReady(
      {
        firstName: params.firstName,
        restaurantName: params.restaurantName,
        qrPageUrl: `${appUrl}/${params.locale}/dashboard/qr?restaurantId=${encodeURIComponent(params.restaurantId)}`,
        platformsUrl: `${appUrl}/${params.locale}/dashboard/platforms?restaurantId=${encodeURIComponent(params.restaurantId)}`,
        hasGoogleLink: params.hasGoogleLink,
      },
      params.locale,
    );
    const stem = qrFileStem(params.slug);
    return await sendResendEmail({
      to: params.to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      template: 'first-qr-ready',
      locale: params.locale,
      logMetadata: { userId: params.userId, restaurantId: params.restaurantId },
      attachments: [
        { filename: `${stem}.pdf`, content: files.pdf.toString('base64'), contentType: 'application/pdf' },
        { filename: `${stem}.png`, content: files.png.toString('base64'), contentType: 'image/png' },
      ],
    });
  } catch (err) {
    console.error('[onboarding] first QR e-mail failed', {
      restaurantId: params.restaurantId,
      errorName: err instanceof Error ? err.name : typeof err,
    });
    return false;
  }
}
