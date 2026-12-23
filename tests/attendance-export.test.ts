import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { attendanceCsv, attendanceCsvName } from '../src/lib/attendance-export';
import { buildReport, type HoursSource } from '../src/lib/attendance';
import { buildReportView, type PanelShiftSource } from '../src/lib/attendance-panel';

const TZ = 'Europe/Istanbul';
const at = (day: string, clock: string) => new Date(`${day}T${clock}:00+03:00`);
const NOW = at('2026-12-23', '12:00');
const OPEN = { start: 540, end: 1080 };
const business: HoursSource = { hours: [OPEN, OPEN, OPEN, OPEN, OPEN, OPEN, null], history: [] };

let n = 0;
const shift = (staffId: string, day: string, inAt: Date, outAt: Date | null, over: Partial<PanelShiftSource> = {}): PanelShiftSource => ({
  id: `s${(n += 1)}`,
  staffId,
  day,
  inAt,
  outAt,
  inVia: 'qr',
  outVia: outAt ? 'qr' : null,
  inDistance: null,
  outDistance: null,
  note: null,
  editedAt: null,
  flags: [],
  ...over,
});

const staff = [
  { id: 'a', name: '=Ayşe "Yıldız"', title: 'Garson', archived: false, startedOn: '2026-12-01', endedOn: null, hours: { hours: null, history: [] } },
  { id: 'b', name: 'Can Demir', title: null, archived: false, startedOn: '2026-12-22', endedOn: null, hours: { hours: null, history: [] } },
];
const reports = buildReport<PanelShiftSource>({
  staff,
  business,
  graceMinutes: 5,
  shifts: [
    shift('a', '2026-12-21', at('2026-12-21', '09:20'), at('2026-12-21', '13:00')),
    shift('a', '2026-12-21', at('2026-12-21', '14:00'), at('2026-12-21', '18:00'), { note: 'Geç; "trafik"', editedAt: NOW }),
    shift('a', '2026-12-22', at('2026-12-22', '09:00'), null, { flags: ['no_out'] }),
    shift('b', '2026-12-22', at('2026-12-22', '09:00'), at('2026-12-22', '17:30')),
  ],
  leaves: [
    { staffId: 'a', day: '2026-12-25', kind: 'sick' },
    { staffId: 'b', day: '2026-12-22', kind: 'leave' },
  ],
  from: '2026-12-21',
  to: '2026-12-27',
  now: NOW,
  timeZone: TZ,
});
const report = buildReportView({ staff, reports, shared: new Map() }, 'week', '2026-12-23', NOW, TZ);
const lines = (locale: 'tr' | 'en') => attendanceCsv({ report, employment: staff, locale }).slice(1).split('\r\n');

describe('staff hours download', () => {
  it('Turkish: one line per person and working day, then the totals', () => {
    const csv = attendanceCsv({ report, employment: staff, locale: 'tr' });
    assert.ok(csv.startsWith('\uFEFF"Ad soyad";"Görev";"Tarih";"Gün";"Planlanan giriş";"Planlanan çıkış";"Giriş";"Çıkış";"Çalışma (dk)";"Geç (dk)";"Erken çıkış (dk)";"Fazla mesai (dk)";"Durum";"Not"\r\n'));
    const rows = lines('tr');
    assert.equal(
      rows[1],
      `"'=Ayşe ""Yıldız""";"Garson";"2026-12-21";"Pazartesi";"09:00";"18:00";"09:20";"18:00";"460";"20";"0";"";"Geldi";"Giriş çıkışlar: 09:20 – 13:00, 14:00 – 18:00. Elle düzeltildi. Geç; ""trafik"""`,
    );
    assert.match(rows[2], /"2026-12-22";"Salı";"09:00";"18:00";"09:00";"";"0";"0";"0";"";"Çıkış yok";""$/);
    assert.match(rows[3], /"2026-12-23";"Çarşamba";"09:00";"18:00";"";"";"";"";"";"";"Henüz gelmedi";""$/);
    // Days ahead are left out, except the known day off.
    assert.match(rows[4], /"2026-12-25";"Cuma";.*"Raporlu";""$/);
    // Can started on Tuesday: Monday is not his.
    assert.match(rows[5], /^"Can Demir";"";"2026-12-22";.*"510";"0";"0";"";"Geldi, izinli";""$/);
    assert.equal(rows[7], '');
    assert.equal(
      rows[8],
      `"'=Ayşe ""Yıldız""";"Garson";"Toplam";"";"";"";"";"";"460";"20";"0";"0";"2 gün geldi, 1 kez geç kaldı, 1 gün çıkış yok, 1 gün raporlu";"Planlanan 1620 dk"`,
    );
    assert.equal(rows.length, 11, 'two totals and the final line break');
  });

  it('English: the same rows with commas and English words', () => {
    const rows = lines('en');
    assert.match(rows[0], /^"Name","Job","Date","Day","Planned start"/);
    assert.match(rows[1], /"Monday","09:00","18:00","09:20","18:00","460","20","0","","Came in","Stays: /);
    assert.match(rows[2], /"No scan out",""$/);
    assert.match(rows[8], /"Total".*"came in on 2 days, late 1 time, no scan out on 1 day, sick on 1 day","Planned 1620 min"$/);
    assert.equal(rows.length, lines('tr').length);
  });

  it('closed days: named, not planned, and work on them is there', () => {
    const closed = buildReportView(
      {
        staff,
        shared: new Map(),
        reports: buildReport<PanelShiftSource>({
          staff,
          business: { ...business, holidays: ['2026-12-21', '2026-12-22'] },
          graceMinutes: 5,
          shifts: [shift('a', '2026-12-22', at('2026-12-22', '10:00'), at('2026-12-22', '12:00'))],
          leaves: [],
          from: '2026-12-21',
          to: '2026-12-27',
          now: NOW,
          timeZone: TZ,
        }),
      },
      'week',
      '2026-12-23',
      NOW,
      TZ,
    );
    const rows = (locale: 'tr' | 'en') => attendanceCsv({ report: closed, employment: staff, locale }).slice(1).split('\r\n');
    assert.match(rows('tr')[1], /"2026-12-21";"Pazartesi";"";"";"";"";"";"";"";"";"Tatil";""$/);
    assert.match(rows('tr')[2], /"2026-12-22";"Salı";"";"";"10:00";"12:00";"120";"0";"0";"";"Geldi, tatil";""$/);
    assert.match(rows('en')[1], /"Closed",""$/);
  });

  it('every line has the fourteen columns', () => {
    for (const row of lines('tr')) if (row) assert.equal(row.match(/"(?:[^"]|"")*"/g)?.length, 14, row);
  });

  it('file name', () => {
    assert.equal(attendanceCsvName('ornek-kafe', report), 'mesai-ornek-kafe-2026-12-21-2026-12-27.csv');
    assert.equal(attendanceCsvName('a"\r\nb/..', report), 'mesai-ab-2026-12-21-2026-12-27.csv');
  });
});
