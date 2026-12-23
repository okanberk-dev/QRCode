/**
 * The Monday staff hours e-mail (CLAUDE.md §68): which week, who gets it,
 * what it says, and one mail per week whatever happens. The database part is
 * skipped unless TEST_DATABASE_URL points at a scratch database.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { DEFAULT_WEEK_HOURS, buildReport, type ReportShift } from '../src/lib/attendance';
import { buildReportView, type PanelShiftSource } from '../src/lib/attendance-panel';
import { isCatchUpDay, lastFullWeek, runAttendanceWeekly, weeklyMailParams, weeklyReportEmail, worthSending } from '../src/lib/attendance-weekly';
import { renderAttendanceWeekly, shownPeople, weekRangeText, weekdayNames } from '../src/lib/email/templates/attendance-weekly';
import { ATTENDANCE_WEEK, weeklyPerson } from './fixtures/mail/g9-attendance';

const at = (day: string, clock: string) => new Date(`${day}T${clock}:00+03:00`);

describe('the week of the mail', () => {
  it('is the last Monday to Sunday that is over in the business’s own time zone', () => {
    assert.equal(lastFullWeek(at('2026-12-21', '12:00')), '2026-12-14');
    assert.equal(lastFullWeek(at('2026-12-21', '00:00')), '2026-12-14', 'Monday has just begun; in UTC it is still Sunday');
    assert.equal(lastFullWeek(at('2026-12-20', '23:59')), '2026-12-07', 'Sunday is not over');
    assert.equal(lastFullWeek(at('2026-12-27', '23:59')), '2026-12-14', 'a late run sends the same week');
    assert.equal(lastFullWeek(at('2027-01-04', '12:00')), '2026-12-28');
  });
});

describe('who gets it', () => {
  it('the report address of the business, else the owner', () => {
    assert.equal(weeklyReportEmail({ notificationEmail: ' sube@ornek.com ', user: { email: 'sahip@ornek.com' } }), 'sube@ornek.com');
    assert.equal(weeklyReportEmail({ notificationEmail: '  ', user: { email: 'sahip@ornek.com' } }), 'sahip@ornek.com');
    assert.equal(weeklyReportEmail({ notificationEmail: null, user: null }), null);
  });

  it('only for a week with something planned or worked; a paused door needs records', () => {
    const sum = { ...ZERO };
    assert.equal(worthSending({ sum }, true, true), false);
    assert.equal(worthSending({ sum: { ...sum, plannedMinutes: 540 } }, true, true), true);
    assert.equal(worthSending({ sum: { ...sum, plannedMinutes: 540 } }, true, false), false, 'nobody has scanned for weeks: said once is enough');
    assert.equal(worthSending({ sum: { ...sum, plannedMinutes: 540 } }, false, true), false);
    assert.equal(worthSending({ sum: { ...sum, plannedMinutes: 540, workedDays: 1 } }, false, false), true);
  });
});

const ZERO = {
  minutes: 0,
  plannedMinutes: 0,
  workedDays: 0,
  lateCount: 0,
  lateMinutes: 0,
  earlyCount: 0,
  earlyMinutes: 0,
  absentCount: 0,
  missingOutCount: 0,
  leaveCount: 0,
  sickCount: 0,
  overtimeMinutes: 0,
};

const stay = (id: string, staffId: string, day: string, from: string, to: string | null): PanelShiftSource & ReportShift => ({
  id,
  staffId,
  day,
  inAt: at(day, from),
  outAt: to ? at(day, to) : null,
  flags: [],
  inVia: 'qr',
  outVia: to ? 'qr' : null,
  inDistance: 12,
  outDistance: null,
  note: null,
  editedAt: null,
});

describe('from the report to the mail', () => {
  const now = at('2026-12-21', '12:00');
  const staff = [
    { id: 'a', name: 'Ayşe Yılmaz', title: 'Garson', archived: false },
    { id: 'c', name: 'Can Aydın', title: null, archived: false },
  ];
  const reports = buildReport({
    staff: staff.map((s) => ({ id: s.id, startedOn: '2026-12-01', endedOn: null, hours: { hours: null, history: [] } })),
    business: { hours: DEFAULT_WEEK_HOURS, history: [] },
    graceMinutes: 5,
    shifts: [
      stay('1', 'a', '2026-12-14', '09:00', '18:00'),
      stay('2', 'c', '2026-12-15', '09:12', null),
      stay('3', 'c', '2026-12-18', '09:00', null),
      stay('4', 'c', '2026-12-19', '09:04', '18:00'),
    ],
    leaves: [{ staffId: 'a', day: '2026-12-16', kind: 'sick' }],
    from: '2026-12-14',
    to: '2026-12-20',
    now,
  });
  const view = buildReportView({ staff, reports, shared: new Map() }, 'week', '2026-12-14', now);
  const params = weeklyMailParams({ view, restaurantId: 'r1', restaurantName: 'Örnek Kafe', graceMinutes: 5, locale: 'en', appUrl: 'https://www.buaze.com/' });

  it('takes the report’s own numbers', () => {
    assert.deepEqual([params.from, params.to, params.lateCount, params.lateMinutes, params.workedDays], ['2026-12-14', '2026-12-20', 1, 12, 4]);
    assert.deepEqual(params.late, [{ name: 'Can Aydın', count: 1, minutes: 12 }]);
    assert.deepEqual(params.missingOut.map((m) => [m.name, [...m.days].sort()]), [['Can Aydın', ['2026-12-15', '2026-12-18']]]);
    assert.deepEqual(
      params.people.map((p) => [p.name, p.workedDays, p.minutes, p.lateCount, p.absentCount, p.leaveCount]),
      [
        ['Ayşe Yılmaz', 1, 540, 0, 4, 1],
        ['Can Aydın', 3, 536, 1, 3, 0],
      ],
    );
  });

  it('names the days nobody came', () => {
    assert.deepEqual(params.emptyDays, ['2026-12-17']);
  });

  it('opens that week’s report and the settings of that business', () => {
    assert.equal(params.reportUrl, 'https://www.buaze.com/en/dashboard/attendance?restaurantId=r1&tab=report&period=week&day=2026-12-14');
    assert.equal(params.settingsUrl, 'https://www.buaze.com/en/dashboard/attendance?restaurantId=r1&tab=settings');
  });
});

describe('what it says', () => {
  const subject = (over: Partial<typeof ATTENDANCE_WEEK>, locale: 'tr' | 'en') => renderAttendanceWeekly({ ...ATTENDANCE_WEEK, ...over }, locale).subject;
  const nobody = { lateCount: 0, lateMinutes: 0, late: [] };
  const once = { lateCount: 1, lateMinutes: 12, late: [{ name: 'Can Aydın', count: 1, minutes: 12 }] };
  const none = { ...nobody, workedDays: 0, minutes: 0, missingOut: [] };

  it('the subject names the business and the finding', () => {
    assert.equal(subject({}, 'tr'), 'Örnek Kafe mesai raporu: geçen hafta 7 geç kalma');
    assert.equal(subject({}, 'en'), 'Örnek Kafe staff hours: 7 late arrivals last week');
    assert.equal(subject(once, 'tr'), 'Örnek Kafe mesai raporu: geçen hafta 1 geç kalma');
    assert.equal(subject(once, 'en'), 'Örnek Kafe staff hours: 1 late arrival last week');
    assert.equal(subject(nobody, 'tr'), 'Örnek Kafe mesai raporu: geçen hafta geç kalan olmadı');
    assert.equal(subject(nobody, 'en'), 'Örnek Kafe staff hours: nobody was late last week');
    assert.equal(subject(none, 'tr'), 'Örnek Kafe mesai raporu: geçen hafta hiç giriş kaydı yok');
    assert.equal(subject(none, 'en'), 'Örnek Kafe staff hours: no arrivals recorded last week');
    const long = subject({ restaurantName: 'Anadolu Lezzetleri Ev Yemekleri ve Kahvaltı Salonu' }, 'tr');
    assert.equal(long, 'Anadolu Lezzetleri Ev Yemekleri… mesai raporu: geçen hafta 7 geç kalma');
  });

  it('the sentence under it adds what the subject leaves out', () => {
    const sentence = (over: Partial<typeof ATTENDANCE_WEEK>, locale: 'tr' | 'en') => renderAttendanceWeekly({ ...ATTENDANCE_WEEK, ...over }, locale).text.split('\n')[3];
    const twice = { lateCount: 2, lateMinutes: 72, late: [{ name: 'Can Aydın', count: 2, minutes: 72 }] };
    assert.equal(sentence({}, 'tr'), '3 kişi toplam 2 sa 4 dk geç kaldı.');
    assert.equal(sentence({}, 'en'), '3 people were late by 2h 4m in total.');
    assert.equal(sentence(once, 'tr'), 'Can Aydın 12 dk geç kaldı.');
    assert.equal(sentence(once, 'en'), 'Can Aydın was late by 12m.');
    assert.equal(sentence(twice, 'tr'), 'Can Aydın toplam 1 sa 12 dk geç kaldı.');
    assert.equal(sentence(twice, 'en'), 'Can Aydın was late by 1h 12m in total.');
    assert.equal(sentence(nobody, 'tr'), 'Ekip toplam 222 sa 10 dk çalıştı.');
  });

  it('lists disappear when they are empty, and all of them when nobody ever scanned', () => {
    const calm = renderAttendanceWeekly({ ...ATTENDANCE_WEEK, ...nobody, missingOut: [] }, 'tr');
    assert.ok(!calm.html.includes('Geç kalanlar') && !calm.html.includes('Çıkış okutmayanlar') && calm.html.includes('Bütün ekip'));
    const empty = renderAttendanceWeekly({ ...ATTENDANCE_WEEK, ...none }, 'tr');
    assert.ok(!empty.html.includes('Bütün ekip') && empty.html.includes('Raporu aç'));
  });

  it('a day nobody came: was it a closed day?', () => {
    const text = (emptyDays: string[], locale: 'tr' | 'en') => renderAttendanceWeekly({ ...ATTENDANCE_WEEK, emptyDays }, locale).text;
    assert.ok(text(['2026-12-17'], 'tr').includes('Perşembe günü kimse gelmedi. Kapalıydıysanız raporda tatil olarak işaretleyin'));
    assert.ok(text(['2026-12-17', '2026-12-18'], 'tr').includes('Perşembe, Cuma günleri kimse gelmedi.'));
    assert.ok(text(['2026-12-17'], 'en').includes('Nobody came on Thursday. If you were closed, mark it as closed in the report'));
    assert.ok(!text([], 'tr').includes('kimse gelmedi'));
  });

  it('the tolerance is mentioned only when there is one', () => {
    assert.ok(renderAttendanceWeekly(ATTENDANCE_WEEK, 'tr').text.includes('5 dakikaya kadar'));
    assert.ok(!renderAttendanceWeekly({ ...ATTENDANCE_WEEK, graceMinutes: 0 }, 'tr').text.includes('dakikaya kadar'));
  });

  it('the text version carries every name, the button and where to switch it off', () => {
    const { text } = renderAttendanceWeekly(ATTENDANCE_WEEK, 'tr');
    assert.ok(text.includes('- Can Aydın: Salı, Cuma'));
    assert.ok(text.includes('- Deniz Şahin: Gün 3, Çalışma 26 sa 55 dk, Geç 0, Gelmedi 0, 3 gün izinli ya da raporlu'));
    assert.ok(text.includes(`Raporu aç: ${ATTENDANCE_WEEK.reportUrl}`));
    assert.ok(text.trimEnd().endsWith(ATTENDANCE_WEEK.settingsUrl));
  });

  it('names are escaped', () => {
    const { html } = renderAttendanceWeekly({ ...ATTENDANCE_WEEK, people: [weeklyPerson('<b>Can</b>')], restaurantName: 'A & <i>B</i>' }, 'tr');
    assert.ok(html.includes('&lt;b&gt;Can&lt;/b&gt;') && !html.includes('<b>Can') && !html.includes('<i>B'));
  });

  it('more than twelve people: those with something to look at stay, in the report’s order', () => {
    const team = Array.from({ length: 20 }, (_, i) => weeklyPerson(`P${i + 1}`, i === 19 ? { absentCount: 1 } : i === 15 ? { lateCount: 2 } : {}));
    assert.deepEqual(shownPeople(team).map((p) => p.name), ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P9', 'P10', 'P16', 'P20']);
    assert.equal(shownPeople(team.slice(0, 12)).length, 12);
    const big = renderAttendanceWeekly({ ...ATTENDANCE_WEEK, people: team }, 'tr');
    assert.ok(big.text.includes('8 kişi daha raporda.') && big.html.includes('8 kişi daha raporda.'));
    assert.ok(renderAttendanceWeekly({ ...ATTENDANCE_WEEK, people: team }, 'en').text.includes('8 more in the report.'));
    assert.ok(!renderAttendanceWeekly({ ...ATTENDANCE_WEEK, people: team.slice(0, 12) }, 'tr').text.includes('daha raporda'));
  });

  it('dates and weekdays in both languages', () => {
    assert.equal(weekRangeText('2026-12-14', '2026-12-20', 'tr'), '14 – 20 Aralık');
    assert.equal(weekRangeText('2026-12-28', '2027-01-03', 'en'), '28 December – 3 January');
    assert.equal(weekdayNames(['2026-12-19', '2026-12-15', '2026-12-15'], 'tr'), 'Salı, Cumartesi');
  });
});

const url = process.env.TEST_DATABASE_URL?.trim();
const liveRef = process.env.BILLING_LIVE_DB_REF?.trim();
const skip = !url ? 'TEST_DATABASE_URL not set' : liveRef && url.includes(liveRef) ? 'refusing the production database' : false;

describe('what Monday did not get out', () => {
  it('goes out on Tuesday, by the business’s own calendar', () => {
    const days = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-27'].map((day) => isCatchUpDay(at(day, '11:00')));
    assert.deepEqual(days, [false, true, false, false]);
    assert.equal(isCatchUpDay(new Date('2026-12-21T22:30:00Z')), true, 'already Tuesday in Istanbul');
  });
});

describe('one mail per business and week (database)', { skip }, () => {
  const suffix = randomBytes(5).toString('hex');
  const now = at('2026-12-21', '12:00');
  let prisma: import('@prisma/client').PrismaClient;
  let srv: typeof import('../src/lib/attendance-server');
  const users: string[] = [];
  const restaurants: string[] = [];
  let sent: { to: string; restaurantId: string; locale: string; lateCount: number }[] = [];
  let outcome: (restaurantId: string) => boolean = () => true;
  let alerts = 0;

  const run = (ids: string[], over: Parameters<typeof runAttendanceWeekly>[0] = {}) =>
    runAttendanceWeekly({
      now,
      restaurantIds: ids,
      appUrl: 'https://www.buaze.com',
      io: {
        send: async (mail) => {
          if (!outcome(mail.restaurantId)) return false;
          sent.push({ to: mail.to, restaurantId: mail.restaurantId, locale: mail.locale, lateCount: mail.report.lateCount });
          return true;
        },
        sleep: async () => {},
        alert: async () => {
          alerts += 1;
        },
      },
      ...over,
    });

  async function business(name: string, over: { user?: Record<string, unknown>; restaurant?: Record<string, unknown>; shift?: boolean } = {}): Promise<string> {
    const user = await prisma.user.create({
      data: { email: `${name}-${suffix}@example.com`, passwordHash: 'x', ...over.user },
      select: { id: true },
    });
    users.push(user.id);
    const { id } = await prisma.restaurant.create({
      data: { name: `Mesai ${name}`, slug: `mesai-mail-${name}-${suffix}`, userId: user.id, attendanceEnabled: true, ...over.restaurant },
      select: { id: true },
    });
    restaurants.push(id);
    await srv.saveAttendanceSettings(id, {}, at('2026-12-01', '10:00'));
    const [person] = await srv.addStaff(id, [{ name: 'Can Aydın', title: null }], at('2026-12-01', '10:00'));
    if (over.shift !== false) {
      await prisma.staffShift.create({
        data: { restaurantId: id, staffId: person.id, day: '2026-12-15', inAt: at('2026-12-15', '09:20'), outAt: at('2026-12-15', '18:00'), inVia: 'qr', outVia: 'qr' },
      });
    }
    return id;
  }

  before(async () => {
    process.env.DATABASE_URL = url;
    process.env.DIRECT_URL = url;
    process.env.JWT_SECRET ??= 'test-secret';
    ({ prisma } = await import('../src/lib/prisma'));
    srv = await import('../src/lib/attendance-server');
  });

  after(async () => {
    await prisma.lifecycleEmailLog.deleteMany({ where: { restaurantId: { in: restaurants } } });
    await prisma.restaurant.deleteMany({ where: { id: { in: restaurants } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
  });

  it('a repeated and an overlapping run send nothing twice; the next week sends again', async () => {
    const id = await business('bir', { user: { locale: 'en' }, restaurant: { notificationEmail: 'sube@example.com' } });
    sent = [];
    const both = await Promise.all([run([id]), run([id])]);
    assert.deepEqual(sent, [{ to: 'sube@example.com', restaurantId: id, locale: 'en', lateCount: 1 }]);
    assert.equal(both[0].sent + both[1].sent, 1);
    const again = await run([id], { now: at('2026-12-23', '08:00') });
    assert.deepEqual([again.week, again.businesses, again.sent, again.alreadySent], ['2026-12-14', 1, 0, 1]);
    const next = await run([id], { now: at('2026-12-28', '12:00') });
    assert.deepEqual([next.week, next.sent], ['2026-12-21', 1]);
    assert.equal(await prisma.lifecycleEmailLog.count({ where: { restaurantId: id, type: 'attendance_weekly' } }), 2);
  });

  it('the real sender hands the rendered mail to the mail service', async () => {
    const id = await business('gercek');
    const posted: { to: string; subject: string; html: string; text: string }[] = [];
    const [realFetch, realKey] = [globalThis.fetch, process.env.RESEND_API_KEY];
    process.env.RESEND_API_KEY = 'test';
    globalThis.fetch = async (input, init) => {
      assert.equal(String(input), 'https://api.resend.com/emails');
      posted.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ id: 'm1' }), { status: 200 });
    };
    try {
      const result = await runAttendanceWeekly({ now, restaurantIds: [id], appUrl: 'https://www.buaze.com', io: { sleep: async () => {} } });
      assert.deepEqual([result.sent, result.failed], [1, 0]);
    } finally {
      globalThis.fetch = realFetch;
      if (realKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = realKey;
      await prisma.mailDeliveryLog.deleteMany({ where: { recipient: `gercek-${suffix}@example.com` } });
    }
    assert.equal(posted.length, 1);
    assert.deepEqual([posted[0].to, posted[0].subject], [`gercek-${suffix}@example.com`, 'Mesai gercek mesai raporu: geçen hafta 1 geç kalma']);
    assert.ok(posted[0].text.includes('Mesai gercek, 14 – 20 Aralık') && posted[0].text.includes('Can Aydın 20 dk geç kaldı.'));
  });

  it('a failed mail does not stop the others and is tried again by the next run', async () => {
    const [bad, good] = [await business('hata'), await business('iyi')];
    sent = [];
    alerts = 0;
    outcome = (id) => id !== bad;
    const first = await run([bad, good]);
    assert.deepEqual([first.sent, first.failed, alerts], [1, 1, 1]);
    outcome = () => true;
    const second = await run([bad, good]);
    assert.deepEqual([second.sent, second.alreadySent], [1, 1]);
    assert.deepEqual(sent.map((m) => m.restaurantId), [good, bad]);
  });

  it('out of time: nothing is claimed, the next run sends', async () => {
    const id = await business('sure');
    const late = await run([id], { deadline: Date.now() - 1 });
    assert.deepEqual([late.sent, late.leftOver], [0, 1]);
    assert.equal((await run([id])).sent, 1);
  });

  it('leaves out who should not get it', async () => {
    const leaving = await business('silinen', { user: { scheduledDeletionAt: at('2027-01-10', '10:00') } });
    const moduleOff = await business('kapali', { restaurant: { attendanceEnabled: false } });
    const switchedOff = await business('istemeyen');
    await prisma.attendanceSettings.update({ where: { restaurantId: switchedOff }, data: { weeklyReport: false } });
    const nobody = await business('bos');
    await prisma.staffMember.updateMany({ where: { restaurantId: nobody }, data: { archivedAt: now, endedOn: '2026-12-20' } });
    const none = await run([leaving, moduleOff, switchedOff, nobody]);
    assert.deepEqual([none.businesses, none.sent], [0, 0]);

    const paused = await business('duran', { shift: false });
    await prisma.attendanceSettings.update({ where: { restaurantId: paused }, data: { isActive: false } });
    const quiet = await run([paused]);
    assert.deepEqual([quiet.businesses, quiet.sent, quiet.nothingToReport], [1, 0, 1]);
  });

  it('a way out forgotten on Sunday evening is listed and adds no time, although the mail leaves on Monday at noon', async () => {
    const id = await business('pazar', { shift: false });
    const [person] = await srv.loadStaff(id);
    await prisma.staffShift.create({ data: { restaurantId: id, staffId: person.id, day: '2026-12-20', inAt: at('2026-12-20', '16:02'), inVia: 'qr' } });
    const mails: { minutes: number; missingOut: { name: string; days: string[] }[] }[] = [];
    const send = async ({ report }: { report: (typeof mails)[number] }) => mails.push(report) > 0;
    await run([id], { io: { send, sleep: async () => {} } });
    assert.deepEqual(mails.map((m) => [m.minutes, m.missingOut]), [[0, [{ name: 'Can Aydın', days: ['2026-12-20'] }]]]);
  });

  it('nobody scans any more: one warning, then no mail until somebody does', async () => {
    const id = await business('susan');
    const sentIn = async (day: string) => (await run([id], { now: at(day, '12:00') })).sent;
    assert.equal(await sentIn('2026-12-21'), 1, 'the week of the last scan');
    assert.equal(await sentIn('2026-12-28'), 1, 'the first week without one');
    assert.equal(await sentIn('2027-01-04'), 0);
    assert.equal(await sentIn('2027-01-11'), 0);
    const [person] = await srv.loadStaff(id);
    await prisma.staffShift.create({ data: { restaurantId: id, staffId: person.id, day: '2027-01-12', inAt: at('2027-01-12', '09:00'), outAt: at('2027-01-12', '18:00'), inVia: 'qr', outVia: 'qr' } });
    assert.equal(await sentIn('2027-01-18'), 1);
  });
});
