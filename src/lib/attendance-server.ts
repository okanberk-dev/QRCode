/**
 * Staff hours — database operations (CLAUDE.md §68). Rules live in
 * `attendance.ts`, door secrets in `attendance-door.ts`.
 *
 * A scan locks the person's row first: two taps at the same moment (or the
 * phone and the door screen) are handled one after the other, and a tap that
 * is repeated because the answer got lost gives the same answer instead of a
 * second record.
 */
import { randomInt } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import type { PanelActor } from '@/lib/auth';
import { canWriteRestaurant, getTeamMemberRole } from '@/lib/panel-access';
import { dayKeyInZone, shiftDayKey, zonedDayStart } from '@/lib/period-window';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { SITE_URL } from '@/lib/site';
import {
  ATTENDANCE_LIMITS,
  DEFAULT_WEEK_HOURS,
  OPEN_FORGOTTEN_MS,
  buildReport,
  dayForScan,
  doorState,
  historyAfterChange,
  historyAfterReturn,
  holidaysAfter,
  hoursOn,
  newStaffCode,
  overtimeFrom,
  periodRange,
  planEndOn,
  planOn,
  readDayPlan,
  readHolidays,
  readHoursHistory,
  readPauses,
  readShiftFlags,
  readShiftTypes,
  readWeekHours,
  sameWeekHours,
  sharedPhones,
  weekHoursJson,
  type BusinessHours,
  type DayHours,
  type DoorPause,
  type DoorState,
  type HoursSource,
  type HoursVersion,
  type LastStay,
  type LeaveKind,
  type OvertimeRule,
  type ShiftFlag,
  type ShiftType,
  type StaffLine,
  type StaffReport,
  type WeekHours,
} from '@/lib/attendance';
import { newDoorKey, newPhoneToken, phoneTokenHash } from '@/lib/attendance-door';
import { forgetStaffInLog } from '@/lib/attendance-log';
import { syncDoorPauses } from '@/lib/attendance-pauses';

export type AttendanceErrorCode =
  | 'NOT_SET_UP'
  | 'STAFF_GONE'
  | 'ALREADY_IN'
  | 'NOT_IN'
  | 'TOO_MANY_STAFF'
  | 'OVERLAP'
  | 'CHANGED'
  | 'IN_FUTURE'
  | 'BAD_TIMES'
  | 'BAD_DAY'
  | 'EMAIL_TAKEN'
  | 'NOT_FOUND';

const STATUS: Record<AttendanceErrorCode, number> = {
  NOT_SET_UP: 409,
  STAFF_GONE: 404,
  ALREADY_IN: 409,
  NOT_IN: 409,
  TOO_MANY_STAFF: 400,
  OVERLAP: 409,
  CHANGED: 409,
  IN_FUTURE: 400,
  BAD_TIMES: 400,
  BAD_DAY: 409,
  EMAIL_TAKEN: 409,
  NOT_FOUND: 404,
};

export class AttendanceError extends Error {
  readonly status: number;
  constructor(readonly code: AttendanceErrorCode, readonly data: Record<string, unknown> = {}) {
    super(code);
    this.name = 'AttendanceError';
    this.status = STATUS[code];
  }
}

// ─── access ───────────────────────────────────────────────────────────────

/**
 * Colleagues' hours are personal data: only the owner, team owners /
 * managers and admins see this module. Team members with the `staff` or
 * `viewer` role see their own hours on their phone, like everyone else.
 */
export async function canManageAttendance(actor: PanelActor, restaurantId: string): Promise<boolean> {
  if (!(await canWriteRestaurant(actor, restaurantId))) return false;
  if (actor.role !== 'team_member') return true;
  const role = await getTeamMemberRole(actor);
  return role === 'owner' || role === 'manager';
}

// ─── settings ─────────────────────────────────────────────────────────────

export const ATTENDANCE_SETTINGS_SELECT = {
  restaurantId: true,
  isActive: true,
  pauses: true,
  doorKey: true,
  doorMode: true,
  screenKey: true,
  keypad: true,
  geoCheck: true,
  geoStrict: true,
  latitude: true,
  longitude: true,
  placeAccuracy: true,
  placeSetAt: true,
  radiusMeters: true,
  graceMinutes: true,
  hours: true,
  hoursHistory: true,
  holidays: true,
  weeklyReport: true,
  shiftTypes: true,
  overtimeHours: true,
  overtimeBreaks: true,
  requestsOpen: true,
  requestMails: true,
  createdAt: true,
} satisfies Prisma.AttendanceSettingsSelect;

type SettingsRow = Prisma.AttendanceSettingsGetPayload<{ select: typeof ATTENDANCE_SETTINGS_SELECT }>;

export type DoorMode = 'print' | 'screen';

/** Where the door is, as the owner's phone read it. */
export interface DoorPlace {
  lat: number;
  lng: number;
  accuracy: number | null;
  setAt: Date | null;
}

export interface AttendanceSettingsView {
  restaurantId: string;
  isActive: boolean;
  /** When the door took no scans; nobody is absent from a shift that began then. */
  pauses: DoorPause[];
  doorKey: string;
  doorMode: DoorMode;
  screenKey: string;
  keypad: boolean;
  /** Staff have to be at the door; needs `place` to work (see placeToCheck). */
  geoCheck: boolean;
  /** Refuse a phone that cannot say precisely where it is. */
  geoStrict: boolean;
  place: DoorPlace | null;
  radiusMeters: number;
  graceMinutes: number;
  hours: BusinessHours & { hours: WeekHours; holidays: readonly string[] };
  weeklyReport: boolean;
  /** Ready shifts for the plan. */
  shiftTypes: ShiftType[];
  overtime: OvertimeRule;
  /** Staff can ask for days off and corrections in their panel. */
  requestsOpen: boolean;
  /** The business gets an e-mail for each request. */
  requestMails: boolean;
  createdAt: Date;
}

export function toSettingsView(row: SettingsRow): AttendanceSettingsView {
  return {
    restaurantId: row.restaurantId,
    isActive: row.isActive,
    pauses: readPauses(row.pauses),
    doorKey: row.doorKey,
    doorMode: row.doorMode === 'screen' ? 'screen' : 'print',
    screenKey: row.screenKey,
    keypad: row.keypad,
    geoCheck: row.geoCheck,
    geoStrict: row.geoStrict,
    place:
      row.latitude != null && row.longitude != null
        ? { lat: row.latitude, lng: row.longitude, accuracy: row.placeAccuracy, setAt: row.placeSetAt }
        : null,
    radiusMeters: row.radiusMeters,
    graceMinutes: row.graceMinutes,
    hours: { hours: readWeekHours(row.hours) ?? DEFAULT_WEEK_HOURS, history: readHoursHistory(row.hoursHistory), holidays: readHolidays(row.holidays) },
    weeklyReport: row.weeklyReport,
    shiftTypes: readShiftTypes(row.shiftTypes),
    overtime: { weekHours: row.overtimeHours, breaks: row.overtimeBreaks },
    requestsOpen: row.requestsOpen,
    requestMails: row.requestMails,
    createdAt: row.createdAt,
  };
}

/** The position a phone is compared with now; null while the check is off or the door's place is not known yet. */
export function placeToCheck(settings: Pick<AttendanceSettingsView, 'geoCheck' | 'place'>): DoorPlace | null {
  return settings.geoCheck ? settings.place : null;
}

export async function loadAttendanceSettings(restaurantId: string): Promise<AttendanceSettingsView | null> {
  const row = await prisma.attendanceSettings.findUnique({ where: { restaurantId }, select: ATTENDANCE_SETTINGS_SELECT });
  return row ? toSettingsView(row) : null;
}

const historyJson = (history: readonly HoursVersion[]): Prisma.InputJsonValue =>
  history.map((entry) => ({ until: entry.until, hours: entry.hours ? weekHoursJson(entry.hours) : null })) as Prisma.InputJsonValue;

const weekJson = (hours: WeekHours): Prisma.InputJsonValue => weekHoursJson(hours) as Prisma.InputJsonValue;

export interface SettingsPatch {
  hours?: WeekHours;
  graceMinutes?: number;
  weeklyReport?: boolean;
  isActive?: boolean;
  doorMode?: DoorMode;
  keypad?: boolean;
  geoCheck?: boolean;
  geoStrict?: boolean;
  radiusMeters?: number;
  shiftTypes?: ShiftType[];
  overtime?: Partial<OvertimeRule>;
  requestsOpen?: boolean;
  requestMails?: boolean;
}

/** Creates the settings on the first save (the setup wizard), else changes only what was sent. */
export async function saveAttendanceSettings(restaurantId: string, patch: SettingsPatch, now: Date = new Date()): Promise<AttendanceSettingsView> {
  const today = dayKeyInZone(now, resolveDisplayTimeZone());
  const row = await prisma.$transaction(async (tx) => {
    const existing = await tx.attendanceSettings.findUnique({ where: { restaurantId }, select: ATTENDANCE_SETTINGS_SELECT });
    const data = {
      ...(patch.graceMinutes !== undefined ? { graceMinutes: patch.graceMinutes } : {}),
      ...(patch.weeklyReport !== undefined ? { weeklyReport: patch.weeklyReport } : {}),
      ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
      ...(patch.doorMode !== undefined ? { doorMode: patch.doorMode } : {}),
      ...(patch.keypad !== undefined ? { keypad: patch.keypad } : {}),
      ...(patch.geoCheck !== undefined ? { geoCheck: patch.geoCheck } : {}),
      ...(patch.geoStrict !== undefined ? { geoStrict: patch.geoStrict } : {}),
      ...(patch.radiusMeters !== undefined ? { radiusMeters: patch.radiusMeters } : {}),
      ...(patch.shiftTypes !== undefined ? { shiftTypes: patch.shiftTypes.map(({ name, start, end }) => ({ name, start, end })) } : {}),
      ...(patch.overtime?.weekHours !== undefined ? { overtimeHours: patch.overtime.weekHours } : {}),
      ...(patch.overtime?.breaks !== undefined ? { overtimeBreaks: patch.overtime.breaks } : {}),
      ...(patch.requestsOpen !== undefined ? { requestsOpen: patch.requestsOpen } : {}),
      ...(patch.requestMails !== undefined ? { requestMails: patch.requestMails } : {}),
    };
    if (!existing) {
      await tx.attendanceSettings.create({
        data: {
          restaurantId,
          doorKey: newDoorKey(),
          screenKey: newDoorKey(),
          hours: weekJson(patch.hours ?? DEFAULT_WEEK_HOURS),
          createdAt: now,
          ...data,
        },
        select: { id: true },
      });
    } else {
      const current = toSettingsView(existing);
      const hours =
        patch.hours && !sameWeekHours(patch.hours, current.hours.hours)
          ? {
              hours: weekJson(patch.hours),
              hoursHistory: historyJson(
                historyAfterChange(current.hours, today, dayKeyInZone(current.createdAt, resolveDisplayTimeZone())),
              ),
            }
          : {};
      const saved = await tx.attendanceSettings.update({ where: { restaurantId }, data: { ...data, ...hours }, select: ATTENDANCE_SETTINGS_SELECT });
      if (saved.isActive === existing.isActive) return saved;
    }
    // The door opened, closed, or was set up while the business is paused.
    await syncDoorPauses({ id: restaurantId }, now, tx);
    return tx.attendanceSettings.findUniqueOrThrow({ where: { restaurantId }, select: ATTENDANCE_SETTINGS_SELECT });
  });
  return toSettingsView(row);
}

/**
 * Closes the business on some days, or takes that back. Everybody is covered,
 * people who are added later too, and nobody's sick days are touched.
 */
export async function setHolidays(restaurantId: string, days: readonly string[], closed: boolean): Promise<AttendanceSettingsView> {
  const row = await prisma.$transaction(async (tx) => {
    // Two days tapped quickly are two requests: the second one has to see the first.
    const { hours } = toSettingsView(await lockSettings(tx, restaurantId));
    return tx.attendanceSettings.update({
      where: { restaurantId },
      data: { holidays: holidaysAfter(hours.holidays, days, closed) },
      select: ATTENDANCE_SETTINGS_SELECT,
    });
  });
  return toSettingsView(row);
}

/** Saves where the door is. Whoever saves it wants it checked, so the check is on from here. */
export async function saveDoorPlace(
  restaurantId: string,
  place: { lat: number; lng: number; accuracy: number },
  now: Date = new Date(),
): Promise<AttendanceSettingsView> {
  const { count } = await prisma.attendanceSettings.updateMany({
    where: { restaurantId },
    data: { latitude: place.lat, longitude: place.lng, placeAccuracy: Math.round(place.accuracy), placeSetAt: now, geoCheck: true },
  });
  const settings = count > 0 ? await loadAttendanceSettings(restaurantId) : null;
  if (!settings) throw new AttendanceError('NOT_SET_UP');
  return settings;
}

/** New secret for the printed code or the door screen: the old one stops working at once. */
export async function renewDoorKey(restaurantId: string, which: 'door' | 'screen'): Promise<AttendanceSettingsView> {
  const { count } = await prisma.attendanceSettings.updateMany({
    where: { restaurantId },
    data: which === 'door' ? { doorKey: newDoorKey() } : { screenKey: newDoorKey() },
  });
  const settings = count > 0 ? await loadAttendanceSettings(restaurantId) : null;
  if (!settings) throw new AttendanceError('NOT_SET_UP');
  return settings;
}

/** What the printed code opens; an NFC tag at the door carries the same address and says so. */
export function doorUrl(slug: string, doorKey: string, via: 'qr' | 'nfc' = 'qr'): string {
  return `${SITE_URL}/mesai/${slug}?k=${doorKey}${via === 'nfc' ? '&via=nfc' : ''}`;
}

/** What the owner opens on their phone to save where the door is. */
export function placeUrl(slug: string, placePass: string): string {
  return `${SITE_URL}/mesai/${slug}/konum?s=${placePass}`;
}

/** What the tablet at the door opens. */
export function screenUrl(slug: string, screenKey: string): string {
  return `${SITE_URL}/mesai/${slug}/ekran?k=${screenKey}`;
}

// ─── staff ────────────────────────────────────────────────────────────────

const STAFF_FIELDS = {
  id: true,
  name: true,
  title: true,
  phone: true,
  email: true,
  code: true,
  hours: true,
  hoursHistory: true,
  startedOn: true,
  endedOn: true,
  archivedAt: true,
  createdAt: true,
} satisfies Prisma.StaffMemberSelect;

/** A person with the days of the shift plan in a range: whoever asks for planned hours needs them. */
function staffWithPlan(range: { from: string; to: string }) {
  return {
    ...STAFF_FIELDS,
    plans: { where: { day: { gte: range.from, lte: range.to } }, select: { day: true, start: true, end: true } },
  } satisfies Prisma.StaffMemberSelect;
}

/** The days a scan, the phone and a correction can ask about: the week before to the week after next. */
function staffNow(now: Date) {
  const today = dayKeyInZone(now, resolveDisplayTimeZone());
  return staffWithPlan({ from: shiftDayKey(today, -8), to: shiftDayKey(today, 14) });
}

type StaffRow = Prisma.StaffMemberGetPayload<{ select: ReturnType<typeof staffWithPlan> }>;

export interface StaffView {
  id: string;
  name: string;
  title: string | null;
  phone: string | null;
  email: string | null;
  code: string;
  hours: HoursSource;
  startedOn: string;
  endedOn: string | null;
  archived: boolean;
  addedAt: Date;
}

export function toStaffView(row: StaffRow): StaffView {
  return {
    id: row.id,
    name: row.name,
    title: row.title,
    phone: row.phone,
    email: row.email,
    code: row.code,
    hours: {
      hours: readWeekHours(row.hours),
      history: readHoursHistory(row.hoursHistory),
      days: new Map(
        row.plans.flatMap(({ day, start, end }): [string, DayHours | null][] => {
          const plan = readDayPlan(start, end);
          return plan === undefined ? [] : [[day, plan]];
        }),
      ),
    },
    startedOn: row.startedOn,
    endedOn: row.endedOn,
    archived: row.archivedAt !== null,
    addedAt: row.createdAt,
  };
}

export async function loadStaff(restaurantId: string): Promise<StaffView[]> {
  const rows = await prisma.staffMember.findMany({ where: { restaurantId }, select: staffNow(new Date()), orderBy: { createdAt: 'asc' } });
  return sortStaff(rows.map(toStaffView));
}

/** One person of this business with the plan of the days around now; null when they are gone or have left. */
export async function loadStaffMember(restaurantId: string, staffId: string, now: Date = new Date()): Promise<StaffView | null> {
  const row = await prisma.staffMember.findFirst({ where: { id: staffId, restaurantId, archivedAt: null }, select: staffNow(now) });
  return row && toStaffView(row);
}

const BY_NAME = new Intl.Collator('tr', { sensitivity: 'base' });

/** People who work here by name, then the ones who left. */
export function sortStaff(staff: StaffView[]): StaffView[] {
  return [...staff].sort((a, b) => Number(a.archived) - Number(b.archived) || BY_NAME.compare(a.name, b.name));
}

const random = () => randomInt(0, 1_000_000_000) / 1_000_000_000;

export interface NewStaff extends StaffLine {
  phone?: string | null;
  email?: string | null;
  /** When they begin, for somebody who is entered ahead of time. */
  startedOn?: string;
}

/** How far a first day may lie in the past or ahead. */
function checkFirstDay(day: string, today: string): void {
  if (day < shiftDayKey(today, -366) || day > shiftDayKey(today, ATTENDANCE_LIMITS.leaveDaysMax)) throw new AttendanceError('BAD_DAY');
}

/** An address belongs to one person of the business: it is what they sign in with. */
async function refuseTakenEmail(tx: Prisma.TransactionClient, restaurantId: string, email: string, staffId: string | null, data: Record<string, unknown> = {}): Promise<void> {
  const other = await tx.staffMember.findFirst({
    where: { restaurantId, email, archivedAt: null, ...(staffId ? { id: { not: staffId } } : {}) },
    select: { name: true },
  });
  if (other) throw new AttendanceError('EMAIL_TAKEN', { ...data, name: other.name });
}

/** Adds people and gives each one a free number. */
export async function addStaff(restaurantId: string, people: readonly NewStaff[], now: Date = new Date()): Promise<StaffView[]> {
  const today = dayKeyInZone(now, resolveDisplayTimeZone());
  const rows = await prisma.$transaction(async (tx) => {
    // Two managers adding people at once get different numbers.
    const { hours } = toSettingsView(await lockSettings(tx, restaurantId));
    // Added after midnight while the evening shift is still running: a scan
    // now belongs to yesterday, so that is the day they start.
    const running = dayForScan(now, (day) => hoursOn(day, null, hours), resolveDisplayTimeZone());
    const firstDay = running < today ? running : today;
    const existing = await tx.staffMember.findMany({ where: { restaurantId }, select: { code: true, archivedAt: true } });
    if (existing.filter((s) => s.archivedAt === null).length + people.length > ATTENDANCE_LIMITS.staffMax) {
      throw new AttendanceError('TOO_MANY_STAFF', { max: ATTENDANCE_LIMITS.staffMax });
    }
    const taken = new Set(existing.map((s) => s.code));
    const created: StaffRow[] = [];
    for (const [index, person] of people.entries()) {
      if (person.startedOn) checkFirstDay(person.startedOn, today);
      if (person.email) await refuseTakenEmail(tx, restaurantId, person.email, null, { index });
      // "Today" on the form is the running shift, as without a day.
      const startedOn = !person.startedOn || person.startedOn === today ? firstDay : person.startedOn;
      const code = newStaffCode(taken, random);
      taken.add(code);
      created.push(
        await tx.staffMember.create({
          data: { restaurantId, name: person.name, title: person.title, phone: person.phone ?? null, email: person.email ?? null, code, startedOn, createdAt: now },
          select: staffNow(now),
        }),
      );
    }
    return created;
  });
  return rows.map(toStaffView);
}

export interface StaffPatch {
  name?: string;
  title?: string | null;
  phone?: string | null;
  email?: string | null;
  /** A new free number; the phones that knew the old one have to type it again. */
  newCode?: true;
  /** Null = the business hours. */
  hours?: WeekHours | null;
  /** The first day something is expected of them. */
  startedOn?: string;
  /** The last one, of somebody who has left (see markLeft). */
  endedOn?: string;
}

/**
 * Locks the settings row, the lock of the whole business: numbers are given
 * and people are counted one request after the other. Returns the row.
 */
async function lockSettings(tx: Prisma.TransactionClient, restaurantId: string): Promise<SettingsRow> {
  await tx.$queryRaw`SELECT "id" FROM "attendance_settings" WHERE "restaurant_id" = ${restaurantId} FOR UPDATE`;
  const row = await tx.attendanceSettings.findUnique({ where: { restaurantId }, select: ATTENDANCE_SETTINGS_SELECT });
  if (!row) throw new AttendanceError('NOT_SET_UP');
  return row;
}

async function freeCode(tx: Prisma.TransactionClient, restaurantId: string): Promise<string> {
  const taken = await tx.staffMember.findMany({ where: { restaurantId }, select: { code: true } });
  return newStaffCode(new Set(taken.map((s) => s.code)), random);
}

/** The person, locked: a scan at the same moment waits (recordScan locks the same row). */
async function lockPerson(tx: Prisma.TransactionClient, restaurantId: string, staffId: string, now: Date): Promise<StaffRow> {
  await tx.$queryRaw`SELECT "id" FROM "staff_members" WHERE "id" = ${staffId} AND "restaurant_id" = ${restaurantId} FOR UPDATE`;
  const row = await tx.staffMember.findFirst({ where: { id: staffId, restaurantId }, select: staffNow(now) });
  if (!row) throw new AttendanceError('NOT_FOUND');
  return row;
}

/** A last day before a record of theirs cannot be true. */
async function refuseShiftsAfter(tx: Prisma.TransactionClient, staffId: string, day: string): Promise<void> {
  if (await tx.staffShift.findFirst({ where: { staffId, day: { gt: day } }, select: { id: true } })) throw new AttendanceError('BAD_DAY');
}

export async function updateStaff(restaurantId: string, staffId: string, patch: StaffPatch, now: Date = new Date()): Promise<StaffView> {
  const today = dayKeyInZone(now, resolveDisplayTimeZone());
  const row = await prisma.$transaction(async (tx) => {
    if (patch.newCode || patch.email) await lockSettings(tx, restaurantId);
    const current = toStaffView(await lockPerson(tx, restaurantId, staffId, now));
    const newEmail = patch.email !== undefined && patch.email !== current.email;
    if (newEmail && patch.email) await refuseTakenEmail(tx, restaurantId, patch.email, staffId);
    const data: Prisma.StaffMemberUpdateInput = {
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
      // The invitation that went to the old address must not let its reader in.
      ...(newEmail ? { email: patch.email, linkVersion: { increment: 1 } } : {}),
      ...(patch.newCode ? { code: await freeCode(tx, restaurantId) } : {}),
    };
    const startedOn = patch.startedOn ?? current.startedOn;
    const endedOn = patch.endedOn ?? current.endedOn;
    if (startedOn !== current.startedOn) {
      checkFirstDay(startedOn, today);
      data.startedOn = startedOn;
    }
    if (endedOn !== current.endedOn) {
      // Not archived: a colleague brought them back in the meantime, and there is no last day to change.
      if (!current.archived || endedOn === null || endedOn > today) throw new AttendanceError('BAD_DAY');
      await refuseShiftsAfter(tx, staffId, endedOn);
      data.endedOn = endedOn;
    }
    if ((data.startedOn || data.endedOn) && endedOn !== null && endedOn < startedOn) throw new AttendanceError('BAD_DAY');
    if (patch.hours !== undefined && !sameWeekHours(patch.hours, current.hours.hours)) {
      data.hours = patch.hours ? weekJson(patch.hours) : Prisma.DbNull;
      // Before they were on the list no hours of theirs were in force, however far back their first day lies.
      const addedOn = dayKeyInZone(current.addedAt, resolveDisplayTimeZone());
      data.hoursHistory = historyJson(historyAfterChange(current.hours, today, startedOn > addedOn ? startedOn : addedOn));
    }
    // A new number also forgets the phones that knew the old one. Whoever signed in did so without it.
    if (patch.newCode) await tx.staffDevice.deleteMany({ where: { staffId, signedInAt: null } });
    return tx.staffMember.update({ where: { id: staffId }, data, select: staffNow(now) });
  });
  return toStaffView(row);
}

/**
 * Somebody has left. `lastDay` is what the owner says: they often get to this
 * days later, and every day in between would read "did not come". Without it,
 * the last day there is something of them. Whoever is still checked in is
 * checked out now, or they never could be: their number stops working. Open
 * for so long that the way out was probably forgotten, it is a missing one.
 */
export async function markLeft(
  restaurantId: string,
  staffId: string,
  lastDay: string | null,
  editedBy: string,
  now: Date = new Date(),
): Promise<{ staff: StaffView; checkedOutAt: Date | null }> {
  const today = dayKeyInZone(now, resolveDisplayTimeZone());
  return prisma.$transaction(async (tx) => {
    const settings = toSettingsView(await lockSettings(tx, restaurantId));
    const current = toStaffView(await lockPerson(tx, restaurantId, staffId, now));
    if (current.archived) return { staff: current, checkedOutAt: null };
    const open = await tx.staffShift.findFirst({
      where: { staffId, outAt: null },
      orderBy: { inAt: 'desc' },
      select: { id: true, day: true, inAt: true, outAt: true, flags: true, editedAt: true },
    });
    const state = stateOf(open, current.hours, settings, now);
    const inside = state.kind === 'in' && !state.ask;
    if (open && state.kind === 'in') {
      await tx.staffShift.update({
        where: { id: open.id },
        // A time somebody had corrected before keeps that mark, so that taking this back cannot wipe it.
        data: inside ? { outAt: now, outVia: 'manual', ...(open.editedAt ? {} : { editedAt: now, editedBy }) } : { flags: { push: 'no_out' } },
        select: { id: true },
      });
    }
    const known = (await loadStaffRecords(settings, now, tx, staffId)).get(staffId);
    // Tonight's shift can belong to tomorrow; then that is their last day.
    const latest = known && known.lastShift !== null && known.lastShift > today ? known.lastShift : today;
    // What there is of them from before their first day (a trial shift) is no last day of somebody who has begun since.
    const usual = known && (known.last >= current.startedOn || current.startedOn > today) ? known.last : current.startedOn < latest ? current.startedOn : latest;
    const endedOn = lastDay ?? usual;
    // Entered ahead of time and never came: then no day of theirs counts.
    if (endedOn > latest || (endedOn < current.startedOn && current.startedOn <= today)) throw new AttendanceError('BAD_DAY');
    await refuseShiftsAfter(tx, staffId, endedOn);
    // Their panel closes with the job: phones are signed out, open invitations end.
    await tx.staffDevice.updateMany({ where: { staffId }, data: { signedInAt: null } });
    const row = await tx.staffMember.update({
      where: { id: staffId },
      data: { archivedAt: now, endedOn, linkVersion: { increment: 1 } },
      select: staffNow(now),
    });
    return { staff: toStaffView(row), checkedOutAt: inside ? now : null };
  });
}

/** Somebody who had left is back; the days they were away expect nothing of them. */
export async function bringBack(restaurantId: string, staffId: string, now: Date = new Date()): Promise<StaffView> {
  const timeZone = resolveDisplayTimeZone();
  const today = dayKeyInZone(now, timeZone);
  const row = await prisma.$transaction(async (tx) => {
    const settings = toSettingsView(await lockSettings(tx, restaurantId));
    const found = await lockPerson(tx, restaurantId, staffId, now);
    if (found.archivedAt === null) return found;
    const active = await tx.staffMember.count({ where: { restaurantId, archivedAt: null } });
    if (active >= ATTENDANCE_LIMITS.staffMax) throw new AttendanceError('TOO_MANY_STAFF', { max: ATTENDANCE_LIMITS.staffMax });
    const { hours, endedOn } = toStaffView(found);
    // Taken back the same day it was a mistake, and nothing changes. After
    // midnight the shift of the evening before is still the same working day.
    const workday = (at: Date) => dayForScan(at, (day) => hoursOn(day, hours, settings.hours), timeZone);
    const undone = dayKeyInZone(found.archivedAt, timeZone) === today || workday(found.archivedAt) === workday(now);
    if (undone) await reopenLastStay(tx, staffId, now, found.archivedAt);
    // Back at noon: hours that began in the morning are not held against them.
    const planned = hoursOn(today, { hours: hours.hours, history: [], days: hours.days }, settings.hours);
    const begun = planned !== null && planOn(today, planned, timeZone).start < now;
    const awayUntil = begun ? today : shiftDayKey(today, -1);
    const history = undone ? hours.history : historyAfterReturn(hours, endedOn ?? today, awayUntil);
    // Shifts planned for the days they were away would read "did not come".
    if (!undone && endedOn) await tx.staffDayPlan.deleteMany({ where: { staffId, day: { gt: endedOn, lte: awayUntil } } });
    return tx.staffMember.update({
      where: { id: staffId },
      data: { archivedAt: null, endedOn: null, hoursHistory: historyJson(history) },
      select: staffNow(now),
    });
  });
  return toStaffView(row);
}

export interface StaffRecords {
  /** The last day with a scan or an entered time. */
  lastShift: string | null;
  /** The last day there is something of them, a day off or a sick day too. */
  last: string;
  /** Since when they are at work now. */
  insideSince: Date | null;
  /** The same, when it is so long ago that the way out was probably forgotten. */
  forgottenSince: Date | null;
}

/** What is known of each person, for choosing their last day. People without anything are left out. */
export async function loadStaffRecords(
  settings: Pick<AttendanceSettingsView, 'restaurantId' | 'hours'>,
  now: Date = new Date(),
  db: Prisma.TransactionClient = prisma,
  staffId?: string,
): Promise<Map<string, StaffRecords>> {
  const where = { restaurantId: settings.restaurantId, ...(staffId ? { staffId } : {}) };
  const [shifts, leaves, open] = await Promise.all([
    db.staffShift.groupBy({ by: ['staffId'], where, _max: { day: true } }),
    db.staffLeave.groupBy({ by: ['staffId'], where: { ...where, day: { lte: dayKeyInZone(now, resolveDisplayTimeZone()) } }, _max: { day: true } }),
    db.staffShift.findMany({
      where: { ...where, outAt: null, inAt: { gt: new Date(now.getTime() - OPEN_FORGOTTEN_MS) } },
      orderBy: { inAt: 'asc' },
      select: { staffId: true, day: true, inAt: true, outAt: true, flags: true, staff: { select: staffNow(now) } },
    }),
  ]);
  const nothing = { insideSince: null, forgottenSince: null };
  const records = new Map<string, StaffRecords>();
  for (const row of shifts) {
    records.set(row.staffId, { lastShift: row._max.day, last: row._max.day!, ...nothing });
  }
  for (const row of leaves) {
    const known = records.get(row.staffId) ?? { lastShift: null, last: row._max.day!, ...nothing };
    records.set(row.staffId, { ...known, last: known.last > row._max.day! ? known.last : row._max.day! });
  }
  for (const row of open) {
    const state = stateOf(row, toStaffView(row.staff).hours, settings, now);
    const known = records.get(row.staffId);
    if (known && state.kind === 'in') known[state.ask ? 'forgottenSince' : 'insideSince'] = state.since;
  }
  return records;
}

/** Deletes the person with every record of theirs, in the activity log too. */
export async function deleteStaff(restaurantId: string, staffId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.staffMember.deleteMany({ where: { id: staffId, restaurantId } });
    if (count === 0) throw new AttendanceError('NOT_FOUND');
    await forgetStaffInLog(staffId, tx);
  });
}

// ─── the report ───────────────────────────────────────────────────────────

export const SHIFT_SELECT = {
  id: true,
  staffId: true,
  day: true,
  inAt: true,
  outAt: true,
  inVia: true,
  outVia: true,
  inDeviceId: true,
  outDeviceId: true,
  inDistance: true,
  outDistance: true,
  flags: true,
  note: true,
  editedAt: true,
  firstInAt: true,
  firstOutAt: true,
} satisfies Prisma.StaffShiftSelect;

type ShiftRow = Prisma.StaffShiftGetPayload<{ select: typeof SHIFT_SELECT }>;

export interface AttendanceReport {
  from: string;
  to: string;
  /** In list order; people who left are included while the period still has days of theirs. */
  staff: StaffView[];
  reports: StaffReport<ShiftRow>[];
  /** `staffId|day` → people who used the same phone that day. */
  shared: Map<string, string[]>;
}

export async function loadAttendanceReport(
  restaurantId: string,
  settings: AttendanceSettingsView,
  range: { from: string; to: string },
  now: Date = new Date(),
  /** `overtime`: count the time over the weekly limit; whole weeks or months only. `staffId`: this person alone. */
  options: { overtime?: boolean; staffId?: string } = {},
): Promise<AttendanceReport> {
  const only = options.staffId ? { staffId: options.staffId } : {};
  const [people, shifts, leaves] = await prisma.$transaction([
    prisma.staffMember.findMany({
      where: {
        restaurantId,
        ...(options.staffId ? { id: options.staffId } : {}),
        OR: [
          { startedOn: { lte: range.to }, OR: [{ archivedAt: null }, { endedOn: { gte: range.from } }] },
          // Came before the first day that was entered for them.
          { shifts: { some: { day: { gte: range.from, lte: range.to } } } },
        ],
      },
      select: staffWithPlan(range),
    }),
    prisma.staffShift.findMany({
      where: { restaurantId, ...only, day: { gte: options.overtime ? overtimeFrom(range.from) : range.from, lte: range.to } },
      select: SHIFT_SELECT,
      orderBy: { inAt: 'asc' },
    }),
    prisma.staffLeave.findMany({
      where: { restaurantId, ...only, day: { gte: range.from, lte: range.to } },
      select: { staffId: true, day: true, kind: true },
    }),
  ]);
  const staff = sortStaff(people.map(toStaffView));
  const known = new Set(staff.map((s) => s.id));
  const reports = buildReport<ShiftRow>({
    staff,
    business: settings.hours,
    graceMinutes: settings.graceMinutes,
    shifts: shifts.filter((s) => known.has(s.staffId)),
    leaves: leaves.map((l) => ({ staffId: l.staffId, day: l.day, kind: l.kind === 'sick' ? ('sick' as const) : ('leave' as const) })),
    pauses: settings.pauses,
    ...(options.overtime ? { overtime: settings.overtime } : {}),
    from: range.from,
    to: range.to,
    now,
  });
  return { ...range, staff, reports, shared: sharedPhones(shifts) };
}

export interface OwnWeek {
  state: DoorState;
  /** The working day the person is in, or would start with a scan now. */
  activeDay: string;
  /** Monday to Sunday of that day's week. */
  report: StaffReport<ShiftRow>;
  /** The week after it, once a shift is planned there; null until then. */
  next: StaffReport<ShiftRow> | null;
  /** The same week whether planned or not: the usual hours go on. */
  following: StaffReport<ShiftRow>;
}

/**
 * What a person sees about themselves: where they stand and their week.
 * `day`: right after a scan, the working day it was counted for.
 */
export async function loadOwnWeek(settings: AttendanceSettingsView, person: StaffView, now: Date = new Date(), day: string | null = null): Promise<OwnWeek> {
  const [open, last] = await Promise.all([
    prisma.staffShift.findFirst({
      where: { staffId: person.id, outAt: null },
      orderBy: { inAt: 'desc' },
      select: { day: true, inAt: true, outAt: true, flags: true },
    }),
    findLastStay(prisma, person.id),
  ]);
  const state = stateOf(open, person.hours, settings, now);
  const activeDay =
    day ??
    (open && state.kind === 'in'
      ? open.day
      : dayForScan(now, (d) => hoursOn(d, person.hours, settings.hours), resolveDisplayTimeZone(), last));
  const { from, to } = periodRange('week', activeDay);
  const nextWeek = periodRange('week', shiftDayKey(to, 1));
  const [shifts, leaves] = await prisma.$transaction([
    prisma.staffShift.findMany({
      where: { staffId: person.id, day: { gte: from, lte: to } },
      select: SHIFT_SELECT,
      orderBy: { inAt: 'asc' },
    }),
    prisma.staffLeave.findMany({
      where: { staffId: person.id, day: { gte: from, lte: nextWeek.to } },
      select: { staffId: true, day: true, kind: true },
    }),
  ]);
  const week = (range: { from: string; to: string }, scans: ShiftRow[]) =>
    buildReport<ShiftRow>({
      staff: [person],
      business: settings.hours,
      graceMinutes: settings.graceMinutes,
      shifts: scans,
      leaves: leaves.map((l) => ({ ...l, kind: l.kind === 'sick' ? ('sick' as const) : ('leave' as const) })),
      pauses: settings.pauses,
      ...range,
      now,
    })[0];
  const planned = [...(person.hours.days?.keys() ?? [])].some((d) => d >= nextWeek.from && d <= nextWeek.to);
  const following = week(nextWeek, []);
  return { state, activeDay, report: week({ from, to }, shifts), next: planned ? following : null, following };
}

// ─── the door ─────────────────────────────────────────────────────────────

/** An answer that got lost: the same tap again within this time changes nothing. */
const REPEAT_MS = 2 * 60_000;

/** The stay the person scanned out of last. */
async function findLastStay(db: Prisma.TransactionClient, staffId: string): Promise<LastStay | null> {
  const row = await db.staffShift.findFirst({
    where: { staffId, outAt: { not: null } },
    orderBy: { outAt: 'desc' },
    select: { day: true, outAt: true },
  });
  return row?.outAt ? { day: row.day, outAt: row.outAt } : null;
}

/** Where a person stands, seen with the hours planned for the day of their open stay. */
function stateOf(
  open: Parameters<typeof doorState>[0] & { day: string } | null,
  hours: HoursSource,
  settings: Pick<AttendanceSettingsView, 'hours'>,
  now: Date,
): DoorState {
  return doorState(open, now, open && planEndOn(open.day, hours, settings.hours));
}

export async function loadDoorState(settings: AttendanceSettingsView, person: StaffView, now: Date = new Date()): Promise<DoorState> {
  const open = await prisma.staffShift.findFirst({
    where: { staffId: person.id, outAt: null },
    orderBy: { inAt: 'desc' },
    select: { day: true, inAt: true, outAt: true, flags: true },
  });
  return stateOf(open, person.hours, settings, now);
}

export interface ScanInput {
  settings: AttendanceSettingsView;
  staffId: string;
  intent: 'in' | 'out';
  /** The code or the tag at the door, or the number typed on the door screen. */
  via: 'qr' | 'nfc' | 'screen';
  /** The remembered phone; null on the door screen. */
  deviceId: string | null;
  /** They signed in on it with their own link or password: another phone than before is no surprise. */
  signedIn?: boolean;
  /** Metres to the business when the position was checked. */
  distance: number | null;
  /** The position was asked for but the phone could not say it precisely. */
  unclearPlace: boolean;
  now?: Date;
}

export interface ScanResult {
  kind: 'in' | 'out';
  at: Date;
  day: string;
  /** The tap had already been counted. */
  repeated: boolean;
}

export async function recordScan(input: ScanInput): Promise<ScanResult> {
  const now = input.now ?? new Date();
  const { settings, staffId, deviceId } = input;
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "staff_members"
      WHERE "id" = ${staffId} AND "restaurant_id" = ${settings.restaurantId} AND "archived_at" IS NULL
      FOR UPDATE`;
    if (locked.length === 0) throw new AttendanceError('STAFF_GONE');
    const [person, open, last] = await Promise.all([
      tx.staffMember.findUniqueOrThrow({ where: { id: staffId }, select: staffNow(now) }),
      tx.staffShift.findFirst({
        where: { staffId, outAt: null },
        orderBy: { inAt: 'desc' },
        select: { id: true, day: true, inAt: true, outAt: true, flags: true },
      }),
      findLastStay(tx, staffId),
    ]);
    const source = toStaffView(person).hours;
    const state = stateOf(open, source, settings, now);

    const flags: ShiftFlag[] = [];
    if (input.unclearPlace) flags.push('unclear_place');
    if (deviceId && !input.signedIn) {
      const [sameDevice, anyDevice] = await Promise.all([
        tx.staffShift.findFirst({ where: { staffId, OR: [{ inDeviceId: deviceId }, { outDeviceId: deviceId }] }, select: { id: true } }),
        tx.staffShift.findFirst({ where: { staffId, OR: [{ inDeviceId: { not: null } }, { outDeviceId: { not: null } }] }, select: { id: true } }),
      ]);
      if (anyDevice && !sameDevice) flags.push('new_phone');
    }

    if (input.intent === 'in') {
      if (open && state.kind === 'in') {
        if (now.getTime() - open.inAt.getTime() < REPEAT_MS) return { kind: 'in', at: open.inAt, day: open.day, repeated: true };
        // Without the time: a phone that only typed a number must not learn it.
        if (!state.ask) throw new AttendanceError('ALREADY_IN');
      }
      // Whatever is still open was never scanned out.
      if (open) {
        await tx.staffShift.updateMany({
          where: { staffId, outAt: null, NOT: { flags: { has: 'no_out' } } },
          data: { flags: { push: 'no_out' } },
        });
      }
      const day = dayForScan(now, (d) => hoursOn(d, source, settings.hours), resolveDisplayTimeZone(), last);
      await tx.staffShift.create({
        data: {
          restaurantId: settings.restaurantId,
          staffId,
          day,
          inAt: now,
          inVia: input.via,
          inDeviceId: deviceId,
          inDistance: input.distance,
          flags,
        },
        select: { id: true },
      });
      return { kind: 'in', at: now, day, repeated: false };
    }

    if (!open || state.kind === 'out') {
      if (last && now.getTime() - last.outAt.getTime() < REPEAT_MS) {
        return { kind: 'out', at: last.outAt, day: last.day, repeated: true };
      }
      throw new AttendanceError('NOT_IN');
    }
    await tx.staffShift.update({
      where: { id: open.id },
      data: {
        outAt: now,
        outVia: input.via,
        outDeviceId: deviceId,
        outDistance: input.distance,
        flags: { set: readShiftFlags([...open.flags, ...flags]) },
      },
      select: { id: true },
    });
    return { kind: 'out', at: now, day: open.day, repeated: false };
  });
}

/** The person with this number, if they work here. */
export async function findStaffByCode(restaurantId: string, code: string): Promise<StaffView | null> {
  const row = await prisma.staffMember.findUnique({ where: { restaurantId_code: { restaurantId, code } }, select: staffNow(new Date()) });
  return row && row.archivedAt === null ? toStaffView(row) : null;
}

export interface KnownPhone {
  /** Stands for the phone in the records, whoever uses it. */
  deviceId: string;
  /** They signed in to their panel on it (CLAUDE.md §69), so it is theirs without a scan. */
  signedIn: boolean;
  staff: StaffView;
}

/** Whose phone this is; null when unknown or the person left. */
export async function findPhone(restaurantId: string, tokenHash: string): Promise<KnownPhone | null> {
  const row = await prisma.staffDevice.findUnique({
    where: { tokenHash },
    select: { id: true, phoneId: true, signedInAt: true, restaurantId: true, staff: { select: { ...staffNow(new Date()), restaurantId: true } } },
  });
  if (!row || row.restaurantId !== restaurantId || row.staff.restaurantId !== restaurantId || row.staff.archivedAt !== null) return null;
  return { deviceId: row.phoneId ?? row.id, signedIn: row.signedInAt !== null, staff: toStaffView(row.staff) };
}

/**
 * The token a phone goes on with once somebody has typed their number on it.
 * Usually its own: a phone that changes hands keeps its row, so the report can
 * tell. One made for another business stays there. And one a colleague is
 * signed in to their panel with stays theirs: four digits typed at the door
 * must never open somebody's panel, so this person gets a token beside it
 * (`phoneId` keeps the two together in the records).
 */
export async function claimPhoneToken(restaurantId: string, staffId: string, token: string | null): Promise<{ token: string; phoneId: string | null }> {
  if (!token) return { token: newPhoneToken(), phoneId: null };
  const row = await prisma.staffDevice.findUnique({
    where: { tokenHash: phoneTokenHash(token) },
    select: { id: true, phoneId: true, restaurantId: true, staffId: true, signedInAt: true },
  });
  if (row && row.restaurantId !== restaurantId) return { token: newPhoneToken(), phoneId: null };
  if (row && row.signedInAt && row.staffId !== staffId) return { token: newPhoneToken(), phoneId: row.phoneId ?? row.id };
  return { token, phoneId: null };
}

/** Has this phone already recorded a scan of this person (and so been at the door with them)? */
export async function hasScannedWith({ deviceId, staff }: Pick<KnownPhone, 'deviceId' | 'staff'>): Promise<boolean> {
  const shift = await prisma.staffShift.findFirst({
    where: { staffId: staff.id, OR: [{ inDeviceId: deviceId }, { outDeviceId: deviceId }] },
    select: { id: true },
  });
  return shift !== null;
}

/** Remembers whose phone it is (see claimPhoneToken); returns what stands for the phone in the records. */
export async function rememberPhone(restaurantId: string, staffId: string, tokenHash: string, phoneId: string | null = null): Promise<string> {
  return prisma.$transaction(async (tx) => {
    // Whoever it belongs to now, nobody else stays signed in with it.
    await tx.staffDevice.updateMany({ where: { tokenHash, NOT: { staffId } }, data: { signedInAt: null } });
    const row = await tx.staffDevice.upsert({
      where: { tokenHash },
      create: { restaurantId, staffId, tokenHash, phoneId },
      update: { staffId, lastSeenAt: new Date() },
      select: { id: true, phoneId: true },
    });
    return row.phoneId ?? row.id;
  });
}

export async function forgetPhone(tokenHash: string): Promise<void> {
  await prisma.staffDevice.deleteMany({ where: { tokenHash } });
}

// ─── corrections by a manager ─────────────────────────────────────────────

export interface ShiftTimes {
  day: string;
  /** Minutes after midnight of `day`. */
  start: number;
  /** At or before `start` = the next day; null = still here (today only). */
  end: number | null;
  note: string | null;
  /**
   * The record as the dialog showed it. One that has changed since (the person
   * scanned out while the owner was typing) is not overwritten.
   */
  seen?: { start: number; end: number | null } | null;
}

const minuteOf = (at: Date): number => Math.floor(at.getTime() / 60_000);

function shiftInstants(times: ShiftTimes): { inAt: Date; outAt: Date | null } {
  const midnight = zonedDayStart(times.day, resolveDisplayTimeZone()).getTime();
  const inAt = new Date(midnight + times.start * 60_000);
  if (times.end === null) return { inAt, outAt: null };
  if (times.end === times.start) throw new AttendanceError('BAD_TIMES');
  const end = times.end > times.start ? times.end : times.end + 24 * 60;
  return { inAt, outAt: new Date(midnight + end * 60_000) };
}

/** Is the stored record still the one the dialog was opened with? */
function isAsSeen(stored: { day: string; inAt: Date; outAt: Date | null }, seen: { start: number; end: number | null }): boolean {
  const midnight = minuteOf(zonedDayStart(stored.day, resolveDisplayTimeZone()));
  return minuteOf(stored.inAt) - midnight === seen.start && (stored.outAt && minuteOf(stored.outAt) - midnight) === seen.end;
}

/** Adds a record (`shiftId` null) or changes its times. Two records of one person never overlap. */
export async function saveShift(
  restaurantId: string,
  staffId: string,
  shiftId: string | null,
  times: ShiftTimes,
  editedBy: string,
  now: Date = new Date(),
): Promise<string> {
  // Only the note is new: the times stay whatever they are, a forgotten way out too.
  const noteOnly = shiftId !== null && times.seen?.start === times.start && times.seen.end === times.end;
  const typed = noteOnly ? null : shiftInstants(times);
  if (typed) {
    if (typed.inAt > now || (typed.outAt && typed.outAt > now)) throw new AttendanceError('IN_FUTURE');
    // Without a way out the person has to be at work right now.
    if (typed.outAt === null && doorState({ inAt: typed.inAt, outAt: null }, now).kind === 'out') throw new AttendanceError('BAD_TIMES');
  }
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "staff_members" WHERE "id" = ${staffId} AND "restaurant_id" = ${restaurantId} FOR UPDATE`;
    if (locked.length === 0) throw new AttendanceError('NOT_FOUND');
    const existing = shiftId
      ? await tx.staffShift.findFirst({
          where: { id: shiftId, staffId, restaurantId },
          select: { day: true, inAt: true, outAt: true, flags: true, outVia: true, inVia: true, editedAt: true },
        })
      : null;
    if (shiftId && !existing) throw new AttendanceError('NOT_FOUND');
    if (existing && times.seen && !isAsSeen(existing, times.seen)) throw new AttendanceError('CHANGED');
    if (!typed) {
      const { id } = await tx.staffShift.update({ where: { id: shiftId! }, data: { note: times.note }, select: { id: true } });
      return id;
    }

    // The dialog knows whole minutes: a time nobody changed keeps its seconds.
    const kept = <T extends Date | null>(stored: Date | null | undefined, wanted: T): T =>
      stored && wanted && minuteOf(stored) === minuteOf(wanted) ? (stored as T) : wanted;
    const inAt = kept(existing?.inAt, typed.inAt);
    const outAt = kept(existing?.outAt, typed.outAt);

    const others = await tx.staffShift.findMany({
      where: {
        staffId,
        ...(shiftId ? { id: { not: shiftId } } : {}),
        inAt: { gte: new Date(inAt.getTime() - 2 * 86_400_000), lt: outAt ?? now },
      },
      select: { inAt: true, outAt: true, flags: true },
    });
    for (const other of others) {
      // A record without a way out only blocks the time after it while the person is really still in.
      const state = doorState(other, now);
      const until = other.outAt ?? (state.kind === 'in' ? now : other.inAt);
      // By the minute on both sides, as the owner reads them: out at 08:55 and in at 08:55 touch, they do not overlap.
      if (minuteOf(other.inAt) < minuteOf(outAt ?? now) && minuteOf(until) > minuteOf(inAt)) throw new AttendanceError('OVERLAP');
    }
    const changed = inAt !== existing?.inAt || outAt !== existing?.outAt;
    const data = { day: times.day, inAt, outAt, note: times.note, ...(changed ? { editedAt: now, editedBy } : {}) };
    if (!existing) {
      const row = await tx.staffShift.create({
        data: { restaurantId, staffId, inVia: 'manual', ...(outAt ? { outVia: 'manual' } : {}), ...data },
        select: { id: true },
      });
      return row.id;
    }
    // What the door had written stays next to the first correction, for the person whose time it is.
    const first = changed && existing.editedAt === null && existing.inVia !== 'manual' ? { firstInAt: existing.inAt, firstOutAt: existing.outAt } : {};
    const row = await tx.staffShift.update({
      where: { id: shiftId! },
      data: {
        ...data,
        ...first,
        outVia: outAt ? existing.outVia ?? 'manual' : null,
        // Nothing is missing any more: there is a way out, or the person is at work right now.
        flags: { set: readShiftFlags(existing.flags).filter((flag) => flag !== 'no_out') },
      },
      select: { id: true },
    });
    return row.id;
  });
}

/**
 * The newest stay goes on as if nobody had closed it, as long as it still can:
 * a missing way out is not missing yet, and a way out that `markLeft` wrote at
 * `closedAt` goes again, with its mark.
 */
async function reopenLastStay(tx: Prisma.TransactionClient, staffId: string, now: Date, closedAt: Date | null = null): Promise<void> {
  const last = await tx.staffShift.findFirst({
    where: { staffId },
    orderBy: { inAt: 'desc' },
    select: { id: true, inAt: true, outAt: true, outVia: true, flags: true, editedAt: true },
  });
  if (!last || doorState({ inAt: last.inAt, outAt: null }, now).kind === 'out') return;
  const isClosing = (at: Date | null) => closedAt !== null && at?.getTime() === closedAt.getTime();
  const written = last.outVia === 'manual' && isClosing(last.outAt);
  const flags = readShiftFlags(last.flags);
  if (!written && (last.outAt !== null || !flags.includes('no_out'))) return;
  await tx.staffShift.update({
    where: { id: last.id },
    data: {
      ...(written ? { outAt: null, outVia: null } : {}),
      ...(written && isClosing(last.editedAt) ? { editedAt: null, editedBy: null } : {}),
      flags: { set: flags.filter((flag) => flag !== 'no_out') },
    },
    select: { id: true },
  });
}

/**
 * A check-in that was a mistake ("Yeni giriş yapıyorum" tapped while still at
 * work) had closed the one before it: without it, that one goes on.
 */
export async function deleteShift(restaurantId: string, shiftId: string, now: Date = new Date()): Promise<{ staffId: string; day: string }> {
  const row = await prisma.staffShift.findFirst({ where: { id: shiftId, restaurantId }, select: { staffId: true, day: true } });
  if (!row) throw new AttendanceError('NOT_FOUND');
  await prisma.$transaction(async (tx) => {
    const [person] = await tx.$queryRaw<{ archived_at: Date | null }[]>`
      SELECT "archived_at" FROM "staff_members" WHERE "id" = ${row.staffId} FOR UPDATE`;
    await tx.staffShift.deleteMany({ where: { id: shiftId, restaurantId } });
    // Whoever has left cannot scan out any more.
    if (person?.archived_at === null) await reopenLastStay(tx, row.staffId, now);
  });
  return row;
}

/** Marks days off (or clears them with `kind` null) for people of this business. */
export async function setLeave(
  restaurantId: string,
  staffIds: readonly string[] | 'everyone',
  days: readonly string[],
  kind: LeaveKind | null,
): Promise<{ people: number; days: number }> {
  const people = await prisma.staffMember.findMany({
    where: { restaurantId, archivedAt: null, ...(staffIds === 'everyone' ? {} : { id: { in: [...staffIds] } }) },
    select: { id: true },
  });
  if (people.length === 0) throw new AttendanceError('NOT_FOUND');
  const ids = people.map((p) => p.id);
  const clear = prisma.staffLeave.deleteMany({ where: { restaurantId, staffId: { in: ids }, day: { in: [...days] } } });
  if (!kind) {
    await clear;
    return { people: ids.length, days: days.length };
  }
  await prisma.$transaction([
    clear,
    prisma.staffLeave.createMany({
      data: ids.flatMap((staffId) => days.map((day) => ({ restaurantId, staffId, day, kind }))),
      skipDuplicates: true,
    }),
  ]);
  return { people: ids.length, days: days.length };
}

// ─── the shift plan ───────────────────────────────────────────────────────

export interface PlanChange {
  staffId: string;
  day: string;
  /** 'off' = no work that day; null = back to the usual hours. */
  hours: DayHours | 'off' | null;
}

/** Writes days of the shift plan. People and days outside their employment are left out, not refused. */
export async function savePlan(restaurantId: string, changes: readonly PlanChange[]): Promise<{ saved: number }> {
  const people = await prisma.staffMember.findMany({
    where: { restaurantId, id: { in: [...new Set(changes.map((change) => change.staffId))] } },
    select: { id: true, startedOn: true, endedOn: true },
  });
  const known = new Map(people.map((person) => [person.id, person]));
  // The last word for a cell counts, as in the order they were tapped.
  const cells = new Map<string, PlanChange>();
  for (const change of changes) {
    const person = known.get(change.staffId);
    if (!person || change.day < person.startedOn || (person.endedOn !== null && change.day > person.endedOn)) continue;
    cells.set(`${change.staffId}|${change.day}`, change);
  }
  if (cells.size === 0) throw new AttendanceError('NOT_FOUND');
  const days = [...new Set([...cells.values()].map((change) => change.day))];
  await prisma.$transaction(async (tx) => {
    // Two people planning at once: one after the other, never half of each.
    await lockSettings(tx, restaurantId);
    const saved = await tx.staffDayPlan.findMany({
      where: { restaurantId, day: { in: days }, staffId: { in: [...known.keys()] } },
      select: { staffId: true, day: true, start: true, end: true },
    });
    const stands = new Map(saved.map((row) => [`${row.staffId}|${row.day}`, row]));
    // The same hours once more are no change: a new row would tell the person that their day is another one.
    const wanted = [...cells].flatMap(([key, change]) => {
      const row = stands.get(key);
      const same =
        change.hours === null ? !row : row !== undefined && (change.hours === 'off' ? row.start === null : row.start === change.hours.start && row.end === change.hours.end);
      return same ? [] : [change];
    });
    const byDay = new Map<string, string[]>();
    for (const { staffId, day } of wanted) byDay.set(day, [...(byDay.get(day) ?? []), staffId]);
    for (const [day, ids] of byDay) await tx.staffDayPlan.deleteMany({ where: { restaurantId, day, staffId: { in: ids } } });
    await tx.staffDayPlan.createMany({
      data: wanted.flatMap(({ staffId, day, hours }) =>
        hours === null ? [] : [{ restaurantId, staffId, day, start: hours === 'off' ? null : hours.start, end: hours === 'off' ? null : hours.end }],
      ),
    });
  });
  return { saved: cells.size };
}

/** Who works here in a week, with the plan of that week and the one before it. */
export async function loadPlannedStaff(
  restaurantId: string,
  week: { from: string; to: string },
): Promise<{ staff: StaffView[]; leaves: { staffId: string; day: string; kind: LeaveKind }[] }> {
  const [people, leaves] = await prisma.$transaction([
    prisma.staffMember.findMany({
      where: { restaurantId, archivedAt: null, startedOn: { lte: week.to } },
      select: staffWithPlan({ from: shiftDayKey(week.from, -7), to: week.to }),
    }),
    prisma.staffLeave.findMany({
      where: { restaurantId, day: { gte: week.from, lte: week.to } },
      select: { staffId: true, day: true, kind: true },
    }),
  ]);
  return {
    staff: sortStaff(people.map(toStaffView)),
    leaves: leaves.map((leave) => ({ ...leave, kind: leave.kind === 'sick' ? ('sick' as const) : ('leave' as const) })),
  };
}
