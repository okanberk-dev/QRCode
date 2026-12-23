/**
 * Shared frame of the owner's staff hours API (CLAUDE.md §68): who may see
 * colleagues' hours, the business row, the module switch for changes, the
 * request budget and what a refusal looks like. The routes hold only their
 * own work. Server only.
 */
import { NextResponse, type NextRequest } from 'next/server';
import type { ZodType } from 'zod';
import { validateBody } from '@/lib/api/validate';
import { getPanelActorFromRequest, type PanelActor } from '@/lib/auth';
import { writePanelAuditLog } from '@/lib/audit-log';
import { prisma } from '@/lib/prisma';
import { rateLimit } from '@/lib/rate-limit';
import { readWeekHours, type WeekHours } from '@/lib/attendance';
import type { PlacePassHolder } from '@/lib/attendance-door';
import { staffPhone } from '@/lib/attendance-phone';
import { AttendanceError, canManageAttendance } from '@/lib/attendance-server';
import { staffEmail } from '@/lib/staff-access';
import { StaffAccountError } from '@/lib/staff-account';
import { StaffRequestError } from '@/lib/staff-requests';

export interface AttendanceBusiness {
  id: string;
  name: string;
  slug: string;
  userId: string | null;
  attendanceEnabled: boolean;
}

export type AttendanceAuditAction =
  | 'setup'
  | 'settings'
  | 'holidays'
  | 'place'
  | 'door_renew'
  | 'staff_add'
  | 'staff_update'
  | 'staff_delete'
  | 'staff_access'
  | 'request'
  | 'shift_save'
  | 'shift_delete'
  | 'leave'
  | 'plan'
  | 'export';

export interface AttendanceCall<P> {
  req: NextRequest;
  params: P;
  actor: PanelActor;
  business: AttendanceBusiness;
  /**
   * Activity log entry of this business. Names are fine (with the ids, so
   * forgetStaffInLog finds them); phone and staff numbers, addresses and
   * passwords are not.
   */
  audit: (action: AttendanceAuditAction, details?: Record<string, unknown>) => Promise<void>;
}

export interface AttendanceRouteOptions {
  /** Name of the request budget. */
  name: string;
  perMinute: number;
  /** Reading, downloading and deleting stay possible while the module is off: the records belong to the employer. */
  change: boolean;
}

/** A request the route refuses itself, with a code the panel has a text for. */
export class AttendanceInputError extends Error {
  constructor(
    readonly code: string,
    readonly data: Record<string, unknown> = {},
  ) {
    super(code);
    this.name = 'AttendanceInputError';
  }
}

/** The answer `validateBody` prepared, thrown so a route reads its body in one line. */
class InvalidBody extends Error {
  constructor(readonly response: NextResponse) {
    super('validation_error');
    this.name = 'InvalidBody';
  }
}

const refuse = (code: string, status: number, data: Record<string, unknown> = {}): NextResponse =>
  NextResponse.json({ error: code, code, ...data }, { status });

function failure(err: unknown): NextResponse {
  if (err instanceof AttendanceError || err instanceof StaffAccountError) return refuse(err.code, err.status, err.data);
  if (err instanceof StaffRequestError) return refuse(err.code, err.status);
  if (err instanceof AttendanceInputError) return refuse(err.code, 400, err.data);
  if (err instanceof InvalidBody) return err.response;
  console.error('[attendance] panel request failed', { error: err instanceof Error ? err.name : 'unknown' });
  return refuse('INTERNAL', 500);
}

async function answer<P extends { id: string }>(
  req: NextRequest,
  params: P,
  options: AttendanceRouteOptions,
  run: (call: AttendanceCall<P>) => Promise<Response>,
): Promise<Response> {
  const actor = await getPanelActorFromRequest(req);
  if (!actor) return refuse('SIGNED_OUT', 401);
  if (!(await canManageAttendance(actor, params.id))) return refuse('FORBIDDEN', 403);
  const limit = await rateLimit(`attendance:${options.name}:${actor.id}`, options.perMinute, 60_000);
  if (!limit.allowed) {
    const res = refuse('RATE_LIMIT', 429);
    res.headers.set('Retry-After', String(limit.retryAfterSeconds));
    return res;
  }
  const business = await prisma.restaurant.findUnique({
    where: { id: params.id },
    select: { id: true, name: true, slug: true, userId: true, attendanceEnabled: true },
  });
  if (!business) return refuse('NOT_FOUND', 404);
  if (options.change && !business.attendanceEnabled) return refuse('ATTENDANCE_DISABLED', 403);
  return run({
    req,
    params,
    actor,
    business,
    audit: (action, details = {}) =>
      writePanelAuditLog(actor, `owner.attendance.${action}`, business.userId, {
        restaurantId: business.id,
        restaurantName: business.name,
        ...details,
      }),
  });
}

/** Wraps a route: everything that is the same for all of them happens here. */
export function attendanceRoute<P extends { id: string }>(
  options: AttendanceRouteOptions,
  run: (call: AttendanceCall<P>) => Promise<Response>,
) {
  return async (req: NextRequest, ctx: { params: Promise<P> }): Promise<Response> => {
    const res = await answer(req, await ctx.params, options, run).catch(failure);
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  };
}

export async function readBody<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  const parsed = validateBody<T>(schema, await req.json().catch(() => null));
  if (!parsed.ok) throw new InvalidBody(parsed.response);
  return parsed.data;
}

/** The person who really clicked: during a support session that is the admin. */
export function whoClicked(actor: PanelActor): PlacePassHolder {
  return actor.realAdminId ? { id: actor.realAdminId, source: 'admin' } : { id: actor.id, source: actor.source };
}

/**
 * May whoever asked for a place link still manage this business? They may
 * have left the team since: the link alone must not move the door.
 */
export async function mayStillManage(holder: PlacePassHolder, restaurantId: string): Promise<boolean> {
  const row =
    holder.source === 'admin'
      ? await prisma.adminUser.findUnique({ where: { id: holder.id }, select: { id: true, role: true, restaurantId: true, email: true } })
      : await prisma.user.findFirst({ where: { id: holder.id, isActive: true }, select: { id: true, role: true, email: true } });
  if (!row) return false;
  const actor: PanelActor = {
    id: row.id,
    role: row.role,
    restaurantId: 'restaurantId' in row ? row.restaurantId : null,
    username: null,
    email: row.email,
    plan: null,
    source: holder.source,
  };
  return canManageAttendance(actor, restaurantId);
}

export function readHours(value: unknown): WeekHours {
  const hours = readWeekHours(value);
  if (!hours) throw new AttendanceInputError('BAD_TIMES');
  return hours;
}

/** "0532 123 45 67" → "+905321234567"; empty → null. */
export function readPhone(value: string | null | undefined, data: Record<string, unknown> = {}): string | null {
  if (!value?.trim()) return null;
  const phone = staffPhone(value);
  if (!phone) throw new AttendanceInputError('INVALID_PHONE', data);
  return phone;
}

/** "Ayse@Example.com" → "ayse@example.com"; empty → null. */
export function readEmail(value: string | null | undefined, data: Record<string, unknown> = {}): string | null {
  if (!value?.trim()) return null;
  const email = staffEmail(value);
  if (!email) throw new AttendanceInputError('INVALID_EMAIL', data);
  return email;
}
