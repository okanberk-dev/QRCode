import { z } from 'zod';
import { SITE_HOST } from '@/lib/site';
import { resolveSignupAttribution, type SignupAttribution } from '@/lib/signup-source';

/**
 * Server side of the sign-up attribution (CLAUDE.md §31.6): the register
 * request's optional `signupSource` object → the five User fields. Invalid
 * fields are dropped (never an error: attribution must not block a sign-up),
 * unknown keys are stripped, every value is trimmed and capped, then
 * normalised by resolveSignupAttribution.
 */
const field = z.string().trim().max(512).optional().catch(undefined);

export const SignupTouchSchema = z.object({
  source: field,
  medium: field,
  campaign: field,
  referrerHost: field,
  landingPath: field,
});

export function signupAttributionFromBody(raw: unknown): SignupAttribution {
  const parsed = SignupTouchSchema.safeParse(raw ?? {});
  const touch = parsed.success ? parsed.data : {};
  return resolveSignupAttribution(touch, [SITE_HOST]);
}
