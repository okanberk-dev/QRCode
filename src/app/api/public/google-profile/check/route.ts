// Public profile check of one Google listing (/solutions/google-profile-check):
// Place Details with the review-free mask → six checks + rating. Guarded like
// the search route; nothing is stored (CLAUDE.md §5.1.2).

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { validateBody } from '@/lib/api/validate';
import { googlePlacesConfigured } from '@/lib/google-business';
import { fetchGooglePlaceSummary, isValidPlacesApiId } from '@/lib/google-places';
import { reportPlacesFailure, reservePublicPlacesCall } from '@/lib/google-places-budget';
import { buildProfileCheckResult } from '@/lib/google-profile-check';
import { guardProfileCheckRequest, profileCheckError } from '@/lib/google-profile-check-server';

export const dynamic = 'force-dynamic';

const Body = z
  .object({
    placeId: z.string().trim().refine(isValidPlacesApiId, 'invalid_place_id'),
    locale: z.enum(['tr', 'en']).optional(),
    recaptchaToken: z.string().max(4000).nullable().optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = validateBody<z.infer<typeof Body>>(Body, body);
  if (!parsed.ok) return parsed.response;
  const locale = parsed.data.locale ?? 'tr';

  const blocked = await guardProfileCheckRequest(req, 'check', parsed.data.recaptchaToken, locale);
  if (blocked) return blocked;

  if (!googlePlacesConfigured()) return profileCheckError(503, 'NOT_CONFIGURED', locale);

  const budget = await reservePublicPlacesCall('details');
  if (!budget.allowed) return profileCheckError(503, 'BUSY', locale);

  const details = await fetchGooglePlaceSummary(parsed.data.placeId);
  if (!details.ok) {
    if (details.code === 'NOT_FOUND') return profileCheckError(404, 'NOT_FOUND', locale);
    reportPlacesFailure(
      { code: details.code, status: details.status, googleStatus: details.googleStatus, reason: details.reason },
      'details',
    );
    const misconfigured = details.code === 'FORBIDDEN' || details.code === 'BAD_CONFIG';
    return misconfigured
      ? profileCheckError(503, 'NOT_CONFIGURED', locale)
      : profileCheckError(502, 'UPSTREAM', locale);
  }

  return NextResponse.json(
    { result: buildProfileCheckResult(details.profile, locale) },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
