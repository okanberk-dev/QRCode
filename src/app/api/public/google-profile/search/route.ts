// Public Google business search of the free profile check
// (/solutions/google-profile-check). No account: guarded by cross-site,
// reCAPTCHA and per-IP limits, then the public + global Places counters
// (src/lib/google-profile-check-server.ts). Results are returned, not stored.

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { validateBody } from '@/lib/api/validate';
import { googlePlacesConfigured, searchGooglePlaces } from '@/lib/google-business';
import { PlacesApiError, type PlacesSearchResponse } from '@/lib/google-places';
import { reportPlacesFailure, reservePublicPlacesCall } from '@/lib/google-places-budget';
import { guardProfileCheckRequest, profileCheckError } from '@/lib/google-profile-check-server';

export const dynamic = 'force-dynamic';

/** Shown on the page; Text Search returns up to 20. */
const MAX_RESULTS = 5;

const Body = z
  .object({
    query: z.string().trim().min(2).max(180),
    locale: z.enum(['tr', 'en']).optional(),
    recaptchaToken: z.string().max(4000).nullable().optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = validateBody<z.infer<typeof Body>>(Body, body);
  if (!parsed.ok) return parsed.response;
  const locale = parsed.data.locale ?? 'tr';

  const blocked = await guardProfileCheckRequest(req, 'search', parsed.data.recaptchaToken, locale);
  if (blocked) return blocked;

  if (!googlePlacesConfigured()) return profileCheckError(503, 'NOT_CONFIGURED', locale);

  const budget = await reservePublicPlacesCall('search');
  if (!budget.allowed) return profileCheckError(503, 'BUSY', locale);

  try {
    const places = (await searchGooglePlaces(parsed.data.query, locale)).slice(0, MAX_RESULTS);
    const response: PlacesSearchResponse = { places };
    return NextResponse.json(response, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof PlacesApiError) {
      reportPlacesFailure(
        { code: error.code, status: error.status, googleStatus: error.googleStatus, reason: error.reason },
        'search',
      );
    }
    console.error('[public google profile search] failed', {
      errorName: error instanceof Error ? error.name : typeof error,
    });
    return profileCheckError(502, 'UPSTREAM', locale);
  }
}
