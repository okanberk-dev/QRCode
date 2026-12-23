/**
 * Signing in to the staff panel (CLAUDE.md §69): what somebody types, which
 * passwords are refused, links, and where a person stands. No database.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  givenPasswordForm,
  passwordIssue,
  phoneLabel,
  readStaffIdentity,
  staffAccessOf,
  staffEmail,
  suggestStaffPassword,
} from '../src/lib/staff-access';

process.env.JWT_SECRET ??= 'test-secret';

describe('who somebody says they are', () => {
  it('an address, a phone or the number for the door', () => {
    assert.deepEqual(readStaffIdentity(' Ayse@Example.COM '), { kind: 'email', value: 'ayse@example.com' });
    assert.deepEqual(readStaffIdentity('0532 123 45 67'), { kind: 'phone', value: '+905321234567' });
    assert.deepEqual(readStaffIdentity('+49 170 1234567'), { kind: 'phone', value: '+491701234567' });
    assert.deepEqual(readStaffIdentity('4821'), { kind: 'code', value: '4821' });
  });
  it('nothing else', () => {
    for (const text of ['', 'ayse', 'ayse@', '12', '0532 123 45 6', '1234567']) assert.equal(readStaffIdentity(text), null, text);
    assert.equal(staffEmail(`${'a'.repeat(250)}@b.co`), null);
  });
});

describe('passwords', () => {
  it('length counts, signs do not', () => {
    assert.equal(passwordIssue('kısa'), 'short');
    assert.equal(passwordIssue('bahçede üç kedi'), null);
    assert.equal(passwordIssue('ü'.repeat(37)), 'long', '74 bytes: bcrypt would cut it');
  });
  it('what everybody tries first is refused', () => {
    for (const password of ['12345678', '87654321', 'aaaaaaaa', 'abcdefgh', '12341234', 'Şifre123', 'parola1234', 'Galatasaray', 'qwertyui', 'PASSWORD1', 'buaze2026']) {
      assert.equal(passwordIssue(password), 'common', password);
    }
  });
  it('so is what is written next to the name', () => {
    const person = { name: 'Ayşe Yılmaz', email: 'ayse.yilmaz@example.com', phone: '+905321234567' };
    for (const password of ['ayseyilmaz', 'Ayşe Yılmaz', 'ayse.yilmaz@example.com', '05321234567', '5321234567']) assert.equal(passwordIssue(password, person), 'personal', password);
    assert.equal(passwordIssue('ayşenin mavi bisikleti', person), null);
  });
  it('a password that is handed out can be read out and typed with a phone', () => {
    let seed = 7;
    const random = (below: number) => (seed = (seed * 48271) % 2147483647) % below;
    const seen = new Set<string>();
    for (let i = 0; i < 300; i += 1) {
      const password = suggestStaffPassword(random);
      assert.match(password, /^[a-z]{4,11}-[a-z]{3,11}-\d{2}$|^[a-z]{3,11}-[a-z]{3,11}-\d{2}$/);
      assert.equal(passwordIssue(password), null, password);
      assert.equal(passwordIssue(givenPasswordForm(password)), null, password);
      seen.add(password);
    }
    assert.ok(seen.size > 290);
  });
  it('capitals, spaces and dashes of a handed-out one do not matter', () => {
    for (const typed of ['limon-kale-47', 'Limon kale 47', 'LIMON-KALE-47 ', 'limonkale47']) assert.equal(givenPasswordForm(typed), 'limonkale47');
  });
});

describe('links', () => {
  const now = new Date('2026-12-24T09:00:00Z');
  const person = { id: 'cmy0nlq8r00047d0ha9hzt79j', linkVersion: 3 };
  it('good until it ends or another one is used', async () => {
    const link = await import('../src/lib/staff-link');
    const { token, expiresAt } = link.issueStaffLink('join', person, link.STAFF_LINK_MS.join, now);
    assert.match(token, /^j[0-9a-z]+\.cmy0nlq8r00047d0ha9hzt79j\.[A-Za-z0-9_-]{32}$/);
    assert.equal(expiresAt.toISOString(), '2026-12-31T09:00:00.000Z');
    const read = link.readStaffLink(token)!;
    assert.deepEqual([read.kind, read.staffId], ['join', person.id]);
    assert.equal(link.checkStaffLink(read, 3, now), 'ok');
    assert.equal(link.checkStaffLink(read, 3, expiresAt), 'expired');
    assert.equal(link.checkStaffLink(read, 4, now), 'used');
    assert.equal(link.checkStaffLink(read, 2, now), 'bad', 'a version that never was');
  });
  it('nothing in it can be changed', async () => {
    const link = await import('../src/lib/staff-link');
    const { token } = link.issueStaffLink('join', person, link.STAFF_LINK_MS.screen, now);
    const [head, , signature] = token.split('.');
    for (const forged of [
      `r${head.slice(1)}.${person.id}.${signature}`,
      `${head}.cmy0nlq8r00047d0ha9hzt79k.${signature}`,
      `j${(parseInt(head.slice(1), 36) + 60_000).toString(36)}.${person.id}.${signature}`,
    ]) {
      const read = link.readStaffLink(forged);
      assert.ok(read, 'still looks like a link');
      assert.equal(link.checkStaffLink(read, 3, now), 'bad', forged);
    }
    for (const garbage of [null, '', 'j', `${token}x`, token.replace('.', ','), 'j1.2.3']) assert.equal(link.readStaffLink(garbage), null);
  });
});

describe('where a person stands', () => {
  const now = new Date('2026-12-24T09:00:00Z');
  const row = { passwordHash: null, passwordAt: null, invitedAt: null, invitedVia: null, joinedAt: null, phones: 0 };
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);
  const state = (over: Partial<Parameters<typeof staffAccessOf>[0]>) => staffAccessOf({ ...row, ...over }, now).state;
  it('from nothing to signed in', () => {
    assert.equal(state({}), 'none');
    assert.equal(state({ invitedAt: daysAgo(2), invitedVia: 'mail' }), 'invited');
    assert.equal(state({ invitedAt: daysAgo(7), invitedVia: 'mail' }), 'expired');
    assert.equal(state({ passwordHash: 'x', passwordAt: daysAgo(1) }), 'given');
    assert.equal(state({ passwordHash: 'x', passwordAt: daysAgo(3), invitedAt: daysAgo(1), invitedVia: 'link' }), 'invited', 'the later one');
    assert.equal(state({ joinedAt: daysAgo(1), phones: 1 }), 'in');
    assert.equal(state({ joinedAt: daysAgo(1), passwordHash: 'x', passwordAt: daysAgo(1) }), 'in');
  });
  it('signed out without a password there is no way back in', () => {
    assert.equal(state({ joinedAt: daysAgo(1), phones: 0 }), 'none');
  });
});

it('a phone is named so that its owner knows it', () => {
  const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
  const android = 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36';
  assert.equal(phoneLabel(ios), 'iPhone, Safari');
  assert.equal(phoneLabel(android), 'Android, Samsung Internet');
  assert.equal(phoneLabel('curl/8'), null);
});
