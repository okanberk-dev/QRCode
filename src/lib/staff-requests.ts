/**
 * Requests of the staff (CLAUDE.md §69), against the database: sent by the
 * person, answered by the business. Approving writes what was asked for: days
 * off into `staff_leaves`, a time into `staff_shifts`, with the same rules as
 * when the owner types it. Server only.
 */
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { dayKeyInZone, zonedDayStart } from '@/lib/period-window';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { daysBetween } from '@/lib/attendance';
import { AttendanceError, saveShift, setLeave, type AttendanceSettingsView } from '@/lib/attendance-server';
import {
  REQUEST_KINDS,
  REQUEST_LIMITS,
  requestIssue,
  type NewRequest,
  type OpenRequestView,
  type RequestIssue,
  type RequestStatus,
  type RequestView,
} from '@/lib/staff-request-rules';

export class StaffRequestError extends Error {
  constructor(
    readonly code: RequestIssue | 'REQUESTS_OFF' | 'TOO_MANY_OPEN' | 'ANSWERED',
    readonly status: number,
  ) {
    super(code);
    this.name = 'StaffRequestError';
  }
}

const REQUEST_SELECT = {
  id: true,
  kind: true,
  from: true,
  to: true,
  shiftId: true,
  start: true,
  end: true,
  note: true,
  status: true,
  answer: true,
  createdAt: true,
} satisfies Prisma.StaffRequestSelect;

type RequestRow = Prisma.StaffRequestGetPayload<{ select: typeof REQUEST_SELECT }>;

const STATUSES: readonly RequestStatus[] = ['open', 'approved', 'declined', 'withdrawn'];

function toView({ kind, status, createdAt, ...row }: RequestRow): RequestView {
  return {
    ...row,
    kind: REQUEST_KINDS.find((known) => known === kind) ?? 'leave',
    status: STATUSES.find((known) => known === status) ?? 'open',
    sentOn: dayKeyInZone(createdAt, resolveDisplayTimeZone()),
  };
}

// ─── the person ───────────────────────────────────────────────────────────

export async function sendStaffRequest(
  settings: Pick<AttendanceSettingsView, 'restaurantId' | 'requestsOpen'>,
  staffId: string,
  request: NewRequest,
  now: Date = new Date(),
): Promise<{ request: RequestView; isNew: boolean }> {
  if (!settings.requestsOpen) throw new StaffRequestError('REQUESTS_OFF', 403);
  const today = dayKeyInZone(now, resolveDisplayTimeZone());
  return prisma.$transaction(async (tx) => {
    // Two taps at once: the second sees the first.
    await tx.$queryRaw`SELECT "id" FROM "staff_members" WHERE "id" = ${staffId} FOR UPDATE`;
    const person = await tx.staffMember.findFirst({
      where: { id: staffId, restaurantId: settings.restaurantId, archivedAt: null },
      select: { startedOn: true },
    });
    if (!person) throw new AttendanceError('STAFF_GONE');
    const issue = requestIssue(request, today, person.startedOn);
    if (issue) throw new StaffRequestError(issue, 400);
    if (request.shiftId && !(await tx.staffShift.findFirst({ where: { id: request.shiftId, staffId }, select: { id: true } }))) throw new AttendanceError('NOT_FOUND');
    const open = await tx.staffRequest.findMany({ where: { staffId, status: 'open' }, select: REQUEST_SELECT });
    const { kind, from, to, shiftId, start, end, note } = request;
    const same = open.find((row) => row.kind === kind && row.from === from && row.to === to && row.shiftId === shiftId && row.start === start && row.end === end);
    if (same) return { request: toView(same), isNew: false };
    if (open.length >= REQUEST_LIMITS.openMax) throw new StaffRequestError('TOO_MANY_OPEN', 409);
    const row = await tx.staffRequest.create({
      data: { restaurantId: settings.restaurantId, staffId, kind, from, to, shiftId, start, end, note, createdAt: now },
      select: REQUEST_SELECT,
    });
    return { request: toView(row), isNew: true };
  });
}

/** Taken back while nobody has answered yet. */
export async function withdrawStaffRequest(staffId: string, requestId: string, now: Date = new Date()): Promise<void> {
  const { count } = await prisma.staffRequest.updateMany({
    where: { id: requestId, staffId, status: 'open' },
    data: { status: 'withdrawn', decidedAt: now },
  });
  if (count === 0) throw new StaffRequestError('ANSWERED', 409);
}

/** The person's own, newest first; what they took back is not listed. */
export async function listOwnRequests(staffId: string, take = 30): Promise<RequestView[]> {
  const rows = await prisma.staffRequest.findMany({
    where: { staffId, status: { not: 'withdrawn' } },
    orderBy: { createdAt: 'desc' },
    take,
    select: REQUEST_SELECT,
  });
  return rows.map(toView);
}

/** Answers they have not seen yet. */
export async function listFreshAnswers(staffId: string): Promise<RequestView[]> {
  const rows = await prisma.staffRequest.findMany({
    where: { staffId, status: { in: ['approved', 'declined'] }, seenAt: null },
    orderBy: { decidedAt: 'desc' },
    take: 3,
    select: REQUEST_SELECT,
  });
  return rows.map(toView);
}

export async function markAnswersSeen(staffId: string, now: Date = new Date()): Promise<void> {
  await prisma.staffRequest.updateMany({ where: { staffId, status: { in: ['approved', 'declined'] }, seenAt: null }, data: { seenAt: now } });
}

// ─── the business ─────────────────────────────────────────────────────────

export function countOpenRequests(restaurantIds: readonly string[]): Promise<number> {
  return prisma.staffRequest.count({ where: { restaurantId: { in: [...restaurantIds] }, status: 'open', staff: { archivedAt: null } } });
}

/** Everything that waits for an answer, oldest first. */
export async function listOpenRequests(restaurantId: string): Promise<OpenRequestView[]> {
  const rows = await prisma.staffRequest.findMany({
    where: { restaurantId, status: 'open', staff: { archivedAt: null } },
    orderBy: { createdAt: 'asc' },
    take: 100,
    select: { ...REQUEST_SELECT, staff: { select: { id: true, name: true, title: true } } },
  });
  const shiftIds = rows.flatMap((row) => row.shiftId ?? []);
  const shifts = shiftIds.length
    ? await prisma.staffShift.findMany({ where: { id: { in: shiftIds }, restaurantId }, select: { id: true, day: true, inAt: true, outAt: true } })
    : [];
  const recorded = new Map(
    shifts.map((shift) => {
      // Minutes of its own working day, as the owner's dialog counts them.
      const midnight = Math.floor(zonedDayStart(shift.day, resolveDisplayTimeZone()).getTime() / 60_000);
      const minute = (at: Date) => Math.floor(at.getTime() / 60_000) - midnight;
      return [shift.id, { start: minute(shift.inAt), end: shift.outAt && minute(shift.outAt) }];
    }),
  );
  return rows.map(({ staff, ...row }) => ({
    ...toView(row),
    staffId: staff.id,
    name: staff.name,
    title: staff.title,
    recorded: (row.shiftId && recorded.get(row.shiftId)) || null,
  }));
}

export interface RequestDecision {
  approve: boolean;
  answer: string | null;
  /** The record as the owner saw it next to the request; one that has changed since is not overwritten. */
  seen: { start: number; end: number | null } | null;
}

export interface DecidedRequest {
  request: RequestView;
  staff: { id: string; name: string; email: string | null };
}

/** Answers a request once; approving writes the days or the time. */
export async function decideStaffRequest(
  restaurantId: string,
  requestId: string,
  { approve, answer, seen }: RequestDecision,
  decidedBy: string,
  now: Date = new Date(),
): Promise<DecidedRequest> {
  const { count } = await prisma.staffRequest.updateMany({
    where: { id: requestId, restaurantId, status: 'open' },
    data: { status: approve ? 'approved' : 'declined', answer, decidedAt: now, decidedBy, seenAt: null },
  });
  const row = await prisma.staffRequest.findFirst({
    where: { id: requestId, restaurantId },
    select: { ...REQUEST_SELECT, staff: { select: { id: true, name: true, email: true } } },
  });
  if (!row) throw new AttendanceError('NOT_FOUND');
  // Answered by a colleague, or taken back in the meantime.
  if (count === 0) throw new StaffRequestError('ANSWERED', 409);
  const { staff, ...own } = row;
  const request = toView(own);
  if (approve) {
    try {
      await writeApproved(restaurantId, staff.id, request, seen, decidedBy, now);
    } catch (err) {
      await prisma.staffRequest.updateMany({ where: { id: requestId }, data: { status: 'open', answer: null, decidedAt: null, decidedBy: null } });
      throw err;
    }
  }
  return { request, staff };
}

async function writeApproved(
  restaurantId: string,
  staffId: string,
  request: RequestView,
  seen: RequestDecision['seen'],
  editedBy: string,
  now: Date,
): Promise<void> {
  if (request.kind !== 'time') {
    await setLeave(restaurantId, [staffId], daysBetween(request.from, request.to), request.kind);
    return;
  }
  const times = { day: request.from, start: request.start!, end: request.end, note: null };
  await saveShift(restaurantId, staffId, request.shiftId, { ...times, seen: request.shiftId ? seen : null }, editedBy, now);
}
