/**
 * What the owner reads and hands over when somebody gets into their panel
 * (CLAUDE.md §69): the words for where a person stands and the slips.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accessCopy, accessText } from '../src/app/[locale]/dashboard/attendance/_components/access-copy';
import { passwordWay, signInName, signInUrl, type AccessPerson } from '../src/app/[locale]/dashboard/attendance/_components/access-client';
import { slipsOf, type HandOverItem } from '../src/app/[locale]/dashboard/attendance/_components/HandOver';
import { readPeopleDraft } from '../src/app/[locale]/dashboard/attendance/_components/setup-text';
import { NO_ACCESS, type StaffAccess } from '../src/lib/staff-access';
import { staffPhone, staffPhoneText } from '../src/lib/attendance-phone';
import { SITE_URL } from '../src/lib/site';

const ayse: AccessPerson = { id: 'a', name: 'Ayşe Demir', title: 'Garson', phone: '+905321110002', email: 'ayse@ornek.com', code: '1137' };

test('where somebody stands, in a few words of both languages', () => {
  const at = '2026-12-24T09:00:00.000Z';
  const states: [Partial<StaffAccess> & Pick<StaffAccess, 'state'>, string, string][] = [
    [{ state: 'none' }, 'Davet edilmedi', 'Not invited'],
    [{ state: 'invited', at }, 'Davet gönderildi, 24 Aralık', 'Invited on 24 December'],
    [{ state: 'expired', at }, 'Davetin süresi doldu', 'The invitation has expired'],
    [{ state: 'given' }, 'Şifresi var, henüz girmedi', 'Has a password, not signed in yet'],
    [{ state: 'in' }, 'Panelini kullanıyor', 'Uses the panel'],
  ];
  for (const [access, tr, en] of states) {
    const full = { ...NO_ACCESS, ...access };
    assert.deepEqual([accessText(full, 'tr'), accessText(full, 'en')], [tr, en]);
  }
  assert.equal(accessCopy('tr').using(0, 9), 'Henüz kimse panelini açmadı');
  assert.equal(accessCopy('en').using(1, 9), '1 person uses the panel');
});

test('next to a password people type what they know by heart: phone, address, number', () => {
  assert.equal(signInName(ayse), '0532 111 00 02');
  assert.equal(signInName({ ...ayse, phone: null }), 'ayse@ornek.com');
  assert.equal(signInName({ ...ayse, phone: null, email: null }), '1137');
  assert.equal(staffPhoneText('+4915112345678'), '+4915112345678', 'a number from abroad keeps its country');
  for (const phone of ['+905321110002', '+4915112345678']) assert.equal(staffPhone(staffPhoneText(phone)), phone, 'and what is shown can be typed');
  // With the business in the address the number for the door is enough.
  assert.equal(signInUrl('demo-moda'), `${SITE_URL}/personel/giris?i=demo-moda`);
});

test('a slip carries the way that was prepared, and only the number when there is none', () => {
  const item = (state: HandOverItem['state']): HandOverItem => ({ person: ayse, way: 'invite', state });
  const ways = slipsOf(
    [
      item({ kind: 'link', url: 'https://ornek/katil?t=x', until: '2026-12-31', sent: false, note: null }),
      item({ kind: 'password', password: 'limon-kale-47', sent: true }),
      item({ kind: 'mailed', email: 'ayse@ornek.com' }),
      item({ kind: 'failed', text: 'x' }),
      item({ kind: 'number' }),
    ],
    'demo-moda',
  ).map((slip) => slip.way);
  assert.deepEqual(ways, [
    { kind: 'link', url: 'https://ornek/katil?t=x', until: '2026-12-31' },
    passwordWay(ayse, 'demo-moda', 'limon-kale-47'),
    undefined,
    undefined,
    undefined,
  ]);
});

test('names typed last time come back with new row numbers, without empty rows', () => {
  const draft = readPeopleDraft({ mode: 'rows', rows: [{ id: 1, name: 'Zeynep Arslan', title: 'Barista', contact: '0532' }, { id: 2, name: ' ', title: '', contact: '' }], list: '' });
  assert.equal(draft?.rows.length, 1);
  assert.equal(draft?.rows[0].name, 'Zeynep Arslan');
  assert.ok((draft?.rows[0].id ?? 0) > 0);
  assert.equal(readPeopleDraft({ mode: 'list', rows: [], list: 'Ayşe\nMehmet' })?.mode, 'list');
});

test('anything else kept on the device is no draft', () => {
  for (const value of [null, undefined, 'x', 3, [], {}, { rows: 'x' }, { rows: [null, 5] }, { mode: 'list', rows: [], list: '  ' }]) {
    assert.equal(readPeopleDraft(value), null);
  }
});
